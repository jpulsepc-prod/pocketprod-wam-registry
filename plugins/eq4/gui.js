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

// plugins-src/eq4-gui.js
var ACCENT = "#fbbf24";
var BANDS = [
  { key: "low", label: "Low", color: "#f87171" },
  { key: "lm", label: "Low-Mid", color: "#fbbf24" },
  { key: "hm", label: "High-Mid", color: "#5ce1b9" },
  { key: "high", label: "High", color: "#8ab4ff" }
];
async function createGui(plugin) {
  const node = plugin.audioNode;
  let infoMap = {};
  let values = {};
  try {
    const [rawInfo, rawValues] = await Promise.all([node.getParameterInfo(), node.getParameterValues(false)]);
    infoMap = rawInfo || {};
    values = rawValues || {};
  } catch (err) {
    console.warn("EQ-4 GUI could not read parameters", err);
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
  const root = studioPanel("EQ-4", ACCENT, "High-pass + 4 parametric bands. Drag a band gain for tone.");
  root.style.minWidth = "0";
  const canvas = document.createElement("canvas");
  canvas.width = 520;
  canvas.height = 140;
  canvas.style.cssText = "display:block;width:100%;height:74px;border-radius:8px;border:1px solid rgba(255,255,255,0.08);background:radial-gradient(120% 90% at 50% 0%, rgba(251,191,36,0.08), rgba(5,8,13,0.94));";
  canvas.setAttribute("aria-label", "Live spectrum analyzer");
  root.appendChild(canvas);
  const cards = document.createElement("div");
  cards.style.cssText = "display:grid;grid-template-columns:repeat(auto-fit,minmax(118px,1fr));gap:6px;min-width:0;align-items:start;";
  const controls = [];
  for (const band of BANDS) {
    const card = document.createElement("div");
    card.style.cssText = `display:flex;flex-direction:column;gap:4px;min-width:0;padding:6px 7px 7px;border-radius:9px;border:1px solid rgba(255,255,255,0.07);background:rgba(0,0,0,0.22);box-sizing:border-box;`;
    const title = document.createElement("div");
    title.style.cssText = `display:flex;align-items:center;gap:5px;font-size:9px;font-weight:700;letter-spacing:0.1em;text-transform:uppercase;color:${band.color};`;
    const dot = document.createElement("span");
    dot.style.cssText = `width:6px;height:6px;border-radius:50%;background:${band.color};flex:none;`;
    title.append(dot, document.createTextNode(band.label));
    card.appendChild(title);
    for (const [suffix, label] of [["Freq", "Freq"], ["Gain", "Gain"], ["Q", "Q"]]) {
      const id = `${band.key}${suffix}`;
      const info = infos.get(id);
      if (!info) continue;
      if (suffix === "Freq" && band.key === "low") info.format = (v) => v >= 1e3 ? `${(v / 1e3).toFixed(2)} kHz` : `${Math.round(v)} Hz`;
      if (suffix === "Gain") info.format = (v) => `${v >= 0 ? "+" : ""}${v.toFixed(1)} dB`;
      if (suffix === "Freq" && band.key !== "low") info.format = (v) => v >= 1e3 ? `${(v / 1e3).toFixed(2)} kHz` : `${Math.round(v)} Hz`;
      const row = sliderRow(node, info, initial(id), band.color);
      controls.push(row);
      card.appendChild(row.el);
    }
    cards.appendChild(card);
  }
  root.appendChild(cards);
  const hpInfo = infos.get("hpFreq");
  if (hpInfo) {
    hpInfo.format = (v) => v >= 1e3 ? `${(v / 1e3).toFixed(2)} kHz` : `${Math.round(v)} Hz`;
    const hpRow = sliderRow(node, hpInfo, initial("hpFreq"), "#94a3b8");
    controls.push(hpRow);
    root.appendChild(sectionSeparator("High-Pass Filter"));
    root.appendChild(hpRow.el);
  }
  const onAutomation = (event) => {
    const data2 = event && event.detail && event.detail.data;
    if (!data2 || !data2.id) return;
    const info = infos.get(data2.id);
    if (!info) return;
    let value = Number(data2.value);
    if (!Number.isFinite(value)) return;
    if (data2.normalized) value = info.minValue + value * (info.maxValue - info.minValue);
    for (const row of controls) {
      if (row.entry.info.id === data2.id) row.setValue(value);
    }
  };
  node.addEventListener("wam-automation", onAutomation);
  const analyser = typeof node.getAnalyser === "function" ? node.getAnalyser() : null;
  const ctx = canvas.getContext("2d");
  let data = null;
  let raf = 0;
  let alive = true;
  const draw = () => {
    if (!alive) return;
    if (ctx) {
      const w = canvas.width;
      const h = canvas.height;
      ctx.clearRect(0, 0, w, h);
      ctx.strokeStyle = "rgba(255,255,255,0.07)";
      ctx.lineWidth = 1;
      for (let i = 1; i < 4; i++) {
        const y = h / 4 * i;
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(w, y);
        ctx.stroke();
      }
      if (analyser) {
        if (!data || data.length !== analyser.frequencyBinCount) data = new Uint8Array(analyser.frequencyBinCount);
        analyser.getByteFrequencyData(data);
        const bins = data.length;
        const maxBin = Math.max(8, Math.floor(bins * 0.62));
        ctx.beginPath();
        for (let x = 0; x <= w; x += 3) {
          const t = x / w;
          const bin = Math.min(bins - 1, Math.floor(Math.pow(t, 1.7) * maxBin));
          const level = (data[bin] ?? 0) / 255;
          const y = h - level * (h - 8) - 4;
          if (x === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
        ctx.strokeStyle = ACCENT;
        ctx.lineWidth = 1.6;
        ctx.stroke();
        ctx.lineTo(w, h);
        ctx.lineTo(0, h);
        ctx.closePath();
        const grad = ctx.createLinearGradient(0, 0, 0, h);
        grad.addColorStop(0, "rgba(251,191,36,0.28)");
        grad.addColorStop(1, "rgba(251,191,36,0.02)");
        ctx.fillStyle = grad;
        ctx.fill();
      }
    }
    raf = requestAnimationFrame(draw);
  };
  raf = requestAnimationFrame(draw);
  function sectionSeparator(text) {
    const el = document.createElement("div");
    el.style.cssText = "margin-top:2px;font-size:9px;font-weight:700;letter-spacing:0.12em;text-transform:uppercase;color:#8d98ab;";
    el.textContent = text;
    return el;
  }
  root.disconnectGui = () => {
    alive = false;
    cancelAnimationFrame(raf);
    node.removeEventListener("wam-automation", onAutomation);
    if (analyser) {
      try {
        node.disconnect(analyser);
      } catch {
      }
    }
  };
  return root;
}
export {
  createGui
};
