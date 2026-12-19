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

// plugins-src/ghost-layer-gui.js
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
    console.warn("Ghost Layer GUI could not read parameters", err);
  }
  const infos = /* @__PURE__ */ new Map();
  for (const info of Object.values(infoMap)) {
    if (!info || typeof info !== "object") continue;
    const id = typeof info.id === "string" && info.id ? info.id : "";
    if (id) infos.set(id, { ...info, id });
  }
  const initial = (id) => {
    const v = values[id]?.value;
    return Number.isFinite(v) ? v : infos.get(id)?.defaultValue ?? 0;
  };
  const root = studioPanel("Ghost Layer", ACCENT, "Underground vocal doubler. Two detuned ghosts, wide and mono-safe.");
  root.style.minWidth = "0";
  root.style.background = "linear-gradient(180deg, rgba(27,20,44,0.97), rgba(10,8,19,0.99))";
  const readout = document.createElement("div");
  readout.style.cssText = 'display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:4px 8px;min-width:0;padding:5px 8px;border-radius:8px;border:1px solid rgba(192,132,252,0.16);background:rgba(192,132,252,0.06);font-family:"JetBrains Mono",ui-monospace,monospace;font-size:8.5px;color:#c4b5fd;letter-spacing:0.02em;';
  const readoutText = document.createElement("span");
  readoutText.textContent = "2 voices \xB7 \xB112 ct \xB7 18 ms Haas";
  readoutText.style.cssText = "flex:1 1 auto;min-width:0;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;";
  const monoTag = document.createElement("span");
  monoTag.style.cssText = "display:inline-flex;align-items:center;gap:4px;font-size:8px;font-weight:700;letter-spacing:0.1em;color:#5ce1b9;white-space:nowrap;flex:none;";
  const monoDot = document.createElement("span");
  monoDot.style.cssText = "width:5px;height:5px;border-radius:50%;background:#5ce1b9;box-shadow:0 0 6px #5ce1b9;flex:none;";
  monoTag.append(monoDot, document.createTextNode("MONO SAFE"));
  readout.append(readoutText, monoTag);
  root.appendChild(readout);
  const canvas = document.createElement("canvas");
  canvas.width = 560;
  canvas.height = 150;
  canvas.style.cssText = "display:block;width:100%;height:auto;border-radius:9px;border:1px solid rgba(192,132,252,0.2);background:radial-gradient(120% 100% at 50% 20%, rgba(88,28,135,0.35), rgba(5,6,12,0.95));";
  canvas.setAttribute("aria-label", "Ghost Layer stereo field visualizer");
  root.appendChild(canvas);
  const rows = /* @__PURE__ */ new Map();
  const controls = [];
  const addSlider = (id, parent, accent, format) => {
    const info = infos.get(id);
    if (!info) return;
    if (format) info.format = format;
    const row = sliderRow(node, info, initial(id), accent, { grow: true });
    controls.push(row);
    rows.set(id, row);
    parent.appendChild(row.el);
  };
  const widthWrap = document.createElement("div");
  widthWrap.style.cssText = "display:flex;flex-direction:column;gap:2px;";
  addSlider("width", widthWrap, ACCENT, (v) => `${Math.round(v * 100)}%`);
  root.appendChild(widthWrap);
  const grid = document.createElement("div");
  grid.style.cssText = "display:grid;grid-template-columns:repeat(auto-fit,minmax(118px,1fr));gap:5px 8px;align-items:start;min-width:0;";
  addSlider("detune", grid, "#818cf8", (v) => `${Math.round(v)} ct`);
  addSlider("haas", grid, "#22d3ee", (v) => `${Math.round(v)} ms`);
  addSlider("lowCut", grid, "#5ce1b9", (v) => `${Math.round(v)} Hz`);
  addSlider("mix", grid, "#f2ede2", (v) => `${Math.round(v * 100)}%`);
  root.appendChild(grid);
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
  };
  node.addEventListener("wam-automation", onAutomation);
  const ctx = canvas.getContext("2d");
  let raf = 0;
  let alive = true;
  let t = 0;
  let shownCorr = 0;
  let shownL = 0;
  let shownR = 0;
  let lastSummary = "";
  let lastMonoGood = true;
  const valueOf = (id, fallback) => {
    const row = rows.get(id);
    return row && Number.isFinite(row.entry.value) ? row.entry.value : fallback;
  };
  const draw = () => {
    if (!alive) return;
    t += 0.016;
    const state = typeof node.getMeterState === "function" ? node.getMeterState() : { corr: 0, left: 0, right: 0 };
    const corr = Number.isFinite(state.corr) ? state.corr : 0;
    const levelL = Number.isFinite(state.left) ? state.left : 0;
    const levelR = Number.isFinite(state.right) ? state.right : 0;
    const width = valueOf("width", 0.7);
    const det = Math.round(valueOf("detune", 12));
    const haas = Math.round(valueOf("haas", 18));
    const lowCut = Math.round(valueOf("lowCut", 120));
    shownCorr += (corr - shownCorr) * 0.12;
    shownL += (Math.min(1, levelL) - shownL) * 0.2;
    shownR += (Math.min(1, levelR) - shownR) * 0.2;
    const summary = `2 voices \xB7 \xB1${det} ct \xB7 ${haas} ms Haas`;
    if (summary !== lastSummary) {
      lastSummary = summary;
      readoutText.textContent = summary;
      readoutText.title = `Low-cut ${lowCut} Hz \xB7 Width ${Math.round(width * 100)}%`;
    }
    const monoGood = shownCorr > 0.05;
    if (monoGood !== lastMonoGood) {
      lastMonoGood = monoGood;
      const color = monoGood ? "#5ce1b9" : "#fbbf24";
      monoTag.style.color = color;
      monoDot.style.background = color;
      monoDot.style.boxShadow = `0 0 6px ${color}`;
    }
    if (ctx) {
      const w = canvas.width;
      const h = canvas.height;
      ctx.clearRect(0, 0, w, h);
      const fieldBottom = h - 54;
      ctx.strokeStyle = "rgba(192,132,252,0.12)";
      ctx.lineWidth = 1;
      for (let i = 1; i < 4; i++) {
        const x = w / 4 * i;
        ctx.beginPath();
        ctx.moveTo(x, 6);
        ctx.lineTo(x, fieldBottom);
        ctx.stroke();
      }
      const horizon = fieldBottom * 0.5;
      ctx.strokeStyle = "rgba(255,255,255,0.07)";
      ctx.beginPath();
      ctx.moveTo(0, horizon);
      ctx.lineTo(w, horizon);
      ctx.stroke();
      ctx.setLineDash([4, 5]);
      ctx.strokeStyle = "rgba(192,132,252,0.28)";
      ctx.beginPath();
      ctx.moveTo(w / 2, 4);
      ctx.lineTo(w / 2, fieldBottom);
      ctx.stroke();
      ctx.setLineDash([]);
      const spread = 0.2 + width * 0.26;
      const wobble = 0.012 + width * 0.02;
      const ghostAX = w / 2 - w * spread * (0.95 + 0.06 * Math.sin(t * 1.7));
      const ghostBX = w / 2 + w * spread * (0.95 + 0.06 * Math.sin(t * 1.3 + 1.1));
      const ghostAY = 5 + horizon * (0.82 + 0.16 * Math.sin(t * 2.1));
      const ghostBY = 5 + horizon * (0.82 + 0.16 * Math.sin(t * 1.8 + 2.2));
      const dot = (x, y, r, inner, outer, alpha) => {
        const grad = ctx.createRadialGradient(x, y, 0, x, y, r * 3.4);
        grad.addColorStop(0, inner);
        grad.addColorStop(0.45, outer);
        grad.addColorStop(1, "rgba(0,0,0,0)");
        ctx.globalAlpha = alpha;
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.arc(x, y, r * 3.4, 0, Math.PI * 2);
        ctx.fill();
        ctx.globalAlpha = 1;
        ctx.fillStyle = inner;
        ctx.beginPath();
        ctx.arc(x, y, r, 0, Math.PI * 2);
        ctx.fill();
      };
      ctx.strokeStyle = "rgba(192,132,252,0.2)";
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.arc(ghostAX, ghostAY, 10 + 5 * Math.sin(t * 2.4), 0, Math.PI * 2);
      ctx.stroke();
      ctx.strokeStyle = "rgba(129,140,248,0.2)";
      ctx.beginPath();
      ctx.arc(ghostBX, ghostBY, 10 + 5 * Math.sin(t * 2.4 + 1.6), 0, Math.PI * 2);
      ctx.stroke();
      dot(w / 2, horizon, 3.4, "#f2ede2", "rgba(242,237,226,0.35)", 0.55);
      dot(ghostAX, ghostAY, 5.2 + levelL * 3, ACCENT, "rgba(192,132,252,0.45)", 0.9);
      dot(ghostBX, ghostBY, 5.2 + levelR * 3, "#818cf8", "rgba(129,140,248,0.45)", 0.9);
      ctx.font = '700 9px "JetBrains Mono", ui-monospace, monospace';
      ctx.textBaseline = "middle";
      ctx.fillStyle = "rgba(196,181,253,0.75)";
      ctx.textAlign = "center";
      ctx.fillText("+", ghostAX + 14, ghostAY - 12);
      ctx.fillText("\u2212", ghostBX - 14, ghostBY - 12);
      const corrY = h - 39;
      const barX = 92;
      const barW = w - 184;
      const barH = 6;
      ctx.fillStyle = "rgba(255,255,255,0.07)";
      ctx.fillRect(barX, corrY, barW, barH);
      const centerX = barX + barW / 2;
      ctx.fillStyle = "rgba(255,255,255,0.28)";
      ctx.fillRect(centerX - 0.5, corrY - 2, 1, barH + 4);
      const corrPos = centerX + barW / 2 * Math.max(-1, Math.min(1, shownCorr));
      ctx.fillStyle = shownCorr >= 0 ? "#5ce1b9" : "#fb7185";
      ctx.fillRect(Math.min(centerX, corrPos), corrY + 1, Math.max(1, Math.abs(corrPos - centerX)), barH - 2);
      ctx.beginPath();
      ctx.arc(corrPos, corrY + barH / 2, 4, 0, Math.PI * 2);
      ctx.fill();
      ctx.font = '700 8.5px "JetBrains Mono", ui-monospace, monospace';
      ctx.fillStyle = "#8d98ab";
      ctx.textAlign = "left";
      ctx.fillText("CORR", 14, corrY + barH / 2);
      ctx.textAlign = "right";
      ctx.fillStyle = shownCorr >= 0 ? "#5ce1b9" : "#fb7185";
      ctx.fillText(`${shownCorr >= 0 ? "+" : ""}${shownCorr.toFixed(2)}`, w - 14, corrY + barH / 2);
      const lvlY = h - 19;
      const halfW = (w - 92) / 2;
      const fillLevel = (x0, level, color) => {
        ctx.fillStyle = "rgba(255,255,255,0.07)";
        ctx.fillRect(x0, lvlY, halfW, 5);
        ctx.fillStyle = color;
        ctx.fillRect(x0, lvlY, halfW * Math.max(0, Math.min(1, level * 1.8)), 5);
      };
      fillLevel(barX, shownL, ACCENT);
      fillLevel(barX + halfW + 8, shownR, "#818cf8");
      ctx.fillStyle = "#8d98ab";
      ctx.textAlign = "left";
      ctx.fillText("L", 14, lvlY + 2.5);
      ctx.textAlign = "right";
      ctx.fillText("R", w - 14, lvlY + 2.5);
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
