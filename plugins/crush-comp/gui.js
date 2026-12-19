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

// plugins-src/crush-comp-gui.js
var ACCENT = "#fb7185";
async function createGui(plugin) {
  const node = plugin.audioNode;
  let infoMap = {};
  let values = {};
  try {
    const [rawInfo, rawValues] = await Promise.all([node.getParameterInfo(), node.getParameterValues(false)]);
    infoMap = rawInfo || {};
    values = rawValues || {};
  } catch (err) {
    console.warn("Crush Comp GUI could not read parameters", err);
  }
  const infos = /* @__PURE__ */ new Map();
  for (const info of Object.values(infoMap)) {
    if (!info || typeof info !== "object") continue;
    const id = typeof info.id === "string" && info.id ? info.id : "";
    if (id) infos.set(id, { ...info, id });
  }
  const initial = (id) => {
    const v = values[id]?.value;
    return Number.isFinite(v) ? v : infos.get(id)?.defaultValue ?? 0;
  };
  const root = studioPanel("Crush Comp", ACCENT, "OTT-style 3-band glue. Boost quiet parts, tame loud peaks.");
  root.style.minWidth = "0";
  const meterWrap = document.createElement("div");
  meterWrap.style.cssText = "display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:6px;min-width:0;padding:7px 8px;border-radius:9px;border:1px solid rgba(255,255,255,0.07);background:rgba(0,0,0,0.24);";
  const meters = ["low", "mid", "high"].map((band) => {
    const cell = document.createElement("div");
    cell.style.cssText = "display:flex;flex-direction:column;align-items:center;gap:4px;min-width:0;";
    const canvas = document.createElement("canvas");
    canvas.width = 64;
    canvas.height = 84;
    canvas.style.cssText = "width:100%;max-width:44px;height:56px;border-radius:5px;background:rgba(255,255,255,0.04);";
    const label = document.createElement("span");
    label.style.cssText = "font-size:8.5px;font-weight:700;letter-spacing:0.1em;text-transform:uppercase;color:#aab4c5;";
    label.textContent = band === "low" ? "Low" : band === "mid" ? "Mid" : "High";
    const valueEl = document.createElement("span");
    valueEl.style.cssText = 'font-family:"JetBrains Mono",ui-monospace,monospace;font-size:8.5px;color:#8d98ab;';
    valueEl.textContent = "0.0 dB";
    cell.append(label, canvas, valueEl);
    meterWrap.appendChild(cell);
    return { band, canvas, valueEl, shown: 0 };
  });
  root.appendChild(meterWrap);
  const grid = document.createElement("div");
  grid.style.cssText = "display:grid;grid-template-columns:repeat(auto-fit,minmax(118px,1fr));gap:5px 8px;align-items:start;min-width:0;";
  const controls = [];
  const addSlider = (id, accent = ACCENT, format) => {
    const info = infos.get(id);
    if (!info) return;
    if (format) info.format = format;
    const row = sliderRow(node, info, initial(id), accent, { grow: true });
    controls.push(row);
    grid.appendChild(row.el);
  };
  addSlider("splitLow", "#22d3ee", (v) => `${Math.round(v)} Hz`);
  addSlider("splitHigh", "#22d3ee", (v) => `${Math.round(v)} Hz`);
  addSlider("upward", "#5ce1b9", (v) => `${Math.round(v * 100)}%`);
  addSlider("downward", ACCENT, (v) => `${Math.round(v * 100)}%`);
  addSlider("threshold", "#fbbf24", (v) => `${v.toFixed(1)} dB`);
  addSlider("inputGain", "#a78bfa", (v) => `${v.toFixed(2)}x`);
  addSlider("outputGain", "#a78bfa", (v) => `${v.toFixed(2)}x`);
  addSlider("mix", "#f2ede2", (v) => `${Math.round(v * 100)}%`);
  root.appendChild(grid);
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
  };
  node.addEventListener("wam-automation", onAutomation);
  let raf = 0;
  let alive = true;
  const draw = () => {
    if (!alive) return;
    const state = typeof node.getMeterState === "function" ? node.getMeterState() : { low: 0, mid: 0, high: 0 };
    for (const meter of meters) {
      const target = Number(state[meter.band]) || 0;
      meter.shown += (target - meter.shown) * 0.35;
      const db = meter.shown;
      const ctx = meter.canvas.getContext("2d");
      if (ctx) {
        const w = meter.canvas.width;
        const h = meter.canvas.height;
        ctx.clearRect(0, 0, w, h);
        const mid = h / 2;
        ctx.fillStyle = "rgba(255,255,255,0.14)";
        ctx.fillRect(0, mid - 1, w, 2);
        if (db < 0) {
          const len = Math.min(1, -db / 24) * (mid - 4);
          ctx.fillStyle = -db > 12 ? "#fb7185" : "#fbbf24";
          ctx.fillRect(4, mid, w - 8, len);
        } else if (db > 0) {
          const len = Math.min(1, db / 18) * (mid - 4);
          ctx.fillStyle = "#5ce1b9";
          ctx.fillRect(4, mid - len, w - 8, len);
        }
      }
      const text = `${db > 0 ? "+" : ""}${db.toFixed(1)} dB`;
      if (meter.valueEl.textContent !== text) meter.valueEl.textContent = text;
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
