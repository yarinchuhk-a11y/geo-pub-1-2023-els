// HK GEO Publication No. 1/2023 — Module 2: Multi-Propped / Strutted ELS Wall Engine
// Chapters 3, 4, 6 & 7: Free-Earth Toe Equilibrium, Multi-Span Wall Moments, Terzaghi-Peck Strut Envelope,
// Wall Section (Steel/RC), Strut Buckling (HK CoP Steel 2011 Cl. 8.7.5) & Waler Beam Check.

import {
  GAMMA_W,
  E_STEEL_GPA,
  DEG2RAD,
  STRUT_SECTIONS,
  calcEarthCoeffs,
  calcSeepageModel,
  calcWallStructural,
  calcSteelStrut,
  calcSteelWaler,
  isFinitePos,
  isFiniteNonNeg
} from './elsCore.js';

function evalPressure(z, ctx) {
  const { Heff, zwRet, zwExc, gamma, gammaSat, qEff, Kah, Kph, Kac, Kpc, cEff, seepage, fosPassive } = ctx;
  let ua = 0;
  if (z > zwRet && seepage.dRet > 0) ua = seepage.uToe_ret * ((z - zwRet) / seepage.dRet);
  const zWexcAbs = Heff + zwExc;
  let up = 0;
  if (z > zWexcAbs && seepage.dExc > 0) up = seepage.uToe_exc * ((z - zWexcAbs) / seepage.dExc);

  const zAbove = Math.min(z, zwRet);
  const zBelow = Math.max(0, z - zwRet);
  const svRet = gamma * zAbove + gammaSat * zBelow + qEff;
  const svpRet = Math.max(0, svRet - ua);
  const paEff = Math.max(0, Kah * svpRet - Kac * cEff);

  let ppEff = 0;
  if (z >= Heff) {
    const y = z - Heff;
    const svExc = gamma * Math.min(y, zwExc) + gammaSat * Math.max(0, y - zwExc);
    const svpExc = Math.max(0, svExc - up);
    ppEff = Math.max(0, (Kph * svpExc + Kpc * cEff) / fosPassive);
  }

  const netW = ua - up;
  const drive = paEff + Math.max(0, netW);
  const resist = ppEff + Math.max(0, -netW);
  return { z, ua, up, paEff, ppEff, drive, resist, pNet: (paEff + ua) - (ppEff + up) };
}

/**
 * Integrates driving & resisting forces and moments about pivot zRef between zStart and zEnd.
 */
function integrateRange(zStart, zEnd, zRef, ctx, steps = 80) {
  let F_drive = 0, M_drive = 0;
  let F_res = 0, M_res = 0;
  if (zEnd <= zStart + 1e-9) return { F_drive, M_drive, F_res, M_res };

  // Include exact breakpoints inside [zStart, zEnd]
  const pts = [zStart, zEnd];
  for (const bp of [ctx.zwRet, ctx.Heff, ctx.Heff + ctx.zwExc]) {
    if (bp > zStart + 1e-6 && bp < zEnd - 1e-6) pts.push(bp);
  }
  for (let i = 1; i < steps; i++) pts.push(zStart + ((zEnd - zStart) * i) / steps);
  pts.sort((a, b) => a - b);

  const zs = [];
  for (const z of pts) if (zs.length === 0 || z - zs[zs.length - 1] > 1e-6) zs.push(z);

  for (let i = 0; i < zs.length - 1; i++) {
    const z1 = zs[i], z2 = zs[i + 1], dz = z2 - z1;
    const p1 = evalPressure(z1 === ctx.Heff && z2 > ctx.Heff ? ctx.Heff + 1e-9 : z1, ctx);
    const p2 = evalPressure(z2 === ctx.Heff && z1 < ctx.Heff ? ctx.Heff - 1e-9 : z2, ctx);

    const a1 = z1 - zRef;
    const a2 = z2 - zRef;
    F_drive += 0.5 * (p1.drive + p2.drive) * dz;
    M_drive += (dz / 6) * (p1.drive * (2 * a1 + a2) + p2.drive * (a1 + 2 * a2));
    F_res   += 0.5 * (p1.resist + p2.resist) * dz;
    M_res   += (dz / 6) * (p1.resist * (2 * a1 + a2) + p2.resist * (a1 + 2 * a2));
  }
  return { F_drive, M_drive, F_res, M_res };
}

/**
 * Finds required embedment Dreq below Heff for Free-Earth rotational equilibrium about lowest strut zBot.
 */
function findRequiredD(zBot, buildCtx) {
  const diff = (D_trial) => {
    const ctx = buildCtx(D_trial);
    const res = integrateRange(zBot, ctx.Heff + D_trial, zBot, ctx, 60);
    return res.M_res - res.M_drive;
  };
  let lo = 0.2, hi = 35.0;
  if (diff(hi) < 0) return { Dreq: hi, converged: false };
  for (let i = 0; i < 36; i++) {
    const mid = 0.5 * (lo + hi);
    if (diff(mid) >= 0) hi = mid;
    else lo = mid;
  }
  return { Dreq: 0.5 * (lo + hi), converged: true };
}

/**
 * Solves multi-span wall shear V(z), bending moment M(z), and prop reactions R_i (kN/m)
 * using Hinged-at-Props / Tributary span equilibrium + Free-Earth passive mobilization below lowest strut.
 */
function solveMultiPropWall(ctx, struts) {
  const n = struts.length;
  const L = ctx.L;
  const zBot = struts[n - 1];

  // Reactions array (kN/m) per strut
  const R = new Array(n).fill(0);
  const spanDetails = [];

  // 1) Top cantilever [0, z_s1]
  const topInt = integrateRange(0, struts[0], struts[0], ctx, 40);
  // Note: moment about struts[0] uses a = z - z_s1 <= 0, so magnitude is -M_drive
  const M_cantTop = Math.abs(topInt.M_drive);
  R[0] += topInt.F_drive;
  spanDetails.push({ label: `Cantilever (0 – ${struts[0].toFixed(2)} m)`, z1: 0, z2: struts[0], Mmax: M_cantTop, Vmax: topInt.F_drive });

  // 2) Interior spans [z_s,i , z_s,i+1] — simply supported between struts
  for (let i = 0; i < n - 1; i++) {
    const z1 = struts[i], z2 = struts[i + 1];
    const span = z2 - z1;
    const seg = integrateRange(z1, z2, z1, ctx, 50);
    const R_lower = seg.M_drive / span;
    const R_upper = seg.F_drive - R_lower;
    R[i]     += R_upper;
    R[i + 1] += R_lower;

    // Integrate V and M within interior span to find exact span Mmax
    let V = R_upper, M = 0, Mmax = 0, Vmax = Math.max(Math.abs(R_upper), Math.abs(R_lower));
    const N = 40;
    const dz = span / N;
    for (let k = 0; k < N; k++) {
      const za = z1 + k * dz, zb = za + dz;
      const pa = evalPressure(za, ctx).drive;
      const pb = evalPressure(zb, ctx).drive;
      const Vnext = V - 0.5 * (pa + pb) * dz;
      const Mnext = M + V * dz - (dz * dz / 6) * (2 * pa + pb);
      if (Math.abs(Mnext) > Mmax) Mmax = Math.abs(Mnext);
      V = Vnext;
      M = Mnext;
    }
    spanDetails.push({ label: `Span S${i + 1}–S${i + 2} (${z1.toFixed(2)} – ${z2.toFixed(2)} m)`, z1, z2, Mmax, Vmax });
  }

  // 3) Bottom span [zBot, L] — Free-Earth Equilibrium about zBot
  const botInt = integrateRange(zBot, L, zBot, ctx, 90);
  // Mobilization factor alphaMob on passive resistance so M_net(L) = 0 (for structural M/V diagram)
  const alphaMob = botInt.M_res > 1e-6 ? Math.min(1.0, botInt.M_drive / botInt.M_res) : 1.0;
  const F_pasMob = botInt.F_res * alphaMob;
  const R_botStrut = Math.max(0, botInt.F_drive - F_pasMob);
  R[n - 1] += R_botStrut;

  // Build full continuous profile z in [0, L] for plotting V(z) and M(z)
  const profile = [];
  let M_max_wall = M_cantTop;
  let V_max_wall = topInt.F_drive;
  let z_Mmax = struts[0];
  let z_Vmax = struts[0];

  // Top cantilever profile
  {
    const N = 24;
    const dz = struts[0] / N;
    let V = 0, M = 0;
    for (let k = 0; k <= N; k++) {
      const z = k * dz;
      const p = evalPressure(z, ctx);
      if (k > 0) {
        const zp = (k - 1) * dz;
        const pp = evalPressure(zp, ctx);
        const Vn = V + 0.5 * (pp.pNet + p.pNet) * dz;
        const Mn = M + V * dz + (dz * dz / 6) * (2 * pp.pNet + p.pNet);
        V = Vn; M = Mn;
      }
      // Cantilever moment is hogging (negative convention relative to sagging in span)
      profile.push({ z, pa: p.paEff, pp: p.ppEff, ua: p.ua, up: p.up, pNet: p.pNet, V, M: -M });
    }
  }

  // Interior spans profile
  for (let i = 0; i < n - 1; i++) {
    const z1 = struts[i], z2 = struts[i + 1], span = z2 - z1;
    const seg = integrateRange(z1, z2, z1, ctx, 40);
    const R_lower = seg.M_drive / span;
    const R_upper = seg.F_drive - R_lower;
    let V = -R_upper, M = 0;
    const N = 32;
    const dz = span / N;
    for (let k = 0; k <= N; k++) {
      const z = z1 + k * dz;
      const p = evalPressure(z, ctx);
      if (k > 0) {
        const zp = z1 + (k - 1) * dz;
        const pp = evalPressure(zp, ctx);
        const Vn = V + 0.5 * (pp.drive + p.drive) * dz;
        const Mn = M - V * dz - (dz * dz / 6) * (2 * pp.drive + p.drive);
        V = Vn; M = Mn;
      }
      if (Math.abs(M) > M_max_wall) { M_max_wall = Math.abs(M); z_Mmax = z; }
      if (Math.abs(V) > V_max_wall) { V_max_wall = Math.abs(V); z_Vmax = z; }
      profile.push({ z, pa: p.paEff, pp: p.ppEff, ua: p.ua, up: p.up, pNet: p.pNet, V, M });
    }
  }

  // Bottom span profile [zBot, L] with mobilized passive resistance alphaMob * p_res
  {
    const N = 70;
    const dz = (L - zBot) / N;
    let V = -R_botStrut;
    let M = 0;
    let MmaxBot = 0, VmaxBot = Math.abs(R_botStrut);
    for (let k = 0; k <= N; k++) {
      const z = zBot + k * dz;
      const p = evalPressure(z === ctx.Heff && k > 0 ? ctx.Heff + 1e-9 : z, ctx);
      const pEffNet = p.drive - alphaMob * p.resist;
      if (k > 0) {
        const zp = zBot + (k - 1) * dz;
        const pp = evalPressure(zp === ctx.Heff ? ctx.Heff + 1e-9 : zp, ctx);
        const ppEffNet = pp.drive - alphaMob * pp.resist;
        const Vn = V + 0.5 * (ppEffNet + pEffNet) * dz;
        const Mn = M - V * dz - (dz * dz / 6) * (2 * ppEffNet + pEffNet);
        V = Vn; M = Mn;
      }
      if (Math.abs(M) > MmaxBot) MmaxBot = Math.abs(M);
      if (Math.abs(V) > VmaxBot) VmaxBot = Math.abs(V);
      if (Math.abs(M) > M_max_wall) { M_max_wall = Math.abs(M); z_Mmax = z; }
      if (Math.abs(V) > V_max_wall) { V_max_wall = Math.abs(V); z_Vmax = z; }
      profile.push({ z, pa: p.paEff, pp: p.ppEff, ua: p.ua, up: p.up, pNet: p.pNet, V, M });
    }
    spanDetails.push({ label: `Bottom Span S${n}–Toe (${zBot.toFixed(2)} – ${L.toFixed(2)} m)`, z1: zBot, z2: L, Mmax: MmaxBot, Vmax: VmaxBot });
  }

  return {
    R,
    M_drive_bot: botInt.M_drive,
    M_res_bot: botInt.M_res,
    F_drive_bot: botInt.F_drive,
    F_res_bot: botInt.F_res,
    alphaMob,
    M_max_wall,
    V_max_wall,
    z_Mmax,
    z_Vmax,
    spanDetails,
    profile
  };
}

/**
 * Main Multi-Propped / Strutted ELS Wall Design Engine (GEO Pub 1/2023).
 */
export function runStruttedWall(inp) {
  const errors = [];
  if (!isFinitePos(inp.He)) errors.push('Excavation depth He must be > 0 m.');
  if (!isFinitePos(inp.D)) errors.push('Embedment depth D must be > 0 m.');
  if (!isFiniteNonNeg(inp.overdig)) errors.push('Overdig allowance ΔH must be ≥ 0 m.');
  if (isFinitePos(inp.D) && isFiniteNonNeg(inp.overdig) && inp.D - inp.overdig <= 0.1) {
    errors.push('Effective embedment (D − ΔH) must be > 0.1 m.');
  }
  if (!isFinitePos(inp.Bexc)) errors.push('Excavation width B must be > 0 m.');
  if (!isFinitePos(inp.Sh)) errors.push('Horizontal strut spacing Sh must be > 0 m.');
  if (!isFinitePos(inp.LeffStrut)) errors.push('Strut effective length Leff must be > 0 m.');
  if (!isFiniteNonNeg(inp.strutEcc_mm)) errors.push('Strut load eccentricity must be ≥ 0 mm.');
  if (!isFiniteNonNeg(inp.deltaT_C)) errors.push('Temperature change ΔT must be ≥ 0 °C.');
  if (!isFiniteNonNeg(inp.zwRet)) errors.push('Retained water table depth zw,ret must be ≥ 0 m.');
  if (!isFiniteNonNeg(inp.zwExc)) errors.push('Excavation water table depth zw,exc must be ≥ 0 m.');
  if (!isFinitePos(inp.gamma) || inp.gamma < 10 || inp.gamma > 26) errors.push('Bulk unit weight γ must be between 10 and 26 kN/m³.');
  if (!isFinitePos(inp.gammaSat) || inp.gammaSat < 12 || inp.gammaSat > 26) errors.push('Saturated unit weight γsat must be between 12 and 26 kN/m³.');
  if (isFinitePos(inp.gamma) && isFinitePos(inp.gammaSat) && inp.gammaSat < inp.gamma) errors.push('Saturated unit weight γsat must be ≥ γ.');
  if (!isFinitePos(inp.phi) || inp.phi < 10 || inp.phi > 50) errors.push('Effective friction angle φ\' must be between 10° and 50°.');
  if (!isFiniteNonNeg(inp.c) || inp.c > 200) errors.push('Effective cohesion c\' must be between 0 and 200 kPa.');
  if (!isFiniteNonNeg(inp.q)) errors.push('Surface surcharge q must be ≥ 0 kPa.');
  if (!isFinitePos(inp.gammaM) || inp.gammaM < 1.0) errors.push('Partial material factor γm must be ≥ 1.0.');
  if (!isFinitePos(inp.gammaFq) || inp.gammaFq < 1.0) errors.push('Surcharge partial factor γf,q must be ≥ 1.0.');
  if (!isFinitePos(inp.gammaFstr) || inp.gammaFstr < 1.0) errors.push('Structural load factor γf,str must be ≥ 1.0.');
  if (!isFinitePos(inp.fosMin) || inp.fosMin < 1.0) errors.push('Minimum Global FOS must be ≥ 1.0.');

  const nStruts = Math.round(Number(inp.nStruts));
  if (!Number.isInteger(nStruts) || nStruts < 1 || nStruts > 4) {
    errors.push('Number of strut levels must be between 1 and 4.');
  }

  const Heff = isFinitePos(inp.He) && isFiniteNonNeg(inp.overdig) ? inp.He + inp.overdig : 0;
  const struts = [];
  for (let i = 1; i <= Math.min(4, Math.max(1, nStruts || 1)); i++) {
    const z = Number(inp[`zStrut${i}`]);
    if (!isFinitePos(z)) {
      errors.push(`Strut level S${i} depth must be > 0 m.`);
    } else if (Heff > 0 && z >= Heff - 0.1) {
      errors.push(`Strut level S${i} depth (${z} m) must be above effective excavation level (${Heff.toFixed(2)} m).`);
    } else {
      struts.push(z);
    }
  }
  for (let i = 1; i < struts.length; i++) {
    if (struts[i] <= struts[i - 1] + 0.2) {
      errors.push(`Strut level S${i + 1} (${struts[i]} m) must be deeper than S${i} (${struts[i - 1]} m) by at least 0.2 m.`);
    }
  }

  if (inp.wallSectionKey === 'RC-WALL') {
    if (!isFinitePos(inp.rcThickness_mm) || inp.rcThickness_mm < 250) errors.push('RC wall thickness must be ≥ 250 mm.');
    if (!isFiniteNonNeg(inp.rcCover_mm) || inp.rcCover_mm >= inp.rcThickness_mm * 0.4) errors.push('RC cover must be < 40% of wall thickness.');
    if (!isFinitePos(inp.rcBarDia_mm) || !isFinitePos(inp.rcBarSpacing_mm)) errors.push('RC bar diameter and spacing must be > 0.');
    if (!isFinitePos(inp.fcu_MPa) || !isFinitePos(inp.fy_MPa)) errors.push('Concrete fcu and steel fy must be > 0 MPa.');
  } else if (!isFinitePos(inp.py_MPa)) {
    errors.push('Wall steel strength py must be > 0 MPa.');
  }
  if (!isFinitePos(inp.strutPy_MPa)) errors.push('Strut steel strength py must be > 0 MPa.');

  if (errors.length > 0) {
    return {
      invalid: true,
      errors,
      inputs: inp,
      summary: { pass: false, governingUR: null, governingName: 'Invalid Input' }
    };
  }

  const Deff = inp.D - inp.overdig;
  const L = Heff + Deff;
  const zBot = struts[struts.length - 1];

  // Seepage model
  const seepage = calcSeepageModel({
    He: Heff, D: Deff, zwRet: inp.zwRet, zwExc: inp.zwExc, waterMode: inp.waterMode
  });
  const gammaPrime = inp.gammaSat - GAMMA_W;
  const ic = gammaPrime / GAMMA_W;
  const fosPiping = seepage.iSeep > 1e-6 ? ic / seepage.iSeep : 99.9;
  const pipingBoiling = seepage.waterMode === 'seepage' && seepage.iSeep >= ic;

  // Earth pressure coefficients (Characteristic & PFM)
  const coeffChar = calcEarthCoeffs({
    phi_deg: inp.phi,
    deltaA_deg: inp.phi * inp.deltaRatioA,
    deltaP_deg: inp.phi * inp.deltaRatioP,
    method: inp.earthMethod
  });

  const phiD = Math.atan(Math.tan(inp.phi * DEG2RAD) / inp.gammaM) / DEG2RAD;
  const cD = inp.c / inp.gammaM;
  const qD = inp.q * inp.gammaFq;
  const coeffPfm = calcEarthCoeffs({
    phi_deg: phiD,
    deltaA_deg: phiD * inp.deltaRatioA,
    deltaP_deg: phiD * inp.deltaRatioP,
    method: inp.earthMethod
  });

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

  // Solve PFM & GFM
  const ctxPfm = buildPfmCtx(Deff);
  const resPfm = solveMultiPropWall(ctxPfm, struts);
  const reqPfm = findRequiredD(zBot, buildPfmCtx);
  const urToePfm = resPfm.M_res_bot > 1e-6 ? resPfm.M_drive_bot / resPfm.M_res_bot : 999;

  const ctxChar = buildCharCtx(Deff, 1.0);
  const resChar = solveMultiPropWall(ctxChar, struts);
  const reqGfm = findRequiredD(zBot, (Dt) => buildCharCtx(Dt, inp.fosMin));
  const fosToeGfm = resChar.M_drive_bot > 1e-6 ? resChar.M_res_bot / resChar.M_drive_bot : 99.9;
  const urToeGfm = fosToeGfm > 1e-6 ? inp.fosMin / fosToeGfm : 999;

  const isPFM = inp.designApproach === 'PFM';
  const urToeGov = isPFM ? urToePfm : urToeGfm;
  const reqDGov = isPFM ? reqPfm.Dreq : reqGfm.Dreq;

  // Terzaghi & Peck (1967) Apparent Earth Pressure Envelope (GEO Pub 1/2023 Ch. 7 Reference for Strut Redistribution)
  const zAboveExc = Math.min(Heff, inp.zwRet);
  const zBelowExc = Math.max(0, Heff - inp.zwRet);
  const svpExc_char = Math.max(0, inp.gamma * zAboveExc + inp.gammaSat * zBelowExc + inp.q - evalPressure(Heff, ctxChar).ua);
  const pAppSoil_char = Math.max(0, 0.65 * (coeffChar.Kah * svpExc_char - coeffChar.Kac * inp.c));
  const uExc_char = evalPressure(Heff, ctxChar).ua;
  const pAppWater_avg = 0.5 * uExc_char * (zBelowExc / Math.max(0.1, Heff));
  const pAppTotal_char = pAppSoil_char + pAppWater_avg;

  // Compute tributary height & strut design force for each level
  const strutSec = STRUT_SECTIONS[inp.strutSectionKey] || STRUT_SECTIONS['305x305UC118'];
  const alphaThermal = 12e-6; // /°C steel thermal coefficient
  // Optional thermal load per strut: F_temp = kRestraint * E * A * alpha * deltaT (0 when deltaT = 0)
  const kRestraint = isFiniteNonNeg(inp.kThermal) ? inp.kThermal : 0.5;
  const F_temp_kN = inp.deltaT_C > 0
    ? kRestraint * (E_STEEL_GPA * 1e6) * (strutSec.A_cm2 * 1e-4) * alphaThermal * inp.deltaT_C
    : 0;

  const strutLevels = struts.map((z, i) => {
    const zTopTrib = i === 0 ? 0 : 0.5 * (struts[i - 1] + z);
    const zBotTrib = i === struts.length - 1 ? 0.5 * (z + Heff) : 0.5 * (z + struts[i + 1]);
    const hTrib = zBotTrib - zTopTrib;

    const R_char_m = resChar.R[i];
    const R_pfm_m = resPfm.R[i];
    const R_app_m = pAppTotal_char * hTrib;

    // Characteristic governing line load (kN/m)
    const R_sls_m = inp.useApparentEnvelope ? Math.max(R_char_m, R_app_m) : R_char_m;
    // Factored ULS line load (kN/m)
    const R_uls_m = isPFM
      ? Math.max(R_pfm_m, inp.gammaFstr * R_sls_m)
      : inp.gammaFstr * R_sls_m;

    const Fs_sls_kN = R_sls_m * inp.Sh;
    const Fs_uls_kN = R_uls_m * inp.Sh + F_temp_kN;

    const strutCheck = calcSteelStrut({
      sectionKey: inp.strutSectionKey,
      py_MPa: inp.strutPy_MPa,
      Leff_m: inp.LeffStrut,
      Fs_kN: Fs_uls_kN,
      ecc_mm: inp.strutEcc_mm
    });

    const walerCheck = calcSteelWaler({
      sectionKey: inp.walerSectionKey,
      py_MPa: inp.strutPy_MPa,
      w_kN_m: R_uls_m,
      span_m: inp.Sh,
      continuous: true
    });

    return {
      level: i + 1,
      z,
      hTrib,
      R_char_m,
      R_pfm_m,
      R_app_m,
      R_sls_m,
      R_uls_m,
      Fs_sls_kN,
      Fs_uls_kN,
      strutCheck,
      walerCheck
    };
  });

  // Governing strut & waler across all levels
  let govStrut = strutLevels[0];
  let govWaler = strutLevels[0];
  for (const sl of strutLevels) {
    if (sl.strutCheck.urCombined > govStrut.strutCheck.urCombined) govStrut = sl;
    if (sl.walerCheck.urMax > govWaler.walerCheck.urMax) govWaler = sl;
  }

  // Factored ULS Wall Structural Check
  const M_sls = resChar.M_max_wall;
  const V_sls = resChar.V_max_wall;
  const Md_kNm_m = isPFM ? Math.max(resPfm.M_max_wall, inp.gammaFstr * M_sls) : inp.gammaFstr * M_sls;
  const Vd_kN_m  = isPFM ? Math.max(resPfm.V_max_wall, inp.gammaFstr * V_sls) : inp.gammaFstr * V_sls;

  const wallStruct = calcWallStructural({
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

  // Hydraulic seepage check: PFM uses Table 6.2 Note (1) γm = 0.67 (ic_d = 0.67*ic); GFM uses FOSmin
  const gammaMhyd = 0.67;
  const icDesign = gammaMhyd * ic;
  const hasSeepageHead = seepage.waterMode === 'seepage' && seepage.deltaH > 0.01;
  const urPipingPFM = hasSeepageHead ? (seepage.iSeep / Math.max(1e-6, icDesign)) : 0;
  const urPipingGFM = hasSeepageHead ? (inp.fosMin / Math.max(0.01, fosPiping)) : 0;
  const urPiping = isPFM ? urPipingPFM : urPipingGFM;

  // Overall governing check
  const checks = [
    { name: isPFM ? 'Toe Stability (PFM)' : 'Toe Stability (GFM)', ur: urToeGov },
    { name: 'Wall Flexure (ULS)', ur: wallStruct.urM },
    { name: 'Wall Shear (ULS)', ur: wallStruct.urV },
    { name: `Strut Buckling S${govStrut.level} (ULS)`, ur: govStrut.strutCheck.urCombined },
    { name: `Waler Beam S${govWaler.level} (ULS)`, ur: govWaler.walerCheck.urMax }
  ];
  if (hasSeepageHead) checks.push({ name: isPFM ? 'Hydraulic Piping (PFM γm=0.67)' : 'Hydraulic Exit Gradient (GFM Piping)', ur: urPiping });

  let gov = checks[0];
  for (const c of checks) if (c.ur > gov.ur) gov = c;

  const warnings = [];
  if (coeffChar.warning) warnings.push(coeffChar.warning);
  if (pipingBoiling) warnings.push(`Hydraulic exit gradient i = ${seepage.iSeep.toFixed(3)} exceeds ic = ${ic.toFixed(3)} — hydraulic boiling!`);
  if (govStrut.strutCheck.lambda > 180) warnings.push(`Strut slenderness λ = ${govStrut.strutCheck.lambda.toFixed(1)} exceeds 180 (HK CoP Steel 2011 Cl. 8.7.6); add intermediate king-post bracing.`);

  return {
    invalid: false,
    module: 'strutted',
    inputs: inp,
    geometry: { He: inp.He, D: inp.D, overdig: inp.overdig, Heff, Deff, L, Bexc: inp.Bexc, Sh: inp.Sh, struts, zBot },
    seepage: { ...seepage, gammaPrime, gammaMhyd, ic, icDesign, fosPiping, urPipingPFM, urPipingGFM, urPiping, hasSeepageHead, pipingBoiling },
    earth: { coeffChar, coeffPfm, phiD, cD, qD, pAppSoil_char, pAppWater_avg, pAppTotal_char },
    pfm: { res: resPfm, Dreq: reqPfm.Dreq, urToe: urToePfm, pass: urToePfm <= 1.0 },
    gfm: { res: resChar, Dreq: reqGfm.Dreq, fosToe: fosToeGfm, urToe: urToeGfm, pass: fosToeGfm >= inp.fosMin },
    governingApproach: inp.designApproach,
    urToeGov,
    reqDGov,
    thermal: { deltaT_C: inp.deltaT_C, kRestraint, F_temp_kN },
    strutLevels,
    govStrut,
    govWaler,
    actions: { M_sls, V_sls, M_pfm: resPfm.M_max_wall, V_pfm: resPfm.V_max_wall, Md_kNm_m, Vd_kN_m, z_Mmax: isPFM ? resPfm.z_Mmax : resChar.z_Mmax, z_Vmax: isPFM ? resPfm.z_Vmax : resChar.z_Vmax },
    wallStruct,
    profile: isPFM ? resPfm.profile : resChar.profile,
    warnings,
    summary: {
      pass: gov.ur <= 1.0 && !pipingBoiling,
      governingUR: gov.ur,
      governingName: gov.name
    }
  };
}
