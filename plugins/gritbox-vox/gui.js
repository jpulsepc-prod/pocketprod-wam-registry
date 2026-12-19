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

// plugins-src/gritbox-vox-gui.js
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
    console.warn("gritBox Vox GUI could not read parameters", err);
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
  const root = studioPanel("gritBox Vox", ACCENT, "Underground vocal colour. Preamp grit, radio bandpass, crush and slapback.");
  root.style.minWidth = "0";
  root.style.background = "linear-gradient(180deg, rgba(42,33,26,0.97), rgba(16,14,13,0.99))";
  root.style.borderColor = "rgba(251,146,60,0.22)";
  const chain = document.createElement("div");
  chain.style.cssText = "display:flex;align-items:center;gap:4px;flex-wrap:wrap;padding:6px 7px;border-radius:8px;border:1px solid rgba(251,146,60,0.16);background:rgba(0,0,0,0.28);";
  const stageEls = {};
  const stageDefs = [
    ["preamp", "PREAMP"],
    ["radio", "RADIO BP"],
    ["crushStage", "CRUSH"],
    ["slap", "SLAPBACK"]
  ];
  stageDefs.forEach(([key, label], index) => {
    if (index > 0) {
      const arrow = document.createElement("span");
      arrow.textContent = "\u203A";
      arrow.style.cssText = "font-size:10px;color:#6b5a4d;font-weight:700;";
      chain.appendChild(arrow);
    }
    const pill = document.createElement("span");
    pill.textContent = label;
    pill.style.cssText = "padding:3px 6px;border-radius:5px;font-size:8px;font-weight:700;letter-spacing:0.08em;border:1px solid rgba(255,255,255,0.07);background:rgba(255,255,255,0.03);color:#b7a493;transition:all 120ms linear;";
    chain.appendChild(pill);
    stageEls[key] = pill;
  });
  root.appendChild(chain);
  const meterWrap = document.createElement("div");
  meterWrap.style.cssText = "display:flex;align-items:center;gap:7px;min-width:0;padding:7px 8px;border-radius:9px;border:1px solid rgba(255,255,255,0.07);background:linear-gradient(180deg, rgba(8,7,6,0.92), rgba(15,12,10,0.96));box-shadow:inset 0 1px 0 rgba(255,255,255,0.04);";
  const canvas = document.createElement("canvas");
  canvas.width = 520;
  canvas.height = 70;
  canvas.style.cssText = "display:block;flex:1 1 0;min-width:0;height:42px;border-radius:5px;";
  canvas.setAttribute("aria-label", "Output level LED meter");
  const crushLed = document.createElement("button");
  crushLed.type = "button";
  crushLed.style.cssText = "flex:none;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:3px;width:46px;min-height:44px;padding:5px 3px;border-radius:8px;border:1px solid rgba(251,146,60,0.28);background:rgba(251,146,60,0.07);cursor:pointer;touch-action:manipulation;font-family:inherit;";
  const crushDot = document.createElement("span");
  crushDot.style.cssText = "width:9px;height:9px;border-radius:50%;background:#3b2c20;box-shadow:none;transition:all 120ms linear;";
  const crushText = document.createElement("span");
  crushText.style.cssText = "font-size:7.5px;font-weight:700;letter-spacing:0.1em;color:#b7a493;";
  crushLed.append(crushDot, crushText);
  meterWrap.append(canvas, crushLed);
  root.appendChild(meterWrap);
  const crushToggle = document.createElement("button");
  crushToggle.type = "button";
  crushToggle.style.cssText = "display:flex;align-items:center;justify-content:space-between;gap:8px;width:100%;min-height:44px;padding:8px 10px;border-radius:9px;border:1px solid rgba(255,255,255,0.1);background:rgba(255,255,255,0.04);color:#e6d8ca;font-family:inherit;font-size:10.5px;font-weight:700;letter-spacing:0.06em;cursor:pointer;touch-action:manipulation;";
  const crushToggleLabel = document.createElement("span");
  crushToggleLabel.textContent = "CRUSH";
  const crushToggleState = document.createElement("span");
  crushToggleState.style.cssText = 'display:inline-flex;align-items:center;gap:5px;font-family:"JetBrains Mono",ui-monospace,monospace;font-size:9.5px;';
  const crushToggleDot = document.createElement("span");
  crushToggleDot.style.cssText = "width:7px;height:7px;border-radius:50%;background:#4a3a2e;flex:none;";
  const crushToggleText = document.createElement("span");
  crushToggleText.textContent = "OFF";
  crushToggleState.append(crushToggleDot, crushToggleText);
  crushToggle.append(crushToggleLabel, crushToggleState);
  root.appendChild(crushToggle);
  let crushOn = initial("crush") >= 0.5;
  const grid = document.createElement("div");
  grid.style.cssText = "display:grid;grid-template-columns:repeat(auto-fit,minmax(118px,1fr));gap:5px 8px;align-items:start;min-width:0;";
  const controls = [];
  const addSlider = (id, format, grow = true) => {
    const info = infos.get(id);
    if (!info) return;
    if (format) info.format = format;
    const row = sliderRow(node, info, initial(id), ACCENT, { grow });
    controls.push(row);
    grid.appendChild(row.el);
  };
  addSlider("drive", (v) => `${Math.round(v * 100)}%`);
  addSlider("tone", (v) => v >= 1e3 ? `${(v / 1e3).toFixed(2)} kHz` : `${Math.round(v)} Hz`);
  addSlider("crunch", (v) => `${Math.round(v * 100)}%`);
  addSlider("slapback", (v) => `${Math.round(v * 100)}%`);
  addSlider("mix", (v) => `${Math.round(v * 100)}%`);
  root.appendChild(grid);
  const paintCrush = () => {
    crushToggle.style.borderColor = crushOn ? ACCENT : "rgba(255,255,255,0.1)";
    crushToggle.style.background = crushOn ? "rgba(251,146,60,0.16)" : "rgba(255,255,255,0.04)";
    crushToggle.style.color = crushOn ? "#fff7ed" : "#e6d8ca";
    crushToggle.setAttribute("aria-pressed", String(crushOn));
    crushToggleText.textContent = crushOn ? "ON" : "OFF";
    crushToggleDot.style.background = crushOn ? ACCENT : "#4a3a2e";
    crushToggleDot.style.boxShadow = crushOn ? `0 0 8px ${ACCENT}` : "none";
    crushToggleState.style.color = crushOn ? "#fdba74" : "#9b8878";
    crushText.textContent = crushOn ? "CRUSH" : "BYPASS";
    crushText.style.color = crushOn ? "#fdba74" : "#8a7768";
    crushDot.style.background = crushOn ? ACCENT : "#3b2c20";
    crushDot.style.boxShadow = crushOn ? `0 0 7px ${ACCENT}` : "none";
    crushLed.style.borderColor = crushOn ? "rgba(251,146,60,0.6)" : "rgba(255,255,255,0.09)";
    crushLed.style.background = crushOn ? "rgba(251,146,60,0.15)" : "rgba(255,255,255,0.03)";
  };
  const paintChain = (crush, clipped) => {
    const set = (el, active, hot) => {
      el.style.color = hot ? "#fff7ed" : active ? "#fdba74" : "#7b6a5c";
      el.style.borderColor = hot ? ACCENT : active ? "rgba(251,146,60,0.4)" : "rgba(255,255,255,0.07)";
      el.style.background = hot ? "rgba(251,146,60,0.28)" : active ? "rgba(251,146,60,0.1)" : "rgba(255,255,255,0.02)";
      el.style.boxShadow = hot ? "0 0 10px rgba(251,146,60,0.35)" : "none";
    };
    set(stageEls.preamp, true, clipped > 0.25);
    set(stageEls.radio, true, false);
    set(stageEls.crushStage, crush, crush && clipped > 0.25);
    set(stageEls.slap, true, false);
  };
  paintCrush();
  const toggleCrush = () => {
    crushOn = !crushOn;
    paintCrush();
    send("crush", crushOn ? 1 : 0);
  };
  crushToggle.addEventListener("click", toggleCrush);
  crushLed.addEventListener("click", toggleCrush);
  const ctx = canvas.getContext("2d");
  const SEGMENTS = 22;
  let raf = 0;
  let alive = true;
  let shownLevel = 0;
  let shownClip = 0;
  const draw = () => {
    if (!alive) return;
    const state = typeof node.getMeterState === "function" ? node.getMeterState() : { level: 0, clipped: 0 };
    const targetLevel = Math.max(0, Math.min(1, Number(state.level) || 0));
    const targetClip = Math.max(0, Math.min(1, Number(state.clipped) || 0));
    shownLevel += (targetLevel - shownLevel) * (targetLevel > shownLevel ? 0.5 : 0.12);
    shownClip += (targetClip - shownClip) * 0.3;
    if (ctx) {
      const w = canvas.width;
      const h = canvas.height;
      ctx.clearRect(0, 0, w, h);
      const padX = 8;
      const gap = 4;
      const segW = (w - padX * 2 - gap * (SEGMENTS - 1)) / SEGMENTS;
      const lit = shownLevel * SEGMENTS;
      for (let i = 0; i < SEGMENTS; i++) {
        const x = padX + i * (segW + gap);
        const frac = i / (SEGMENTS - 1);
        const on = i < Math.ceil(lit);
        const partial = on ? Math.min(1, Math.max(0.25, lit - i)) : 0;
        let color;
        if (frac < 0.58) color = "#4ade80";
        else if (frac < 0.8) color = "#fbbf24";
        else color = "#fb923c";
        ctx.fillStyle = "rgba(255,255,255,0.055)";
        ctx.fillRect(x, 10, segW, h - 20);
        if (on) {
          ctx.globalAlpha = partial;
          ctx.fillStyle = color;
          ctx.fillRect(x, 10, segW, h - 20);
          ctx.globalAlpha = 1;
          ctx.fillStyle = "rgba(255,255,255,0.22)";
          ctx.fillRect(x, 10, segW, 2);
        }
      }
      if (shownClip > 0.12) {
        ctx.fillStyle = `rgba(251,146,60,${Math.min(1, 0.4 + shownClip)})`;
        ctx.fillRect(w - 5, 4, 3, h - 8);
      }
      ctx.fillStyle = "rgba(255,255,255,0.16)";
      for (let t = 0; t <= 4; t++) {
        ctx.fillRect(padX + (w - padX * 2) * t / 4, h - 8, 1, 4);
      }
    }
    paintChain(crushOn, shownClip);
    raf = requestAnimationFrame(draw);
  };
  raf = requestAnimationFrame(draw);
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
    if (data.id === "crush") {
      const next = value >= 0.5;
      if (next !== crushOn) {
        crushOn = next;
        paintCrush();
      }
    }
  };
  node.addEventListener("wam-automation", onAutomation);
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
