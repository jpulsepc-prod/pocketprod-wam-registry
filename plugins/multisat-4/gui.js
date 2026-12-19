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

// plugins-src/multisat-4-gui.js
var ACCENT = "#f59e0b";
var STYLES = ["Warm Tape", "Clean Tube", "Crunch", "Destroy"];
var BAND_LABELS = ["LOW \xB7 <160 Hz", "MID \xB7 160\u2013900 Hz", "HIGH \xB7 0.9\u20134.5 kHz", "AIR \xB7 >4.5 kHz"];
var BAND_COLORS = ["#fb923c", "#f59e0b", "#a3e635", "#38bdf8"];
async function createGui(plugin) {
  const node = plugin.audioNode;
  let infoMap = {};
  let values = {};
  try {
    const [rawInfo, rawValues] = await Promise.all([node.getParameterInfo(), node.getParameterValues(false)]);
    infoMap = rawInfo || {};
    values = rawValues || {};
  } catch (err) {
    console.warn("MultiSat 4 GUI could not read parameters", err);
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
  const styles = [];
  for (let i = 0; i < 4; i++) styles.push(Math.max(0, Math.min(3, Math.round(initial("s" + i)))));
  const root = studioPanel("MultiSat 4", ACCENT, "4-band crossover saturation with per-band Drive, Dynamics, Level and style.");
  root.style.minWidth = "0";
  root.style.background = "linear-gradient(180deg, rgba(42,30,14,0.98), rgba(13,9,5,0.99))";
  root.style.borderColor = "rgba(245,158,11,0.24)";
  const readout = document.createElement("div");
  readout.style.cssText = 'display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:4px 8px;min-width:0;padding:6px 9px;border-radius:8px;border:1px solid rgba(245,158,11,0.22);background:rgba(0,0,0,0.28);font-family:"JetBrains Mono",ui-monospace,monospace;';
  const readoutMain = document.createElement("span");
  readoutMain.style.cssText = "flex:1 1 auto;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-size:9.5px;font-weight:700;color:#fef3c7;";
  const readoutRight = document.createElement("span");
  readoutRight.style.cssText = "flex:none;white-space:nowrap;font-size:9px;font-weight:700;color:#fbbf24;";
  readout.append(readoutMain, readoutRight);
  root.appendChild(readout);
  const canvas = document.createElement("canvas");
  canvas.width = 520;
  canvas.height = 150;
  canvas.style.cssText = "display:block;width:100%;height:auto;border-radius:10px;border:1px solid rgba(245,158,11,0.22);background:radial-gradient(120% 120% at 50% 0%, rgba(66,46,16,0.72), rgba(11,8,4,0.97));";
  canvas.setAttribute("aria-label", "MultiSat 4 four-band energy visualizer");
  root.appendChild(canvas);
  for (let i = 0; i < 4; i++) {
    const infoD = infos.get("d" + i);
    const infoY = infos.get("y" + i);
    const infoL = infos.get("l" + i);
    if (infoD) infoD.format = (v) => `${Math.round(v * 100)}%`;
    if (infoY) infoY.format = (v) => `${Math.round(v * 100)}%`;
    if (infoL) infoL.format = (v) => `${v >= 0 ? "+" : ""}${v.toFixed(1)} dB`;
  }
  root.appendChild(sectionLabel("4-Band Controls", "#8d98ab"));
  const cards = document.createElement("div");
  cards.style.cssText = "display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:6px;min-width:0;";
  const controls = [];
  const rows = /* @__PURE__ */ new Map();
  const styleButtons = [];
  for (let i = 0; i < 4; i++) {
    const color = BAND_COLORS[i];
    const card = document.createElement("div");
    card.style.cssText = `display:flex;flex-direction:column;gap:3px;min-width:0;padding:7px;border-radius:9px;border:1px solid ${color}44;background:rgba(255,255,255,0.035);box-sizing:border-box;`;
    const head = document.createElement("div");
    head.textContent = BAND_LABELS[i];
    head.style.cssText = `font-family:"JetBrains Mono",ui-monospace,monospace;font-size:8.5px;font-weight:700;letter-spacing:0.06em;color:${color};white-space:nowrap;overflow:hidden;text-overflow:ellipsis;`;
    const styleBtn = document.createElement("button");
    styleBtn.type = "button";
    styleBtn.style.cssText = `min-height:44px;padding:0 5px;border-radius:7px;border:1px solid ${color}55;background:rgba(255,255,255,0.05);color:#f8fafc;font-family:"JetBrains Mono",ui-monospace,monospace;font-size:9px;font-weight:700;cursor:pointer;touch-action:manipulation;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;`;
    const paintStyle = () => {
      styleBtn.textContent = STYLES[styles[i]];
      styleBtn.setAttribute("aria-label", `Band ${i + 1} style: ${STYLES[styles[i]]}`);
    };
    paintStyle();
    styleBtn.addEventListener("click", () => {
      styles[i] = (styles[i] + 1) % 4;
      send("s" + i, styles[i]);
      paintStyle();
      updateReadout();
    });
    styleButtons.push({ btn: styleBtn, paint: paintStyle });
    const styleLabel = document.createElement("span");
    styleLabel.textContent = "STYLE";
    styleLabel.style.cssText = "font-size:8px;font-weight:700;letter-spacing:0.1em;color:#8d98ab;margin-top:2px;";
    card.append(head, styleLabel, styleBtn);
    const ids = ["d" + i, "y" + i, "l" + i];
    const accents = [color, color, "#f2ede2"];
    for (let k = 0; k < 3; k++) {
      const info = infos.get(ids[k]);
      if (!info) continue;
      const row = sliderRow(node, info, initial(ids[k]), accents[k]);
      controls.push(row);
      rows.set(ids[k], row);
      card.appendChild(row.el);
    }
    cards.appendChild(card);
  }
  root.appendChild(cards);
  const valueOf = (id, fallback) => {
    const row = rows.get(id);
    return row && Number.isFinite(row.entry.value) ? row.entry.value : initial(id) || fallback;
  };
  const updateReadout = () => {
    readoutMain.textContent = `4-BAND SAT \xB7 160 / 900 / 4.5k Hz`;
    readoutMain.title = "4-band crossover at 160 Hz, 900 Hz and 4.5 kHz";
    readoutRight.textContent = `LOW ${STYLES[styles[0]]} \xB7 AIR ${STYLES[styles[3]]}`;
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
      if (idx >= 0 && idx < 4) {
        styles[idx] = Math.max(0, Math.min(3, Math.round(value)));
        styleButtons[idx].paint();
        updateReadout();
      }
      return;
    }
    for (const row of controls) {
      if (row.entry.info.id === data.id) row.setValue(value);
    }
  };
  node.addEventListener("wam-automation", onAutomation);
  const ctx = canvas.getContext("2d");
  let raf = 0;
  let alive = true;
  let t = 0;
  const draw = () => {
    if (!alive) return;
    t += 0.016;
    const meter = typeof node.getMeterState === "function" ? node.getMeterState() : { e0: 0, e1: 0, e2: 0, e3: 0 };
    const energies = [meter.e0 || 0, meter.e1 || 0, meter.e2 || 0, meter.e3 || 0];
    if (ctx) {
      const w = canvas.width;
      const h = canvas.height;
      const padL = 16;
      const padR = 16;
      const padT = 24;
      const padB = 24;
      const plotW = w - padL - padR;
      const plotH = h - padT - padB;
      ctx.clearRect(0, 0, w, h);
      const bounds = [0, 0.24, 0.52, 0.77, 1];
      for (let b = 0; b < 4; b++) {
        const x0 = padL + bounds[b] * plotW;
        const bw = (bounds[b + 1] - bounds[b]) * plotW;
        const color = BAND_COLORS[b];
        const drive = Math.max(0, Math.min(1, valueOf("d" + b, 0.35)));
        const energy = Math.min(1, (Number(energies[b]) || 0) * 2.2);
        const amp = Math.min(0.92, 0.2 + drive * 0.34 + energy * 0.4);
        ctx.fillStyle = `${color}12`;
        ctx.fillRect(x0 + 1, padT, bw - 2, plotH);
        ctx.strokeStyle = "rgba(255,255,255,0.08)";
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(x0, padT);
        ctx.lineTo(x0, padT + plotH);
        ctx.stroke();
        ctx.beginPath();
        for (let k = 0; k <= 36; k++) {
          const u = k / 36;
          const x = x0 + 4 + u * (bw - 8);
          const lobe = Math.sin(u * Math.PI);
          const wobble = 1 + Math.sin(t * (1.2 + b * 0.35) + b) * 0.05;
          const y = padT + plotH - Math.max(0.04, amp * lobe * wobble) * plotH * 0.86;
          if (k === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
        ctx.strokeStyle = color;
        ctx.lineWidth = 2.2;
        ctx.lineJoin = "round";
        ctx.stroke();
        ctx.fillStyle = "rgba(255,255,255,0.08)";
        ctx.fillRect(x0 + 6, padT + plotH + 6, bw - 12, 3);
        ctx.fillStyle = color;
        ctx.fillRect(x0 + 6, padT + plotH + 6, (bw - 12) * energy, 3);
        ctx.font = '700 8.5px "JetBrains Mono", ui-monospace, monospace';
        ctx.fillStyle = color;
        ctx.textAlign = "center";
        ctx.textBaseline = "bottom";
        ctx.fillText(["LOW", "MID", "HIGH", "AIR"][b], x0 + bw * 0.5, h - 5);
      }
      ctx.font = '700 9px "JetBrains Mono", ui-monospace, monospace';
      ctx.textBaseline = "top";
      ctx.fillStyle = "#fbbf24";
      ctx.textAlign = "left";
      ctx.fillText("4-BAND CROSSOVER \xB7 160 / 900 / 4.5k Hz", padL, 6);
      ctx.fillStyle = "#fef3c7";
      ctx.textAlign = "right";
      ctx.fillText("2\xD7 OVERSAMPLED", w - padR, 6);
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
