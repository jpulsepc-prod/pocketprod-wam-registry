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

// plugins-src/sliceloop-16-gui.js
var ACCENT = "#a3e635";
var STEP_CHOICES = ["Normal", "Reverse", "1/32 Stutter", "Tape Stop", "Bandpass Filter"];
var STEP_SHORT = ["N", "REV", "1/32", "STOP", "BP"];
var STEP_COLORS = ["#94a3b8", "#f472b6", "#fbbf24", "#fb923c", "#38bdf8"];
var DEFAULT_STEPS = [0, 0, 1, 0, 0, 2, 0, 0, 0, 0, 1, 0, 0, 3, 0, 4];
async function createGui(plugin) {
  const node = plugin.audioNode;
  let infoMap = {};
  let values = {};
  try {
    const [rawInfo, rawValues] = await Promise.all([node.getParameterInfo(), node.getParameterValues(false)]);
    infoMap = rawInfo || {};
    values = rawValues || {};
  } catch (err) {
    console.warn("SliceLoop 16 GUI could not read parameters", err);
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
  const steps = [];
  for (let i = 0; i < 16; i++) {
    const id = "s" + i;
    const rawVal = values[id]?.value;
    const fallback = infos.has(id) ? infos.get(id).defaultValue : DEFAULT_STEPS[i];
    steps.push(Math.max(0, Math.min(4, Math.round(Number.isFinite(rawVal) ? rawVal : fallback))));
  }
  let selectedStep = 0;
  const root = studioPanel("SliceLoop 16", ACCENT, "Tempo-synced 16-step buffer slicer with five per-step effects.");
  root.style.minWidth = "0";
  root.style.background = "linear-gradient(180deg, rgba(22,34,18,0.98), rgba(8,12,7,0.99))";
  root.style.borderColor = "rgba(163,230,53,0.24)";
  const readout = document.createElement("div");
  readout.style.cssText = 'display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:4px 8px;min-width:0;padding:6px 9px;border-radius:8px;border:1px solid rgba(163,230,53,0.2);background:rgba(0,0,0,0.28);font-family:"JetBrains Mono",ui-monospace,monospace;';
  const readoutMain = document.createElement("span");
  readoutMain.style.cssText = "flex:1 1 auto;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-size:9.5px;font-weight:700;color:#ecfccb;";
  const readoutRight = document.createElement("span");
  readoutRight.style.cssText = "flex:none;white-space:nowrap;font-size:9px;font-weight:700;color:#a3e635;";
  readout.append(readoutMain, readoutRight);
  root.appendChild(readout);
  const canvas = document.createElement("canvas");
  canvas.width = 520;
  canvas.height = 156;
  canvas.style.cssText = "display:block;width:100%;height:auto;border-radius:10px;border:1px solid rgba(163,230,53,0.2);background:radial-gradient(120% 120% at 50% 0%, rgba(34,58,22,0.72), rgba(6,9,5,0.97));";
  canvas.setAttribute("aria-label", "SliceLoop 16 live 16-step buffer visualizer");
  root.appendChild(canvas);
  root.appendChild(sectionLabel("16-Step Pattern", "#8d98ab"));
  const stepGrid = document.createElement("div");
  stepGrid.className = "pp-step-grid";
  stepGrid.style.cssText = "display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:4px;min-width:0;";
  const stepButtons = [];
  const paintSteps = () => {
    stepButtons.forEach((entry, idx) => {
      const on = idx === selectedStep;
      const mode = steps[idx];
      const color = STEP_COLORS[mode];
      entry.btn.style.borderColor = on ? ACCENT : "rgba(255,255,255,0.1)";
      entry.btn.style.background = on ? "color-mix(in srgb, #a3e635 18%, transparent)" : "rgba(255,255,255,0.04)";
      entry.modeEl.textContent = STEP_SHORT[mode];
      entry.modeEl.style.color = color;
      entry.btn.setAttribute("aria-pressed", String(on));
      entry.btn.setAttribute("aria-label", `Step ${idx + 1}: ${STEP_CHOICES[mode]}`);
    });
  };
  for (let i = 0; i < 16; i++) {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.style.cssText = 'display:flex;flex-direction:column;align-items:center;justify-content:center;gap:1px;min-height:44px;padding:2px 2px;border-radius:8px;border:1px solid rgba(255,255,255,0.1);background:rgba(255,255,255,0.04);font-family:"JetBrains Mono",ui-monospace,monospace;cursor:pointer;touch-action:manipulation;line-height:1.05;min-width:0;';
    const numEl = document.createElement("span");
    numEl.textContent = String(i + 1).padStart(2, "0");
    numEl.style.cssText = "font-size:8px;font-weight:600;color:#7d8a9c;";
    const modeEl = document.createElement("span");
    modeEl.style.cssText = "font-size:9.5px;font-weight:700;";
    btn.append(numEl, modeEl);
    btn.addEventListener("click", () => {
      selectedStep = i;
      modeChooser.setIndex(steps[selectedStep]);
      modeChooser.el.firstChild.textContent = `Step ${selectedStep + 1} Mode`;
      paintSteps();
      updateReadout();
    });
    stepButtons.push({ btn, numEl, modeEl });
    stepGrid.appendChild(btn);
  }
  const paintStepLabels = () => {
    stepButtons.forEach((entry, idx) => {
      entry.modeEl.textContent = STEP_SHORT[steps[idx]];
    });
  };
  root.appendChild(stepGrid);
  const modeChooser = choiceRow("Step 1 Mode", STEP_CHOICES, steps[0], ACCENT, (index) => {
    steps[selectedStep] = index;
    send("s" + selectedStep, index);
    paintSteps();
    updateReadout();
  });
  root.appendChild(modeChooser.el);
  paintStepLabels();
  paintSteps();
  if (infos.get("tempo")) infos.get("tempo").format = (v) => `${Math.round(v)} BPM`;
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
  addSlider("mix", "#f2ede2");
  root.appendChild(grid);
  const valueOf = (id, fallback) => {
    const row = rows.get(id);
    return row && Number.isFinite(row.entry.value) ? row.entry.value : initial(id) || fallback;
  };
  const updateReadout = () => {
    const tempo = Math.max(70, Math.min(180, valueOf("tempo", 120)));
    readoutMain.textContent = `${Math.round(tempo)} BPM \xB7 STEP ${selectedStep + 1} ${STEP_CHOICES[steps[selectedStep]].toUpperCase()}`;
    readoutMain.title = `Step ${selectedStep + 1}: ${STEP_CHOICES[steps[selectedStep]]}`;
    readoutRight.textContent = "16 STEPS \xB7 1 BAR";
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
    if (/^s\d+$/.test(data.id)) {
      const idx = parseInt(data.id.slice(1), 10);
      if (idx >= 0 && idx < 16) {
        steps[idx] = Math.max(0, Math.min(4, Math.round(value)));
        paintStepLabels();
        paintSteps();
        if (idx === selectedStep) modeChooser.setIndex(steps[idx]);
        updateReadout();
      }
      return;
    }
    for (const row of controls) {
      if (row.entry.info.id === data.id) row.setValue(value);
    }
    updateReadout();
  };
  node.addEventListener("wam-automation", onAutomation);
  const ctx = canvas.getContext("2d");
  let raf = 0;
  let alive = true;
  let lastPlaying = -1;
  let paintCount = 0;
  const draw = () => {
    if (!alive) return;
    const meter = typeof node.getMeterState === "function" ? node.getMeterState() : { step: 0, phase: 0 };
    const mStep = Number.isFinite(meter.step) ? (Math.round(meter.step) % 16 + 16) % 16 : 0;
    const mPhase = Number.isFinite(meter.phase) ? Math.max(0, Math.min(1, meter.phase)) : 0;
    if (mStep !== lastPlaying) {
      if (lastPlaying >= 0 && stepButtons[lastPlaying]) stepButtons[lastPlaying].btn.style.outline = "";
      const btn = stepButtons[mStep] && stepButtons[mStep].btn;
      if (btn) {
        btn.style.outline = "2px solid rgba(255,255,255,0.68)";
        btn.style.outlineOffset = "-2px";
      }
      lastPlaying = mStep;
    }
    if (paintCount++ % 20 === 0) updateReadout();
    if (ctx) {
      const w = canvas.width;
      const h = canvas.height;
      const padL = 16;
      const padR = 16;
      const padT = 24;
      const padB = 24;
      const plotW = w - padL - padR;
      const plotH = h - padT - padB;
      const colW = plotW / 16;
      ctx.clearRect(0, 0, w, h);
      ctx.fillStyle = "rgba(255,255,255,0.025)";
      ctx.fillRect(padL, padT, plotW, plotH);
      for (let i = 0; i < 16; i++) {
        const x0 = padL + i * colW;
        const mode = steps[i];
        const color = STEP_COLORS[mode];
        const cx = x0 + colW * 0.5;
        const cy = padT + plotH * 0.5;
        ctx.fillStyle = mode === 0 ? "rgba(255,255,255,0.015)" : "rgba(255,255,255,0.045)";
        if (mode !== 0) {
          ctx.globalAlpha = 1;
          ctx.fillStyle = `${color}1f`;
        }
        ctx.fillRect(x0 + 1, padT + 2, colW - 2, plotH - 4);
        ctx.strokeStyle = "rgba(255,255,255,0.09)";
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(x0, padT);
        ctx.lineTo(x0, padT + plotH);
        ctx.stroke();
        ctx.strokeStyle = color;
        ctx.lineWidth = 2;
        ctx.lineCap = "round";
        ctx.lineJoin = "round";
        ctx.beginPath();
        if (mode === 0) {
          for (let k = 0; k <= 16; k++) {
            const u = k / 16;
            const x = x0 + colW * 0.18 + u * colW * 0.64;
            const y = cy + Math.sin(u * Math.PI * 2) * plotH * 0.2;
            if (k === 0) ctx.moveTo(x, y);
            else ctx.lineTo(x, y);
          }
          ctx.stroke();
        } else if (mode === 1) {
          const xa = x0 + colW * 0.24;
          const xb = x0 + colW * 0.76;
          ctx.moveTo(xb, cy + plotH * 0.22);
          ctx.lineTo(xa, cy - plotH * 0.22);
          ctx.moveTo(xa, cy - plotH * 0.22);
          ctx.lineTo(xa + colW * 0.2, cy - plotH * 0.08);
          ctx.moveTo(xa, cy - plotH * 0.22);
          ctx.lineTo(xa + colW * 0.06, cy - plotH * 0.02);
          ctx.stroke();
        } else if (mode === 2) {
          const xa = x0 + colW * 0.26;
          const xb = x0 + colW * 0.74;
          ctx.moveTo(xa, cy + plotH * 0.18);
          ctx.lineTo(xa, cy - plotH * 0.18);
          ctx.lineTo(xa + colW * 0.16, cy - plotH * 0.18);
          ctx.lineTo(xa + colW * 0.16, cy + plotH * 0.18);
          ctx.lineTo(xb, cy + plotH * 0.18);
          ctx.lineTo(xb, cy - plotH * 0.18);
          ctx.stroke();
        } else if (mode === 3) {
          const xa = x0 + colW * 0.24;
          const xb = x0 + colW * 0.76;
          for (let k = 0; k <= 14; k++) {
            const u = k / 14;
            const x = xa + u * (xb - xa);
            const y = cy - plotH * 0.2 + Math.pow(u, 2.4) * plotH * 0.42;
            if (k === 0) ctx.moveTo(x, y);
            else ctx.lineTo(x, y);
          }
          ctx.stroke();
        } else {
          const xa = x0 + colW * 0.2;
          const xb = x0 + colW * 0.8;
          for (let k = 0; k <= 16; k++) {
            const u = k / 16;
            const x = xa + u * (xb - xa);
            const y = cy + plotH * 0.16 - Math.sin(u * Math.PI) * plotH * 0.34;
            if (k === 0) ctx.moveTo(x, y);
            else ctx.lineTo(x, y);
          }
          ctx.stroke();
        }
      }
      const ax = padL + mStep * colW;
      ctx.fillStyle = "rgba(163,230,53,0.12)";
      ctx.fillRect(ax + 1, padT + 2, colW - 2, plotH - 4);
      ctx.strokeStyle = ACCENT;
      ctx.lineWidth = 1.6;
      ctx.strokeRect(ax + 0.5, padT + 1.5, colW - 1, plotH - 3);
      const px = padL + (mStep + mPhase) / 16 * plotW;
      ctx.strokeStyle = "rgba(255,255,255,0.65)";
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(px, padT);
      ctx.lineTo(px, padT + plotH);
      ctx.stroke();
      ctx.fillStyle = "#f7fee7";
      ctx.beginPath();
      ctx.arc(px, padT, 3.4, 0, Math.PI * 2);
      ctx.fill();
      ctx.font = '700 9px "JetBrains Mono", ui-monospace, monospace';
      ctx.fillStyle = "#bef264";
      ctx.textAlign = "left";
      ctx.textBaseline = "top";
      ctx.fillText("16TH BUFFER \xB7 1/16 GRID", padL, 6);
      ctx.fillStyle = "#ecfccb";
      ctx.textAlign = "right";
      ctx.fillText(`${Math.round(valueOf("tempo", 120))} BPM`, w - padR, 6);
      ctx.fillStyle = "rgba(190,242,100,0.8)";
      ctx.textBaseline = "bottom";
      ctx.textAlign = "left";
      ctx.fillText(`STEP ${String(mStep + 1).padStart(2, "0")} \xB7 ${STEP_CHOICES[steps[mStep]].toUpperCase()}`, padL, h - 6);
      ctx.textAlign = "right";
      ctx.fillText(`SELECTED ${String(selectedStep + 1).padStart(2, "0")}`, w - padR, h - 6);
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
