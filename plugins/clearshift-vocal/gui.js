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

// plugins-src/clearshift-vocal-gui.js
var ACCENT = "#5ce1b9";
var GUI_TAU = 6.283185307179586;
function signed(value, digits) {
  const rounded = Math.abs(value) < 1e-9 ? 0 : value;
  return `${rounded > 0 ? "+" : ""}${rounded.toFixed(digits)}`;
}
async function createGui(plugin) {
  const node = plugin.audioNode;
  let infoMap = {};
  let values = {};
  try {
    const [rawInfo, rawValues] = await Promise.all([node.getParameterInfo(), node.getParameterValues(false)]);
    infoMap = rawInfo || {};
    values = rawValues || {};
  } catch (err) {
    console.warn("ClearShift GUI could not read parameters", err);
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
  const read = (id) => controls.find((row) => row.entry.info.id === id)?.entry.value ?? initial(id);
  const send = (id, value) => {
    const info = infos.get(id);
    if (!info) return;
    const clamped = Math.min(info.maxValue, Math.max(info.minValue, value));
    Promise.resolve(node.setParameterValues({ [id]: { id, value: clamped, normalized: false } })).catch(() => void 0);
  };
  const root = studioPanel("ClearShift Vocal Pitch", ACCENT, "Overlap-add grain shifter. Keep the voice crisp while pitch moves.");
  root.style.minWidth = "0";
  const canvas = document.createElement("canvas");
  canvas.width = 520;
  canvas.height = 140;
  canvas.style.cssText = "display:block;width:100%;height:84px;border-radius:9px;border:1px solid rgba(92,225,185,0.2);background:radial-gradient(120% 110% at 50% 0%, rgba(92,225,185,0.10), rgba(4,10,12,0.96));";
  canvas.setAttribute("aria-label", "ClearShift grain window visualizer");
  root.appendChild(canvas);
  const stepRow = document.createElement("div");
  stepRow.style.cssText = "display:flex;align-items:stretch;gap:6px;min-width:0;";
  const stepBtn = (label, aria) => {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.textContent = label;
    btn.setAttribute("aria-label", aria);
    btn.style.cssText = [
      "width:44px",
      "min-height:44px",
      "border-radius:10px",
      "border:1px solid rgba(92,225,185,0.32)",
      "background:rgba(92,225,185,0.10)",
      "color:#b7f5e4",
      "font-family:inherit",
      "font-size:19px",
      "font-weight:700",
      "line-height:1",
      "cursor:pointer",
      "touch-action:manipulation",
      "flex:none"
    ].join(";");
    return btn;
  };
  const minusBtn = stepBtn("\u2212", "Semitone down");
  const plusBtn = stepBtn("+", "Semitone up");
  const stepDisplay = document.createElement("div");
  stepDisplay.style.cssText = "flex:1 1 auto;min-width:0;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:1px;padding:4px 6px;border-radius:10px;border:1px solid rgba(255,255,255,0.08);background:rgba(0,0,0,0.28);";
  const stepValue = document.createElement("span");
  stepValue.style.cssText = 'font-family:"JetBrains Mono",ui-monospace,monospace;font-size:20px;font-weight:700;color:#eafff9;letter-spacing:0.02em;';
  const stepSub = document.createElement("span");
  stepSub.style.cssText = 'font-family:"JetBrains Mono",ui-monospace,monospace;font-size:8.5px;letter-spacing:0.12em;text-transform:uppercase;color:#7fa99e;';
  stepDisplay.append(stepValue, stepSub);
  const resetBtn = document.createElement("button");
  resetBtn.type = "button";
  resetBtn.textContent = "Reset";
  resetBtn.style.cssText = [
    "min-height:44px",
    "min-width:44px",
    "padding:0 10px",
    "border-radius:10px",
    "border:1px solid rgba(255,255,255,0.1)",
    "background:rgba(255,255,255,0.04)",
    "color:#9fb5b0",
    "font-family:inherit",
    "font-size:10px",
    "font-weight:700",
    "cursor:pointer",
    "touch-action:manipulation",
    "flex:none"
  ].join(";");
  stepRow.append(minusBtn, stepDisplay, plusBtn, resetBtn);
  root.appendChild(stepRow);
  const lockRow = document.createElement("div");
  lockRow.style.cssText = "display:flex;align-items:center;justify-content:space-between;gap:8px;min-width:0;padding:5px 8px;border-radius:9px;border:1px solid rgba(255,255,255,0.07);background:rgba(0,0,0,0.2);";
  const lockText = document.createElement("div");
  lockText.style.cssText = "display:flex;flex-direction:column;gap:1px;min-width:0;";
  const lockTitle = document.createElement("span");
  lockTitle.style.cssText = "font-size:10.5px;font-weight:700;color:#f2ede2;";
  lockTitle.textContent = "Formant Lock";
  const lockHint = document.createElement("span");
  lockHint.style.cssText = "font-size:8.5px;color:#8d98ab;line-height:1.25;";
  lockHint.textContent = "Anchor formants so high shifts stay natural.";
  lockText.append(lockTitle, lockHint);
  const lockBtn = document.createElement("button");
  lockBtn.type = "button";
  lockBtn.style.cssText = [
    "min-width:74px",
    "min-height:44px",
    "padding:0 12px",
    "border-radius:9px",
    "font-family:inherit",
    "font-size:10px",
    "font-weight:700",
    "letter-spacing:0.08em",
    "text-transform:uppercase",
    "cursor:pointer",
    "touch-action:manipulation",
    "flex:none"
  ].join(";");
  lockRow.append(lockText, lockBtn);
  root.appendChild(lockRow);
  const grid = document.createElement("div");
  grid.style.cssText = "display:grid;grid-template-columns:repeat(auto-fit,minmax(118px,1fr));gap:5px 8px;align-items:start;min-width:0;";
  const controls = [];
  const addSlider = (id, accent = ACCENT, format) => {
    const info = infos.get(id);
    if (!info) return null;
    if (format) info.format = format;
    const row = sliderRow(node, info, initial(id), accent, { grow: true });
    controls.push(row);
    grid.appendChild(row.el);
    return row;
  };
  const semiRow = addSlider("semitones", ACCENT, (val) => `${signed(val, 0)} st`);
  addSlider("cents", ACCENT, (val) => `${signed(Math.round(val), 0)} ct`);
  addSlider("formant", "#8ab4ff", (val) => `${signed(val, 1)} st`);
  addSlider("smoothness", "#fbbf24", (val) => `${Math.round(val * 100)}%`);
  addSlider("mix", "#f2ede2", (val) => `${Math.round(val * 100)}%`);
  root.appendChild(grid);
  const CENTS_ID = "cents";
  const centsReadout = document.createElement("div");
  centsReadout.style.cssText = 'display:flex;justify-content:space-between;gap:8px;font-family:"JetBrains Mono",ui-monospace,monospace;font-size:8.5px;letter-spacing:0.06em;color:#7fa99e;padding:0 2px;';
  const centsLeft = document.createElement("span");
  centsLeft.textContent = "FINE TUNE";
  const centsRight = document.createElement("span");
  centsRight.style.color = "#b7f5e4";
  centsReadout.append(centsLeft, centsRight);
  root.appendChild(centsReadout);
  const state = {
    semitones: initial("semitones"),
    cents: initial("cents"),
    formant: initial("formant"),
    formantLock: initial("formantLock") >= 0.5,
    smoothness: initial("smoothness"),
    mix: initial("mix")
  };
  const paintLock = () => {
    const on = state.formantLock;
    lockBtn.textContent = on ? "Locked" : "Free";
    lockBtn.setAttribute("aria-pressed", String(on));
    lockBtn.style.borderColor = on ? ACCENT : "rgba(255,255,255,0.12)";
    lockBtn.style.background = on ? "rgba(92,225,185,0.22)" : "rgba(255,255,255,0.04)";
    lockBtn.style.color = on ? "#eafff9" : "#9fb5b0";
    lockBtn.style.boxShadow = on ? "0 0 12px rgba(92,225,185,0.25)" : "none";
  };
  const paintStepper = () => {
    const semis = Math.round(state.semitones);
    stepValue.textContent = `${signed(semis, 0)} st`;
    const cts = Math.round(state.cents);
    stepSub.textContent = `SHIFT ${signed(semis + cts / 100, 2)} st`;
    centsRight.textContent = `${signed(semis, 0)} st ${signed(cts, 0)} ct`;
    minusBtn.disabled = semis <= -12;
    plusBtn.disabled = semis >= 12;
    minusBtn.style.opacity = minusBtn.disabled ? "0.35" : "1";
    plusBtn.style.opacity = plusBtn.disabled ? "0.35" : "1";
  };
  const setSemitones = (next) => {
    const value = Math.max(-12, Math.min(12, Math.round(next)));
    if (value === Math.round(state.semitones)) return;
    state.semitones = value;
    if (semiRow) semiRow.setValue(value);
    paintStepper();
    send("semitones", value);
  };
  minusBtn.addEventListener("click", () => setSemitones(state.semitones - 1));
  plusBtn.addEventListener("click", () => setSemitones(state.semitones + 1));
  resetBtn.addEventListener("click", () => {
    state.semitones = 0;
    state.cents = 0;
    if (semiRow) semiRow.setValue(0);
    const centsRow = controls.find((row) => row.entry.info.id === CENTS_ID);
    if (centsRow) centsRow.setValue(0);
    paintStepper();
    Promise.resolve(
      node.setParameterValues({
        semitones: { id: "semitones", value: 0, normalized: false },
        cents: { id: CENTS_ID, value: 0, normalized: false }
      })
    ).catch(() => void 0);
  });
  lockBtn.addEventListener("click", () => {
    state.formantLock = !state.formantLock;
    paintLock();
    send("formantLock", state.formantLock ? 1 : 0);
  });
  paintLock();
  paintStepper();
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
    if (data.id === "semitones") state.semitones = value;
    else if (data.id === CENTS_ID) state.cents = value;
    else if (data.id === "formant") state.formant = value;
    else if (data.id === "smoothness") state.smoothness = value;
    else if (data.id === "mix") state.mix = value;
    else if (data.id === "formantLock") {
      state.formantLock = value >= 0.5;
      paintLock();
    }
    if (data.id === "semitones" || data.id === CENTS_ID) paintStepper();
  };
  node.addEventListener("wam-automation", onAutomation);
  const ctx = canvas.getContext("2d");
  let raf = 0;
  let alive = true;
  let scroll = 0;
  const draw = () => {
    if (!alive) return;
    const meter = typeof node.getMeterState === "function" ? node.getMeterState() : { ratio: 1, semis: 0, active: 0, lat: 20 };
    if (ctx) {
      const w = canvas.width;
      const h = canvas.height;
      ctx.clearRect(0, 0, w, h);
      ctx.strokeStyle = "rgba(255,255,255,0.05)";
      ctx.lineWidth = 1;
      for (let i = 1; i < 6; i++) {
        const y = h / 6 * i;
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(w, y);
        ctx.stroke();
      }
      for (let x = 40; x < w; x += 80) {
        ctx.beginPath();
        ctx.moveTo(x, 0);
        ctx.lineTo(x, h);
        ctx.stroke();
      }
      const speed = 0.55 + Math.abs(Math.sin(meter.semis * 0.35)) * 0.7;
      scroll = (scroll + speed) % 1;
      const grainW = 148;
      const spacing = 82;
      const centreRows = [h * 0.5, h * 0.56];
      for (let layer = 0; layer < 2; layer++) {
        const baseY = centreRows[layer] + (layer === 0 ? 4 : h * 0.17);
        const amp = layer === 0 ? h * 0.26 : h * 0.13;
        ctx.save();
        ctx.beginPath();
        ctx.rect(0, 0, w, h);
        ctx.clip();
        for (let k = -1; k < 9; k++) {
          const cx = k * spacing + scroll * spacing * 2 + 30;
          const half = grainW / 2;
          ctx.beginPath();
          for (let i = 0; i <= 28; i++) {
            const t = i / 28;
            const x = cx - half + t * grainW;
            const win = 0.5 - 0.5 * Math.cos(GUI_TAU * t);
            const y = baseY - win * amp;
            if (i === 0) ctx.moveTo(x, y);
            else ctx.lineTo(x, y);
          }
          ctx.strokeStyle = layer === 0 ? "rgba(92,225,185,0.55)" : "rgba(138,180,255,0.28)";
          ctx.lineWidth = layer === 0 ? 1.6 : 1.1;
          ctx.stroke();
          ctx.lineTo(cx + half, baseY);
          ctx.lineTo(cx - half, baseY);
          ctx.closePath();
          ctx.fillStyle = layer === 0 ? "rgba(92,225,185,0.07)" : "rgba(138,180,255,0.035)";
          ctx.fill();
        }
        ctx.restore();
      }
      ctx.strokeStyle = "rgba(92,225,185,0.22)";
      ctx.beginPath();
      ctx.moveTo(0, h * 0.6);
      ctx.lineTo(w, h * 0.6);
      ctx.stroke();
      const active = Boolean(meter.active);
      const semisText = `${signed(state.semitones, 0)} st`;
      ctx.textAlign = "center";
      ctx.fillStyle = active ? "#eafff9" : "#cfe9e2";
      ctx.font = '700 34px "JetBrains Mono", ui-monospace, monospace';
      ctx.fillText(semisText, w / 2, h * 0.44);
      const fine = Math.round(state.cents);
      const subText = `${fine === 0 ? "0" : signed(fine, 0)} ct  \xB7  ${(meter.ratio ?? 1).toFixed(3)}\xD7  \xB7  ${Math.round(meter.lat ?? 0)} ms`;
      ctx.font = '600 15px "JetBrains Mono", ui-monospace, monospace';
      ctx.fillStyle = "#7fc9b8";
      ctx.fillText(subText, w / 2, h * 0.58);
      ctx.textAlign = "left";
      ctx.font = '700 12px "Space Grotesk", system-ui, sans-serif';
      ctx.fillStyle = active ? ACCENT : "#4e7a70";
      ctx.fillText(active ? "\u25CF SHIFTING" : "\u25CB READY", 14, 22);
      ctx.textAlign = "right";
      ctx.fillStyle = "#567d74";
      ctx.fillText("GRAIN OLA \xB7 HANN", w - 14, 22);
      const shiftPos = Math.max(-12, Math.min(12, meter.semis ?? state.semitones));
      const leds = 25;
      const stripW = 170;
      const x0 = w / 2 - stripW / 2;
      const y0 = h - 18;
      for (let i = 0; i < leds; i++) {
        const on = shiftPos >= 0 ? i >= 12 && i <= 12 + Math.round(shiftPos / 12 * 12) : i <= 12 && i >= 12 - Math.round(-shiftPos / 12 * 12);
        const mid = i === 12;
        ctx.fillStyle = mid ? "rgba(255,255,255,0.4)" : on ? shiftPos > 0 ? ACCENT : "#8ab4ff" : "rgba(255,255,255,0.09)";
        ctx.fillRect(x0 + i * 6.8, y0, 4.4, 5);
      }
      ctx.textAlign = "left";
      ctx.font = '600 12px "JetBrains Mono", ui-monospace, monospace';
      ctx.fillStyle = "#567d74";
      ctx.fillText("L/R", 14, h - 12);
      ctx.fillStyle = "#b7f5e4";
      ctx.fillText(`${active ? "LOCKED" : "IDLE"}`, 46, h - 12);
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
