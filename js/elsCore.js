// HK GEO Publication No. 1/2023 — Deep Excavation & ELS Core Engineering Library
// Shared geotechnical, hydraulic, steel (HK CoP Steel 2011) & RC (HK CoP Concrete 2013) primitives.

export const GAMMA_W = 9.81;      // Unit weight of water (kN/m^3)
export const E_STEEL_GPA = 205;   // HK CoP Steel 2011 Cl. 3.1.6 (205 GPa = 205,000 MPa)
export const DEG2RAD = Math.PI / 180;

// ==================== STANDARD HONG KONG ELS WALL SECTIONS ====================
// Properties expressed per linear metre of wall (/m)
export const WALL_SECTIONS = {
  'AU14':       { name: 'ArcelorMittal AU 14 (Sheet Pile)',     type: 'steel', Zx_cm3_m: 1410, Ix_cm4_m: 28680, Av_cm2_m: 62.0,  h_mm: 408,  mass_kg_m2: 103.8 },
  'AU18':       { name: 'ArcelorMittal AU 18 (Sheet Pile)',     type: 'steel', Zx_cm3_m: 1780, Ix_cm4_m: 39300, Av_cm2_m: 72.0,  h_mm: 441,  mass_kg_m2: 118.5 },
  'PU22':       { name: 'ArcelorMittal PU 22 (Sheet Pile)',     type: 'steel', Zx_cm3_m: 2200, Ix_cm4_m: 49460, Av_cm2_m: 82.0,  h_mm: 450,  mass_kg_m2: 143.6 },
  'PU28':       { name: 'ArcelorMittal PU 28 (Sheet Pile)',     type: 'steel', Zx_cm3_m: 2840, Ix_cm4_m: 64460, Av_cm2_m: 96.0,  h_mm: 454,  mass_kg_m2: 169.8 },
  'PU32':       { name: 'ArcelorMittal PU 32 (Sheet Pile)',     type: 'steel', Zx_cm3_m: 3200, Ix_cm4_m: 72320, Av_cm2_m: 108.0, h_mm: 452,  mass_kg_m2: 190.2 },
  'FSP-III':    { name: 'JIS FSP-III (Sheet Pile)',             type: 'steel', Zx_cm3_m: 1340, Ix_cm4_m: 16800, Av_cm2_m: 58.0,  h_mm: 250,  mass_kg_m2: 150.0 },
  'FSP-IV':     { name: 'JIS FSP-IV (Sheet Pile)',              type: 'steel', Zx_cm3_m: 2270, Ix_cm4_m: 38600, Av_cm2_m: 78.0,  h_mm: 340,  mass_kg_m2: 190.0 },
  'PP610x12.5': { name: 'Pipe Pile Ø610×12.5 @ 750 c/c',        type: 'steel', Zx_cm3_m: 4570, Ix_cm4_m: 139380, Av_cm2_m: 199.0, h_mm: 610, mass_kg_m2: 245.5 },
  'PP813x16':   { name: 'Pipe Pile Ø813×16.0 @ 950 c/c',        type: 'steel', Zx_cm3_m: 8190, Ix_cm4_m: 332900, Av_cm2_m: 268.0, h_mm: 813, mass_kg_m2: 330.0 },
  'RC-WALL':    { name: 'RC Diaphragm / Secant / Contiguous Wall', type: 'rc', Zx_cm3_m: 0,    Ix_cm4_m: 0,     Av_cm2_m: 0,     h_mm: 800, mass_kg_m2: 1960.0 }
};

// ==================== STANDARD HONG KONG STEEL STRUT SECTIONS ====================
// HK CoP Steel 2011 Table 8.7 strut curves: UC minor axis (y-y) -> curve 'c' (a0 = 5.5); Hot-finished CHS -> curve 'a' (a0 = 2.0)
export const STRUT_SECTIONS = {
  '254x254UC73':  { name: '254×254×73 UC',    A_cm2: 93.1,  ry_cm: 6.48, Sx_cm3: 992,  D_mm: 254.1, curve: 'c', a0: 5.5 },
  '305x305UC97':  { name: '305×305×97 UC',    A_cm2: 123.0, ry_cm: 7.69, Sx_cm3: 1590, D_mm: 307.9, curve: 'c', a0: 5.5 },
  '305x305UC118': { name: '305×305×118 UC',   A_cm2: 150.0, ry_cm: 7.77, Sx_cm3: 1960, D_mm: 314.5, curve: 'c', a0: 5.5 },
  '305x305UC158': { name: '305×305×158 UC',   A_cm2: 201.0, ry_cm: 7.90, Sx_cm3: 2680, D_mm: 327.1, curve: 'c', a0: 5.5 },
  '356x368UC129': { name: '356×368×129 UC',   A_cm2: 164.0, ry_cm: 9.43, Sx_cm3: 2480, D_mm: 355.6, curve: 'c', a0: 5.5 },
  '356x368UC153': { name: '356×368×153 UC',   A_cm2: 195.0, ry_cm: 9.49, Sx_cm3: 2960, D_mm: 362.0, curve: 'c', a0: 5.5 },
  '356x368UC177': { name: '356×368×177 UC',   A_cm2: 226.0, ry_cm: 9.55, Sx_cm3: 3460, D_mm: 368.2, curve: 'c', a0: 5.5 },
  '356x368UC202': { name: '356×368×202 UC',   A_cm2: 257.0, ry_cm: 9.60, Sx_cm3: 3970, D_mm: 374.6, curve: 'c', a0: 5.5 },
  'CHS406x12.5':  { name: 'CHS Ø406.4×12.5',  A_cm2: 155.0, ry_cm: 13.9, Sx_cm3: 1940, D_mm: 406.4, curve: 'a', a0: 2.0 },
  'CHS508x16':    { name: 'CHS Ø508.0×16.0',  A_cm2: 247.0, ry_cm: 17.4, Sx_cm3: 3890, D_mm: 508.0, curve: 'a', a0: 2.0 },
  'CHS610x16':    { name: 'CHS Ø610.0×16.0',  A_cm2: 299.0, ry_cm: 21.0, Sx_cm3: 5660, D_mm: 610.0, curve: 'a', a0: 2.0 }
};

// ==================== STANDARD HONG KONG STEEL WALER SECTIONS ====================
export const WALER_SECTIONS = {
  '305x305UC97':      { name: '305×305×97 UC',        Sx_cm3: 1590, Av_cm2: 30.5, D_mm: 307.9 },
  '305x305UC118':     { name: '305×305×118 UC',       Sx_cm3: 1960, Av_cm2: 37.7, D_mm: 314.5 },
  '356x368UC129':     { name: '356×368×129 UC',       Sx_cm3: 2480, Av_cm2: 37.0, D_mm: 355.6 },
  '356x368UC153':     { name: '356×368×153 UC',       Sx_cm3: 2960, Av_cm2: 44.5, D_mm: 362.0 },
  '406x178UB74':      { name: '406×178×74 UB',        Sx_cm3: 1500, Av_cm2: 39.2, D_mm: 412.8 },
  '457x191UB98':      { name: '457×191×98 UB',        Sx_cm3: 2230, Av_cm2: 53.3, D_mm: 467.2 },
  '533x210UB122':     { name: '533×210×122 UB',       Sx_cm3: 3200, Av_cm2: 69.2, D_mm: 544.5 },
  'TWIN-305UC118':    { name: 'Twin 305×305×118 UC',  Sx_cm3: 3920, Av_cm2: 75.4, D_mm: 314.5 },
  'TWIN-356UC153':    { name: 'Twin 356×368×153 UC',  Sx_cm3: 5920, Av_cm2: 89.0, D_mm: 362.0 }
};

// ==================== EARTH PRESSURE COEFFICIENTS (GEO PUB 1/2023 CH. 4) ====================
/**
 * Computes horizontal active/passive earth pressure coefficients for vertical wall, horizontal ground.
 * Rankine: exact closed form.
 * Coulomb: horizontal components Kah = Ka*cos(deltaA), Kph = Kp*cos(deltaP).
 * Wall friction deltaP is conservatively checked against phi/3 per GEO Pub 1/2023 Ch. 4 & Geoguide 1.
 */
export function calcEarthCoeffs({ phi_deg, deltaA_deg = 0, deltaP_deg = 0, method = 'rankine' }) {
  const phi = phi_deg * DEG2RAD;
  const K0 = 1 - Math.sin(phi);

  if (method === 'rankine' || phi_deg <= 0) {
    const Ka = Math.pow(Math.tan(Math.PI / 4 - phi / 2), 2);
    const Kp = Math.pow(Math.tan(Math.PI / 4 + phi / 2), 2);
    return {
      method: 'rankine',
      Kah: Ka,
      Kph: Kp,
      K0,
      Kac: 2 * Math.sqrt(Ka),
      Kpc: 2 * Math.sqrt(Kp),
      deltaA_used: 0,
      deltaP_used: 0,
      warning: null
    };
  }

  // Coulomb with vertical wall (alpha=90°) and horizontal ground (beta=0°)
  const dA = Math.min(Math.max(0, deltaA_deg), phi_deg * 0.67);
  const dP = Math.min(Math.max(0, deltaP_deg), phi_deg * 0.50);
  const dAr = dA * DEG2RAD;
  const dPr = dP * DEG2RAD;

  const numA = Math.cos(phi) * Math.cos(phi);
  const radA = Math.sqrt(Math.max(0, Math.sin(phi + dAr) * Math.sin(phi) / Math.cos(dAr)));
  const Kah = numA / Math.pow(1 + radA, 2);

  const radP = Math.sqrt(Math.max(0, Math.sin(phi + dPr) * Math.sin(phi) / Math.cos(dPr)));
  const denomP = Math.max(0.15, 1 - radP);
  const Kph = numA / (denomP * denomP);

  let warning = null;
  if (deltaP_deg > phi_deg / 3 + 0.01) {
    warning = `Wall friction δp = ${deltaP_deg.toFixed(1)}° exceeds φ'/3 (${(phi_deg / 3).toFixed(1)}°); Coulomb Kp can overestimate curved-surface passive resistance (GEO Pub 1/2023 Ch. 4).`;
  }

  return {
    method: 'coulomb',
    Kah,
    Kph,
    K0,
    Kac: 2 * Math.sqrt(Kah),
    Kpc: 2 * Math.sqrt(Kph),
    deltaA_used: dA,
    deltaP_used: dP,
    warning
  };
}

// ==================== GROUNDWATER & STEADY-STATE SEEPAGE (CH. 4 & 7) ====================
/**
 * Computes water pressure & seepage hydraulic gradient along an embedded wall.
 * He: excavation depth (m)
 * D: embedment depth below excavation level (m)
 * zwRet: depth of retained-side water table below ground level (m)
 * zwExc: depth of excavation-side water table below excavation level (m, >= 0)
 * waterMode: 'hydrostatic' | 'seepage'
 */
export function calcSeepageModel({ He, D, zwRet, zwExc = 0, waterMode = 'seepage' }) {
  const Lwall = He + D;
  const dRet = Math.max(0, Lwall - zwRet);           // Submerged depth on retained side
  const dExc = Math.max(0, D - zwExc);               // Submerged depth on excavated side
  const deltaH = Math.max(0, (He + zwExc) - zwRet);  // Net head difference across wall (m)
  const Lflow = dRet + dExc;                         // 1D linear flow path length around wall toe

  let iSeep = 0;
  let uToe_ret = GAMMA_W * dRet;
  let uToe_exc = GAMMA_W * dExc;

  if (waterMode === 'seepage' && deltaH > 0 && Lflow > 0) {
    iSeep = deltaH / Lflow;
    const uToe = (dRet > 0 && dExc > 0)
      ? (2 * GAMMA_W * dRet * dExc) / Lflow
      : GAMMA_W * dExc;
    uToe_ret = uToe;
    uToe_exc = uToe;
  }

  return {
    waterMode,
    Lwall,
    dRet,
    dExc,
    deltaH,
    Lflow,
    iSeep,
    uToe_ret,
    uToe_exc
  };
}

// ==================== STEEL STRUT BUCKLING (HK COP STEEL 2011 CL. 8.7.5–8.7.6) ====================
export function calcSteelStrut({ sectionKey, py_MPa = 355, Leff_m, Fs_kN, ecc_mm = 0 }) {
  const sec = STRUT_SECTIONS[sectionKey] || STRUT_SECTIONS['305x305UC118'];
  const E_MPa = E_STEEL_GPA * 1000;
  const ry_mm = sec.ry_cm * 10;
  const lambda = (Leff_m * 1000) / ry_mm;
  const lambda0 = 0.2 * Math.sqrt((Math.PI * Math.PI * E_MPa) / py_MPa);
  const pE = (Math.PI * Math.PI * E_MPa) / (lambda * lambda);
  const eta = Math.max(0, sec.a0 * (lambda - lambda0) / 1000);
  const phi = 0.5 * (py_MPa + (eta + 1) * pE);
  const pc = (pE * py_MPa) / (phi + Math.sqrt(Math.max(0, phi * phi - pE * py_MPa)));
  const Pc_kN = (sec.A_cm2 * 100 * pc) / 1000;

  const Me_kNm = Fs_kN * (ecc_mm / 1000);
  const Mc_kNm = (py_MPa * sec.Sx_cm3) / 1000; // Sx in cm^3 * MPa / 1000 = kNm
  const urAxial = Pc_kN > 0 ? Fs_kN / Pc_kN : 999;
  const urMoment = Mc_kNm > 0 ? Me_kNm / Mc_kNm : 0;
  const urCombined = urAxial + urMoment;

  return {
    section: sec,
    sectionKey,
    py_MPa,
    Leff_m,
    lambda,
    lambda0,
    pE,
    eta,
    phi,
    pc,
    Pc_kN,
    ecc_mm,
    Me_kNm,
    Mc_kNm,
    urAxial,
    urMoment,
    urCombined,
    pass: urCombined <= 1.0
  };
}

// ==================== STEEL WALER CHECK (HK COP STEEL 2011 CL. 8.2) ====================
export function calcSteelWaler({ sectionKey, py_MPa = 355, w_kN_m, span_m, continuous = true }) {
  const sec = WALER_SECTIONS[sectionKey] || WALER_SECTIONS['356x368UC153'];
  const kM = continuous ? 10 : 8;
  const kV = continuous ? 0.6 : 0.5;
  const Mw_kNm = (w_kN_m * span_m * span_m) / kM;
  const Vw_kN = kV * w_kN_m * span_m;
  const Mc_kNm = (py_MPa * sec.Sx_cm3) / 1000;
  const Vc_kN = (0.6 * py_MPa * sec.Av_cm2 * 100) / 1000;
  const urM = Mc_kNm > 0 ? Mw_kNm / Mc_kNm : 999;
  const urV = Vc_kN > 0 ? Vw_kN / Vc_kN : 999;
  return {
    section: sec,
    sectionKey,
    py_MPa,
    kM,
    kV,
    Mw_kNm,
    Vw_kN,
    Mc_kNm,
    Vc_kN,
    urM,
    urV,
    urMax: Math.max(urM, urV),
    pass: Math.max(urM, urV) <= 1.0
  };
}

// ==================== STRUCTURAL WALL SECTION CHECK (STEEL OR RC) ====================
/**
 * Checks 1 m strip of embedded wall (steel sheet pile/pipe pile OR RC diaphragm/secant wall).
 * HK CoP Steel 2011 Cl. 8.2 (steel) / HK CoP Concrete 2013 Cl. 6.1.2.4 & 6.1.2.5 (RC).
 */
export function calcWallStructural({
  wallSectionKey = 'PU28',
  py_MPa = 355,
  // RC wall inputs (used when wallSectionKey === 'RC-WALL')
  rcThickness_mm = 800,
  rcCover_mm = 75,
  rcBarDia_mm = 32,
  rcBarSpacing_mm = 150,
  fcu_MPa = 40,
  fy_MPa = 500,
  // Factored ULS actions per metre run
  Md_kNm_m,
  Vd_kN_m
}) {
  const sec = WALL_SECTIONS[wallSectionKey] || WALL_SECTIONS['PU28'];

  if (sec.type === 'steel') {
    const Mc_kNm_m = (py_MPa * sec.Zx_cm3_m) / 1000;
    const Vc_kN_m = (0.6 * py_MPa * sec.Av_cm2_m * 100) / 1000;
    const EI_kNm2_m = E_STEEL_GPA * 1e6 * (sec.Ix_cm4_m * 1e-8); // kPa * m^4/m = kN·m^2/m
    const urM = Mc_kNm_m > 0 ? Md_kNm_m / Mc_kNm_m : 999;
    const urV = Vc_kN_m > 0 ? Vd_kN_m / Vc_kN_m : 999;
    return {
      type: 'steel',
      section: sec,
      sectionKey: wallSectionKey,
      py_MPa,
      Md_kNm_m,
      Vd_kN_m,
      Mc_kNm_m,
      Vc_kN_m,
      EI_kNm2_m,
      urM,
      urV,
      urMax: Math.max(urM, urV),
      pass: Math.max(urM, urV) <= 1.0
    };
  }

  // RC Diaphragm / Secant / Contiguous Wall (HK CoP Concrete 2013 Cl. 6.1.2.4 & 6.1.2.5)
  const b = 1000; // mm
  const d = rcThickness_mm - rcCover_mm - rcBarDia_mm / 2;
  const As_mm2_m = (Math.PI * rcBarDia_mm * rcBarDia_mm / 4) * (1000 / rcBarSpacing_mm);
  const fcu_eff = Math.min(fcu_MPa, 40); // Table 6.3 cap for vc
  const Ec_GPa = 3.46 * Math.sqrt(fcu_MPa) + 3.21; // HK CoP Concrete 2013 Cl. 3.1.5
  const Ig_m4_m = (1.0 * Math.pow(rcThickness_mm / 1000, 3)) / 12;
  const EI_kNm2_m = 0.7 * Ec_GPa * 1e6 * Ig_m4_m; // 0.7 E_c I_g cracked SLS flexural rigidity

  // Flexural capacity Mu (HK CoP Concrete 2013 Cl. 6.1.2.4, gamma_s = 1.15 -> 0.87 fy)
  const T_N = 0.87 * fy_MPa * As_mm2_m;
  const x_mm = T_N / (0.45 * fcu_MPa * b * 0.9);
  const x_lim = 0.5 * d; // ductility limit x/d <= 0.5
  const z_mm = Math.min(0.95 * d, d - 0.45 * Math.min(x_mm, x_lim));
  const Mc_tension = (0.87 * fy_MPa * As_mm2_m * z_mm) / 1e6;
  const Mc_bal = (0.156 * fcu_MPa * b * d * d) / 1e6;
  const Mc_kNm_m = Math.min(Mc_tension, Mc_bal);

  // Shear capacity Vc (HK CoP Concrete 2013 Table 6.3)
  const rho_pct = Math.min(3.0, Math.max(0.15, (100 * As_mm2_m) / (b * d)));
  const sizeFactor = Math.max(1.0, Math.pow(400 / Math.max(1, d), 0.25));
  const vc_MPa = (0.79 * Math.pow(rho_pct, 1 / 3) * sizeFactor / 1.25) * Math.pow(fcu_eff / 25, 1 / 3);
  const Vc_kN_m = (vc_MPa * b * d) / 1000;
  const v_MPa = (Vd_kN_m * 1000) / (b * d);

  const urM = Mc_kNm_m > 0 ? Md_kNm_m / Mc_kNm_m : 999;
  const urV = Vc_kN_m > 0 ? Vd_kN_m / Vc_kN_m : 999;

  return {
    type: 'rc',
    section: sec,
    sectionKey: wallSectionKey,
    rcThickness_mm,
    rcCover_mm,
    rcBarDia_mm,
    rcBarSpacing_mm,
    fcu_MPa,
    fy_MPa,
    d_mm: d,
    As_mm2_m,
    rho_pct,
    z_mm,
    Ec_GPa,
    EI_kNm2_m,
    vc_MPa,
    v_MPa,
    Md_kNm_m,
    Vd_kN_m,
    Mc_kNm_m,
    Vc_kN_m,
    urM,
    urV,
    urMax: Math.max(urM, urV),
    pass: Math.max(urM, urV) <= 1.0
  };
}

// ==================== VALIDATION HELPER ====================
export function isFinitePos(v) {
  return typeof v === 'number' && Number.isFinite(v) && v > 0;
}
export function isFiniteNonNeg(v) {
  return typeof v === 'number' && Number.isFinite(v) && v >= 0;
}
export function fmt(v, d = 2) {
  if (!Number.isFinite(v)) return '—';
  return v.toFixed(d);
}
