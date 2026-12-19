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

// plugins-src/unison-gui.js
var ACCENT = "#a78bfa";
var NOTE_NAMES = ["C", "C#", "D", "D#", "E", "F", "F#", "G", "G#", "A", "A#", "B"];
var noteName = (midi) => `${NOTE_NAMES[(Math.round(midi) % 12 + 12) % 12]}${Math.floor(Math.round(midi) / 12) - 1}`;
async function createGui(plugin) {
  const node = plugin.audioNode;
  let infoMap = {};
  let values = {};
  try {
    const [rawInfo, rawValues] = await Promise.all([node.getParameterInfo(), node.getParameterValues(false)]);
    infoMap = rawInfo || {};
    values = rawValues || {};
  } catch (err) {
    console.warn("Unison GUI could not read parameters", err);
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
  const root = studioPanel("Unison Synth", ACCENT, "7-voice unison + sub. Input audio opens the envelope.");
  root.style.minWidth = "0";
  const oscInfo = infos.get("osc");
  let waveChooser = null;
  if (oscInfo && Array.isArray(oscInfo.choices) && oscInfo.choices.length > 0) {
    waveChooser = choiceRow("Wave", oscInfo.choices, Math.round(initial("osc")), ACCENT, (index) => send("osc", index));
    root.appendChild(waveChooser.el);
  }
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
  addSlider("cutoff", ACCENT, (v) => v >= 1e3 ? `${(v / 1e3).toFixed(2)} kHz` : `${Math.round(v)} Hz`);
  addSlider("resonance");
  addSlider("detune", ACCENT, (v) => `${Math.round(v * 50)} ct`);
  addSlider("spread", ACCENT, (v) => `${Math.round(v * 100)}%`);
  addSlider("sub", ACCENT, (v) => `${Math.round(v * 100)}%`);
  addSlider("mix", ACCENT, (v) => `${Math.round(v * 100)}%`);
  addSlider("note", ACCENT, noteName);
  root.appendChild(grid);
  const envLabel = document.createElement("div");
  envLabel.style.cssText = "margin-top:2px;font-size:9px;font-weight:700;letter-spacing:0.12em;text-transform:uppercase;color:#8d98ab;";
  envLabel.textContent = "Amp / Filter Envelope";
  root.appendChild(envLabel);
  const envGrid = document.createElement("div");
  envGrid.style.cssText = "display:grid;grid-template-columns:repeat(auto-fit,minmax(118px,1fr));gap:5px 8px;align-items:start;min-width:0;";
  const addEnv = (id, format) => {
    const info = infos.get(id);
    if (!info) return;
    if (format) info.format = format;
    const row = sliderRow(node, info, initial(id), "#5ce1b9", { grow: true });
    controls.push(row);
    envGrid.appendChild(row.el);
  };
  addEnv("attack", (v) => `${v < 1 ? Math.round(v * 1e3) + " ms" : v.toFixed(2) + " s"}`);
  addEnv("decay", (v) => `${v < 1 ? Math.round(v * 1e3) + " ms" : v.toFixed(2) + " s"}`);
  addEnv("sustain", (v) => `${Math.round(v * 100)}%`);
  addEnv("release", (v) => `${v < 1 ? Math.round(v * 1e3) + " ms" : v.toFixed(2) + " s"}`);
  root.appendChild(envGrid);
  const filterInfo = infos.get("filterMode");
  if (filterInfo && Array.isArray(filterInfo.choices) && filterInfo.choices.length > 0) {
    const chooser = choiceRow("Filter Type", filterInfo.choices, Math.round(initial("filterMode")), ACCENT, (index) => send("filterMode", index));
    root.appendChild(chooser.el);
  }
  const lfoWrap = document.createElement("div");
  lfoWrap.style.cssText = "display:grid;grid-template-columns:repeat(auto-fit,minmax(118px,1fr));gap:5px 8px;align-items:end;min-width:0;";
  const lfoRateInfo = infos.get("lfoRate");
  if (lfoRateInfo) {
    lfoRateInfo.format = (v) => `${v.toFixed(2)} Hz`;
    const row = sliderRow(node, lfoRateInfo, initial("lfoRate"), "#fbbf24", { grow: true });
    controls.push(row);
    lfoWrap.appendChild(row.el);
  }
  const lfoDepthInfo = infos.get("lfoDepth");
  if (lfoDepthInfo) {
    lfoDepthInfo.format = (v) => `${Math.round(v * 100)}%`;
    const row = sliderRow(node, lfoDepthInfo, initial("lfoDepth"), "#fbbf24", { grow: true });
    controls.push(row);
    lfoWrap.appendChild(row.el);
  }
  root.appendChild(lfoWrap);
  const targetInfo = infos.get("lfoTarget");
  let targetChooser = null;
  if (targetInfo && Array.isArray(targetInfo.choices) && targetInfo.choices.length > 0) {
    targetChooser = choiceRow("LFO Target", targetInfo.choices, Math.round(initial("lfoTarget")), "#fbbf24", (index) => send("lfoTarget", index));
    root.appendChild(targetChooser.el);
  }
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
    if (waveChooser && data.id === "osc") waveChooser.setIndex(Math.round(value));
    if (targetChooser && data.id === "lfoTarget") targetChooser.setIndex(Math.round(value));
  };
  node.addEventListener("wam-automation", onAutomation);
  root.disconnectGui = () => {
    node.removeEventListener("wam-automation", onAutomation);
  };
  return root;
}
export {
  createGui
};
