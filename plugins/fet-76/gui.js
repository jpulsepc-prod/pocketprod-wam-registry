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

// plugins-src/fet-76-gui.js
async function createGui(plugin) {
  const node = plugin.audioNode;
  const ACCENT = "#38bdf8";
  const RATIO_LABELS = ["4:1", "8:1", "12:1", "20:1", "ALL"];
  let infoMap = {};
  let values = {};
  try {
    const [rawInfo, rawValues] = await Promise.all([node.getParameterInfo(), node.getParameterValues(false)]);
    infoMap = rawInfo || {};
    values = rawValues || {};
  } catch (err) {
    console.warn("FET-76 GUI could not read parameters", err);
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
  const root = studioPanel("FET-76 Limiter", ACCENT, "Ultra-fast FET compressor with Input, Output, Attack, Release and ratio buttons.");
  root.style.minWidth = "0";
  root.style.background = "linear-gradient(180deg, rgba(16,32,46,0.98), rgba(5,9,14,0.99))";
  root.style.borderColor = "rgba(56,189,248,0.24)";
  const readout = document.createElement("div");
  readout.style.cssText = 'display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:4px 8px;min-width:0;padding:6px 9px;border-radius:8px;border:1px solid rgba(56,189,248,0.22);background:rgba(0,0,0,0.28);font-family:"JetBrains Mono",ui-monospace,monospace;';
  const readoutMain = document.createElement("span");
  readoutMain.style.cssText = "flex:1 1 auto;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-size:9.5px;font-weight:700;color:#e0f2fe;";
  const readoutRight = document.createElement("span");
  readoutRight.style.cssText = "flex:none;white-space:nowrap;font-size:9px;font-weight:700;color:#38bdf8;";
  readout.append(readoutMain, readoutRight);
  root.appendChild(readout);
  const canvas = document.createElement("canvas");
  canvas.width = 520;
  canvas.height = 164;
  canvas.style.cssText = "display:block;width:100%;height:auto;border-radius:10px;border:1px solid rgba(56,189,248,0.22);background:radial-gradient(120% 120% at 50% 0%, rgba(18,52,72,0.72), rgba(4,8,12,0.97));";
  canvas.setAttribute("aria-label", "FET-76 needle gain reduction meter");
  root.appendChild(canvas);
  let curRatio = Math.max(0, Math.min(4, Math.round(initial("ratio"))));
  root.appendChild(sectionLabel("Ratio", "#8d98ab"));
  const ratioRow = document.createElement("div");
  ratioRow.style.cssText = "display:grid;grid-template-columns:repeat(5,minmax(0,1fr));gap:4px;min-width:0;";
  const ratioButtons = [];
  const paintRatios = () => {
    ratioButtons.forEach((btn, idx) => {
      const on = idx === curRatio;
      btn.style.borderColor = on ? ACCENT : "rgba(255,255,255,0.1)";
      btn.style.background = on ? "color-mix(in srgb, #38bdf8 20%, transparent)" : "rgba(255,255,255,0.04)";
      btn.style.color = on ? "#e0f2fe" : "#8fa9b8";
      btn.setAttribute("aria-pressed", String(on));
    });
  };
  RATIO_LABELS.forEach((label, idx) => {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.textContent = label;
    btn.setAttribute("aria-label", `Ratio ${label}`);
    btn.style.cssText = 'min-height:44px;min-width:44px;padding:0 2px;border-radius:8px;border:1px solid rgba(255,255,255,0.1);background:rgba(255,255,255,0.04);color:#8fa9b8;font-family:"JetBrains Mono",ui-monospace,monospace;font-size:11px;font-weight:700;cursor:pointer;touch-action:manipulation;';
    btn.addEventListener("click", () => {
      curRatio = idx;
      send("ratio", idx);
      paintRatios();
      updateReadout();
    });
    ratioButtons.push(btn);
    ratioRow.appendChild(btn);
  });
  paintRatios();
  root.appendChild(ratioRow);
  if (infos.get("input")) infos.get("input").format = (v) => `${v >= 0 ? "+" : ""}${v.toFixed(1)} dB`;
  if (infos.get("output")) infos.get("output").format = (v) => `${v >= 0 ? "+" : ""}${v.toFixed(1)} dB`;
  if (infos.get("attack")) infos.get("attack").format = (v) => `${v < 100 ? v.toFixed(1) : Math.round(v)} \xB5s`;
  if (infos.get("release")) infos.get("release").format = (v) => `${Math.round(v)} ms`;
  root.appendChild(sectionLabel("FET Amplifier", "#8d98ab"));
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
  addSlider("input", "#38bdf8");
  addSlider("output", "#7dd3fc");
  addSlider("attack", "#fbbf24");
  addSlider("release", "#fb923c");
  root.appendChild(grid);
  const valueOf = (id, fallback) => {
    const row = rows.get(id);
    return row && Number.isFinite(row.entry.value) ? row.entry.value : initial(id) || fallback;
  };
  const updateReadout = () => {
    const input = valueOf("input", 12);
    const attack = valueOf("attack", 200);
    readoutMain.textContent = `INPUT ${input >= 0 ? "+" : ""}${input.toFixed(1)} dB \xB7 ATTACK ${Math.round(attack)} \xB5s`;
    readoutMain.title = `Input ${input.toFixed(1)} dB, Attack ${Math.round(attack)} microseconds`;
    readoutRight.textContent = `RATIO ${RATIO_LABELS[curRatio]} \xB7 GR -0.0 dB`;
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
    if (data.id === "ratio") {
      curRatio = Math.max(0, Math.min(4, Math.round(value)));
      paintRatios();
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
  let shownGr = 0;
  let t = 0;
  const draw = () => {
    if (!alive) return;
    t += 0.016;
    const meter = typeof node.getMeterState === "function" ? node.getMeterState() : { gr: 0, level: 0 };
    const gr = Math.max(0, Math.min(24, Number.isFinite(meter.gr) ? meter.gr : 0));
    shownGr += (gr - shownGr) * 0.18;
    readoutRight.textContent = `RATIO ${RATIO_LABELS[curRatio]} \xB7 GR -${Math.min(20, shownGr).toFixed(1)} dB`;
    if (ctx) {
      const w = canvas.width;
      const h = canvas.height;
      ctx.clearRect(0, 0, w, h);
      const pivotX = w / 2;
      const pivotY = h - 24;
      const radius = 98;
      const startRad = 200 * Math.PI / 180;
      const endRad = 340 * Math.PI / 180;
      const face = ctx.createRadialGradient(pivotX, pivotY - 20, 10, pivotX, pivotY, radius + 26);
      face.addColorStop(0, "rgba(30,74,98,0.5)");
      face.addColorStop(1, "rgba(8,18,26,0.2)");
      ctx.fillStyle = face;
      ctx.beginPath();
      ctx.arc(pivotX, pivotY, radius + 24, Math.PI, Math.PI * 2);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = "rgba(56,189,248,0.55)";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(pivotX, pivotY, radius, startRad, endRad);
      ctx.stroke();
      ctx.strokeStyle = "rgba(56,189,248,0.18)";
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(pivotX, pivotY, radius - 10, startRad, endRad);
      ctx.stroke();
      ctx.font = '700 9px "JetBrains Mono", ui-monospace, monospace';
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      for (let g = 0; g <= 20; g += 2) {
        const deg2 = 340 - g / 20 * 140;
        const rad2 = deg2 * Math.PI / 180;
        const major = g % 5 === 0;
        const r0 = radius - (major ? 11 : 6);
        const r1 = radius + (major ? 3 : 1);
        ctx.strokeStyle = major ? "rgba(224,242,254,0.75)" : "rgba(125,211,252,0.35)";
        ctx.lineWidth = major ? 1.8 : 1;
        ctx.beginPath();
        ctx.moveTo(pivotX + Math.cos(rad2) * r0, pivotY + Math.sin(rad2) * r0);
        ctx.lineTo(pivotX + Math.cos(rad2) * r1, pivotY + Math.sin(rad2) * r1);
        ctx.stroke();
        if (major) {
          ctx.fillStyle = "#bae6fd";
          const lr = radius - 22;
          ctx.fillText(String(g), pivotX + Math.cos(rad2) * lr, pivotY + Math.sin(rad2) * lr);
        }
      }
      const deg = 340 - Math.min(20, shownGr) / 20 * 140;
      const rad = deg * Math.PI / 180;
      ctx.strokeStyle = "#f97316";
      ctx.lineWidth = 3;
      ctx.lineCap = "round";
      ctx.beginPath();
      ctx.moveTo(pivotX - Math.cos(rad) * 12, pivotY - Math.sin(rad) * 12);
      ctx.lineTo(pivotX + Math.cos(rad) * (radius - 6), pivotY + Math.sin(rad) * (radius - 6));
      ctx.stroke();
      ctx.fillStyle = "#0f2433";
      ctx.beginPath();
      ctx.arc(pivotX, pivotY, 10, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = "#7dd3fc";
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.font = '700 9px "JetBrains Mono", ui-monospace, monospace';
      ctx.textBaseline = "top";
      ctx.fillStyle = "#7dd3fc";
      ctx.textAlign = "left";
      ctx.fillText("GAIN REDUCTION \xB7 dB", 18, 10);
      ctx.fillStyle = "#e0f2fe";
      ctx.textAlign = "right";
      ctx.fillText(`-${Math.min(20, shownGr).toFixed(1)} dB`, w - 18, 10);
      ctx.fillStyle = "rgba(186,230,253,0.65)";
      ctx.textAlign = "center";
      ctx.fillText(curRatio === 4 ? "ALL BUTTONS IN \xB7 28:1" : `FET-76 \xB7 ${RATIO_LABELS[curRatio]}`, pivotX, h - 8);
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
