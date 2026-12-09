// HK GEO Publication No. 1/2023 — Module 4: SLS Ground Deformation & 5A Monitoring Plan Engine
// Chapters 8, 9 & 10 + GEO Technical Guidance Note No. 54:
// Empirical δh & δv (δv ≈ 0.5 δh when > 0.1% He), Hsieh-Ou / Clough-O'Rourke Settlement Trough,
// Angular Distortion (Burland & Wroth) & 5A Control Mechanism (Alert, Alarm, Action 1, 2, 3).

import { isFinitePos, isFiniteNonNeg } from './elsCore.js';

// Empirical wall deflection ratio δh / He (%) — Clough & O'Rourke (1990) & HK Database (GEO Pub 1/2023 Ch. 8)
export const EMPIRICAL_DH_PCT = {
  diaphragm: { cdg: 0.15, stiff_clay: 0.22, soft_clay: 0.35, label: 'RC Diaphragm Wall (Stiff)' },
  secant:    { cdg: 0.22, stiff_clay: 0.32, soft_clay: 0.48, label: 'Secant / Pipe Pile Wall (Moderate-Stiff)' },
  sheetpile: { cdg: 0.30, stiff_clay: 0.45, soft_clay: 0.65, label: 'Steel Sheet Pile Wall (Flexible)' }
};

export const GROUND_LABELS = {
  cdg: 'CDG / Granular Fill (Drained)',
  stiff_clay: 'Stiff Clay / Alluvium',
  soft_clay: 'Soft Marine Clay / Reclamation'
};

export const RECEIVER_DEFAULTS = {
  road:         { label: 'General Ground / Road Pavement (Table 9.1)', tiltLimitInv: 300, capSettleMm: 50, capWaterM: 2.0 },
  piled_bldg:   { label: 'Building on Deep Piles',                     tiltLimitInv: 500, capSettleMm: 35, capWaterM: 1.5 },
  shallow_bldg: { label: 'Sensitive Building on Shallow Footings',     tiltLimitInv: 500, capSettleMm: 25, capWaterM: 1.0 },
  utility:      { label: 'Watermain / Sensitive Underground Utility',  tiltLimitInv: 350, capSettleMm: 25, capWaterM: 1.5 }
};

// 5A Tier Fractions relative to Action Level 3 (A3 = 100%) — GEO Pub 1/2023 Ch. 9 & TGN No. 54
export const FIVE_A_TIERS = [
  { key: 'alert', label: 'Alert',          labelZh: '警報 (Alert)',        frac: 0.50, css: 'level-alert',
    actionEn: 'Verify instrument reading; check calibration & review deformation rate trend.',
    actionZh: '覆核監測讀數及儀器校準，檢視變形速率趨勢。' },
  { key: 'alarm', label: 'Alarm',          labelZh: '警戒 (Alarm)',        frac: 0.65, css: 'level-alarm',
    actionEn: 'Increase monitoring frequency; notify AP / RSE / RGE & review construction sequence.',
    actionZh: '加密監測頻率，通知認可人士／註冊結構及岩土工程師並檢討施工次序。' },
  { key: 'act1',  label: 'Action Level 1', labelZh: '行動一級 (Action 1)', frac: 0.75, css: 'level-act1',
    actionEn: 'Conduct joint site inspection; back-analyse ELS model; ready contingency materials on site.',
    actionZh: '進行聯合地盤巡查、反分析 ELS 模型，並於地盤預備應變加固物料。' },
  { key: 'act2',  label: 'Action Level 2', labelZh: '行動二級 (Action 2)', frac: 0.85, css: 'level-act2',
    actionEn: 'Implement pre-agreed mitigation (additional props/preloading, grouting, recharge wells).',
    actionZh: '啟動預先協議之緩解措施（加設支撐／預壓、灌漿止水、回灌井等）。' },
  { key: 'act3',  label: 'Action Level 3', labelZh: '行動三級 (Action 3)', frac: 1.00, css: 'level-act3',
    actionEn: 'Suspend affected excavation stage; execute emergency stabilization & formal BD/GEO review.',
    actionZh: '暫停受影響階段之開挖工程，執行緊急穩定措施並提交屋宇署／土力工程處審閱。' }
];

/**
 * Normalized ground settlement factor f(x / He) using:
 * - 'spandrel' (Clough & O'Rourke 1990 / granular CDG): linear decay from 1.0 at x=0 to 0 at x=2*He.
 * - 'concave'  (Hsieh & Ou 1998 / propped clay):
 *     0 <= d/He <= 0.5 : 0.5 + (d/He)
 *     0.5 < d/He <= 2.0: 1.0 - 0.6*(d/He - 0.5)   (reaches 0.1 at d/He = 2.0)
 *     2.0 < d/He <= 3.0: 0.1*(3.0 - d/He)          (reaches 0 at d/He = 3.0)
 */
export function evalTroughNorm(x, He, shape = 'concave') {
  const r = x / Math.max(0.01, He);
  if (r < 0) return 0;
  if (shape === 'spandrel') {
    return r <= 2.0 ? Math.max(0, 1.0 - 0.5 * r) : 0;
  }
  // Concave (Hsieh & Ou 1998)
  if (r <= 0.5) return 0.5 + r;
  if (r <= 2.0) return 1.0 - 0.6 * (r - 0.5);
  if (r <= 3.0) return 0.1 * (3.0 - r);
  return 0;
}

function classify5A(reading, limitA3) {
  if (limitA3 <= 0) return { tierIndex: -1, key: 'normal', label: 'Normal', labelZh: '正常 (Normal)', css: 'level-normal', ratio: 0 };
  const ratio = reading / limitA3;
  let matched = null;
  let idx = -1;
  for (let i = 0; i < FIVE_A_TIERS.length; i++) {
    if (ratio >= FIVE_A_TIERS[i].frac - 1e-9) {
      matched = FIVE_A_TIERS[i];
      idx = i;
    }
  }
  if (!matched) {
    return { tierIndex: -1, key: 'normal', label: 'Normal', labelZh: '正常 (Normal)', css: 'level-normal', ratio };
  }
  return { tierIndex: idx, ...matched, ratio };
}

function classifyDamage(beta) {
  if (beta < 1 / 1000) return { cat: 'Negligible', catZh: '可忽略', severity: 'pass', desc: 'Hairline cracks < 0.1 mm (Burland & Wroth).' };
  if (beta < 1 / 500)  return { cat: 'Very Slight', catZh: '極輕微', severity: 'pass', desc: 'Fine cracks easily treated during normal redecoration.' };
  if (beta < 1 / 300)  return { cat: 'Slight', catZh: '輕微', severity: 'warn', desc: 'Serviceability boundary (1/500–1/300); cracks visible externally.' };
  if (beta < 1 / 150)  return { cat: 'Moderate', catZh: '中等', severity: 'fail', desc: 'Cracks require opening & patching; doors/windows stick.' };
  return { cat: 'Severe', catZh: '嚴重', severity: 'fail', desc: 'Structural distress risk; immediate mitigation required.' };
}

export function runMonitoringPlan(inp) {
  const errors = [];
  if (!isFinitePos(inp.He)) errors.push('Excavation depth He must be > 0 m.');
  if (!isFinitePos(inp.kvhRatio) || inp.kvhRatio > 2.0) errors.push('Settlement-to-deflection ratio δv/δh must be > 0 and ≤ 2.0.');
  if (inp.deflectionSource === 'custom' && !isFinitePos(inp.customDeltaH_mm)) {
    errors.push('Predicted wall deflection δh,max must be > 0 mm in custom mode.');
  }
  if (!isFiniteNonNeg(inp.receiverDist_m)) errors.push('Sensitive receiver distance xr must be ≥ 0 m.');
  if (!isFinitePos(inp.receiverSpan_m)) errors.push('Receiver foundation span Lspan must be > 0 m.');
  if (!isFinitePos(inp.limitSettleA3_mm)) errors.push('Action Level 3 ground settlement limit must be > 0 mm.');
  if (!isFinitePos(inp.limitDeflectA3_mm)) errors.push('Action Level 3 wall deflection limit must be > 0 mm.');
  if (!isFinitePos(inp.limitTiltA3_inv) || inp.limitTiltA3_inv < 50) errors.push('Action Level 3 angular distortion denominator (1/N) must be ≥ 50.');
  if (!isFinitePos(inp.limitWaterA3_m)) errors.push('Action Level 3 groundwater drawdown limit must be > 0 m.');
  if (!isFiniteNonNeg(inp.obsSettle_mm)) errors.push('Observed ground settlement must be ≥ 0 mm.');
  if (!isFiniteNonNeg(inp.obsDeflect_mm)) errors.push('Observed wall deflection must be ≥ 0 mm.');
  if (!isFiniteNonNeg(inp.obsDrawdown_m)) errors.push('Observed groundwater drawdown must be ≥ 0 m.');

  if (errors.length > 0) {
    return {
      invalid: true,
      errors,
      inputs: inp,
      summary: { pass: false, governingUR: null, governingName: 'Invalid Input' }
    };
  }

  // 1) Wall Deflection δh,max & Ground Settlement δv,max (GEO Pub 1/2023 Ch. 8)
  const wallCfg = EMPIRICAL_DH_PCT[inp.wallType] || EMPIRICAL_DH_PCT.diaphragm;
  const empPct = wallCfg[inp.groundType] ?? 0.20;
  const empDeltaH_mm = (empPct / 100) * inp.He * 1000;
  const deltaH_mm = inp.deflectionSource === 'custom' ? inp.customDeltaH_mm : empDeltaH_mm;
  const deltaH_pctHe = (deltaH_mm / (inp.He * 1000)) * 100;

  // Ch. 8 finding: when > 0.1% He, typical HK settlement is ~0.5 * deltaH (user ratio kvhRatio)
  const deltaV_mm = inp.kvhRatio * deltaH_mm;
  const deltaV_pctHe = (deltaV_mm / (inp.He * 1000)) * 100;

  // Reference 0.5% He empirical cap from GEO Pub 1/2023 Ch. 8 / 9
  const empiricalCap05_mm = 0.005 * inp.He * 1000;

  // 2) Settlement Trough & Receiver Assessment
  const shape = inp.troughShape || 'concave';
  const xInfluence = shape === 'spandrel' ? 2.0 * inp.He : 3.0 * inp.He;
  const troughPts = [];
  const Npts = 60;
  for (let i = 0; i <= Npts; i++) {
    const x = (xInfluence * i) / Npts;
    troughPts.push({ x, sv_mm: deltaV_mm * evalTroughNorm(x, inp.He, shape) });
  }

  const svNear_mm = deltaV_mm * evalTroughNorm(inp.receiverDist_m, inp.He, shape);
  const svFar_mm  = deltaV_mm * evalTroughNorm(inp.receiverDist_m + inp.receiverSpan_m, inp.He, shape);
  const diffSettle_mm = Math.abs(svNear_mm - svFar_mm);
  const betaReceiver = diffSettle_mm / (inp.receiverSpan_m * 1000);
  const betaInv = betaReceiver > 1e-7 ? Math.round(1 / betaReceiver) : 99999;
  const damageClass = classifyDamage(betaReceiver);

  // Maximum theoretical slope of the normalized trough
  const maxSlopeNorm = shape === 'spandrel' ? 0.5 : 1.0; // concave slope 1.0 in [0, 0.5He]
  const betaMaxTrough = (deltaV_mm * maxSlopeNorm) / (inp.He * 1000);
  const betaMaxInv = betaMaxTrough > 1e-7 ? Math.round(1 / betaMaxTrough) : 99999;

  // 3) Wall Deflection Depth Profile (synthetic propped bulging shape for SVG visualization)
  const wallPts = [];
  const zTotal = inp.He * 1.5; // illustrative wall length 1.5 He
  const zPeak = shape === 'spandrel' ? 0.0 : 0.72 * inp.He;
  for (let i = 0; i <= 40; i++) {
    const z = (zTotal * i) / 40;
    let norm;
    if (shape === 'spandrel') {
      norm = Math.pow(Math.max(0, 1 - z / zTotal), 1.8);
    } else {
      // Smooth propped wall bulge peaking near 0.72 He, small top deflection (~0.25) and 0 at toe
      if (z <= zPeak) {
        const t = z / Math.max(0.01, zPeak);
        norm = 0.22 + 0.78 * Math.sin(t * Math.PI / 2);
      } else {
        const t = (z - zPeak) / Math.max(0.01, zTotal - zPeak);
        norm = Math.cos(t * Math.PI / 2);
      }
    }
    wallPts.push({ z, dh_mm: deltaH_mm * Math.max(0, norm) });
  }

  // 4) 5A Trigger Table (GEO Pub 1/2023 Table 9.1 & TGN No. 54)
  const limitTiltRad = 1 / inp.limitTiltA3_inv;
  const triggerMatrix = FIVE_A_TIERS.map((tier) => ({
    ...tier,
    settle_mm: inp.limitSettleA3_mm * tier.frac,
    deflect_mm: inp.limitDeflectA3_mm * tier.frac,
    tilt_rad: limitTiltRad * tier.frac,
    tilt_inv: Math.round(inp.limitTiltA3_inv / tier.frac),
    water_m: inp.limitWaterA3_m * tier.frac
  }));

  // 5) SLS Design Prediction Checks against A3 limits
  const urSettlePred  = deltaV_mm / inp.limitSettleA3_mm;
  const urDeflectPred = deltaH_mm / inp.limitDeflectA3_mm;
  const urTiltPred    = betaReceiver / limitTiltRad;

  // 6) Live Site Monitoring Readings Status under 5A
  const statusSettle  = classify5A(inp.obsSettle_mm, inp.limitSettleA3_mm);
  const statusDeflect = classify5A(inp.obsDeflect_mm, inp.limitDeflectA3_mm);
  const statusWater   = classify5A(inp.obsDrawdown_m, inp.limitWaterA3_m);

  const liveStatuses = [
    { param: 'Ground Settlement', ...statusSettle, reading: `${inp.obsSettle_mm.toFixed(1)} mm`, limit: `${inp.limitSettleA3_mm.toFixed(1)} mm` },
    { param: 'Wall Deflection',   ...statusDeflect, reading: `${inp.obsDeflect_mm.toFixed(1)} mm`, limit: `${inp.limitDeflectA3_mm.toFixed(1)} mm` },
    { param: 'Groundwater Drawdown', ...statusWater, reading: `${inp.obsDrawdown_m.toFixed(2)} m`, limit: `${inp.limitWaterA3_m.toFixed(2)} m` }
  ];
  let worstLive = liveStatuses[0];
  for (const s of liveStatuses) if (s.tierIndex > worstLive.tierIndex || (s.tierIndex === worstLive.tierIndex && s.ratio > worstLive.ratio)) worstLive = s;

  // Governing SLS Design UR
  const slsChecks = [
    { name: 'Predicted Ground Settlement vs A3', ur: urSettlePred },
    { name: 'Predicted Wall Deflection vs A3',   ur: urDeflectPred },
    { name: 'Receiver Angular Distortion vs A3', ur: urTiltPred }
  ];
  let gov = slsChecks[0];
  for (const c of slsChecks) if (c.ur > gov.ur) gov = c;

  const warnings = [];
  if (deltaH_pctHe <= 0.1) {
    warnings.push('Predicted δh/He ≤ 0.1%: per GEO Pub 1/2023 Ch. 8, very small deformations show no apparent fixed correlation between δv and δh.');
  }
  if (inp.limitSettleA3_mm > empiricalCap05_mm + 0.1) {
    warnings.push(`Selected A3 settlement limit (${inp.limitSettleA3_mm.toFixed(1)} mm) exceeds 0.5% He (${empiricalCap05_mm.toFixed(1)} mm); verify receiver tolerance.`);
  }
  if (worstLive.tierIndex >= 2) {
    warnings.push(`LIVE SITE MONITORING AT ${worstLive.label.toUpperCase()} (${worstLive.param}): ${worstLive.actionEn}`);
  }

  return {
    invalid: false,
    module: 'monitoring',
    inputs: inp,
    deformation: {
      wallLabel: wallCfg.label,
      groundLabel: GROUND_LABELS[inp.groundType] || inp.groundType,
      empPct,
      empDeltaH_mm,
      deltaH_mm,
      deltaH_pctHe,
      deltaV_mm,
      deltaV_pctHe,
      empiricalCap05_mm,
      shape,
      xInfluence,
      troughPts,
      wallPts,
      zTotal
    },
    receiver: {
      cfg: RECEIVER_DEFAULTS[inp.receiverType] || RECEIVER_DEFAULTS.road,
      svNear_mm,
      svFar_mm,
      diffSettle_mm,
      betaReceiver,
      betaInv,
      betaMaxTrough,
      betaMaxInv,
      damageClass
    },
    fiveA: {
      triggerMatrix,
      liveStatuses,
      worstLive
    },
    slsChecks: { urSettlePred, urDeflectPred, urTiltPred },
    warnings,
    summary: {
      pass: gov.ur <= 1.0 && worstLive.tierIndex < 4,
      governingUR: gov.ur,
      governingName: gov.name
    }
  };
}
