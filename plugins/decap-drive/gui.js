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

// plugins-src/decap-drive-gui.js
var ACCENT = "#eab308";
var STYLE_NAMES = ["A \xB7 American Console", "E \xB7 British Console", "N \xB7 Discrete Preamp", "T \xB7 Triode Tube", "P \xB7 Pentode Tube"];
var STYLE_SHORT = ["A", "E", "N", "T", "P"];
async function createGui(plugin) {
  const node = plugin.audioNode;
  let infoMap = {};
  let values = {};
  try {
    const [rawInfo, rawValues] = await Promise.all([node.getParameterInfo(), node.getParameterValues(false)]);
    infoMap = rawInfo || {};
    values = rawValues || {};
  } catch (err) {
    console.warn("Decap Drive GUI could not read parameters", err);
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
  let curStyle = Math.max(0, Math.min(4, Math.round(initial("style"))));
  let curPunish = Math.max(0, Math.min(1, Math.round(initial("punish"))));
  const shapeFor = (style, x) => {
    if (style === 0) return Math.tanh(x * 1.05);
    if (style === 1) return Math.tanh(x * 1.3 + 0.04) - Math.tanh(0.04) + 0.03 * Math.tanh(x * 2.4);
    if (style === 2) return (Math.tanh(x * 1.1) + 0.1 * Math.tanh(x * 2.7)) * 0.92;
    if (style === 3) return (Math.tanh(x * 1.08 + 0.2) - Math.tanh(0.2)) * 0.98;
    return Math.tanh((Math.tanh(x * 1.55) + 0.1 * Math.tanh(x * 3.5)) * 1.08);
  };
  const root = studioPanel("Decap Drive", ACCENT, "Five console and tube saturation styles with Drive, Punish, Thump and Tone tilt.");
  root.style.minWidth = "0";
  root.style.background = "linear-gradient(180deg, rgba(42,32,14,0.98), rgba(14,10,5,0.99))";
  root.style.borderColor = "rgba(234,179,8,0.24)";
  const readout = document.createElement("div");
  readout.style.cssText = 'display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:4px 8px;min-width:0;padding:6px 9px;border-radius:8px;border:1px solid rgba(234,179,8,0.22);background:rgba(0,0,0,0.28);font-family:"JetBrains Mono",ui-monospace,monospace;';
  const readoutMain = document.createElement("span");
  readoutMain.style.cssText = "flex:1 1 auto;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-size:9.5px;font-weight:700;color:#fef9c3;";
  const readoutRight = document.createElement("span");
  readoutRight.style.cssText = "flex:none;white-space:nowrap;font-size:9px;font-weight:700;color:#eab308;";
  readout.append(readoutMain, readoutRight);
  root.appendChild(readout);
  const canvas = document.createElement("canvas");
  canvas.width = 520;
  canvas.height = 164;
  canvas.style.cssText = "display:block;width:100%;height:auto;border-radius:10px;border:1px solid rgba(234,179,8,0.22);background:radial-gradient(120% 120% at 50% 0%, rgba(62,46,16,0.72), rgba(12,9,4,0.97));";
  canvas.setAttribute("aria-label", "Decap Drive style transfer curves");
  root.appendChild(canvas);
  root.appendChild(sectionLabel("Saturation Style", "#8d98ab"));
  const styleGrid = document.createElement("div");
  styleGrid.className = "pp-style-grid";
  styleGrid.style.cssText = "display:grid;grid-template-columns:repeat(5,minmax(0,1fr));gap:4px;min-width:0;";
  const styleButtons = [];
  const paintStyles = () => {
    styleButtons.forEach((btn, idx) => {
      const on = idx === curStyle;
      btn.style.borderColor = on ? ACCENT : "rgba(255,255,255,0.1)";
      btn.style.background = on ? "color-mix(in srgb, #eab308 20%, transparent)" : "rgba(255,255,255,0.04)";
      btn.style.color = on ? "#fef9c3" : "#a89a7a";
      btn.setAttribute("aria-pressed", String(on));
    });
  };
  STYLE_SHORT.forEach((label, idx) => {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.textContent = label;
    btn.title = STYLE_NAMES[idx];
    btn.setAttribute("aria-label", STYLE_NAMES[idx]);
    btn.style.cssText = 'min-height:44px;padding:0 4px;border-radius:8px;border:1px solid rgba(255,255,255,0.1);background:rgba(255,255,255,0.04);color:#a89a7a;font-family:"JetBrains Mono",ui-monospace,monospace;font-size:12px;font-weight:700;cursor:pointer;touch-action:manipulation;';
    btn.addEventListener("click", () => {
      curStyle = idx;
      send("style", idx);
      paintStyles();
      updateReadout();
    });
    styleButtons.push(btn);
    styleGrid.appendChild(btn);
  });
  root.appendChild(styleGrid);
  const punishChooser = choiceRow("Punish", ["Off", "+20 dB"], curPunish, ACCENT, (index) => {
    curPunish = index;
    send("punish", index);
    updateReadout();
  });
  root.appendChild(punishChooser.el);
  if (infos.get("drive")) infos.get("drive").format = (v) => `${Math.round(v * 100)}%`;
  if (infos.get("thump")) infos.get("thump").format = (v) => `${Math.round(v * 100)}%`;
  if (infos.get("tone")) infos.get("tone").format = (v) => v < -0.01 ? `DARK ${Math.round(-v * 100)}%` : v > 0.01 ? `BRIGHT ${Math.round(v * 100)}%` : "0";
  if (infos.get("mix")) infos.get("mix").format = (v) => `${Math.round(v * 100)}%`;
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
  addSlider("drive", "#eab308");
  addSlider("thump", "#f97316");
  addSlider("tone", "#a3e635");
  addSlider("mix", "#f2ede2");
  root.appendChild(grid);
  const valueOf = (id, fallback) => {
    const row = rows.get(id);
    return row && Number.isFinite(row.entry.value) ? row.entry.value : initial(id) || fallback;
  };
  const updateReadout = () => {
    const pos = STYLE_NAMES[curStyle].split(" \xB7 ");
    readoutMain.textContent = `STYLE ${pos[0]} \xB7 ${pos[1].toUpperCase()}`;
    readoutMain.title = STYLE_NAMES[curStyle];
    readoutRight.textContent = `${curPunish ? "PUNISH +20 dB" : "NORMAL"} \xB7 2\xD7 OS`;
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
    if (data.id === "style") {
      curStyle = Math.max(0, Math.min(4, Math.round(value)));
      paintStyles();
      updateReadout();
      return;
    }
    if (data.id === "punish") {
      curPunish = Math.max(0, Math.min(1, Math.round(value)));
      punishChooser.setIndex(curPunish);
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
  let shownLevel = 0;
  const draw = () => {
    if (!alive) return;
    const meter = typeof node.getMeterState === "function" ? node.getMeterState() : { level: 0 };
    const level = Math.max(0, Math.min(1, Number.isFinite(meter.level) ? meter.level : 0));
    shownLevel += (level - shownLevel) * 0.2;
    const drive = Math.max(0, Math.min(1, valueOf("drive", 0.45)));
    const displayPre = 1 + drive * 4;
    if (ctx) {
      const w = canvas.width;
      const h = canvas.height;
      const padL = 30;
      const padR = 20;
      const padT = 22;
      const padB = 28;
      const plotW = w - padL - padR;
      const plotH = h - padT - padB;
      const mapX = (v) => padL + (Math.max(-1, Math.min(1, v)) + 1) / 2 * plotW;
      const mapY = (v) => padT + (1 - (Math.max(-1.2, Math.min(1.2, v)) + 1.2) / 2.4) * plotH;
      ctx.clearRect(0, 0, w, h);
      ctx.fillStyle = "rgba(255,255,255,0.025)";
      ctx.fillRect(padL, padT, plotW, plotH);
      ctx.lineWidth = 1;
      for (let i = 0; i <= 4; i++) {
        const x = padL + plotW * i / 4;
        const y = padT + plotH * i / 4;
        ctx.strokeStyle = "rgba(234,179,8,0.09)";
        ctx.beginPath();
        ctx.moveTo(x, padT);
        ctx.lineTo(x, padT + plotH);
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(padL, y);
        ctx.lineTo(padL + plotW, y);
        ctx.stroke();
      }
      ctx.strokeStyle = "rgba(255,255,255,0.12)";
      ctx.beginPath();
      ctx.moveTo(mapX(-1), mapY(-1));
      ctx.lineTo(mapX(1), mapY(1));
      ctx.stroke();
      for (let s = 0; s < 5; s++) {
        if (s === curStyle) continue;
        ctx.beginPath();
        for (let i = 0; i <= 90; i++) {
          const x = i / 90 * 2 - 1;
          const y = shapeFor(s, x * displayPre);
          if (i === 0) ctx.moveTo(mapX(x), mapY(y));
          else ctx.lineTo(mapX(x), mapY(y));
        }
        ctx.strokeStyle = "rgba(255,255,255,0.15)";
        ctx.lineWidth = 1.2;
        ctx.stroke();
      }
      ctx.beginPath();
      for (let i = 0; i <= 130; i++) {
        const x = i / 130 * 2 - 1;
        const y = shapeFor(curStyle, x * displayPre);
        if (i === 0) ctx.moveTo(mapX(x), mapY(y));
        else ctx.lineTo(mapX(x), mapY(y));
      }
      const grad = ctx.createLinearGradient(padL, 0, padL + plotW, 0);
      grad.addColorStop(0, "#f97316");
      grad.addColorStop(0.5, "#eab308");
      grad.addColorStop(1, "#fef08a");
      ctx.strokeStyle = grad;
      ctx.lineWidth = 2.6;
      ctx.lineJoin = "round";
      ctx.stroke();
      const lx = shownLevel;
      const ly = shapeFor(curStyle, lx * displayPre);
      ctx.strokeStyle = "rgba(255,255,255,0.3)";
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(mapX(lx), padT);
      ctx.lineTo(mapX(lx), padT + plotH);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(mapX(lx), mapY(ly), 5, 0, Math.PI * 2);
      ctx.fillStyle = "#fefce8";
      ctx.fill();
      ctx.strokeStyle = ACCENT;
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.font = '700 9px "JetBrains Mono", ui-monospace, monospace';
      ctx.textBaseline = "top";
      ctx.fillStyle = "#fde047";
      ctx.textAlign = "left";
      ctx.fillText(`STYLE ${STYLE_SHORT[curStyle]} \xB7 2\xD7 OVERSAMPLED`, padL, 6);
      ctx.fillStyle = "#fef9c3";
      ctx.textAlign = "right";
      ctx.fillText(STYLE_NAMES[curStyle].split(" \xB7 ")[1].toUpperCase(), w - padR, 6);
      ctx.fillStyle = "rgba(253,224,71,0.78)";
      ctx.textBaseline = "bottom";
      ctx.textAlign = "left";
      ctx.fillText("A  E  N  T  P", padL, h - 6);
      ctx.textAlign = "right";
      ctx.fillText(curPunish ? "PUNISH +20 dB" : "NORMAL", w - padR, h - 6);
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
