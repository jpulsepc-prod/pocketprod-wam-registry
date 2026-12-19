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

// plugins-src/planterra-tune-gui.js
var ACCENT = "#fb923c";
var BLUE = "#38bdf8";
var NOTE_NAMES = ["C", "C#", "D", "D#", "E", "F", "F#", "G", "G#", "A", "A#", "B"];
var SCALE_CHOICES = ["Chromatic", "Major", "Minor", "Pentatonic"];
var SCALE_STEPS = [null, [0, 2, 4, 5, 7, 9, 11], [0, 2, 3, 5, 7, 8, 10], [0, 2, 4, 7, 9]];
function noteName(midi) {
  const m = Math.round(midi);
  const idx = (m % 12 + 12) % 12;
  return `${NOTE_NAMES[idx]}${Math.floor(m / 12) - 1}`;
}
async function createGui(plugin) {
  const node = plugin.audioNode;
  let infoMap = {};
  let values = {};
  try {
    const [rawInfo, rawValues] = await Promise.all([node.getParameterInfo(), node.getParameterValues(false)]);
    infoMap = rawInfo || {};
    values = rawValues || {};
  } catch (err) {
    console.warn("Planterra Tune GUI could not read parameters", err);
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
  const send = (id, value) => {
    const info = infos.get(id);
    if (!info) return;
    Promise.resolve(node.setParameterValues({ [id]: { id, value, normalized: false } })).catch(() => void 0);
  };
  const root = studioPanel("Planterra Tune", ACCENT, "Classic hard-tune snap. Blue tracks the voice, orange snaps the note.");
  root.style.minWidth = "0";
  root.style.background = "linear-gradient(180deg, rgba(52,58,68,0.98), rgba(18,22,29,0.98))";
  const screen = document.createElement("div");
  screen.style.cssText = [
    "display:flex",
    "flex-direction:column",
    "gap:6px",
    "padding:8px 9px 9px",
    "border-radius:10px",
    "border:1px solid rgba(255,255,255,0.16)",
    "background:linear-gradient(92deg, rgba(255,255,255,0.07) 0%, rgba(255,255,255,0) 18%, rgba(255,255,255,0.06) 42%, rgba(255,255,255,0) 66%, rgba(255,255,255,0.05) 100%), linear-gradient(180deg, #6b7380, #3a414d 42%, #252b34)",
    "box-shadow:inset 0 1px 0 rgba(255,255,255,0.22), inset 0 -1px 0 rgba(0,0,0,0.45), 0 3px 9px rgba(0,0,0,0.35)",
    "box-sizing:border-box"
  ].join(";");
  const readout = document.createElement("div");
  readout.style.cssText = "display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:4px 8px;padding:0 2px;min-width:0;";
  const noteRow = document.createElement("div");
  noteRow.style.cssText = 'display:flex;flex-wrap:wrap;align-items:baseline;gap:2px 7px;min-width:0;font-family:"JetBrains Mono",ui-monospace,monospace;';
  const detCaption = document.createElement("span");
  detCaption.style.cssText = `font-size:8px;letter-spacing:0.12em;color:${BLUE};font-weight:700;white-space:nowrap;`;
  detCaption.textContent = "DETECTED";
  const detEl = document.createElement("span");
  detEl.style.cssText = `font-size:17px;font-weight:700;color:${BLUE};min-width:34px;text-shadow:0 0 10px rgba(56,189,248,0.6);`;
  detEl.textContent = "--";
  const arrowEl = document.createElement("span");
  arrowEl.style.cssText = "font-size:12px;color:#8994a5;";
  arrowEl.textContent = "\u203A";
  const tgtCaption = document.createElement("span");
  tgtCaption.style.cssText = `font-size:8px;letter-spacing:0.12em;color:${ACCENT};font-weight:700;white-space:nowrap;`;
  tgtCaption.textContent = "TARGET";
  const tgtEl = document.createElement("span");
  tgtEl.style.cssText = `font-size:17px;font-weight:700;color:${ACCENT};min-width:34px;text-shadow:0 0 10px rgba(251,146,60,0.6);`;
  tgtEl.textContent = "--";
  noteRow.append(detCaption, detEl, arrowEl, tgtCaption, tgtEl);
  const ledRow = document.createElement("div");
  ledRow.style.cssText = "display:flex;flex-wrap:wrap;align-items:center;gap:3px 8px;min-width:0;";
  const voiceLed = document.createElement("span");
  voiceLed.style.cssText = "width:8px;height:8px;border-radius:50%;background:#38bdf8;opacity:0.25;flex:none;";
  const voiceLedLabel = document.createElement("span");
  voiceLedLabel.style.cssText = "font-size:7.5px;letter-spacing:0.1em;color:#aab4c5;font-weight:700;margin-right:4px;";
  voiceLedLabel.textContent = "VOICE";
  const tuneLed = document.createElement("span");
  tuneLed.style.cssText = "width:8px;height:8px;border-radius:50%;background:#fb923c;opacity:0.25;flex:none;";
  const tuneLedLabel = document.createElement("span");
  tuneLedLabel.style.cssText = "font-size:7.5px;letter-spacing:0.1em;color:#aab4c5;font-weight:700;";
  tuneLedLabel.textContent = "IN TUNE";
  ledRow.append(voiceLed, voiceLedLabel, tuneLed, tuneLedLabel);
  readout.append(noteRow, ledRow);
  const canvas = document.createElement("canvas");
  canvas.width = 520;
  canvas.height = 176;
  canvas.setAttribute("aria-label", "LED pitch graph showing detected and target notes");
  canvas.style.cssText = "display:block;width:100%;height:auto;border-radius:6px;border:1px solid rgba(0,0,0,0.65);background:#0b0f15;";
  screen.append(readout, canvas);
  root.appendChild(screen);
  let keyIndex = Math.round(initial("key"));
  let scaleIndex = Math.round(initial("scale"));
  let trackIndex = Math.round(initial("tracking"));
  const keyWrap = document.createElement("div");
  keyWrap.style.cssText = "display:flex;flex-direction:column;gap:4px;";
  const keyHead = sectionLabel("Key", "#cbd5e1");
  const keyGrid = document.createElement("div");
  keyGrid.className = "pp-key-grid";
  keyGrid.style.cssText = "display:grid;grid-template-columns:repeat(6,minmax(0,1fr));gap:3px;";
  const keyButtons = NOTE_NAMES.map((name, index) => {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.textContent = name;
    btn.setAttribute("aria-label", `Key ${name}`);
    btn.setAttribute("aria-pressed", "false");
    btn.style.cssText = [
      "min-height:27px",
      "padding:0 2px",
      "border-radius:6px",
      "border:1px solid rgba(255,255,255,0.12)",
      "background:rgba(0,0,0,0.28)",
      "color:#b6c0cf",
      'font-family:"JetBrains Mono",ui-monospace,monospace',
      "font-size:10px",
      "font-weight:700",
      "cursor:pointer",
      "touch-action:manipulation"
    ].join(";");
    btn.addEventListener("click", () => {
      keyIndex = index;
      paintKey(index);
      send("key", index);
    });
    keyGrid.appendChild(btn);
    return btn;
  });
  const paintKey = (index) => {
    keyButtons.forEach((btn, i) => {
      const on = i === index;
      btn.style.borderColor = on ? ACCENT : "rgba(255,255,255,0.12)";
      btn.style.background = on ? "rgba(251,146,60,0.24)" : "rgba(0,0,0,0.28)";
      btn.style.color = on ? "#fff" : "#b6c0cf";
      btn.style.boxShadow = on ? "0 0 8px rgba(251,146,60,0.4)" : "none";
      btn.setAttribute("aria-pressed", String(on));
    });
  };
  paintKey(keyIndex);
  keyWrap.append(keyHead, keyGrid);
  root.appendChild(keyWrap);
  const scaleChooser = choiceRow("Scale", SCALE_CHOICES, scaleIndex, ACCENT, (index) => {
    scaleIndex = index;
    send("scale", index);
  });
  root.appendChild(scaleChooser.el);
  const trackChooser = choiceRow("Tracking", ["Classic", "Modern"], trackIndex, BLUE, (index) => {
    trackIndex = index;
    send("tracking", index);
  });
  root.appendChild(trackChooser.el);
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
  addSlider("retune", ACCENT, (v) => v < 0.5 ? "Hard \xB7 0 ms" : `${Math.round(v)} ms`);
  addSlider("flexTune", BLUE, (v) => `${Math.round(v * 100)}%`);
  addSlider("vibrato", BLUE, (v) => `${Math.round(v * 100)}%`);
  addSlider("throat", ACCENT, (v) => `${v >= 0 ? "+" : ""}${v.toFixed(1)} st`);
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
    if (data.id === "key") {
      keyIndex = Math.round(value);
      paintKey(keyIndex);
    } else if (data.id === "scale") {
      scaleIndex = Math.round(value);
      scaleChooser.setIndex(scaleIndex);
    } else if (data.id === "tracking") {
      trackIndex = Math.round(value);
      trackChooser.setIndex(trackIndex);
    }
  };
  node.addEventListener("wam-automation", onAutomation);
  const history = [];
  const MAX_HISTORY = 168;
  let raf = 0;
  let alive = true;
  let centerMidi = 60;
  const ctx = canvas.getContext("2d");
  const isScaleNote = (midi) => {
    const steps = SCALE_STEPS[(scaleIndex % 4 + 4) % 4];
    if (!steps) return true;
    const rel = ((Math.round(midi) - keyIndex) % 12 + 12) % 12;
    return steps.includes(rel);
  };
  const draw = () => {
    if (!alive) return;
    const state = typeof node.getMeterState === "function" ? node.getMeterState() : { midi: 0, targetMidi: 0, conf: 0, corr: 1, active: 0 };
    const conf = Number(state.conf) || 0;
    const active = Boolean(state.active) && conf > 0.15;
    const midi = Number(state.midi) || 0;
    const target = Number(state.targetMidi) || 0;
    history.push({ midi, target, active });
    if (history.length > MAX_HISTORY) history.shift();
    if (active && target > 0) centerMidi += (target - centerMidi) * 0.25;
    detEl.textContent = active ? noteName(midi) : "--";
    tgtEl.textContent = active && target > 0 ? noteName(target) : "--";
    voiceLed.style.opacity = active ? "1" : "0.25";
    voiceLed.style.boxShadow = active ? "0 0 9px #38bdf8" : "none";
    const inTune = active && target > 0 && Math.abs(midi - target) < 0.35;
    tuneLed.style.opacity = inTune ? "1" : "0.25";
    tuneLed.style.boxShadow = inTune ? "0 0 9px #fb923c" : "none";
    if (!ctx) {
      raf = requestAnimationFrame(draw);
      return;
    }
    const w = canvas.width;
    const h = canvas.height;
    const metal = ctx.createLinearGradient(0, 0, 0, h);
    metal.addColorStop(0, "#3a424e");
    metal.addColorStop(0.45, "#252c36");
    metal.addColorStop(1, "#171c23");
    ctx.fillStyle = metal;
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = "rgba(255,255,255,0.055)";
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (let y = 1; y < h; y += 3) {
      ctx.moveTo(0, y + 0.5);
      ctx.lineTo(w, y + 0.5);
    }
    ctx.stroke();
    const left = 34;
    const right = 10;
    const top = 8;
    const bottom = 8;
    const low = centerMidi - 6.5;
    const high = centerMidi + 6.5;
    const xOf = (i, total2) => left + i / Math.max(1, total2 - 1) * (w - left - right);
    const yOf = (m) => top + (1 - (m - low) / (high - low)) * (h - top - bottom);
    ctx.font = '700 9px "JetBrains Mono", ui-monospace, monospace';
    ctx.textBaseline = "middle";
    for (let m = Math.ceil(low); m <= Math.floor(high); m++) {
      const y = Math.round(yOf(m)) + 0.5;
      const inScale = isScaleNote(m);
      ctx.strokeStyle = inScale ? "rgba(251,146,60,0.16)" : "rgba(255,255,255,0.06)";
      ctx.beginPath();
      ctx.moveTo(left, y);
      ctx.lineTo(w - right, y);
      ctx.stroke();
      const isC = (m % 12 + 12) % 12 === 0;
      if (inScale && (isC || m === Math.round(centerMidi))) {
        ctx.fillStyle = isC ? "rgba(203,213,225,0.85)" : "rgba(251,146,60,0.9)";
        ctx.fillText(noteName(m), 3, y);
      }
    }
    const total = history.length;
    ctx.save();
    ctx.beginPath();
    ctx.rect(left, 0, w - left - right, h);
    ctx.clip();
    ctx.strokeStyle = ACCENT;
    ctx.fillStyle = ACCENT;
    ctx.lineWidth = 2;
    ctx.shadowColor = ACCENT;
    ctx.shadowBlur = 8;
    ctx.beginPath();
    let started = false;
    let prevY = 0;
    for (let i = 0; i < total; i++) {
      const point = history[i];
      if (!point.active || point.target <= 0) {
        started = false;
        continue;
      }
      const x = xOf(i, total);
      const y = Math.max(top + 2, Math.min(h - bottom - 2, yOf(point.target)));
      if (!started) {
        ctx.moveTo(x, y);
        started = true;
      } else {
        ctx.lineTo(x, prevY);
        ctx.lineTo(x, y);
      }
      prevY = y;
    }
    ctx.stroke();
    for (let i = 0; i < total; i += 2) {
      const point = history[i];
      if (!point.active || point.target <= 0) continue;
      const y = Math.max(top + 2, Math.min(h - bottom - 2, yOf(point.target)));
      ctx.fillStyle = "#fdba74";
      ctx.beginPath();
      ctx.arc(xOf(i, total), y, 1.6, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.strokeStyle = BLUE;
    ctx.lineWidth = 2;
    ctx.shadowColor = BLUE;
    ctx.shadowBlur = 8;
    ctx.beginPath();
    started = false;
    for (let i = 0; i < total; i++) {
      const point = history[i];
      if (!point.active || point.midi <= 0) {
        started = false;
        continue;
      }
      const x = xOf(i, total);
      const y = Math.max(top + 2, Math.min(h - bottom - 2, yOf(point.midi)));
      if (!started) {
        ctx.moveTo(x, y);
        started = true;
      } else {
        ctx.lineTo(x, y);
      }
    }
    ctx.stroke();
    ctx.restore();
    const live = history[total - 1];
    if (live && live.active && live.target > 0) {
      const ty = Math.max(top + 2, Math.min(h - bottom - 2, yOf(live.target)));
      ctx.fillStyle = ACCENT;
      ctx.shadowColor = ACCENT;
      ctx.shadowBlur = 10;
      ctx.beginPath();
      ctx.arc(w - right - 2, ty, 3.4, 0, Math.PI * 2);
      ctx.fill();
      if (live.midi > 0) {
        const my = Math.max(top + 2, Math.min(h - bottom - 2, yOf(live.midi)));
        ctx.fillStyle = BLUE;
        ctx.shadowColor = BLUE;
        ctx.beginPath();
        ctx.arc(w - right - 2, my, 2.6, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.shadowBlur = 0;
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
