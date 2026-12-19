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

// plugins-src/stereoscope-imager-gui.js
async function createGui(plugin) {
  const node = plugin.audioNode;
  const ACCENT = "#2dd4bf";
  let infoMap = {};
  let values = {};
  try {
    const [rawInfo, rawValues] = await Promise.all([node.getParameterInfo(), node.getParameterValues(false)]);
    infoMap = rawInfo || {};
    values = rawValues || {};
  } catch (err) {
    console.warn("StereoScope Imager GUI could not read parameters", err);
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
  const root = studioPanel("StereoScope Imager", ACCENT, "Mid/Side stereo width with live vectorscope, correlation and phase-safe Stereoize diffuser.");
  root.style.minWidth = "0";
  root.style.background = "linear-gradient(180deg, rgba(9,36,38,0.98), rgba(4,12,13,0.99))";
  root.style.borderColor = "rgba(45,212,191,0.24)";
  const readout = document.createElement("div");
  readout.style.cssText = 'display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:4px 8px;min-width:0;padding:6px 9px;border-radius:8px;border:1px solid rgba(45,212,191,0.22);background:rgba(0,0,0,0.28);font-family:"JetBrains Mono",ui-monospace,monospace;';
  const readoutMain = document.createElement("span");
  readoutMain.style.cssText = "flex:1 1 auto;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-size:9.5px;font-weight:700;color:#ccfbf1;";
  const readoutRight = document.createElement("span");
  readoutRight.style.cssText = "flex:none;white-space:nowrap;font-size:9px;font-weight:700;color:#2dd4bf;";
  readout.append(readoutMain, readoutRight);
  root.appendChild(readout);
  const canvas = document.createElement("canvas");
  canvas.width = 520;
  canvas.height = 232;
  canvas.style.cssText = "display:block;width:100%;height:auto;border-radius:10px;border:1px solid rgba(45,212,191,0.22);background:radial-gradient(120% 120% at 25% 15%, rgba(14,60,62,0.72), rgba(4,11,12,0.97));";
  canvas.setAttribute("aria-label", "StereoScope Imager Lissajous vectorscope and correlation meter");
  root.appendChild(canvas);
  if (infos.get("width")) infos.get("width").format = (v) => `${Math.round(v * 100)}%`;
  if (infos.get("stereoize")) infos.get("stereoize").format = (v) => `${Math.round(v * 100)}%`;
  if (infos.get("output")) infos.get("output").format = (v) => `${v >= 0 ? "+" : ""}${v.toFixed(1)} dB`;
  root.appendChild(sectionLabel("Imaging", "#8d98ab"));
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
  addSlider("width", "#2dd4bf");
  addSlider("stereoize", "#a78bfa");
  addSlider("output", "#f2ede2");
  root.appendChild(grid);
  const valueOf = (id, fallback) => {
    const row = rows.get(id);
    return row && Number.isFinite(row.entry.value) ? row.entry.value : initial(id) || fallback;
  };
  let shownCorr = 0;
  const updateReadout = () => {
    const width = valueOf("width", 1);
    const stereo = valueOf("stereoize", 0.25);
    const outDb = valueOf("output", 0);
    readoutMain.textContent = `WIDTH ${Math.round(width * 100)}% \xB7 STEREOIZE ${Math.round(stereo * 100)}%`;
    readoutMain.title = "Mid/Side width, phase-safe Stereoize micro-diffuser and output trim";
    readoutRight.textContent = `CORR ${shownCorr >= 0 ? "+" : ""}${shownCorr.toFixed(2)} \xB7 OUT ${outDb >= 0 ? "+" : ""}${outDb.toFixed(1)} dB`;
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
  const history = [];
  let smoothL = 0;
  let smoothR = 0;
  let smoothMid = 0;
  let smoothSide = 0;
  const draw = () => {
    if (!alive) return;
    t += 0.016;
    const meter = typeof node.getMeterState === "function" ? node.getMeterState() : { points: [], corr: 0, mid: 0, side: 0, l: 0, r: 0 };
    const rawPts = Array.isArray(meter.points) ? meter.points : [];
    if (rawPts.length >= 2) {
      if (Array.isArray(rawPts[0])) {
        for (let i = 0; i < rawPts.length; i++) {
          const pair = rawPts[i];
          if (pair && Number.isFinite(pair[0]) && Number.isFinite(pair[1])) history.push([pair[0], pair[1]]);
        }
      } else {
        for (let i = 0; i + 1 < rawPts.length; i += 2) {
          if (Number.isFinite(rawPts[i]) && Number.isFinite(rawPts[i + 1])) history.push([rawPts[i], rawPts[i + 1]]);
        }
      }
      while (history.length > 240) history.shift();
    }
    const corrTarget = Math.max(-1, Math.min(1, Number.isFinite(meter.corr) ? meter.corr : 0));
    shownCorr += (corrTarget - shownCorr) * 0.2;
    const lv = (v) => Math.max(0, Math.min(2, Number.isFinite(v) ? v : 0));
    smoothL += (lv(meter.l) - smoothL) * 0.22;
    smoothR += (lv(meter.r) - smoothR) * 0.22;
    smoothMid += (lv(meter.mid) - smoothMid) * 0.22;
    smoothSide += (lv(meter.side) - smoothSide) * 0.22;
    updateReadout();
    if (ctx) {
      const w = canvas.width;
      const h = canvas.height;
      ctx.clearRect(0, 0, w, h);
      const x0 = 22;
      const y0 = 26;
      const size = 184;
      const cx = x0 + size / 2;
      const cy = y0 + size / 2;
      const R = size / 2 - 6;
      ctx.fillStyle = "rgba(255,255,255,0.025)";
      ctx.fillRect(x0, y0, size, size);
      ctx.strokeStyle = "rgba(45,212,191,0.26)";
      ctx.lineWidth = 1;
      ctx.strokeRect(x0, y0, size, size);
      ctx.strokeStyle = "rgba(45,212,191,0.12)";
      for (let i = 1; i < 4; i++) {
        const gx = x0 + size * i / 4;
        const gy = y0 + size * i / 4;
        ctx.beginPath();
        ctx.moveTo(gx, y0);
        ctx.lineTo(gx, y0 + size);
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(x0, gy);
        ctx.lineTo(x0 + size, gy);
        ctx.stroke();
      }
      ctx.strokeStyle = "rgba(45,212,191,0.3)";
      ctx.beginPath();
      ctx.moveTo(cx, y0);
      ctx.lineTo(cx, y0 + size);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(x0, cy);
      ctx.lineTo(x0 + size, cy);
      ctx.stroke();
      ctx.setLineDash([3, 4]);
      ctx.strokeStyle = "rgba(45,212,191,0.16)";
      ctx.beginPath();
      ctx.moveTo(x0, y0);
      ctx.lineTo(x0 + size, y0 + size);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(x0 + size, y0);
      ctx.lineTo(x0, y0 + size);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.font = '700 8px "JetBrains Mono", ui-monospace, monospace';
      ctx.fillStyle = "rgba(153,246,228,0.75)";
      ctx.textAlign = "left";
      ctx.textBaseline = "top";
      ctx.fillText("LIVE VECTORSCOPE", x0 + 2, 8);
      ctx.textAlign = "right";
      ctx.fillStyle = "rgba(153,246,228,0.55)";
      ctx.fillText("L", x0 + size - 3, y0 - 12);
      ctx.textAlign = "left";
      ctx.fillText("R", x0 + 3, y0 + size - 10);
      ctx.textAlign = "right";
      ctx.fillStyle = "rgba(153,246,228,0.35)";
      ctx.fillText("M+", cx - 3, y0 + 2);
      ctx.textAlign = "left";
      ctx.fillText("S+", x0 + size + 8, cy - 4);
      const mapX = (l, r) => cx + (l - r) * 0.5 * R * 1.28;
      const mapY = (l, r) => cy - (l + r) * 0.5 * R * 1.28;
      const inBounds = (x, y) => x >= x0 + 1 && x <= x0 + size - 1 && y >= y0 + 1 && y <= y0 + size - 1;
      const drawTrace = (pts, color, width2, alpha) => {
        if (pts.length < 2) return;
        ctx.strokeStyle = color;
        ctx.globalAlpha = alpha;
        ctx.lineWidth = width2;
        ctx.lineJoin = "round";
        ctx.lineCap = "round";
        ctx.beginPath();
        let started = false;
        for (let i = 0; i < pts.length; i++) {
          const px2 = mapX(pts[i][0], pts[i][1]);
          const py = mapY(pts[i][0], pts[i][1]);
          if (!inBounds(px2, py)) {
            started = false;
            continue;
          }
          if (!started) {
            ctx.moveTo(px2, py);
            started = true;
          } else ctx.lineTo(px2, py);
        }
        ctx.stroke();
        ctx.globalAlpha = 1;
      };
      if (history.length >= 2) {
        const recent = history.slice(-40);
        const mid = history.slice(-120, -40);
        const old = history.slice(0, -120);
        drawTrace(old, "#2dd4bf", 1, 0.1);
        drawTrace(mid, "#2dd4bf", 1.5, 0.32);
        ctx.shadowColor = "rgba(45,212,191,0.8)";
        ctx.shadowBlur = 7;
        drawTrace(recent, "#5eead4", 2.2, 0.95);
        ctx.shadowBlur = 0;
        const last = history[history.length - 1];
        const lx = mapX(last[0], last[1]);
        const ly = mapY(last[0], last[1]);
        if (inBounds(lx, ly)) {
          ctx.beginPath();
          ctx.arc(lx, ly, 2.6, 0, Math.PI * 2);
          ctx.fillStyle = "#ecfeff";
          ctx.fill();
        }
      } else {
        const idle = [];
        for (let i = 0; i <= 140; i++) {
          const u = i / 140 * Math.PI * 2;
          idle.push([
            Math.sin(u * 1 + t * 0.7) * 0.55,
            Math.sin(u * 1.5 + t * 0.9) * 0.55
          ]);
        }
        drawTrace(idle, "#2dd4bf", 2, 0.55);
      }
      const px = 236;
      const pw = 264;
      ctx.font = '700 9px "JetBrains Mono", ui-monospace, monospace';
      ctx.textBaseline = "top";
      ctx.textAlign = "left";
      ctx.fillStyle = "#99f6e4";
      ctx.fillText("CORRELATION", px, 12);
      const corrColor = shownCorr < -0.1 ? "#f87171" : shownCorr < 0.45 ? "#fbbf24" : "#34d399";
      ctx.textAlign = "right";
      ctx.fillStyle = corrColor;
      ctx.font = '700 13px "JetBrains Mono", ui-monospace, monospace';
      ctx.fillText(`${shownCorr >= 0 ? "+" : ""}${shownCorr.toFixed(2)}`, px + pw, 9);
      const barY = 34;
      const barH = 10;
      const grad = ctx.createLinearGradient(px, 0, px + pw, 0);
      grad.addColorStop(0, "#ef4444");
      grad.addColorStop(0.35, "#f59e0b");
      grad.addColorStop(0.55, "#84cc16");
      grad.addColorStop(1, "#2dd4bf");
      ctx.fillStyle = "rgba(255,255,255,0.07)";
      ctx.fillRect(px, barY, pw, barH);
      ctx.fillStyle = grad;
      ctx.globalAlpha = 0.5;
      ctx.fillRect(px, barY, pw, barH);
      ctx.globalAlpha = 1;
      ctx.strokeStyle = "rgba(255,255,255,0.16)";
      ctx.strokeRect(px, barY, pw, barH);
      const tickX = px + (shownCorr + 1) / 2 * pw;
      ctx.beginPath();
      ctx.moveTo(px + pw / 2, barY - 3);
      ctx.lineTo(px + pw / 2, barY + barH + 3);
      ctx.strokeStyle = "rgba(255,255,255,0.35)";
      ctx.stroke();
      ctx.fillStyle = "#ffffff";
      ctx.fillRect(Math.max(px, Math.min(px + pw - 3, tickX - 1.5)), barY - 3, 3, barH + 6);
      ctx.font = '700 7.5px "JetBrains Mono", ui-monospace, monospace';
      ctx.fillStyle = "rgba(148,163,184,0.8)";
      ctx.textBaseline = "top";
      ctx.textAlign = "left";
      ctx.fillText("-1", px, barY + barH + 5);
      ctx.textAlign = "center";
      ctx.fillText("0", px + pw / 2, barY + barH + 5);
      ctx.textAlign = "right";
      ctx.fillText("+1", px + pw, barY + barH + 5);
      const width = valueOf("width", 1);
      ctx.textAlign = "left";
      ctx.fillStyle = "#99f6e4";
      ctx.font = '700 9px "JetBrains Mono", ui-monospace, monospace';
      ctx.fillText("M/S WIDTH", px, 66);
      ctx.textAlign = "right";
      ctx.fillStyle = "#ccfbf1";
      ctx.fillText(`${Math.round(width * 100)}%`, px + pw, 66);
      ctx.fillStyle = "rgba(255,255,255,0.06)";
      ctx.fillRect(px, 82, pw, 5);
      ctx.fillStyle = "#2dd4bf";
      ctx.fillRect(px, 82, Math.max(0, Math.min(1, width / 2)) * pw, 5);
      const meterRows = [
        { label: "L", val: smoothL, color: "#2dd4bf" },
        { label: "R", val: smoothR, color: "#5eead4" },
        { label: "MID", val: smoothMid, color: "#a78bfa" },
        { label: "SIDE", val: smoothSide, color: "#f472b6" }
      ];
      for (let i = 0; i < meterRows.length; i++) {
        const row = meterRows[i];
        const y = 104 + i * 23;
        ctx.textAlign = "left";
        ctx.font = '700 8.5px "JetBrains Mono", ui-monospace, monospace';
        ctx.fillStyle = "rgba(153,246,228,0.75)";
        ctx.fillText(row.label, px, y);
        ctx.fillStyle = "rgba(255,255,255,0.06)";
        ctx.fillRect(px + 34, y + 1, pw - 74, 7);
        const fillW = Math.max(0, Math.min(1, row.val * 1.35)) * (pw - 74);
        ctx.fillStyle = row.color;
        ctx.fillRect(px + 34, y + 1, fillW, 7);
        ctx.textAlign = "right";
        ctx.fillStyle = "rgba(204,251,241,0.8)";
        ctx.fillText(row.val < 5e-4 ? "-inf" : `${(20 * Math.log10(row.val)).toFixed(1)} dB`, px + pw, y);
      }
      ctx.font = '700 8px "JetBrains Mono", ui-monospace, monospace';
      ctx.textBaseline = "bottom";
      ctx.textAlign = "left";
      ctx.fillStyle = "rgba(153,246,228,0.65)";
      ctx.fillText("M/S WIDTH \xB7 PHASE-SAFE STEREOIZE DIFFUSER", 22, h - 6);
      ctx.textAlign = "right";
      ctx.fillText("LISSAJOUS \xB7 CORR \xB7 TRUE STEREO", w - 22, h - 6);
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
