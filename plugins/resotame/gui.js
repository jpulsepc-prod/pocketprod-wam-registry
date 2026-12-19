// plugins-src/studio-gui.js
var clamp01 = (value) => Math.max(0, Math.min(1, value));
var normExp = (x, e) => e === 0 ? x : Math.pow(x, Math.pow(1.5, -e));
var denormExp = (x, e) => e === 0 ? x : Math.pow(x, Math.pow(1.5, e));
function normalizeParam(info, value) {
  if (!Number.isFinite(value)) return 0;
  const exponent = Number.isFinite(info.exponent) ? info.exponent : 0;
  if (info.minValue === 0 && info.maxValue === 1) return clamp01(normExp(value, exponent));
  const scaled = (value - info.minValue) / (info.maxValue - info.minValue);
  return clamp01(normExp(Number.isFinite(scaled) ? scaled : 0, exponent));
}
function denormalizeParam(info, normalized) {
  const n = clamp01(normalized);
  const exponent = Number.isFinite(info.exponent) ? info.exponent : 0;
  const raw = info.minValue === 0 && info.maxValue === 1 ? denormExp(n, exponent) : denormExp(n, exponent) * (info.maxValue - info.minValue) + info.minValue;
  const step = Number.isFinite(info.discreteStep) && info.discreteStep > 0 ? info.discreteStep : 0;
  let value = raw;
  if (step > 0) {
    value = info.minValue + Math.round((raw - info.minValue) / step) * step;
  }
  return Math.min(info.maxValue, Math.max(info.minValue, value));
}
function formatParam(info, value) {
  if (typeof info.format === "function") return info.format(value);
  if (info.type === "boolean") return value >= 0.5 ? "On" : "Off";
  if (Array.isArray(info.choices) && info.choices.length > 0) {
    return info.choices[Math.round(value - info.minValue)] ?? String(Math.round(value));
  }
  const range = info.maxValue - info.minValue;
  const absValue = Math.abs(value);
  let decimals = 2;
  if (range >= 500) decimals = 0;
  else if (range >= 20 || absValue >= 100) decimals = 1;
  else if (range >= 1) decimals = 2;
  else decimals = 3;
  let text = value.toFixed(decimals);
  if (text.includes(".")) text = text.replace(/0+$/, "").replace(/\.$/, "");
  return info.units ? `${text} ${info.units}` : text;
}
function studioPanel(title, accent, tagline) {
  const root = document.createElement("div");
  root.className = "pp-studio-gui";
  root.style.cssText = [
    "display:flex",
    "flex-direction:column",
    "gap:8px",
    "width:100%",
    "min-width:0",
    "padding:10px 11px 11px",
    "border-radius:11px",
    "border:1px solid rgba(255,255,255,0.09)",
    "background:linear-gradient(180deg, rgba(33,42,58,0.96), rgba(17,23,33,0.98))",
    "box-shadow:inset 0 1px 0 rgba(255,255,255,0.06), 0 6px 16px rgba(0,0,0,0.28)",
    "color:#f2ede2",
    'font-family:"Space Grotesk","Segoe UI",system-ui,sans-serif',
    "box-sizing:border-box"
  ].join(";");
  const header = document.createElement("div");
  header.style.cssText = "display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:4px 10px;min-width:0;";
  const titleWrap = document.createElement("span");
  titleWrap.style.cssText = `display:inline-flex;align-items:center;gap:6px;min-width:0;max-width:100%;overflow:hidden;text-overflow:ellipsis;font-size:10px;font-weight:700;letter-spacing:0.14em;text-transform:uppercase;color:${accent};white-space:nowrap;`;
  const dot = document.createElement("span");
  dot.style.cssText = `width:6px;height:6px;border-radius:50%;background:${accent};box-shadow:0 0 8px ${accent};flex:none;`;
  titleWrap.append(dot, document.createTextNode(title));
  const brand = document.createElement("span");
  brand.style.cssText = "flex:none;font-size:8.5px;letter-spacing:0.12em;text-transform:uppercase;color:#7e8aa0;white-space:nowrap;";
  brand.textContent = "PocketProd \xB7 WAM 2.0";
  header.append(titleWrap, brand);
  root.appendChild(header);
  if (tagline) {
    const line = document.createElement("div");
    line.style.cssText = "margin-top:-3px;font-size:9.5px;line-height:1.3;color:#8d98ab;";
    line.textContent = tagline;
    root.appendChild(line);
  }
  return root;
}
function sectionLabel(text, accent) {
  const el = document.createElement("div");
  el.style.cssText = `display:flex;align-items:center;gap:6px;margin-top:2px;font-size:9px;font-weight:700;letter-spacing:0.12em;text-transform:uppercase;color:${accent};`;
  el.textContent = text;
  return el;
}
function sliderRow(node, info, initial, accent, options = {}) {
  const row = document.createElement("div");
  row.style.cssText = `display:flex;flex-direction:column;gap:3px;min-width:0;${options.grow ? "flex:1 1 0;" : ""}`;
  const top = document.createElement("div");
  top.style.cssText = "display:flex;align-items:baseline;justify-content:space-between;gap:6px;min-width:0;";
  const label = document.createElement("label");
  label.style.cssText = "flex:1 1 auto;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-size:10.5px;font-weight:600;color:#f2ede2;";
  label.textContent = info.label || info.id;
  const valueEl = document.createElement("span");
  valueEl.style.cssText = 'flex:none;white-space:nowrap;font-family:"JetBrains Mono",ui-monospace,monospace;font-size:9px;color:#aab4c5;';
  valueEl.textContent = formatParam(info, initial);
  top.append(label, valueEl);
  const input = document.createElement("input");
  input.type = "range";
  input.min = "0";
  input.max = "1";
  const step = Number.isFinite(info.discreteStep) && info.discreteStep > 0 && info.maxValue > info.minValue ? Math.max(1e-3, Math.min(0.25, info.discreteStep / (info.maxValue - info.minValue))) : 1e-3;
  input.step = String(step);
  input.value = String(normalizeParam(info, initial));
  input.setAttribute("aria-label", info.label || info.id);
  input.style.cssText = `width:100%;min-width:0;height:26px;margin:0;accent-color:${accent};cursor:pointer;touch-action:pan-y;`;
  const entry = { info, input, valueEl, value: initial };
  input.addEventListener("input", () => {
    const value = denormalizeParam(info, parseFloat(input.value) || 0);
    entry.value = value;
    valueEl.textContent = formatParam(info, value);
    const payload = { [info.id]: { id: info.id, value, normalized: false } };
    Promise.resolve(node.setParameterValues(payload)).catch(() => void 0);
  });
  row.append(top, input);
  return {
    el: row,
    entry,
    setValue(value) {
      if (!Number.isFinite(value)) return;
      entry.value = value;
      if (document.activeElement !== input) input.value = String(normalizeParam(info, value));
      valueEl.textContent = formatParam(info, value);
    }
  };
}

// plugins-src/resotame-gui.js
async function createGui(plugin) {
  const node = plugin.audioNode;
  const ACCENT = "#a78bfa";
  let infoMap = {};
  let values = {};
  try {
    const [rawInfo, rawValues] = await Promise.all([node.getParameterInfo(), node.getParameterValues(false)]);
    infoMap = rawInfo || {};
    values = rawValues || {};
  } catch (err) {
    console.warn("ResoTame GUI could not read parameters", err);
  }
  const infos = /* @__PURE__ */ new Map();
  for (const info of Object.values(infoMap)) {
    if (!info || typeof info !== "object") continue;
    const id = typeof info.id === "string" && info.id ? info.id : "";
    if (id) infos.set(id, { ...info, id });
  }
  const initial = (id) => {
    const val = values[id]?.value;
    return Number.isFinite(val) ? val : infos.get(id)?.defaultValue ?? 0;
  };
  const root = studioPanel("ResoTame", ACCENT, "FFT dynamic resonance suppressor for harsh 2-10 kHz peaks with a live curve graph.");
  root.style.minWidth = "0";
  root.style.background = "linear-gradient(180deg, rgba(30,22,52,0.98), rgba(9,7,16,0.99))";
  root.style.borderColor = "rgba(167,139,250,0.24)";
  const readout = document.createElement("div");
  readout.style.cssText = 'display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:4px 8px;min-width:0;padding:6px 9px;border-radius:8px;border:1px solid rgba(167,139,250,0.22);background:rgba(0,0,0,0.28);font-family:"JetBrains Mono",ui-monospace,monospace;';
  const readoutMain = document.createElement("span");
  readoutMain.style.cssText = "flex:1 1 auto;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-size:9.5px;font-weight:700;color:#ede9fe;";
  const readoutRight = document.createElement("span");
  readoutRight.style.cssText = "flex:none;white-space:nowrap;font-size:9px;font-weight:700;color:#c4b5fd;";
  readout.append(readoutMain, readoutRight);
  root.appendChild(readout);
  const canvas = document.createElement("canvas");
  canvas.width = 520;
  canvas.height = 172;
  canvas.style.cssText = "display:block;width:100%;height:auto;border-radius:10px;border:1px solid rgba(167,139,250,0.22);background:radial-gradient(120% 120% at 50% 0%, rgba(48,34,86,0.72), rgba(8,6,14,0.97));";
  canvas.setAttribute("aria-label", "ResoTame live suppression curve graph");
  root.appendChild(canvas);
  if (infos.get("depth")) infos.get("depth").format = (v) => `${Math.round(v * 100)}% (-${(v * 18).toFixed(1)} dB)`;
  if (infos.get("sharpness")) infos.get("sharpness").format = (v) => `${Math.round(v * 100)}%`;
  if (infos.get("selectivity")) infos.get("selectivity").format = (v) => `${Math.round(v * 100)}%`;
  root.appendChild(sectionLabel("Resonance Control", "#8d98ab"));
  const grid = document.createElement("div");
  grid.style.cssText = "display:grid;grid-template-columns:repeat(auto-fit,minmax(118px,1fr));gap:5px 8px;align-items:start;min-width:0;";
  const controls = [];
  const rows = /* @__PURE__ */ new Map();
  const addSlider = (id, accent) => {
    const info = infos.get(id);
    if (!info) return;
    const row = sliderRow(node, info, initial(id), accent, { grow: true });
    controls.push(row);
    rows.set(id, row);
    grid.appendChild(row.el);
  };
  addSlider("depth", "#a78bfa");
  addSlider("sharpness", "#f472b6");
  addSlider("selectivity", "#22d3ee");
  root.appendChild(grid);
  const valueOf = (id, fallback) => {
    const row = rows.get(id);
    return row && Number.isFinite(row.entry.value) ? row.entry.value : initial(id) || fallback;
  };
  const updateReadout = () => {
    const depth = valueOf("depth", 0.65);
    readoutMain.textContent = "RESONANCE SUPPRESSOR \xB7 2\u201310 kHz \xB7 FFT 1024";
    readoutMain.title = "Multi-band FFT dynamic resonance suppressor focused on 2-10 kHz";
    readoutRight.textContent = `DEPTH -${(depth * 18).toFixed(1)} dB \xB7 MAX 0.0 dB`;
  };
  updateReadout();
  const onAutomation = (event) => {
    const data = event && event.detail && event.detail.data;
    if (!data || !data.id) return;
    const info = infos.get(data.id);
    if (!info) return;
    let value = Number(data.value);
    if (!Number.isFinite(value)) return;
    if (data.normalized) value = info.minValue + value * (info.maxValue - info.minValue);
    for (const row of controls) {
      if (row.entry.info.id === data.id) row.setValue(value);
    }
    updateReadout();
  };
  node.addEventListener("wam-automation", onAutomation);
  const ctx = canvas.getContext("2d");
  let raf = 0;
  let alive = true;
  const shown = new Float32Array(32);
  let shownMax = 0;
  let t = 0;
  const draw = () => {
    if (!alive) return;
    t += 0.016;
    const meter = typeof node.getMeterState === "function" ? node.getMeterState() : { curve: [], reduction: 0 };
    const curve = Array.isArray(meter.curve) ? meter.curve : [];
    let liveMax = 0;
    for (let i = 0; i < 32; i++) {
      const target = Math.max(0, Math.min(18, Number(curve[i]) || 0));
      shown[i] += (target - shown[i]) * 0.22;
      if (shown[i] > liveMax) liveMax = shown[i];
    }
    const reduction = Math.max(0, Math.min(18, Number.isFinite(meter.reduction) ? meter.reduction : 0));
    shownMax += (liveMax - shownMax) * 0.2;
    const depth = valueOf("depth", 0.65);
    readoutRight.textContent = `DEPTH -${(depth * 18).toFixed(1)} dB \xB7 MAX -${shownMax.toFixed(1)} dB`;
    if (ctx) {
      const w = canvas.width;
      const h = canvas.height;
      const padL = 34;
      const padR = 20;
      const padT = 24;
      const padB = 28;
      const plotW = w - padL - padR;
      const plotH = h - padT - padB;
      ctx.clearRect(0, 0, w, h);
      ctx.fillStyle = "rgba(255,255,255,0.025)";
      ctx.fillRect(padL, padT, plotW, plotH);
      ctx.strokeStyle = "rgba(167,139,250,0.1)";
      ctx.lineWidth = 1;
      for (let i = 0; i <= 4; i++) {
        const y = padT + plotH * i / 4;
        ctx.beginPath();
        ctx.moveTo(padL, y);
        ctx.lineTo(padL + plotW, y);
        ctx.stroke();
      }
      for (let i = 0; i <= 4; i++) {
        const x = padL + plotW * i / 4;
        ctx.beginPath();
        ctx.moveTo(x, padT);
        ctx.lineTo(x, padT + plotH);
        ctx.stroke();
      }
      ctx.font = '700 8px "JetBrains Mono", ui-monospace, monospace';
      ctx.fillStyle = "rgba(196,181,253,0.65)";
      ctx.textAlign = "right";
      ctx.textBaseline = "middle";
      for (let i = 0; i <= 4; i++) {
        const db = -(18 * i) / 4;
        ctx.fillText(`${db.toFixed(0)} dB`, padL - 5, padT + plotH * i / 4);
      }
      const mapX = (i) => padL + i / 31 * plotW;
      const mapY = (att) => padT + Math.max(0, Math.min(18, att)) / 18 * plotH;
      ctx.beginPath();
      ctx.moveTo(mapX(0), mapY(0));
      for (let i = 0; i < 32; i++) ctx.lineTo(mapX(i), mapY(shown[i]));
      ctx.lineTo(mapX(31), mapY(0));
      ctx.closePath();
      const fill = ctx.createLinearGradient(0, padT, 0, padT + plotH);
      fill.addColorStop(0, "rgba(244,114,182,0.34)");
      fill.addColorStop(0.6, "rgba(167,139,250,0.22)");
      fill.addColorStop(1, "rgba(34,211,238,0.08)");
      ctx.fillStyle = fill;
      ctx.fill();
      ctx.beginPath();
      ctx.moveTo(mapX(0), mapY(0));
      for (let i = 0; i < 32; i++) ctx.lineTo(mapX(i), mapY(shown[i]));
      const stroke = ctx.createLinearGradient(padL, 0, padL + plotW, 0);
      stroke.addColorStop(0, "#22d3ee");
      stroke.addColorStop(0.5, "#a78bfa");
      stroke.addColorStop(1, "#f472b6");
      ctx.strokeStyle = stroke;
      ctx.lineWidth = 2.4;
      ctx.lineJoin = "round";
      ctx.stroke();
      const scanIdx = Math.floor(t * 9 % 32);
      ctx.strokeStyle = "rgba(196,181,253,0.18)";
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(mapX(scanIdx), padT);
      ctx.lineTo(mapX(scanIdx), padT + plotH);
      ctx.stroke();
      let peakI = 0;
      for (let i = 1; i < 32; i++) if (shown[i] > shown[peakI]) peakI = i;
      if (shown[peakI] > 0.2) {
        ctx.beginPath();
        ctx.arc(mapX(peakI), mapY(shown[peakI]), 4.5, 0, Math.PI * 2);
        ctx.fillStyle = "#fdf2f8";
        ctx.fill();
        ctx.strokeStyle = "#f472b6";
        ctx.lineWidth = 2;
        ctx.stroke();
      }
      ctx.font = '700 9px "JetBrains Mono", ui-monospace, monospace';
      ctx.textBaseline = "top";
      ctx.fillStyle = "#c4b5fd";
      ctx.textAlign = "left";
      ctx.fillText("LIVE SUPPRESSION CURVE \xB7 2 kHz \u2013 10 kHz", padL, 6);
      ctx.fillStyle = "#ede9fe";
      ctx.textAlign = "right";
      ctx.fillText(`MAX -${shownMax.toFixed(1)} dB`, w - padR, 6);
      ctx.font = '700 8.5px "JetBrains Mono", ui-monospace, monospace';
      ctx.textBaseline = "bottom";
      ctx.fillStyle = "rgba(196,181,253,0.75)";
      ctx.textAlign = "left";
      ctx.fillText("2 kHz", padL, h - 5);
      ctx.textAlign = "center";
      ctx.fillText(`${Math.round(reduction * 10) / 10} dB NOW`, padL + plotW / 2, h - 5);
      ctx.textAlign = "right";
      ctx.fillText("10 kHz", padL + plotW, h - 5);
    }
    raf = requestAnimationFrame(draw);
  };
  raf = requestAnimationFrame(draw);
  root.disconnectGui = () => {
    alive = false;
    cancelAnimationFrame(raf);
    node.removeEventListener("wam-automation", onAutomation);
  };
  return root;
}
export {
  createGui
};
