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
function tabbedPanel(title, accent, tagline, tabs) {
  const root = studioPanel(title, accent, tagline);
  root.style.minWidth = "0";
  const bar = document.createElement("div");
  bar.setAttribute("role", "tablist");
  bar.style.cssText = "display:flex;flex-wrap:wrap;gap:4px;min-width:0;";
  const body = document.createElement("div");
  body.style.cssText = "display:flex;flex-direction:column;gap:7px;min-width:0;";
  const buttons = [];
  const pages = [];
  let current = 0;
  const activate = (index) => {
    if (index < 0 || index >= tabs.length) return;
    current = index;
    buttons.forEach((btn, i) => {
      const on = i === index;
      btn.style.borderColor = on ? accent : "rgba(255,255,255,0.1)";
      btn.style.background = on ? `color-mix(in srgb, ${accent} 24%, transparent)` : "rgba(255,255,255,0.04)";
      btn.style.color = on ? "#fff" : "#aab4c5";
      btn.setAttribute("aria-selected", String(on));
      btn.tabIndex = on ? 0 : -1;
    });
    pages.forEach((page, i) => {
      if (page) page.style.display = i === index ? "flex" : "none";
    });
  };
  tabs.forEach((label, index) => {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.setAttribute("role", "tab");
    btn.textContent = label;
    btn.style.cssText = [
      "flex:1 1 44px",
      "min-width:44px",
      "min-height:30px",
      "padding:0 7px",
      "border-radius:8px",
      "border:1px solid rgba(255,255,255,0.1)",
      "background:rgba(255,255,255,0.04)",
      "color:#aab4c5",
      "font-family:inherit",
      "font-size:9.5px",
      "font-weight:700",
      "letter-spacing:0.04em",
      "cursor:pointer",
      "touch-action:manipulation",
      "white-space:nowrap"
    ].join(";");
    btn.addEventListener("click", () => activate(index));
    bar.appendChild(btn);
    buttons.push(btn);
  });
  root.append(bar, body);
  activate(0);
  return {
    root,
    addTab(index, el) {
      const wrap = document.createElement("div");
      wrap.style.cssText = "display:none;flex-direction:column;gap:7px;min-width:0;";
      if (el) wrap.appendChild(el);
      pages[index] = wrap;
      body.appendChild(wrap);
      activate(current);
      return wrap;
    },
    activate
  };
}

// plugins-src/vital-spectral-gui.js
var ACCENT = "#5ce1b9";
async function createGui(plugin) {
  const node = plugin.audioNode;
  let infoMap = {};
  let values = {};
  try {
    const [rawInfo, rawValues] = await Promise.all([node.getParameterInfo(), node.getParameterValues(false)]);
    infoMap = rawInfo || {};
    values = rawValues || {};
  } catch (err) {
    console.warn("VitalSpectral GUI could not read parameters", err);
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
  const send = (id, value) => {
    const info = infos.get(id);
    if (!info) return;
    Promise.resolve(node.setParameterValues({ [id]: { id, value, normalized: false } })).catch(() => void 0);
  };
  const ui = tabbedPanel("VitalSpectral", ACCENT, "Spectral warp \xB7 unison spread \xB7 dual filters \xB7 mod matrix", ["OSC", "WARP", "FILTER", "MOD", "ENV"]);
  const fmtHz = (v) => v >= 1e3 ? `${(v / 1e3).toFixed(2)} kHz` : `${Math.round(v)} Hz`;
  const fmtPct = (v) => `${Math.round(v * 100)}%`;
  const fmtTime = (v) => `${Math.round(v * 1e3)} ms`;
  const grid = () => {
    const d = document.createElement("div");
    d.style.cssText = "display:grid;grid-template-columns:repeat(auto-fit,minmax(128px,1fr));gap:5px 8px;align-items:start;min-width:0;";
    return d;
  };
  const addSlider = (parent, id, accent, format) => {
    const info = infos.get(id);
    if (!info) return null;
    if (format) info.format = format;
    const row = sliderRow(node, info, initial(id), accent, { grow: true });
    parent.appendChild(row.el);
    return row;
  };
  const addChoice = (parent, id, label, accent) => {
    const info = infos.get(id);
    if (!info || !Array.isArray(info.choices)) return null;
    const row = choiceRow(label || info.label, info.choices, Math.round(initial(id)), accent, (index) => send(id, index));
    parent.appendChild(row.el);
    return row;
  };
  const osc = grid();
  addSlider(osc, "osc1Pos", ACCENT, fmtPct);
  addSlider(osc, "osc1Level", ACCENT, fmtPct);
  addChoice(osc, "osc1Oct", "Osc 1 Octave", ACCENT);
  addSlider(osc, "osc2Pos", "#a78bfa", fmtPct);
  addSlider(osc, "osc2Level", "#a78bfa", fmtPct);
  addChoice(osc, "osc2Oct", "Osc 2 Octave", "#a78bfa");
  addSlider(osc, "uniDetune", "#f472b6", (v) => `${Math.round(v * 50)} ct`);
  addSlider(osc, "uniSpread", "#f472b6", fmtPct);
  addSlider(osc, "master", "#f2ede2", fmtPct);
  ui.addTab(0, osc);
  const warp = document.createElement("div");
  warp.style.cssText = "display:flex;flex-direction:column;gap:6px;min-width:0;";
  const warpBlock = (title, oscN, color) => {
    const label = document.createElement("div");
    label.style.cssText = `font-size:9px;font-weight:700;letter-spacing:0.1em;text-transform:uppercase;color:${color};`;
    label.textContent = title;
    const g = grid();
    addChoice(g, `osc${oscN}Warp`, "Warp Mode", color);
    addSlider(g, `osc${oscN}WarpAmt`, color, fmtPct);
    addSlider(g, `osc${oscN}Pos`, color, fmtPct);
    warp.append(label, g);
  };
  warpBlock("Oscillator 1 Spectral Warp", 1, ACCENT);
  warpBlock("Oscillator 2 Spectral Warp", 2, "#a78bfa");
  ui.addTab(1, warp);
  const filt = grid();
  addChoice(filt, "f1Type", "Filter 1 Type", "#22d3ee");
  addSlider(filt, "f1Cutoff", "#22d3ee", fmtHz);
  addSlider(filt, "f1Res", "#22d3ee", fmtPct);
  addChoice(filt, "f2Type", "Filter 2 Type", "#fbbf24");
  addSlider(filt, "f2Cutoff", "#fbbf24", fmtHz);
  addSlider(filt, "f2Res", "#fbbf24", fmtPct);
  addChoice(filt, "filterRoute", "Routing", "#f2ede2");
  addSlider(filt, "filterMix", "#f2ede2", fmtPct);
  ui.addTab(2, filt);
  const mod = document.createElement("div");
  mod.style.cssText = "display:flex;flex-direction:column;gap:6px;min-width:0;";
  const lfoLabel = document.createElement("div");
  lfoLabel.style.cssText = "font-size:9px;font-weight:700;letter-spacing:0.1em;text-transform:uppercase;color:#f472b6;";
  lfoLabel.textContent = "LFO 1 & 2";
  const lfoGrid = grid();
  addChoice(lfoGrid, "lfo1Shape", "LFO 1 Shape", "#f472b6");
  addChoice(lfoGrid, "lfo1Rate", "LFO 1 Rate", "#f472b6");
  addChoice(lfoGrid, "lfo2Shape", "LFO 2 Shape", "#f472b6");
  addChoice(lfoGrid, "lfo2Rate", "LFO 2 Rate", "#f472b6");
  addSlider(lfoGrid, "bpm", "#5ce1b9", (v) => `${Math.round(v)} BPM`);
  mod.append(lfoLabel, lfoGrid);
  [1, 2].forEach((m) => {
    const label = document.createElement("div");
    label.style.cssText = "font-size:9px;font-weight:700;letter-spacing:0.1em;text-transform:uppercase;color:#a78bfa;";
    label.textContent = `Modulation Route ${m}`;
    const g = grid();
    addChoice(g, `mod${m}Source`, "Source", "#a78bfa");
    addChoice(g, `mod${m}Target`, "Target", "#a78bfa");
    addSlider(g, `mod${m}Amount`, "#a78bfa", (v) => `${v >= 0 ? "+" : ""}${Math.round(v * 100)}%`);
    mod.append(label, g);
  });
  ui.addTab(3, mod);
  const envWrap = document.createElement("div");
  envWrap.style.cssText = "display:flex;flex-direction:column;gap:6px;min-width:0;";
  const envGroups = [
    ["Amp Envelope", "ampA", "ampD", "ampS", "ampR", "#5ce1b9"],
    ["Mod Envelope 2", "env2A", "env2D", "env2S", "env2R", "#a78bfa"],
    ["Mod Envelope 3", "env3A", "env3D", "env3S", "env3R", "#fbbf24"]
  ];
  envGroups.forEach(([title, a, d, s, r, color]) => {
    const label = document.createElement("div");
    label.style.cssText = `font-size:9px;font-weight:700;letter-spacing:0.1em;text-transform:uppercase;color:${color};`;
    label.textContent = title;
    const g = grid();
    addSlider(g, a, color, fmtTime);
    addSlider(g, d, color, fmtTime);
    addSlider(g, s, color, fmtPct);
    addSlider(g, r, color, fmtTime);
    envWrap.append(label, g);
  });
  ui.addTab(4, envWrap);
  const root = ui.root;
  root.disconnectGui = () => void 0;
  return root;
}
export {
  createGui
};
