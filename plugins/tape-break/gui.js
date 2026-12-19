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

// plugins-src/tape-break-gui.js
var ACCENT = "#fb7185";
var AMBER = "#fbbf24";
var TAU = 6.283185307179586;
var clamp012 = (x) => x < 0 ? 0 : x > 1 ? 1 : x;
var brakeCurve = (p, slope) => {
  if (p <= 0) return 1;
  if (p >= 1) return 0;
  if (slope < 0.02) return 1 - p;
  const k = slope * 6;
  return (Math.exp(-k * p) - Math.exp(-k)) / (1 - Math.exp(-k));
};
var easeUpCurve = (p, slope) => 1 - brakeCurve(1 - p, slope);
var formatMs = (val) => val < 1e3 ? `${Math.round(val)} ms` : `${(val / 1e3).toFixed(2)} s`;
var formatPct = (val) => `${Math.round(val * 100)}%`;
async function createGui(plugin) {
  const node = plugin.audioNode;
  let infoMap = {};
  let values = {};
  try {
    const [rawInfo, rawValues] = await Promise.all([node.getParameterInfo(), node.getParameterValues(false)]);
    infoMap = rawInfo || {};
    values = rawValues || {};
  } catch (err) {
    console.warn("Tape Break GUI could not read parameters", err);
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
  const root = document.createElement("div");
  root.className = "pp-studio-gui pp-tape-break-gui";
  root.style.cssText = [
    "display:flex",
    "flex-direction:column",
    "gap:8px",
    "width:100%",
    "min-width:0",
    "padding:10px 11px 11px",
    "border-radius:12px",
    "border:1px solid rgba(255,255,255,0.1)",
    "background:linear-gradient(180deg, rgba(40,38,35,0.98), rgba(14,13,12,0.99))",
    "box-shadow:inset 0 1px 0 rgba(255,255,255,0.07), 0 8px 18px rgba(0,0,0,0.35)",
    "color:#f2ede2",
    'font-family:"Space Grotesk","Segoe UI",system-ui,sans-serif',
    "box-sizing:border-box"
  ].join(";");
  const header = document.createElement("div");
  header.style.cssText = "display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:4px 10px;min-width:0;";
  const titleWrap = document.createElement("span");
  titleWrap.style.cssText = `display:inline-flex;align-items:center;gap:6px;min-width:0;max-width:100%;overflow:hidden;text-overflow:ellipsis;font-size:10px;font-weight:700;letter-spacing:0.14em;text-transform:uppercase;color:${AMBER};white-space:nowrap;`;
  const dot = document.createElement("span");
  dot.style.cssText = `width:6px;height:6px;border-radius:50%;background:${AMBER};box-shadow:0 0 8px ${AMBER};flex:none;`;
  titleWrap.append(dot, document.createTextNode("Tape Break"));
  const brand = document.createElement("span");
  brand.style.cssText = "flex:none;font-size:8.5px;letter-spacing:0.12em;text-transform:uppercase;color:#8b8479;white-space:nowrap;";
  brand.textContent = "PocketProd \xB7 WAM 2.0";
  header.append(titleWrap, brand);
  root.appendChild(header);
  const subtitle = document.createElement("div");
  subtitle.style.cssText = "margin-top:-3px;font-size:9.5px;line-height:1.3;color:#9a9286;";
  subtitle.textContent = "Turntable brake and tape-stop pitch ramp.";
  root.appendChild(subtitle);
  const statusRow = document.createElement("div");
  statusRow.style.cssText = [
    "display:flex",
    "flex-wrap:wrap",
    "align-items:center",
    "justify-content:space-between",
    "gap:4px 8px",
    "min-width:0",
    "padding:6px 9px",
    "border-radius:8px",
    "border:1px solid rgba(255,255,255,0.07)",
    "background:rgba(0,0,0,0.3)",
    'font-family:"JetBrains Mono",ui-monospace,monospace'
  ].join(";");
  const speedEl = document.createElement("span");
  speedEl.style.cssText = "font-size:10px;font-weight:700;color:#f2ede2;white-space:nowrap;";
  speedEl.textContent = "SPEED 100%";
  const statePill = document.createElement("span");
  statePill.style.cssText = "font-size:8px;font-weight:700;letter-spacing:0.12em;padding:2px 6px;border-radius:5px;border:1px solid rgba(92,225,185,0.4);background:rgba(92,225,185,0.12);color:#5ce1b9;white-space:nowrap;";
  statePill.textContent = "PLAY";
  const pitchEl = document.createElement("span");
  pitchEl.style.cssText = "font-size:9.5px;font-weight:600;color:#a8a096;white-space:nowrap;min-width:46px;text-align:right;";
  pitchEl.textContent = "0.0 st";
  statusRow.append(speedEl, statePill, pitchEl);
  root.appendChild(statusRow);
  const canvas = document.createElement("canvas");
  canvas.width = 520;
  canvas.height = 170;
  canvas.setAttribute("aria-label", "Curve slope visualizer. Drag vertically to change the brake curve.");
  canvas.style.cssText = "display:block;width:100%;height:auto;border-radius:9px;border:1px solid rgba(255,255,255,0.09);background:#0d0c0b;cursor:ns-resize;touch-action:none;";
  root.appendChild(canvas);
  if (infos.get("stopTime")) infos.get("stopTime").format = formatMs;
  if (infos.get("startTime")) infos.get("startTime").format = formatMs;
  if (infos.get("subDrop")) infos.get("subDrop").format = formatPct;
  if (infos.get("lofi")) infos.get("lofi").format = formatPct;
  const grid = document.createElement("div");
  grid.style.cssText = "display:grid;grid-template-columns:repeat(auto-fit,minmax(118px,1fr));gap:5px 8px;align-items:start;min-width:0;";
  const rows = /* @__PURE__ */ new Map();
  const controls = [];
  const addSlider = (id, accent) => {
    const info = infos.get(id);
    if (!info) return;
    const row = sliderRow(node, info, initial(id), accent, { grow: true });
    controls.push(row);
    rows.set(id, row);
    grid.appendChild(row.el);
  };
  addSlider("stopTime", ACCENT);
  addSlider("startTime", "#38bdf8");
  addSlider("subDrop", "#a78bfa");
  addSlider("lofi", "#fbbf24");
  const buttonWrap = document.createElement("div");
  buttonWrap.style.cssText = "display:flex;flex-direction:column;align-items:center;gap:5px;padding:4px 0 2px;";
  const stopBtn = document.createElement("button");
  stopBtn.type = "button";
  stopBtn.setAttribute("aria-pressed", "false");
  stopBtn.setAttribute("aria-label", "Stop or break the tape");
  stopBtn.style.cssText = [
    "position:relative",
    "width:128px",
    "height:128px",
    "border-radius:50%",
    "border:3px solid rgba(255,255,255,0.14)",
    "background:radial-gradient(circle at 35% 28%, #fca5a5 0%, #ef4444 18%, #dc2626 42%, #991b1b 72%, #5b1111 100%)",
    "box-shadow:inset 0 4px 10px rgba(255,255,255,0.28), inset 0 -8px 16px rgba(0,0,0,0.55), 0 10px 20px rgba(0,0,0,0.5), 0 0 0 7px rgba(0,0,0,0.35)",
    "color:#fff7ed",
    "font-family:inherit",
    "font-size:13px",
    "font-weight:800",
    "letter-spacing:0.1em",
    "line-height:1.15",
    "text-transform:uppercase",
    "text-shadow:0 1px 2px rgba(0,0,0,0.55)",
    "cursor:pointer",
    "touch-action:manipulation",
    "transition:box-shadow 140ms ease, border-color 140ms ease, filter 120ms ease",
    "user-select:none",
    "flex:none"
  ].join(";");
  const stopLabel = document.createElement("span");
  stopLabel.style.cssText = "display:block;pointer-events:none;";
  stopLabel.textContent = "STOP / BREAK";
  stopBtn.appendChild(stopLabel);
  const innerRing = document.createElement("span");
  innerRing.style.cssText = "position:absolute;inset:9px;border-radius:50%;border:1px solid rgba(255,255,255,0.22);pointer-events:none;";
  stopBtn.appendChild(innerRing);
  const btnHint = document.createElement("span");
  btnHint.style.cssText = 'font-size:8.5px;letter-spacing:0.04em;color:#9a9286;font-family:"JetBrains Mono",ui-monospace,monospace;text-align:center;';
  btnHint.textContent = "Click to brake the tape";
  buttonWrap.append(stopBtn, btnHint);
  const slidersWrap = document.createElement("div");
  slidersWrap.style.cssText = "display:flex;flex-direction:column;gap:5px;";
  slidersWrap.appendChild(grid);
  root.appendChild(buttonWrap);
  root.appendChild(slidersWrap);
  let triggerOn = initial("trigger") >= 0.5;
  let slope = clamp012(initial("slope"));
  let pressed = false;
  const paintButton = () => {
    stopBtn.setAttribute("aria-pressed", String(triggerOn));
    if (triggerOn) {
      stopBtn.style.borderColor = "rgba(251,146,60,0.95)";
      stopBtn.style.background = "radial-gradient(circle at 35% 28%, #fde68a 0%, #fb923c 22%, #ea580c 48%, #7c2d12 82%, #3b1206 100%)";
      stopBtn.style.boxShadow = "inset 0 4px 10px rgba(255,255,255,0.32), inset 0 -8px 16px rgba(0,0,0,0.5), 0 0 0 7px rgba(251,146,60,0.14), 0 0 26px rgba(251,146,60,0.45), 0 8px 18px rgba(0,0,0,0.5)";
      stopLabel.textContent = "SPIN UP";
      btnHint.textContent = "Click to spin back up";
    } else {
      stopBtn.style.borderColor = "rgba(255,255,255,0.14)";
      stopBtn.style.background = "radial-gradient(circle at 35% 28%, #fca5a5 0%, #ef4444 18%, #dc2626 42%, #991b1b 72%, #5b1111 100%)";
      stopBtn.style.boxShadow = "inset 0 4px 10px rgba(255,255,255,0.28), inset 0 -8px 16px rgba(0,0,0,0.55), 0 10px 20px rgba(0,0,0,0.5), 0 0 0 7px rgba(0,0,0,0.35)";
      stopLabel.textContent = "STOP / BREAK";
      btnHint.textContent = "Click to brake the tape";
    }
  };
  const setButtonPressedLook = (down) => {
    stopBtn.style.transform = down ? "translateY(2px) scale(0.97)" : "translateY(0) scale(1)";
    stopBtn.style.filter = down ? "brightness(0.92)" : "brightness(1)";
  };
  stopBtn.addEventListener("pointerdown", () => {
    pressed = true;
    setButtonPressedLook(true);
  });
  const releaseLook = () => {
    if (!pressed) return;
    pressed = false;
    setButtonPressedLook(false);
  };
  stopBtn.addEventListener("pointerup", releaseLook);
  stopBtn.addEventListener("pointercancel", releaseLook);
  stopBtn.addEventListener("pointerleave", releaseLook);
  stopBtn.addEventListener("click", () => {
    triggerOn = !triggerOn;
    send("trigger", triggerOn ? 1 : 0);
    paintButton();
  });
  paintButton();
  const cctx = canvas.getContext("2d");
  const PAD_L = 42;
  const PAD_R = 22;
  const PAD_T = 24;
  const PAD_B = 24;
  const plotW = canvas.width - PAD_L - PAD_R;
  const plotH = canvas.height - PAD_T - PAD_B;
  const pointerSlope = (event) => {
    const rect = canvas.getBoundingClientRect();
    if (!rect.height) return;
    const y = (event.clientY - rect.top) / rect.height * canvas.height;
    const next = clamp012(1 - (y - PAD_T) / plotH);
    if (Math.abs(next - slope) < 2e-3) return;
    slope = next;
    send("slope", slope);
  };
  let canvasDragging = false;
  canvas.addEventListener("pointerdown", (event) => {
    canvasDragging = true;
    try {
      canvas.setPointerCapture(event.pointerId);
    } catch {
    }
    pointerSlope(event);
    event.preventDefault();
  });
  canvas.addEventListener("pointermove", (event) => {
    if (!canvasDragging) return;
    pointerSlope(event);
    event.preventDefault();
  });
  const endCanvasDrag = () => {
    canvasDragging = false;
  };
  canvas.addEventListener("pointerup", endCanvasDrag);
  canvas.addEventListener("pointercancel", endCanvasDrag);
  canvas.addEventListener(
    "wheel",
    (event) => {
      event.preventDefault();
      slope = clamp012(slope - event.deltaY * 1e-3);
      send("slope", slope);
    },
    { passive: false }
  );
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
    if (data.id === "trigger") {
      const next = value >= 0.5;
      if (next !== triggerOn) {
        triggerOn = next;
        paintButton();
      }
    } else if (data.id === "slope") {
      slope = clamp012(value);
    }
  };
  node.addEventListener("wam-automation", onAutomation);
  const valueOf = (id, fallback) => {
    const row = rows.get(id);
    return row && Number.isFinite(row.entry.value) ? row.entry.value : fallback;
  };
  let raf = 0;
  let alive = true;
  let lastSpeedText = "";
  let lastStateText = "";
  let lastPitchText = "";
  let lastStateMode = -1;
  const stateMeta = [
    { label: "PLAY", color: "#5ce1b9", bg: "rgba(92,225,185,0.12)", border: "rgba(92,225,185,0.4)" },
    { label: "BRAKE", color: "#fb7185", bg: "rgba(251,113,133,0.14)", border: "rgba(251,113,133,0.5)" },
    { label: "SPIN UP", color: "#fbbf24", bg: "rgba(251,191,36,0.14)", border: "rgba(251,191,36,0.5)" },
    { label: "STOPPED", color: "#94a3b8", bg: "rgba(148,163,184,0.12)", border: "rgba(148,163,184,0.4)" }
  ];
  const draw = () => {
    if (!alive) return;
    const meter = typeof node.getMeterState === "function" ? node.getMeterState() : { speed: 1, mode: 0, trigger: 0, progress: 0 };
    const speed = Math.max(0, Math.min(1, Number.isFinite(meter.speed) ? meter.speed : 0));
    const mode = Math.max(0, Math.min(3, Math.round(Number.isFinite(meter.mode) ? meter.mode : 0)));
    const progress = Math.max(0, Math.min(1, Number.isFinite(meter.progress) ? meter.progress : 0));
    const stopMs = Math.max(10, valueOf("stopTime", 800));
    const startMs = Math.max(10, valueOf("startTime", 600));
    const speedText = `SPEED ${Math.round(speed * 100)}%`;
    if (speedText !== lastSpeedText) {
      lastSpeedText = speedText;
      speedEl.textContent = speedText;
    }
    const semis = speed < 0.999 ? 12 * Math.log2(Math.max(speed, 1e-3)) : 0;
    const pitchText = `${semis > 0 ? "+" : ""}${semis.toFixed(1)} st`;
    if (pitchText !== lastPitchText) {
      lastPitchText = pitchText;
      pitchEl.textContent = pitchText;
      pitchEl.style.color = speed < 0.999 ? semis < -5 ? "#fb7185" : "#fbbf24" : "#a8a096";
    }
    const meta = stateMeta[mode] || stateMeta[0];
    if (meta.label !== lastStateText || mode !== lastStateMode) {
      lastStateText = meta.label;
      lastStateMode = mode;
      statePill.textContent = meta.label;
      statePill.style.color = meta.color;
      statePill.style.background = meta.bg;
      statePill.style.borderColor = meta.border;
    }
    if (cctx) {
      const w = canvas.width;
      const h = canvas.height;
      cctx.clearRect(0, 0, w, h);
      cctx.fillStyle = "rgba(255,255,255,0.025)";
      cctx.fillRect(PAD_L, PAD_T, plotW, plotH);
      cctx.font = '700 8px "JetBrains Mono", ui-monospace, monospace';
      cctx.textBaseline = "middle";
      for (let i = 0; i <= 4; i++) {
        const frac = i / 4;
        const y = PAD_T + plotH * (1 - frac);
        cctx.strokeStyle = i === 0 || i === 4 ? "rgba(255,255,255,0.16)" : "rgba(255,255,255,0.07)";
        cctx.lineWidth = 1;
        cctx.beginPath();
        cctx.moveTo(PAD_L, y);
        cctx.lineTo(PAD_L + plotW, y);
        cctx.stroke();
        if (i === 0 || i === 2) {
          cctx.fillStyle = "rgba(168,160,150,0.85)";
          cctx.textAlign = "right";
          cctx.fillText(`${Math.round(frac * 100)}%`, PAD_L - 6, y);
        }
      }
      const maxMs = Math.max(stopMs, startMs, 100);
      const divisions = 4;
      for (let i = 0; i <= divisions; i++) {
        const frac = i / divisions;
        const x = PAD_L + plotW * frac;
        cctx.strokeStyle = "rgba(255,255,255,0.055)";
        cctx.beginPath();
        cctx.moveTo(x, PAD_T);
        cctx.lineTo(x, PAD_T + plotH);
        cctx.stroke();
        const ms = maxMs * frac;
        cctx.fillStyle = "rgba(168,160,150,0.8)";
        cctx.textAlign = i === 0 ? "left" : i === divisions ? "right" : "center";
        cctx.fillText(ms >= 1e3 ? `${(ms / 1e3).toFixed(1)}s` : `${Math.round(ms)}ms`, x, PAD_T + plotH + 12);
      }
      const trackX = w - 9;
      const trackTop = PAD_T;
      const trackH = plotH;
      cctx.fillStyle = "rgba(255,255,255,0.08)";
      cctx.fillRect(trackX - 1.5, trackTop, 3, trackH);
      const thumbY = trackTop + (1 - slope) * trackH;
      cctx.fillStyle = ACCENT;
      cctx.beginPath();
      cctx.arc(trackX, thumbY, 4.5, 0, TAU);
      cctx.fill();
      cctx.strokeStyle = "rgba(255,255,255,0.35)";
      cctx.lineWidth = 1;
      cctx.stroke();
      cctx.fillStyle = "rgba(168,160,150,0.85)";
      cctx.font = '700 7.5px "JetBrains Mono", ui-monospace, monospace';
      cctx.textAlign = "right";
      cctx.fillText("EXP", w - 4, trackTop + 6);
      cctx.fillText("LIN", w - 4, trackTop + trackH - 6);
      const stopX = PAD_L + Math.min(stopMs, maxMs) / maxMs * plotW;
      cctx.beginPath();
      for (let i = 0; i <= 96; i++) {
        const p0 = i / 96;
        const y = PAD_T + plotH * (1 - brakeCurve(p0, slope));
        const x = PAD_L + Math.min(stopMs, maxMs) * p0 * (plotW / maxMs);
        if (i === 0) cctx.moveTo(x, y);
        else cctx.lineTo(x, y);
      }
      const stopGrad = cctx.createLinearGradient(PAD_L, 0, stopX, 0);
      stopGrad.addColorStop(0, "#fb7185");
      stopGrad.addColorStop(1, "#f97316");
      cctx.strokeStyle = stopGrad;
      cctx.lineWidth = 2.4;
      cctx.lineCap = "round";
      cctx.stroke();
      const startX = PAD_L + Math.min(startMs, maxMs) / maxMs * plotW;
      cctx.beginPath();
      for (let i = 0; i <= 96; i++) {
        const p0 = i / 96;
        const y = PAD_T + plotH * (1 - easeUpCurve(p0, slope));
        const x = PAD_L + Math.min(startMs, maxMs) * p0 * (plotW / maxMs);
        if (i === 0) cctx.moveTo(x, y);
        else cctx.lineTo(x, y);
      }
      cctx.strokeStyle = "#38bdf8";
      cctx.lineWidth = 2;
      cctx.setLineDash([5, 4]);
      cctx.stroke();
      cctx.setLineDash([]);
      cctx.textAlign = "left";
      cctx.textBaseline = "middle";
      cctx.font = '700 8px "JetBrains Mono", ui-monospace, monospace';
      cctx.fillStyle = "#fb7185";
      cctx.fillText("STOP", PAD_L + 2, 11);
      cctx.fillStyle = "#38bdf8";
      cctx.fillText("SPIN-UP", PAD_L + 38, 11);
      const shapeName = slope < 0.15 ? "LINEAR" : slope > 0.75 ? "EXPONENTIAL" : "VINYL BRAKE";
      cctx.textAlign = "right";
      cctx.fillStyle = "#c9c1b5";
      cctx.fillText(`SLOPE ${Math.round(slope * 100)}% \xB7 ${shapeName}`, w - 6, 11);
      const liveY = PAD_T + plotH * (1 - speed);
      cctx.strokeStyle = "rgba(251,191,36,0.45)";
      cctx.lineWidth = 1;
      cctx.setLineDash([3, 4]);
      cctx.beginPath();
      cctx.moveTo(PAD_L, liveY);
      cctx.lineTo(PAD_L + plotW, liveY);
      cctx.stroke();
      cctx.setLineDash([]);
      if (mode === 1) {
        const p0 = Math.min(1, progress);
        const x = PAD_L + Math.min(stopMs, maxMs) * p0 * (plotW / maxMs);
        const y = PAD_T + plotH * (1 - brakeCurve(p0, slope));
        cctx.fillStyle = "#fb7185";
        cctx.beginPath();
        cctx.arc(x, y, 4.2, 0, TAU);
        cctx.fill();
        cctx.strokeStyle = "rgba(255,255,255,0.75)";
        cctx.lineWidth = 1.2;
        cctx.stroke();
      } else if (mode === 2) {
        const p0 = Math.min(1, progress);
        const x = PAD_L + Math.min(startMs, maxMs) * p0 * (plotW / maxMs);
        const y = PAD_T + plotH * (1 - easeUpCurve(p0, slope));
        cctx.fillStyle = "#38bdf8";
        cctx.beginPath();
        cctx.arc(x, y, 4.2, 0, TAU);
        cctx.fill();
        cctx.strokeStyle = "rgba(255,255,255,0.75)";
        cctx.lineWidth = 1.2;
        cctx.stroke();
      }
      cctx.fillStyle = "rgba(154,146,134,0.75)";
      cctx.font = '600 7.5px "JetBrains Mono", ui-monospace, monospace';
      cctx.textAlign = "left";
      cctx.textBaseline = "bottom";
      cctx.fillText("DRAG \u2191\u2193 TO SHAPE CURVE", PAD_L, h - 2);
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
