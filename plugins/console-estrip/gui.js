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

// plugins-src/console-estrip-gui.js
async function createGui(plugin) {
  const node = plugin.audioNode;
  const ACCENT = "#f59e0b";
  let infoMap = {};
  let values = {};
  try {
    const [rawInfo, rawValues] = await Promise.all([node.getParameterInfo(), node.getParameterValues(false)]);
    infoMap = rawInfo || {};
    values = rawValues || {};
  } catch (err) {
    console.warn("Console E-Strip GUI could not read parameters", err);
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
  const root = studioPanel("Console E-Strip", ACCENT, "Complete console strip with filters, 4-band EQ and smooth VCA Compressor/Gate.");
  root.style.minWidth = "0";
  root.style.background = "linear-gradient(180deg, rgba(42,31,14,0.98), rgba(13,9,5,0.99))";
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
  canvas.height = 160;
  canvas.style.cssText = "display:block;width:100%;height:auto;border-radius:10px;border:1px solid rgba(245,158,11,0.22);background:radial-gradient(120% 120% at 50% 0%, rgba(64,46,16,0.72), rgba(11,8,4,0.97));";
  canvas.setAttribute("aria-label", "Console E-Strip EQ response curve");
  root.appendChild(canvas);
  const fmtHz = (v) => v >= 1e3 ? `${(v / 1e3).toFixed(v >= 1e4 ? 1 : 2).replace(/\.?0+$/, "")} kHz` : `${Math.round(v)} Hz`;
  const fmtDb = (v) => `${v >= 0 ? "+" : ""}${v.toFixed(1)} dB`;
  for (const id of ["hpf", "lpf", "lfF", "lmF", "hmF", "hfF"]) if (infos.get(id)) infos.get(id).format = fmtHz;
  for (const id of ["lfG", "lmG", "hmG", "hfG", "makeup"]) if (infos.get(id)) infos.get(id).format = fmtDb;
  for (const id of ["gate", "thr"]) if (infos.get(id)) infos.get(id).format = (v) => `${v.toFixed(1)} dB`;
  if (infos.get("ratio")) infos.get("ratio").format = (v) => `${v.toFixed(1)}:1`;
  for (const id of ["lmQ", "hmQ"]) if (infos.get(id)) infos.get(id).format = (v) => v.toFixed(2);
  const controls = [];
  const rows = /* @__PURE__ */ new Map();
  const addGrid = (title, ids) => {
    root.appendChild(sectionLabel(title, "#8d98ab"));
    const grid = document.createElement("div");
    grid.style.cssText = "display:grid;grid-template-columns:repeat(auto-fit,minmax(118px,1fr));gap:5px 8px;align-items:start;min-width:0;";
    for (const [id, accent] of ids) {
      const info = infos.get(id);
      if (!info) continue;
      const row = sliderRow(node, info, initial(id), accent, { grow: true });
      controls.push(row);
      rows.set(id, row);
      grid.appendChild(row.el);
    }
    root.appendChild(grid);
  };
  addGrid("Filters", [["hpf", "#22d3ee"], ["lpf", "#67e8f9"]]);
  addGrid("Console EQ", [
    ["lfF", "#fbbf24"],
    ["lfG", "#fbbf24"],
    ["lmF", "#f59e0b"],
    ["lmG", "#f59e0b"],
    ["lmQ", "#fcd34d"],
    ["hmF", "#fb923c"],
    ["hmG", "#fb923c"],
    ["hmQ", "#fdba74"],
    ["hfF", "#fde68a"],
    ["hfG", "#fde68a"]
  ]);
  addGrid("VCA Dynamics", [["thr", "#f97316"], ["ratio", "#fb923c"], ["makeup", "#fef3c7"], ["gate", "#a3e635"]]);
  const valueOf = (id, fallback) => {
    const row = rows.get(id);
    return row && Number.isFinite(row.entry.value) ? row.entry.value : initial(id) || fallback;
  };
  const updateReadout = () => {
    readoutMain.textContent = `E-STRIP \xB7 HPF ${fmtHz(valueOf("hpf", 80))} \xB7 LPF ${fmtHz(valueOf("lpf", 18e3))}`;
    readoutMain.title = "Console channel strip with filters, 4-band EQ and VCA Compressor/Gate";
    readoutRight.textContent = "GR -0.0 dB \xB7 GATE -0.0 dB";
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
  let shownGr = 0;
  let shownGate = 0;
  const draw = () => {
    if (!alive) return;
    const meter = typeof node.getMeterState === "function" ? node.getMeterState() : { gr: 0, gate: 0, level: 0 };
    const gr = Math.max(0, Math.min(24, Number.isFinite(meter.gr) ? meter.gr : 0));
    const gateDb = Math.max(0, Math.min(30, Number.isFinite(meter.gate) ? meter.gate : 0));
    shownGr += (gr - shownGr) * 0.2;
    shownGate += (gateDb - shownGate) * 0.2;
    readoutRight.textContent = `GR -${shownGr.toFixed(1)} dB \xB7 GATE -${shownGate.toFixed(1)} dB`;
    if (ctx) {
      const w = canvas.width;
      const h = canvas.height;
      const padL = 30;
      const padR = 20;
      const padT = 24;
      const padB = 25;
      const plotW = w - padL - padR;
      const plotH = h - padT - padB;
      const hpf = valueOf("hpf", 80);
      const lpf = valueOf("lpf", 18e3);
      const lfF = valueOf("lfF", 100), lfGv = valueOf("lfG", 0);
      const lmF = valueOf("lmF", 600), lmGv = valueOf("lmG", 0), lmQ = valueOf("lmQ", 1);
      const hmF = valueOf("hmF", 3200), hmGv = valueOf("hmG", 0), hmQ = valueOf("hmQ", 1);
      const hfF = valueOf("hfF", 8e3), hfGv = valueOf("hfG", 0);
      const resp = (f) => {
        let db = 0;
        db -= 12 * Math.log10(1 + Math.pow(hpf / f, 2));
        db -= 12 * Math.log10(1 + Math.pow(f / lpf, 2));
        db += lfGv / (1 + Math.pow(f / lfF, 2));
        db += hfGv * (Math.pow(f / hfF, 2) / (1 + Math.pow(f / hfF, 2)));
        db += lmGv * Math.exp(-Math.pow(Math.log2(f / lmF) * lmQ, 2));
        db += hmGv * Math.exp(-Math.pow(Math.log2(f / hmF) * hmQ, 2));
        return Math.max(-18, Math.min(18, db));
      };
      const mapX = (f) => padL + Math.log(f / 20) / Math.log(1e3) * plotW;
      const mapY = (db) => padT + plotH / 2 - db / 18 * (plotH / 2);
      ctx.clearRect(0, 0, w, h);
      ctx.fillStyle = "rgba(255,255,255,0.025)";
      ctx.fillRect(padL, padT, plotW, plotH);
      ctx.strokeStyle = "rgba(245,158,11,0.1)";
      ctx.lineWidth = 1;
      for (const f of [50, 100, 1e3, 1e4]) {
        const x = mapX(f);
        ctx.beginPath();
        ctx.moveTo(x, padT);
        ctx.lineTo(x, padT + plotH);
        ctx.stroke();
      }
      for (const db of [-12, -6, 6, 12]) {
        const y = mapY(db);
        ctx.beginPath();
        ctx.moveTo(padL, y);
        ctx.lineTo(padL + plotW, y);
        ctx.stroke();
      }
      ctx.strokeStyle = "rgba(255,255,255,0.24)";
      ctx.beginPath();
      ctx.moveTo(padL, mapY(0));
      ctx.lineTo(padL + plotW, mapY(0));
      ctx.stroke();
      const zeroY = mapY(0);
      ctx.beginPath();
      let started = false;
      for (let i = 0; i <= 160; i++) {
        const f = 20 * Math.pow(1e3, i / 160);
        const x = mapX(f);
        const y = mapY(resp(f));
        if (!started) {
          ctx.moveTo(x, y);
          started = true;
        } else ctx.lineTo(x, y);
      }
      const grad = ctx.createLinearGradient(padL, 0, padL + plotW, 0);
      grad.addColorStop(0, "#22d3ee");
      grad.addColorStop(0.45, "#fbbf24");
      grad.addColorStop(1, "#fb923c");
      ctx.strokeStyle = grad;
      ctx.lineWidth = 2.4;
      ctx.lineJoin = "round";
      ctx.stroke();
      ctx.lineTo(padL + plotW, zeroY);
      ctx.lineTo(padL, zeroY);
      ctx.closePath();
      ctx.fillStyle = "rgba(245,158,11,0.12)";
      ctx.fill();
      ctx.font = '700 9px "JetBrains Mono", ui-monospace, monospace';
      ctx.textBaseline = "top";
      ctx.fillStyle = "#fbbf24";
      ctx.textAlign = "left";
      ctx.fillText("EQ RESPONSE \xB7 20 Hz \u2013 20 kHz", padL, 6);
      ctx.fillStyle = "#fef3c7";
      ctx.textAlign = "right";
      ctx.fillText(`HPF ${fmtHz(hpf)} \xB7 LPF ${fmtHz(lpf)}`, w - padR, 6);
      ctx.fillStyle = "rgba(253,230,138,0.75)";
      ctx.textBaseline = "bottom";
      ctx.textAlign = "left";
      ctx.fillText("LF \xB7 LMF \xB7 HMF \xB7 HF", padL, h - 5);
      ctx.textAlign = "right";
      ctx.fillText("VCA + GATE", w - padR, h - 5);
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
