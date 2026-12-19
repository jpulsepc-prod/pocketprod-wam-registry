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

// plugins-src/portal-grain-gui.js
var ACCENT = "#c084fc";
async function createGui(plugin) {
  const node = plugin.audioNode;
  let infoMap = {};
  let values = {};
  try {
    const [rawInfo, rawValues] = await Promise.all([node.getParameterInfo(), node.getParameterValues(false)]);
    infoMap = rawInfo || {};
    values = rawValues || {};
  } catch (err) {
    console.warn("Portal Grain GUI could not read parameters", err);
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
  const root = studioPanel("Portal Grain", ACCENT, "Real-time granular delay. Pitch-shifted, reversed and scattered micro-grains.");
  root.style.minWidth = "0";
  root.style.background = "linear-gradient(180deg, rgba(34,20,54,0.98), rgba(10,7,18,0.99))";
  root.style.borderColor = "rgba(192,132,252,0.24)";
  const readout = document.createElement("div");
  readout.style.cssText = 'display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:4px 8px;min-width:0;padding:6px 9px;border-radius:8px;border:1px solid rgba(192,132,252,0.22);background:rgba(0,0,0,0.28);font-family:"JetBrains Mono",ui-monospace,monospace;';
  const readoutMain = document.createElement("span");
  readoutMain.style.cssText = "flex:1 1 auto;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-size:9.5px;font-weight:700;color:#f3e8ff;";
  const readoutRight = document.createElement("span");
  readoutRight.style.cssText = "flex:none;white-space:nowrap;font-size:9px;font-weight:700;color:#c084fc;";
  readout.append(readoutMain, readoutRight);
  root.appendChild(readout);
  const canvas = document.createElement("canvas");
  canvas.width = 520;
  canvas.height = 156;
  canvas.style.cssText = "display:block;width:100%;height:auto;border-radius:10px;border:1px solid rgba(192,132,252,0.2);background:radial-gradient(120% 120% at 50% 0%, rgba(54,26,88,0.72), rgba(8,5,15,0.97));";
  canvas.setAttribute("aria-label", "Portal Grain live grain cloud visualizer");
  root.appendChild(canvas);
  if (infos.get("size")) infos.get("size").format = (v) => `${Math.round(v)} ms`;
  if (infos.get("density")) infos.get("density").format = (v) => `${Math.round(v)} /s`;
  if (infos.get("pitch")) infos.get("pitch").format = (v) => `${v > 0 ? "+" : ""}${v.toFixed(0)} st`;
  if (infos.get("reverse")) infos.get("reverse").format = (v) => `${Math.round(v * 100)}%`;
  if (infos.get("scatter")) infos.get("scatter").format = (v) => `${Math.round(v * 100)}%`;
  if (infos.get("feedback")) infos.get("feedback").format = (v) => `${Math.round(v * 100)}%`;
  if (infos.get("mix")) infos.get("mix").format = (v) => `${Math.round(v * 100)}%`;
  root.appendChild(sectionLabel("Grain Engine", "#8d98ab"));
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
  addSlider("size", "#c084fc");
  addSlider("density", "#a78bfa");
  addSlider("pitch", "#f472b6");
  addSlider("reverse", "#f0abfc");
  addSlider("scatter", "#22d3ee");
  addSlider("feedback", "#a78bfa");
  addSlider("mix", "#f2ede2");
  root.appendChild(grid);
  const valueOf = (id, fallback) => {
    const row = rows.get(id);
    return row && Number.isFinite(row.entry.value) ? row.entry.value : initial(id) || fallback;
  };
  let activeCount = 0;
  const updateReadout = () => {
    const size = valueOf("size", 90);
    const density = valueOf("density", 22);
    const pitch = valueOf("pitch", 0);
    readoutMain.textContent = `GRANULAR DELAY \xB7 ${Math.round(size)} ms \xB7 ${Math.round(density)} /s`;
    readoutMain.title = `Grain size ${Math.round(size)} ms, density ${Math.round(density)} grains per second`;
    readoutRight.textContent = `PITCH ${pitch > 0 ? "+" : ""}${pitch.toFixed(0)} st \xB7 ACTIVE ${activeCount}`;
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
    updateReadout();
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
    const meter = typeof node.getMeterState === "function" ? node.getMeterState() : { active: 0, phase: 0 };
    const phase = Number.isFinite(meter.phase) ? meter.phase : 0;
    const active = Number.isFinite(meter.active) ? meter.active : 0;
    let diff = phase - shownPhase;
    if (diff < -0.5) diff += 1;
    else if (diff > 0.5) diff -= 1;
    shownPhase = (shownPhase + diff * 0.2 + 1) % 1;
    if (active !== activeCount) {
      activeCount = active;
      updateReadout();
    } else if (paintCount++ % 20 === 0) {
      updateReadout();
    }
    if (ctx) {
      const w = canvas.width;
      const h = canvas.height;
      const padL = 18;
      const padR = 18;
      const padT = 24;
      const padB = 24;
      const plotW = w - padL - padR;
      const plotH = h - padT - padB;
      const midY = padT + plotH * 0.5;
      const size = valueOf("size", 90);
      const density = valueOf("density", 22);
      const pitch = valueOf("pitch", 0);
      const reverse = Math.max(0, Math.min(1, valueOf("reverse", 0.5)));
      const scatter = Math.max(0, Math.min(1, valueOf("scatter", 0.8)));
      ctx.clearRect(0, 0, w, h);
      ctx.fillStyle = "rgba(255,255,255,0.025)";
      ctx.fillRect(padL, padT, plotW, plotH);
      ctx.strokeStyle = "rgba(192,132,252,0.12)";
      ctx.lineWidth = 1;
      for (let i = 0; i <= 4; i++) {
        const x = padL + plotW * i / 4;
        ctx.beginPath();
        ctx.moveTo(x, padT);
        ctx.lineTo(x, padT + plotH);
        ctx.stroke();
      }
      ctx.strokeStyle = "rgba(255,255,255,0.08)";
      ctx.beginPath();
      ctx.moveTo(padL, midY);
      ctx.lineTo(padL + plotW, midY);
      ctx.stroke();
      ctx.beginPath();
      for (let i = 0; i <= 140; i++) {
        const u = i / 140;
        const x = padL + u * plotW;
        const y = midY + Math.sin(u * Math.PI * 7 + t * 1.3) * plotH * 0.16;
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.strokeStyle = "rgba(167,139,250,0.24)";
      ctx.lineWidth = 1.4;
      ctx.stroke();
      const grainLen = Math.min(46, 9 + size * 0.085);
      const energy = 0.35 + 0.65 * Math.min(1, (active + density * 0.3) / 18);
      const drift = 0.022 + density * 11e-4;
      for (let i = 0; i < 44; i++) {
        const seedX = Math.abs(Math.sin(i * 12.9898 + 4.1414));
        const seedY = Math.abs(Math.sin(i * 78.233 + 1.2345));
        const dir = i % 3 === 0 ? -1 : 1;
        let u = (seedX + t * drift * dir * (0.7 + i % 5 * 0.12)) % 1;
        if (u < 0) u += 1;
        const spreadY = (seedY * 2 - 1) * scatter;
        const y = midY + spreadY * plotH * 0.43 + Math.sin(t * 1.7 + i) * 1.4;
        const x = padL + u * plotW;
        const len = grainLen * (0.65 + i % 4 * 0.14);
        const isRev = seedY < reverse;
        ctx.globalAlpha = energy * (0.28 + 0.5 * Math.abs(Math.sin(i * 2.3 + t * 0.6)));
        ctx.fillStyle = isRev ? "#f0abfc" : i % 2 === 0 ? "#c084fc" : "#67e8f9";
        ctx.beginPath();
        ctx.ellipse(x, y, len * 0.5, 2.3, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.globalAlpha = energy * 0.8;
        ctx.strokeStyle = isRev ? "#f5d0fe" : "#ddd6fe";
        ctx.lineWidth = 1;
        ctx.beginPath();
        if (isRev) {
          ctx.moveTo(x - len * 0.5, y);
          ctx.lineTo(x - len * 0.5 - 4, y - 2.4);
          ctx.moveTo(x - len * 0.5, y);
          ctx.lineTo(x - len * 0.5 - 4, y + 2.4);
        } else {
          ctx.moveTo(x + len * 0.5, y);
          ctx.lineTo(x + len * 0.5 + 4, y - 2.4);
          ctx.moveTo(x + len * 0.5, y);
          ctx.lineTo(x + len * 0.5 + 4, y + 2.4);
        }
        ctx.stroke();
      }
      ctx.globalAlpha = 1;
      const hx = padL + shownPhase * plotW;
      ctx.strokeStyle = "rgba(255,255,255,0.5)";
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(hx, padT);
      ctx.lineTo(hx, padT + plotH);
      ctx.stroke();
      ctx.fillStyle = "#f3e8ff";
      ctx.beginPath();
      ctx.arc(hx, padT, 3.6, 0, Math.PI * 2);
      ctx.fill();
      ctx.font = '700 9px "JetBrains Mono", ui-monospace, monospace';
      ctx.fillStyle = "#d8b4fe";
      ctx.textAlign = "left";
      ctx.textBaseline = "top";
      ctx.fillText(`GRAIN CLOUD \xB7 ACTIVE ${active}`, padL, 6);
      ctx.fillStyle = "#f3e8ff";
      ctx.textAlign = "right";
      ctx.fillText(`GRAIN ${Math.round(size)} ms`, w - padR, 6);
      ctx.fillStyle = "rgba(216,180,254,0.78)";
      ctx.textBaseline = "bottom";
      ctx.textAlign = "left";
      ctx.fillText(`PITCH ${pitch > 0 ? "+" : ""}${pitch.toFixed(0)} st \xB7 REV ${Math.round(reverse * 100)}%`, padL, h - 6);
      ctx.textAlign = "right";
      ctx.fillText(`DENSITY ${Math.round(density)}/s \xB7 SCATTER ${Math.round(scatter * 100)}%`, w - padR, h - 6);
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
