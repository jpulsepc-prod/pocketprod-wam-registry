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

// plugins-src/voxfront-gui.js
async function createGui(plugin) {
  const node = plugin.audioNode;
  const ACCENT = "#22c55e";
  let infoMap = {};
  let values = {};
  try {
    const [rawInfo, rawValues] = await Promise.all([node.getParameterInfo(), node.getParameterValues(false)]);
    infoMap = rawInfo || {};
    values = rawValues || {};
  } catch (err) {
    console.warn("VoxFront GUI could not read parameters", err);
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
  const root = studioPanel("VoxFront", ACCENT, "Clean 3-slider vocal dynamics with automatic makeup and center attenuation metering.");
  root.style.minWidth = "0";
  root.style.background = "linear-gradient(180deg, rgba(12,38,26,0.98), rgba(5,13,9,0.99))";
  root.style.borderColor = "rgba(34,197,94,0.24)";
  const readout = document.createElement("div");
  readout.style.cssText = 'display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:4px 8px;min-width:0;padding:6px 9px;border-radius:8px;border:1px solid rgba(34,197,94,0.22);background:rgba(0,0,0,0.28);font-family:"JetBrains Mono",ui-monospace,monospace;';
  const readoutMain = document.createElement("span");
  readoutMain.style.cssText = "flex:1 1 auto;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-size:9.5px;font-weight:700;color:#dcfce7;";
  const readoutRight = document.createElement("span");
  readoutRight.style.cssText = "flex:none;white-space:nowrap;font-size:9px;font-weight:700;color:#4ade80;";
  readout.append(readoutMain, readoutRight);
  root.appendChild(readout);
  const canvas = document.createElement("canvas");
  canvas.width = 520;
  canvas.height = 150;
  canvas.style.cssText = "display:block;width:100%;height:auto;border-radius:10px;border:1px solid rgba(34,197,94,0.22);background:radial-gradient(120% 120% at 50% 0%, rgba(14,58,36,0.72), rgba(4,9,6,0.97));";
  canvas.setAttribute("aria-label", "VoxFront center attenuation meter");
  root.appendChild(canvas);
  if (infos.get("gate")) infos.get("gate").format = (v) => `${Math.round(v * 100)}%`;
  if (infos.get("comp")) infos.get("comp").format = (v) => `${Math.round(v * 100)}%`;
  if (infos.get("gain")) infos.get("gain").format = (v) => `+${v.toFixed(1)} dB`;
  root.appendChild(sectionLabel("Vocal Dynamics", "#8d98ab"));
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
  addSlider("gate", "#4ade80");
  addSlider("comp", "#fbbf24");
  addSlider("gain", "#a7f3d0");
  root.appendChild(grid);
  const valueOf = (id, fallback) => {
    const row = rows.get(id);
    return row && Number.isFinite(row.entry.value) ? row.entry.value : initial(id) || fallback;
  };
  const updateReadout = () => {
    const gate = valueOf("gate", 0.25);
    const comp = valueOf("comp", 0.5);
    const gain = valueOf("gain", 8);
    readoutMain.textContent = `VOXFRONT \xB7 GATE ${Math.round(gate * 100)}% \xB7 COMP ${Math.round(comp * 100)}%`;
    readoutMain.title = "Gate, Comp with automatic makeup, and Gain ceiling";
    readoutRight.textContent = `CEILING +${gain.toFixed(1)} dB`;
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
  let shownGate = 0;
  let shownGr = 0;
  let t = 0;
  const draw = () => {
    if (!alive) return;
    t += 0.016;
    const meter = typeof node.getMeterState === "function" ? node.getMeterState() : { gr: 0, gate: 0, level: 0 };
    const gateDb = Math.max(0, Math.min(30, Number.isFinite(meter.gate) ? meter.gate : 0));
    const grDb = Math.max(0, Math.min(12, Number.isFinite(meter.gr) ? meter.gr : 0));
    shownGate += (gateDb - shownGate) * 0.2;
    shownGr += (grDb - shownGr) * 0.2;
    if (ctx) {
      const w = canvas.width;
      const h = canvas.height;
      const padL = 26;
      const padR = 26;
      const centerX = w / 2;
      const halfW = w / 2 - Math.max(padL, padR);
      const trackY = 62;
      const trackH = 34;
      ctx.clearRect(0, 0, w, h);
      ctx.fillStyle = "rgba(255,255,255,0.045)";
      ctx.fillRect(centerX - halfW, trackY, halfW, trackH);
      ctx.fillRect(centerX, trackY, halfW, trackH);
      const gateLen = shownGate / 30 * halfW;
      const compLen = shownGr / 12 * halfW;
      const gateGrad = ctx.createLinearGradient(centerX - halfW, 0, centerX, 0);
      gateGrad.addColorStop(0, "rgba(34,197,94,0.3)");
      gateGrad.addColorStop(1, "#4ade80");
      ctx.fillStyle = gateGrad;
      if (gateLen > 0.5) ctx.fillRect(centerX - gateLen, trackY + 2, gateLen, trackH - 4);
      const compGrad = ctx.createLinearGradient(centerX, 0, centerX + halfW, 0);
      compGrad.addColorStop(0, "#fbbf24");
      compGrad.addColorStop(1, "rgba(251,146,60,0.3)");
      ctx.fillStyle = compGrad;
      if (compLen > 0.5) ctx.fillRect(centerX, trackY + 2, compLen, trackH - 4);
      ctx.strokeStyle = "rgba(220,252,231,0.8)";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(centerX, trackY - 8);
      ctx.lineTo(centerX, trackY + trackH + 8);
      ctx.stroke();
      ctx.fillStyle = "#dcfce7";
      ctx.font = '700 8.5px "JetBrains Mono", ui-monospace, monospace';
      ctx.textAlign = "center";
      ctx.textBaseline = "bottom";
      ctx.fillText("0 dB", centerX, trackY - 10);
      ctx.strokeStyle = "rgba(255,255,255,0.14)";
      ctx.lineWidth = 1;
      for (let i = 1; i <= 4; i++) {
        const xl = centerX - halfW * i / 4;
        const xr = centerX + halfW * i / 4;
        ctx.beginPath();
        ctx.moveTo(xl, trackY);
        ctx.lineTo(xl, trackY + trackH);
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(xr, trackY);
        ctx.lineTo(xr, trackY + trackH);
        ctx.stroke();
      }
      ctx.font = '700 9px "JetBrains Mono", ui-monospace, monospace';
      ctx.textBaseline = "top";
      ctx.textAlign = "left";
      ctx.fillStyle = "#4ade80";
      ctx.fillText("GATE", centerX - halfW, trackY + trackH + 12);
      ctx.fillStyle = "rgba(167,243,208,0.7)";
      ctx.textAlign = "right";
      ctx.fillText(`-${shownGate.toFixed(1)} dB \xB7 30`, centerX - 8, trackY + trackH + 12);
      ctx.fillStyle = "#fbbf24";
      ctx.textAlign = "right";
      ctx.fillText("COMP", centerX + halfW, trackY + trackH + 12);
      ctx.fillStyle = "rgba(253,230,138,0.75)";
      ctx.textAlign = "left";
      ctx.fillText(`-${shownGr.toFixed(1)} dB \xB7 12`, centerX + 8, trackY + trackH + 12);
      ctx.fillStyle = "#86efac";
      ctx.textAlign = "left";
      ctx.textBaseline = "top";
      ctx.fillText("CENTER ATTENUATION METER", 18, 10);
      ctx.fillStyle = "#dcfce7";
      ctx.textAlign = "right";
      ctx.fillText("AUTO MAKEUP", w - 18, 10);
      ctx.fillStyle = "rgba(167,243,208,0.75)";
      ctx.textAlign = "center";
      ctx.font = '700 8.5px "JetBrains Mono", ui-monospace, monospace';
      ctx.fillText(`GAIN CEILING +${valueOf("gain", 8).toFixed(1)} dB`, centerX, 32);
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
