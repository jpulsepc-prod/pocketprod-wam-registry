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

// plugins-src/knock-clipper-gui.js
var ACCENT = "#fb923c";
async function createGui(plugin) {
  const node = plugin.audioNode;
  let infoMap = {};
  let values = {};
  try {
    const [rawInfo, rawValues] = await Promise.all([node.getParameterInfo(), node.getParameterValues(false)]);
    infoMap = rawInfo || {};
    values = rawValues || {};
  } catch (err) {
    console.warn("Knock Clipper GUI could not read parameters", err);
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
  const root = studioPanel("Knock Clipper", ACCENT, "2x oversampled soft-knee clipper with a live transfer curve.");
  root.style.minWidth = "0";
  root.style.background = "linear-gradient(180deg, rgba(44,28,16,0.98), rgba(16,10,6,0.99))";
  root.style.borderColor = "rgba(251,146,60,0.24)";
  const readout = document.createElement("div");
  readout.style.cssText = 'display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:4px 8px;min-width:0;padding:6px 9px;border-radius:8px;border:1px solid rgba(251,146,60,0.2);background:rgba(0,0,0,0.28);font-family:"JetBrains Mono",ui-monospace,monospace;';
  const readoutMain = document.createElement("span");
  readoutMain.style.cssText = "flex:1 1 auto;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-size:9.5px;font-weight:700;color:#ffedd5;";
  const readoutRight = document.createElement("span");
  readoutRight.style.cssText = "flex:none;white-space:nowrap;font-size:9px;font-weight:700;color:#fb923c;";
  readout.append(readoutMain, readoutRight);
  root.appendChild(readout);
  const canvas = document.createElement("canvas");
  canvas.width = 520;
  canvas.height = 176;
  canvas.style.cssText = "display:block;width:100%;height:auto;border-radius:10px;border:1px solid rgba(251,146,60,0.22);background:radial-gradient(120% 120% at 50% 0%, rgba(70,38,14,0.72), rgba(12,7,4,0.97));";
  canvas.setAttribute("aria-label", "Knock Clipper transfer curve visualizer");
  root.appendChild(canvas);
  if (infos.get("threshold")) infos.get("threshold").format = (v) => `${v.toFixed(1)} dB`;
  if (infos.get("knee")) infos.get("knee").format = (v) => `${Math.round(v * 100)}%`;
  if (infos.get("drive")) infos.get("drive").format = (v) => `+${v.toFixed(1)} dB`;
  if (infos.get("ceiling")) infos.get("ceiling").format = (v) => `${v.toFixed(1)} dB`;
  root.appendChild(sectionLabel("Clipper", "#8d98ab"));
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
  addSlider("threshold", "#fb923c");
  addSlider("knee", "#fdba74");
  addSlider("drive", "#f97316");
  addSlider("ceiling", "#fde68a");
  root.appendChild(grid);
  const valueOf = (id, fallback) => {
    const row = rows.get(id);
    return row && Number.isFinite(row.entry.value) ? row.entry.value : initial(id) || fallback;
  };
  const updateReadout = () => {
    const knee = Math.max(0, Math.min(1, valueOf("knee", 0.45)));
    const drive = valueOf("drive", 6);
    const threshold = valueOf("threshold", -6);
    readoutMain.textContent = `SOFT-KNEE CLIPPER \xB7 THR ${threshold.toFixed(1)} dB`;
    readoutMain.title = `Threshold ${threshold.toFixed(1)} dB`;
    readoutRight.textContent = `KNEE ${Math.round(knee * 100)}% \xB7 DRIVE +${drive.toFixed(1)} dB`;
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
  let t = 0;
  let shownLevel = 0;
  const draw = () => {
    if (!alive) return;
    t += 0.016;
    const meter = typeof node.getMeterState === "function" ? node.getMeterState() : { level: 0 };
    const level = Math.max(0, Math.min(1, Number.isFinite(meter.level) ? meter.level : 0));
    shownLevel += (level - shownLevel) * 0.2;
    const threshold = Math.max(-24, Math.min(0, valueOf("threshold", -6)));
    const knee = Math.max(0, Math.min(1, valueOf("knee", 0.45)));
    const driveDb = Math.max(0, Math.min(24, valueOf("drive", 6)));
    const ceilingDb = Math.max(-12, Math.min(0, valueOf("ceiling", 0)));
    const T = Math.pow(10, threshold / 20);
    const C = Math.max(T * 1.02, Math.pow(10, ceilingDb / 20));
    const pre = Math.pow(10, driveDb / 20);
    const H = Math.max(1e-4, C - T);
    const scale = 3.2 - knee * 2.4;
    const curve = (x) => {
      const d = x * pre;
      const ax = Math.abs(d);
      if (ax <= T) return d;
      const shaped = Math.min(C, T + H * (Math.tanh((ax - T) / H * scale) / Math.tanh(scale)));
      return d < 0 ? -shaped : shaped;
    };
    if (ctx) {
      const w = canvas.width;
      const h = canvas.height;
      const padL = 30;
      const padR = 20;
      const padT = 22;
      const padB = 28;
      const plotW = w - padL - padR;
      const plotH = h - padT - padB;
      const mapX = (v) => padL + (Math.max(-1, Math.min(1, v)) + 1) / 2 * plotW;
      const mapY = (v) => padT + (1 - (Math.max(-1.1, Math.min(1.1, v)) + 1.1) / 2.2) * plotH;
      ctx.clearRect(0, 0, w, h);
      ctx.fillStyle = "rgba(255,255,255,0.025)";
      ctx.fillRect(padL, padT, plotW, plotH);
      ctx.lineWidth = 1;
      for (let i = 0; i <= 4; i++) {
        const x = padL + plotW * i / 4;
        const y = padT + plotH * i / 4;
        ctx.strokeStyle = "rgba(251,146,60,0.1)";
        ctx.beginPath();
        ctx.moveTo(x, padT);
        ctx.lineTo(x, padT + plotH);
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(padL, y);
        ctx.lineTo(padL + plotW, y);
        ctx.stroke();
      }
      ctx.setLineDash([5, 4]);
      ctx.strokeStyle = "rgba(253,186,116,0.5)";
      const thrInput = Math.min(1, T / pre);
      for (const s of [-1, 1]) {
        ctx.beginPath();
        ctx.moveTo(mapX(s * thrInput), padT);
        ctx.lineTo(mapX(s * thrInput), padT + plotH);
        ctx.stroke();
        ctx.strokeStyle = "rgba(254,240,138,0.42)";
        ctx.beginPath();
        ctx.moveTo(padL, mapY(s * Math.min(C, 1.05)));
        ctx.lineTo(padL + plotW, mapY(s * Math.min(C, 1.05)));
        ctx.stroke();
        ctx.strokeStyle = "rgba(253,186,116,0.5)";
      }
      ctx.setLineDash([]);
      ctx.strokeStyle = "rgba(255,255,255,0.12)";
      ctx.beginPath();
      ctx.moveTo(mapX(-1), mapY(-1));
      ctx.lineTo(mapX(1), mapY(1));
      ctx.stroke();
      ctx.beginPath();
      for (let i = 0; i <= 160; i++) {
        const x = i / 160 * 2 - 1;
        const y = curve(x);
        if (i === 0) ctx.moveTo(mapX(x), mapY(y));
        else ctx.lineTo(mapX(x), mapY(y));
      }
      const grad = ctx.createLinearGradient(padL, 0, padL + plotW, 0);
      grad.addColorStop(0, "#f97316");
      grad.addColorStop(0.5, "#fb923c");
      grad.addColorStop(1, "#fde68a");
      ctx.strokeStyle = grad;
      ctx.lineWidth = 2.6;
      ctx.lineJoin = "round";
      ctx.stroke();
      const lx = shownLevel;
      const ly = curve(lx);
      const pulse = 5 + Math.sin(t * 6) * 0.8;
      ctx.strokeStyle = "rgba(255,255,255,0.3)";
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(mapX(lx), padT);
      ctx.lineTo(mapX(lx), padT + plotH);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(mapX(lx), mapY(ly), pulse, 0, Math.PI * 2);
      ctx.fillStyle = "#fff7ed";
      ctx.fill();
      ctx.strokeStyle = ACCENT;
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.font = '700 9px "JetBrains Mono", ui-monospace, monospace';
      ctx.textBaseline = "top";
      ctx.fillStyle = "#fdba74";
      ctx.textAlign = "left";
      ctx.fillText("OUTPUT", padL, 6);
      ctx.fillStyle = "#ffedd5";
      ctx.textAlign = "right";
      ctx.fillText("2\xD7 OVERSAMPLED SOFT CLIP", w - padR, 6);
      ctx.fillStyle = "rgba(253,186,116,0.8)";
      ctx.textBaseline = "bottom";
      ctx.textAlign = "center";
      ctx.fillText("INPUT", padL + plotW * 0.5, h - 5);
      ctx.fillStyle = "rgba(255,255,255,0.55)";
      ctx.textAlign = "left";
      ctx.fillText("-1", 8, h - 5);
      ctx.textAlign = "right";
      ctx.fillText("+1", w - 4, h - 5);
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
