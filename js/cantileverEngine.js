// HK GEO Publication No. 1/2023 — Module 1: Cantilever Embedded Retaining Wall Engine
// Chapters 3, 4, 6 & 7: PFM / GFM Limit Equilibrium (Blum Fixed-Earth Pivot), Seepage, Steel/RC Section & SLS Deflection.

import {
  GAMMA_W,
  DEG2RAD,
  WALL_SECTIONS,
  calcEarthCoeffs,
  calcSeepageModel,
  calcWallStructural,
  isFinitePos,
  isFiniteNonNeg
} from './elsCore.js';

/**
 * Evaluates active/passive/water pressures at any depth z (0 <= z <= L) for a given parameter set.
 */
function evalPressuresAtZ(z, ctx) {
  const { Heff, L, zwRet, zwExc, gamma, gammaSat, qEff, Kah, Kph, Kac, Kpc, cEff, seepage, fosPassive } = ctx;

  // Water pressures u_a(z) on retained side, u_p(z) on excavated side
  let ua = 0;
  if (z > zwRet && seepage.dRet > 0) {
    ua = seepage.uToe_ret * ((z - zwRet) / seepage.dRet);
  }
  const zWexcAbs = Heff + zwExc;
  let up = 0;
  if (z > zWexcAbs && seepage.dExc > 0) {
    up = seepage.uToe_exc * ((z - zWexcAbs) / seepage.dExc);
  }

  // Total & effective vertical stress on retained side
  const zAboveRet = Math.min(z, zwRet);
  const zBelowRet = Math.max(0, z - zwRet);
  const sigmaV_ret = gamma * zAboveRet + gammaSat * zBelowRet + qEff;
  const sigmaVp_ret = Math.max(0, sigmaV_ret - ua);

  // Active effective horizontal pressure (no tension crack negative values, GEO Pub 1/2023 Ch. 4)
  const paEff = Math.max(0, Kah * sigmaVp_ret - Kac * cEff);

  // Passive effective horizontal pressure (only for z >= Heff)
  let sigmaVp_exc = 0;
  let ppEff = 0;
  if (z >= Heff) {
    const y = z - Heff;
    const yAboveExc = Math.min(y, zwExc);
    const yBelowExc = Math.max(0, y - zwExc);
    const sigmaV_exc = gamma * yAboveExc + gammaSat * yBelowExc;
    sigmaVp_exc = Math.max(0, sigmaV_exc - up);
    // Note: under GFM, factor of safety is applied to passive earth resistance (GEO Pub 1/2023 Ch. 6)
    ppEff = Math.max(0, (Kph * sigmaVp_exc + Kpc * cEff) / fosPassive);
  }

  const netWater = ua - up;
  const driving = paEff + Math.max(0, netWater);
  const resisting = ppEff + Math.max(0, -netWater);
  const pNet = (paEff + ua) - (ppEff + up); // positive = toward excavation

  return { z, ua, up, netWater, sigmaVp_ret, sigmaVp_exc, paEff, ppEff, driving, resisting, pNet };
}

/**
 * Integrates driving/resisting forces and moments about pivot zPiv using exact piecewise breakpoints.
 * Also computes shear V(z) and moment M(z) profiles from z = 0 down to zPiv (and full wall L).
 */
function solveWallEquilibrium(ctx, zPiv) {
  const { Heff, L, zwRet, zwExc } = ctx;
  const zWexcAbs = Heff + zwExc;

  // Build ordered unique breakpoints from 0 to L, ensuring zPiv and Heff are exact nodes
  const rawPts = [0, zwRet, Heff, zWexcAbs, zPiv, L]
    .filter((v) => v >= 0 && v <= L + 1e-9)
    .map((v) => Math.min(L, Math.max(0, v)));

  // Also add fine subdivisions (every ~0.1 m) for accurate M(z), V(z) and tension-crack transitions
  const N = 160;
  for (let i = 1; i < N; i++) rawPts.push((L * i) / N);
  rawPts.sort((a, b) => a - b);

  const zs = [];
  for (const z of rawPts) {
    if (zs.length === 0 || z - zs[zs.length - 1] > 1e-6) zs.push(z);
  }

  // Pass 1: Exact un-scaled geotechnical driving/resisting forces and moments about Blum pivot zPiv
  let F_act = 0, M_act = 0;
  let F_res = 0, M_res = 0;

  for (let i = 0; i < zs.length - 1; i++) {
    const z1 = zs[i], z2 = zs[i + 1], dz = z2 - z1;
    if (dz <= 1e-9 || z2 > zPiv + 1e-7) continue;

    const p1 = evalPressuresAtZ(z1 === Heff && z2 > Heff ? Heff + 1e-9 : z1, ctx);
    const p2 = evalPressuresAtZ(z2 === Heff && z1 < Heff ? Heff - 1e-9 : z2, ctx);

    const arm1 = zPiv - z1;
    const arm2 = zPiv - z2;
    F_act += 0.5 * (p1.driving + p2.driving) * dz;
    M_act += (dz / 6) * (p1.driving * (2 * arm1 + arm2) + p2.driving * (arm1 + 2 * arm2));
    F_res += 0.5 * (p1.resisting + p2.resisting) * dz;
    M_res += (dz / 6) * (p1.resisting * (2 * arm1 + arm2) + p2.resisting * (arm1 + 2 * arm2));
  }

  // Mobilized passive resistance ratio for structural equilibrium (closes M(zPiv) = 0 when D > Dreq)
  const alphaMob = M_res > 1e-6 ? Math.min(1.0, M_act / M_res) : 1.0;

  // Pass 2: Structural Shear V(z) and Moment M(z) profiles with mobilized passive pressure
  let V_cum = 0;
  let M_cum = 0;
  let V_max = 0, z_Vmax = 0;
  let M_max = 0, z_Mmax = 0;
  let z_zeroShear = Heff;
  let foundZeroShear = false;
  const profile = [];

  for (let i = 0; i < zs.length - 1; i++) {
    const z1 = zs[i], z2 = zs[i + 1], dz = z2 - z1;
    if (dz <= 1e-9) continue;

    const p1 = evalPressuresAtZ(z1 === Heff && z2 > Heff ? Heff + 1e-9 : z1, ctx);
    const p2 = evalPressuresAtZ(z2 === Heff && z1 < Heff ? Heff - 1e-9 : z2, ctx);

    const pMob1 = p1.driving - alphaMob * p1.resisting;
    const pMob2 = p2.driving - alphaMob * p2.resisting;

    if (i === 0) {
      profile.push({ z: z1, pa: p1.paEff, pp: p1.ppEff, ua: p1.ua, up: p1.up, pNet: pMob1, V: 0, M: 0 });
    }

    if (z2 <= zPiv + 1e-7) {
      const V1 = V_cum;
      const dV = 0.5 * (pMob1 + pMob2) * dz;
      const V2 = V1 + dV;

      if (!foundZeroShear && z1 >= Heff - 1e-6 && V1 > 0 && V2 <= 0) {
        const frac = V1 / Math.max(1e-9, V1 - V2);
        const dzStar = frac * dz;
        const pStar = pMob1 + frac * (pMob2 - pMob1);
        const MStar = M_cum + V1 * dzStar + (dzStar * dzStar / 6) * (2 * pMob1 + pStar);
        z_zeroShear = z1 + dzStar;
        foundZeroShear = true;
        if (MStar > M_max) {
          M_max = MStar;
          z_Mmax = z_zeroShear;
        }
      }

      const M2 = M_cum + V1 * dz + (dz * dz / 6) * (2 * pMob1 + pMob2);
      V_cum = V2;
      M_cum = M2;

      if (Math.abs(V2) > Math.abs(V_max)) {
        V_max = Math.abs(V2);
        z_Vmax = z2;
      }
      if (M2 > M_max) {
        M_max = M2;
        z_Mmax = z2;
      }

      profile.push({ z: z2, pa: p2.paEff, pp: p2.ppEff, ua: p2.ua, up: p2.up, pNet: pMob2, V: V2, M: Math.max(0, M2) });
    } else {
      const fracRem = Math.max(0, (L - z2) / Math.max(1e-6, L - zPiv));
      profile.push({
        z: z2,
        pa: p2.paEff,
        pp: p2.ppEff,
        ua: p2.ua,
        up: p2.up,
        pNet: pMob2,
        V: V_cum * fracRem,
        M: Math.max(0, M_cum * fracRem * fracRem)
      });
    }
  }

  return {
    zPiv,
    F_act,
    M_act,
    F_res,
    M_res,
    alphaMob,
    V_max,
    z_Vmax,
    M_max,
    z_Mmax,
    z_zeroShear: foundZeroShear ? z_zeroShear : z_Mmax,
    R_toe_kN_m: Math.max(0, alphaMob * F_res - F_act),
    profile
  };
}

/**
 * Finds theoretical pivot depth d0 (m below Heff) where M_res(d0) == M_act(d0) by bisection.
 */
function findRequiredEmbedmentD0(baseCtxBuilder) {
  const testDiff = (d0) => {
    const D_trial = 1.2 * d0;
    const ctx = baseCtxBuilder(D_trial);
    const eq = solveWallEquilibrium(ctx, ctx.Heff + d0);
    return eq.M_res - eq.M_act;
  };

  let lo = 0.25;
  let hi = 30.0;
  if (testDiff(hi) < 0) return { d0: hi, Dreq: 1.2 * hi, converged: false };
  for (let iter = 0; iter < 36; iter++) {
    const mid = 0.5 * (lo + hi);
    if (testDiff(mid) >= 0) hi = mid;
    else lo = mid;
  }
  const d0 = 0.5 * (lo + hi);
  return { d0, Dreq: 1.2 * d0, converged: true };
}

/**
 * Main Cantilever Embedded Retaining Wall Design Engine (GEO Pub 1/2023).
 */
export function runCantileverWall(inp) {
  const errors = [];
  if (!isFinitePos(inp.He)) errors.push('Excavation depth He must be > 0 m.');
  if (!isFinitePos(inp.D)) errors.push('Embedment depth D must be > 0 m.');
  if (!isFiniteNonNeg(inp.overdig)) errors.push('Overdig allowance ΔH must be ≥ 0 m.');
  if (isFinitePos(inp.D) && isFiniteNonNeg(inp.overdig) && inp.D - inp.overdig <= 0.1) {
    errors.push('Effective embedment (D − ΔH) must be > 0.1 m.');
  }
  if (!isFiniteNonNeg(inp.zwRet)) errors.push('Retained water table depth zw,ret must be ≥ 0 m.');
  if (!isFiniteNonNeg(inp.zwExc)) errors.push('Excavation water table depth zw,exc must be ≥ 0 m.');
  if (!isFinitePos(inp.gamma) || inp.gamma < 10 || inp.gamma > 26) errors.push('Bulk unit weight γ must be between 10 and 26 kN/m³.');
  if (!isFinitePos(inp.gammaSat) || inp.gammaSat < 12 || inp.gammaSat > 26) errors.push('Saturated unit weight γsat must be between 12 and 26 kN/m³.');
  if (isFinitePos(inp.gamma) && isFinitePos(inp.gammaSat) && inp.gammaSat < inp.gamma) errors.push('Saturated unit weight γsat must be ≥ bulk unit weight γ.');
  if (!isFinitePos(inp.phi) || inp.phi < 10 || inp.phi > 50) errors.push('Effective friction angle φ\' must be between 10° and 50°.');
  if (!isFiniteNonNeg(inp.c) || inp.c > 200) errors.push('Effective cohesion c\' must be between 0 and 200 kPa.');
  if (!isFiniteNonNeg(inp.q)) errors.push('Surface surcharge q must be ≥ 0 kPa.');
  if (!isFinitePos(inp.gammaM) || inp.gammaM < 1.0) errors.push('Partial material factor γm must be ≥ 1.0.');
  if (!isFinitePos(inp.gammaFq) || inp.gammaFq < 1.0) errors.push('Surcharge partial factor γf,q must be ≥ 1.0.');
  if (!isFinitePos(inp.gammaFstr) || inp.gammaFstr < 1.0) errors.push('Structural load factor γf,str must be ≥ 1.0.');
  if (!isFinitePos(inp.fosMin) || inp.fosMin < 1.0) errors.push('Minimum Global FOS must be ≥ 1.0.');
  if (inp.wallSectionKey === 'RC-WALL') {
    if (!isFinitePos(inp.rcThickness_mm) || inp.rcThickness_mm < 200) errors.push('RC wall thickness must be ≥ 200 mm.');
    if (!isFiniteNonNeg(inp.rcCover_mm) || inp.rcCover_mm >= inp.rcThickness_mm * 0.4) errors.push('RC cover must be < 40% of wall thickness.');
    if (!isFinitePos(inp.rcBarDia_mm) || !isFinitePos(inp.rcBarSpacing_mm)) errors.push('RC bar diameter and spacing must be > 0.');
    if (!isFinitePos(inp.fcu_MPa) || !isFinitePos(inp.fy_MPa)) errors.push('Concrete fcu and steel fy must be > 0 MPa.');
  } else {
    if (!isFinitePos(inp.py_MPa)) errors.push('Steel design strength py must be > 0 MPa.');
  }

  if (errors.length > 0) {
    return {
      invalid: true,
      errors,
      inputs: inp,
      summary: { pass: false, governingUR: null, governingName: 'Invalid Input' }
    };
  }

  const Heff = inp.He + inp.overdig;
  const Deff = inp.D - inp.overdig;
  const L = Heff + Deff;
  const dProv = Deff / 1.2;        // Blum simplified pivot depth below effective formation
  const zPiv = Heff + dProv;

  // Seepage / groundwater profile for provided wall geometry
  const seepage = calcSeepageModel({
    He: Heff,
    D: Deff,
    zwRet: inp.zwRet,
    zwExc: inp.zwExc,
    waterMode: inp.waterMode
  });

  // Hydraulic exit gradient check (critical gradient ic = gamma' / gamma_w)
  const gammaPrime = inp.gammaSat - GAMMA_W;
  const ic = gammaPrime / GAMMA_W;
  const fosPiping = seepage.iSeep > 1e-6 ? ic / seepage.iSeep : 99.9;
  const pipingBoiling = seepage.waterMode === 'seepage' && seepage.iSeep >= ic;

  // 1) Characteristic (Unfactored) Parameters (used for GFM & SLS)
  const coeffChar = calcEarthCoeffs({
    phi_deg: inp.phi,
    deltaA_deg: inp.phi * inp.deltaRatioA,
    deltaP_deg: inp.phi * inp.deltaRatioP,
    method: inp.earthMethod
  });

  // 2) Partial Factor Method (PFM) Design Parameters (GEO Pub 1/2023 Ch. 6)
  const phiD = Math.atan(Math.tan(inp.phi * DEG2RAD) / inp.gammaM) / DEG2RAD;
  const cD = inp.c / inp.gammaM;
  const qD = inp.q * inp.gammaFq;
  const coeffPfm = calcEarthCoeffs({
    phi_deg: phiD,
    deltaA_deg: phiD * inp.deltaRatioA,
    deltaP_deg: phiD * inp.deltaRatioP,
    method: inp.earthMethod
  });

  // Build contexts
  const buildCharCtx = (D_trial, fosPassive = 1.0) => {
    const s = calcSeepageModel({ He: Heff, D: D_trial, zwRet: inp.zwRet, zwExc: inp.zwExc, waterMode: inp.waterMode });
    return {
      Heff, L: Heff + D_trial, zwRet: inp.zwRet, zwExc: inp.zwExc,
      gamma: inp.gamma, gammaSat: inp.gammaSat, qEff: inp.q,
      Kah: coeffChar.Kah, Kph: coeffChar.Kph, Kac: coeffChar.Kac, Kpc: coeffChar.Kpc,
      cEff: inp.c, seepage: s, fosPassive
    };
  };

  const buildPfmCtx = (D_trial) => {
    const s = calcSeepageModel({ He: Heff, D: D_trial, zwRet: inp.zwRet, zwExc: inp.zwExc, waterMode: inp.waterMode });
    return {
      Heff, L: Heff + D_trial, zwRet: inp.zwRet, zwExc: inp.zwExc,
      gamma: inp.gamma, gammaSat: inp.gammaSat, qEff: qD,
      Kah: coeffPfm.Kah, Kph: coeffPfm.Kph, Kac: coeffPfm.Kac, Kpc: coeffPfm.Kpc,
      cEff: cD, seepage: s, fosPassive: 1.0
    };
  };

  // Solve PFM equilibrium at provided embedment
  const ctxPfm = buildPfmCtx(Deff);
  const eqPfm = solveWallEquilibrium(ctxPfm, zPiv);
  const reqPfm = findRequiredEmbedmentD0(buildPfmCtx);
  const urEmbedPfm = eqPfm.M_res > 1e-6 ? eqPfm.M_act / eqPfm.M_res : 999;

  // Solve GFM (Characteristic) equilibrium at provided embedment
  const ctxChar = buildCharCtx(Deff, 1.0);
  const eqChar = solveWallEquilibrium(ctxChar, zPiv);
  const fosEmbedGfm = eqChar.M_act > 1e-6 ? eqChar.M_res / eqChar.M_act : 99.9;
  const urEmbedGfm = fosEmbedGfm > 1e-6 ? inp.fosMin / fosEmbedGfm : 999;
  const reqGfm = findRequiredEmbedmentD0((D_t) => buildCharCtx(D_t, inp.fosMin));

  // Governing geotechnical embedment criterion based on user's chosen approach (Ch. 6)
  const isPFM = inp.designApproach === 'PFM';
  const urEmbedGov = isPFM ? urEmbedPfm : urEmbedGfm;
  const reqEmbedGov = isPFM ? reqPfm : reqGfm;

  // Factored ULS Structural Actions (Ch. 7 + HK CoP Steel 2011 / Concrete 2013)
  // Working SLS actions from unfactored characteristic earth/water pressures;
  // ULS structural design forces: max(PFM-factored actions, gammaFstr * SLS working actions) for PFM,
  // or gammaFstr * SLS working actions for GFM.
  const M_sls = eqChar.M_max;
  const V_sls = eqChar.V_max;
  const Md_kNm_m = isPFM ? Math.max(eqPfm.M_max, inp.gammaFstr * M_sls) : inp.gammaFstr * M_sls;
  const Vd_kN_m  = isPFM ? Math.max(eqPfm.V_max, inp.gammaFstr * V_sls) : inp.gammaFstr * V_sls;

  const structural = calcWallStructural({
    wallSectionKey: inp.wallSectionKey,
    py_MPa: inp.py_MPa,
    rcThickness_mm: inp.rcThickness_mm,
    rcCover_mm: inp.rcCover_mm,
    rcBarDia_mm: inp.rcBarDia_mm,
    rcBarSpacing_mm: inp.rcBarSpacing_mm,
    fcu_MPa: inp.fcu_MPa,
    fy_MPa: inp.fy_MPa,
    Md_kNm_m,
    Vd_kN_m
  });

  // SLS Lateral Deflection Estimate (Elastic cantilever beam fixed at zero-shear depth z0_sls, Ch. 8)
  // Using characteristic moment curvature integration from z_zeroShear up to top (z=0):
  // delta_top = integral_0^{z0} (M(z) / EI) * z dz
  const zFix = Math.min(zPiv, Math.max(Heff + 0.5, eqChar.z_zeroShear));
  let delta_m = 0;
  const profSLS = eqChar.profile;
  for (let i = 0; i < profSLS.length - 1; i++) {
    const a = profSLS[i], b = profSLS[i + 1];
    if (a.z >= zFix) break;
    const z2 = Math.min(b.z, zFix);
    const dz = z2 - a.z;
    const zMid = 0.5 * (a.z + z2);
    const mMid = 0.5 * (a.M + b.M);
    delta_m += (mMid / Math.max(1, structural.EI_kNm2_m)) * zMid * dz;
  }
  const deltaH_mm = delta_m * 1000;
  const deltaH_pctHe = (deltaH_mm / (inp.He * 1000)) * 100;
  // GEO Pub 1/2023 Ch. 8 empirical settlement ratio: ~0.5 * deltaH when > 0.1% He
  const deltaV_est_mm = deltaH_pctHe > 0.1 ? 0.5 * deltaH_mm : 0.5 * deltaH_mm;
  const slsLimit_mm = 0.005 * inp.He * 1000; // 0.5% He upper empirical limit (Ch. 8/9)
  const urSlsRef = slsLimit_mm > 0 ? deltaH_mm / slsLimit_mm : 0;

  // Hydraulic seepage check: PFM uses Table 6.2 Note (1) γm = 0.67 (ic_d = 0.67*ic); GFM uses FOSmin
  const gammaMhyd = 0.67;
  const icDesign = gammaMhyd * ic;
  const hasSeepageHead = seepage.waterMode === 'seepage' && seepage.deltaH > 0.01;
  const urPipingPFM = hasSeepageHead ? (seepage.iSeep / Math.max(1e-6, icDesign)) : 0;
  const urPipingGFM = hasSeepageHead ? (inp.fosMin / Math.max(0.01, fosPiping)) : 0;
  const urPiping = isPFM ? urPipingPFM : urPipingGFM;

  // Overall ULS Governing Utilization Ratio (GEO Pub 1/2023 Ch. 6 & 7)
  const checksList = [
    { name: isPFM ? 'Toe Embedment (PFM)' : 'Toe Embedment (GFM)', ur: urEmbedGov },
    { name: 'Wall Flexure (ULS)', ur: structural.urM },
    { name: 'Wall Shear (ULS)', ur: structural.urV }
  ];
  if (hasSeepageHead) {
    checksList.push({ name: isPFM ? 'Hydraulic Piping (PFM γm=0.67)' : 'Hydraulic Exit Gradient (GFM Piping)', ur: urPiping });
  }

  let gov = checksList[0];
  for (const c of checksList) if (c.ur > gov.ur) gov = c;

  const warnings = [];
  if (coeffChar.warning) warnings.push(coeffChar.warning);
  if (pipingBoiling) warnings.push(`Hydraulic exit gradient i = ${seepage.iSeep.toFixed(3)} exceeds critical gradient ic = ${ic.toFixed(3)} — quick condition / boiling!`);
  if (deltaH_pctHe > 0.5) warnings.push(`Estimated elastic cantilever deflection δh = ${deltaH_mm.toFixed(1)} mm (${deltaH_pctHe.toFixed(2)}% He) exceeds 0.5% He; consider stiffening wall or adding a strut (Ch. 8).`);

  // Key pressure values at breakpoints for step-by-step display & Excel parity
  const activeCtx = isPFM ? ctxPfm : ctxChar;
  const keyDepths = {
    pTop: evalPressuresAtZ(0, activeCtx),
    pRetWT: evalPressuresAtZ(Math.min(L, inp.zwRet), activeCtx),
    pExcAbove: evalPressuresAtZ(Heff - 1e-6, activeCtx),
    pExcBelow: evalPressuresAtZ(Heff + 1e-6, activeCtx),
    pPiv: evalPressuresAtZ(zPiv, activeCtx),
    pToe: evalPressuresAtZ(L, activeCtx)
  };

  return {
    invalid: false,
    module: 'cantilever',
    inputs: inp,
    geometry: { He: inp.He, D: inp.D, overdig: inp.overdig, Heff, Deff, L, dProv, zPiv },
    seepage: { ...seepage, gammaPrime, gammaMhyd, ic, icDesign, fosPiping, urPipingPFM, urPipingGFM, urPiping, hasSeepageHead, pipingBoiling },
    earth: { coeffChar, coeffPfm, phiD, cD, qD },
    pfm: { eq: eqPfm, req: reqPfm, urEmbed: urEmbedPfm, pass: urEmbedPfm <= 1.0 },
    gfm: { eq: eqChar, req: reqGfm, fosEmbed: fosEmbedGfm, urEmbed: urEmbedGfm, pass: fosEmbedGfm >= inp.fosMin },
    governingApproach: inp.designApproach,
    urEmbedGov,
    reqEmbedGov,
    actions: { M_sls, V_sls, M_pfm: eqPfm.M_max, V_pfm: eqPfm.V_max, Md_kNm_m, Vd_kN_m, z_Mmax: (isPFM ? eqPfm.z_Mmax : eqChar.z_Mmax), z_Vmax: (isPFM ? eqPfm.z_Vmax : eqChar.z_Vmax) },
    structural,
    sls: { deltaH_mm, deltaH_pctHe, deltaV_est_mm, slsLimit_mm, urSlsRef, zFix },
    keyDepths,
    profile: isPFM ? eqPfm.profile : eqChar.profile,
    profileChar: eqChar.profile,
    warnings,
    summary: {
      pass: gov.ur <= 1.0 && !pipingBoiling,
      governingUR: gov.ur,
      governingName: gov.name
    }
  };
}
