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

// plugins-src/pitchbend-vox-gui.js
async function createGui(plugin) {
  const node = plugin.audioNode;
  const ACCENT = "#60a5fa";
  const SRC_LABELS = ["Off", "LFO Sine", "LFO Tri", "Envelope"];
  const DEST_LABELS = ["Pitch", "Formant"];
  let infoMap = {};
  let values = {};
  try {
    const [rawInfo, rawValues] = await Promise.all([node.getParameterInfo(), node.getParameterValues(false)]);
    infoMap = rawInfo || {};
    values = rawValues || {};
  } catch (err) {
    console.warn("PitchBend Vox GUI could not read parameters", err);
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
  const root = studioPanel("PitchBend Vox", ACCENT, "Low-latency Pitch and Formant shifter with 2 assignable LFO/envelope modulators.");
  root.style.minWidth = "0";
  root.style.background = "linear-gradient(180deg, rgba(16,30,54,0.98), rgba(5,9,16,0.99))";
  root.style.borderColor = "rgba(96,165,250,0.24)";
  const readout = document.createElement("div");
  readout.style.cssText = 'display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:4px 8px;min-width:0;padding:6px 9px;border-radius:8px;border:1px solid rgba(96,165,250,0.22);background:rgba(0,0,0,0.28);font-family:"JetBrains Mono",ui-monospace,monospace;';
  const readoutMain = document.createElement("span");
  readoutMain.style.cssText = "flex:1 1 auto;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-size:9.5px;font-weight:700;color:#dbeafe;";
  const readoutRight = document.createElement("span");
  readoutRight.style.cssText = "flex:none;white-space:nowrap;font-size:9px;font-weight:700;color:#60a5fa;";
  readout.append(readoutMain, readoutRight);
  root.appendChild(readout);
  const canvas = document.createElement("canvas");
  canvas.width = 520;
  canvas.height = 180;
  canvas.style.cssText = "display:block;width:100%;height:auto;border-radius:10px;border:1px solid rgba(96,165,250,0.22);background:radial-gradient(120% 120% at 50% 0%, rgba(18,42,80,0.72), rgba(4,8,14,0.97));";
  canvas.setAttribute("aria-label", "PitchBend Vox live modulation scope");
  root.appendChild(canvas);
  const fmtSt = (v) => `${v >= 0 ? "+" : ""}${v.toFixed(1)} st`;
  for (const id of ["pitch", "formant", "m1Amt", "m2Amt"]) if (infos.get(id)) infos.get(id).format = fmtSt;
  for (const id of ["m1Rate", "m2Rate"]) if (infos.get(id)) infos.get(id).format = (v) => `${v.toFixed(2)} Hz`;
  if (infos.get("mix")) infos.get("mix").format = (v) => `${Math.round(v * 100)}%`;
  const controls = [];
  const rows = /* @__PURE__ */ new Map();
  const addSlider = (container, id, accent) => {
    const info = infos.get(id);
    if (!info) return;
    const row = sliderRow(node, info, initial(id), accent, { grow: true });
    controls.push(row);
    rows.set(id, row);
    container.appendChild(row.el);
  };
  root.appendChild(sectionLabel("Base Shift", "#8d98ab"));
  const baseGrid = document.createElement("div");
  baseGrid.style.cssText = "display:grid;grid-template-columns:repeat(auto-fit,minmax(118px,1fr));gap:5px 8px;align-items:start;min-width:0;";
  addSlider(baseGrid, "pitch", "#60a5fa");
  addSlider(baseGrid, "formant", "#a78bfa");
  addSlider(baseGrid, "mix", "#f2ede2");
  root.appendChild(baseGrid);
  const curSrc = [Math.max(0, Math.min(3, Math.round(initial("m1Src")))), Math.max(0, Math.min(3, Math.round(initial("m2Src"))))];
  const curDest = [Math.max(0, Math.min(1, Math.round(initial("m1Dest")))), Math.max(0, Math.min(1, Math.round(initial("m2Dest"))))];
  const mods = [];
  root.appendChild(sectionLabel("Modulators", "#8d98ab"));
  for (let i = 0; i < 2; i++) {
    const n = i + 1;
    const accent = i === 0 ? "#38bdf8" : "#a78bfa";
    const card = document.createElement("div");
    card.style.cssText = `display:flex;flex-direction:column;gap:6px;min-width:0;padding:8px;border-radius:9px;border:1px solid ${accent}44;background:rgba(255,255,255,0.035);box-sizing:border-box;`;
    const title = document.createElement("div");
    title.textContent = `MODULATOR ${n}`;
    title.style.cssText = `font-family:"JetBrains Mono",ui-monospace,monospace;font-size:8.5px;font-weight:700;letter-spacing:0.08em;color:${accent};`;
    card.appendChild(title);
    const srcChooser = choiceRow("Source", SRC_LABELS, curSrc[i], accent, (index) => {
      curSrc[i] = index;
      send(`m${n}Src`, index);
      updateReadout();
    });
    const destChooser = choiceRow("Destination", DEST_LABELS, curDest[i], accent, (index) => {
      curDest[i] = index;
      send(`m${n}Dest`, index);
      updateReadout();
    });
    card.append(srcChooser.el, destChooser.el);
    const modGrid = document.createElement("div");
    modGrid.style.cssText = "display:grid;grid-template-columns:repeat(auto-fit,minmax(118px,1fr));gap:5px 8px;align-items:start;min-width:0;";
    addSlider(modGrid, `m${n}Amt`, accent);
    addSlider(modGrid, `m${n}Rate`, "#f2ede2");
    card.appendChild(modGrid);
    root.appendChild(card);
    mods.push({ srcChooser, destChooser });
  }
  const valueOf = (id, fallback) => {
    const row = rows.get(id);
    return row && Number.isFinite(row.entry.value) ? row.entry.value : initial(id) || fallback;
  };
  const updateReadout = () => {
    const pitch = valueOf("pitch", 0);
    const formant = valueOf("formant", 0);
    const mix = valueOf("mix", 1);
    readoutMain.textContent = `PITCH ${fmtSt(pitch)} \xB7 FORMANT ${fmtSt(formant)}`;
    readoutMain.title = "Base Pitch and Formant shift with 2 live modulators";
    readoutRight.textContent = `MIX ${Math.round(mix * 100)}% \xB7 2 MOD`;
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
    const srcMatch = /^m([12])Src$/.exec(data.id);
    if (srcMatch) {
      const idx = parseInt(srcMatch[1], 10) - 1;
      curSrc[idx] = Math.max(0, Math.min(3, Math.round(value)));
      mods[idx].srcChooser.setIndex(curSrc[idx]);
      updateReadout();
      return;
    }
    const destMatch = /^m([12])Dest$/.exec(data.id);
    if (destMatch) {
      const idx = parseInt(destMatch[1], 10) - 1;
      curDest[idx] = Math.max(0, Math.min(1, Math.round(value)));
      mods[idx].destChooser.setIndex(curDest[idx]);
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
  const lfo = (src, phase) => {
    if (src === 1) return Math.sin(Math.PI * 2 * phase);
    if (src === 2) return 1 - 4 * Math.abs((phase + 0.25) % 1 - 0.5);
    return 0;
  };
  const draw = () => {
    if (!alive) return;
    t += 0.016;
    const meter = typeof node.getMeterState === "function" ? node.getMeterState() : { level: 0, m1: 0, m2: 0, pitch: 0, formant: 0 };
    const liveM1 = Math.max(-1, Math.min(1, Number.isFinite(meter.m1) ? meter.m1 : 0));
    const liveM2 = Math.max(-1, Math.min(1, Number.isFinite(meter.m2) ? meter.m2 : 0));
    if (ctx) {
      const w = canvas.width;
      const h = canvas.height;
      const padL = 18;
      const padR = 18;
      const plotW = w - padL - padR;
      ctx.clearRect(0, 0, w, h);
      ctx.font = '700 9px "JetBrains Mono", ui-monospace, monospace';
      ctx.textBaseline = "top";
      ctx.fillStyle = "#93c5fd";
      ctx.textAlign = "left";
      ctx.fillText("LIVE MODULATION SCOPE", padL, 7);
      ctx.fillStyle = "#dbeafe";
      ctx.textAlign = "right";
      const livePitch = Number.isFinite(meter.pitch) ? meter.pitch : valueOf("pitch", 0);
      const liveFormant = Number.isFinite(meter.formant) ? meter.formant : valueOf("formant", 0);
      ctx.fillText(`PITCH ${fmtSt(livePitch)} \xB7 FORMANT ${fmtSt(liveFormant)}`, w - padR, 7);
      const rowsY = [54, 126];
      const rowH = 42;
      for (let i = 0; i < 2; i++) {
        const n = i + 1;
        const src = curSrc[i];
        const dest = curDest[i];
        const amt = valueOf(`m${n}Amt`, 0);
        const rate = valueOf(`m${n}Rate`, 0.5);
        const live = i === 0 ? liveM1 : liveM2;
        const color = src === 0 ? "rgba(148,163,184,0.55)" : dest === 0 ? "#38bdf8" : "#a78bfa";
        const top = rowsY[i] - rowH / 2;
        ctx.fillStyle = "rgba(255,255,255,0.025)";
        ctx.fillRect(padL, top, plotW, rowH);
        ctx.strokeStyle = "rgba(255,255,255,0.1)";
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(padL, rowsY[i]);
        ctx.lineTo(padL + plotW, rowsY[i]);
        ctx.stroke();
        ctx.font = '700 8px "JetBrains Mono", ui-monospace, monospace';
        ctx.textBaseline = "top";
        ctx.fillStyle = color;
        ctx.textAlign = "left";
        ctx.fillText(`MOD ${n} \xB7 ${SRC_LABELS[src].toUpperCase()} \u2192 ${DEST_LABELS[dest].toUpperCase()}`, padL + 4, top - 11);
        ctx.textAlign = "right";
        ctx.fillStyle = "rgba(219,234,254,0.75)";
        ctx.fillText(`AMT ${fmtSt(amt)} \xB7 ${src === 3 ? "ENV" : rate.toFixed(2) + " Hz"}`, padL + plotW - 4, top - 11);
        if (src !== 0) {
          const amp = Math.min(1, Math.sqrt(Math.abs(amt) / 12)) * rowH * 0.42;
          const sign = amt < 0 ? -1 : 1;
          ctx.beginPath();
          for (let k = 0; k <= 120; k++) {
            const u = k / 120;
            const phase = (u * rate * 2.2 + t * 0.35) % 1;
            let v;
            if (src === 3) {
              const burst = (u * 5 + t * 0.35) % 1;
              v = Math.sin(burst * Math.PI) * Math.exp(-burst * 3.2);
            } else {
              v = lfo(src, phase);
            }
            const y = rowsY[i] - sign * v * amp;
            if (k === 0) ctx.moveTo(padL + u * plotW, y);
            else ctx.lineTo(padL + u * plotW, y);
          }
          ctx.strokeStyle = color;
          ctx.lineWidth = 2;
          ctx.lineJoin = "round";
          ctx.stroke();
          const markerX = padL + t * 0.15 % 1 * plotW;
          const markerY = rowsY[i] - sign * live * amp;
          ctx.beginPath();
          ctx.arc(markerX, markerY, 4, 0, Math.PI * 2);
          ctx.fillStyle = "#eff6ff";
          ctx.fill();
          ctx.strokeStyle = color;
          ctx.lineWidth = 2;
          ctx.stroke();
        } else {
          ctx.strokeStyle = "rgba(148,163,184,0.35)";
          ctx.lineWidth = 1.5;
          ctx.beginPath();
          ctx.moveTo(padL, rowsY[i]);
          ctx.lineTo(padL + plotW, rowsY[i]);
          ctx.stroke();
        }
      }
      ctx.font = '700 8px "JetBrains Mono", ui-monospace, monospace';
      ctx.textBaseline = "bottom";
      ctx.fillStyle = "rgba(147,197,253,0.65)";
      ctx.textAlign = "left";
      ctx.fillText("SINE / TRI / ENVELOPE \xB7 2 ASSIGNABLE MODS", padL, h - 5);
      ctx.textAlign = "right";
      ctx.fillText("LOW-LATENCY GRAIN", w - padR, h - 5);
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
