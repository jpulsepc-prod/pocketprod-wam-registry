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

// plugins-src/808-diablo-gui.js
var ACCENT = "#f43f5e";
async function createGui(plugin) {
  const node = plugin.audioNode;
  let infoMap = {};
  let values = {};
  try {
    const [rawInfo, rawValues] = await Promise.all([node.getParameterInfo(), node.getParameterValues(false)]);
    infoMap = rawInfo || {};
    values = rawValues || {};
  } catch (err) {
    console.warn("808 Diablo GUI could not read parameters", err);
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
  let curClip = Math.max(0, Math.min(1, Math.round(initial("clipMode"))));
  const root = studioPanel("808 Diablo", ACCENT, "Dual-envelope transient designer into a Soft / Hard 808 clipper and sub boost.");
  root.style.minWidth = "0";
  root.style.background = "linear-gradient(180deg, rgba(48,16,26,0.98), rgba(16,6,10,0.99))";
  root.style.borderColor = "rgba(244,63,94,0.24)";
  const readout = document.createElement("div");
  readout.style.cssText = 'display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:4px 8px;min-width:0;padding:6px 9px;border-radius:8px;border:1px solid rgba(244,63,94,0.22);background:rgba(0,0,0,0.28);font-family:"JetBrains Mono",ui-monospace,monospace;';
  const readoutMain = document.createElement("span");
  readoutMain.style.cssText = "flex:1 1 auto;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-size:9.5px;font-weight:700;color:#ffe4e6;";
  const readoutRight = document.createElement("span");
  readoutRight.style.cssText = "flex:none;white-space:nowrap;font-size:9px;font-weight:700;color:#fb7185;";
  readout.append(readoutMain, readoutRight);
  root.appendChild(readout);
  const canvas = document.createElement("canvas");
  canvas.width = 520;
  canvas.height = 156;
  canvas.style.cssText = "display:block;width:100%;height:auto;border-radius:10px;border:1px solid rgba(244,63,94,0.22);background:radial-gradient(120% 120% at 50% 0%, rgba(74,22,36,0.72), rgba(12,5,8,0.97));";
  canvas.setAttribute("aria-label", "808 Diablo dual envelope visualizer");
  root.appendChild(canvas);
  root.appendChild(sectionLabel("808 Clipper", "#8d98ab"));
  const clipChooser = choiceRow("Clipper Curve", ["Soft", "Hard"], curClip, ACCENT, (index) => {
    curClip = index;
    send("clipMode", index);
    updateReadout();
  });
  root.appendChild(clipChooser.el);
  if (infos.get("punch")) infos.get("punch").format = (v) => `${v >= 0 ? "+" : ""}${v.toFixed(1)} dB`;
  if (infos.get("sustain")) infos.get("sustain").format = (v) => `${v >= 0 ? "+" : ""}${v.toFixed(1)} dB`;
  if (infos.get("sub")) infos.get("sub").format = (v) => `${Math.round(v * 100)}%`;
  root.appendChild(sectionLabel("Transient + Sub", "#8d98ab"));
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
  addSlider("punch", "#fb7185");
  addSlider("sustain", "#f97316");
  addSlider("sub", "#f43f5e");
  root.appendChild(grid);
  const valueOf = (id, fallback) => {
    const row = rows.get(id);
    return row && Number.isFinite(row.entry.value) ? row.entry.value : initial(id) || fallback;
  };
  const updateReadout = () => {
    const punch = valueOf("punch", 5);
    const sustain = valueOf("sustain", 2);
    readoutMain.textContent = `TRANSIENT DESIGNER \xB7 PUNCH ${punch >= 0 ? "+" : ""}${punch.toFixed(1)} dB`;
    readoutMain.title = `Punch ${punch.toFixed(1)} dB, Sustain ${sustain.toFixed(1)} dB`;
    readoutRight.textContent = `${curClip === 0 ? "SOFT" : "HARD"} 808 \xB7 SUB ${Math.round(valueOf("sub", 0.25) * 100)}%`;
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
    if (data.id === "clipMode") {
      curClip = Math.max(0, Math.min(1, Math.round(value)));
      clipChooser.setIndex(curClip);
      updateReadout();
      return;
    }
    for (const row of controls) {
      if (row.entry.info.id === data.id) row.setValue(value);
    }
    updateReadout();
  };
  node.addEventListener("wam-automation", onAutomation);
  const ctx = canvas.getContext("2d");
  const fastHist = [];
  const slowHist = [];
  let raf = 0;
  let alive = true;
  let paintCount = 0;
  let lastTransient = 0;
  const draw = () => {
    if (!alive) return;
    const meter = typeof node.getMeterState === "function" ? node.getMeterState() : { fast: 0, slow: 0, transient: 0 };
    const fast = Math.max(0, Number(meter.fast) || 0);
    const slow = Math.max(0, Number(meter.slow) || 0);
    lastTransient = Math.max(0, Math.min(1, Number(meter.transient) || 0));
    fastHist.push(fast);
    slowHist.push(slow);
    if (fastHist.length > 96) fastHist.shift();
    if (slowHist.length > 96) slowHist.shift();
    if (paintCount++ % 20 === 0) updateReadout();
    if (ctx) {
      const w = canvas.width;
      const h = canvas.height;
      const padL = 18;
      const padR = 18;
      const padT = 24;
      const padB = 24;
      const plotW = w - padL - padR;
      const plotH = h - padT - padB;
      ctx.clearRect(0, 0, w, h);
      ctx.fillStyle = "rgba(255,255,255,0.025)";
      ctx.fillRect(padL, padT, plotW, plotH);
      ctx.strokeStyle = "rgba(244,63,94,0.1)";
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
      const n = fastHist.length;
      const ax = padL + plotW - (n - 1) / Math.max(1, n - 1) * plotW;
      void ax;
      const plotLine = (hist, color, fill) => {
        if (hist.length < 2) return;
        ctx.beginPath();
        for (let i = 0; i < hist.length; i++) {
          const x = padL + i / 95 * plotW;
          const y = padT + plotH - Math.min(1, hist[i] * 1.7) * plotH * 0.9;
          if (i === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
        ctx.strokeStyle = color;
        ctx.lineWidth = fill;
        ctx.lineJoin = "round";
        ctx.stroke();
      };
      plotLine(slowHist, "#f97316", 2.2);
      plotLine(fastHist, "#fda4af", 1.8);
      ctx.fillStyle = "rgba(244,63,94,0.18)";
      ctx.fillRect(padL, padT, plotW * lastTransient, plotH);
      ctx.fillStyle = "#f43f5e";
      ctx.fillRect(padL, padT + plotH + 6, plotW * lastTransient, 3);
      ctx.font = '700 9px "JetBrains Mono", ui-monospace, monospace';
      ctx.textBaseline = "top";
      ctx.fillStyle = "#fda4af";
      ctx.textAlign = "left";
      ctx.fillText(`FAST ATTACK \xB7 SLOW BODY \xB7 TRANSIENT ${Math.round(lastTransient * 100)}%`, padL, 6);
      ctx.fillStyle = "#ffe4e6";
      ctx.textAlign = "right";
      ctx.fillText(curClip === 0 ? "SOFT CLIP" : "HARD CLIP", w - padR, 6);
      ctx.fillStyle = "rgba(253,164,175,0.78)";
      ctx.textBaseline = "bottom";
      ctx.textAlign = "left";
      ctx.fillText("PINK FAST \xB7 ORANGE SLOW", padL, h - 6);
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
