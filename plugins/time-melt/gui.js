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

// plugins-src/time-melt-gui.js
var ACCENT = "#38bdf8";
var WINDOW_LABELS = ["1/16", "1/8", "1/4", "1/2", "1 Bar", "2 Bars"];
var WINDOW_BEATS = [0.25, 0.5, 1, 2, 4, 8];
async function createGui(plugin) {
  const node = plugin.audioNode;
  let infoMap = {};
  let values = {};
  try {
    const [rawInfo, rawValues] = await Promise.all([node.getParameterInfo(), node.getParameterValues(false)]);
    infoMap = rawInfo || {};
    values = rawValues || {};
  } catch (err) {
    console.warn("TimeMelt GUI could not read parameters", err);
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
  let curWindow = Math.max(0, Math.min(5, Math.round(initial("window"))));
  let curBand = Math.max(0, Math.min(1, Math.round(initial("band"))));
  const root = studioPanel("TimeMelt", ACCENT, "Half-time loop engine. 0.5x speed, crossfaded windows and band split.");
  root.style.minWidth = "0";
  root.style.background = "linear-gradient(180deg, rgba(16,30,48,0.98), rgba(7,12,22,0.99))";
  root.style.borderColor = "rgba(56,189,248,0.24)";
  const readout = document.createElement("div");
  readout.style.cssText = 'display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:4px 8px;min-width:0;padding:6px 9px;border-radius:8px;border:1px solid rgba(56,189,248,0.2);background:rgba(0,0,0,0.28);font-family:"JetBrains Mono",ui-monospace,monospace;';
  const readoutMain = document.createElement("span");
  readoutMain.style.cssText = "flex:1 1 auto;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-size:9.5px;font-weight:700;color:#e0f2fe;";
  const readoutRate = document.createElement("span");
  readoutRate.style.cssText = "flex:none;white-space:nowrap;font-size:9px;font-weight:700;color:#38bdf8;";
  readout.append(readoutMain, readoutRate);
  root.appendChild(readout);
  const canvas = document.createElement("canvas");
  canvas.width = 520;
  canvas.height = 160;
  canvas.style.cssText = "display:block;width:100%;height:auto;border-radius:10px;border:1px solid rgba(56,189,248,0.18);background:radial-gradient(120% 120% at 50% 0%, rgba(14,48,78,0.75), rgba(5,9,16,0.96));";
  canvas.setAttribute("aria-label", "TimeMelt loop window crossfade visualizer");
  root.appendChild(canvas);
  root.appendChild(sectionLabel("Loop Window", "#8d98ab"));
  const windowGrid = document.createElement("div");
  windowGrid.className = "pp-window-grid";
  windowGrid.style.cssText = "display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:4px;min-width:0;";
  const windowButtons = [];
  const paintWindows = () => {
    windowButtons.forEach((btn, idx) => {
      const on = idx === curWindow;
      btn.style.borderColor = on ? ACCENT : "rgba(255,255,255,0.1)";
      btn.style.background = on ? "color-mix(in srgb, #38bdf8 20%, transparent)" : "rgba(255,255,255,0.04)";
      btn.style.color = on ? "#e0f2fe" : "#93a4ba";
      btn.setAttribute("aria-pressed", String(on));
    });
  };
  WINDOW_LABELS.forEach((label, idx) => {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.textContent = label;
    btn.style.cssText = 'min-height:34px;padding:0 4px;border-radius:8px;border:1px solid rgba(255,255,255,0.1);background:rgba(255,255,255,0.04);color:#93a4ba;font-family:"JetBrains Mono",ui-monospace,monospace;font-size:10px;font-weight:700;cursor:pointer;touch-action:manipulation;';
    btn.addEventListener("click", () => {
      curWindow = idx;
      send("window", idx);
      paintWindows();
      updateReadout();
    });
    windowButtons.push(btn);
    windowGrid.appendChild(btn);
  });
  root.appendChild(windowGrid);
  const bandChooser = choiceRow("Band Split", ["Low", "High"], curBand, "#a78bfa", (index) => {
    curBand = index;
    send("band", index);
    updateReadout();
  });
  root.appendChild(bandChooser.el);
  if (infos.get("tempo")) infos.get("tempo").format = (v) => `${Math.round(v)} BPM`;
  if (infos.get("smooth")) infos.get("smooth").format = (v) => `${Math.round(v * 100)}%`;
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
  addSlider("smooth", "#818cf8");
  addSlider("mix", "#f2ede2");
  root.appendChild(grid);
  const valueOf = (id, fallback) => {
    const row = rows.get(id);
    return row && Number.isFinite(row.entry.value) ? row.entry.value : initial(id) || fallback;
  };
  const updateReadout = () => {
    const tempo = Math.max(70, Math.min(180, valueOf("tempo", 120)));
    const beats = WINDOW_BEATS[curWindow] ?? 2;
    const secs = (60 / tempo * beats).toFixed(2);
    readoutMain.textContent = `${WINDOW_LABELS[curWindow]} \xB7 ${secs} s \xB7 ${curBand === 0 ? "LOW BAND" : "HIGH BAND"}`;
    readoutMain.title = `Loop window ${WINDOW_LABELS[curWindow]} at ${Math.round(tempo)} BPM`;
    readoutRate.textContent = "0.5\xD7 \xB7 \u221212.0 st";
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
    if (data.id === "window") {
      curWindow = Math.max(0, Math.min(5, Math.round(value)));
      paintWindows();
      updateReadout();
    } else if (data.id === "band") {
      curBand = Math.max(0, Math.min(1, Math.round(value)));
      bandChooser.setIndex(curBand);
      updateReadout();
    } else if (data.id === "tempo") {
      updateReadout();
    }
  };
  node.addEventListener("wam-automation", onAutomation);
  const ctx = canvas.getContext("2d");
  let raf = 0;
  let alive = true;
  let t = 0;
  let shownPhase = 0;
  let paintCount = 0;
  const draw = () => {
    if (!alive) return;
    t += 0.016;
    const meter = typeof node.getMeterState === "function" ? node.getMeterState() : { phase: 0, windowSec: 1 };
    const phase = Number.isFinite(meter.phase) ? meter.phase : 0;
    shownPhase += (phase - shownPhase) * 0.2;
    if (paintCount++ % 12 === 0) updateReadout();
    if (ctx) {
      const w = canvas.width;
      const h = canvas.height;
      ctx.clearRect(0, 0, w, h);
      const padX = 18;
      const padY = 18;
      const plotW = w - padX * 2;
      const plotH = h - padY * 2 - 24;
      const x0 = padX;
      const x1 = padX + plotW;
      const midY = padY + plotH * 0.5;
      ctx.fillStyle = "rgba(255,255,255,0.025)";
      ctx.fillRect(x0, padY, plotW, plotH);
      ctx.strokeStyle = "rgba(56,189,248,0.12)";
      ctx.lineWidth = 1;
      for (let i = 0; i <= 4; i++) {
        const x = x0 + plotW * i / 4;
        ctx.beginPath();
        ctx.moveTo(x, padY);
        ctx.lineTo(x, padY + plotH);
        ctx.stroke();
      }
      ctx.beginPath();
      ctx.moveTo(x0, midY);
      ctx.lineTo(x1, midY);
      ctx.stroke();
      const curX = x0 + shownPhase * plotW;
      const prevX = x0 + (shownPhase + 1) % 1 * plotW;
      const drawWindow = (cx, color, strength) => {
        const ww = plotW * 0.5;
        const left = cx - ww * 0.5;
        if (left + ww < x0 || left > x1) return;
        const grad = ctx.createLinearGradient(left, 0, left + ww, 0);
        grad.addColorStop(0, `rgba(56,189,248,0)`);
        grad.addColorStop(0.5, color);
        grad.addColorStop(1, `rgba(56,189,248,0)`);
        ctx.globalAlpha = strength;
        ctx.fillStyle = grad;
        ctx.fillRect(Math.max(x0, left), padY + 14, Math.min(ww, x1 - left), plotH - 28);
        ctx.globalAlpha = 1;
      };
      drawWindow(curX, "rgba(56,189,248,0.28)", 1 - shownPhase * 0.5);
      drawWindow(prevX, "rgba(129,140,248,0.22)", shownPhase * 0.5 + 0.2);
      ctx.beginPath();
      for (let i = 0; i <= 160; i++) {
        const u = i / 160;
        const x = x0 + u * plotW;
        const env = Math.sin(u * Math.PI);
        const y = midY + Math.sin(u * Math.PI * 7 + t * 1.2) * env * plotH * 0.28;
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.strokeStyle = "rgba(125,211,252,0.78)";
      ctx.lineWidth = 2;
      ctx.lineJoin = "round";
      ctx.stroke();
      ctx.beginPath();
      for (let i = 0; i <= 100; i++) {
        const u = i / 100;
        const env = Math.sin(u * Math.PI * 0.5);
        const x = x0 + u * plotW;
        const y = padY + plotH - env * plotH * 0.82;
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.strokeStyle = "rgba(167,139,250,0.7)";
      ctx.lineWidth = 1.5;
      ctx.setLineDash([5, 4]);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.strokeStyle = "rgba(226,232,240,0.6)";
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(curX, padY);
      ctx.lineTo(curX, padY + plotH);
      ctx.stroke();
      ctx.fillStyle = "#38bdf8";
      ctx.beginPath();
      ctx.arc(curX, padY, 4, 0, Math.PI * 2);
      ctx.fill();
      ctx.font = '700 9px "JetBrains Mono", ui-monospace, monospace';
      ctx.fillStyle = "#7dd3fc";
      ctx.textAlign = "left";
      ctx.textBaseline = "top";
      ctx.fillText("LOOP A", x0, 4);
      ctx.fillStyle = "#a78bfa";
      ctx.textAlign = "right";
      ctx.fillText("CROSSFADE", x1, 4);
      ctx.fillStyle = "rgba(148,163,184,0.8)";
      ctx.textAlign = "center";
      ctx.textBaseline = "bottom";
      ctx.fillText("0.5\xD7 SPEED \xB7 \u221212 ST", w / 2, h - 4);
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
