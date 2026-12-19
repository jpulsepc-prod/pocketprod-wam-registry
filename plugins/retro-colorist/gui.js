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

// plugins-src/retro-colorist-gui.js
var ACCENT = "#f59e0b";
var MODULE_DEFS = [
  { id: "noise", title: "Noise", sub: "Vinyl / tape hiss", color: "#fbbf24", typeId: "noiseType", typeChoices: ["Vinyl", "Tape"] },
  { id: "wobble", title: "Wobble", sub: "LFO pitch drift", color: "#38bdf8" },
  { id: "distort", title: "Distort", sub: "Tube saturation", color: "#fb7185" },
  { id: "digital", title: "Digital", sub: "Sample / bit crush", color: "#a78bfa" },
  { id: "space", title: "Space", sub: "Spring / plate reverb", color: "#5ce1b9", typeId: "spaceType", typeChoices: ["Spring", "Plate"] },
  { id: "magnetic", title: "Magnetic", sub: "Tape volume drop", color: "#94a3b8" }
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
    console.warn("Retro Colorist GUI could not read parameters", err);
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
  const root = studioPanel("Retro Colorist", ACCENT, "Six-module serial lo-fi chain with master Magnitude.");
  root.style.minWidth = "0";
  root.style.background = "linear-gradient(180deg, rgba(34,27,20,0.98), rgba(13,11,9,0.99))";
  root.style.borderColor = "rgba(245,158,11,0.24)";
  const chainStrip = document.createElement("div");
  chainStrip.style.cssText = "display:flex;flex-wrap:wrap;align-items:center;gap:4px;min-width:0;padding:6px 7px;border-radius:8px;border:1px solid rgba(245,158,11,0.16);background:rgba(0,0,0,0.28);";
  const chipEls = /* @__PURE__ */ new Map();
  MODULE_DEFS.forEach((def, index) => {
    if (index > 0) {
      const arrow = document.createElement("span");
      arrow.textContent = "\u203A";
      arrow.style.cssText = "font-size:10px;color:#6f6255;font-weight:700;";
      chainStrip.appendChild(arrow);
    }
    const chip = document.createElement("span");
    chip.style.cssText = 'display:inline-flex;align-items:center;gap:4px;padding:3px 6px;border-radius:5px;border:1px solid rgba(255,255,255,0.07);background:rgba(255,255,255,0.03);font-family:"JetBrains Mono",ui-monospace,monospace;font-size:7.5px;font-weight:700;letter-spacing:0.04em;color:#8b7d6d;white-space:nowrap;';
    const led = document.createElement("i");
    led.style.cssText = "display:block;width:5px;height:5px;border-radius:50%;background:#3b332b;flex:none;";
    chip.append(led, document.createTextNode(def.title.toUpperCase()));
    chainStrip.appendChild(chip);
    chipEls.set(def.id, { chip, led, color: def.color });
  });
  root.appendChild(chainStrip);
  const masterWrap = document.createElement("div");
  masterWrap.style.cssText = "padding:7px 9px 6px;border-radius:10px;border:1px solid rgba(245,158,11,0.22);background:rgba(245,158,11,0.06);min-width:0;";
  if (infos.get("magnitude")) infos.get("magnitude").format = (v) => `${Math.round(v * 100)}%`;
  const masterRow = sliderRow(node, infos.get("magnitude"), initial("magnitude"), ACCENT, { grow: true });
  masterWrap.appendChild(masterRow.el);
  root.appendChild(masterWrap);
  root.appendChild(sectionLabel("Modules", "#a99b8d"));
  const controls = [];
  const rows = /* @__PURE__ */ new Map();
  const toggles = /* @__PURE__ */ new Map();
  const choices = /* @__PURE__ */ new Map();
  let curMagnitude = initial("magnitude");
  const moduleState = {};
  MODULE_DEFS.forEach((def) => {
    const active = initial(`${def.id}On`) >= 0.5;
    moduleState[def.id] = { on: active, choice: def.typeId ? Math.round(initial(def.typeId)) : 0 };
  });
  const paintChain = () => {
    MODULE_DEFS.forEach((def) => {
      const state = moduleState[def.id];
      const item = chipEls.get(def.id);
      if (!item) return;
      item.chip.style.color = state.on ? "#fff3dc" : "#74685b";
      item.chip.style.borderColor = state.on ? "rgba(245,158,11,0.42)" : "rgba(255,255,255,0.07)";
      item.chip.style.background = state.on ? "rgba(245,158,11,0.14)" : "rgba(255,255,255,0.02)";
      item.led.style.background = state.on ? item.color : "#3b332b";
      item.led.style.boxShadow = state.on ? `0 0 6px ${item.color}` : "none";
    });
  };
  MODULE_DEFS.forEach((def) => {
    const card = document.createElement("section");
    card.style.cssText = "display:flex;flex-direction:column;gap:6px;min-width:0;padding:8px 9px 9px;border-radius:10px;border:1px solid rgba(255,255,255,0.08);background:linear-gradient(180deg, rgba(255,255,255,0.035), rgba(0,0,0,0.14));";
    card.setAttribute("aria-label", `${def.title} module`);
    const toggle = document.createElement("button");
    toggle.type = "button";
    toggle.style.cssText = "display:flex;align-items:center;justify-content:space-between;gap:8px;width:100%;min-height:36px;padding:7px 9px;border-radius:8px;border:1px solid rgba(255,255,255,0.1);background:rgba(255,255,255,0.04);color:#f2ede2;font-family:inherit;font-size:10.5px;font-weight:700;cursor:pointer;touch-action:manipulation;text-align:left;";
    const titleWrap = document.createElement("span");
    titleWrap.style.cssText = "display:flex;flex-direction:column;gap:1px;min-width:0;";
    const title = document.createElement("span");
    title.textContent = def.title;
    title.style.cssText = "overflow:hidden;text-overflow:ellipsis;white-space:nowrap;";
    const sub = document.createElement("span");
    sub.textContent = def.sub;
    sub.style.cssText = "font-size:8.5px;font-weight:500;color:#9c8f80;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;";
    titleWrap.append(title, sub);
    const stateWrap = document.createElement("span");
    stateWrap.style.cssText = 'display:inline-flex;align-items:center;gap:5px;flex:none;font-family:"JetBrains Mono",ui-monospace,monospace;font-size:8.5px;font-weight:700;letter-spacing:0.06em;';
    const dot = document.createElement("span");
    dot.style.cssText = "width:7px;height:7px;border-radius:50%;background:#3b332b;flex:none;";
    const stateText = document.createElement("span");
    stateText.textContent = "OFF";
    stateWrap.append(dot, stateText);
    toggle.append(titleWrap, stateWrap);
    const paintToggle = () => {
      const on = moduleState[def.id].on;
      toggle.style.borderColor = on ? def.color : "rgba(255,255,255,0.1)";
      toggle.style.background = on ? "color-mix(in srgb, " + def.color + " 14%, transparent)" : "rgba(255,255,255,0.04)";
      toggle.style.color = on ? "#fff7ed" : "#b8aa9c";
      toggle.setAttribute("aria-pressed", String(on));
      stateText.textContent = on ? "ON" : "OFF";
      stateText.style.color = on ? def.color : "#8a7d6f";
      dot.style.background = on ? def.color : "#3b332b";
      dot.style.boxShadow = on ? `0 0 7px ${def.color}` : "none";
      card.style.borderColor = on ? "rgba(255,255,255,0.12)" : "rgba(255,255,255,0.06)";
    };
    toggle.addEventListener("click", () => {
      moduleState[def.id].on = !moduleState[def.id].on;
      send(`${def.id}On`, moduleState[def.id].on ? 1 : 0);
      paintToggle();
      paintChain();
    });
    toggles.set(`${def.id}On`, { paint: paintToggle, set: (value) => moduleState[def.id].on = value >= 0.5 });
    card.appendChild(toggle);
    if (infos.get(def.id)) infos.get(def.id).format = (v) => `${Math.round(v * 100)}%`;
    const sliderInfo = infos.get(def.id);
    if (sliderInfo) {
      const row = sliderRow(node, sliderInfo, initial(def.id), def.color, { grow: true });
      controls.push(row);
      rows.set(def.id, row);
      card.appendChild(row.el);
    }
    if (def.typeId && infos.get(def.typeId)) {
      const chooser = choiceRow(def.typeChoices ? "Type" : "Mode", def.typeChoices, moduleState[def.id].choice, def.color, (index) => {
        moduleState[def.id].choice = index;
        send(def.typeId, index);
      });
      choices.set(def.typeId, {
        chooser,
        set: (value) => {
          moduleState[def.id].choice = Math.max(0, Math.min(1, Math.round(value)));
        }
      });
      card.appendChild(chooser.el);
    }
    root.appendChild(card);
    paintToggle();
  });
  paintChain();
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
    if (data.id === "magnitude") {
      curMagnitude = value;
    } else if (toggles.has(data.id)) {
      const entry = toggles.get(data.id);
      entry.set(value);
      entry.paint();
      paintChain();
    } else if (choices.has(data.id)) {
      const entry = choices.get(data.id);
      entry.set(value);
      entry.chooser.setIndex(moduleState[data.id === "noiseType" ? "noise" : "space"].choice);
    }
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
