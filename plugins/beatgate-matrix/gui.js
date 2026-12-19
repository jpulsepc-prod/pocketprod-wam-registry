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

// plugins-src/beatgate-matrix-gui.js
var ACCENT = "#fb923c";
var TAU = 6.283185307179586;
var CURVE_LABELS = ["Ramp", "Swell", "Bounce", "Turntable"];
var PRESETS = [
  { name: "1/2 Gate", gates: [1, 1, 0, 0, 1, 1, 0, 0, 1, 1, 0, 0, 1, 1, 0, 0], reverse: 0, scratch: 0, curve: 0 },
  { name: "Trance Gate", gates: [1, 0, 1, 1, 0, 1, 0, 1, 1, 0, 1, 0, 1, 1, 0, 1], reverse: 0, scratch: 0, curve: 0 },
  { name: "Reverse", gates: [1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1], reverse: 1, scratch: 0, curve: 0 },
  { name: "Turntable", gates: [1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1], reverse: 0, scratch: 1, curve: 3 }
];
var guiWarpCurve = (u, curve, scratch) => {
  const s = Math.max(0, Math.min(1, scratch));
  if (s <= 1e-4) return u;
  if (curve === 0) return Math.pow(u, 1 + 2.2 * s);
  if (curve === 1) return 1 - Math.pow(1 - u, 1 + 2.2 * s);
  if (curve === 2) return Math.max(0, Math.min(1, u + 0.35 * s * Math.sin(TAU * u)));
  return Math.max(0, Math.min(1, u + 0.28 * s * Math.sin(TAU * 2 * u)));
};
async function createGui(plugin) {
  const node = plugin.audioNode;
  let infoMap = {};
  let values = {};
  try {
    const [rawInfo, rawValues] = await Promise.all([node.getParameterInfo(), node.getParameterValues(false)]);
    infoMap = rawInfo || {};
    values = rawValues || {};
  } catch (err) {
    console.warn("BeatGate Matrix GUI could not read parameters", err);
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
  const sendMany = (patch) => {
    const payload = {};
    for (const [id, value] of Object.entries(patch)) {
      if (!infos.get(id) || !Number.isFinite(value)) continue;
      payload[id] = { id, value, normalized: false };
    }
    if (Object.keys(payload).length === 0) return;
    Promise.resolve(node.setParameterValues(payload)).catch(() => void 0);
  };
  const send = (id, value) => sendMany({ [id]: value });
  let gates = Array.from({ length: 16 }, (_, i) => initial(`g${i}`) >= 0.5 ? 1 : 0);
  let curCurve = Math.max(0, Math.min(3, Math.round(initial("curve"))));
  let activePreset = 0;
  const root = studioPanel("BeatGate Matrix", ACCENT, "Tempo-synced 16-step gate, reverse buffer and scratch curves.");
  root.style.minWidth = "0";
  root.style.background = "linear-gradient(180deg, rgba(38,25,18,0.98), rgba(13,10,9,0.99))";
  root.style.borderColor = "rgba(251,146,60,0.24)";
  const readout = document.createElement("div");
  readout.style.cssText = 'display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:4px 8px;min-width:0;padding:6px 9px;border-radius:8px;border:1px solid rgba(251,146,60,0.2);background:rgba(0,0,0,0.3);font-family:"JetBrains Mono",ui-monospace,monospace;';
  const readoutMain = document.createElement("span");
  readoutMain.style.cssText = "flex:1 1 auto;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-size:9.5px;font-weight:700;color:#fff1e6;";
  const statePill = document.createElement("span");
  statePill.style.cssText = "flex:none;white-space:nowrap;font-size:8px;font-weight:700;letter-spacing:0.1em;padding:2px 6px;border-radius:5px;border:1px solid rgba(251,146,60,0.4);background:rgba(251,146,60,0.12);color:#fdba74;";
  readout.append(readoutMain, statePill);
  root.appendChild(readout);
  const canvas = document.createElement("canvas");
  canvas.width = 520;
  canvas.height = 140;
  canvas.style.cssText = "display:block;width:100%;height:auto;border-radius:10px;border:1px solid rgba(251,146,60,0.18);background:radial-gradient(120% 120% at 50% 0%, rgba(74,32,10,0.55), rgba(9,7,6,0.96));";
  canvas.setAttribute("aria-label", "BeatGate scratch pitch-envelope visualizer");
  root.appendChild(canvas);
  root.appendChild(sectionLabel("Patterns", "#a99b8d"));
  const presetRow = document.createElement("div");
  presetRow.style.cssText = "display:flex;flex-wrap:wrap;gap:5px;min-width:0;";
  const presetButtons = [];
  const paintPresets = () => {
    presetButtons.forEach((btn, idx) => {
      const on = idx === activePreset;
      btn.style.borderColor = on ? ACCENT : "rgba(255,255,255,0.1)";
      btn.style.background = on ? "rgba(251,146,60,0.18)" : "rgba(255,255,255,0.04)";
      btn.style.color = on ? "#fff7ed" : "#b8aa9c";
      btn.setAttribute("aria-pressed", String(on));
    });
  };
  PRESETS.forEach((preset, index) => {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.textContent = preset.name;
    btn.style.cssText = "flex:1 1 100px;min-width:0;min-height:36px;padding:0 8px;border-radius:8px;border:1px solid rgba(255,255,255,0.1);background:rgba(255,255,255,0.04);color:#b8aa9c;font-family:inherit;font-size:10px;font-weight:700;cursor:pointer;touch-action:manipulation;white-space:nowrap;";
    btn.addEventListener("click", () => {
      activePreset = index;
      gates = [...preset.gates];
      curCurve = preset.curve;
      curveChooser.setIndex(curCurve);
      const patch = { reverse: preset.reverse, scratch: preset.scratch, curve: preset.curve };
      for (let i = 0; i < 16; i++) patch[`g${i}`] = gates[i];
      sendMany(patch);
      paintPresets();
      paintGates();
      updateReadout();
    });
    presetButtons.push(btn);
    presetRow.appendChild(btn);
  });
  root.appendChild(presetRow);
  root.appendChild(sectionLabel("Volume Gate \xB7 16 Steps", "#a99b8d"));
  const gateGrid = document.createElement("div");
  gateGrid.className = "pp-beatgate-grid";
  gateGrid.style.cssText = "display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:5px;min-width:0;";
  const gateButtons = [];
  const paintGates = () => {
    gateButtons.forEach((btn, idx) => {
      const on = gates[idx] === 1;
      btn.style.borderColor = on ? "rgba(251,146,60,0.75)" : "rgba(255,255,255,0.1)";
      btn.style.background = on ? "rgba(251,146,60,0.2)" : "rgba(255,255,255,0.03)";
      btn.style.color = on ? "#fff7ed" : "#7d7368";
      btn.setAttribute("aria-pressed", String(on));
      btn.setAttribute("aria-label", `Step ${idx + 1} ${on ? "open" : "closed"}`);
    });
  };
  for (let i = 0; i < 16; i++) {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.style.cssText = 'position:relative;display:flex;align-items:center;justify-content:center;min-height:38px;padding:0;border-radius:8px;border:1px solid rgba(255,255,255,0.1);background:rgba(255,255,255,0.03);font-family:"JetBrains Mono",ui-monospace,monospace;font-size:11px;font-weight:700;cursor:pointer;touch-action:manipulation;';
    const num = document.createElement("span");
    num.textContent = String(i + 1);
    const dot = document.createElement("span");
    dot.style.cssText = "position:absolute;bottom:5px;width:14px;height:2px;border-radius:2px;background:currentColor;opacity:0.7;";
    btn.append(num, dot);
    btn.addEventListener("click", () => {
      gates[i] = gates[i] ? 0 : 1;
      activePreset = -1;
      send(`g${i}`, gates[i]);
      paintGates();
      paintPresets();
    });
    gateButtons.push(btn);
    gateGrid.appendChild(btn);
  }
  root.appendChild(gateGrid);
  const curveChooser = choiceRow("Pitch Envelope Curve", CURVE_LABELS, curCurve, ACCENT, (index) => {
    curCurve = index;
    activePreset = -1;
    send("curve", index);
    paintPresets();
    updateReadout();
  });
  if (infos.get("tempo")) infos.get("tempo").format = (v) => `${Math.round(v)} BPM`;
  if (infos.get("reverse")) infos.get("reverse").format = (v) => `${Math.round(v * 100)}%`;
  if (infos.get("scratch")) infos.get("scratch").format = (v) => `${Math.round(v * 100)}%`;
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
  addSlider("reverse", "#f472b6");
  addSlider("scratch", "#a78bfa");
  root.appendChild(curveChooser.el);
  root.appendChild(grid);
  paintPresets();
  paintGates();
  const valueOf = (id, fallback) => {
    const row = rows.get(id);
    return row && Number.isFinite(row.entry.value) ? row.entry.value : initial(id) || fallback;
  };
  const updateReadout = () => {
    const tempo = Math.max(70, Math.min(180, valueOf("tempo", 120)));
    const reverse = valueOf("reverse", 0);
    const scratch = valueOf("scratch", 0);
    readoutMain.textContent = `16TH GRID \xB7 ${Math.round(tempo)} BPM \xB7 ${CURVE_LABELS[curCurve]}`;
    readoutMain.title = `Tempo ${Math.round(tempo)} BPM \xB7 Step matrix 16 steps`;
    const mode = reverse > 0.5 ? "REVERSE" : scratch > 0.05 ? "SCRATCH" : "GATE";
    statePill.textContent = mode;
    statePill.style.color = mode === "REVERSE" ? "#f9a8d4" : mode === "SCRATCH" ? "#c4b5fd" : "#fdba74";
    statePill.style.borderColor = mode === "REVERSE" ? "rgba(244,114,182,0.5)" : mode === "SCRATCH" ? "rgba(167,139,250,0.5)" : "rgba(251,146,60,0.4)";
    statePill.style.background = mode === "REVERSE" ? "rgba(244,114,182,0.12)" : mode === "SCRATCH" ? "rgba(167,139,250,0.12)" : "rgba(251,146,60,0.12)";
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
    if (/^g\d+$/.test(data.id)) {
      const idx = parseInt(data.id.slice(1), 10);
      if (idx >= 0 && idx < 16) {
        gates[idx] = value >= 0.5 ? 1 : 0;
        paintGates();
      }
    } else if (data.id === "curve") {
      curCurve = Math.max(0, Math.min(3, Math.round(value)));
      curveChooser.setIndex(curCurve);
    }
    if (data.id === "tempo" || data.id === "reverse" || data.id === "scratch" || data.id === "curve") updateReadout();
  };
  node.addEventListener("wam-automation", onAutomation);
  const ctx = canvas.getContext("2d");
  let raf = 0;
  let alive = true;
  let shownPhase = 0;
  let lastStep = -1;
  let highlightEl = null;
  const paintStepHighlight = (step) => {
    if (highlightEl) {
      highlightEl.style.boxShadow = "";
      highlightEl.style.outline = "";
    }
    highlightEl = gateButtons[step] || null;
    if (highlightEl) {
      highlightEl.style.outline = "2px solid rgba(255,255,255,0.7)";
      highlightEl.style.outlineOffset = "-2px";
    }
  };
  const draw = () => {
    if (!alive) return;
    const meter = typeof node.getMeterState === "function" ? node.getMeterState() : { step: 0, phase: 0, gateEnv: 0, reverse: 0, scratch: 0, curve: 0 };
    const step = Number.isFinite(meter.step) ? (Math.round(meter.step) % 16 + 16) % 16 : 0;
    const phase = Number.isFinite(meter.phase) ? Math.max(0, Math.min(1, meter.phase)) : 0;
    if (step !== lastStep) {
      lastStep = step;
      paintStepHighlight(step);
      updateReadout();
    }
    shownPhase += (phase - shownPhase) * 0.25;
    if (ctx) {
      const w = canvas.width;
      const h = canvas.height;
      ctx.clearRect(0, 0, w, h);
      const padL = 22;
      const padR = 22;
      const padT = 18;
      const padB = 24;
      const plotW = w - padL - padR;
      const plotH = h - padT - padB;
      ctx.fillStyle = "rgba(255,255,255,0.025)";
      ctx.fillRect(padL, padT, plotW, plotH);
      ctx.strokeStyle = "rgba(251,146,60,0.1)";
      ctx.lineWidth = 1;
      for (let i = 0; i <= 4; i++) {
        const x = padL + plotW * i / 4;
        ctx.beginPath();
        ctx.moveTo(x, padT);
        ctx.lineTo(x, padT + plotH);
        ctx.stroke();
      }
      for (let i = 0; i <= 2; i++) {
        const y = padT + plotH * i / 2;
        ctx.beginPath();
        ctx.moveTo(padL, y);
        ctx.lineTo(padL + plotW, y);
        ctx.stroke();
      }
      const scratch = valueOf("scratch", 0);
      const reverse = valueOf("reverse", 0);
      const curve = curCurve;
      ctx.beginPath();
      for (let i = 0; i <= 120; i++) {
        const u = i / 120;
        const wCurve = guiWarpCurve(u, curve, scratch);
        const v = reverse > 0.5 ? 1 - wCurve : wCurve;
        const x = padL + u * plotW;
        const y = padT + (1 - v) * plotH;
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      const grad = ctx.createLinearGradient(padL, 0, padL + plotW, 0);
      grad.addColorStop(0, "#fb923c");
      grad.addColorStop(0.5, "#f472b6");
      grad.addColorStop(1, "#a78bfa");
      ctx.strokeStyle = grad;
      ctx.lineWidth = 2.4;
      ctx.lineJoin = "round";
      ctx.lineCap = "round";
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(padL, padT + plotH);
      ctx.lineTo(padL + plotW, padT);
      ctx.strokeStyle = "rgba(255,255,255,0.12)";
      ctx.lineWidth = 1;
      ctx.setLineDash([4, 5]);
      ctx.stroke();
      ctx.setLineDash([]);
      const wNow = guiWarpCurve(shownPhase, curve, scratch);
      const vNow = reverse > 0.5 ? 1 - wNow : wNow;
      const mx = padL + shownPhase * plotW;
      const my = padT + (1 - vNow) * plotH;
      ctx.strokeStyle = "rgba(255,255,255,0.25)";
      ctx.beginPath();
      ctx.moveTo(mx, padT);
      ctx.lineTo(mx, padT + plotH);
      ctx.stroke();
      ctx.fillStyle = "#fff7ed";
      ctx.beginPath();
      ctx.arc(mx, my, 4.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = "#fb923c";
      ctx.lineWidth = 2;
      ctx.stroke();
      const gateEnv = Math.max(0, Math.min(1, Number(meter.gateEnv) || 0));
      ctx.fillStyle = "rgba(255,255,255,0.07)";
      ctx.fillRect(padL, padT + plotH + 7, plotW, 4);
      ctx.fillStyle = gateEnv > 0.05 ? "#fb923c" : "rgba(255,255,255,0.16)";
      ctx.fillRect(padL, padT + plotH + 7, plotW * gateEnv, 4);
      ctx.font = '700 9px "JetBrains Mono", ui-monospace, monospace';
      ctx.fillStyle = "#fdba74";
      ctx.textAlign = "left";
      ctx.textBaseline = "top";
      ctx.fillText(`ENV ${CURVE_LABELS[curve].toUpperCase()}`, padL, 4);
      ctx.fillStyle = reverse > 0.5 ? "#f9a8d4" : "rgba(168,155,141,0.85)";
      ctx.textAlign = "right";
      ctx.fillText(reverse > 0.5 ? "\u25C0 REVERSE" : "FORWARD \u25B6", w - padR, 4);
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
