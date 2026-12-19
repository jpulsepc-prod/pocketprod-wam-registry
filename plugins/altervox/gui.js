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

// plugins-src/altervox-gui.js
async function createGui(plugin) {
  const node = plugin.audioNode;
  const ACCENT = "#f472b6";
  let infoMap = {};
  let values = {};
  try {
    const [rawInfo, rawValues] = await Promise.all([node.getParameterInfo(), node.getParameterValues(false)]);
    infoMap = rawInfo || {};
    values = rawValues || {};
  } catch (err) {
    console.warn("AlterVox GUI could not read parameters", err);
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
  const root = studioPanel("AlterVox", ACCENT, "Granular Pitch and Formant shifter with Free, Quantize / Robot lock, tube Drive and Mix.");
  root.style.minWidth = "0";
  root.style.background = "linear-gradient(180deg, rgba(44,20,36,0.98), rgba(13,6,11,0.99))";
  root.style.borderColor = "rgba(244,114,182,0.24)";
  const readout = document.createElement("div");
  readout.style.cssText = 'display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:4px 8px;min-width:0;padding:6px 9px;border-radius:8px;border:1px solid rgba(244,114,182,0.22);background:rgba(0,0,0,0.28);font-family:"JetBrains Mono",ui-monospace,monospace;';
  const readoutMain = document.createElement("span");
  readoutMain.style.cssText = "flex:1 1 auto;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-size:9.5px;font-weight:700;color:#fce7f3;";
  const readoutRight = document.createElement("span");
  readoutRight.style.cssText = "flex:none;white-space:nowrap;font-size:9px;font-weight:700;color:#f472b6;";
  readout.append(readoutMain, readoutRight);
  root.appendChild(readout);
  const canvas = document.createElement("canvas");
  canvas.width = 520;
  canvas.height = 164;
  canvas.style.cssText = "display:block;width:100%;height:auto;border-radius:10px;border:1px solid rgba(244,114,182,0.22);background:radial-gradient(120% 120% at 50% 0%, rgba(74,22,54,0.72), rgba(12,5,10,0.97));";
  canvas.setAttribute("aria-label", "AlterVox granular pitch and formant visualizer");
  root.appendChild(canvas);
  let curMode = Math.max(0, Math.min(2, Math.round(initial("mode"))));
  const modeChooser = choiceRow("Pitch Mode", ["Free", "Quantize", "Robot"], curMode, ACCENT, (index) => {
    curMode = index;
    send("mode", index);
    updateReadout();
  });
  root.appendChild(modeChooser.el);
  if (infos.get("pitch")) infos.get("pitch").format = (v) => `${v >= 0 ? "+" : ""}${v.toFixed(1)} st`;
  if (infos.get("formant")) infos.get("formant").format = (v) => `${v >= 0 ? "+" : ""}${v.toFixed(1)} st`;
  if (infos.get("drive")) infos.get("drive").format = (v) => `${Math.round(v * 100)}%`;
  if (infos.get("mix")) infos.get("mix").format = (v) => `${Math.round(v * 100)}%`;
  root.appendChild(sectionLabel("Vocal Shifter", "#8d98ab"));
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
  addSlider("pitch", "#f472b6");
  addSlider("formant", "#22d3ee");
  addSlider("drive", "#fb923c");
  addSlider("mix", "#f2ede2");
  root.appendChild(grid);
  const valueOf = (id, fallback) => {
    const row = rows.get(id);
    return row && Number.isFinite(row.entry.value) ? row.entry.value : initial(id) || fallback;
  };
  const updateReadout = () => {
    const pitch = valueOf("pitch", 0);
    const formant = valueOf("formant", 0);
    const mix = valueOf("mix", 1);
    readoutMain.textContent = `PITCH ${pitch >= 0 ? "+" : ""}${pitch.toFixed(1)} st \xB7 FORMANT ${formant >= 0 ? "+" : ""}${formant.toFixed(1)} st`;
    readoutMain.title = "Granular pitch and formant shift";
    readoutRight.textContent = `${{ 0: "FREE", 1: "QUANTIZE", 2: "ROBOT" }[curMode]} \xB7 MIX ${Math.round(mix * 100)}%`;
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
    if (data.id === "mode") {
      curMode = Math.max(0, Math.min(2, Math.round(value)));
      modeChooser.setIndex(curMode);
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
  let raf = 0;
  let alive = true;
  let t = 0;
  const levelShown = { v: 0 };
  const draw = () => {
    if (!alive) return;
    t += 0.016;
    const meter = typeof node.getMeterState === "function" ? node.getMeterState() : { level: 0 };
    const lv = Math.max(0, Math.min(1, Number.isFinite(meter.level) ? meter.level : 0));
    levelShown.v += (lv - levelShown.v) * 0.15;
    const pitch = valueOf("pitch", 0);
    const formant = valueOf("formant", 0);
    const drive = valueOf("drive", 0.25);
    const amp = 0.42 + 0.38 * levelShown.v;
    const pitchRatio = Math.pow(2, (curMode === 0 ? pitch : Math.round(pitch)) / 12);
    const formantRatio = Math.pow(2, formant / 12);
    if (ctx) {
      const w = canvas.width;
      const h = canvas.height;
      const padL = 22;
      const padR = 22;
      const padT = 24;
      const padB = 25;
      const plotW = w - padL - padR;
      const plotH = h - padT - padB;
      const midY = padT + plotH * 0.48;
      ctx.clearRect(0, 0, w, h);
      ctx.fillStyle = "rgba(255,255,255,0.025)";
      ctx.fillRect(padL, padT, plotW, plotH);
      ctx.strokeStyle = "rgba(255,255,255,0.12)";
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(padL, midY);
      ctx.lineTo(padL + plotW, midY);
      ctx.stroke();
      ctx.beginPath();
      for (let i = 0; i <= 140; i++) {
        const u = i / 140;
        const y = midY - Math.sin(u * Math.PI * 2 * 3 + t * 1.5) * plotH * 0.22 * amp;
        if (i === 0) ctx.moveTo(padL + u * plotW, y);
        else ctx.lineTo(padL + u * plotW, y);
      }
      ctx.strokeStyle = "rgba(255,255,255,0.16)";
      ctx.lineWidth = 1.2;
      ctx.stroke();
      ctx.beginPath();
      for (let i = 0; i <= 180; i++) {
        const u = i / 180;
        const phase = u * Math.PI * 2 * 3 * pitchRatio + t * 2.1;
        let s = Math.sin(phase);
        if (curMode === 2) s = Math.tanh(s * 4.5) * 0.86;
        else if (curMode === 1) s = Math.sin(Math.round(phase * 2) / 2);
        const gEnv = 0.78 + 0.22 * Math.sin(u * Math.PI * 6 - t * 3);
        const y = midY - s * plotH * 0.36 * amp * gEnv;
        if (i === 0) ctx.moveTo(padL + u * plotW, y);
        else ctx.lineTo(padL + u * plotW, y);
      }
      const grad = ctx.createLinearGradient(padL, 0, padL + plotW, 0);
      grad.addColorStop(0, "#f472b6");
      grad.addColorStop(1, "#22d3ee");
      ctx.strokeStyle = grad;
      ctx.lineWidth = 2.4;
      ctx.lineJoin = "round";
      ctx.stroke();
      for (let g = 0; g < 4; g++) {
        const gx = padL + (g + 0.15) / 4 * plotW;
        const gw = plotW / 5.5;
        ctx.beginPath();
        ctx.moveTo(gx, h - 22);
        ctx.quadraticCurveTo(gx + gw / 2, h - 52, gx + gw, h - 22);
        ctx.strokeStyle = "rgba(244,114,182,0.28)";
        ctx.lineWidth = 1.2;
        ctx.stroke();
      }
      const baseF = [650, 1100, 2600];
      for (let f = 0; f < 3; f++) {
        const freq = Math.max(150, Math.min(7500, baseF[f] * formantRatio));
        const u = Math.log(freq / 150) / Math.log(7500 / 150);
        const fx = padL + u * plotW;
        const bar = plotH * (0.2 + 0.06 * f);
        ctx.fillStyle = "rgba(34,211,238,0.36)";
        ctx.fillRect(fx - 2, midY - bar * 0.9, 4, bar * 1.8);
        ctx.fillStyle = "rgba(165,243,252,0.8)";
        ctx.font = '700 7.5px "JetBrains Mono", ui-monospace, monospace';
        ctx.textAlign = "center";
        ctx.textBaseline = "top";
        ctx.fillText("F" + (f + 1), fx, padT + 2);
      }
      ctx.font = '700 9px "JetBrains Mono", ui-monospace, monospace';
      ctx.textBaseline = "top";
      ctx.fillStyle = "#f9a8d4";
      ctx.textAlign = "left";
      ctx.fillText(`GRANULAR SHIFT \xB7 GRAIN ${GRAIN_SIZE_LABEL()}`, padL, 6);
      ctx.fillStyle = "#fce7f3";
      ctx.textAlign = "right";
      ctx.fillText(`${drive > 0.01 ? "DRIVE " + Math.round(drive * 100) + "%" : "CLEAN"} \xB7 ${formant >= 0 ? "+" : ""}${formant.toFixed(1)} st`, w - padR, 6);
    }
    raf = requestAnimationFrame(draw);
  };
  const GRAIN_SIZE_LABEL = () => "1024";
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
