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

// plugins-src/master-maximizer-gui.js
async function createGui(plugin) {
  const node = plugin.audioNode;
  const ACCENT = "#fbbf24";
  const CHAR_LABELS = ["Fast", "Smooth"];
  const TP_LABELS = ["Sample Peak", "True Peak"];
  let infoMap = {};
  let values = {};
  try {
    const [rawInfo, rawValues] = await Promise.all([node.getParameterInfo(), node.getParameterValues(false)]);
    infoMap = rawInfo || {};
    values = rawValues || {};
  } catch (err) {
    console.warn("Master Maximizer GUI could not read parameters", err);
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
  const root = studioPanel("Master Maximizer", ACCENT, "IRC-style transparent brickwall lookahead limiter with Fast/Smooth character and true-peak protection.");
  root.style.minWidth = "0";
  root.style.background = "linear-gradient(180deg, rgba(32,31,28,0.98), rgba(11,10,9,0.99))";
  root.style.borderColor = "rgba(251,191,36,0.24)";
  const readout = document.createElement("div");
  readout.style.cssText = 'display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:4px 8px;min-width:0;padding:6px 9px;border-radius:8px;border:1px solid rgba(251,191,36,0.22);background:rgba(0,0,0,0.28);font-family:"JetBrains Mono",ui-monospace,monospace;';
  const readoutMain = document.createElement("span");
  readoutMain.style.cssText = "flex:1 1 auto;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-size:9.5px;font-weight:700;color:#fef3c7;";
  const readoutRight = document.createElement("span");
  readoutRight.style.cssText = "flex:none;white-space:nowrap;font-size:9px;font-weight:700;color:#fbbf24;";
  readout.append(readoutMain, readoutRight);
  root.appendChild(readout);
  const canvas = document.createElement("canvas");
  canvas.width = 520;
  canvas.height = 190;
  canvas.style.cssText = "display:block;width:100%;height:auto;border-radius:10px;border:1px solid rgba(251,191,36,0.22);background:radial-gradient(120% 120% at 50% 0%, rgba(58,44,18,0.72), rgba(10,9,7,0.97));";
  canvas.setAttribute("aria-label", "Master Maximizer gain reduction history");
  root.appendChild(canvas);
  let curChar = Math.max(0, Math.min(1, Math.round(initial("character"))));
  let curTp = Math.max(0, Math.min(1, Math.round(initial("tp"))));
  root.appendChild(sectionLabel("Limiter Character", "#8d98ab"));
  const charChooser = choiceRow("Character", CHAR_LABELS, curChar, ACCENT, (index) => {
    curChar = index;
    send("character", index);
    updateReadout();
  });
  const tpChooser = choiceRow("Peak Protection", TP_LABELS, curTp, "#38bdf8", (index) => {
    curTp = index;
    send("tp", index);
    updateReadout();
  });
  root.append(charChooser.el, tpChooser.el);
  if (infos.get("threshold")) infos.get("threshold").format = (v) => `${v.toFixed(1)} dB`;
  if (infos.get("ceiling")) infos.get("ceiling").format = (v) => `${v.toFixed(1)} dB`;
  root.appendChild(sectionLabel("Threshold & Ceiling", "#8d98ab"));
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
  addSlider("threshold", "#fbbf24");
  addSlider("ceiling", "#38bdf8");
  root.appendChild(grid);
  const valueOf = (id, fallback) => {
    const row = rows.get(id);
    return row && Number.isFinite(row.entry.value) ? row.entry.value : initial(id) || fallback;
  };
  let shownGr = 0;
  const updateReadout = () => {
    const ceil = valueOf("ceiling", -0.3);
    readoutMain.textContent = `IRC LIMITER \xB7 ${CHAR_LABELS[curChar].toUpperCase()} \xB7 ${TP_LABELS[curTp].toUpperCase()}`;
    readoutMain.title = "Lookahead brickwall limiter with Fast/Smooth character and true-peak protection";
    readoutRight.textContent = `GR ${shownGr >= 0.05 ? "-" : ""}${shownGr.toFixed(1)} dB \xB7 CEIL ${ceil.toFixed(1)} dB`;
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
    if (data.id === "character") {
      curChar = Math.max(0, Math.min(1, Math.round(value)));
      charChooser.setIndex(curChar);
      updateReadout();
      return;
    }
    if (data.id === "tp") {
      curTp = Math.max(0, Math.min(1, Math.round(value)));
      tpChooser.setIndex(curTp);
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
  const grHistory = [];
  const pushHistory = (gr) => {
    grHistory.push(Math.max(0, Math.min(24, gr)));
    while (grHistory.length > 150) grHistory.shift();
  };
  const draw = () => {
    if (!alive) return;
    t += 0.016;
    const meter = typeof node.getMeterState === "function" ? node.getMeterState() : { gr: 0, history: [] };
    const rawGr = Math.max(0, Math.min(24, Number.isFinite(meter.gr) ? meter.gr : 0));
    shownGr += (rawGr - shownGr) * 0.3;
    if (shownGr < 0.02 && rawGr === 0) shownGr = 0;
    pushHistory(Math.max(rawGr, shownGr * 0.9));
    updateReadout();
    const thr = valueOf("threshold", -6);
    const ceil = valueOf("ceiling", -0.3);
    if (ctx) {
      const w = canvas.width;
      const h = canvas.height;
      const plotL = 40;
      const plotR = 20;
      const plotT = 40;
      const plotB = 30;
      const plotW = w - plotL - plotR;
      const plotH = h - plotT - plotB;
      const topY = plotT;
      const bottomY = plotT + plotH;
      const maxDb = 18;
      ctx.clearRect(0, 0, w, h);
      ctx.fillStyle = "rgba(255,255,255,0.025)";
      ctx.fillRect(plotL, topY, plotW, plotH);
      ctx.font = '700 8px "JetBrains Mono", ui-monospace, monospace';
      ctx.textBaseline = "middle";
      for (let d = 0; d <= maxDb; d += 3) {
        const y = topY + d / maxDb * plotH;
        ctx.strokeStyle = d === 0 ? "rgba(251,191,36,0.36)" : d % 6 === 0 ? "rgba(251,191,36,0.14)" : "rgba(251,191,36,0.06)";
        ctx.lineWidth = d === 0 ? 1.2 : 1;
        ctx.beginPath();
        ctx.moveTo(plotL, y);
        ctx.lineTo(plotL + plotW, y);
        ctx.stroke();
        if (d % 6 === 0) {
          ctx.fillStyle = "rgba(253,230,138,0.6)";
          ctx.textAlign = "right";
          ctx.fillText(d === 0 ? "0 dB" : `-${d}`, plotL - 6, y);
        }
      }
      if (grHistory.length >= 2) {
        const n = grHistory.length;
        const xAt = (i) => plotL + plotW - (n - 1 - i) / 149 * plotW;
        const yAt = (gr) => topY + Math.max(0, Math.min(1, gr * 0.9 / maxDb)) * plotH;
        ctx.beginPath();
        ctx.moveTo(plotL, topY);
        const firstX = xAt(0);
        ctx.lineTo(firstX, topY);
        for (let i = 0; i < n; i++) ctx.lineTo(xAt(i), yAt(grHistory[i]));
        ctx.lineTo(xAt(n - 1), topY);
        ctx.closePath();
        const fill = ctx.createLinearGradient(0, topY, 0, bottomY);
        fill.addColorStop(0, "rgba(251,191,36,0.05)");
        fill.addColorStop(0.45, "rgba(251,191,36,0.26)");
        fill.addColorStop(1, "rgba(251,146,60,0.42)");
        ctx.fillStyle = fill;
        ctx.fill();
        ctx.beginPath();
        for (let i = 0; i < n; i++) {
          const x = xAt(i);
          const y = yAt(grHistory[i]);
          if (i === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
        ctx.strokeStyle = "#fbbf24";
        ctx.lineWidth = 2;
        ctx.lineJoin = "round";
        ctx.shadowColor = "rgba(251,191,36,0.7)";
        ctx.shadowBlur = 6;
        ctx.stroke();
        ctx.shadowBlur = 0;
        const lastX = xAt(n - 1);
        const lastY = yAt(grHistory[n - 1]);
        ctx.beginPath();
        ctx.arc(lastX, lastY, 3, 0, Math.PI * 2);
        ctx.fillStyle = "#fef3c7";
        ctx.fill();
      }
      const liveGr = Math.max(0, Math.min(24, shownGr));
      const barW = 6;
      const barX = w - plotR - barW + 2;
      ctx.fillStyle = "rgba(255,255,255,0.07)";
      ctx.fillRect(barX, topY, barW, plotH);
      ctx.fillStyle = liveGr > 6 ? "#fb7185" : "#fbbf24";
      const fillH = Math.max(0, Math.min(1, liveGr * 0.9 / maxDb)) * plotH;
      if (fillH > 0.5) ctx.fillRect(barX, topY, barW, fillH);
      ctx.font = '700 9px "JetBrains Mono", ui-monospace, monospace';
      ctx.textBaseline = "top";
      ctx.textAlign = "left";
      ctx.fillStyle = "#fde68a";
      ctx.fillText("GAIN REDUCTION HISTORY", plotL, 8);
      ctx.textAlign = "right";
      ctx.fillStyle = "#fef3c7";
      ctx.fillText(`${liveGr >= 0.05 ? "-" : ""}${liveGr.toFixed(1)} dB GR`, w - plotR, 8);
      ctx.font = '700 8.5px "JetBrains Mono", ui-monospace, monospace';
      ctx.textBaseline = "bottom";
      ctx.textAlign = "left";
      ctx.fillStyle = "rgba(253,230,138,0.7)";
      ctx.fillText(`THR ${thr.toFixed(1)} dB \xB7 CEIL ${ceil.toFixed(1)} dB \xB7 LOOKAHEAD BRICKWALL`, plotL, h - 5);
      ctx.textAlign = "right";
      ctx.fillText(`${CHAR_LABELS[curChar].toUpperCase()} \xB7 ${TP_LABELS[curTp].toUpperCase()}`, w - plotR, h - 5);
      if (grHistory.length < 2 || Math.max(...grHistory.slice(-20)) < 0.05) {
        const sx = plotL + t * 40 % plotW;
        ctx.strokeStyle = "rgba(251,191,36,0.22)";
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(sx, topY);
        ctx.lineTo(sx, bottomY);
        ctx.stroke();
      }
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
