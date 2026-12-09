# HK GEO Publication No. 1/2023 — Deep Excavation & ELS Designer

A zero-dependency static web application for **Excavation and Lateral Support (ELS)** design according to **Hong Kong GEO Publication No. 1/2023 (*Deep Excavation Design and Construction*, CEDD HK, Dec 2023)**, with bilingual **English / 繁體中文** UI, large SVG engineering diagrams, step-by-step calculations, and **100% live-formula Excel (`.xlsx`)** calculation sheet export.

## Modules

1. **Cantilever Embedded Wall (`cantilever`)** — *Ch. 3, 4, 6 & 7*
   - Partial Factor Method (**PFM**: $\gamma_m = 1.2$, $\gamma_{f,q} = 1.3\text{–}1.5$) and Global Factor Method (**GFM**: $FOS \ge 1.50$) with unambiguous governing acceptance criterion.
   - Rankine & Coulomb earth pressures (wall friction $\delta_p \le \phi'/3$ guidance), hydrostatic or steady-state seepage linear head drop, Blum fixed-earth toe pivot equilibrium, mobilized-passive $M(z)$ & $V(z)$ profiles.
   - Structural wall checks for standard HK Sheet Piles (AU/PU/FSP), Pipe Piles, and RC Diaphragm/Secant Walls (**HK CoP Steel 2011** / **HK CoP Concrete 2013**), plus elastic SLS deflection check.

2. **Multi-Propped / Strutted ELS (`strutted`)** — *Ch. 3, 4, 6 & 7*
   - 1 to 4 levels of steel struts, Free-Earth toe rotational equilibrium about lowest strut, multi-span wall $M(z)$ / $V(z)$ envelopes, Terzaghi-Peck apparent earth pressure strut load envelope, and optional thermal load ($\Delta T$).
   - Steel strut buckling check (**HK CoP Steel 2011 Cl. 8.7.5–8.7.6**, Perry-Robertson curves a/c + eccentricity interaction), continuous waler beam check, and embedded wall flexure/shear check.

3. **Basal Heave, Piping & Hydraulic Uplift (`hydraulic`)** — *Ch. 6 & 7*
   - **Piping / Hydraulic Boiling**: 1D linear seepage exit gradient ($i$ vs $i_c = \gamma'/\gamma_w$), Terzaghi soil prism ($D \times D/2$), and closed-form $D_{\min}$ (unified $FOS \ge 1.50$).
   - **Hydraulic Uplift**: Impermeable base plug buoyancy stability ($W_{\text{plug}} / u_b \ge 1.50$) and required plug thickness.
   - **Cohesive Basal Heave**: Bjerrum & Eide (1956), Terzaghi (1943) with hard stratum cap, and JSA circular slip surface accounting for wall embedment $D$ (GFM $FOS \ge 1.50$ or PFM $\gamma_{m,su} = 2.0$ / $1.5$).

4. **SLS Ground Deformation & 5A Monitoring Plan (`monitoring`)** — *Ch. 8, 9 & 10 + GEO TGN No. 54*
   - Empirical wall deflection ($\delta_h / H_e$) or custom FEM/SSI input, GEO Pub 1/2023 Ch. 8 settlement correlation ($\delta_v \approx 0.5\,\delta_h$ when $> 0.1\% H_e$), Hsieh-Ou concave & Clough-O'Rourke spandrel settlement trough profiles, sensitive receiver angular distortion $\beta$ & Burland-Wroth damage category.
   - Full **5A Control Mechanism** (Alert, Alarm, Action Level 1, Action Level 2, Action Level 3) trigger matrix & graded response actions, plus live field monitoring status classification.

## Verification

Run the automated test suite with JavaScriptCore:
```bash
/System/Library/Frameworks/JavaScriptCore.framework/Versions/A/Helpers/jsc -m verify_els.mjs
```
- **135 / 135** unit, preset, sensitivity, SVG, and invalid-input assertions passing.
- **4,791** live Excel formulas verified across 6 exported workbooks with **0 evaluation errors** and **0 cached-vs-formula mismatches**.
