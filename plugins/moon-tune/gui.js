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

// plugins-src/moon-tune-gui.js
var ACCENT = "#22d3ee";
var NOTE_NAMES = ["C", "C#", "D", "D#", "E", "F", "F#", "G", "G#", "A", "A#", "B"];
var SCALE_SETS = [
  [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11],
  [0, 2, 4, 5, 7, 9, 11],
  [0, 2, 3, 5, 7, 8, 10],
  [0, 2, 4, 7, 9]
];
var TAU = 6.283185307179586;
var noteName = (midi) => {
  const m = Math.round(midi);
  return `${NOTE_NAMES[(m % 12 + 12) % 12]}${Math.floor(m / 12) - 1}`;
};
async function createGui(plugin) {
  const node = plugin.audioNode;
  let infoMap = {};
  let values = {};
  try {
    const [rawInfo, rawValues] = await Promise.all([node.getParameterInfo(), node.getParameterValues(false)]);
    infoMap = rawInfo || {};
    values = rawValues || {};
  } catch (err) {
    console.warn("Moon Tune GUI could not read parameters", err);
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
  let curRoot = Math.round(initial("root")) % 12;
  let curScale = Math.max(0, Math.min(3, Math.round(initial("scale"))));
  const root = studioPanel("Moon Tune", ACCENT, "Modern pitch correction. Lock your voice to a scale and stay in tune.");
  root.style.minWidth = "0";
  const canvas = document.createElement("canvas");
  canvas.width = 520;
  canvas.height = 232;
  canvas.style.cssText = "display:block;width:100%;height:auto;border-radius:10px;border:1px solid rgba(148,163,184,0.18);background:radial-gradient(120% 100% at 50% 0%, #1e293b, #0b1220 72%);";
  canvas.setAttribute("aria-label", "Pitch wheel");
  root.appendChild(canvas);
  root.appendChild(sectionLabel("Root", ACCENT));
  const rootGrid = document.createElement("div");
  rootGrid.className = "pp-note-grid";
  rootGrid.style.cssText = "display:grid;grid-template-columns:repeat(6,minmax(0,1fr));gap:4px;";
  const rootButtons = [];
  const paintRoots = () => {
    rootButtons.forEach((btn, idx) => {
      const on = idx === curRoot;
      btn.style.borderColor = on ? ACCENT : "rgba(255,255,255,0.1)";
      btn.style.background = on ? "color-mix(in srgb, #22d3ee 22%, transparent)" : "rgba(255,255,255,0.04)";
      btn.style.color = on ? "#e6fbff" : "#aab4c5";
      btn.setAttribute("aria-pressed", String(on));
    });
  };
  NOTE_NAMES.forEach((label, idx) => {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.textContent = label;
    btn.style.cssText = 'min-height:28px;padding:0 4px;border-radius:7px;border:1px solid rgba(255,255,255,0.1);background:rgba(255,255,255,0.04);color:#aab4c5;font-family:"JetBrains Mono",ui-monospace,monospace;font-size:10.5px;font-weight:700;cursor:pointer;touch-action:manipulation;';
    btn.addEventListener("click", () => {
      curRoot = idx;
      send("root", idx);
      paintRoots();
      paintMatrix();
    });
    rootButtons.push(btn);
    rootGrid.appendChild(btn);
  });
  root.appendChild(rootGrid);
  const scaleNames = ["Chromatic", "Major", "Minor", "Pentatonic"];
  const scaleChooser = choiceRow("Scale", scaleNames, curScale, ACCENT, (index) => {
    curScale = index;
    send("scale", index);
    paintMatrix();
  });
  root.appendChild(scaleChooser.el);
  root.appendChild(sectionLabel("Scale Matrix", "#8d98ab"));
  const matrix = document.createElement("div");
  matrix.className = "pp-scale-matrix";
  matrix.style.cssText = "display:grid;grid-template-columns:repeat(12,minmax(0,1fr));gap:3px;padding:6px 5px;border-radius:9px;border:1px solid rgba(255,255,255,0.07);background:rgba(0,0,0,0.24);";
  const matrixCells = [];
  NOTE_NAMES.forEach((label, pc) => {
    const cell = document.createElement("div");
    cell.style.cssText = "display:flex;flex-direction:column;align-items:center;justify-content:center;gap:2px;height:30px;border-radius:6px;border:1px solid transparent;box-sizing:border-box;transition:background 120ms ease;";
    const name = document.createElement("span");
    name.style.cssText = 'font-family:"JetBrains Mono",ui-monospace,monospace;font-size:8px;font-weight:700;';
    name.textContent = label;
    const bar = document.createElement("span");
    bar.style.cssText = "width:10px;height:3px;border-radius:2px;background:currentColor;opacity:0.8;";
    cell.append(name, bar);
    matrix.appendChild(cell);
    matrixCells.push({ cell, name, bar, pc });
  });
  root.appendChild(matrix);
  const paintMatrix = () => {
    const ints = SCALE_SETS[curScale] || SCALE_SETS[0];
    matrixCells.forEach(({ cell, pc }) => {
      const rel = ((pc - curRoot) % 12 + 12) % 12;
      const on = ints.includes(rel);
      const isRoot = pc === curRoot;
      cell.style.background = on ? "rgba(34,211,238,0.16)" : "rgba(255,255,255,0.03)";
      cell.style.borderColor = isRoot ? "rgba(34,211,238,0.85)" : on ? "rgba(34,211,238,0.28)" : "transparent";
      cell.style.color = on ? isRoot ? "#f2ede2" : ACCENT : "#475569";
      cell.style.boxShadow = isRoot ? "0 0 8px rgba(34,211,238,0.35)" : "none";
    });
  };
  const grid = document.createElement("div");
  grid.style.cssText = "display:grid;grid-template-columns:repeat(auto-fit,minmax(118px,1fr));gap:5px 8px;align-items:start;min-width:0;";
  const controls = [];
  const addSlider = (id, accent = ACCENT, format) => {
    const info = infos.get(id);
    if (!info) return;
    if (format) info.format = format;
    const row = sliderRow(node, info, initial(id), accent, { grow: true });
    controls.push(row);
    grid.appendChild(row.el);
  };
  addSlider("retune", ACCENT, (val) => `${val < 10 ? val.toFixed(1) : Math.round(val)} ms`);
  addSlider("stabilizer", "#5ce1b9", (val) => `${Math.round(val * 100)}%`);
  addSlider("humanize", "#5ce1b9", (val) => `${Math.round(val * 100)}%`);
  addSlider("formant", "#94a3b8", (val) => `${val >= 0 ? "+" : ""}${val.toFixed(1)} st`);
  addSlider("doubler", "#a78bfa", (val) => `${Math.round(val * 100)}%`);
  root.appendChild(grid);
  paintRoots();
  paintMatrix();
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
    if (data.id === "root") {
      curRoot = (Math.round(value) % 12 + 12) % 12;
      paintRoots();
      paintMatrix();
    } else if (data.id === "scale") {
      curScale = Math.max(0, Math.min(3, Math.round(value)));
      scaleChooser.setIndex(curScale);
      paintMatrix();
    }
  };
  node.addEventListener("wam-automation", onAutomation);
  const ctx = canvas.getContext("2d");
  let raf = 0;
  let alive = true;
  const draw = () => {
    if (!alive) return;
    const meter = typeof node.getMeterState === "function" ? node.getMeterState() : { midi: -1, targetMidi: -1, conf: 0, corr: 1 };
    if (ctx) {
      const w = canvas.width;
      const h = canvas.height;
      ctx.clearRect(0, 0, w, h);
      const cx = w / 2;
      const cy = 114;
      const R = 74;
      ctx.beginPath();
      ctx.arc(cx, cy, R - 4, 0, TAU);
      ctx.fillStyle = "rgba(15,23,42,0.75)";
      ctx.fill();
      for (let pc = 0; pc < 12; pc++) {
        const ang = -Math.PI / 2 + pc / 12 * TAU;
        const rel = ((pc - curRoot) % 12 + 12) % 12;
        const on = (SCALE_SETS[curScale] || SCALE_SETS[0]).includes(rel);
        const isRoot = pc === curRoot;
        const r0 = R + 2;
        const r1 = R + (isRoot ? 20 : 13);
        ctx.strokeStyle = isRoot ? "#f2ede2" : on ? "rgba(34,211,238,0.9)" : "rgba(100,116,139,0.4)";
        ctx.lineWidth = isRoot ? 2.6 : on ? 1.9 : 1;
        ctx.beginPath();
        ctx.moveTo(cx + Math.cos(ang) * r0, cy + Math.sin(ang) * r0);
        ctx.lineTo(cx + Math.cos(ang) * r1, cy + Math.sin(ang) * r1);
        ctx.stroke();
        const lr = R + 34;
        ctx.fillStyle = isRoot ? "#f2ede2" : on ? ACCENT : "#64748b";
        ctx.font = `${isRoot ? "700" : "600"} 11px "JetBrains Mono", ui-monospace, monospace`;
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText(NOTE_NAMES[pc], cx + Math.cos(ang) * lr, cy + Math.sin(ang) * lr);
      }
      ctx.beginPath();
      ctx.arc(cx, cy, R, 0, TAU);
      ctx.strokeStyle = "rgba(148,163,184,0.28)";
      ctx.lineWidth = 2;
      ctx.stroke();
      const conf = Math.max(0, Math.min(1, Number(meter.conf) || 0));
      if (meter.midi >= 0 && conf > 0.02) {
        ctx.beginPath();
        ctx.arc(cx, cy, R + 0.5, -Math.PI / 2, -Math.PI / 2 + TAU * conf);
        ctx.strokeStyle = "rgba(34,211,238,0.75)";
        ctx.lineWidth = 3;
        ctx.lineCap = "round";
        ctx.stroke();
      }
      if (meter.targetMidi >= 0) {
        const pc = (meter.targetMidi % 12 + 12) % 12;
        const ang = -Math.PI / 2 + pc / 12 * TAU;
        ctx.beginPath();
        ctx.arc(cx, cy, R, ang - 0.14, ang + 0.14);
        ctx.strokeStyle = ACCENT;
        ctx.lineWidth = 5;
        ctx.lineCap = "round";
        ctx.stroke();
        const tx = cx + Math.cos(ang) * (R - 13);
        const ty = cy + Math.sin(ang) * (R - 13);
        ctx.beginPath();
        ctx.arc(tx, ty, 3.4, 0, TAU);
        ctx.fillStyle = ACCENT;
        ctx.fill();
      }
      if (meter.midi >= 0) {
        const pc = (meter.midi % 12 + 12) % 12;
        const ang = -Math.PI / 2 + pc / 12 * TAU;
        const nx = cx + Math.cos(ang) * (R - 34);
        const ny = cy + Math.sin(ang) * (R - 34);
        const tipX = cx + Math.cos(ang) * (R - 2);
        const tipY = cy + Math.sin(ang) * (R - 2);
        ctx.save();
        ctx.shadowColor = ACCENT;
        ctx.shadowBlur = 12;
        ctx.strokeStyle = "#e0faff";
        ctx.lineWidth = 3;
        ctx.lineCap = "round";
        ctx.beginPath();
        ctx.moveTo(nx, ny);
        ctx.lineTo(tipX, tipY);
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(tipX, tipY, 4.2, 0, TAU);
        ctx.fillStyle = ACCENT;
        ctx.fill();
        ctx.restore();
      }
      const active = meter.midi >= 0;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillStyle = active ? "#5ce1b9" : "rgba(148,163,184,0.75)";
      ctx.font = '700 9px "JetBrains Mono", ui-monospace, monospace';
      ctx.fillText(active ? conf > 0.55 ? "LOCKED" : "TRACKING" : "LISTENING", cx, cy - 38);
      ctx.fillStyle = "#f2ede2";
      ctx.font = '700 31px "Space Grotesk", system-ui, sans-serif';
      ctx.fillText(active ? noteName(meter.midi) : "\u2014", cx, cy - 6);
      ctx.fillStyle = ACCENT;
      ctx.font = '700 13px "JetBrains Mono", ui-monospace, monospace';
      ctx.fillText(`\u2192 ${meter.targetMidi >= 0 ? noteName(meter.targetMidi) : "\u2014"}`, cx, cy + 22);
      if (active && meter.targetMidi >= 0) {
        const cents = (meter.midi - meter.targetMidi) * 100;
        ctx.fillStyle = Math.abs(cents) < 15 ? "#5ce1b9" : "#94a3b8";
        ctx.font = '600 9.5px "JetBrains Mono", ui-monospace, monospace';
        ctx.fillText(`${cents >= 0 ? "+" : ""}${cents.toFixed(0)} ct`, cx, cy + 42);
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
