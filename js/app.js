// HK GEO Publication No. 1/2023 — Deep Excavation & ELS Designer UI Application Controller
import { WALL_SECTIONS, STRUT_SECTIONS, WALER_SECTIONS, fmt } from './elsCore.js';
import { runCantileverWall } from './cantileverEngine.js';
import { runStruttedWall } from './struttedEngine.js';
import { runHydraulicAndHeave } from './hydraulicEngine.js';
import { runMonitoringPlan, EMPIRICAL_DH_PCT, GROUND_LABELS, RECEIVER_DEFAULTS } from './monitoringEngine.js';
import {
  renderCantileverSectionSvg,
  renderStruttedSectionSvg,
  renderWallMVSvg,
  renderHydraulicSvg,
  renderTroughSvg,
  renderWallDeflectionSvg
} from './elsSvg.js';
import { exportElsToExcel } from './exportExcel.js';
import { exportActiveCalcToPdf } from './exportPdf.js';
import { I18N } from './i18n.js';

// ==================== HONG KONG ENGINEERING PRESETS (3 PER MODULE) ====================
export const PRESETS = {
  cantilever: [
    {
      id: 'cw_cdg_sp',
      nameEn: '3.5m CDG Sheet Pile',
      nameZh: '3.5m 花崗岩殘積土鋼板樁',
      data: {
        projectRef: 'ELS-CW-01', designApproach: 'PFM',
        He: 3.5, D: 6.5, overdig: 0.0, zwRet: 2.0, zwExc: 0.0, waterMode: 'seepage',
        gamma: 19.0, gammaSat: 20.0, phi: 35, c: 2, q: 20,
        earthMethod: 'coulomb', deltaRatioA: 0.5, deltaRatioP: 0.333,
        gammaM: 1.2, gammaFq: 1.5, gammaFstr: 1.4, fosMin: 1.5,
        wallSectionKey: 'PU28', py_MPa: 355,
        rcThickness_mm: 800, rcCover_mm: 75, rcBarDia_mm: 32, rcBarSpacing_mm: 150, fcu_MPa: 40, fy_MPa: 500
      }
    },
    {
      id: 'cw_pipe',
      nameEn: '4.5m Pipe Pile (GFM)',
      nameZh: '4.5m 管樁懸臂 (GFM)',
      data: {
        projectRef: 'ELS-CW-02', designApproach: 'GFM',
        He: 4.5, D: 8.0, overdig: 0.5, zwRet: 2.5, zwExc: 0.0, waterMode: 'seepage',
        gamma: 19.0, gammaSat: 20.0, phi: 36, c: 5, q: 20,
        earthMethod: 'coulomb', deltaRatioA: 0.5, deltaRatioP: 0.333,
        gammaM: 1.2, gammaFq: 1.5, gammaFstr: 1.4, fosMin: 1.5,
        wallSectionKey: 'PP610x12.5', py_MPa: 355,
        rcThickness_mm: 800, rcCover_mm: 75, rcBarDia_mm: 32, rcBarSpacing_mm: 150, fcu_MPa: 40, fy_MPa: 500
      }
    },
    {
      id: 'cw_rc',
      nameEn: '5.0m RC Secant Wall',
      nameZh: '5.0m 咬合樁混凝土牆',
      data: {
        projectRef: 'ELS-CW-03', designApproach: 'PFM',
        He: 5.0, D: 8.5, overdig: 0.0, zwRet: 2.0, zwExc: 0.0, waterMode: 'hydrostatic',
        gamma: 19.0, gammaSat: 20.5, phi: 35, c: 5, q: 20,
        earthMethod: 'coulomb', deltaRatioA: 0.5, deltaRatioP: 0.333,
        gammaM: 1.2, gammaFq: 1.5, gammaFstr: 1.4, fosMin: 1.5,
        wallSectionKey: 'RC-WALL', py_MPa: 355,
        rcThickness_mm: 800, rcCover_mm: 75, rcBarDia_mm: 32, rcBarSpacing_mm: 125, fcu_MPa: 45, fy_MPa: 500
      }
    }
  ],
  strutted: [
    {
      id: 'st_2lvl_pp',
      nameEn: '8.5m 2-Level Pipe Pile',
      nameZh: '8.5m 兩層支撐管樁',
      data: {
        projectRef: 'ELS-ST-01', designApproach: 'PFM',
        He: 8.5, D: 6.5, overdig: 0.0, Bexc: 16.0, Sh: 4.5, LeffStrut: 8.0, strutEcc_mm: 30,
        deltaT_C: 0, kThermal: 0.5,
        nStruts: 2, zStrut1: 2.0, zStrut2: 5.5, zStrut3: 8.5, zStrut4: 11.5,
        useApparentEnvelope: true,
        zwRet: 2.5, zwExc: 0.0, waterMode: 'seepage',
        gamma: 19.0, gammaSat: 20.0, phi: 35, c: 2, q: 20,
        earthMethod: 'coulomb', deltaRatioA: 0.5, deltaRatioP: 0.333,
        gammaM: 1.2, gammaFq: 1.5, gammaFstr: 1.4, fosMin: 1.5,
        wallSectionKey: 'PP610x12.5', py_MPa: 355,
        rcThickness_mm: 800, rcCover_mm: 75, rcBarDia_mm: 32, rcBarSpacing_mm: 150, fcu_MPa: 45, fy_MPa: 500,
        strutSectionKey: '356x368UC153', walerSectionKey: 'TWIN-305UC118', strutPy_MPa: 355
      }
    },
    {
      id: 'st_3lvl_dw',
      nameEn: '12m 3-Level D-Wall',
      nameZh: '12m 三層支撐連續牆',
      data: {
        projectRef: 'ELS-ST-02', designApproach: 'PFM',
        He: 12.0, D: 8.0, overdig: 0.0, Bexc: 22.0, Sh: 4.5, LeffStrut: 10.0, strutEcc_mm: 35,
        deltaT_C: 10, kThermal: 0.5,
        nStruts: 3, zStrut1: 2.0, zStrut2: 5.5, zStrut3: 9.0, zStrut4: 11.5,
        useApparentEnvelope: true,
        zwRet: 2.5, zwExc: 0.0, waterMode: 'seepage',
        gamma: 19.0, gammaSat: 20.5, phi: 34, c: 3, q: 20,
        earthMethod: 'coulomb', deltaRatioA: 0.5, deltaRatioP: 0.333,
        gammaM: 1.2, gammaFq: 1.5, gammaFstr: 1.4, fosMin: 1.5,
        wallSectionKey: 'RC-WALL', py_MPa: 355,
        rcThickness_mm: 1000, rcCover_mm: 75, rcBarDia_mm: 32, rcBarSpacing_mm: 125, fcu_MPa: 45, fy_MPa: 500,
        strutSectionKey: 'CHS508x16', walerSectionKey: 'TWIN-356UC153', strutPy_MPa: 355
      }
    },
    {
      id: 'st_1lvl_sp',
      nameEn: '6.0m 1-Level Sheet Pile',
      nameZh: '6.0m 單層支撐鋼板樁',
      data: {
        projectRef: 'ELS-ST-03', designApproach: 'GFM',
        He: 6.0, D: 5.5, overdig: 0.0, Bexc: 10.0, Sh: 4.0, LeffStrut: 6.0, strutEcc_mm: 25,
        deltaT_C: 0, kThermal: 0.5,
        nStruts: 1, zStrut1: 1.8, zStrut2: 4.0, zStrut3: 7.0, zStrut4: 10.0,
        useApparentEnvelope: true,
        zwRet: 2.0, zwExc: 0.0, waterMode: 'seepage',
        gamma: 19.0, gammaSat: 20.0, phi: 34, c: 0, q: 20,
        earthMethod: 'coulomb', deltaRatioA: 0.5, deltaRatioP: 0.333,
        gammaM: 1.2, gammaFq: 1.5, gammaFstr: 1.4, fosMin: 1.5,
        wallSectionKey: 'PU28', py_MPa: 355,
        rcThickness_mm: 800, rcCover_mm: 75, rcBarDia_mm: 32, rcBarSpacing_mm: 150, fcu_MPa: 40, fy_MPa: 500,
        strutSectionKey: '305x305UC118', walerSectionKey: '356x368UC153', strutPy_MPa: 355
      }
    }
  ],
  hydraulic: [
    {
      id: 'hy_cdg_piping',
      nameEn: 'Kowloon CDG Piping',
      nameZh: '九龍 CDG 滲流管湧',
      data: {
        projectRef: 'ELS-HY-01', designApproach: 'GFM',
        enablePiping: true, enableUplift: false, enableHeave: false,
        He: 9.0, D: 7.5, Bexc: 16.0, Lexc: 30.0, q: 20,
        zwRet: 2.0, zwExc: 0.0, gammaSat: 20.0, fosMin: 1.5,
        tPlug: 5.0, gammaPlug: 19.5, zwArt: 2.0, qBallast: 0,
        su: 45, gammaClay: 17.5, tHard: 12.0, hsStrut: 2.5, gammaMsu: 2.0, gammaFq: 1.5, heaveMethod: 'bjerrum'
      }
    },
    {
      id: 'hy_marine_clay',
      nameEn: 'Kai Tak Marine Clay',
      nameZh: '啟德海泥坑底隆起',
      data: {
        projectRef: 'ELS-HY-02', designApproach: 'GFM',
        enablePiping: false, enableUplift: true, enableHeave: true,
        He: 8.0, D: 8.0, Bexc: 15.0, Lexc: 28.0, q: 20,
        zwRet: 2.0, zwExc: 0.0, gammaSat: 19.0, fosMin: 1.5,
        tPlug: 9.0, gammaPlug: 19.5, zwArt: 4.5, qBallast: 15,
        su: 42, gammaClay: 17.0, tHard: 14.0, hsStrut: 2.5, gammaMsu: 2.0, gammaFq: 1.5, heaveMethod: 'bjerrum'
      }
    },
    {
      id: 'hy_layered_all',
      nameEn: 'Layered Reclamation (All 3)',
      nameZh: '填海複合地層 (全驗算)',
      data: {
        projectRef: 'ELS-HY-03', designApproach: 'PFM',
        enablePiping: true, enableUplift: true, enableHeave: true,
        He: 10.0, D: 9.0, Bexc: 18.0, Lexc: 32.0, q: 20,
        zwRet: 2.5, zwExc: 0.0, gammaSat: 20.0, fosMin: 1.5,
        tPlug: 11.0, gammaPlug: 20.0, zwArt: 5.0, qBallast: 20,
        su: 58, gammaClay: 18.0, tHard: 12.0, hsStrut: 2.5, gammaMsu: 1.5, gammaFq: 1.5, heaveMethod: 'slipcircle'
      }
    }
  ],
  monitoring: [
    {
      id: 'mon_road_12m',
      nameEn: '12m D-Wall (Road 5A)',
      nameZh: '12m 連續牆 (道路 5A)',
      data: {
        projectRef: 'ELS-5A-01',
        He: 12.0, wallType: 'diaphragm', groundType: 'cdg',
        deflectionSource: 'empirical', customDeltaH_mm: 24.0, kvhRatio: 0.50,
        troughShape: 'concave', receiverType: 'road', receiverDist_m: 4.0, receiverSpan_m: 6.0,
        limitSettleA3_mm: 30.0, limitDeflectA3_mm: 45.0, limitTiltA3_inv: 300, limitWaterA3_m: 2.0,
        obsSettle_mm: 12.5, obsDeflect_mm: 18.0, obsDrawdown_m: 0.85
      }
    },
    {
      id: 'mon_bldg_10m',
      nameEn: '10m Shallow Bldg (Strict)',
      nameZh: '10m 淺基礎鄰廈 (嚴格)',
      data: {
        projectRef: 'ELS-5A-02',
        He: 10.0, wallType: 'diaphragm', groundType: 'stiff_clay',
        deflectionSource: 'empirical', customDeltaH_mm: 22.0, kvhRatio: 0.50,
        troughShape: 'concave', receiverType: 'shallow_bldg', receiverDist_m: 5.0, receiverSpan_m: 6.0,
        limitSettleA3_mm: 25.0, limitDeflectA3_mm: 35.0, limitTiltA3_inv: 500, limitWaterA3_m: 1.0,
        obsSettle_mm: 17.5, obsDeflect_mm: 21.0, obsDrawdown_m: 0.72
      }
    },
    {
      id: 'mon_cdg_sp',
      nameEn: '7m Sheet Pile in CDG',
      nameZh: '7m 鋼板樁 CDG 沉降槽',
      data: {
        projectRef: 'ELS-5A-03',
        He: 7.0, wallType: 'sheetpile', groundType: 'cdg',
        deflectionSource: 'empirical', customDeltaH_mm: 21.0, kvhRatio: 0.50,
        troughShape: 'spandrel', receiverType: 'utility', receiverDist_m: 3.0, receiverSpan_m: 5.0,
        limitSettleA3_mm: 25.0, limitDeflectA3_mm: 35.0, limitTiltA3_inv: 350, limitWaterA3_m: 1.5,
        obsSettle_mm: 8.0, obsDeflect_mm: 14.0, obsDrawdown_m: 0.45
      }
    }
  ]
};

// ==================== APPLICATION STATE ====================
const state = {
  lang: 'en',
  module: 'cantilever',
  inputs: {
    cantilever: { ...PRESETS.cantilever[0].data },
    strutted:   { ...PRESETS.strutted[0].data },
    hydraulic:  { ...PRESETS.hydraulic[0].data },
    monitoring: { ...PRESETS.monitoring[0].data }
  },
  lastResult: null
};

const t = (key) => (I18N[state.lang] && I18N[state.lang][key]) || I18N.en[key] || key;

function esc(s) {
  return String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

function runCurrentModule() {
  const inp = state.inputs[state.module];
  if (state.module === 'cantilever') return runCantileverWall(inp);
  if (state.module === 'strutted')   return runStruttedWall(inp);
  if (state.module === 'hydraulic')  return runHydraulicAndHeave(inp);
  return runMonitoringPlan(inp);
}

// ==================== SIDEBAR BUILDERS ====================
function numField(key, labelKey, unit, step = '0.1', full = false) {
  const val = state.inputs[state.module][key];
  return `
    <div class="field${full ? ' full' : ''}">
      <label for="inp_${key}"><span>${esc(t(labelKey))}</span><span class="unit">${esc(unit)}</span></label>
      <input id="inp_${key}" data-key="${key}" type="number" step="${step}" value="${val}"/>
    </div>`;
}

function txtField(key, labelKey, full = false) {
  const val = state.inputs[state.module][key];
  return `
    <div class="field${full ? ' full' : ''}">
      <label for="inp_${key}"><span>${esc(t(labelKey))}</span></label>
      <input id="inp_${key}" data-key="${key}" type="text" value="${esc(val)}"/>
    </div>`;
}

function selField(key, labelKey, options, full = true) {
  const val = state.inputs[state.module][key];
  const optsHtml = options.map((o) =>
    `<option value="${esc(o.v)}"${String(val) === String(o.v) ? ' selected' : ''}>${esc(o.l)}</option>`
  ).join('');
  return `
    <div class="field${full ? ' full' : ''}">
      <label for="inp_${key}"><span>${esc(t(labelKey))}</span></label>
      <select id="inp_${key}" data-key="${key}">${optsHtml}</select>
    </div>`;
}

function chkField(key, labelKey) {
  const val = !!state.inputs[state.module][key];
  return `
    <label class="check-row">
      <input id="inp_${key}" data-key="${key}" type="checkbox"${val ? ' checked' : ''}/>
      <span>${esc(t(labelKey))}</span>
    </label>`;
}

function renderSidebar() {
  const mod = state.module;
  const inp = state.inputs[mod];
  const presetHtml = PRESETS[mod].map((p) =>
    `<button class="preset-btn" data-preset="${p.id}">${esc(state.lang === 'zh' ? p.nameZh : p.nameEn)}</button>`
  ).join('');

  let html = `
    <div class="side-section">
      <div class="side-title">${esc(t('secPresets'))}<span class="side-badge">HK ELS</span></div>
      <div class="preset-row">${presetHtml}</div>
    </div>
  `;

  const wallOptions = Object.entries(WALL_SECTIONS).map(([k, v]) => ({ v: k, l: v.name }));
  const strutOptions = Object.entries(STRUT_SECTIONS).map(([k, v]) => ({ v: k, l: v.name }));
  const walerOptions = Object.entries(WALER_SECTIONS).map(([k, v]) => ({ v: k, l: v.name }));
  const approachOptions = [
    { v: 'PFM', l: t('approachPFM') },
    { v: 'GFM', l: t('approachGFM') }
  ];
  const waterOptions = [
    { v: 'seepage', l: t('waterSeepage') },
    { v: 'hydrostatic', l: t('waterHydro') }
  ];
  const earthOptions = [
    { v: 'coulomb', l: t('methodCoulomb') },
    { v: 'rankine', l: t('methodRankine') }
  ];

  if (mod === 'cantilever') {
    html += `
      <div class="side-section">
        <div class="side-title">${esc(t('secProject'))}</div>
        <div class="form-grid">
          ${txtField('projectRef', 'projectRef', true)}
          ${selField('designApproach', 'designApproach', approachOptions, true)}
        </div>
      </div>
      <div class="side-section">
        <div class="side-title">${esc(t('secGeometry'))}</div>
        <div class="form-grid">
          ${numField('He', 'He', 'm', '0.1')}
          ${numField('D', 'D', 'm', '0.1')}
          ${numField('overdig', 'overdig', 'm', '0.1')}
          ${numField('q', 'q', 'kPa', '1')}
        </div>
      </div>
      <div class="side-section">
        <div class="side-title">${esc(t('secSoil'))}</div>
        <div class="form-grid">
          ${numField('gamma', 'gamma', 'kN/m³', '0.5')}
          ${numField('gammaSat', 'gammaSat', 'kN/m³', '0.5')}
          ${numField('phi', 'phi', 'deg', '0.5')}
          ${numField('c', 'c', 'kPa', '1')}
          ${numField('zwRet', 'zwRet', 'm', '0.1')}
          ${numField('zwExc', 'zwExc', 'm', '0.1')}
          ${selField('waterMode', 'waterMode', waterOptions, true)}
          ${selField('earthMethod', 'earthMethod', earthOptions, true)}
          ${inp.earthMethod === 'coulomb' ? numField('deltaRatioA', 'deltaRatioA', 'ratio', '0.05') : ''}
          ${inp.earthMethod === 'coulomb' ? numField('deltaRatioP', 'deltaRatioP', 'ratio', '0.05') : ''}
        </div>
      </div>
      <div class="side-section">
        <div class="side-title">${esc(t('secFactors'))}</div>
        <div class="form-grid">
          ${numField('gammaM', 'gammaM', '-', '0.05')}
          ${numField('gammaFq', 'gammaFq', '-', '0.05')}
          ${numField('gammaFstr', 'gammaFstr', '-', '0.05')}
          ${numField('fosMin', 'fosMin', '-', '0.05')}
        </div>
        <div class="side-note">GEO Pub 1/2023 Ch. 6: PFM uses γm = 1.2 (φ', c'), γf,q = 1.3–1.5; GFM uses unified FOS = 1.5 on passive resistance.</div>
      </div>
      <div class="side-section">
        <div class="side-title">${esc(t('secWallSec'))}</div>
        <div class="form-grid">
          ${selField('wallSectionKey', 'wallSection', wallOptions, true)}
          ${inp.wallSectionKey === 'RC-WALL' ? `
            ${numField('rcThickness_mm', 'rcThick', 'mm', '50')}
            ${numField('rcCover_mm', 'rcCover', 'mm', '5')}
            ${numField('rcBarDia_mm', 'rcBarDia', 'mm', '2')}
            ${numField('rcBarSpacing_mm', 'rcBarSpace', 'mm', '25')}
            ${numField('fcu_MPa', 'fcu', 'MPa', '5')}
            ${numField('fy_MPa', 'fy', 'MPa', '10')}
          ` : numField('py_MPa', 'pyWall', 'MPa', '5', true)}
        </div>
      </div>
    `;
  } else if (mod === 'strutted') {
    const nStruts = Math.min(4, Math.max(1, Math.round(Number(inp.nStruts) || 2)));
    let strutDepthFields = '';
    for (let i = 1; i <= nStruts; i++) {
      strutDepthFields += numField(`zStrut${i}`, `zStrut${i}`, 'm', '0.1');
    }
    html += `
      <div class="side-section">
        <div class="side-title">${esc(t('secProject'))}</div>
        <div class="form-grid">
          ${txtField('projectRef', 'projectRef', true)}
          ${selField('designApproach', 'designApproach', approachOptions, true)}
        </div>
      </div>
      <div class="side-section">
        <div class="side-title">${esc(t('secGeometry'))}</div>
        <div class="form-grid">
          ${numField('He', 'He', 'm', '0.5')}
          ${numField('D', 'D', 'm', '0.5')}
          ${numField('Bexc', 'Bexc', 'm', '0.5')}
          ${numField('overdig', 'overdig', 'm', '0.1')}
        </div>
      </div>
      <div class="side-section">
        <div class="side-title">${esc(t('secStruts'))}</div>
        <div class="form-grid">
          ${selField('nStruts', 'nStruts', [
            { v: 1, l: '1 Level (S1)' }, { v: 2, l: '2 Levels (S1–S2)' },
            { v: 3, l: '3 Levels (S1–S3)' }, { v: 4, l: '4 Levels (S1–S4)' }
          ], true)}
          ${strutDepthFields}
          ${numField('Sh', 'Sh', 'm', '0.5')}
          ${numField('LeffStrut', 'LeffStrut', 'm', '0.5')}
          ${numField('strutEcc_mm', 'strutEcc', 'mm', '5')}
          ${numField('deltaT_C', 'deltaT', '°C', '5')}
        </div>
        ${chkField('useApparentEnvelope', 'useApparent')}
      </div>
      <div class="side-section">
        <div class="side-title">${esc(t('secSoil'))}</div>
        <div class="form-grid">
          ${numField('gamma', 'gamma', 'kN/m³', '0.5')}
          ${numField('gammaSat', 'gammaSat', 'kN/m³', '0.5')}
          ${numField('phi', 'phi', 'deg', '0.5')}
          ${numField('c', 'c', 'kPa', '1')}
          ${numField('q', 'q', 'kPa', '1')}
          ${numField('zwRet', 'zwRet', 'm', '0.1')}
          ${numField('zwExc', 'zwExc', 'm', '0.1')}
          ${selField('waterMode', 'waterMode', waterOptions, true)}
          ${selField('earthMethod', 'earthMethod', earthOptions, true)}
          ${inp.earthMethod === 'coulomb' ? numField('deltaRatioA', 'deltaRatioA', 'ratio', '0.05') : ''}
          ${inp.earthMethod === 'coulomb' ? numField('deltaRatioP', 'deltaRatioP', 'ratio', '0.05') : ''}
        </div>
      </div>
      <div class="side-section">
        <div class="side-title">${esc(t('secFactors'))}</div>
        <div class="form-grid">
          ${numField('gammaM', 'gammaM', '-', '0.05')}
          ${numField('gammaFq', 'gammaFq', '-', '0.05')}
          ${numField('gammaFstr', 'gammaFstr', '-', '0.05')}
          ${numField('fosMin', 'fosMin', '-', '0.05')}
        </div>
      </div>
      <div class="side-section">
        <div class="side-title">${esc(t('secStrutSec'))}</div>
        <div class="form-grid">
          ${selField('strutSectionKey', 'strutSection', strutOptions, true)}
          ${selField('walerSectionKey', 'walerSection', walerOptions, true)}
          ${numField('strutPy_MPa', 'strutPy', 'MPa', '5', true)}
        </div>
      </div>
      <div class="side-section">
        <div class="side-title">${esc(t('secWallSec'))}</div>
        <div class="form-grid">
          ${selField('wallSectionKey', 'wallSection', wallOptions, true)}
          ${inp.wallSectionKey === 'RC-WALL' ? `
            ${numField('rcThickness_mm', 'rcThick', 'mm', '50')}
            ${numField('rcCover_mm', 'rcCover', 'mm', '5')}
            ${numField('rcBarDia_mm', 'rcBarDia', 'mm', '2')}
            ${numField('rcBarSpacing_mm', 'rcBarSpace', 'mm', '25')}
            ${numField('fcu_MPa', 'fcu', 'MPa', '5')}
            ${numField('fy_MPa', 'fy', 'MPa', '10')}
          ` : numField('py_MPa', 'pyWall', 'MPa', '5', true)}
        </div>
      </div>
    `;
  } else if (mod === 'hydraulic') {
    html += `
      <div class="side-section">
        <div class="side-title">${esc(t('secProject'))}</div>
        <div class="form-grid">
          ${txtField('projectRef', 'projectRef', true)}
          ${selField('designApproach', 'designApproach', approachOptions, true)}
          ${numField('fosMin', 'fosMin', '-', '0.05', true)}
        </div>
      </div>
      <div class="side-section">
        <div class="side-title">${esc(t('secChecksToggle'))}</div>
        ${chkField('enablePiping', 'enablePiping')}
        ${chkField('enableUplift', 'enableUplift')}
        ${chkField('enableHeave', 'enableHeave')}
      </div>
      <div class="side-section">
        <div class="side-title">${esc(t('secGeometry'))}</div>
        <div class="form-grid">
          ${numField('He', 'He', 'm', '0.5')}
          ${numField('D', 'D', 'm', '0.5')}
          ${numField('Bexc', 'Bexc', 'm', '0.5')}
          ${numField('Lexc', 'Lexc', 'm', '1')}
          ${numField('q', 'q', 'kPa', '1', true)}
        </div>
      </div>
      ${inp.enablePiping ? `
      <div class="side-section">
        <div class="side-title">${esc(t('secPiping'))}</div>
        <div class="form-grid">
          ${numField('zwRet', 'zwRet', 'm', '0.1')}
          ${numField('zwExc', 'zwExc', 'm', '0.1')}
          ${numField('gammaSat', 'gammaSat', 'kN/m³', '0.5', true)}
        </div>
      </div>` : ''}
      ${inp.enableUplift ? `
      <div class="side-section">
        <div class="side-title">${esc(t('secUplift'))}</div>
        <div class="form-grid">
          ${numField('tPlug', 'tPlug', 'm', '0.5')}
          ${numField('gammaPlug', 'gammaPlug', 'kN/m³', '0.5')}
          ${numField('zwArt', 'zwArt', 'm', '0.1')}
          ${numField('qBallast', 'qBallast', 'kPa', '5')}
        </div>
      </div>` : ''}
      ${inp.enableHeave ? `
      <div class="side-section">
        <div class="side-title">${esc(t('secHeave'))}</div>
        <div class="form-grid">
          ${selField('heaveMethod', 'heaveMethod', [
            { v: 'bjerrum', l: t('heaveBjerrum') },
            { v: 'terzaghi', l: t('heaveTerzaghi') },
            { v: 'slipcircle', l: t('heaveSlip') }
          ], true)}
          ${numField('su', 'su', 'kPa', '1')}
          ${numField('gammaClay', 'gammaClay', 'kN/m³', '0.5')}
          ${numField('tHard', 'tHard', 'm', '0.5')}
          ${numField('hsStrut', 'hsStrut', 'm', '0.5')}
          ${numField('gammaMsu', 'gammaMsu', '-', '0.1')}
          ${numField('gammaFq', 'gammaFq', '-', '0.1')}
        </div>
      </div>` : ''}
    `;
  } else {
    // Module 4: SLS & 5A Plan
    html += `
      <div class="side-section">
        <div class="side-title">${esc(t('secDefParams'))}</div>
        <div class="form-grid">
          ${txtField('projectRef', 'projectRef', true)}
          ${numField('He', 'He', 'm', '0.5')}
          ${numField('kvhRatio', 'kvhRatio', '-', '0.05')}
          ${selField('wallType', 'wallType', Object.entries(EMPIRICAL_DH_PCT).map(([k, v]) => ({ v: k, l: v.label })), true)}
          ${selField('groundType', 'groundType', Object.entries(GROUND_LABELS).map(([k, l]) => ({ v: k, l })), true)}
          ${selField('deflectionSource', 'deflectionSource', [
            { v: 'empirical', l: t('srcEmpirical') },
            { v: 'custom', l: t('srcCustom') }
          ], true)}
          ${inp.deflectionSource === 'custom' ? numField('customDeltaH_mm', 'customDeltaH', 'mm', '1', true) : ''}
          ${selField('troughShape', 'troughShape', [
            { v: 'concave', l: t('shapeConcave') },
            { v: 'spandrel', l: t('shapeSpandrel') }
          ], true)}
        </div>
      </div>
      <div class="side-section">
        <div class="side-title">${esc(t('secReceiver'))}</div>
        <div class="form-grid">
          ${selField('receiverType', 'receiverType', Object.entries(RECEIVER_DEFAULTS).map(([k, v]) => ({ v: k, l: v.label })), true)}
          ${numField('receiverDist_m', 'receiverDist', 'm', '0.5')}
          ${numField('receiverSpan_m', 'receiverSpan', 'm', '0.5')}
        </div>
      </div>
      <div class="side-section">
        <div class="side-title">${esc(t('secFiveALimits'))}</div>
        <div class="form-grid">
          ${numField('limitSettleA3_mm', 'limitSettleA3', 'mm', '1')}
          ${numField('limitDeflectA3_mm', 'limitDeflectA3', 'mm', '1')}
          ${numField('limitTiltA3_inv', 'limitTiltA3', '1/N', '50')}
          ${numField('limitWaterA3_m', 'limitWaterA3', 'm', '0.1')}
        </div>
        <div class="side-note">GEO Pub 1/2023 Ch. 9 &amp; TGN No. 54: 5A progressive tiers — Alert (50%), Alarm (65%), Action 1 (75%), Action 2 (85%), Action 3 (100% of A3).</div>
      </div>
      <div class="side-section">
        <div class="side-title">${esc(t('secLiveObs'))}</div>
        <div class="form-grid">
          ${numField('obsSettle_mm', 'obsSettle', 'mm', '0.5')}
          ${numField('obsDeflect_mm', 'obsDeflect', 'mm', '0.5')}
          ${numField('obsDrawdown_m', 'obsDrawdown', 'm', '0.05', true)}
        </div>
      </div>
    `;
  }

  const sidebarEl = document.getElementById('sidebarPanel');
  sidebarEl.innerHTML = html;

  // Bind preset buttons
  sidebarEl.querySelectorAll('.preset-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      const pid = btn.dataset.preset;
      const found = PRESETS[mod].find((p) => p.id === pid);
      if (found) {
        state.inputs[mod] = { ...found.data };
        renderAll();
      }
    });
  });

  // Bind inputs
  sidebarEl.querySelectorAll('input, select').forEach((el) => {
    const key = el.dataset.key;
    if (!key) return;
    const handler = () => {
      if (el.type === 'checkbox') {
        state.inputs[mod][key] = el.checked;
        renderAll();
      } else if (el.tagName === 'SELECT') {
        state.inputs[mod][key] = key === 'nStruts' ? Number(el.value) : el.value;
        renderAll();
      } else if (el.type === 'number') {
        state.inputs[mod][key] = el.value === '' ? NaN : Number(el.value);
        updateResultsOnly();
      } else {
        state.inputs[mod][key] = el.value;
        updateResultsOnly();
      }
    };
    el.addEventListener(el.tagName === 'SELECT' || el.type === 'checkbox' ? 'change' : 'input', handler);
  });
}

// ==================== RESULT RENDERING HELPERS ====================
function urBarHtml(ur) {
  const pct = Math.min(100, Math.max(0, (Number.isFinite(ur) ? ur : 0) * 100));
  const cls = ur > 1.0 ? 'fail' : (ur > 0.85 ? 'warn' : '');
  return `<div class="ur-bar-wrap"><div class="ur-bar ${cls}" style="width:${pct.toFixed(1)}%"></div></div>`;
}

function kpiBox(lbl, val, sub, ur = null, mode = 'pass') {
  const cls = ur !== null ? (ur <= 0.85 ? 'pass' : (ur <= 1.0 ? 'warn' : 'fail')) : mode;
  return `
    <div class="kpi-box ${cls}">
      <div class="k-lbl">${esc(lbl)}</div>
      <div class="k-val">${esc(val)}</div>
      <div class="k-sub">${esc(sub)}</div>
      ${ur !== null ? urBarHtml(ur) : ''}
    </div>`;
}

function stepsCard(title, clause, badgeText, badgeCls, rows, note = '', fullSpan = false) {
  const rowsHtml = rows.map((r) => `
    <tr${r.hl ? ' class="row-highlight"' : ''}>
      <td>${esc(r.item)}</td>
      <td class="formula">${esc(r.formula)}</td>
      <td class="val">${esc(r.val)}</td>
    </tr>`).join('');
  return `
    <article class="card check-card${fullSpan ? ' full-span' : ''}">
      <div class="card-header">
        <h3 class="card-title">${esc(title)} <span class="card-clause">${esc(clause)}</span></h3>
        <span class="badge ${badgeCls}">${esc(badgeText)}</span>
      </div>
      <div class="card-body">
        <table class="calc-table">
          <thead><tr><th>${esc(t('stepColItem'))}</th><th>${esc(t('stepColFormula'))}</th><th style="text-align:right">${esc(t('stepColValue'))}</th></tr></thead>
          <tbody>${rowsHtml}</tbody>
        </table>
        ${note ? `<div class="note-box">${note}</div>` : ''}
      </div>
    </article>`;
}

// ==================== RENDER RESULTS BY MODULE ====================
function updateResultsOnly() {
  const res = runCurrentModule();
  state.lastResult = res;

  const btnExcel = document.getElementById('btnExportExcel');
  if (btnExcel) btnExcel.disabled = !!res.invalid;
  const btnPrint = document.getElementById('btnPrint');
  if (btnPrint) btnPrint.disabled = !!res.invalid;

  const metaEl = document.getElementById('printMeta');
  if (metaEl) {
    metaEl.innerHTML = `Ref: ${esc(res.inputs?.projectRef || 'ELS')}<br/>Date: ${new Date().toISOString().slice(0, 10)}`;
  }

  const bannerWrap = document.getElementById('statusBannerWrap');
  const overviewEl = document.getElementById('overviewGrid');
  const checksEl = document.getElementById('checksGrid');

  // Invalid Input Guard (No PASS on invalid geometry!)
  if (res.invalid) {
    bannerWrap.innerHTML = `
      <div class="status-banner fail">
        <div class="sb-left">
          <div class="sb-pill">${esc(t('invalidInput'))}</div>
          <div class="sb-text">
            <h2>Input Validation Failed — Design Calculation Blocked</h2>
            <p>Correct the geometry or geotechnical parameters listed below. Excel export is disabled until inputs are valid.</p>
          </div>
        </div>
      </div>`;
    overviewEl.className = 'overview-grid';
    overviewEl.innerHTML = `
      <div class="invalid-card">
        <h3>Validation Errors (${res.errors.length})</h3>
        <ul>${res.errors.map((e) => `<li>${esc(e)}</li>`).join('')}</ul>
      </div>`;
    checksEl.innerHTML = '';
    return;
  }

  if (state.module === 'cantilever') renderCantileverResults(res, bannerWrap, overviewEl, checksEl);
  else if (state.module === 'strutted') renderStruttedResults(res, bannerWrap, overviewEl, checksEl);
  else if (state.module === 'hydraulic') renderHydraulicResults(res, bannerWrap, overviewEl, checksEl);
  else renderMonitoringResults(res, bannerWrap, overviewEl, checksEl);
}

function renderBanner(bannerWrap, res, criterionText, metrics) {
  const pass = res.summary.pass;
  const cls = pass ? 'pass' : 'fail';
  const warnHtml = (res.warnings && res.warnings.length > 0)
    ? `<div class="note-box" style="margin-top:8px;border-color:#fcd34d;background:#fffbeb;color:#78350f;"><strong>Engineering Notes / Warnings:</strong> ${res.warnings.map((w) => esc(w)).join(' &bull; ')}</div>`
    : '';
  bannerWrap.innerHTML = `
    <div class="status-banner ${cls}">
      <div class="sb-left">
        <div class="sb-pill">${esc(pass ? t('pass') : t('fail'))}</div>
        <div class="sb-text">
          <h2>${esc(res.inputs.projectRef)} — ${esc(res.summary.governingName)}</h2>
          <p><strong>${esc(t('criterion'))}:</strong> ${esc(criterionText)}</p>
        </div>
      </div>
      <div class="sb-metrics">
        ${metrics.map((m) => `<div class="sb-metric"><div class="lbl">${esc(m.l)}</div><div class="val">${esc(m.v)}</div></div>`).join('')}
      </div>
    </div>
    ${warnHtml}`;
}

// ---------- MODULE 1: CANTILEVER ----------
function renderCantileverResults(res, bannerWrap, overviewEl, checksEl) {
  const { geometry: g, seepage: s, earth: e, pfm, gfm, actions: a, structural: st, sls, inputs: inp } = res;
  const isPFM = inp.designApproach === 'PFM';

  renderBanner(
    bannerWrap,
    res,
    isPFM
      ? `GEO Pub 1/2023 Ch. 6 Partial Factor Method (UR ≤ 1.00, γm = ${inp.gammaM}, γf,q = ${inp.gammaFq}) + ULS Section Checks`
      : `GEO Pub 1/2023 Ch. 6 Global Factor Method (FOS ≥ ${inp.fosMin.toFixed(2)}) + ULS Section Checks`,
    [
      { l: t('governingUR'), v: fmt(res.summary.governingUR, 3) },
      { l: isPFM ? 'Toe UR (PFM)' : 'Toe FOS (GFM)', v: isPFM ? fmt(pfm.urEmbed, 3) : fmt(gfm.fosEmbed, 2) },
      { l: 'Req. D', v: `${fmt(res.reqEmbedGov.Dreq, 2)} m` },
      { l: 'ULS Md', v: `${fmt(a.Md_kNm_m, 1)} kNm/m` }
    ]
  );

  overviewEl.className = 'overview-grid two-col';
  overviewEl.innerHTML = `
    <article class="card">
      <div class="card-header">
        <h3 class="card-title">Cross-Section &amp; Lateral Earth/Water Pressures <span class="card-clause">Ch. 4 &amp; 7</span></h3>
        <span class="badge info">L = ${fmt(g.L, 2)} m (Heff ${fmt(g.Heff, 2)} + Deff ${fmt(g.Deff, 2)})</span>
      </div>
      <div class="card-body"><div class="svg-wrap">${renderCantileverSectionSvg(res)}</div></div>
    </article>
    <article class="card">
      <div class="card-header">
        <h3 class="card-title">Bending Moment &amp; Shear Force Envelopes <span class="card-clause">Ch. 7</span></h3>
        <span class="badge ${st.pass ? 'pass' : 'fail'}">Wall UR = ${fmt(st.urMax, 3)}</span>
      </div>
      <div class="card-body"><div class="svg-wrap">${renderWallMVSvg(res)}</div></div>
    </article>
    <article class="card" style="grid-column:1/-1">
      <div class="card-header">
        <h3 class="card-title">Key Utilization Dashboard <span class="card-clause">${esc(inp.designApproach)} Governing</span></h3>
      </div>
      <div class="card-body">
        <div class="kpi-grid">
          ${kpiBox(isPFM ? 'Toe Embedment (PFM — Governing)' : 'Toe Embedment (GFM — Governing)', isPFM ? `UR ${fmt(pfm.urEmbed, 3)}` : `FOS ${fmt(gfm.fosEmbed, 2)}`, `Provided Deff = ${fmt(g.Deff, 2)} m vs Req = ${fmt(res.reqEmbedGov.Dreq, 2)} m`, res.urEmbedGov)}
          ${kpiBox(isPFM ? 'GFM Toe FOS (Reference Only)' : 'PFM Toe UR (Reference Only)', isPFM ? `FOS ${fmt(gfm.fosEmbed, 2)}` : `UR ${fmt(pfm.urEmbed, 3)}`, t('refOnly'), null, 'ref')}
          ${kpiBox('Wall Flexure (ULS)', `UR ${fmt(st.urM, 3)}`, `Md = ${fmt(a.Md_kNm_m, 1)} / Mc = ${fmt(st.Mc_kNm_m, 1)} kNm/m`, st.urM)}
          ${kpiBox('Wall Shear (ULS)', `UR ${fmt(st.urV, 3)}`, `Vd = ${fmt(a.Vd_kN_m, 1)} / Vc = ${fmt(st.Vc_kN_m, 1)} kN/m`, st.urV)}
          ${kpiBox('Piping Exit Gradient', s.hasSeepageHead ? (isPFM ? `UR ${fmt(s.urPiping, 3)}` : `FOS ${fmt(s.fosPiping, 2)}`) : 'N/A', s.hasSeepageHead ? (isPFM ? `i=${fmt(s.iSeep, 3)} vs 0.67·ic=${fmt(s.icDesign, 3)} (Tbl 6.2 Note 1)` : `i = ${fmt(s.iSeep, 3)} vs ic = ${fmt(s.ic, 3)} (Req ≥ ${fmt(inp.fosMin, 2)})`) : 'Hydrostatic / zero head diff', s.hasSeepageHead ? s.urPiping : null, 'ref')}
          ${kpiBox('SLS Elastic Deflection (Ref.)', `${fmt(sls.deltaH_mm, 1)} mm`, `${fmt(sls.deltaH_pctHe, 2)}% He | Est. δv ≈ ${fmt(sls.deltaV_est_mm, 1)} mm`, null, sls.deltaH_pctHe > 0.5 ? 'warn' : 'ref')}
        </div>
      </div>
    </article>`;

  const structRows = st.type === 'steel'
    ? [
      { item: 'Selected Steel Section', formula: `${st.section.name} (py = ${st.py_MPa} MPa)`, val: `Zx = ${st.section.Zx_cm3_m} cm³/m` },
      { item: 'SLS Working Actions (Characteristic)', formula: `Peak at zM = ${fmt(a.z_Mmax, 2)} m, zV = ${fmt(a.z_Vmax, 2)} m`, val: `M = ${fmt(a.M_sls, 1)} kNm/m | V = ${fmt(a.V_sls, 1)} kN/m` },
      { item: 'ULS Factored Design Moment Md', formula: isPFM ? `max(M_PFM = ${fmt(a.M_pfm, 1)}, γf,str × M_SLS)` : `γf,str × M_SLS (${inp.gammaFstr} × ${fmt(a.M_sls, 1)})`, val: `${fmt(a.Md_kNm_m, 1)} kNm/m`, hl: true },
      { item: 'Section Moment Capacity Mc', formula: 'py × Zx / 1000 (HK CoP Steel 2011 Cl. 8.2)', val: `${fmt(st.Mc_kNm_m, 1)} kNm/m` },
      { item: 'ULS Factored Design Shear Vd', formula: isPFM ? `max(V_PFM = ${fmt(a.V_pfm, 1)}, γf,str × V_SLS)` : `γf,str × V_SLS`, val: `${fmt(a.Vd_kN_m, 1)} kN/m` },
      { item: 'Section Shear Capacity Vc', formula: '0.6 × py × Av (HK CoP Steel 2011 Cl. 8.2.1)', val: `${fmt(st.Vc_kN_m, 1)} kN/m` },
      { item: 'Flexure / Shear Utilization', formula: 'Md / Mc  |  Vd / Vc  ≤ 1.00', val: `${fmt(st.urM, 3)}  |  ${fmt(st.urV, 3)}`, hl: true }
    ]
    : [
      { item: 'RC Wall Section', formula: `h = ${st.rcThickness_mm} mm, cover = ${st.rcCover_mm} mm, T${st.rcBarDia_mm}@${st.rcBarSpacing_mm}`, val: `d = ${fmt(st.d_mm, 0)} mm` },
      { item: 'Provided Main Steel As', formula: `(π × ${st.rcBarDia_mm}² / 4) × (1000 / ${st.rcBarSpacing_mm})`, val: `${fmt(st.As_mm2_m, 0)} mm²/m (${fmt(st.rho_pct, 2)}%)` },
      { item: 'ULS Design Moment Md', formula: isPFM ? `max(M_PFM, γf,str × M_SLS)` : `γf,str × M_SLS`, val: `${fmt(a.Md_kNm_m, 1)} kNm/m`, hl: true },
      { item: 'RC Moment Capacity Mu', formula: `0.87 fy As z (z = ${fmt(st.z_mm, 0)} mm, CoP Concrete 2013 Cl. 6.1.2.4)`, val: `${fmt(st.Mc_kNm_m, 1)} kNm/m` },
      { item: 'ULS Design Shear Vd & Stress v', formula: `Vd / (b × d) vs Table 6.3 vc = ${fmt(st.vc_MPa, 3)} MPa`, val: `${fmt(a.Vd_kN_m, 1)} kN/m (Vc = ${fmt(st.Vc_kN_m, 1)})` },
      { item: 'Flexure / Shear Utilization', formula: 'Md / Mu  |  Vd / Vc  ≤ 1.00', val: `${fmt(st.urM, 3)}  |  ${fmt(st.urV, 3)}`, hl: true }
    ];

  checksEl.innerHTML = [
    stepsCard('1. Earth Pressure & Seepage Parameters', 'GEO Pub 1/2023 Ch. 4 & 6', inp.earthMethod.toUpperCase(), 'info', [
      { item: 'Effective Geometry', formula: `Heff = He + ΔH | Deff = D − ΔH | Blum Pivot zpiv = Heff + Deff/1.2`, val: `Heff=${fmt(g.Heff, 2)}m, Deff=${fmt(g.Deff, 2)}m, zpiv=${fmt(g.zPiv, 2)}m` },
      { item: 'Characteristic Earth Coefficients', formula: `φ' = ${fmt(inp.phi, 1)}°, δa = ${fmt(e.coeffChar.deltaA_used, 1)}°, δp = ${fmt(e.coeffChar.deltaP_used, 1)}°`, val: `Ka = ${fmt(e.coeffChar.Kah, 3)} | Kp = ${fmt(e.coeffChar.Kph, 3)}` },
      { item: 'PFM Design Soil Parameters (Ch. 6)', formula: `φ'd = atan(tan φ' / ${inp.gammaM}), c'd = c' / ${inp.gammaM}, qd = ${inp.gammaFq} × q`, val: `φ'd = ${fmt(e.phiD, 2)}° | c'd = ${fmt(e.cD, 1)} kPa | qd = ${fmt(e.qD, 1)} kPa` },
      { item: 'PFM Design Earth Coefficients', formula: 'Computed with factored φ\'d', val: `Ka,d = ${fmt(e.coeffPfm.Kah, 3)} | Kp,d = ${fmt(e.coeffPfm.Kph, 3)}` },
      { item: 'Groundwater & Seepage Head', formula: `${s.waterMode === 'seepage' ? 'Linear head drop' : 'Hydrostatic'}: Δh = ${fmt(s.deltaH, 2)} m, Lflow = ${fmt(s.Lflow, 2)} m`, val: `u_toe = ${fmt(s.uToe_ret, 1)} / ${fmt(s.uToe_exc, 1)} kPa` },
      { item: 'Hydraulic Exit Gradient (Piping)', formula: `i = Δh / Lflow vs ic = (γsat − γw) / γw = ${fmt(s.ic, 3)}`, val: s.hasSeepageHead ? `i = ${fmt(s.iSeep, 3)} (FOS = ${fmt(s.fosPiping, 2)})` : 'No seepage gradient', hl: s.hasSeepageHead }
    ]),
    stepsCard('2. Toe Embedment Limit Equilibrium (Blum Pivot)', 'GEO Pub 1/2023 Ch. 6 & 7', res.urEmbedGov <= 1 ? 'PASS' : 'FAIL', res.urEmbedGov <= 1 ? 'pass' : 'fail', [
      { item: 'Blum Pivot Depth zpiv', formula: 'Heff + Deff / 1.2 (20% fixed-earth allowance below pivot)', val: `${fmt(g.zPiv, 2)} m` },
      { item: 'PFM Overturning / Resisting Moments', formula: 'Integrated active + net water vs passive about zpiv', val: `Mact = ${fmt(pfm.eq.M_act, 1)} | Mres = ${fmt(pfm.eq.M_res, 1)} kNm/m` },
      { item: isPFM ? 'PFM Toe Stability UR (GOVERNING)' : 'PFM Toe Stability UR (Reference)', formula: 'Mact,PFM / Mres,PFM ≤ 1.00', val: `${fmt(pfm.urEmbed, 3)} (Dreq = ${fmt(pfm.req.Dreq, 2)} m)`, hl: isPFM },
      { item: 'Characteristic Moments (GFM)', formula: 'Unfactored earth & water pressures about zpiv', val: `Mact = ${fmt(gfm.eq.M_act, 1)} | Mres = ${fmt(gfm.eq.M_res, 1)} kNm/m` },
      { item: !isPFM ? 'GFM Toe FOS (GOVERNING)' : 'GFM Toe FOS (Reference Only)', formula: `Mres,char / Mact,char ≥ ${inp.fosMin.toFixed(2)}`, val: `FOS = ${fmt(gfm.fosEmbed, 2)} (Dreq = ${fmt(gfm.req.Dreq, 2)} m)`, hl: !isPFM }
    ]),
    stepsCard('3. Embedded Wall Structural Section Check', st.type === 'steel' ? 'HK CoP Steel 2011' : 'HK CoP Concrete 2013', st.pass ? 'PASS' : 'FAIL', st.pass ? 'pass' : 'fail', structRows),
    stepsCard('4. SLS Elastic Wall Deflection & Ground Movement', 'GEO Pub 1/2023 Ch. 8 (Ref.)', `${fmt(sls.deltaH_pctHe, 2)}% He`, sls.deltaH_pctHe <= 0.5 ? 'info' : 'warn', [
      { item: 'Wall Flexural Rigidity EI', formula: st.type === 'steel' ? 'E_steel (205 GPa) × Ix' : '0.7 × Ec × Ig (cracked SLS rigidity)', val: `${fmt(st.EI_kNm2_m, 0)} kNm²/m` },
      { item: 'Cantilever Integration Depth z_fix', formula: 'Characteristic zero-shear depth below formation', val: `${fmt(sls.zFix, 2)} m` },
      { item: 'Estimated Elastic Top Deflection δh', formula: '∫ (M_SLS(z) / EI) · z dz', val: `${fmt(sls.deltaH_mm, 1)} mm (${fmt(sls.deltaH_pctHe, 2)}% He)`, hl: true },
      { item: 'Empirical Ground Settlement δv (Ch. 8)', formula: '≈ 0.50 × δh (GEO Pub 1/2023 Ch. 8 when > 0.1% He)', val: `${fmt(sls.deltaV_est_mm, 1)} mm` },
      { item: 'Empirical 0.5% He Benchmark', formula: '0.005 × He × 1000', val: `${fmt(sls.slsLimit_mm, 1)} mm` }
    ], '<strong>Note:</strong> Elastic cantilever integration provides a preliminary SLS stiffness check; deep excavations near sensitive receivers require SSI / FEM verification (Ch. 8).')
  ].join('');
}

// ---------- MODULE 2: STRUTTED ELS ----------
function renderStruttedResults(res, bannerWrap, overviewEl, checksEl) {
  const { geometry: g, seepage: s, earth: e, pfm, gfm, strutLevels, govStrut, govWaler, actions: a, wallStruct: ws, thermal, inputs: inp } = res;
  const isPFM = inp.designApproach === 'PFM';

  renderBanner(
    bannerWrap,
    res,
    isPFM
      ? `GEO Pub 1/2023 Ch. 6 PFM Toe Stability (UR ≤ 1.00) + HK CoP Steel 2011 / Concrete 2013 ULS Member Checks`
      : `GEO Pub 1/2023 Ch. 6 GFM Toe Stability (FOS ≥ ${inp.fosMin.toFixed(2)}) + HK CoP Steel 2011 / Concrete 2013 ULS Member Checks`,
    [
      { l: t('governingUR'), v: fmt(res.summary.governingUR, 3) },
      { l: 'Toe Req. D', v: `${fmt(res.reqDGov, 2)} m` },
      { l: `Max Strut S${govStrut.level}`, v: `${fmt(govStrut.Fs_uls_kN, 0)} kN` },
      { l: 'Wall ULS Md', v: `${fmt(a.Md_kNm_m, 1)} kNm/m` }
    ]
  );

  overviewEl.className = 'overview-grid two-col';
  overviewEl.innerHTML = `
    <article class="card">
      <div class="card-header">
        <h3 class="card-title">Multi-Propped ELS Cross-Section &amp; Strut Forces <span class="card-clause">Ch. 3, 4 &amp; 7</span></h3>
        <span class="badge info">${g.struts.length} Level${g.struts.length > 1 ? 's' : ''} | Sh = ${fmt(g.Sh, 1)} m</span>
      </div>
      <div class="card-body"><div class="svg-wrap">${renderStruttedSectionSvg(res)}</div></div>
    </article>
    <article class="card">
      <div class="card-header">
        <h3 class="card-title">Wall Bending Moment &amp; Shear Diagrams <span class="card-clause">Multi-Span Ch. 7</span></h3>
        <span class="badge ${ws.pass ? 'pass' : 'fail'}">Wall UR = ${fmt(ws.urMax, 3)}</span>
      </div>
      <div class="card-body"><div class="svg-wrap">${renderWallMVSvg(res)}</div></div>
    </article>
    <article class="card" style="grid-column:1/-1">
      <div class="card-header">
        <h3 class="card-title">ELS System Verification Dashboard <span class="card-clause">${esc(inp.designApproach)} Governing</span></h3>
      </div>
      <div class="card-body">
        <div class="kpi-grid">
          ${kpiBox(isPFM ? 'Toe Stability (PFM — Gov.)' : 'Toe Stability (GFM — Gov.)', isPFM ? `UR ${fmt(pfm.urToe, 3)}` : `FOS ${fmt(gfm.fosToe, 2)}`, `Deff = ${fmt(g.Deff, 2)} m vs Req = ${fmt(res.reqDGov, 2)} m`, res.urToeGov)}
          ${kpiBox(`Strut Buckling (S${govStrut.level})`, `UR ${fmt(govStrut.strutCheck.urCombined, 3)}`, `Fs = ${fmt(govStrut.Fs_uls_kN, 0)} / Pc = ${fmt(govStrut.strutCheck.Pc_kN, 0)} kN (λ=${fmt(govStrut.strutCheck.lambda, 0)})`, govStrut.strutCheck.urCombined)}
          ${kpiBox(`Waler Beam (S${govWaler.level})`, `UR ${fmt(govWaler.walerCheck.urMax, 3)}`, `Mw = ${fmt(govWaler.walerCheck.Mw_kNm, 0)} / Mc = ${fmt(govWaler.walerCheck.Mc_kNm, 0)} kNm`, govWaler.walerCheck.urMax)}
          ${kpiBox('Wall Flexure (ULS)', `UR ${fmt(ws.urM, 3)}`, `Md = ${fmt(a.Md_kNm_m, 1)} / Mc = ${fmt(ws.Mc_kNm_m, 1)} kNm/m`, ws.urM)}
          ${kpiBox('Wall Shear (ULS)', `UR ${fmt(ws.urV, 3)}`, `Vd = ${fmt(a.Vd_kN_m, 1)} / Vc = ${fmt(ws.Vc_kN_m, 1)} kN/m`, ws.urV)}
          ${kpiBox('Piping Exit Gradient', s.hasSeepageHead ? (isPFM ? `UR ${fmt(s.urPiping, 3)}` : `FOS ${fmt(s.fosPiping, 2)}`) : 'N/A', s.hasSeepageHead ? (isPFM ? `i=${fmt(s.iSeep, 3)} vs 0.67·ic=${fmt(s.icDesign, 3)} (Tbl 6.2 Note 1)` : `i = ${fmt(s.iSeep, 3)} vs ic = ${fmt(s.ic, 3)}`) : 'Hydrostatic', s.hasSeepageHead ? s.urPiping : null, 'ref')}
        </div>
      </div>
    </article>`;

  const strutRows = strutLevels.map((sl) => ({
    item: `Level S${sl.level} (z = ${fmt(sl.z, 2)} m, htrib = ${fmt(sl.hTrib, 2)} m)`,
    formula: `Eq: ${fmt(sl.R_char_m, 1)} | App: ${fmt(sl.R_app_m, 1)} | ULS: ${fmt(sl.R_uls_m, 1)} kN/m × ${fmt(g.Sh, 1)}m${thermal.F_temp_kN > 0 ? ` + ${fmt(thermal.F_temp_kN, 0)}kN` : ''}`,
    val: `${fmt(sl.Fs_uls_kN, 1)} kN (UR ${fmt(sl.strutCheck.urCombined, 3)})`,
    hl: sl.level === govStrut.level
  }));

  const sc = govStrut.strutCheck;
  const wc = govWaler.walerCheck;

  checksEl.innerHTML = [
    stepsCard('1. Free-Earth Toe Stability about Lowest Strut', 'GEO Pub 1/2023 Ch. 6 & 7', res.urToeGov <= 1 ? 'PASS' : 'FAIL', res.urToeGov <= 1 ? 'pass' : 'fail', [
      { item: 'Pivot Depth (Lowest Strut)', formula: `Level S${g.struts.length}`, val: `z_bot = ${fmt(g.zBot, 2)} m` },
      { item: 'PFM Driving / Resisting Moments', formula: `φ'd = ${fmt(e.phiD, 2)}°, Ka,d = ${fmt(e.coeffPfm.Kah, 3)}, Kp,d = ${fmt(e.coeffPfm.Kph, 3)}`, val: `Md = ${fmt(pfm.res.M_drive_bot, 1)} | Mr = ${fmt(pfm.res.M_res_bot, 1)} kNm/m` },
      { item: isPFM ? 'PFM Toe UR (GOVERNING)' : 'PFM Toe UR (Reference)', formula: 'Md,PFM / Mr,PFM ≤ 1.00', val: `${fmt(pfm.urToe, 3)} (Dreq = ${fmt(pfm.Dreq, 2)} m)`, hl: isPFM },
      { item: 'GFM Characteristic Moments', formula: `φ' = ${fmt(inp.phi, 1)}°, Ka = ${fmt(e.coeffChar.Kah, 3)}, Kp = ${fmt(e.coeffChar.Kph, 3)}`, val: `Md = ${fmt(gfm.res.M_drive_bot, 1)} | Mr = ${fmt(gfm.res.M_res_bot, 1)} kNm/m` },
      { item: !isPFM ? 'GFM Toe FOS (GOVERNING)' : 'GFM Toe FOS (Reference Only)', formula: `Mr,char / Md,char ≥ ${inp.fosMin.toFixed(2)}`, val: `FOS = ${fmt(gfm.fosToe, 2)} (Dreq = ${fmt(gfm.Dreq, 2)} m)`, hl: !isPFM },
      { item: 'Terzaghi-Peck Apparent Envelope (Ch. 7)', formula: `0.65 Ka σ'v(Heff) + u_avg (for strut load envelope)`, val: `${fmt(e.pAppTotal_char, 1)} kPa (soil ${fmt(e.pAppSoil_char, 1)} + water ${fmt(e.pAppWater_avg, 1)})` }
    ]),
    stepsCard('2. Multi-Level Strut Loads Schedule', 'Ch. 7 Equilibrium & Envelope', govStrut.strutCheck.pass ? 'PASS' : 'FAIL', govStrut.strutCheck.pass ? 'pass' : 'fail', strutRows,
      thermal.F_temp_kN > 0 ? `<strong>Thermal Load Included:</strong> ΔT = ${thermal.deltaT_C}°C, restraint kT = ${thermal.kRestraint} → F_temp = ${fmt(thermal.F_temp_kN, 1)} kN added per strut.` : ''),
    stepsCard(`3. Governing Strut Buckling Check (Level S${govStrut.level})`, 'HK CoP Steel 2011 Cl. 8.7.5', sc.pass ? 'PASS' : 'FAIL', sc.pass ? 'pass' : 'fail', [
      { item: 'Strut Section & Steel Grade', formula: `${sc.section.name} (Curve ${sc.section.curve}, a0 = ${sc.section.a0}, py = ${sc.py_MPa} MPa)`, val: `Ag = ${sc.section.A_cm2} cm², ry = ${sc.section.ry_cm} cm` },
      { item: 'Slenderness Ratio λ', formula: `Leff / ry = (${fmt(sc.Leff_m, 2)} × 1000) / ${fmt(sc.section.ry_cm * 10, 1)}`, val: `${fmt(sc.lambda, 1)} (λ0 = ${fmt(sc.lambda0, 1)})` },
      { item: 'Euler Stress pE & Perry η', formula: 'pE = π²E/λ², η = a0(λ − λ0)/1000', val: `pE = ${fmt(sc.pE, 1)} MPa | η = ${fmt(sc.eta, 3)}` },
      { item: 'Compressive Strength pc & Capacity Pc', formula: 'Perry-Robertson Appendix 8.1; Pc = Ag × pc', val: `pc = ${fmt(sc.pc, 1)} MPa | Pc = ${fmt(sc.Pc_kN, 1)} kN`, hl: true },
      { item: 'Eccentricity Moment Me & Capacity Mc', formula: `Me = Fs × e (${sc.ecc_mm} mm) vs Mc = py × Sx`, val: `Me = ${fmt(sc.Me_kNm, 1)} / Mc = ${fmt(sc.Mc_kNm, 1)} kNm` },
      { item: 'Combined Interaction UR', formula: `Fs/Pc (${fmt(sc.urAxial, 3)}) + Me/Mc (${fmt(sc.urMoment, 3)}) ≤ 1.00`, val: `${fmt(sc.urCombined, 3)}`, hl: true }
    ]),
    stepsCard(`4. Waler Beam (S${govWaler.level}) & Embedded Wall Check`, 'HK Steel 2011 / Concrete 2013', (wc.pass && ws.pass) ? 'PASS' : 'FAIL', (wc.pass && ws.pass) ? 'pass' : 'fail', [
      { item: 'Waler Section & Continuous Load', formula: `${wc.section.name} spanning Sh = ${fmt(g.Sh, 1)} m under w = ${fmt(govWaler.R_uls_m, 1)} kN/m`, val: `Mw = ${fmt(wc.Mw_kNm, 1)} kNm | Vw = ${fmt(wc.Vw_kN, 1)} kN` },
      { item: 'Waler Flexure & Shear Capacity', formula: 'Mc,w = py Sx | Vc,w = 0.6 py Av', val: `Mc = ${fmt(wc.Mc_kNm, 1)} kNm | Vc = ${fmt(wc.Vc_kN, 1)} kN` },
      { item: 'Waler Governing UR', formula: `MAX(Mw/Mc, Vw/Vc) ≤ 1.00`, val: `${fmt(wc.urMax, 3)} (${wc.pass ? 'PASS' : 'FAIL'})`, hl: true },
      { item: 'Embedded Wall Section', formula: ws.type === 'steel' ? `${ws.section.name} (py=${ws.py_MPa})` : `RC h=${ws.rcThickness_mm}mm, T${ws.rcBarDia_mm}@${ws.rcBarSpacing_mm}, C${ws.fcu_MPa}`, val: `Mc = ${fmt(ws.Mc_kNm_m, 1)} kNm/m | Vc = ${fmt(ws.Vc_kN_m, 1)} kN/m` },
      { item: 'Wall ULS Design Actions', formula: `Peak M at z = ${fmt(a.z_Mmax, 2)} m | Peak V at z = ${fmt(a.z_Vmax, 2)} m`, val: `Md = ${fmt(a.Md_kNm_m, 1)} kNm/m | Vd = ${fmt(a.Vd_kN_m, 1)} kN/m` },
      { item: 'Wall Flexure / Shear UR', formula: 'Md/Mc  |  Vd/Vc  ≤ 1.00', val: `${fmt(ws.urM, 3)}  |  ${fmt(ws.urV, 3)}`, hl: true }
    ])
  ].join('');
}

// ---------- MODULE 3: HYDRAULIC & BASAL HEAVE ----------
function renderHydraulicResults(res, bannerWrap, overviewEl, checksEl) {
  const { piping: p, uplift: u, heave: h, inputs: inp } = res;
  const isPFM = inp.designApproach === 'PFM';

  renderBanner(
    bannerWrap,
    res,
    isPFM
      ? `GEO Pub 1/2023 Table 6.2 (PFM): Piping & Uplift γm = 0.67 (Table 6.2 Note 1) & Basal Heave (γm,su = ${inp.gammaMsu})`
      : `GEO Pub 1/2023 Ch. 6 & 7 (GFM): Unified FOS ≥ ${inp.fosMin.toFixed(2)} for Piping, Hydraulic Uplift & Basal Heave`,
    [
      { l: t('governingUR'), v: fmt(res.summary.governingUR, 3) },
      { l: isPFM ? 'Piping UR (PFM)' : 'Piping FOS', v: p.enabled ? (isPFM ? fmt(p.ur, 3) : fmt(p.fosPipingGov, 2)) : 'Off' },
      { l: isPFM ? 'Uplift UR (PFM)' : 'Uplift FOS', v: u.enabled ? (isPFM ? fmt(u.ur, 3) : fmt(u.fosUplift, 2)) : 'Off' },
      { l: 'Heave UR', v: h.enabled ? fmt(h.urGov, 3) : 'Off' }
    ]
  );

  overviewEl.className = 'overview-grid';
  overviewEl.innerHTML = `
    <article class="card">
      <div class="card-header">
        <h3 class="card-title">Geotechnical Base Instability Mechanisms <span class="card-clause">GEO Pub 1/2023 Ch. 6 &amp; 7</span></h3>
        <span class="badge ${res.summary.pass ? 'pass' : 'fail'}">UR = ${fmt(res.summary.governingUR, 3)}</span>
      </div>
      <div class="card-body"><div class="svg-wrap">${renderHydraulicSvg(res)}</div></div>
    </article>
    <article class="card">
      <div class="card-header"><h3 class="card-title">Base Stability Summary (${inp.designApproach})</h3></div>
      <div class="card-body">
        <div class="kpi-grid">
          ${kpiBox('Piping / Hydraulic Boiling', p.enabled ? (isPFM ? `UR ${fmt(p.ur, 3)}` : `FOS ${fmt(p.fosPipingGov, 2)}`) : 'Disabled', p.enabled ? (isPFM ? `i=${fmt(p.iExit, 3)} vs 0.67·ic=${fmt(p.icDesign, 3)} (Tbl 6.2 Note 1) | Dmin=${fmt(p.DminPiping, 2)} m` : `i = ${fmt(p.iExit, 3)} vs ic = ${fmt(p.ic, 3)} | Dmin = ${fmt(p.DminPiping, 2)} m`) : 'Enable in sidebar', p.enabled ? p.ur : null, 'ref')}
          ${kpiBox('Impermeable Plug Uplift', u.enabled ? (isPFM ? `UR ${fmt(u.ur, 3)}` : `FOS ${fmt(u.fosUplift, 2)}`) : 'Disabled', u.enabled ? (isPFM ? `ub=${fmt(u.uBase, 1)} vs 0.67·W=${fmt(u.WplugDesign, 1)} kPa (Tbl 6.2 Note 1)` : `W = ${fmt(u.Wplug, 1)} vs ub = ${fmt(u.uBase, 1)} kPa`) : 'Enable in sidebar', u.enabled ? u.ur : null, 'ref')}
          ${kpiBox(`Basal Heave (${h.methodLabel})`, h.enabled ? (isPFM ? `UR ${fmt(h.urGov, 3)}` : `FOS ${fmt(h.fosGov, 2)}`) : 'Disabled', h.enabled ? `su = ${fmt(inp.su, 1)} kPa | Nc = ${fmt(h.NcBE, 2)}` : 'Enable in sidebar', h.enabled ? h.urGov : null, 'ref')}
          ${kpiBox('JSA Slip-Circle (Embedment)', h.enabled ? `FOS ${fmt(h.slipCircle.fosGFM, 2)}` : 'Disabled', h.enabled ? `r = ${fmt(h.slipCircle.rSlip, 2)} m (hs=${inp.hsStrut}m, d=${fmt(h.slipCircle.dArc, 1)}m)` : 'Reference', null, 'ref')}
        </div>
      </div>
    </article>`;

  const cards = [];
  if (p.enabled) {
    cards.push(stepsCard(
      `1. Piping / Hydraulic Boiling Check (${inp.designApproach})`,
      isPFM ? 'GEO Pub 1/2023 Table 6.2 Note (1) (γm = 0.67)' : 'GEO Pub 1/2023 Ch. 7 (GFM)',
      p.pass ? 'PASS' : 'FAIL', p.pass ? 'pass' : 'fail', [
        { item: 'Net Hydraulic Head Difference Δh', formula: '(He + zw,exc) − zw,ret', val: `${fmt(p.deltaH, 2)} m` },
        { item: 'Linear Seepage Flow Path Lflow', formula: `d_ret (${fmt(p.dRet, 2)}) + d_exc (${fmt(p.dExc, 2)})`, val: `${fmt(p.Lflow, 2)} m` },
        { item: 'Exit Gradient i vs Critical Gradient ic', formula: `i = Δh / Lflow  |  ic = (γsat − γw) / γw`, val: `i = ${fmt(p.iExit, 3)}  |  ic = ${fmt(p.ic, 3)}` },
        isPFM
          ? { item: 'PFM 1D Exit Gradient Check (Table 6.2 Note 1)', formula: `ic,d = 0.67 × ic = ${fmt(p.icDesign, 3)}  →  UR = i / ic,d`, val: `UR = ${fmt(p.ur1D_PFM, 3)} (Ref FOS = ${fmt(p.fosPiping1D, 2)})` }
          : { item: '1D Exit Gradient FOS (GFM)', formula: 'ic / i_exit ≥ ' + inp.fosMin.toFixed(2), val: `FOS = ${fmt(p.fosPiping1D, 2)}` },
        isPFM
          ? { item: 'PFM Terzaghi Prism (D × D/2, γm = 0.67)', formula: `0.67·W' = ${fmt(p.WprismDesign, 1)} kN/m vs U = ${fmt(p.Uprism, 1)} kN/m`, val: `UR = ${fmt(p.urTerz_PFM, 3)} (Ref FOS = ${fmt(p.fosTerzaghiPrism, 2)})` }
          : { item: 'Terzaghi Soil Prism (D × D/2) FOS', formula: `W' = ${fmt(p.Wprism, 1)} kN/m vs U = ${fmt(p.Uprism, 1)} kN/m (htoe = ${fmt(p.hToeExcess, 2)} m)`, val: `FOS = ${fmt(p.fosTerzaghiPrism, 2)}` },
        { item: `Governing Piping UR (${inp.designApproach}) & Dmin`, formula: isPFM ? 'MAX(i / (0.67·ic), U / (0.67·W\')) ≤ 1.00' : 'FOSmin / MIN(FOS_1D, FOS_Terz) ≤ 1.00', val: `UR = ${fmt(p.ur, 3)} (Dmin = ${fmt(p.DminPiping, 2)} m)`, hl: true }
      ]
    ));
  }
  if (u.enabled) {
    cards.push(stepsCard(
      `2. Hydraulic Uplift of Impermeable Base Plug (${inp.designApproach})`,
      isPFM ? 'GEO Pub 1/2023 Table 6.2 Note (1) (γm = 0.67)' : 'GEO Pub 1/2023 Ch. 7 (GFM)',
      u.pass ? 'PASS' : 'FAIL', u.pass ? 'pass' : 'fail', [
        { item: 'Piezometric Head at Plug Underside', formula: 'h_piezo = He + tplug − zw,art', val: `${fmt(u.hPiezo, 2)} m` },
        { item: 'Upward Uplift Water Pressure ub', formula: 'γw × h_piezo', val: `${fmt(u.uBase, 1)} kPa` },
        { item: 'Downward Overburden & Ballast Weight', formula: `γplug × tplug + q_bal (${inp.gammaPlug}×${inp.tPlug} + ${inp.qBallast})`, val: `${fmt(u.Wplug, 1)} kPa` },
        isPFM
          ? { item: 'PFM Factored Stabilising Weight (Table 6.2 Note 1)', formula: `W_plug,d = γm × W_plug = 0.67 × ${fmt(u.Wplug, 1)}`, val: `${fmt(u.WplugDesign, 1)} kPa (Ref FOS = ${fmt(u.fosUplift, 2)})`, hl: true }
          : { item: 'Uplift Factor of Safety (GFM)', formula: `W_plug / u_b ≥ ${inp.fosMin.toFixed(2)}`, val: `FOS = ${fmt(u.fosUplift, 2)}`, hl: true },
        { item: 'Required Plug Thickness t_req', formula: isPFM ? '0.67·(γplug·t + q_bal) ≥ γw·h_piezo' : 'For FOS = FOSmin without dewatering', val: u.tPlugReq !== null ? `${fmt(u.tPlugReq, 2)} m` : 'Requires dewatering / tension piles' },
        { item: `Uplift Utilization Ratio (${inp.designApproach})`, formula: isPFM ? 'u_b / (0.67 × W_plug) ≤ 1.00' : 'FOSmin / FOS_uplift ≤ 1.00', val: `${fmt(u.ur, 3)}`, hl: true }
      ]
    ));
  }
  if (h.enabled) {
    cards.push(stepsCard(`3. Cohesive Soil Basal Heave (${h.methodLabel})`, `GEO Pub 1/2023 Ch. 6 & 7 (${inp.designApproach})`, h.pass ? 'PASS' : 'FAIL', h.pass ? 'pass' : 'fail', [
      { item: 'Excavation Ratios & Bjerrum-Eide Nc', formula: `He/B = ${fmt(h.HB, 2)}, B/L = ${fmt(h.BL, 2)} → Nc,strip = ${fmt(h.NcStrip, 2)}, sc = ${fmt(h.scShape, 2)}`, val: `Nc = ${fmt(h.NcBE, 2)}` },
      { item: 'Driving Overburden Stress', formula: `Char: γclay He + q  |  PFM: γclay He + γf,q q`, val: `Char = ${fmt(h.qDriveChar, 1)} | PFM = ${fmt(h.qDrivePFM, 1)} kPa` },
      { item: 'PFM Design Undrained Strength su,d', formula: `su / γm,su = ${inp.su} / ${inp.gammaMsu}`, val: `${fmt(h.suD, 1)} kPa` },
      { item: 'Method A: Bjerrum & Eide (1956)', formula: 'Nc su / (γHe + q)', val: `GFM FOS = ${fmt(h.bjerrum.fosGFM, 2)} | PFM UR = ${fmt(h.bjerrum.urPFM, 3)}`, hl: h.method === 'bjerrum' },
      { item: 'Method B: Terzaghi (1943)', formula: `B1 = min(0.7B, Thard) = ${fmt(h.terzaghi.B1, 2)} m`, val: `GFM FOS = ${fmt(h.terzaghi.fosGFM, 2)} | PFM UR = ${fmt(h.terzaghi.urPFM, 3)}`, hl: h.method === 'terzaghi' },
      { item: 'Method C: JSA Slip-Circle (Embedment)', formula: `r = hs + min(D,Thard) = ${fmt(h.slipCircle.rSlip, 2)} m, θ = ${fmt(h.slipCircle.thetaDeg, 1)}°`, val: `GFM FOS = ${fmt(h.slipCircle.fosGFM, 2)} | PFM UR = ${fmt(h.slipCircle.urPFM, 3)}`, hl: h.method === 'slipcircle' },
      { item: `Governing Basal Heave UR (${inp.designApproach})`, formula: `${h.methodLabel} ≤ 1.00`, val: `${fmt(h.urGov, 3)}`, hl: true }
    ], '', cards.length % 2 === 0));
  }

  checksEl.innerHTML = cards.join('');
}

// ---------- MODULE 4: SLS & 5A MONITORING PLAN ----------
function renderMonitoringResults(res, bannerWrap, overviewEl, checksEl) {
  const { deformation: def, receiver: rec, fiveA, slsChecks, inputs: inp } = res;

  renderBanner(
    bannerWrap,
    res,
    `GEO Pub 1/2023 Ch. 8 & 9 + TGN No. 54: Predicted SLS ≤ Action Level 3 (A3) & Live 5A Monitoring < Action Level 3`,
    [
      { l: 'Pred. δh,max', v: `${fmt(def.deltaH_mm, 1)} mm` },
      { l: 'Pred. δv,max', v: `${fmt(def.deltaV_mm, 1)} mm` },
      { l: 'Receiver β', v: `1 / ${rec.betaInv.toLocaleString()}` },
      { l: 'Live 5A Status', v: fiveA.worstLive.label }
    ]
  );

  overviewEl.className = 'overview-grid two-col';
  overviewEl.innerHTML = `
    <article class="card">
      <div class="card-header">
        <h3 class="card-title">Ground Settlement Trough &amp; 5A Trigger Levels <span class="card-clause">Ch. 8 &amp; 9</span></h3>
        <span class="badge ${slsChecks.urSettlePred <= 1 ? 'pass' : 'fail'}">δv = ${fmt(def.deltaV_mm, 1)} / ${fmt(inp.limitSettleA3_mm, 1)} mm</span>
      </div>
      <div class="card-body"><div class="svg-wrap">${renderTroughSvg(res)}</div></div>
    </article>
    <article class="card">
      <div class="card-header">
        <h3 class="card-title">Wall Lateral Deflection Profile <span class="card-clause">Ch. 8</span></h3>
        <span class="badge ${slsChecks.urDeflectPred <= 1 ? 'pass' : 'fail'}">δh = ${fmt(def.deltaH_mm, 1)} / ${fmt(inp.limitDeflectA3_mm, 1)} mm</span>
      </div>
      <div class="card-body"><div class="svg-wrap">${renderWallDeflectionSvg(res)}</div></div>
    </article>
    <article class="card" style="grid-column:1/-1">
      <div class="card-header"><h3 class="card-title">SLS Deformation &amp; Live 5A Site Status</h3></div>
      <div class="card-body">
        <div class="kpi-grid">
          ${kpiBox('Predicted Wall Deflection δh', `${fmt(def.deltaH_mm, 1)} mm`, `${fmt(def.deltaH_pctHe, 2)}% He vs A3 = ${fmt(inp.limitDeflectA3_mm, 1)} mm`, slsChecks.urDeflectPred)}
          ${kpiBox('Predicted Ground Settlement δv', `${fmt(def.deltaV_mm, 1)} mm`, `${fmt(def.deltaV_pctHe, 2)}% He (δv/δh = ${fmt(inp.kvhRatio, 2)}) vs A3 = ${fmt(inp.limitSettleA3_mm, 1)} mm`, slsChecks.urSettlePred)}
          ${kpiBox('Receiver Angular Distortion β', `1 / ${rec.betaInv.toLocaleString()}`, `${rec.damageClass.cat} vs A3 = 1 / ${inp.limitTiltA3_inv}`, slsChecks.urTiltPred)}
          ${kpiBox('Live 5A Site Status', fiveA.worstLive.label, `${fiveA.worstLive.param}: ${fiveA.worstLive.reading} / ${fiveA.worstLive.limit}`, null, fiveA.worstLive.tierIndex <= 0 ? 'pass' : (fiveA.worstLive.tierIndex <= 2 ? 'warn' : 'fail'))}
        </div>
      </div>
    </article>`;

  // 5A Trigger Table HTML
  const fiveARowsHtml = fiveA.triggerMatrix.map((tr) => `
    <tr>
      <td><span class="level-pill ${tr.css}">${esc(state.lang === 'zh' ? tr.labelZh : tr.label)}</span></td>
      <td class="mono">${Math.round(tr.frac * 100)}% A3</td>
      <td class="val">${fmt(tr.settle_mm, 1)} mm</td>
      <td class="val">${fmt(tr.deflect_mm, 1)} mm</td>
      <td class="val">1 / ${tr.tilt_inv.toLocaleString()}</td>
      <td class="val">${fmt(tr.water_m, 2)} m</td>
      <td>${esc(state.lang === 'zh' ? tr.actionZh : tr.actionEn)}</td>
    </tr>`).join('');

  const liveRowsHtml = fiveA.liveStatuses.map((ls) => `
    <tr>
      <td>${esc(ls.param)}</td>
      <td class="mono">${esc(ls.reading)}</td>
      <td class="mono">${esc(ls.limit)}</td>
      <td class="mono">${fmt(ls.ratio * 100, 1)}%</td>
      <td><span class="level-pill ${ls.css}">${esc(state.lang === 'zh' ? ls.labelZh : ls.label)}</span></td>
    </tr>`).join('');

  checksEl.innerHTML = [
    stepsCard('1. Ch. 8 Ground Movement & Receiver Impact Assessment', 'GEO Pub 1/2023 Ch. 8', rec.damageClass.cat, rec.damageClass.severity, [
      { item: 'Wall Deflection Basis', formula: inp.deflectionSource === 'custom' ? 'Custom FEM / SSI input' : `${def.wallLabel} in ${def.groundLabel} (${def.empPct}% He)`, val: `δh,max = ${fmt(def.deltaH_mm, 1)} mm (${fmt(def.deltaH_pctHe, 2)}% He)` },
      { item: 'Settlement Correlation (Ch. 8)', formula: `δv,max = (δv/δh) × δh,max = ${inp.kvhRatio} × ${fmt(def.deltaH_mm, 1)}`, val: `${fmt(def.deltaV_mm, 1)} mm (${fmt(def.deltaV_pctHe, 2)}% He)`, hl: true },
      { item: 'Empirical 0.5% He Benchmark', formula: '0.005 × He × 1000 (Ch. 8/9 scaling limit)', val: `${fmt(def.empiricalCap05_mm, 1)} mm` },
      { item: 'Settlement Trough Model', formula: `${def.shape === 'concave' ? 'Hsieh & Ou (1998) Concave' : 'Clough & O\'Rourke (1990) Spandrel'} | x0 = ${fmt(def.xInfluence, 1)} m`, val: `Near δv(${inp.receiverDist_m}m) = ${fmt(rec.svNear_mm, 1)} mm | Far = ${fmt(rec.svFar_mm, 1)} mm` },
      { item: 'Differential Settlement & Angular Distortion', formula: `Δδv = ${fmt(rec.diffSettle_mm, 2)} mm over L = ${inp.receiverSpan_m} m`, val: `β = 1 / ${rec.betaInv.toLocaleString()} (Trough max 1 / ${rec.betaMaxInv.toLocaleString()})`, hl: true },
      { item: 'Burland & Wroth Damage Category', formula: rec.damageClass.desc, val: state.lang === 'zh' ? rec.damageClass.catZh : rec.damageClass.cat }
    ]),
    `<article class="card check-card">
      <div class="card-header">
        <h3 class="card-title">2. Live Site Monitoring 5A Classification <span class="card-clause">Ch. 9 &amp; 10</span></h3>
        <span class="level-pill ${fiveA.worstLive.css}">${esc(state.lang === 'zh' ? fiveA.worstLive.labelZh : fiveA.worstLive.label)}</span>
      </div>
      <div class="card-body">
        <table class="calc-table">
          <thead><tr><th>Parameter</th><th>Observed</th><th>A3 Limit</th><th>% of A3</th><th>5A Status</th></tr></thead>
          <tbody>${liveRowsHtml}</tbody>
        </table>
        <div class="note-box"><strong>Required Site Response (${esc(fiveA.worstLive.label)}):</strong> ${esc(fiveA.worstLive.tierIndex >= 0 ? (state.lang === 'zh' ? fiveA.worstLive.actionZh : fiveA.worstLive.actionEn) : (state.lang === 'zh' ? '所有監測讀數均處於正常範圍，繼續按 I&M 計劃進行常規監測。' : 'All readings within normal operating range. Continue routine instrumentation & monitoring (I&M) schedule per Ch. 10.'))}</div>
      </div>
    </article>`,
    `<article class="card check-card full-span">
      <div class="card-header">
        <h3 class="card-title">3. 5A Control Mechanism Trigger Matrix &amp; Graded Response Actions <span class="card-clause">GEO Pub 1/2023 Table 9.1 &amp; TGN No. 54</span></h3>
        <span class="badge info">5 Progressive Tiers</span>
      </div>
      <div class="card-body" style="overflow-x:auto">
        <table class="calc-table">
          <thead>
            <tr>
              <th>5A Tier</th><th>% of A3</th><th style="text-align:right">Settlement</th>
              <th style="text-align:right">Wall Defl.</th><th style="text-align:right">Tilt Limit</th>
              <th style="text-align:right">Drawdown</th><th>Graded Response Action (GEO Pub 1/2023 Ch. 9)</th>
            </tr>
          </thead>
          <tbody>${fiveARowsHtml}</tbody>
        </table>
      </div>
    </article>`
  ].join('');
}

// ==================== GLOBAL UI SYNC & BOOT ====================
function syncStaticTranslations() {
  document.querySelectorAll('[data-i18n]').forEach((el) => {
    const k = el.dataset.i18n;
    if (k) el.textContent = t(k);
  });
  const btnLang = document.getElementById('btnLang');
  if (btnLang) btnLang.textContent = t('btnLangToggle');
}

function renderAll() {
  syncStaticTranslations();
  renderSidebar();
  updateResultsOnly();
}

function initApp() {
  document.querySelectorAll('.nav-tab').forEach((tab) => {
    tab.addEventListener('click', () => {
      document.querySelectorAll('.nav-tab').forEach((b) => b.classList.remove('active'));
      tab.classList.add('active');
      state.module = tab.dataset.module;
      renderAll();
    });
  });

  document.getElementById('btnLang')?.addEventListener('click', () => {
    state.lang = state.lang === 'en' ? 'zh' : 'en';
    renderAll();
  });

  document.getElementById('btnExportExcel')?.addEventListener('click', () => {
    if (state.lastResult && !state.lastResult.invalid) {
      exportElsToExcel(state.module, state.lastResult);
    }
  });

  document.getElementById('btnPrint')?.addEventListener('click', () => {
    if (!state.lastResult || state.lastResult.invalid) return;
    const mod = state.module;
    const inp = state.inputs[mod];
    const isZh = state.lang === 'zh';
    const modNames = isZh
      ? { cantilever: '懸臂式圍護牆', strutted: '多道支撐深開挖 (ELS)', hydraulic: '隆起、管湧與抗上舉', monitoring: 'SLS 變形與 5A 監測計劃' }
      : { cantilever: 'Cantilever Embedded Wall', strutted: 'Multi-Propped Strutted ELS', hydraulic: 'Basal Heave, Piping & Uplift', monitoring: 'SLS Deformation & 5A Plan' };
    exportActiveCalcToPdf({
      lang: state.lang,
      filePrefix: 'GEO_Pub_1_2023',
      codeShort: 'HK GEO Pub 1/2023',
      codeTitle: isZh ? '香港土力工程處出版物 1/2023 — 深開挖與側向支撐 (ELS) 設計計算書' : 'HK GEO PUBLICATION NO. 1/2023 - ELS DESIGN CALCULATION SHEET',
      codeSubtitle: isZh ? '深開挖設計與施工指引 (土木工程拓展署 CEDD, 2023 年 12 月) — PFM/GFM、支撐、管湧上舉與 5A' : 'Deep Excavation Design and Construction (CEDD HK, Dec 2023) - PFM/GFM, Struts, Heave, Piping & 5A',
      footerText: isZh ? '香港土力工程處出版物 1/2023 — 深開挖與 ELS 設計計算書' : 'HK GEO Publication No. 1/2023 - Deep Excavation & ELS Calculation Sheet',
      accentHex: '#0284C7',
      moduleKey: mod,
      moduleLabel: modNames[mod] || mod,
      projectRef: inp?.projectRef || 'ELS-01'
    });
  });

  renderAll();
}

if (typeof document !== 'undefined') {
  initApp();
}
