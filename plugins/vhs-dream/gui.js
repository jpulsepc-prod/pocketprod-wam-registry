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

// plugins-src/vhs-dream-gui.js
var ACCENT = "#f472b6";
var CYAN = "#22d3ee";
var MODULE_LABELS = [
  ["drift", "DRIFT"],
  ["heat", "HEAT"],
  ["magic", "MAGIC"],
  ["wash", "WASH"],
  ["static", "STATIC"]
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
    console.warn("VHS Dream GUI could not read parameters", err);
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
  const root = studioPanel("VHS Dream", ACCENT, "1980s tape dream. Drift, heat, dark chorus, wash hall and static.");
  root.style.minWidth = "0";
  root.style.background = "linear-gradient(180deg, rgba(26,19,45,0.98), rgba(9,8,18,0.99))";
  root.style.borderColor = "rgba(244,114,182,0.26)";
  const readout = document.createElement("div");
  readout.style.cssText = 'display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:4px 8px;min-width:0;padding:6px 9px;border-radius:8px;border:1px solid rgba(244,114,182,0.2);background:rgba(0,0,0,0.3);font-family:"JetBrains Mono",ui-monospace,monospace;';
  const readoutMain = document.createElement("span");
  readoutMain.style.cssText = "flex:1 1 auto;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-size:9.5px;font-weight:700;color:#fce7f3;";
  const readoutTag = document.createElement("span");
  readoutTag.style.cssText = `flex:none;white-space:nowrap;font-size:8.5px;font-weight:700;color:${CYAN};`;
  readout.append(readoutMain, readoutTag);
  root.appendChild(readout);
  const canvas = document.createElement("canvas");
  canvas.width = 520;
  canvas.height = 170;
  canvas.style.cssText = "display:block;width:100%;height:auto;border-radius:10px;border:1px solid rgba(244,114,182,0.22);background:radial-gradient(120% 120% at 50% 0%, rgba(59,27,90,0.68), rgba(5,6,16,0.98));";
  canvas.setAttribute("aria-label", "VHS Dream animated tape monitor visualizer");
  root.appendChild(canvas);
  const strip = document.createElement("div");
  strip.style.cssText = "display:flex;flex-wrap:wrap;gap:4px;min-width:0;";
  const stripEls = /* @__PURE__ */ new Map();
  MODULE_LABELS.forEach(([id, label], index) => {
    const chip = document.createElement("span");
    chip.style.cssText = 'flex:1 1 52px;display:inline-flex;align-items:center;justify-content:center;gap:4px;min-width:0;padding:4px 5px;border-radius:6px;border:1px solid rgba(255,255,255,0.07);background:rgba(255,255,255,0.03);font-family:"JetBrains Mono",ui-monospace,monospace;font-size:7.5px;font-weight:700;letter-spacing:0.04em;color:#8b86a3;white-space:nowrap;';
    const led = document.createElement("i");
    led.style.cssText = "width:5px;height:5px;border-radius:50%;background:#3b3550;flex:none;";
    chip.append(led, document.createTextNode(label));
    strip.appendChild(chip);
    stripEls.set(id, { chip, led, index });
  });
  root.appendChild(strip);
  if (infos.get("drift")) infos.get("drift").format = (v) => `${Math.round(v * 100)}%`;
  if (infos.get("static")) infos.get("static").format = (v) => `${Math.round(v * 100)}%`;
  if (infos.get("wash")) infos.get("wash").format = (v) => `${Math.round(v * 100)}%`;
  if (infos.get("magic")) infos.get("magic").format = (v) => `${Math.round(v * 100)}%`;
  if (infos.get("heat")) infos.get("heat").format = (v) => `${Math.round(v * 100)}%`;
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
  addSlider("drift", CYAN);
  addSlider("heat", "#fb923c");
  addSlider("magic", ACCENT);
  addSlider("wash", "#a78bfa");
  addSlider("static", "#e2e8f0");
  root.appendChild(grid);
  const valueOf = (id, fallback) => {
    const row = rows.get(id);
    return row && Number.isFinite(row.entry.value) ? row.entry.value : initial(id) || fallback;
  };
  const readoutSummary = () => {
    const vals = MODULE_LABELS.map(([id, label]) => `${label} ${Math.round(valueOf(id, 0) * 100)}%`);
    readoutMain.textContent = vals.slice(0, 3).join(" \xB7 ");
    readoutMain.title = vals.join(" \xB7 ");
    readoutTag.textContent = "SP \xB7 HI-FI";
  };
  readoutSummary();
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
    readoutSummary();
  };
  node.addEventListener("wam-automation", onAutomation);
  const ctx = canvas.getContext("2d");
  let raf = 0;
  let alive = true;
  let t = 0;
  let paintTick = 0;
  const draw = () => {
    if (!alive) return;
    t += 0.016;
    if (paintTick++ % 15 === 0) readoutSummary();
    const drift = valueOf("drift", 0.35);
    const staticAmt = valueOf("static", 0.25);
    const wash = valueOf("wash", 0.35);
    const magic = valueOf("magic", 0.4);
    const heat = valueOf("heat", 0.35);
    MODULE_LABELS.forEach(([id, label]) => {
      const val = valueOf(id, 0);
      const item = stripEls.get(id);
      if (!item) return;
      const on = val > 0.08;
      const color = id === "drift" ? CYAN : id === "heat" ? "#fb923c" : id === "magic" ? ACCENT : id === "wash" ? "#a78bfa" : "#e2e8f0";
      item.chip.style.color = on ? "#fdf4ff" : "#746f8a";
      item.chip.style.borderColor = on ? color : "rgba(255,255,255,0.07)";
      item.chip.style.background = on ? "color-mix(in srgb, " + color + " 16%, transparent)" : "rgba(255,255,255,0.03)";
      item.led.style.background = on ? color : "#3b3550";
      item.led.style.boxShadow = on ? `0 0 6px ${color}` : "none";
    });
    if (ctx) {
      const w = canvas.width;
      const h = canvas.height;
      ctx.clearRect(0, 0, w, h);
      const frameX = 16;
      const frameY = 14;
      const frameW = w - 32;
      const frameH = h - 28;
      ctx.fillStyle = "rgba(4,8,18,0.82)";
      ctx.fillRect(frameX, frameY, frameW, frameH);
      ctx.strokeStyle = "rgba(34,211,238,0.18)";
      ctx.lineWidth = 1;
      ctx.strokeRect(frameX, frameY, frameW, frameH);
      const glow = ctx.createRadialGradient(w * 0.5, frameY + frameH * 0.55, 4, w * 0.5, frameY + frameH * 0.55, frameW * 0.55);
      glow.addColorStop(0, `rgba(244,114,182,${0.08 + wash * 0.25})`);
      glow.addColorStop(0.45, `rgba(167,139,250,${0.04 + wash * 0.14})`);
      glow.addColorStop(1, "rgba(0,0,0,0)");
      ctx.fillStyle = glow;
      ctx.fillRect(frameX, frameY, frameW, frameH);
      const drawWave = (offsetX, offsetY, color, alpha, phase) => {
        ctx.beginPath();
        for (let i = 0; i <= 140; i++) {
          const u = i / 140;
          const x = frameX + 10 + offsetX + u * (frameW - 20);
          const wob = Math.sin(u * 12 + t * (1.7 + drift * 2.2) + phase) * (2 + drift * 7);
          const tracking = Math.exp(-Math.pow((u - t * 0.16 % 1) / 0.07, 2)) * (6 + drift * 10);
          const y = frameY + frameH * 0.5 + Math.sin(u * Math.PI * 3.2 + phase) * (frameH * 0.16) + wob + tracking + offsetY;
          if (i === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
        ctx.strokeStyle = color;
        ctx.globalAlpha = alpha;
        ctx.lineWidth = 2.2;
        ctx.lineJoin = "round";
        ctx.stroke();
        ctx.globalAlpha = 1;
      };
      const rgbOffset = 1 + drift * 4 + magic * 1.5;
      drawWave(-rgbOffset * 2, 0, "#22d3ee", 0.68 + magic * 0.2, 0);
      drawWave(0, 0, "#f8fafc", 0.72, 0.4);
      drawWave(rgbOffset * 2, 0, "#f472b6", 0.68 + heat * 0.2, 0.8);
      const bandY = frameY + t * 46 % frameH;
      ctx.fillStyle = `rgba(255,255,255,${0.04 + drift * 0.07})`;
      ctx.fillRect(frameX, bandY, frameW, 7 + drift * 8);
      ctx.fillStyle = `rgba(34,211,238,${0.14 + drift * 0.16})`;
      ctx.fillRect(frameX, bandY + 1, frameW, 1.5);
      ctx.fillStyle = "rgba(0,0,0,0.2)";
      for (let y = frameY + 2; y < frameY + frameH; y += 5) ctx.fillRect(frameX, y, frameW, 1.5);
      const specks = Math.round(staticAmt * 160);
      for (let i = 0; i < specks; i++) {
        const sx = frameX + (Math.sin(i * 12.9898 + t * 41.3) * 43758.5453 % 1 + 1) % 1 * frameW;
        const sy = frameY + (Math.sin(i * 78.233 + t * 37.7) * 24634.6345 % 1 + 1) % 1 * frameH;
        ctx.fillStyle = `rgba(248,250,252,${0.18 + staticAmt * 0.45})`;
        ctx.fillRect(sx, sy, i % 5 === 0 ? 2 : 1.2, 1.2);
      }
      ctx.font = '700 11px "JetBrains Mono", ui-monospace, monospace';
      ctx.textAlign = "left";
      ctx.textBaseline = "top";
      ctx.fillStyle = CYAN;
      ctx.fillText("\u25B6 PLAY", frameX + 10, frameY + 8);
      ctx.fillStyle = "rgba(248,250,252,0.85)";
      ctx.textAlign = "right";
      ctx.fillText("SP  0:00:00", frameX + frameW - 10, frameY + 8);
      ctx.fillStyle = ACCENT;
      ctx.textAlign = "left";
      ctx.textBaseline = "bottom";
      ctx.fillText("DREAM", frameX + 10, frameY + frameH - 8);
      ctx.fillStyle = "rgba(34,211,238,0.85)";
      ctx.textAlign = "right";
      ctx.fillText(`DRIFT ${Math.round(drift * 100)}% \xB7 WASH ${Math.round(wash * 100)}%`, frameX + frameW - 10, frameY + frameH - 8);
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
