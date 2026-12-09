// HK GEO Publication No. 1/2023 — Large Publication-Grade SVG Diagrams for All 4 ELS Modules
// Clean geometry, non-overlapping labels, accurate pressure/moment/shear/seepage/trough scaling.

function esc(s) {
  return String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

function f1(v) { return Number.isFinite(v) ? v.toFixed(1) : '—'; }
function f2(v) { return Number.isFinite(v) ? v.toFixed(2) : '—'; }

const DEFS_COMMON = `
  <defs>
    <pattern id="elsSoilHatch" width="12" height="12" patternUnits="userSpaceOnUse" patternTransform="rotate(35)">
      <rect width="12" height="12" fill="#f5ede0"/>
      <line x1="0" y1="0" x2="0" y2="12" stroke="#d8c3a5" stroke-width="1.2"/>
    </pattern>
    <pattern id="elsClayHatch" width="14" height="10" patternUnits="userSpaceOnUse">
      <rect width="14" height="10" fill="#e6ece8"/>
      <line x1="0" y1="5" x2="10" y2="5" stroke="#94a89d" stroke-width="1"/>
    </pattern>
    <pattern id="elsPlugHatch" width="10" height="10" patternUnits="userSpaceOnUse" patternTransform="rotate(-45)">
      <rect width="10" height="10" fill="#dbeafe"/>
      <line x1="0" y1="0" x2="0" y2="10" stroke="#93c5fd" stroke-width="1.3"/>
    </pattern>
    <marker id="arrBlue" markerWidth="8" markerHeight="8" refX="6" refY="4" orient="auto">
      <path d="M0,1 L7,4 L0,7 Z" fill="#0284c7"/>
    </marker>
    <marker id="arrRed" markerWidth="8" markerHeight="8" refX="6" refY="4" orient="auto">
      <path d="M0,1 L7,4 L0,7 Z" fill="#dc2626"/>
    </marker>
    <marker id="arrAmber" markerWidth="8" markerHeight="8" refX="6" refY="4" orient="auto">
      <path d="M0,1 L7,4 L0,7 Z" fill="#b45309"/>
    </marker>
    <marker id="arrNavy" markerWidth="8" markerHeight="8" refX="6" refY="4" orient="auto">
      <path d="M0,1 L7,4 L0,7 Z" fill="#0f2942"/>
    </marker>
  </defs>
`;

// ==================== 1. CANTILEVER EMBEDDED WALL CROSS-SECTION ====================
export function renderCantileverSectionSvg(res) {
  const { geometry: g, inputs: inp, profile, seepage, earth } = res;
  const W = 880, H = 500;
  const topY = 82, botY = 445;
  const wallX = 365;
  const wallThickPx = inp.wallSectionKey === 'RC-WALL' ? 20 : 12;

  const yScale = (botY - topY) / Math.max(1, g.L);
  const yOf = (z) => topY + z * yScale;

  const yExc = yOf(g.He);
  const yHeff = yOf(g.Heff);
  const yPiv = yOf(g.zPiv);
  const yToe = yOf(g.L);
  const yWtRet = yOf(Math.min(g.L, inp.zwRet));
  const yWtExc = yOf(Math.min(g.L, g.Heff + inp.zwExc));

  // Find max pressure for scaling active (right) and passive (left) polygons
  let maxP = 20;
  for (const pt of profile) {
    maxP = Math.max(maxP, pt.pa + pt.ua, pt.pp + pt.up);
  }
  const pScaleR = 175 / maxP; // right active+water width
  const pScaleL = 175 / maxP; // left passive+water width

  // Active total (pa + ua) and Active water (ua) polygons on retained side (right of wall)
  const actStartX = wallX + wallThickPx / 2 + 10;
  const actEarthPts = [`${actStartX},${yOf(0)}`];
  const actWaterPts = [`${actStartX},${yOf(0)}`];
  for (const pt of profile) {
    actEarthPts.push(`${(actStartX + (pt.pa + pt.ua) * pScaleR).toFixed(1)},${yOf(pt.z).toFixed(1)}`);
    actWaterPts.push(`${(actStartX + pt.ua * pScaleR).toFixed(1)},${yOf(pt.z).toFixed(1)}`);
  }
  actEarthPts.push(`${actStartX},${yToe.toFixed(1)}`);
  actWaterPts.push(`${actStartX},${yToe.toFixed(1)}`);

  // Passive total (pp + up) and Passive water (up) polygons on excavated side (left of wall)
  const pasStartX = wallX - wallThickPx / 2 - 10;
  const pasEarthPts = [`${pasStartX},${yHeff.toFixed(1)}`];
  const pasWaterPts = [`${pasStartX},${yHeff.toFixed(1)}`];
  for (const pt of profile) {
    if (pt.z >= g.Heff - 1e-4) {
      pasEarthPts.push(`${(pasStartX - (pt.pp + pt.up) * pScaleL).toFixed(1)},${yOf(pt.z).toFixed(1)}`);
      pasWaterPts.push(`${(pasStartX - pt.up * pScaleL).toFixed(1)},${yOf(pt.z).toFixed(1)}`);
    }
  }
  pasEarthPts.push(`${pasStartX},${yToe.toFixed(1)}`);
  pasWaterPts.push(`${pasStartX},${yToe.toFixed(1)}`);

  // Peak pressure labels
  const lastPt = profile[profile.length - 1];
  const pActToe = lastPt.pa + lastPt.ua;
  const pPasToe = lastPt.pp + lastPt.up;

  // Surcharge arrows along retained surface
  let qArrows = '';
  if (inp.q > 0) {
    for (let x = wallX + 42; x <= W - 65; x += 64) {
      qArrows += `<line x1="${x}" y1="${topY - 30}" x2="${x}" y2="${topY - 5}" stroke="#b45309" stroke-width="2" marker-end="url(#arrAmber)"/>`;
    }
    qArrows += `<line x1="${wallX + 26}" y1="${topY - 30}" x2="${W - 45}" y2="${topY - 30}" stroke="#b45309" stroke-width="2"/>`;
    qArrows += `<text x="${wallX + 210}" y="${topY - 37}" font-size="12" font-weight="700" fill="#92400e" text-anchor="middle">Surcharge q = ${f1(inp.q)} kPa${res.governingApproach === 'PFM' ? ` (PFM qd = ${f1(earth.qD)} kPa)` : ''}</text>`;
  }

  // Seepage flow arrow under toe if seepage mode & deltaH > 0
  let seepPath = '';
  if (seepage.waterMode === 'seepage' && seepage.deltaH > 0.05) {
    seepPath = `
      <path d="M ${wallX + 52},${Math.min(yToe - 25, yWtRet + 40)} C ${wallX + 45},${yToe + 30} ${wallX - 45},${yToe + 30} ${wallX - 52},${Math.max(yHeff + 22, yToe - 55)}"
            fill="none" stroke="#0284c7" stroke-width="2.2" stroke-dasharray="6,4" marker-end="url(#arrBlue)"/>
      <text x="${wallX}" y="${yToe + 34}" font-size="11.5" font-weight="700" fill="#0369a1" text-anchor="middle">Seepage i = ${seepage.iSeep.toFixed(3)} (Δh = ${f2(seepage.deltaH)} m, Lflow = ${f2(seepage.Lflow)} m)</text>
    `;
  }

  return `
  <svg viewBox="0 0 ${W} ${H}" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Cantilever Embedded Wall Cross-Section">
    ${DEFS_COMMON}
    <!-- Background -->
    <rect x="0" y="0" width="${W}" height="${H}" fill="#fbfdff"/>

    <!-- Retained Soil (Right) -->
    <rect x="${wallX + wallThickPx / 2}" y="${topY}" width="${W - wallX - wallThickPx / 2 - 20}" height="${botY - topY + 25}" fill="url(#elsSoilHatch)" stroke="#c2a988" stroke-width="1"/>
    <!-- Excavated Soil below Heff (Left) -->
    <rect x="30" y="${yHeff}" width="${wallX - wallThickPx / 2 - 30}" height="${botY - yHeff + 25}" fill="url(#elsSoilHatch)" stroke="#c2a988" stroke-width="1"/>

    <!-- Original Ground Line & Excavation Formation Line -->
    <line x1="${wallX + wallThickPx / 2}" y1="${topY}" x2="${W - 20}" y2="${topY}" stroke="#57432a" stroke-width="2.5"/>
    <line x1="30" y1="${yHeff}" x2="${wallX - wallThickPx / 2}" y2="${yHeff}" stroke="#57432a" stroke-width="2.5"/>
    ${g.overdig > 0 ? `
      <line x1="30" y1="${yExc}" x2="${wallX - wallThickPx / 2}" y2="${yExc}" stroke="#dc2626" stroke-width="1.4" stroke-dasharray="5,4"/>
      <text x="42" y="${yExc - 5}" font-size="11" font-weight="700" fill="#b91c1c">Nominal Formation He = ${f2(g.He)} m (+ΔH = ${f2(g.overdig)} m overdig)</text>
    ` : ''}

    <!-- Retained & Excavated Water Tables -->
    ${inp.zwRet < g.L ? `
      <line x1="${wallX + wallThickPx / 2}" y1="${yWtRet}" x2="${W - 24}" y2="${yWtRet}" stroke="#0284c7" stroke-width="2" stroke-dasharray="7,4"/>
      <polygon points="${W - 72},${yWtRet - 10} ${W - 60},${yWtRet - 10} ${W - 66},${yWtRet}" fill="#0284c7"/>
      <text x="${W - 28}" y="${yWtRet - 12}" font-size="11.5" font-weight="700" fill="#0369a1" text-anchor="end">DGWL zw,ret = ${f2(inp.zwRet)} m</text>
    ` : ''}
    ${inp.zwExc < g.Deff ? `
      <line x1="34" y1="${yWtExc}" x2="${wallX - wallThickPx / 2}" y2="${yWtExc}" stroke="#0284c7" stroke-width="2" stroke-dasharray="7,4"/>
      <polygon points="62,${yWtExc - 10} 74,${yWtExc - 10} 68,${yWtExc}" fill="#0284c7"/>
      <text x="80" y="${yWtExc - 6}" font-size="11" font-weight="700" fill="#0369a1">WT exc (${f2(inp.zwExc)} m below FL)</text>
    ` : ''}

    <!-- Active Pressure Diagram (Right) -->
    <polygon points="${actEarthPts.join(' ')}" fill="rgba(217,119,6,0.22)" stroke="#b45309" stroke-width="2"/>
    <polygon points="${actWaterPts.join(' ')}" fill="rgba(2,132,199,0.24)" stroke="#0284c7" stroke-width="1.6"/>

    <!-- Passive Pressure Diagram (Left) -->
    <polygon points="${pasEarthPts.join(' ')}" fill="rgba(21,128,61,0.20)" stroke="#15803d" stroke-width="2"/>
    <polygon points="${pasWaterPts.join(' ')}" fill="rgba(14,165,233,0.22)" stroke="#0284c7" stroke-width="1.6"/>

    <!-- Embedded Wall -->
    <rect x="${wallX - wallThickPx / 2}" y="${topY - 6}" width="${wallThickPx}" height="${yToe - topY + 6}"
          fill="${inp.wallSectionKey === 'RC-WALL' ? '#64748b' : '#1e3a5f'}" stroke="#0f172a" stroke-width="2" rx="2"/>

    <!-- Blum Pivot Line -->
    <line x1="${wallX - 65}" y1="${yPiv}" x2="${wallX + 65}" y2="${yPiv}" stroke="#dc2626" stroke-width="1.6" stroke-dasharray="4,3"/>
    <circle cx="${wallX}" cy="${yPiv}" r="4.5" fill="#dc2626"/>
    <text x="${wallX - 72}" y="${yPiv + 4}" font-size="11.5" font-weight="800" fill="#b91c1c" text-anchor="end">Blum Pivot z = ${f2(g.zPiv)} m</text>

    <!-- Surcharge & Seepage -->
    ${qArrows}
    ${seepPath}

    <!-- Dimension Lines (Left Margin) -->
    <line x1="115" y1="${topY}" x2="115" y2="${yHeff}" stroke="#0f2942" stroke-width="1.5"/>
    <line x1="108" y1="${topY}" x2="122" y2="${topY}" stroke="#0f2942" stroke-width="1.5"/>
    <line x1="108" y1="${yHeff}" x2="122" y2="${yHeff}" stroke="#0f2942" stroke-width="1.5"/>
    <rect x="42" y="${(topY + yHeff) / 2 - 12}" width="66" height="22" rx="4" fill="#ffffff" stroke="#cbd5e1"/>
    <text x="75" y="${(topY + yHeff) / 2 + 3}" font-size="12" font-weight="800" fill="#0f2942" text-anchor="middle">He=${f2(g.Heff)}m</text>

    <line x1="115" y1="${yHeff}" x2="115" y2="${yToe}" stroke="#0369a1" stroke-width="1.5"/>
    <line x1="108" y1="${yToe}" x2="122" y2="${yToe}" stroke="#0369a1" stroke-width="1.5"/>
    <rect x="42" y="${(yHeff + yToe) / 2 - 12}" width="66" height="22" rx="4" fill="#e0f2fe" stroke="#7dd3fc"/>
    <text x="75" y="${(yHeff + yToe) / 2 + 3}" font-size="12" font-weight="800" fill="#0369a1" text-anchor="middle">D=${f2(g.Deff)}m</text>

    <!-- Pressure Value Callouts -->
    <text x="${Math.min(W - 25, actStartX + pActToe * pScaleR + 8)}" y="${yToe - 6}" font-size="11.5" font-weight="800" fill="#92400e">pa+ua = ${f1(pActToe)} kPa</text>
    <text x="${Math.max(135, pasStartX - pPasToe * pScaleL - 6)}" y="${yToe - 6}" font-size="11.5" font-weight="800" fill="#166534" text-anchor="end">pp+up = ${f1(pPasToe)} kPa</text>

    <!-- Header & Legend Bar -->
    <text x="20" y="24" font-size="14" font-weight="800" fill="#0f2942">Cantilever Wall Cross-Section &amp; Lateral Pressures (${esc(res.governingApproach)} — L = ${f2(g.L)} m)</text>
    <g transform="translate(20, 36)" font-size="11" font-weight="700" fill="#334155">
      <rect x="0" y="0" width="12" height="10" fill="rgba(217,119,6,0.35)" stroke="#b45309"/><text x="17" y="9">Active Earth (pa)</text>
      <rect x="132" y="0" width="12" height="10" fill="rgba(21,128,61,0.30)" stroke="#15803d"/><text x="149" y="9">Passive Earth (pp)</text>
      <rect x="275" y="0" width="12" height="10" fill="rgba(2,132,199,0.32)" stroke="#0284c7"/><text x="292" y="9">Water Pressure (u)</text>
      <text x="430" y="9" fill="#0f2942">Wall: ${esc(res.structural.section.name)}</text>
    </g>
  </svg>`;
}

// ==================== 2. MULTI-PROPPED / STRUTTED ELS CROSS-SECTION ====================
export function renderStruttedSectionSvg(res) {
  const { geometry: g, inputs: inp, profile, seepage, strutLevels, earth } = res;
  const W = 900, H = 520;
  const topY = 84, botY = 460;
  const wallX = 415;
  const wallThickPx = inp.wallSectionKey === 'RC-WALL' ? 20 : 12;

  const yScale = (botY - topY) / Math.max(1, g.L);
  const yOf = (z) => topY + z * yScale;

  const yExc = yOf(g.He);
  const yHeff = yOf(g.Heff);
  const yToe = yOf(g.L);
  const yWtRet = yOf(Math.min(g.L, inp.zwRet));
  const yWtExc = yOf(Math.min(g.L, g.Heff + inp.zwExc));

  let maxP = 20;
  for (const pt of profile) maxP = Math.max(maxP, pt.pa + pt.ua, pt.pp + pt.up);
  const pScaleR = 165 / maxP;
  const pScaleL = 145 / maxP;

  const actStartX = wallX + wallThickPx / 2 + 10;
  const actPts = [`${actStartX},${yOf(0)}`];
  const watPts = [`${actStartX},${yOf(0)}`];
  for (const pt of profile) {
    actPts.push(`${(actStartX + (pt.pa + pt.ua) * pScaleR).toFixed(1)},${yOf(pt.z).toFixed(1)}`);
    watPts.push(`${(actStartX + pt.ua * pScaleR).toFixed(1)},${yOf(pt.z).toFixed(1)}`);
  }
  actPts.push(`${actStartX},${yToe.toFixed(1)}`);
  watPts.push(`${actStartX},${yToe.toFixed(1)}`);

  const pasStartX = wallX - wallThickPx / 2 - 10;
  const pasPts = [`${pasStartX},${yHeff.toFixed(1)}`];
  for (const pt of profile) {
    if (pt.z >= g.Heff - 1e-4) {
      pasPts.push(`${(pasStartX - (pt.pp + pt.up) * pScaleL).toFixed(1)},${yOf(pt.z).toFixed(1)}`);
    }
  }
  pasPts.push(`${pasStartX},${yToe.toFixed(1)}`);

  // Strut beams & force callouts on excavation side (left)
  let strutsSvg = '';
  for (const sl of strutLevels) {
    const ys = yOf(sl.z);
    const isGov = sl.level === res.govStrut.level;
    const strokeCol = isGov ? '#b91c1c' : '#0f2942';
    const fillCol = isGov ? '#fee2e2' : '#e0f2fe';
    strutsSvg += `
      <rect x="82" y="${ys - 5}" width="${wallX - wallThickPx / 2 - 82}" height="10" fill="#cbd5e1" stroke="${strokeCol}" stroke-width="1.8"/>
      <rect x="${wallX - wallThickPx / 2 - 12}" y="${ys - 9}" width="12" height="18" fill="${strokeCol}" rx="2"/>
      <line x1="285" y1="${ys}" x2="${wallX - wallThickPx / 2 - 16}" y2="${ys}" stroke="${strokeCol}" stroke-width="2.2" marker-end="${isGov ? 'url(#arrRed)' : 'url(#arrNavy)'}"/>
      <rect x="86" y="${ys - 24}" width="212" height="18" rx="4" fill="${fillCol}" stroke="${strokeCol}" stroke-width="1"/>
      <text x="192" y="${ys - 11}" font-size="11" font-weight="800" fill="${strokeCol}" text-anchor="middle">S${sl.level} (${f2(sl.z)}m): ${f1(sl.Fs_uls_kN)} kN (${f1(sl.R_uls_m)} kN/m)</text>
    `;
  }

  // Surcharge arrows
  let qArrows = '';
  if (inp.q > 0) {
    for (let x = wallX + 42; x <= W - 65; x += 68) {
      qArrows += `<line x1="${x}" y1="${topY - 28}" x2="${x}" y2="${topY - 5}" stroke="#b45309" stroke-width="2" marker-end="url(#arrAmber)"/>`;
    }
    qArrows += `<line x1="${wallX + 26}" y1="${topY - 28}" x2="${W - 45}" y2="${topY - 28}" stroke="#b45309" stroke-width="2"/>`;
    qArrows += `<text x="${wallX + 225}" y="${topY - 35}" font-size="12" font-weight="700" fill="#92400e" text-anchor="middle">q = ${f1(inp.q)} kPa${res.governingApproach === 'PFM' ? ` (PFM qd = ${f1(earth.qD)} kPa)` : ''}</text>`;
  }

  // Lowest strut pivot indicator
  const yBotStrut = yOf(g.zBot);

  return `
  <svg viewBox="0 0 ${W} ${H}" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Multi-Propped Strutted ELS Wall Cross-Section">
    ${DEFS_COMMON}
    <rect x="0" y="0" width="${W}" height="${H}" fill="#fbfdff"/>

    <!-- Retained Soil -->
    <rect x="${wallX + wallThickPx / 2}" y="${topY}" width="${W - wallX - wallThickPx / 2 - 20}" height="${botY - topY + 26}" fill="url(#elsSoilHatch)" stroke="#c2a988" stroke-width="1"/>
    <!-- Excavated Soil below Heff -->
    <rect x="78" y="${yHeff}" width="${wallX - wallThickPx / 2 - 78}" height="${botY - yHeff + 26}" fill="url(#elsSoilHatch)" stroke="#c2a988" stroke-width="1"/>

    <!-- Centerline of Excavation -->
    <line x1="80" y1="${topY - 12}" x2="80" y2="${yHeff + 15}" stroke="#64748b" stroke-width="1.5" stroke-dasharray="8,4,2,4"/>
    <text x="84" y="${topY - 14}" font-size="11" font-weight="700" fill="#475569">Excavation Void (B = ${f1(g.Bexc)} m, Sh = ${f1(g.Sh)} m)</text>

    <!-- Ground & Formation Lines -->
    <line x1="${wallX + wallThickPx / 2}" y1="${topY}" x2="${W - 20}" y2="${topY}" stroke="#57432a" stroke-width="2.5"/>
    <line x1="78" y1="${yHeff}" x2="${wallX - wallThickPx / 2}" y2="${yHeff}" stroke="#57432a" stroke-width="2.5"/>
    ${g.overdig > 0 ? `<line x1="78" y1="${yExc}" x2="${wallX - wallThickPx / 2}" y2="${yExc}" stroke="#dc2626" stroke-width="1.3" stroke-dasharray="5,4"/>` : ''}

    <!-- Water Tables -->
    ${inp.zwRet < g.L ? `
      <line x1="${wallX + wallThickPx / 2}" y1="${yWtRet}" x2="${W - 24}" y2="${yWtRet}" stroke="#0284c7" stroke-width="2" stroke-dasharray="7,4"/>
      <text x="${W - 26}" y="${yWtRet - 6}" font-size="11.5" font-weight="700" fill="#0369a1" text-anchor="end">DGWL zw,ret = ${f2(inp.zwRet)} m</text>
    ` : ''}
    ${inp.zwExc < g.Deff ? `
      <line x1="82" y1="${yWtExc}" x2="${wallX - wallThickPx / 2}" y2="${yWtExc}" stroke="#0284c7" stroke-width="1.8" stroke-dasharray="6,4"/>
      <text x="88" y="${yWtExc + 14}" font-size="11" font-weight="700" fill="#0369a1">WT exc (${f2(inp.zwExc)} m)</text>
    ` : ''}

    <!-- Active & Passive Pressure Polygons -->
    <polygon points="${actPts.join(' ')}" fill="rgba(217,119,6,0.22)" stroke="#b45309" stroke-width="2"/>
    <polygon points="${watPts.join(' ')}" fill="rgba(2,132,199,0.24)" stroke="#0284c7" stroke-width="1.6"/>
    <polygon points="${pasPts.join(' ')}" fill="rgba(21,128,61,0.20)" stroke="#15803d" stroke-width="2"/>

    <!-- Embedded Wall -->
    <rect x="${wallX - wallThickPx / 2}" y="${topY - 6}" width="${wallThickPx}" height="${yToe - topY + 6}"
          fill="${inp.wallSectionKey === 'RC-WALL' ? '#64748b' : '#1e3a5f'}" stroke="#0f172a" stroke-width="2" rx="2"/>

    <!-- Struts & Walers -->
    ${strutsSvg}
    <circle cx="${wallX}" cy="${yBotStrut}" r="5" fill="#dc2626" stroke="#fff" stroke-width="1.5"/>

    <!-- Seepage Arrow -->
    ${seepage.waterMode === 'seepage' && seepage.deltaH > 0.05 ? `
      <path d="M ${wallX + 46},${Math.min(yToe - 20, yWtRet + 45)} C ${wallX + 40},${yToe + 30} ${wallX - 40},${yToe + 30} ${wallX - 46},${Math.max(yHeff + 20, yToe - 45)}"
            fill="none" stroke="#0284c7" stroke-width="2" stroke-dasharray="6,4" marker-end="url(#arrBlue)"/>
      <text x="${wallX}" y="${yToe + 34}" font-size="11.5" font-weight="700" fill="#0369a1" text-anchor="middle">Seepage i = ${seepage.iSeep.toFixed(3)} (FOS piping = ${f2(seepage.fosPiping)})</text>
    ` : ''}

    ${qArrows}

    <!-- Left Depth Dimension Bar -->
    <line x1="56" y1="${topY}" x2="56" y2="${yHeff}" stroke="#0f2942" stroke-width="1.5"/>
    <line x1="49" y1="${topY}" x2="63" y2="${topY}" stroke="#0f2942" stroke-width="1.5"/>
    <line x1="49" y1="${yHeff}" x2="63" y2="${yHeff}" stroke="#0f2942" stroke-width="1.5"/>
    <text x="30" y="${(topY + yHeff) / 2 + 4}" font-size="11.5" font-weight="800" fill="#0f2942" text-anchor="middle">He=${f1(g.Heff)}m</text>

    <line x1="56" y1="${yHeff}" x2="56" y2="${yToe}" stroke="#0369a1" stroke-width="1.5"/>
    <line x1="49" y1="${yToe}" x2="63" y2="${yToe}" stroke="#0369a1" stroke-width="1.5"/>
    <text x="30" y="${(yHeff + yToe) / 2 + 4}" font-size="11.5" font-weight="800" fill="#0369a1" text-anchor="middle">D=${f1(g.Deff)}m</text>

    <!-- Header & Legend -->
    <text x="20" y="24" font-size="14" font-weight="800" fill="#0f2942">Multi-Propped ELS Cross-Section (${strutLevels.length} Strut Level${strutLevels.length > 1 ? 's' : ''} — ${esc(res.governingApproach)})</text>
    <g transform="translate(20, 36)" font-size="11" font-weight="700" fill="#334155">
      <rect x="0" y="0" width="12" height="10" fill="rgba(217,119,6,0.35)" stroke="#b45309"/><text x="17" y="9">Active (pa+ua)</text>
      <rect x="122" y="0" width="12" height="10" fill="rgba(21,128,61,0.30)" stroke="#15803d"/><text x="139" y="9">Passive (pp+up)</text>
      <circle cx="255" cy="5" r="4.5" fill="#dc2626"/><text x="266" y="9">Toe Equilibrium Pivot (S${strutLevels.length})</text>
      <text x="455" y="9" fill="#0f2942">Strut: ${esc(res.govStrut.strutCheck.section.name)}</text>
    </g>
  </svg>`;
}

// ==================== 3. WALL BENDING MOMENT & SHEAR FORCE DIAGRAMS ====================
export function renderWallMVSvg(res) {
  const { geometry: g, profile, actions } = res;
  const W = 720, H = 500;
  const topY = 64, botY = 456;
  const yScale = (botY - topY) / Math.max(1, g.L);
  const yOf = (z) => topY + z * yScale;

  // Panel 1: Bending Moment M(z) centered at xM0 = 195
  // Panel 2: Shear Force V(z) centered at xV0 = 535
  const xM0 = 195, halfM = 135;
  const xV0 = 535, halfV = 135;

  let maxM = 10, maxV = 10;
  for (const pt of profile) {
    maxM = Math.max(maxM, Math.abs(pt.M));
    maxV = Math.max(maxV, Math.abs(pt.V));
  }

  const mPts = [`${xM0},${yOf(0)}`];
  const vPts = [`${xV0},${yOf(0)}`];
  for (const pt of profile) {
    mPts.push(`${(xM0 + (pt.M / maxM) * halfM).toFixed(1)},${yOf(pt.z).toFixed(1)}`);
    vPts.push(`${(xV0 + (pt.V / maxV) * halfV).toFixed(1)},${yOf(pt.z).toFixed(1)}`);
  }
  mPts.push(`${xM0},${yOf(g.L).toFixed(1)}`);
  vPts.push(`${xV0},${yOf(g.L).toFixed(1)}`);

  const yHeff = yOf(g.Heff);
  const struts = g.struts || [];

  // Depth ticks
  let depthTicks = '';
  const nTicks = 6;
  for (let i = 0; i <= nTicks; i++) {
    const z = (g.L * i) / nTicks;
    const y = yOf(z);
    depthTicks += `
      <line x1="48" y1="${y}" x2="${W - 22}" y2="${y}" stroke="#e2e8f0" stroke-width="1"/>
      <text x="42" y="${y + 4}" font-size="10.5" font-weight="600" fill="#64748b" text-anchor="end">${z.toFixed(1)}m</text>
    `;
  }

  // Strut horizontal markers
  let strutLines = '';
  for (let i = 0; i < struts.length; i++) {
    const ys = yOf(struts[i]);
    strutLines += `
      <line x1="52" y1="${ys}" x2="${W - 22}" y2="${ys}" stroke="#0284c7" stroke-width="1.2" stroke-dasharray="4,3"/>
      <text x="360" y="${ys - 3}" font-size="10" font-weight="800" fill="#0369a1" text-anchor="middle">S${i + 1}</text>
    `;
  }

  const yMpeak = yOf(actions.z_Mmax);
  const yVpeak = yOf(actions.z_Vmax);

  return `
  <svg viewBox="0 0 ${W} ${H}" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Wall Bending Moment and Shear Force Diagrams">
    <rect x="0" y="0" width="${W}" height="${H}" fill="#fbfdff"/>
    ${depthTicks}
    ${strutLines}

    <!-- Excavation Level Line -->
    <line x1="48" y1="${yHeff}" x2="${W - 22}" y2="${yHeff}" stroke="#92400e" stroke-width="1.6" stroke-dasharray="6,4"/>
    <text x="360" y="${yHeff - 4}" font-size="10.5" font-weight="800" fill="#92400e" text-anchor="middle">FL (He=${f2(g.Heff)}m)</text>

    <!-- Zero Axes -->
    <line x1="${xM0}" y1="${topY}" x2="${xM0}" y2="${botY}" stroke="#0f2942" stroke-width="2"/>
    <line x1="${xV0}" y1="${topY}" x2="${xV0}" y2="${botY}" stroke="#0f2942" stroke-width="2"/>

    <!-- Moment Polygon -->
    <polygon points="${mPts.join(' ')}" fill="rgba(2,132,199,0.22)" stroke="#0369a1" stroke-width="2.4"/>
    <!-- Shear Polygon -->
    <polygon points="${vPts.join(' ')}" fill="rgba(180,83,9,0.20)" stroke="#b45309" stroke-width="2.4"/>

    <!-- Peak Markers -->
    <circle cx="${xM0 + (actions.M_sls > 0 ? 0 : 0)}" cy="${yMpeak}" r="0" fill="none"/>
    <rect x="${xM0 - 110}" y="${botY + 10}" width="220" height="24" rx="5" fill="#e0f2fe" stroke="#7dd3fc"/>
    <text x="${xM0}" y="${botY + 26}" font-size="11.5" font-weight="800" fill="#0369a1" text-anchor="middle">ULS Md = ${f1(actions.Md_kNm_m)} kNm/m (SLS ${f1(actions.M_sls)})</text>

    <rect x="${xV0 - 110}" y="${botY + 10}" width="220" height="24" rx="5" fill="#fef3c7" stroke="#fcd34d"/>
    <text x="${xV0}" y="${botY + 26}" font-size="11.5" font-weight="800" fill="#92400e" text-anchor="middle">ULS Vd = ${f1(actions.Vd_kN_m)} kN/m (SLS ${f1(actions.V_sls)})</text>

    <!-- Panel Titles -->
    <text x="${xM0}" y="26" font-size="13.5" font-weight="800" fill="#0f2942" text-anchor="middle">Bending Moment M(z) [kNm/m]</text>
    <text x="${xM0}" y="44" font-size="11" font-weight="600" fill="#475569" text-anchor="middle">Peak at z = ${f2(actions.z_Mmax)} m | Max plotted = ${f1(maxM)} kNm/m</text>

    <text x="${xV0}" y="26" font-size="13.5" font-weight="800" fill="#0f2942" text-anchor="middle">Shear Force V(z) [kN/m]</text>
    <text x="${xV0}" y="44" font-size="11" font-weight="600" fill="#475569" text-anchor="middle">Peak at z = ${f2(actions.z_Vmax)} m | Max plotted = ${f1(maxV)} kN/m</text>
  </svg>`;
}

// ==================== 4. BASAL HEAVE, PIPING & UPLIFT MECHANISM SVG ====================
export function renderHydraulicSvg(res) {
  const { inputs: inp, piping, uplift, heave } = res;
  const W = 920, H = 480;
  const topY = 76, botY = 430;
  const wallX = 460;

  const totalDepth = Math.max(inp.He + inp.D + 3, inp.He + (inp.enableUplift ? inp.tPlug + 2 : 0), inp.He + (inp.enableHeave ? Math.min(inp.tHard, inp.D + 5) : 0));
  const yScale = (botY - topY) / Math.max(2, totalDepth);
  const yOf = (z) => topY + z * yScale;

  const yExc = yOf(inp.He);
  const yToe = yOf(inp.He + inp.D);
  const yWtRet = yOf(Math.min(totalDepth, inp.zwRet));
  const yWtExc = yOf(Math.min(totalDepth, inp.He + inp.zwExc));
  const yPlugBot = yOf(Math.min(totalDepth, inp.He + inp.tPlug));

  // Terzaghi piping prism on passive side (left of wall): depth D, width D/2
  const prismW = Math.min(130, Math.max(38, (inp.D * 0.5) * yScale));
  const pipingSvg = piping.enabled ? `
    <rect x="${wallX - 8 - prismW}" y="${yExc}" width="${prismW}" height="${yToe - yExc}"
          fill="rgba(14,165,233,0.18)" stroke="#0284c7" stroke-width="2" stroke-dasharray="5,3"/>
    <text x="${wallX - 8 - prismW / 2}" y="${(yExc + yToe) / 2 - 4}" font-size="11" font-weight="800" fill="#0369a1" text-anchor="middle">Piping Prism</text>
    <text x="${wallX - 8 - prismW / 2}" y="${(yExc + yToe) / 2 + 11}" font-size="10.5" font-weight="700" fill="#0369a1" text-anchor="middle">D × D/2</text>
    <path d="M ${wallX + 65},${Math.min(yToe - 15, yWtRet + 30)} C ${wallX + 55},${yToe + 35} ${wallX - 45},${yToe + 35} ${wallX - 8 - prismW / 2},${yExc + 12}"
          fill="none" stroke="#0284c7" stroke-width="2.4" stroke-dasharray="7,4" marker-end="url(#arrBlue)"/>
    <rect x="${wallX + 100}" y="${yToe + 8}" width="290" height="38" rx="6" fill="#e0f2fe" stroke="#38bdf8"/>
    <text x="${wallX + 245}" y="${yToe + 24}" font-size="11.5" font-weight="800" fill="#0369a1" text-anchor="middle">Piping: i = ${piping.iExit.toFixed(3)} vs ic = ${piping.ic.toFixed(3)}</text>
    <text x="${wallX + 245}" y="${yToe + 40}" font-size="11" font-weight="700" fill="${piping.pass ? '#15803d' : '#b91c1c'}" text-anchor="middle">FOS = ${f2(piping.fosPipingGov)} (Req ≥ ${f2(inp.fosMin)}) | Dmin = ${f2(piping.DminPiping)} m</text>
  ` : '';

  // Hydraulic Uplift Plug under excavation
  const upliftSvg = uplift.enabled ? `
    <rect x="42" y="${yExc}" width="${wallX - 50 - (piping.enabled ? prismW + 12 : 0)}" height="${Math.max(18, yPlugBot - yExc)}"
          fill="url(#elsPlugHatch)" stroke="#1d4ed8" stroke-width="2"/>
    <text x="155" y="${(yExc + yPlugBot) / 2 + 4}" font-size="11.5" font-weight="800" fill="#1e3a8a" text-anchor="middle">Base Plug t = ${f2(inp.tPlug)} m (W = ${f1(uplift.Wplug)} kPa)</text>
    ${[90, 155, 220].map((x) => `<line x1="${x}" y1="${yPlugBot + 28}" x2="${x}" y2="${yPlugBot + 5}" stroke="#dc2626" stroke-width="2.2" marker-end="url(#arrRed)"/>`).join('')}
    <text x="155" y="${yPlugBot + 42}" font-size="11.5" font-weight="800" fill="#b91c1c" text-anchor="middle">Uplift ub = ${f1(uplift.uBase)} kPa (FOS = ${f2(uplift.fosUplift)})</text>
  ` : '';

  // Basal Heave Slip Circle curving under wall toe
  const yPivot = yOf(Math.max(0, inp.He - inp.hsStrut));
  const rPx = Math.min(220, Math.max(45, (inp.hsStrut + heave.slipCircle.dArc) * yScale));
  const heaveSvg = heave.enabled ? `
    <circle cx="${wallX}" cy="${yPivot}" r="4.5" fill="#b45309"/>
    <path d="M ${wallX + Math.min(260, rPx)},${yPivot} A ${rPx},${rPx} 0 0,1 ${wallX - Math.min(240, Math.sqrt(Math.max(0, rPx * rPx - Math.pow(yExc - yPivot, 2))))},${yExc}"
          fill="none" stroke="#d97706" stroke-width="2.6" stroke-dasharray="8,5" marker-end="url(#arrAmber)"/>
    <rect x="${wallX + 100}" y="${topY + 18}" width="310" height="46" rx="6" fill="#fffbeb" stroke="#fcd34d"/>
    <text x="${wallX + 255}" y="${topY + 36}" font-size="11.5" font-weight="800" fill="#92400e" text-anchor="middle">Basal Heave (${esc(heave.methodLabel)})</text>
    <text x="${wallX + 255}" y="${topY + 54}" font-size="11.5" font-weight="800" fill="${heave.pass ? '#15803d' : '#b91c1c'}" text-anchor="middle">su = ${f1(inp.su)} kPa | FOS(GFM) = ${f2(heave.fosGov)} | UR = ${heave.urGov.toFixed(3)}</text>
  ` : '';

  return `
  <svg viewBox="0 0 ${W} ${H}" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Basal Heave, Piping and Hydraulic Uplift Mechanism">
    ${DEFS_COMMON}
    <rect x="0" y="0" width="${W}" height="${H}" fill="#fbfdff"/>

    <!-- Soil Mass -->
    <rect x="${wallX + 8}" y="${topY}" width="${W - wallX - 28}" height="${botY - topY + 25}" fill="${heave.enabled ? 'url(#elsClayHatch)' : 'url(#elsSoilHatch)'}" stroke="#cbd5e1"/>
    <rect x="36" y="${yExc}" width="${wallX - 44}" height="${botY - yExc + 25}" fill="${heave.enabled ? 'url(#elsClayHatch)' : 'url(#elsSoilHatch)'}" stroke="#cbd5e1"/>

    <!-- Ground & Formation Lines -->
    <line x1="${wallX + 8}" y1="${topY}" x2="${W - 20}" y2="${topY}" stroke="#475569" stroke-width="2.5"/>
    <line x1="36" y1="${yExc}" x2="${wallX - 8}" y2="${yExc}" stroke="#475569" stroke-width="2.5"/>

    <!-- Water Tables -->
    <line x1="${wallX + 8}" y1="${yWtRet}" x2="${W - 24}" y2="${yWtRet}" stroke="#0284c7" stroke-width="2" stroke-dasharray="7,4"/>
    <text x="${W - 28}" y="${yWtRet - 6}" font-size="11" font-weight="700" fill="#0369a1" text-anchor="end">Retained WT zw,ret = ${f2(inp.zwRet)} m</text>
    <line x1="40" y1="${yWtExc}" x2="${wallX - 8}" y2="${yWtExc}" stroke="#0284c7" stroke-width="1.8" stroke-dasharray="6,4"/>

    <!-- Mechanisms -->
    ${upliftSvg}
    ${pipingSvg}
    ${heaveSvg}

    <!-- Embedded Wall -->
    <rect x="${wallX - 8}" y="${topY - 6}" width="16" height="${yToe - topY + 6}" fill="#1e3a5f" stroke="#0f172a" stroke-width="2" rx="2"/>

    <!-- Excavation Dimensions -->
    <text x="235" y="${topY + 28}" font-size="12.5" font-weight="800" fill="#0f2942" text-anchor="middle">Excavation: He = ${f2(inp.He)} m × B = ${f1(inp.Bexc)} m × L = ${f1(inp.Lexc)} m</text>
    <text x="235" y="${topY + 46}" font-size="11.5" font-weight="700" fill="#0369a1" text-anchor="middle">Wall Embedment D = ${f2(inp.D)} m | Δh = ${f2(piping.deltaH)} m</text>

    <!-- Title -->
    <text x="20" y="25" font-size="14" font-weight="800" fill="#0f2942">Geotechnical Base Instability Mechanisms — GEO Pub 1/2023 Chapters 6 &amp; 7</text>
    <text x="20" y="44" font-size="11.5" font-weight="600" fill="#475569">Active Checks: ${[piping.enabled ? 'Piping (1D & Terzaghi Prism)' : null, uplift.enabled ? 'Hydraulic Uplift Plug' : null, heave.enabled ? `Basal Heave (${heave.methodLabel})` : null].filter(Boolean).join('  •  ')}</text>
  </svg>`;
}

// ==================== 5. GROUND SETTLEMENT TROUGH & 5A THRESHOLDS SVG ====================
export function renderTroughSvg(res) {
  const { inputs: inp, deformation: def, receiver: rec, fiveA } = res;
  const W = 860, H = 420;
  const left = 72, right = W - 36, top = 66, bot = 356;

  const maxY = Math.max(def.deltaV_mm * 1.25, inp.limitSettleA3_mm * 1.18, inp.obsSettle_mm * 1.15, 10);
  const xOf = (x) => left + (x / Math.max(1, def.xInfluence)) * (right - left);
  const yOf = (sv) => top + (sv / maxY) * (bot - top); // Downward = settlement!

  // Settlement curve polygon
  const polyPts = [`${left},${top}`];
  for (const pt of def.troughPts) {
    polyPts.push(`${xOf(pt.x).toFixed(1)},${yOf(pt.sv_mm).toFixed(1)}`);
  }
  polyPts.push(`${right},${top}`);

  // 5A horizontal threshold lines
  const tierColors = ['#0284c7', '#d97706', '#ea580c', '#dc2626', '#7f1d1d'];
  let fiveALines = '';
  fiveA.triggerMatrix.forEach((t, idx) => {
    const yt = yOf(t.settle_mm);
    if (yt <= bot + 2) {
      fiveALines += `
        <line x1="${left}" y1="${yt}" x2="${right}" y2="${yt}" stroke="${tierColors[idx]}" stroke-width="${idx === 4 ? 2 : 1.2}" stroke-dasharray="${idx === 4 ? '6,3' : '4,4'}"/>
        <text x="${right - 4}" y="${yt - 3}" font-size="10.5" font-weight="800" fill="${tierColors[idx]}" text-anchor="end">${t.label}: ${f1(t.settle_mm)} mm</text>
      `;
    }
  });

  // Sensitive receiver building box above ground line
  const xNear = Math.min(right, xOf(inp.receiverDist_m));
  const xFar  = Math.min(right, xOf(inp.receiverDist_m + inp.receiverSpan_m));
  const yNear = yOf(rec.svNear_mm);
  const yFar  = yOf(rec.svFar_mm);

  // X ticks
  let xTicks = '';
  for (let i = 0; i <= 6; i++) {
    const xv = (def.xInfluence * i) / 6;
    const xp = xOf(xv);
    xTicks += `
      <line x1="${xp}" y1="${top}" x2="${xp}" y2="${bot}" stroke="#eef2f6" stroke-width="1"/>
      <text x="${xp}" y="${bot + 18}" font-size="11" font-weight="600" fill="#475569" text-anchor="middle">${xv.toFixed(1)} m</text>
    `;
  }

  // Y ticks
  let yTicks = '';
  for (let i = 0; i <= 5; i++) {
    const yv = (maxY * i) / 5;
    const yp = yOf(yv);
    yTicks += `
      <text x="${left - 8}" y="${yp + 4}" font-size="11" font-weight="600" fill="#475569" text-anchor="end">${yv.toFixed(0)} mm</text>
    `;
  }

  return `
  <svg viewBox="0 0 ${W} ${H}" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Ground Settlement Trough and 5A Trigger Levels">
    <rect x="0" y="0" width="${W}" height="${H}" fill="#fbfdff"/>
    ${xTicks}
    ${yTicks}

    <!-- Wall Face at x = 0 -->
    <rect x="${left - 10}" y="${top}" width="10" height="${bot - top}" fill="#1e3a5f"/>
    <!-- Original Ground Line -->
    <line x1="${left}" y1="${top}" x2="${right}" y2="${top}" stroke="#0f2942" stroke-width="2.2"/>

    <!-- Sensitive Receiver Footprint -->
    <rect x="${xNear}" y="${top - 26}" width="${Math.max(12, xFar - xNear)}" height="26" fill="#fef3c7" stroke="#b45309" stroke-width="1.8" rx="2"/>
    <text x="${(xNear + xFar) / 2}" y="${top - 9}" font-size="10.5" font-weight="800" fill="#92400e" text-anchor="middle">Receiver (${f1(inp.receiverSpan_m)}m)</text>
    <line x1="${xNear}" y1="${top}" x2="${xNear}" y2="${yNear}" stroke="#b45309" stroke-width="1.5" stroke-dasharray="3,2"/>
    <line x1="${xFar}" y1="${top}" x2="${xFar}" y2="${yFar}" stroke="#b45309" stroke-width="1.5" stroke-dasharray="3,2"/>

    <!-- 5A Lines -->
    ${fiveALines}

    <!-- Settlement Trough -->
    <polygon points="${polyPts.join(' ')}" fill="rgba(2,132,199,0.20)" stroke="#0369a1" stroke-width="2.8"/>

    <!-- Receiver Settlement Dots -->
    <circle cx="${xNear}" cy="${yNear}" r="4.5" fill="#b45309"/>
    <circle cx="${xFar}" cy="${yFar}" r="4.5" fill="#b45309"/>

    <!-- Observed Settlement Horizontal Marker -->
    ${inp.obsSettle_mm > 0 ? `
      <circle cx="${left + 14}" cy="${yOf(inp.obsSettle_mm)}" r="5.5" fill="#15803d" stroke="#fff" stroke-width="1.5"/>
      <text x="${left + 25}" y="${yOf(inp.obsSettle_mm) + 4}" font-size="11" font-weight="800" fill="#15803d">Observed δv = ${f1(inp.obsSettle_mm)} mm</text>
    ` : ''}

    <!-- Titles & Footnote -->
    <text x="18" y="23" font-size="14" font-weight="800" fill="#0f2942">Ground Settlement Trough δv(x) &amp; 5A Trigger Levels (GEO Pub 1/2023 Ch. 8 &amp; 9)</text>
    <text x="18" y="39" font-size="11.5" font-weight="600" fill="#475569">Predicted δv,max = ${f1(def.deltaV_mm)} mm (${def.deltaV_pctHe.toFixed(2)}% He) | Receiver β = 1 / ${rec.betaInv.toLocaleString()} (${esc(rec.damageClass.cat)}) | Influence x0 = ${f1(def.xInfluence)} m</text>
    <text x="${(left + right) / 2}" y="${H - 12}" font-size="12" font-weight="700" fill="#334155" text-anchor="middle">Distance Behind ELS Wall x (m)</text>
  </svg>`;
}

// ==================== 6. WALL LATERAL DEFLECTION PROFILE SVG ====================
export function renderWallDeflectionSvg(res) {
  const { inputs: inp, deformation: def } = res;
  const W = 540, H = 420;
  const left = 72, right = W - 36, top = 64, bot = 362;

  const maxX = Math.max(def.deltaH_mm * 1.25, inp.limitDeflectA3_mm * 1.18, inp.obsDeflect_mm * 1.15, 10);
  const xOf = (dh) => left + (dh / maxX) * (right - left);
  const yOf = (z) => top + (z / Math.max(1, def.zTotal)) * (bot - top);

  const pts = [`${left},${top}`];
  for (const pt of def.wallPts) {
    pts.push(`${xOf(pt.dh_mm).toFixed(1)},${yOf(pt.z).toFixed(1)}`);
  }
  pts.push(`${left},${bot}`);

  const yHe = yOf(inp.He);
  const xA3 = xOf(inp.limitDeflectA3_mm);
  const xObs = xOf(inp.obsDeflect_mm);

  return `
  <svg viewBox="0 0 ${W} ${H}" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Wall Lateral Deflection Profile">
    <rect x="0" y="0" width="${W}" height="${H}" fill="#fbfdff"/>

    <!-- Grid -->
    ${[0, 0.25, 0.5, 0.75, 1].map((f) => {
      const xv = maxX * f, xp = xOf(xv);
      return `<line x1="${xp}" y1="${top}" x2="${xp}" y2="${bot}" stroke="#eef2f6"/><text x="${xp}" y="${bot + 18}" font-size="11" font-weight="600" fill="#475569" text-anchor="middle">${xv.toFixed(0)} mm</text>`;
    }).join('')}

    <!-- Excavation Level -->
    <line x1="${left}" y1="${yHe}" x2="${right}" y2="${yHe}" stroke="#92400e" stroke-width="1.6" stroke-dasharray="6,4"/>
    <text x="${right - 4}" y="${yHe - 5}" font-size="11" font-weight="800" fill="#92400e" text-anchor="end">Formation He = ${f1(inp.He)} m</text>

    <!-- A3 Limit Line -->
    <line x1="${xA3}" y1="${top}" x2="${xA3}" y2="${bot}" stroke="#dc2626" stroke-width="2" stroke-dasharray="6,3"/>
    <text x="${xA3 - 4}" y="${top + 15}" font-size="11" font-weight="800" fill="#b91c1c" text-anchor="end">A3 Limit = ${f1(inp.limitDeflectA3_mm)} mm</text>

    <!-- Observed Deflection Line -->
    ${inp.obsDeflect_mm > 0 ? `
      <line x1="${xObs}" y1="${top}" x2="${xObs}" y2="${bot}" stroke="#15803d" stroke-width="1.8" stroke-dasharray="4,3"/>
      <text x="${Math.min(right - 4, xObs + 5)}" y="${bot - 8}" font-size="11" font-weight="800" fill="#15803d">Obs = ${f1(inp.obsDeflect_mm)} mm</text>
    ` : ''}

    <!-- Wall Axis & Deflection Curve -->
    <line x1="${left}" y1="${top}" x2="${left}" y2="${bot}" stroke="#0f2942" stroke-width="2.4"/>
    <polygon points="${pts.join(' ')}" fill="rgba(14,165,233,0.22)" stroke="#0284c7" stroke-width="2.8"/>

    <!-- Depth Axis Labels -->
    <text x="${left - 8}" y="${top + 4}" font-size="11" font-weight="600" fill="#475569" text-anchor="end">0 m</text>
    <text x="${left - 8}" y="${yHe + 4}" font-size="11" font-weight="700" fill="#92400e" text-anchor="end">${f1(inp.He)} m</text>
    <text x="${left - 8}" y="${bot + 4}" font-size="11" font-weight="600" fill="#475569" text-anchor="end">${f1(def.zTotal)} m</text>

    <text x="16" y="23" font-size="14" font-weight="800" fill="#0f2942">Wall Deflection Profile δh(z)</text>
    <text x="16" y="40" font-size="11.5" font-weight="600" fill="#475569">Predicted δh,max = ${f1(def.deltaH_mm)} mm (${def.deltaH_pctHe.toFixed(2)}% He)</text>
    <text x="${(left + right) / 2}" y="${H - 12}" font-size="12" font-weight="700" fill="#334155" text-anchor="middle">Lateral Wall Deflection δh (mm)</text>
  </svg>`;
}
