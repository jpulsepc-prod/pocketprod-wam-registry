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

// plugins-src/echotape-boy-gui.js
async function createGui(plugin) {
  const node = plugin.audioNode;
  const ACCENT = "#fb923c";
  const DIV_LABELS = ["1/16", "1/8", "1/8T", "1/4", "1/4 D", "1/2", "1/1"];
  const DIV_BEATS = [0.25, 0.5, 1 / 3, 1, 1.5, 2, 4];
  let infoMap = {};
  let values = {};
  try {
    const [rawInfo, rawValues] = await Promise.all([node.getParameterInfo(), node.getParameterValues(false)]);
    infoMap = rawInfo || {};
    values = rawValues || {};
  } catch (err) {
    console.warn("EchoTape Boy GUI could not read parameters", err);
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
  const root = studioPanel("EchoTape Boy", ACCENT, "Tempo-synced stereo / ping-pong tape delay with saturation, wow and flutter.");
  root.style.minWidth = "0";
  root.style.background = "linear-gradient(180deg, rgba(44,28,14,0.98), rgba(13,8,4,0.99))";
  root.style.borderColor = "rgba(251,146,60,0.24)";
  const readout = document.createElement("div");
  readout.style.cssText = 'display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:4px 8px;min-width:0;padding:6px 9px;border-radius:8px;border:1px solid rgba(251,146,60,0.22);background:rgba(0,0,0,0.28);font-family:"JetBrains Mono",ui-monospace,monospace;';
  const readoutMain = document.createElement("span");
  readoutMain.style.cssText = "flex:1 1 auto;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-size:9.5px;font-weight:700;color:#ffedd5;";
  const readoutRight = document.createElement("span");
  readoutRight.style.cssText = "flex:none;white-space:nowrap;font-size:9px;font-weight:700;color:#fb923c;";
  readout.append(readoutMain, readoutRight);
  root.appendChild(readout);
  const canvas = document.createElement("canvas");
  canvas.width = 520;
  canvas.height = 166;
  canvas.style.cssText = "display:block;width:100%;height:auto;border-radius:10px;border:1px solid rgba(251,146,60,0.22);background:radial-gradient(120% 120% at 50% 0%, rgba(70,40,16,0.72), rgba(11,7,3,0.97));";
  canvas.setAttribute("aria-label", "EchoTape Boy stereo tape echo visualizer");
  root.appendChild(canvas);
  let curDiv = Math.max(0, Math.min(6, Math.round(initial("division"))));
  let curRoute = Math.max(0, Math.min(1, Math.round(initial("pingpong"))));
  let curLofi = Math.max(0, Math.min(1, Math.round(initial("lofi"))));
  root.appendChild(sectionLabel("Tempo & Routing", "#8d98ab"));
  const divChooser = choiceRow("Note Division", DIV_LABELS, curDiv, ACCENT, (index) => {
    curDiv = index;
    send("division", index);
    updateReadout();
  });
  const routeChooser = choiceRow("Routing", ["Stereo", "Ping-Pong"], curRoute, "#fbbf24", (index) => {
    curRoute = index;
    send("pingpong", index);
    updateReadout();
  });
  const lofiChooser = choiceRow("Lo-Fi Filter", ["Hi-Fi", "Lo-Fi"], curLofi, "#f472b6", (index) => {
    curLofi = index;
    send("lofi", index);
    updateReadout();
  });
  root.append(divChooser.el, routeChooser.el, lofiChooser.el);
  if (infos.get("bpm")) infos.get("bpm").format = (v) => `${Math.round(v)} BPM`;
  if (infos.get("feedback")) infos.get("feedback").format = (v) => `${Math.round(v * 100)}%`;
  if (infos.get("saturation")) infos.get("saturation").format = (v) => `${Math.round(v * 100)}%`;
  if (infos.get("wow")) infos.get("wow").format = (v) => `${Math.round(v * 100)}%`;
  if (infos.get("flutter")) infos.get("flutter").format = (v) => `${Math.round(v * 100)}%`;
  if (infos.get("mix")) infos.get("mix").format = (v) => `${Math.round(v * 100)}%`;
  root.appendChild(sectionLabel("Tape Echo", "#8d98ab"));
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
  addSlider("bpm", "#fde68a");
  addSlider("feedback", "#fb923c");
  addSlider("saturation", "#f97316");
  addSlider("wow", "#fbbf24");
  addSlider("flutter", "#f472b6");
  addSlider("mix", "#f2ede2");
  root.appendChild(grid);
  const valueOf = (id, fallback) => {
    const row = rows.get(id);
    return row && Number.isFinite(row.entry.value) ? row.entry.value : initial(id) || fallback;
  };
  const delayMsFor = () => 6e4 / valueOf("bpm", 120) * (DIV_BEATS[curDiv] || 1);
  const updateReadout = () => {
    const bpm = valueOf("bpm", 120);
    const mix = valueOf("mix", 0.35);
    readoutMain.textContent = `${DIV_LABELS[curDiv]} \xB7 ${Math.round(bpm)} BPM \xB7 ${Math.round(delayMsFor())} ms`;
    readoutMain.title = "Tempo-synced stereo and ping-pong tape delay";
    readoutRight.textContent = `${curRoute ? "PING-PONG" : "STEREO"} \xB7 ${curLofi ? "LO-FI" : "HI-FI"} \xB7 MIX ${Math.round(mix * 100)}%`;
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
    if (data.id === "division") {
      curDiv = Math.max(0, Math.min(6, Math.round(value)));
      divChooser.setIndex(curDiv);
      updateReadout();
      return;
    }
    if (data.id === "pingpong") {
      curRoute = Math.max(0, Math.min(1, Math.round(value)));
      routeChooser.setIndex(curRoute);
      updateReadout();
      return;
    }
    if (data.id === "lofi") {
      curLofi = Math.max(0, Math.min(1, Math.round(value)));
      lofiChooser.setIndex(curLofi);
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
  let shownLevel = 0;
  const draw = () => {
    if (!alive) return;
    t += 0.016;
    const meter = typeof node.getMeterState === "function" ? node.getMeterState() : { level: 0, delayMs: 0 };
    const lv = Math.max(0, Math.min(1, Number.isFinite(meter.level) ? meter.level : 0));
    shownLevel += (lv - shownLevel) * 0.15;
    const bpm = valueOf("bpm", 120);
    const feedback = Math.max(0, Math.min(0.92, valueOf("feedback", 0.42)));
    const sat = valueOf("saturation", 0.3);
    const wow = valueOf("wow", 0.2);
    const mix = valueOf("mix", 0.35);
    const delayMs = 6e4 / bpm * (DIV_BEATS[curDiv] || 1);
    if (ctx) {
      const w = canvas.width;
      const h = canvas.height;
      const padL = 24;
      const padR = 20;
      const padT = 26;
      const padB = 26;
      const plotW = w - padL - padR;
      const plotH = h - padT - padB;
      ctx.clearRect(0, 0, w, h);
      ctx.fillStyle = "rgba(255,255,255,0.025)";
      ctx.fillRect(padL, padT, plotW, plotH);
      const laneL = padT + plotH * 0.3;
      const laneR = padT + plotH * 0.7;
      ctx.strokeStyle = "rgba(251,146,60,0.18)";
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(padL, laneL);
      ctx.lineTo(padL + plotW, laneL);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(padL, laneR);
      ctx.lineTo(padL + plotW, laneR);
      ctx.stroke();
      ctx.font = '700 8px "JetBrains Mono", ui-monospace, monospace';
      ctx.fillStyle = "rgba(253,186,116,0.7)";
      ctx.textAlign = "left";
      ctx.textBaseline = "bottom";
      ctx.fillText("L", padL - 12, laneL - 3);
      ctx.fillText("R", padL - 12, laneR - 3);
      const maxTaps = 9;
      const scroll = t * 0.35 % 1;
      const spanMs = Math.max(delayMs * 8, 1600);
      for (let k = 1; k <= maxTaps; k++) {
        const wobble = 1 + Math.sin(t * 2.1 + k * 1.7) * 6e-3 * (wow * 6) + Math.sin(t * 9.3 + k) * 15e-4 * (wow * 4);
        const pos = k * delayMs * wobble / spanMs - scroll;
        const u = (pos % 1 + 1) % 1;
        const x = padL + 8 + u * (plotW - 16);
        const amp = Math.pow(feedback, (k - 1) * 0.65) * (0.4 + 0.45 * mix) * (0.65 + 0.35 * shownLevel);
        const lane = curRoute ? k % 2 === 1 ? laneL : laneR : null;
        const hgt = Math.max(4, Math.min(1, amp) * plotH * 0.34);
        if (curRoute) {
          const col = k % 2 === 1 ? "#fb923c" : "#fbbf24";
          ctx.strokeStyle = col;
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.moveTo(x, lane - hgt);
          ctx.lineTo(x, lane + hgt);
          ctx.stroke();
          ctx.fillStyle = col;
          ctx.beginPath();
          ctx.arc(x, lane, 2.2, 0, Math.PI * 2);
          ctx.fill();
        } else {
          ctx.strokeStyle = "#fb923c";
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.moveTo(x, laneL - hgt);
          ctx.lineTo(x, laneL + hgt);
          ctx.stroke();
          ctx.strokeStyle = "#fbbf24";
          ctx.beginPath();
          ctx.moveTo(x, laneR - hgt);
          ctx.lineTo(x, laneR + hgt);
          ctx.stroke();
        }
      }
      const px = padL + t * 0.35 % 1 * plotW;
      ctx.strokeStyle = "rgba(255,237,213,0.4)";
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(px, padT);
      ctx.lineTo(px, padT + plotH);
      ctx.stroke();
      ctx.font = '700 9px "JetBrains Mono", ui-monospace, monospace';
      ctx.textBaseline = "top";
      ctx.fillStyle = "#fdba74";
      ctx.textAlign = "left";
      ctx.fillText(`TAPE DELAY \xB7 ${Math.round(delayMs)} ms \xB7 ${DIV_LABELS[curDiv]}`, padL, 6);
      ctx.fillStyle = "#ffedd5";
      ctx.textAlign = "right";
      ctx.fillText(`${curRoute ? "PING-PONG" : "STEREO"} \xB7 SAT ${Math.round(sat * 100)}%${curLofi ? " \xB7 LO-FI" : ""}`, w - padR, 6);
      ctx.font = '700 8.5px "JetBrains Mono", ui-monospace, monospace';
      ctx.textBaseline = "bottom";
      ctx.fillStyle = "rgba(253,186,116,0.7)";
      ctx.textAlign = "left";
      ctx.fillText(`FEEDBACK ${Math.round(feedback * 100)}% \xB7 WOW ${Math.round(wow * 100)}%`, padL, h - 5);
      ctx.textAlign = "right";
      ctx.fillText(`${Math.round(bpm)} BPM`, w - padR, h - 5);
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
