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

// plugins-src/pigment-grain-gui.js
var ACCENT = "#38bdf8";
async function createGui(plugin) {
  const node = plugin.audioNode;
  let infoMap = {};
  let values = {};
  try {
    const [rawInfo, rawValues] = await Promise.all([node.getParameterInfo(), node.getParameterValues(false)]);
    infoMap = rawInfo || {};
    values = rawValues || {};
  } catch (err) {
    console.warn("PigmentGrain GUI could not read parameters", err);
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
  const ui = tabbedPanel("PigmentGrain", ACCENT, "Wavetable + granular sample cloud \xB7 sub oscillator \xB7 dual filters", ["ENGINE", "GRAIN", "SAMPLE", "FILTER", "SUB", "ENV"]);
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
  const engine = grid();
  addChoice(engine, "engine", "Engine", ACCENT);
  addChoice(engine, "wtWave", "Wavetable Wave", ACCENT);
  addSlider(engine, "wtPos", ACCENT, fmtPct);
  addSlider(engine, "wtLevel", ACCENT, fmtPct);
  addSlider(engine, "wtDetune", ACCENT, (v) => `${Math.round(v)} ct`);
  addSlider(engine, "master", "#f2ede2", fmtPct);
  ui.addTab(0, engine);
  const grain = grid();
  addSlider(grain, "grainLevel", "#f472b6", fmtPct);
  addSlider(grain, "grainSize", "#f472b6", (v) => `${Math.round(v)} ms`);
  addSlider(grain, "density", "#f472b6", (v) => `${v.toFixed(1)} /s`);
  addSlider(grain, "position", "#f472b6", fmtPct);
  addSlider(grain, "spray", "#f472b6", fmtPct);
  addSlider(grain, "grainPitch", "#f472b6", (v) => `${v >= 0 ? "+" : ""}${Math.round(v)} st`);
  addSlider(grain, "grainSpread", "#f472b6", fmtPct);
  ui.addTab(1, grain);
  const sampleWrap = document.createElement("div");
  sampleWrap.style.cssText = "display:flex;flex-direction:column;gap:6px;min-width:0;";
  const sampleReadout = document.createElement("div");
  sampleReadout.style.cssText = "min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-size:10px;color:#aab4c5;";
  sampleReadout.textContent = `Loaded: ${initial("sampleSource") === 1 ? "Custom sample" : "Stock"} \xB7 press a key in the Piano Roll to audition`;
  const sampleFile = document.createElement("input");
  sampleFile.type = "file";
  sampleFile.accept = "audio/*";
  sampleFile.style.display = "none";
  const loadBtn = document.createElement("button");
  loadBtn.type = "button";
  loadBtn.textContent = "Load Custom Sample";
  loadBtn.style.cssText = "min-height:34px;padding:0 12px;border-radius:9px;border:1px solid rgba(56,189,248,0.5);background:rgba(56,189,248,0.14);color:#e0f2fe;font-family:inherit;font-size:11px;font-weight:700;cursor:pointer;touch-action:manipulation;";
  loadBtn.addEventListener("click", () => sampleFile.click());
  sampleFile.addEventListener("change", async () => {
    const file = sampleFile.files && sampleFile.files[0];
    sampleFile.value = "";
    if (!file) return;
    try {
      const buffer = await plugin.audioContext.decodeAudioData(await file.arrayBuffer());
      const maxLen = Math.min(buffer.length, Math.floor(buffer.sampleRate * 4));
      const mono = new Float32Array(maxLen);
      for (let ch = 0; ch < buffer.numberOfChannels; ch++) {
        const src = buffer.getChannelData(ch);
        for (let i = 0; i < maxLen; i++) mono[i] += src[i] / buffer.numberOfChannels;
      }
      let peak = 0;
      for (let i = 0; i < maxLen; i++) peak = Math.max(peak, Math.abs(mono[i]));
      const gain = peak > 1e-4 ? 0.9 / peak : 1;
      for (let i = 0; i < maxLen; i++) mono[i] *= gain;
      node.port.postMessage({ ppSample: { data: mono, sampleRate: buffer.sampleRate, name: file.name } });
      send("sampleSource", 1);
      if (sampleChoice) sampleChoice.setIndex(1);
      sampleReadout.textContent = `Loaded: ${file.name} \xB7 ${(maxLen / buffer.sampleRate).toFixed(1)} s`;
    } catch (err) {
      console.warn("PigmentGrain sample decode failed", err);
      sampleReadout.textContent = "Could not decode that audio file.";
    }
  });
  const sampleChoice = addChoice(sampleWrap, "sampleSource", "Sample Source", ACCENT);
  addChoice(sampleWrap, "stockBank", "Stock Sample Bank", ACCENT);
  sampleWrap.append(sampleReadout, loadBtn, sampleFile);
  ui.addTab(2, sampleWrap);
  const filt = grid();
  addChoice(filt, "f1Type", "Filter 1 Type", "#5ce1b9");
  addSlider(filt, "f1Cutoff", "#5ce1b9", fmtHz);
  addSlider(filt, "f1Res", "#5ce1b9", fmtPct);
  addChoice(filt, "f2Type", "Filter 2 Type", "#fbbf24");
  addSlider(filt, "f2Cutoff", "#fbbf24", fmtHz);
  addSlider(filt, "f2Res", "#fbbf24", fmtPct);
  addChoice(filt, "filterRoute", "Routing", "#f2ede2");
  addSlider(filt, "filterMix", "#f2ede2", fmtPct);
  ui.addTab(3, filt);
  const sub = grid();
  addSlider(sub, "subLevel", "#a78bfa", fmtPct);
  addChoice(sub, "subWave", "Sub Wave", "#a78bfa");
  addChoice(sub, "subOct", "Sub Octave", "#a78bfa");
  ui.addTab(4, sub);
  const envWrap = document.createElement("div");
  envWrap.style.cssText = "display:flex;flex-direction:column;gap:6px;min-width:0;";
  const envGroups = [
    ["Amp Envelope", "ampA", "ampD", "ampS", "ampR", ACCENT],
    ["Filter Envelope", "modA", "modD", "modS", "modR", "#5ce1b9"]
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
  addSlider(envWrap, "envAmt", "#5ce1b9", fmtPct);
  ui.addTab(5, envWrap);
  const root = ui.root;
  root.disconnectGui = () => void 0;
  return root;
}
export {
  createGui
};
