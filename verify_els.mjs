// Automated Verification Suite — HK GEO Publication No. 1/2023 ELS Designer
// Run with: /System/Library/Frameworks/JavaScriptCore.framework/Versions/A/Helpers/jsc -m verify_els.mjs

import { calcEarthCoeffs, calcSeepageModel, calcSteelStrut, calcWallStructural } from './js/elsCore.js';
import { runCantileverWall } from './js/cantileverEngine.js';
import { runStruttedWall } from './js/struttedEngine.js';
import { runHydraulicAndHeave } from './js/hydraulicEngine.js';
import { runMonitoringPlan } from './js/monitoringEngine.js';
import {
  renderCantileverSectionSvg,
  renderStruttedSectionSvg,
  renderWallMVSvg,
  renderHydraulicSvg,
  renderTroughSvg,
  renderWallDeflectionSvg
} from './js/elsSvg.js';
import { buildElsWorkbookBytes } from './js/exportExcel.js';
import { PRESETS } from './js/app.js';

let passed = 0, failed = 0;

function assert(cond, msg) {
  if (cond) {
    passed++;
  } else {
    failed++;
    print(`FAIL: ${msg}`);
  }
}

function assertClose(a, b, tol, msg) {
  const ok = Number.isFinite(a) && Number.isFinite(b) && Math.abs(a - b) <= tol;
  if (ok) passed++;
  else {
    failed++;
    print(`FAIL: ${msg} (got ${a}, expected ${b} ± ${tol})`);
  }
}

function checkSvgClean(svg, label) {
  assert(typeof svg === 'string' && svg.includes('<svg') && svg.includes('</svg>'), `${label}: valid SVG wrapper`);
  assert(!svg.includes('NaN'), `${label}: no NaN in SVG`);
  assert(!svg.includes('undefined'), `${label}: no undefined in SVG`);
}

// ==================== 1. CORE PRIMITIVES ====================
const rk30 = calcEarthCoeffs({ phi_deg: 30, method: 'rankine' });
assertClose(rk30.Kah, 1 / 3, 1e-6, 'Rankine Ka(30°) = 1/3');
assertClose(rk30.Kph, 3.0, 1e-6, 'Rankine Kp(30°) = 3.0');
assertClose(rk30.K0, 0.5, 1e-6, 'Jaky K0(30°) = 0.5');

const cb35 = calcEarthCoeffs({ phi_deg: 35, deltaA_deg: 17.5, deltaP_deg: 35 / 3, method: 'coulomb' });
assert(cb35.Kah < calcEarthCoeffs({ phi_deg: 35, method: 'rankine' }).Kah, 'Coulomb Kah < Rankine Ka with wall friction');
assert(cb35.Kph > calcEarthCoeffs({ phi_deg: 35, method: 'rankine' }).Kph, 'Coulomb Kph > Rankine Kp with wall friction');
assert(cb35.warning === null, 'Coulomb δp = φ/3 triggers no excessive wall friction warning');

const cbWarn = calcEarthCoeffs({ phi_deg: 35, deltaA_deg: 17.5, deltaP_deg: 17.5, method: 'coulomb' });
assert(cbWarn.warning !== null, 'Coulomb δp = φ/2 triggers GEO Pub 1/2023 Ch. 4 warning');

const seep = calcSeepageModel({ He: 6, D: 6, zwRet: 2, zwExc: 0, waterMode: 'seepage' });
assertClose(seep.deltaH, 4.0, 1e-6, 'Seepage Δh = 4.0 m');
assertClose(seep.Lflow, 16.0, 1e-6, 'Seepage Lflow = dRet(10) + dExc(6) = 16.0 m');
assertClose(seep.iSeep, 0.25, 1e-6, 'Seepage gradient i = 0.25');
assertClose(seep.uToe_ret, seep.uToe_exc, 1e-6, 'Seepage pore pressure continuous at wall toe');
assertClose(seep.uToe_ret, 2 * 9.81 * 10 * 6 / 16, 1e-4, 'Seepage toe pore pressure matches exact formula');

// HK CoP Steel 2011 Strut Buckling sanity (305x305 UC 118, py=355, Leff=6m)
const strutTest = calcSteelStrut({ sectionKey: '305x305UC118', py_MPa: 355, Leff_m: 6.0, Fs_kN: 1500, ecc_mm: 30 });
assertClose(strutTest.lambda, 6000 / 77.7, 0.1, 'Strut slenderness λ = Leff/ry');
assert(strutTest.pc > 150 && strutTest.pc < 355, `Strut pc reasonable (${strutTest.pc.toFixed(1)} MPa)`);
assert(strutTest.Pc_kN > 2500 && strutTest.Pc_kN < 4500, `305UC118 Pc reasonable (${strutTest.Pc_kN.toFixed(0)} kN)`);

// RC Wall Structural Check sanity
const rcTest = calcWallStructural({
  wallSectionKey: 'RC-WALL', rcThickness_mm: 800, rcCover_mm: 75, rcBarDia_mm: 32,
  rcBarSpacing_mm: 150, fcu_MPa: 40, fy_MPa: 500, Md_kNm_m: 600, Vd_kN_m: 250
});
assertClose(rcTest.d_mm, 709, 0.1, 'RC effective depth d = 709 mm');
assert(rcTest.Mc_kNm_m > 1200 && rcTest.Mc_kNm_m < 1800, `RC 800mm T32@150 Mu reasonable (${rcTest.Mc_kNm_m.toFixed(0)} kNm/m)`);
assert(rcTest.pass, 'RC wall passes 600 kNm/m & 250 kN/m');

// ==================== 2. ALL 12 PRESETS PASS & GENERATE CLEAN SVGS & XLSX ====================
for (const p of PRESETS.cantilever) {
  const res = runCantileverWall(p.data);
  assert(!res.invalid, `Cantilever preset ${p.id} valid`);
  assert(res.summary.pass, `Cantilever preset ${p.id} PASS (UR=${res.summary.governingUR?.toFixed(3)}, gov=${res.summary.governingName})`);
  checkSvgClean(renderCantileverSectionSvg(res), `Cantilever section ${p.id}`);
  checkSvgClean(renderWallMVSvg(res), `Cantilever MV ${p.id}`);
  const xlsx = buildElsWorkbookBytes('cantilever', res);
  assert(xlsx instanceof Uint8Array && xlsx.length > 3000 && xlsx[0] === 0x50 && xlsx[1] === 0x4B, `Cantilever ${p.id} XLSX valid ZIP`);
}

for (const p of PRESETS.strutted) {
  const res = runStruttedWall(p.data);
  assert(!res.invalid, `Strutted preset ${p.id} valid`);
  assert(res.summary.pass, `Strutted preset ${p.id} PASS (UR=${res.summary.governingUR?.toFixed(3)}, gov=${res.summary.governingName})`);
  checkSvgClean(renderStruttedSectionSvg(res), `Strutted section ${p.id}`);
  checkSvgClean(renderWallMVSvg(res), `Strutted MV ${p.id}`);
  const xlsx = buildElsWorkbookBytes('strutted', res);
  assert(xlsx instanceof Uint8Array && xlsx.length > 3000 && xlsx[0] === 0x50 && xlsx[1] === 0x4B, `Strutted ${p.id} XLSX valid ZIP`);
}

for (const p of PRESETS.hydraulic) {
  const res = runHydraulicAndHeave(p.data);
  assert(!res.invalid, `Hydraulic preset ${p.id} valid`);
  assert(res.summary.pass, `Hydraulic preset ${p.id} PASS (UR=${res.summary.governingUR?.toFixed(3)}, gov=${res.summary.governingName})`);
  checkSvgClean(renderHydraulicSvg(res), `Hydraulic SVG ${p.id}`);
  const xlsx = buildElsWorkbookBytes('hydraulic', res);
  assert(xlsx instanceof Uint8Array && xlsx.length > 2500 && xlsx[0] === 0x50 && xlsx[1] === 0x4B, `Hydraulic ${p.id} XLSX valid ZIP`);
}

for (const p of PRESETS.monitoring) {
  const res = runMonitoringPlan(p.data);
  assert(!res.invalid, `Monitoring preset ${p.id} valid`);
  assert(res.summary.pass, `Monitoring preset ${p.id} PASS (UR=${res.summary.governingUR?.toFixed(3)}, gov=${res.summary.governingName})`);
  checkSvgClean(renderTroughSvg(res), `Monitoring Trough SVG ${p.id}`);
  checkSvgClean(renderWallDeflectionSvg(res), `Monitoring Deflection SVG ${p.id}`);
  const xlsx = buildElsWorkbookBytes('monitoring', res);
  assert(xlsx instanceof Uint8Array && xlsx.length > 2500 && xlsx[0] === 0x50 && xlsx[1] === 0x4B, `Monitoring ${p.id} XLSX valid ZIP`);
}

// ==================== 3. PHYSICAL SENSITIVITY & MONOTONICITY ====================
const cwBase = runCantileverWall(PRESETS.cantilever[0].data);
const cwDeep = runCantileverWall({ ...PRESETS.cantilever[0].data, D: 8.5 });
assert(cwDeep.pfm.urEmbed < cwBase.pfm.urEmbed, 'Deeper embedment D strictly reduces cantilever toe UR');
const cwShallow = runCantileverWall({ ...PRESETS.cantilever[0].data, D: 2.0 });
assert(!cwShallow.summary.pass && cwShallow.pfm.urEmbed > 1.0, 'Insufficient embedment D=2.0m properly triggers FAIL');

const stBase = runStruttedWall(PRESETS.strutted[0].data);
const stTemp = runStruttedWall({ ...PRESETS.strutted[0].data, deltaT_C: 20 });
assert(stTemp.govStrut.Fs_uls_kN > stBase.govStrut.Fs_uls_kN, 'Positive ΔT increases strut axial load');

const hyClay = runHydraulicAndHeave(PRESETS.hydraulic[1].data);
assert(hyClay.heave.NcBE >= 5.14 && hyClay.heave.NcBE <= 9.0, `Bjerrum-Eide Nc in [5.14, 9.0] (${hyClay.heave.NcBE.toFixed(2)})`);
const hyWeak = runHydraulicAndHeave({ ...PRESETS.hydraulic[1].data, su: 15 });
assert(!hyWeak.heave.pass && !hyWeak.summary.pass, 'Very soft clay su=15 kPa fails basal heave');

// Audit Regression: GEO Pub 1/2023 Table 6.2 Note (1) PFM γm = 0.67 for Piping & Uplift vs GFM FOSmin
const hyPipPfm = runHydraulicAndHeave({ ...PRESETS.hydraulic[0].data, designApproach: 'PFM', fosMin: 1.5 });
const hyPipGfm = runHydraulicAndHeave({ ...PRESETS.hydraulic[0].data, designApproach: 'GFM', fosMin: 1.5 });
assert(Math.abs(hyPipPfm.piping.icDesign - 0.67 * hyPipPfm.piping.ic) < 1e-6, 'PFM piping applies Table 6.2 Note (1) γm = 0.67 to ic');
assert(Math.abs(hyPipPfm.piping.ur - hyPipPfm.piping.urPFM) < 1e-6 && Math.abs(hyPipPfm.piping.ur - hyPipGfm.piping.ur) > 1e-4, 'PFM piping UR uses γm = 0.67 (distinct from GFM FOSmin)');
const hyUpPfm = runHydraulicAndHeave({ ...PRESETS.hydraulic[2].data, designApproach: 'PFM', fosMin: 1.5 });
const hyUpGfm = runHydraulicAndHeave({ ...PRESETS.hydraulic[2].data, designApproach: 'GFM', fosMin: 1.5 });
assert(Math.abs(hyUpPfm.uplift.WplugDesign - 0.67 * hyUpPfm.uplift.Wplug) < 1e-6, 'PFM uplift applies Table 6.2 Note (1) γm = 0.67 to W_plug');
assert(Math.abs(hyUpPfm.uplift.ur - (hyUpPfm.uplift.uBase / hyUpPfm.uplift.WplugDesign)) < 1e-6 && Math.abs(hyUpPfm.uplift.ur - hyUpGfm.uplift.ur) > 1e-4, 'PFM uplift UR = ub / (0.67*W_plug) (distinct from GFM FOSmin)');

const mon = runMonitoringPlan(PRESETS.monitoring[0].data);
for (let i = 1; i < mon.fiveA.triggerMatrix.length; i++) {
  assert(mon.fiveA.triggerMatrix[i].settle_mm > mon.fiveA.triggerMatrix[i - 1].settle_mm, `5A tier ${i} strictly increasing`);
}
const monA3 = runMonitoringPlan({ ...PRESETS.monitoring[0].data, obsSettle_mm: 31.0 });
assert(monA3.fiveA.worstLive.key === 'act3' && !monA3.summary.pass, 'Observed settlement exceeding A3 triggers Action Level 3 FAIL');

// ==================== 4. STRICT INVALID INPUT GUARDS ====================
const badCw0 = runCantileverWall({ ...PRESETS.cantilever[0].data, He: 0 });
assert(badCw0.invalid && !badCw0.summary.pass, 'Cantilever He=0 rejected (no PASS)');
const badCwOv = runCantileverWall({ ...PRESETS.cantilever[0].data, D: 0.5, overdig: 0.5 });
assert(badCwOv.invalid && !badCwOv.summary.pass, 'Cantilever D <= overdig rejected');

const badStOrder = runStruttedWall({ ...PRESETS.strutted[0].data, zStrut1: 5.5, zStrut2: 2.0 });
assert(badStOrder.invalid && !badStOrder.summary.pass, 'Strutted unsorted strut depths rejected');
const badStDeep = runStruttedWall({ ...PRESETS.strutted[0].data, zStrut2: 9.0 });
assert(badStDeep.invalid && !badStDeep.summary.pass, 'Strut deeper than He rejected');

const badHyNone = runHydraulicAndHeave({ ...PRESETS.hydraulic[0].data, enablePiping: false, enableUplift: false, enableHeave: false });
assert(badHyNone.invalid && !badHyNone.summary.pass, 'Hydraulic with all checks disabled rejected');
const badHyGeom = runHydraulicAndHeave({ ...PRESETS.hydraulic[0].data, Bexc: 40, Lexc: 20 });
assert(badHyGeom.invalid && !badHyGeom.summary.pass, 'Hydraulic L < B rejected');

const badMon = runMonitoringPlan({ ...PRESETS.monitoring[0].data, He: -2 });
assert(badMon.invalid && !badMon.summary.pass, 'Monitoring negative He rejected');

let threwOnInvalid = false;
try { buildElsWorkbookBytes('cantilever', badCw0); } catch (e) { threwOnInvalid = true; }
assert(threwOnInvalid, 'Excel export throws on invalid result');

print(`=== GEO PUB 1/2023 ELS VERIFICATION: ${passed} passed, ${failed} failed ===`);
if (failed > 0) throw new Error(`${failed} assertion(s) failed`);
