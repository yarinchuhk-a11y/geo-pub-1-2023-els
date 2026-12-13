// HK GEO Publication No. 1/2023 — Module 3: Basal Heave, Piping & Hydraulic Uplift Engine
// Chapters 6 & 7: Bjerrum-Eide (1956), Terzaghi (1943), JSA Slip-Circle with Embedment,
// 1D/Terzaghi Seepage Piping & Impermeable Base Plug Hydraulic Uplift.

import { GAMMA_W, isFinitePos, isFiniteNonNeg } from './elsCore.js';

export function runHydraulicAndHeave(inp) {
  const errors = [];
  if (!isFinitePos(inp.He)) errors.push('Excavation depth He must be > 0 m.');
  if (!isFinitePos(inp.D)) errors.push('Wall embedment depth D must be > 0 m.');
  if (!isFinitePos(inp.Bexc)) errors.push('Excavation width B must be > 0 m.');
  if (!isFinitePos(inp.Lexc)) errors.push('Excavation length L must be > 0 m.');
  if (isFinitePos(inp.Bexc) && isFinitePos(inp.Lexc) && inp.Lexc < inp.Bexc) {
    errors.push('Excavation length L must be ≥ width B (set B as the shorter plan dimension).');
  }
  if (!isFiniteNonNeg(inp.q)) errors.push('Surface surcharge q must be ≥ 0 kPa.');
  if (!isFiniteNonNeg(inp.zwRet)) errors.push('Retained groundwater depth zw,ret must be ≥ 0 m.');
  if (!isFiniteNonNeg(inp.zwExc)) errors.push('Excavation groundwater depth zw,exc must be ≥ 0 m.');
  if (!isFinitePos(inp.gammaSat) || inp.gammaSat <= GAMMA_W + 0.5 || inp.gammaSat > 26) {
    errors.push('Saturated soil unit weight γsat must be > 10.3 and ≤ 26 kN/m³.');
  }
  if (!isFinitePos(inp.fosMin) || inp.fosMin < 1.0) errors.push('Required minimum FOS must be ≥ 1.0.');

  if (inp.enableHeave) {
    if (!isFinitePos(inp.su)) errors.push('Undrained shear strength su must be > 0 kPa when Basal Heave is enabled.');
    if (!isFinitePos(inp.gammaClay) || inp.gammaClay < 12 || inp.gammaClay > 24) errors.push('Clay unit weight γclay must be between 12 and 24 kN/m³.');
    if (!isFinitePos(inp.tHard)) errors.push('Depth to hard stratum below formation T_hard must be > 0 m.');
    if (!isFiniteNonNeg(inp.hsStrut) || (isFinitePos(inp.He) && inp.hsStrut >= inp.He)) {
      errors.push('Height of lowest strut above formation hs must be ≥ 0 and < He.');
    }
    if (!isFinitePos(inp.gammaMsu) || inp.gammaMsu < 1.0) errors.push('PFM undrained strength factor γm,su must be ≥ 1.0.');
    if (!isFinitePos(inp.gammaFq) || inp.gammaFq < 1.0) errors.push('PFM surcharge factor γf,q must be ≥ 1.0.');
  }

  if (inp.enableUplift) {
    if (!isFinitePos(inp.tPlug)) errors.push('Impermeable plug thickness t_plug must be > 0 m.');
    if (!isFinitePos(inp.gammaPlug) || inp.gammaPlug <= GAMMA_W + 0.5) errors.push('Plug unit weight γplug must be > 10.3 kN/m³.');
    if (!isFiniteNonNeg(inp.zwArt)) errors.push('Aquifer piezometric depth zw,art must be ≥ 0 m.');
    if (!isFiniteNonNeg(inp.qBallast)) errors.push('Base ballast / slab surcharge must be ≥ 0 kPa.');
  }

  if (!inp.enablePiping && !inp.enableUplift && !inp.enableHeave) {
    errors.push('Enable at least one stability check (Piping, Uplift, or Basal Heave).');
  }

  if (errors.length > 0) {
    return {
      invalid: true,
      errors,
      inputs: inp,
      summary: { pass: false, governingUR: null, governingName: 'Invalid Input' }
    };
  }

  const isPFM = inp.designApproach === 'PFM';
  const gammaMhyd = 0.67; // GEO Pub 1/2023 Table 6.2 Note (1): γm = 0.67 applied to stabilising effective vertical stress / plug weight for hydraulic failure under PFM
  const checks = [];

  // ==================== 3A. PIPING / HYDRAULIC BOILING (GRANULAR SOIL, CH. 6 & 7) ====================
  const dRet = Math.max(0, inp.He + inp.D - inp.zwRet);
  const dExc = Math.max(0, inp.D - inp.zwExc);
  const deltaH = Math.max(0, (inp.He + inp.zwExc) - inp.zwRet);
  const Lflow = dRet + dExc;
  const iExit = (deltaH > 0 && Lflow > 0) ? (deltaH / Lflow) : 0;
  const gammaPrime = inp.gammaSat - GAMMA_W;
  const ic = gammaPrime / GAMMA_W;
  const icDesign = gammaMhyd * ic; // PFM Table 6.2 Note (1): 0.67 * ic
  const fosPiping1D = iExit > 1e-6 ? (ic / iExit) : 99.9;
  const urPiping1D_PFM = deltaH > 0 ? (iExit / Math.max(1e-6, icDesign)) : 0;

  // Terzaghi (1943) soil prism (D x D/2) on passive side
  const hToeExcess = (deltaH > 0 && Lflow > 0) ? (deltaH * dExc / Lflow) : 0;
  const Wprism = gammaPrime * inp.D * (inp.D / 2);
  const WprismDesign = gammaMhyd * Wprism; // PFM Table 6.2 Note (1): 0.67 * W'
  const Uprism = GAMMA_W * hToeExcess * (inp.D / 2);
  const fosTerzaghiPrism = Uprism > 1e-6 ? (Wprism / Uprism) : 99.9;
  const urTerzaghi_PFM = Uprism > 1e-6 ? (Uprism / Math.max(1e-6, WprismDesign)) : 0;

  // Minimum embedment Dmin: PFM uses ic_d = 0.67 * ic; GFM uses FOSmin
  const effReqFactorPip = isPFM ? (1 / gammaMhyd) : inp.fosMin;
  const LflowReq = deltaH > 0 ? (effReqFactorPip * deltaH / ic) : 0;
  const DminPiping = deltaH > 0 ? Math.max(0, 0.5 * (LflowReq - (inp.He - inp.zwRet - inp.zwExc))) : 0;
  const fosPipingGov = Math.min(fosPiping1D, fosTerzaghiPrism);
  const urPiping_GFM = deltaH > 0 ? (inp.fosMin / Math.max(0.001, fosPipingGov)) : 0;
  const urPiping_PFM = deltaH > 0 ? Math.max(urPiping1D_PFM, urTerzaghi_PFM) : 0;
  const urPiping = isPFM ? urPiping_PFM : urPiping_GFM;

  const piping = {
    enabled: !!inp.enablePiping,
    gammaMhyd,
    dRet, dExc, deltaH, Lflow, iExit, gammaPrime, ic, icDesign,
    hToeExcess, Wprism, WprismDesign, Uprism,
    fosPiping1D, fosTerzaghiPrism, fosPipingGov,
    ur1D_PFM: urPiping1D_PFM, urTerz_PFM: urTerzaghi_PFM,
    urGFM: urPiping_GFM, urPFM: urPiping_PFM,
    DminPiping,
    ur: urPiping,
    pass: !inp.enablePiping || urPiping <= 1.0
  };
  if (inp.enablePiping) {
    checks.push({ name: isPFM ? 'Piping / Hydraulic Boiling (PFM Tbl 6.2 Note 1)' : 'Piping / Hydraulic Boiling (GFM Ch. 7)', ur: urPiping });
  }

  // ==================== 3B. HYDRAULIC UPLIFT OF IMPERMEABLE BASE PLUG (CH. 6 & 7) ====================
  const hPiezo = Math.max(0, inp.He + inp.tPlug - inp.zwArt);
  const uBase = GAMMA_W * hPiezo;
  const Wplug = inp.gammaPlug * inp.tPlug + inp.qBallast;
  const WplugDesign = gammaMhyd * Wplug; // PFM Table 6.2 Note (1): 0.67 * W_plug
  const fosUplift = uBase > 1e-6 ? (Wplug / uBase) : 99.9;
  const urUplift_GFM = uBase > 1e-6 ? (inp.fosMin / Math.max(0.001, fosUplift)) : 0;
  const urUplift_PFM = uBase > 1e-6 ? (uBase / Math.max(1e-6, WplugDesign)) : 0;
  const urUplift = isPFM ? urUplift_PFM : urUplift_GFM;

  // Required plug thickness: PFM solves 0.67*(gammaPlug*t + qBallast) = gammaW*(He + t - zwArt); GFM solves Wplug = fosMin*uBase
  const denomT = isPFM ? (gammaMhyd * inp.gammaPlug - GAMMA_W) : (inp.gammaPlug - inp.fosMin * GAMMA_W);
  const tPlugReq = (denomT > 0.1 && inp.He > inp.zwArt)
    ? Math.max(0, (isPFM ? (GAMMA_W * (inp.He - inp.zwArt) - gammaMhyd * inp.qBallast) : (inp.fosMin * GAMMA_W * (inp.He - inp.zwArt) - inp.qBallast)) / denomT)
    : null;

  const uplift = {
    enabled: !!inp.enableUplift,
    gammaMhyd,
    hPiezo, uBase, Wplug, WplugDesign,
    fosUplift,
    urGFM: urUplift_GFM, urPFM: urUplift_PFM,
    tPlugReq,
    ur: urUplift,
    pass: !inp.enableUplift || urUplift <= 1.0
  };
  if (inp.enableUplift) {
    checks.push({ name: isPFM ? 'Hydraulic Uplift of Base Plug (PFM Tbl 6.2 Note 1)' : 'Hydraulic Uplift of Base Plug (GFM Ch. 7)', ur: urUplift });
  }

  // ==================== 3C. BASAL HEAVE IN COHESIVE SOIL (CH. 6 & 7) ====================
  const HB = inp.He / inp.Bexc;
  const BL = inp.Bexc / inp.Lexc;

  // 1) Bjerrum & Eide (1956)
  const NcStrip = 5.14 * (1 + 0.2 * Math.min(2.3, HB));
  const scShape = 1 + 0.2 * Math.min(1.0, BL);
  const NcBE = NcStrip * scShape;
  const qDriveChar = inp.gammaClay * inp.He + inp.q;
  const fosBE_GFM = qDriveChar > 1e-6 ? (NcBE * inp.su) / qDriveChar : 99.9;
  const urBE_GFM = inp.fosMin / Math.max(0.001, fosBE_GFM);

  const suD = inp.su / inp.gammaMsu;
  const qDrivePFM = inp.gammaClay * inp.He + inp.gammaFq * inp.q;
  const urBE_PFM = (NcBE * suD) > 1e-6 ? (qDrivePFM / (NcBE * suD)) : 999;

  // 2) Terzaghi (1943) with hard stratum cap T_hard
  const B1 = Math.min(0.7 * inp.Bexc, inp.tHard);
  const sigmaNetChar = Math.max(0.1, qDriveChar - (inp.su * inp.He) / B1);
  const fosTerz_GFM = (5.7 * inp.su) / sigmaNetChar;
  const urTerz_GFM = inp.fosMin / Math.max(0.001, fosTerz_GFM);

  const sigmaNetPFM = Math.max(0.1, qDrivePFM - (suD * inp.He) / B1);
  const urTerz_PFM = (5.7 * suD) > 1e-6 ? (sigmaNetPFM / (5.7 * suD)) : 999;

  // 3) Modified Slip-Circle with Wall Embedment (JSA 1988 / GEO Pub 1/2023 Ch. 7)
  // Center at lowest strut (hs above formation), radius r = hs + min(D, tHard)
  const dArc = Math.min(inp.D, inp.tHard);
  const rSlip = inp.hsStrut + dArc;
  const rh = Math.sqrt(Math.max(1e-4, rSlip * rSlip - inp.hsStrut * inp.hsStrut));
  const alphaRad = Math.acos(Math.min(1, Math.max(0, inp.hsStrut / Math.max(1e-6, rSlip))));
  const thetaTotal = Math.PI / 2 + alphaRad; // radians
  const Mr_GFM = inp.su * rSlip * rSlip * thetaTotal;
  const Md_GFM = qDriveChar * (rh * rh) / 2;
  const fosSlip_GFM = Md_GFM > 1e-6 ? (Mr_GFM / Md_GFM) : 99.9;
  const urSlip_GFM = inp.fosMin / Math.max(0.001, fosSlip_GFM);

  const Mr_PFM = suD * rSlip * rSlip * thetaTotal;
  const Md_PFM = qDrivePFM * (rh * rh) / 2;
  const urSlip_PFM = Mr_PFM > 1e-6 ? (Md_PFM / Mr_PFM) : 999;

  // Governing Basal Heave UR according to active design approach (GFM or PFM)
  // Note: Bjerrum-Eide governs general soft clay; Slip-Circle reflects wall penetration D.
  // Report Bjerrum-Eide as primary classical check (conservative when wall doesn't reach hard stratum)
  // and Slip-Circle as embedment-assisted check, governing = selected method (default Bjerrum-Eide or user choice).
  const heaveMethod = inp.heaveMethod || 'bjerrum';
  let urHeaveGov, fosHeaveGov, heaveMethodLabel;
  if (heaveMethod === 'terzaghi') {
    urHeaveGov = isPFM ? urTerz_PFM : urTerz_GFM;
    fosHeaveGov = fosTerz_GFM;
    heaveMethodLabel = 'Terzaghi (1943)';
  } else if (heaveMethod === 'slipcircle') {
    urHeaveGov = isPFM ? urSlip_PFM : urSlip_GFM;
    fosHeaveGov = fosSlip_GFM;
    heaveMethodLabel = 'Slip-Circle with Embedment (JSA)';
  } else {
    urHeaveGov = isPFM ? urBE_PFM : urBE_GFM;
    fosHeaveGov = fosBE_GFM;
    heaveMethodLabel = 'Bjerrum & Eide (1956)';
  }

  const heave = {
    enabled: !!inp.enableHeave,
    method: heaveMethod,
    methodLabel: heaveMethodLabel,
    HB, BL, NcStrip, scShape, NcBE,
    qDriveChar, qDrivePFM, suD,
    bjerrum: { fosGFM: fosBE_GFM, urGFM: urBE_GFM, urPFM: urBE_PFM },
    terzaghi: { B1, sigmaNetChar, sigmaNetPFM, fosGFM: fosTerz_GFM, urGFM: urTerz_GFM, urPFM: urTerz_PFM },
    slipCircle: { dArc, rSlip, rh, alphaDeg: alphaRad * 180 / Math.PI, thetaDeg: thetaTotal * 180 / Math.PI, Mr_GFM, Md_GFM, Mr_PFM, Md_PFM, fosGFM: fosSlip_GFM, urGFM: urSlip_GFM, urPFM: urSlip_PFM },
    fosGov: fosHeaveGov,
    urGov: urHeaveGov,
    pass: !inp.enableHeave || urHeaveGov <= 1.0
  };

  if (inp.enableHeave) {
    checks.push({ name: `Basal Heave — ${heaveMethodLabel} (${inp.designApproach})`, ur: urHeaveGov });
  }

  let gov = checks[0];
  for (const c of checks) if (c.ur > gov.ur) gov = c;

  const warnings = [];
  if (inp.enableUplift && denomT <= 0.1) {
    warnings.push(`Plug unit weight γplug (${inp.gammaPlug} kN/m³) ≤ FOSmin × γw (${(inp.fosMin * GAMMA_W).toFixed(2)} kN/m³): increasing plug thickness alone cannot achieve FOS = ${inp.fosMin}; relief wells / tension piles / dewatering required.`);
  }
  if (inp.enablePiping && iExit >= ic) {
    warnings.push(`Exit gradient i = ${iExit.toFixed(3)} ≥ critical gradient ic = ${ic.toFixed(3)} — immediate boiling/piping instability!`);
  }
  if (inp.enableHeave && isPFM && inp.gammaMsu < 2.0) {
    warnings.push(`γm,su = ${inp.gammaMsu.toFixed(2)} < 2.0: per GEO Pub 1/2023 Ch. 6, reducing γm,su toward 1.5 requires site-specific calibrated CPT + laboratory test data.`);
  }

  return {
    invalid: false,
    module: 'hydraulic',
    inputs: inp,
    governingApproach: inp.designApproach,
    piping,
    uplift,
    heave,
    warnings,
    summary: {
      pass: gov.ur <= 1.0,
      governingUR: gov.ur,
      governingName: gov.name
    }
  };
}
