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

// plugins-src/dusty-platter-gui.js
var ACCENT = "#e2a96b";
var DECADE_LABELS = ["1930s", "1940s", "1950s", "1960s", "1970s", "1980s", "1990s", "2000s"];
var DECADE_RANGES = [
  "240 Hz \u2013 3.2 kHz",
  "150 Hz \u2013 4.3 kHz",
  "95 Hz \u2013 5.6 kHz",
  "68 Hz \u2013 7.5 kHz",
  "48 Hz \u2013 9.8 kHz",
  "36 Hz \u2013 12.5 kHz",
  "28 Hz \u2013 15.5 kHz",
  "20 Hz \u2013 19 kHz"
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
    console.warn("Dusty Platter GUI could not read parameters", err);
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
  let curDecade = Math.max(0, Math.min(7, Math.round(initial("decade"))));
  const root = studioPanel("Dusty Platter", ACCENT, "Worn vinyl. Decade EQ, mechanical noise, wear, dust and warp.");
  root.style.minWidth = "0";
  root.style.background = "linear-gradient(180deg, rgba(33,27,22,0.98), rgba(13,11,9,0.99))";
  root.style.borderColor = "rgba(226,169,107,0.24)";
  const readout = document.createElement("div");
  readout.style.cssText = 'display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:4px 8px;min-width:0;padding:6px 9px;border-radius:8px;border:1px solid rgba(226,169,107,0.2);background:rgba(0,0,0,0.3);font-family:"JetBrains Mono",ui-monospace,monospace;';
  const readoutMain = document.createElement("span");
  readoutMain.style.cssText = "flex:1 1 auto;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-size:9.5px;font-weight:700;color:#f7ead9;";
  const readoutTag = document.createElement("span");
  readoutTag.style.cssText = "flex:none;white-space:nowrap;font-size:8.5px;font-weight:700;color:#e2a96b;";
  readout.append(readoutMain, readoutTag);
  root.appendChild(readout);
  const canvas = document.createElement("canvas");
  canvas.width = 520;
  canvas.height = 160;
  canvas.style.cssText = "display:block;width:100%;height:auto;border-radius:10px;border:1px solid rgba(226,169,107,0.18);background:radial-gradient(120% 120% at 25% 15%, rgba(74,53,32,0.65), rgba(8,7,6,0.98));";
  canvas.setAttribute("aria-label", "Dusty Platter spinning vinyl visualizer");
  root.appendChild(canvas);
  root.appendChild(sectionLabel("Decade EQ Curve", "#b3a18d"));
  const decadeGrid = document.createElement("div");
  decadeGrid.className = "pp-decade-grid";
  decadeGrid.style.cssText = "display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:4px;min-width:0;";
  const decadeButtons = [];
  const paintDecades = () => {
    decadeButtons.forEach((btn, idx) => {
      const on = idx === curDecade;
      btn.style.borderColor = on ? ACCENT : "rgba(255,255,255,0.1)";
      btn.style.background = on ? "rgba(226,169,107,0.18)" : "rgba(255,255,255,0.04)";
      btn.style.color = on ? "#fff4e3" : "#a29384";
      btn.setAttribute("aria-pressed", String(on));
    });
  };
  DECADE_LABELS.forEach((label, idx) => {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.textContent = label;
    btn.style.cssText = 'min-height:34px;padding:0 4px;border-radius:8px;border:1px solid rgba(255,255,255,0.1);background:rgba(255,255,255,0.04);color:#a29384;font-family:"JetBrains Mono",ui-monospace,monospace;font-size:9.5px;font-weight:700;cursor:pointer;touch-action:manipulation;';
    btn.addEventListener("click", () => {
      curDecade = idx;
      send("decade", idx);
      paintDecades();
      updateReadout();
    });
    decadeButtons.push(btn);
    decadeGrid.appendChild(btn);
  });
  root.appendChild(decadeGrid);
  if (infos.get("mechanical")) infos.get("mechanical").format = (v) => `${Math.round(v * 100)}%`;
  if (infos.get("wear")) infos.get("wear").format = (v) => `${Math.round(v * 100)}%`;
  if (infos.get("dust")) infos.get("dust").format = (v) => `${Math.round(v * 100)}%`;
  if (infos.get("warp")) infos.get("warp").format = (v) => `${Math.round(v * 100)}%`;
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
  addSlider("mechanical", "#e2a96b");
  addSlider("wear", "#fb923c");
  addSlider("dust", "#facc15");
  addSlider("warp", "#a78bfa");
  root.appendChild(grid);
  paintDecades();
  const valueOf = (id, fallback) => {
    const row = rows.get(id);
    return row && Number.isFinite(row.entry.value) ? row.entry.value : initial(id) || fallback;
  };
  const updateReadout = () => {
    readoutMain.textContent = `${DECADE_LABELS[curDecade]} CURVE \xB7 ${DECADE_RANGES[curDecade]}`;
    readoutMain.title = `${DECADE_LABELS[curDecade]} decade EQ curve`;
    readoutTag.textContent = "33\u2153 RPM";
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
    if (data.id === "decade") {
      curDecade = Math.max(0, Math.min(7, Math.round(value)));
      paintDecades();
      updateReadout();
    }
  };
  node.addEventListener("wam-automation", onAutomation);
  const ctx = canvas.getContext("2d");
  let raf = 0;
  let alive = true;
  let t = 0;
  let lastPaint = 0;
  const draw = () => {
    if (!alive) return;
    t += 0.016;
    if (t - lastPaint > 0.25) {
      lastPaint = t;
      updateReadout();
    }
    if (ctx) {
      const w = canvas.width;
      const h = canvas.height;
      ctx.clearRect(0, 0, w, h);
      const mechanical = valueOf("mechanical", 0.25);
      const wear = valueOf("wear", 0.25);
      const dust = valueOf("dust", 0.35);
      const warp = valueOf("warp", 0.2);
      const cx = Math.min(104, w * 0.24);
      const cy = h * 0.5;
      const radius = Math.min(60, h * 0.4);
      const wobble = 1 + Math.sin(t * (1.7 + warp * 2.5)) * warp * 0.012;
      ctx.save();
      ctx.translate(cx, cy);
      ctx.scale(wobble, 2 - wobble);
      const disc = ctx.createRadialGradient(-radius * 0.25, -radius * 0.28, 2, 0, 0, radius);
      disc.addColorStop(0, "#3a332d");
      disc.addColorStop(0.45, "#181513");
      disc.addColorStop(0.82, "#0c0b0a");
      disc.addColorStop(1, "#25201c");
      ctx.fillStyle = disc;
      ctx.beginPath();
      ctx.arc(0, 0, radius, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = `rgba(226,169,107,${0.13 + wear * 0.12})`;
      ctx.lineWidth = 1;
      for (let i = 0; i < 7; i++) {
        ctx.beginPath();
        ctx.arc(0, 0, radius * (0.42 + i * 0.075), 0, Math.PI * 2);
        ctx.stroke();
      }
      const spin = t * (1.8 + warp * 0.8);
      for (let i = 0; i < 3; i++) {
        const ang = spin + i * Math.PI * 2 / 3;
        ctx.strokeStyle = `rgba(255,244,227,${0.1 + 0.08 * Math.sin(spin + i)})`;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(0, 0, radius * 0.78, ang, ang + 0.3);
        ctx.stroke();
      }
      const specks = Math.round(dust * 22);
      for (let i = 0; i < specks; i++) {
        const a = i * 2.399 % (Math.PI * 2);
        const rr = radius * (0.2 + i * 0.137 % 0.74);
        const sx = Math.cos(a) * rr + Math.sin(t * 0.6 + i) * 1.2;
        const sy = Math.sin(a) * rr + Math.cos(t * 0.5 + i) * 1.2;
        ctx.fillStyle = `rgba(255,236,205,${0.12 + i % 3 * 0.08})`;
        ctx.fillRect(sx, sy, 1.6, 1.6);
      }
      ctx.fillStyle = "#c58b52";
      ctx.beginPath();
      ctx.arc(0, 0, radius * 0.28, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "#0c0b0a";
      ctx.beginPath();
      ctx.arc(0, 0, radius * 0.055, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "rgba(20,14,9,0.82)";
      ctx.font = '700 7px "JetBrains Mono", ui-monospace, monospace';
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText("PP", 0, -radius * 0.12);
      ctx.restore();
      const armX = cx + radius * 1.02;
      ctx.strokeStyle = "rgba(218,211,199,0.62)";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(armX + 22, h * 0.2);
      ctx.lineTo(armX + 2, cy - radius * 0.42);
      ctx.stroke();
      ctx.fillStyle = "#e2a96b";
      ctx.beginPath();
      ctx.arc(armX + 22, h * 0.2, 5, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "#d6cfc3";
      ctx.fillRect(armX - 4, cy - radius * 0.5, 9, 12);
      const plotX = Math.min(w * 0.42, 220);
      const plotW = w - plotX - 20;
      const plotY = 28;
      const plotH = h - 64;
      if (plotW > 40) {
        ctx.fillStyle = "rgba(255,255,255,0.022)";
        ctx.fillRect(plotX, plotY, plotW, plotH);
        ctx.strokeStyle = "rgba(255,255,255,0.06)";
        ctx.lineWidth = 1;
        ctx.strokeRect(plotX, plotY, plotW, plotH);
        const midY = plotY + plotH * 0.5;
        ctx.beginPath();
        for (let i = 0; i <= 140; i++) {
          const u = i / 140;
          const x = plotX + u * plotW;
          const wob = Math.sin(u * 12 + t * 2.2) * warp * 2;
          const env = 0.25 + 0.55 * Math.abs(Math.sin(u * Math.PI));
          const noise = (Math.sin(u * 73 + t * 31) + Math.sin(u * 137 - t * 23)) * 0.5 * (0.15 + dust * 0.55) * (Math.sin(u * 19 + t * 5) > 0.72 ? 1 : 0.18);
          const y = midY + (Math.sin(u * Math.PI * 8) * env + noise) * plotH * 0.36 + wob;
          if (i === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
        ctx.strokeStyle = "rgba(226,169,107,0.86)";
        ctx.lineWidth = 1.8;
        ctx.lineJoin = "round";
        ctx.stroke();
        const bars = 18;
        for (let i = 0; i < bars; i++) {
          const bh = (3 + mechanical * 16) * (0.35 + 0.65 * Math.abs(Math.sin(t * 4 + i * 0.9)));
          ctx.fillStyle = `rgba(250,204,21,${0.16 + mechanical * 0.32})`;
          ctx.fillRect(plotX + 6 + i * ((plotW - 12) / bars), plotY + plotH - 6 - bh, 2, bh);
        }
      }
      ctx.font = '700 9px "JetBrains Mono", ui-monospace, monospace';
      ctx.fillStyle = "#e2a96b";
      ctx.textAlign = "left";
      ctx.textBaseline = "top";
      ctx.fillText(`${DECADE_LABELS[curDecade]} \xB7 ${DECADE_RANGES[curDecade]}`, 16, 7);
      ctx.fillStyle = "rgba(163,147,132,0.85)";
      ctx.textAlign = "right";
      ctx.fillText(`DUST ${Math.round(dust * 100)}% \xB7 WEAR ${Math.round(wear * 100)}%`, w - 14, h - 15);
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
