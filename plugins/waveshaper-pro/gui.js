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

// plugins-src/waveshaper-pro-gui.js
var ACCENT = "#f472b6";
var RATE_LABELS = ["1/4", "1/2", "1 Bar", "2 Bars"];
var MODE_LABELS = ["Volume", "Filter Cutoff", "Pan", "Time Stutter"];
var MODE_READOUT = ["VOLUME \xB7 SIDECHAIN PUMP", "FILTER CUTOFF", "PAN", "TIME STUTTER"];
var BAND_LABELS = ["All Bands", "Low", "Mid", "High"];
var DEFAULT_CURVE = [0.04, 0.04, 0.12, 0.34, 0.62, 0.84, 0.95, 1, 1, 1, 0.98, 0.86, 0.66, 0.42, 0.2, 0.07];
var CURVE_PRESETS = [
  { name: "Pump", values: DEFAULT_CURVE },
  { name: "Swell", values: [0.1, 0.25, 0.48, 0.72, 0.9, 0.98, 1, 1, 1, 0.98, 0.9, 0.72, 0.48, 0.25, 0.1, 0.06] },
  { name: "Pan", values: [0.6, 0.78, 0.92, 0.99, 0.99, 0.92, 0.78, 0.6, 0.4, 0.22, 0.08, 0.01, 0.01, 0.08, 0.22, 0.4] },
  { name: "Stutter", values: [0, 0, 0, 0, 1, 1, 1, 1, 0, 0, 0, 0, 1, 1, 1, 1] }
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
    console.warn("WaveShaper Pro GUI could not read parameters", err);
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
  const clamp012 = (v) => Math.max(0, Math.min(1, Number.isFinite(v) ? v : 0));
  let curMode = Math.max(0, Math.min(3, Math.round(initial("mode"))));
  let curRate = Math.max(0, Math.min(3, Math.round(initial("rate"))));
  let curBand = Math.max(0, Math.min(3, Math.round(initial("band"))));
  const curve = [];
  for (let i = 0; i < 16; i++) curve.push(clamp012(initial("p" + i)));
  const root = studioPanel("WaveShaper Pro", ACCENT, "Tempo-synced multi-band LFO shaper with editable curve.");
  root.style.minWidth = "0";
  root.style.background = "linear-gradient(180deg, rgba(42,20,42,0.98), rgba(13,8,18,0.99))";
  root.style.borderColor = "rgba(244,114,182,0.24)";
  const readout = document.createElement("div");
  readout.style.cssText = 'display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:4px 8px;min-width:0;padding:6px 9px;border-radius:8px;border:1px solid rgba(244,114,182,0.2);background:rgba(0,0,0,0.28);font-family:"JetBrains Mono",ui-monospace,monospace;';
  const readoutMain = document.createElement("span");
  readoutMain.style.cssText = "flex:1 1 auto;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-size:9.5px;font-weight:700;color:#fce7f3;";
  const readoutRate = document.createElement("span");
  readoutRate.style.cssText = "flex:none;white-space:nowrap;font-size:9px;font-weight:700;color:#f472b6;";
  readout.append(readoutMain, readoutRate);
  root.appendChild(readout);
  const canvas = document.createElement("canvas");
  canvas.width = 520;
  canvas.height = 176;
  canvas.style.cssText = "display:block;width:100%;height:auto;border-radius:10px;border:1px solid rgba(244,114,182,0.22);background:radial-gradient(120% 120% at 50% 0%, rgba(74,22,62,0.72), rgba(10,6,14,0.97));touch-action:none;cursor:crosshair;";
  canvas.setAttribute("aria-label", "WaveShaper Pro interactive LFO curve editor");
  root.appendChild(canvas);
  const presetRow = document.createElement("div");
  presetRow.style.cssText = "display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:4px;min-width:0;";
  CURVE_PRESETS.forEach((preset) => {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.textContent = preset.name;
    btn.style.cssText = 'min-height:34px;padding:0 4px;border-radius:8px;border:1px solid rgba(255,255,255,0.1);background:rgba(255,255,255,0.04);color:#d7c6d3;font-family:"JetBrains Mono",ui-monospace,monospace;font-size:9.5px;font-weight:700;cursor:pointer;touch-action:manipulation;';
    btn.addEventListener("click", () => {
      for (let i = 0; i < 16; i++) curve[i] = clamp012(preset.values[i]);
      curveDirty = true;
    });
    presetRow.appendChild(btn);
  });
  root.appendChild(sectionLabel("Curve Shapes", "#8d98ab"));
  root.appendChild(presetRow);
  root.appendChild(sectionLabel("Target Curves", "#8d98ab"));
  const modeGrid = document.createElement("div");
  modeGrid.className = "pp-mode-grid";
  modeGrid.style.cssText = "display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:4px;min-width:0;";
  const modeButtons = [];
  const paintModes = () => {
    modeButtons.forEach((btn, idx) => {
      const on = idx === curMode;
      btn.style.borderColor = on ? ACCENT : "rgba(255,255,255,0.1)";
      btn.style.background = on ? "color-mix(in srgb, #f472b6 20%, transparent)" : "rgba(255,255,255,0.04)";
      btn.style.color = on ? "#fce7f3" : "#a996a8";
      btn.setAttribute("aria-pressed", String(on));
    });
  };
  MODE_LABELS.forEach((label, idx) => {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.textContent = label;
    btn.style.cssText = "min-height:34px;padding:0 6px;border-radius:8px;border:1px solid rgba(255,255,255,0.1);background:rgba(255,255,255,0.04);color:#a996a8;font-family:inherit;font-size:10px;font-weight:700;cursor:pointer;touch-action:manipulation;";
    btn.addEventListener("click", () => {
      curMode = idx;
      send("mode", idx);
      paintModes();
      updateReadout();
    });
    modeButtons.push(btn);
    modeGrid.appendChild(btn);
  });
  root.appendChild(modeGrid);
  const rateChooser = choiceRow("Sync Rate", RATE_LABELS, curRate, ACCENT, (index) => {
    curRate = index;
    send("rate", index);
    updateReadout();
  });
  root.appendChild(rateChooser.el);
  const bandChooser = choiceRow("Band Focus", BAND_LABELS, curBand, "#c084fc", (index) => {
    curBand = index;
    send("band", index);
    updateReadout();
  });
  root.appendChild(bandChooser.el);
  if (infos.get("tempo")) infos.get("tempo").format = (v) => `${Math.round(v)} BPM`;
  if (infos.get("depth")) infos.get("depth").format = (v) => `${Math.round(v * 100)}%`;
  if (infos.get("mix")) infos.get("mix").format = (v) => `${Math.round(v * 100)}%`;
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
  addSlider("tempo", ACCENT);
  addSlider("depth", "#c084fc");
  addSlider("mix", "#f2ede2");
  root.appendChild(grid);
  const valueOf = (id, fallback) => {
    const row = rows.get(id);
    return row && Number.isFinite(row.entry.value) ? row.entry.value : initial(id) || fallback;
  };
  const updateReadout = () => {
    const tempo = Math.max(70, Math.min(180, valueOf("tempo", 120)));
    const depth = clamp012(valueOf("depth", 0.78));
    readoutMain.textContent = `${MODE_READOUT[curMode]} \xB7 ${RATE_LABELS[curRate]} \xB7 ${Math.round(tempo)} BPM`;
    readoutMain.title = `${MODE_LABELS[curMode]} LFO at ${RATE_LABELS[curRate]}`;
    readoutRate.textContent = `${BAND_LABELS[curBand]} \xB7 ${Math.round(depth * 100)}%`;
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
    if (/^p\d+$/.test(data.id)) {
      const idx = parseInt(data.id.slice(1), 10);
      if (idx >= 0 && idx < 16 && !dragging) curve[idx] = clamp012(value);
      return;
    }
    for (const row of controls) {
      if (row.entry.info.id === data.id) row.setValue(value);
    }
    if (data.id === "mode") {
      curMode = Math.max(0, Math.min(3, Math.round(value)));
      paintModes();
      updateReadout();
    } else if (data.id === "rate") {
      curRate = Math.max(0, Math.min(3, Math.round(value)));
      rateChooser.setIndex(curRate);
      updateReadout();
    } else if (data.id === "band") {
      curBand = Math.max(0, Math.min(3, Math.round(value)));
      bandChooser.setIndex(curBand);
      updateReadout();
    } else if (data.id === "tempo" || data.id === "depth") {
      updateReadout();
    }
  };
  node.addEventListener("wam-automation", onAutomation);
  const curveAt = (phase) => {
    const x = phase * 16 - 0.5;
    let i0 = Math.floor(x);
    const fr = x - i0;
    i0 = (i0 % 16 + 16) % 16;
    const i1 = i0 + 1 & 15;
    return curve[i0] + (curve[i1] - curve[i0]) * fr;
  };
  const PAD_L = 22;
  const PAD_R = 22;
  const PAD_T = 22;
  const PAD_B = 26;
  let plotW = canvas.width - PAD_L - PAD_R;
  let plotH = canvas.height - PAD_T - PAD_B;
  let dragging = false;
  let activePoint = -1;
  let curveDirty = false;
  let raf = 0;
  let alive = true;
  let shownPhase = 0;
  const pointFromEvent = (event) => {
    const rect = canvas.getBoundingClientRect();
    if (!rect.width || !rect.height) return { idx: 0, value: curve[0] };
    const x = (event.clientX - rect.left) / rect.width * canvas.width;
    const y = (event.clientY - rect.top) / rect.height * canvas.height;
    const u = Math.max(0, Math.min(1, (x - PAD_L) / plotW));
    const v = Math.max(0, Math.min(1, 1 - (y - PAD_T) / plotH));
    const idx = Math.max(0, Math.min(15, Math.round(u * 16 - 0.5)));
    return { idx, value: v };
  };
  const paintCurveFromEvent = (event) => {
    const point = pointFromEvent(event);
    activePoint = point.idx;
    curve[point.idx] = clamp012(point.value);
    curveDirty = true;
  };
  const onPointerDown = (event) => {
    dragging = true;
    try {
      canvas.setPointerCapture(event.pointerId);
    } catch {
    }
    paintCurveFromEvent(event);
    event.preventDefault();
  };
  const onPointerMove = (event) => {
    if (!dragging) return;
    paintCurveFromEvent(event);
    event.preventDefault();
  };
  const onPointerUp = (event) => {
    if (!dragging) return;
    dragging = false;
    activePoint = -1;
    try {
      canvas.releasePointerCapture(event.pointerId);
    } catch {
    }
  };
  canvas.addEventListener("pointerdown", onPointerDown);
  canvas.addEventListener("pointermove", onPointerMove);
  canvas.addEventListener("pointerup", onPointerUp);
  canvas.addEventListener("pointercancel", onPointerUp);
  const ctx = canvas.getContext("2d");
  const draw = () => {
    if (!alive) return;
    if (curveDirty) {
      curveDirty = false;
      const payload = {};
      for (let i = 0; i < 16; i++) {
        const id = "p" + i;
        if (infos.get(id)) payload[id] = { id, value: clamp012(curve[i]), normalized: false };
      }
      if (Object.keys(payload).length > 0) {
        Promise.resolve(node.setParameterValues(payload)).catch(() => void 0);
      }
    }
    const meter = typeof node.getMeterState === "function" ? node.getMeterState() : { phase: 0 };
    const phase = Number.isFinite(meter.phase) ? meter.phase : 0;
    let diff = phase - shownPhase;
    if (diff < -0.5) diff += 1;
    else if (diff > 0.5) diff -= 1;
    shownPhase = (shownPhase + diff * 0.22 + 1) % 1;
    if (ctx) {
      const w = canvas.width;
      const h = canvas.height;
      ctx.clearRect(0, 0, w, h);
      plotW = w - PAD_L - PAD_R;
      plotH = h - PAD_T - PAD_B;
      ctx.fillStyle = "rgba(255,255,255,0.025)";
      ctx.fillRect(PAD_L, PAD_T, plotW, plotH);
      ctx.lineWidth = 1;
      for (let i = 0; i <= 4; i++) {
        const x = PAD_L + plotW * i / 4;
        ctx.strokeStyle = i === 0 || i === 4 ? "rgba(244,114,182,0.24)" : "rgba(244,114,182,0.1)";
        ctx.beginPath();
        ctx.moveTo(x, PAD_T);
        ctx.lineTo(x, PAD_T + plotH);
        ctx.stroke();
      }
      for (let i = 0; i <= 2; i++) {
        const y = PAD_T + plotH * i / 2;
        ctx.strokeStyle = i === 1 ? "rgba(255,255,255,0.12)" : "rgba(255,255,255,0.06)";
        ctx.beginPath();
        ctx.moveTo(PAD_L, y);
        ctx.lineTo(PAD_L + plotW, y);
        ctx.stroke();
      }
      ctx.beginPath();
      ctx.moveTo(PAD_L, PAD_T + plotH);
      for (let i = 0; i <= 120; i++) {
        const u = i / 120;
        ctx.lineTo(PAD_L + u * plotW, PAD_T + (1 - curveAt(u)) * plotH);
      }
      ctx.lineTo(PAD_L + plotW, PAD_T + plotH);
      ctx.closePath();
      const fill = ctx.createLinearGradient(0, PAD_T, 0, PAD_T + plotH);
      fill.addColorStop(0, "rgba(244,114,182,0.34)");
      fill.addColorStop(1, "rgba(192,132,252,0.03)");
      ctx.fillStyle = fill;
      ctx.fill();
      ctx.beginPath();
      for (let i = 0; i <= 120; i++) {
        const u = i / 120;
        const x = PAD_L + u * plotW;
        const y = PAD_T + (1 - curveAt(u)) * plotH;
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      const stroke = ctx.createLinearGradient(PAD_L, 0, PAD_L + plotW, 0);
      stroke.addColorStop(0, "#fb7185");
      stroke.addColorStop(0.5, "#f472b6");
      stroke.addColorStop(1, "#c084fc");
      ctx.strokeStyle = stroke;
      ctx.lineWidth = 2.5;
      ctx.lineJoin = "round";
      ctx.lineCap = "round";
      ctx.stroke();
      for (let i = 0; i < 16; i++) {
        const x = PAD_L + (i + 0.5) / 16 * plotW;
        const y = PAD_T + (1 - curve[i]) * plotH;
        const active = dragging && i === activePoint;
        ctx.beginPath();
        ctx.arc(x, y, active ? 5.4 : 3.8, 0, Math.PI * 2);
        ctx.fillStyle = active ? "#fce7f3" : "rgba(25,12,24,0.94)";
        ctx.fill();
        ctx.strokeStyle = active ? "#ffffff" : "#f472b6";
        ctx.lineWidth = active ? 2.2 : 1.5;
        ctx.stroke();
      }
      const px = PAD_L + shownPhase * plotW;
      const py = PAD_T + (1 - curveAt(shownPhase)) * plotH;
      ctx.strokeStyle = "rgba(255,255,255,0.42)";
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(px, PAD_T);
      ctx.lineTo(px, PAD_T + plotH);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(px, py, 5, 0, Math.PI * 2);
      ctx.fillStyle = "#fff7fb";
      ctx.fill();
      ctx.strokeStyle = ACCENT;
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.font = '700 9px "JetBrains Mono", ui-monospace, monospace';
      ctx.textBaseline = "top";
      ctx.fillStyle = "#f9a8d4";
      ctx.textAlign = "left";
      ctx.fillText(`LFO \xB7 ${RATE_LABELS[curRate]}`, PAD_L, 6);
      ctx.fillStyle = "#fce7f3";
      ctx.textAlign = "right";
      ctx.fillText(MODE_LABELS[curMode].toUpperCase(), w - PAD_R, 6);
      ctx.fillStyle = "rgba(216,180,208,0.82)";
      ctx.textAlign = "left";
      ctx.textBaseline = "bottom";
      ctx.fillText("DRAG POINTS TO SHAPE", PAD_L, h - 6);
      ctx.textAlign = "right";
      ctx.fillText(`PHASE ${Math.round(shownPhase * 100)}%`, w - PAD_R, h - 6);
    }
    raf = requestAnimationFrame(draw);
  };
  raf = requestAnimationFrame(draw);
  root.disconnectGui = () => {
    alive = false;
    cancelAnimationFrame(raf);
    node.removeEventListener("wam-automation", onAutomation);
    canvas.removeEventListener("pointerdown", onPointerDown);
    canvas.removeEventListener("pointermove", onPointerMove);
    canvas.removeEventListener("pointerup", onPointerUp);
    canvas.removeEventListener("pointercancel", onPointerUp);
  };
  return root;
}
export {
  createGui
};
