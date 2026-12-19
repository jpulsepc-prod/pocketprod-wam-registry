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
function choiceRow(label, choices, activeIndex, accent, onPick) {
  const wrap = document.createElement("div");
  wrap.style.cssText = "display:flex;flex-direction:column;gap:3px;min-width:0;";
  const head = document.createElement("span");
  head.style.cssText = "font-size:10px;font-weight:600;color:#aab4c5;";
  head.textContent = label;
  wrap.appendChild(head);
  const group = document.createElement("div");
  group.style.cssText = "display:flex;gap:4px;flex-wrap:wrap;min-width:0;";
  const buttons = [];
  choices.forEach((choice, index) => {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.textContent = choice;
    btn.style.cssText = [
      "flex:1 1 44px",
      "min-width:44px",
      "min-height:30px",
      "padding:0 8px",
      "border-radius:8px",
      "border:1px solid rgba(255,255,255,0.1)",
      "background:rgba(255,255,255,0.04)",
      "color:#aab4c5",
      "font-family:inherit",
      "font-size:10px",
      "font-weight:700",
      "cursor:pointer",
      "touch-action:manipulation"
    ].join(";");
    const paint = (on) => {
      btn.style.borderColor = on ? accent : "rgba(255,255,255,0.1)";
      btn.style.background = on ? `color-mix(in srgb, ${accent} 22%, transparent)` : "rgba(255,255,255,0.04)";
      btn.style.color = on ? "#fff" : "#aab4c5";
      btn.setAttribute("aria-pressed", String(on));
    };
    paint(index === activeIndex);
    btn.addEventListener("click", () => {
      buttons.forEach((item, i) => item.paint(i === index));
      onPick(index);
    });
    buttons.push({ btn, paint });
    group.appendChild(btn);
  });
  wrap.appendChild(group);
  return {
    el: wrap,
    setIndex(index) {
      buttons.forEach((item, i) => item.paint(i === index));
    }
  };
}

// plugins-src/vintage-space-gui.js
async function createGui(plugin) {
  const node = plugin.audioNode;
  const ACCENT = "#c084fc";
  const MODE_LABELS = ["Concert Hall", "Plate", "Chamber", "Massive Warp"];
  const COLOR_LABELS = ["1970s", "1980s", "Now"];
  let infoMap = {};
  let values = {};
  try {
    const [rawInfo, rawValues] = await Promise.all([node.getParameterInfo(), node.getParameterValues(false)]);
    infoMap = rawInfo || {};
    values = rawValues || {};
  } catch (err) {
    console.warn("VintageSpace GUI could not read parameters", err);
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
  const send = (id, value) => {
    if (!infos.get(id)) return;
    Promise.resolve(node.setParameterValues({ [id]: { id, value, normalized: false } })).catch(() => void 0);
  };
  const root = studioPanel("VintageSpace", ACCENT, "Modulated FDN algorithmic reverb with vintage and modern color modes.");
  root.style.minWidth = "0";
  root.style.background = "linear-gradient(180deg, rgba(34,20,54,0.98), rgba(10,6,16,0.99))";
  root.style.borderColor = "rgba(192,132,252,0.24)";
  const readout = document.createElement("div");
  readout.style.cssText = 'display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:4px 8px;min-width:0;padding:6px 9px;border-radius:8px;border:1px solid rgba(192,132,252,0.22);background:rgba(0,0,0,0.28);font-family:"JetBrains Mono",ui-monospace,monospace;';
  const readoutMain = document.createElement("span");
  readoutMain.style.cssText = "flex:1 1 auto;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-size:9.5px;font-weight:700;color:#f3e8ff;";
  const readoutRight = document.createElement("span");
  readoutRight.style.cssText = "flex:none;white-space:nowrap;font-size:9px;font-weight:700;color:#c084fc;";
  readout.append(readoutMain, readoutRight);
  root.appendChild(readout);
  const canvas = document.createElement("canvas");
  canvas.width = 520;
  canvas.height = 174;
  canvas.style.cssText = "display:block;width:100%;height:auto;border-radius:10px;border:1px solid rgba(192,132,252,0.22);background:radial-gradient(120% 120% at 50% 0%, rgba(54,30,86,0.72), rgba(8,5,14,0.97));";
  canvas.setAttribute("aria-label", "VintageSpace reverb decay visualizer");
  root.appendChild(canvas);
  let curMode = Math.max(0, Math.min(3, Math.round(initial("mode"))));
  let curColor = Math.max(0, Math.min(2, Math.round(initial("color"))));
  root.appendChild(sectionLabel("Algorithm", "#8d98ab"));
  const modeChooser = choiceRow("Mode", MODE_LABELS, curMode, ACCENT, (index) => {
    curMode = index;
    send("mode", index);
    updateReadout();
  });
  const colorChooser = choiceRow("Color", COLOR_LABELS, curColor, "#f472b6", (index) => {
    curColor = index;
    send("color", index);
    updateReadout();
  });
  root.append(modeChooser.el, colorChooser.el);
  const fmtHz = (v) => v >= 1e3 ? `${(v / 1e3).toFixed(v >= 1e4 ? 1 : 2).replace(/\.?0+$/, "")} kHz` : `${Math.round(v)} Hz`;
  if (infos.get("decay")) infos.get("decay").format = (v) => `${Math.round(v * 100)}%`;
  if (infos.get("preDelay")) infos.get("preDelay").format = (v) => `${Math.round(v)} ms`;
  if (infos.get("modRate")) infos.get("modRate").format = (v) => `${Math.round(v * 100)}%`;
  if (infos.get("modDepth")) infos.get("modDepth").format = (v) => `${Math.round(v * 100)}%`;
  if (infos.get("lowCut")) infos.get("lowCut").format = fmtHz;
  if (infos.get("highCut")) infos.get("highCut").format = fmtHz;
  if (infos.get("mix")) infos.get("mix").format = (v) => `${Math.round(v * 100)}%`;
  root.appendChild(sectionLabel("Space & Tone", "#8d98ab"));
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
  addSlider("decay", "#c084fc");
  addSlider("preDelay", "#a78bfa");
  addSlider("modRate", "#f472b6");
  addSlider("modDepth", "#fb7185");
  addSlider("lowCut", "#22d3ee");
  addSlider("highCut", "#67e8f9");
  addSlider("mix", "#f2ede2");
  root.appendChild(grid);
  const valueOf = (id, fallback) => {
    const row = rows.get(id);
    return row && Number.isFinite(row.entry.value) ? row.entry.value : initial(id) || fallback;
  };
  const t60For = (decay, mode) => 0.35 + Math.pow(decay, 1.5) * (mode === 3 ? 14 : mode === 1 ? 5 : mode === 2 ? 6 : 9);
  const updateReadout = () => {
    const decay = valueOf("decay", 0.62);
    const pre = valueOf("preDelay", 25);
    const mix = valueOf("mix", 0.35);
    readoutMain.textContent = `${MODE_LABELS[curMode].toUpperCase()} \xB7 ${COLOR_LABELS[curColor]} \xB7 DECAY ${t60For(decay, curMode).toFixed(1)} s`;
    readoutMain.title = "Modulated FDN reverb: Mode, Color, Decay, Pre-Delay, Mod, EQ and Mix";
    readoutRight.textContent = `PRE ${Math.round(pre)} ms \xB7 MIX ${Math.round(mix * 100)}%`;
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
    if (data.id === "mode") {
      curMode = Math.max(0, Math.min(3, Math.round(value)));
      modeChooser.setIndex(curMode);
      updateReadout();
      return;
    }
    if (data.id === "color") {
      curColor = Math.max(0, Math.min(2, Math.round(value)));
      colorChooser.setIndex(curColor);
      updateReadout();
      return;
    }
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
    const lv = Math.max(0, Math.min(1, Number.isFinite(meter.level) ? meter.level : 0));
    shownLevel += (lv - shownLevel) * 0.15;
    const decay = valueOf("decay", 0.62);
    const pre = valueOf("preDelay", 25);
    const mix = valueOf("mix", 0.35);
    const lowCut = valueOf("lowCut", 120);
    const highCut = valueOf("highCut", 9e3);
    const t60 = t60For(decay, curMode);
    if (ctx) {
      const w = canvas.width;
      const h = canvas.height;
      const padL = 26;
      const padR = 20;
      const padT = 24;
      const padB = 28;
      const plotW = w - padL - padR;
      const plotH = h - padT - padB;
      const baseY = padT + plotH;
      ctx.clearRect(0, 0, w, h);
      ctx.fillStyle = "rgba(255,255,255,0.025)";
      ctx.fillRect(padL, padT, plotW, plotH);
      ctx.strokeStyle = "rgba(192,132,252,0.1)";
      ctx.lineWidth = 1;
      for (let i = 0; i <= 4; i++) {
        const x = padL + plotW * i / 4;
        ctx.beginPath();
        ctx.moveTo(x, padT);
        ctx.lineTo(x, padT + plotH);
        ctx.stroke();
      }
      const preFrac = Math.min(0.35, pre / 400);
      ctx.fillStyle = "rgba(244,114,182,0.12)";
      ctx.fillRect(padL, padT, plotW * preFrac, plotH);
      const horizon = 5;
      const curve = [];
      for (let i = 0; i <= 160; i++) {
        const u = i / 160;
        const sec = u * horizon;
        const env = sec < pre / 1e3 * 3 ? 0 : Math.exp(-6.9 * Math.max(0, sec - pre / 1e3 * 3) / Math.max(0.2, t60));
        const shimmer = 0.82 + 0.18 * Math.sin(u * 52 + t * 4 + Math.sin(u * 17 + t * 1.3) * 2);
        curve.push(env * shimmer * (0.55 + 0.45 * mix));
      }
      ctx.beginPath();
      ctx.moveTo(padL, baseY);
      for (let i = 0; i <= 160; i++) ctx.lineTo(padL + i / 160 * plotW, baseY - curve[i] * plotH * 0.82);
      ctx.lineTo(padL + plotW, baseY);
      ctx.closePath();
      const fill = ctx.createLinearGradient(padL, padT, padL + plotW, padT + plotH);
      fill.addColorStop(0, "rgba(192,132,252,0.42)");
      fill.addColorStop(0.6, "rgba(244,114,182,0.24)");
      fill.addColorStop(1, "rgba(34,211,238,0.12)");
      ctx.fillStyle = fill;
      ctx.fill();
      ctx.beginPath();
      for (let i = 0; i <= 160; i++) {
        const x = padL + i / 160 * plotW;
        const y = baseY - curve[i] * plotH * 0.82;
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      const stroke = ctx.createLinearGradient(padL, 0, padL + plotW, 0);
      stroke.addColorStop(0, "#f472b6");
      stroke.addColorStop(0.5, "#c084fc");
      stroke.addColorStop(1, "#22d3ee");
      ctx.strokeStyle = stroke;
      ctx.lineWidth = 2.4;
      ctx.lineJoin = "round";
      ctx.stroke();
      const taps = Math.min(10, 4 + curMode * 2);
      for (let i = 0; i < taps; i++) {
        const x = padL + preFrac * plotW * 0.8 + (i + 0.5) / taps * plotW * 0.26;
        const amp = (0.32 + 0.14 * Math.sin(i * 2.1 + curMode)) * (0.6 + 0.4 * shownLevel + 0.25 * mix);
        ctx.strokeStyle = `rgba(244,114,182,${0.3 + 0.4 * (1 - i / taps)})`;
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.moveTo(x, baseY);
        ctx.lineTo(x, baseY - Math.min(1, amp) * plotH * 0.5);
        ctx.stroke();
      }
      for (let i = 0; i < 8; i++) {
        const x = padL + (i * 0.137 + t * (0.03 + i * 4e-3)) % 1 * plotW;
        const y = padT + plotH * (0.18 + 0.1 * Math.sin(t * 1.3 + i));
        ctx.beginPath();
        ctx.arc(x, y, 2, 0, Math.PI * 2);
        ctx.fillStyle = i % 2 ? "rgba(103,232,249,0.75)" : "rgba(216,180,254,0.75)";
        ctx.fill();
      }
      ctx.font = '700 9px "JetBrains Mono", ui-monospace, monospace';
      ctx.textBaseline = "top";
      ctx.fillStyle = "#d8b4fe";
      ctx.textAlign = "left";
      ctx.fillText(`FDN 8-LINE \xB7 ${MODE_LABELS[curMode].toUpperCase()}`, padL, 6);
      ctx.fillStyle = "#f3e8ff";
      ctx.textAlign = "right";
      ctx.fillText(`RT60 ${t60.toFixed(1)} s \xB7 ${COLOR_LABELS[curColor]}`, w - padR, 6);
      ctx.font = '700 8.5px "JetBrains Mono", ui-monospace, monospace';
      ctx.textBaseline = "bottom";
      ctx.fillStyle = "rgba(196,181,253,0.75)";
      ctx.textAlign = "left";
      ctx.fillText(`LOW CUT ${fmtHz(lowCut)}`, padL, h - 5);
      ctx.textAlign = "right";
      ctx.fillText(`HIGH CUT ${fmtHz(highCut)}`, w - padR, h - 5);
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
