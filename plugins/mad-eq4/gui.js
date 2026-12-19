// plugins-src/studio-gui.js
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

// plugins-src/mad-eq4-gui.js
var ACCENT = "#a78bfa";
var TAU = 6.283185307179586;
var BAND_COLORS = ["#f87171", "#fb923c", "#fbbf24", "#a3e635", "#34d399", "#22d3ee", "#60a5fa", "#c084fc"];
var TYPE_NAMES = ["Bell", "Lo Shelf", "Hi Shelf", "Lo Cut", "Hi Cut", "Notch"];
var TYPE_SHORT = ["Bell", "Low Shelf", "High Shelf", "Low Cut", "High Cut", "Notch"];
var FREQ_MIN = 20;
var FREQ_MAX = 2e4;
var LOG_RANGE = Math.log(FREQ_MAX / FREQ_MIN);
var DB_RANGE = 18;
var clamp = (x, lo, hi) => x < lo ? lo : x > hi ? hi : x;
var freqToNorm = (f) => clamp(Math.log(clamp(f, FREQ_MIN, FREQ_MAX) / FREQ_MIN) / LOG_RANGE, 0, 1);
var normToFreq = (t) => FREQ_MIN * Math.exp(clamp(t, 0, 1) * LOG_RANGE);
var formatFreq = (f) => f >= 1e3 ? `${(f / 1e3).toFixed(f >= 1e4 ? 1 : 2)} kHz` : `${Math.round(f)} Hz`;
function rbjCoeffs(type, freq, gainDb, q, sr) {
  const f = clamp(freq, 20, sr * 0.45);
  const w0 = TAU * f / sr;
  const cos = Math.cos(w0);
  const sin = Math.sin(w0);
  const safeQ = Math.max(0.1, q);
  let b0 = 1;
  let b1 = 0;
  let b2 = 0;
  let a0 = 1;
  let a1 = 0;
  let a2 = 0;
  const A = Math.pow(10, gainDb / 40);
  if (type === 1 || type === 2) {
    const alpha = sin / 2 * Math.SQRT2;
    const sqrtA = Math.sqrt(A);
    if (type === 1) {
      b0 = A * (A + 1 - (A - 1) * cos + 2 * sqrtA * alpha);
      b1 = 2 * A * (A - 1 - (A + 1) * cos);
      b2 = A * (A + 1 - (A - 1) * cos - 2 * sqrtA * alpha);
      a0 = A + 1 + (A - 1) * cos + 2 * sqrtA * alpha;
      a1 = -2 * (A - 1 + (A + 1) * cos);
      a2 = A + 1 + (A - 1) * cos - 2 * sqrtA * alpha;
    } else {
      b0 = A * (A + 1 + (A - 1) * cos + 2 * sqrtA * alpha);
      b1 = -2 * A * (A - 1 + (A + 1) * cos);
      b2 = A * (A + 1 + (A - 1) * cos - 2 * sqrtA * alpha);
      a0 = A + 1 - (A - 1) * cos + 2 * sqrtA * alpha;
      a1 = 2 * (A - 1 - (A + 1) * cos);
      a2 = A + 1 - (A - 1) * cos - 2 * sqrtA * alpha;
    }
  } else if (type === 3 || type === 4) {
    const qq = clamp(safeQ * 0.707, 0.3, 6);
    const alpha = sin / (2 * qq);
    if (type === 3) {
      b0 = (1 + cos) / 2;
      b1 = -(1 + cos);
      b2 = b0;
    } else {
      b0 = (1 - cos) / 2;
      b1 = 1 - cos;
      b2 = b0;
    }
    a0 = 1 + alpha;
    a1 = -2 * cos;
    a2 = 1 - alpha;
  } else if (type === 5) {
    const alpha = sin / (2 * safeQ);
    b0 = 1;
    b1 = -2 * cos;
    b2 = 1;
    a0 = 1 + alpha;
    a1 = -2 * cos;
    a2 = 1 - alpha;
  } else {
    const alpha = sin / (2 * safeQ);
    b0 = 1 + alpha * A;
    b1 = -2 * cos;
    b2 = 1 - alpha * A;
    a0 = 1 + alpha / A;
    a1 = -2 * cos;
    a2 = 1 - alpha / A;
  }
  const inv = 1 / a0;
  return [b0 * inv, b1 * inv, b2 * inv, a1 * inv, a2 * inv];
}
function magnitudeDb(co, freq, sr) {
  const w = TAU * clamp(freq, 1, sr * 0.49) / sr;
  const cos1 = Math.cos(w);
  const cos2 = Math.cos(2 * w);
  const b0 = co[0];
  const b1 = co[1];
  const b2 = co[2];
  const a1 = co[3];
  const a2 = co[4];
  const num = b0 * b0 + b1 * b1 + b2 * b2 + 2 * (b0 * b1 + b1 * b2) * cos1 + 2 * b0 * b2 * cos2;
  const den = 1 + a1 * a1 + a2 * a2 + 2 * (a1 + a1 * a2) * cos1 + 2 * a2 * cos2;
  if (num <= 1e-12 || den <= 1e-12) return -60;
  return 10 * Math.log10(num / den);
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
    console.warn("MAD EQ4 GUI could not read parameters", err);
  }
  const infos = /* @__PURE__ */ new Map();
  for (const info of Object.values(infoMap)) {
    if (!info || typeof info !== "object") continue;
    const id = typeof info.id === "string" && info.id ? info.id : "";
    if (id) infos.set(id, { ...info, id });
  }
  const initial = (id, fallback = 0) => {
    const val = values[id]?.value;
    if (Number.isFinite(val)) return val;
    const def = infos.get(id)?.defaultValue;
    return Number.isFinite(def) ? def : fallback;
  };
  const send = (id, value) => {
    const payload = { [id]: { id, value, normalized: false } };
    Promise.resolve(node.setParameterValues(payload)).catch(() => void 0);
  };
  const defaultFreqs = [60, 180, 500, 1400, 3600, 7500, 12e3, 17e3];
  const defaultTypes = [1, 0, 0, 2, 0, 0, 0, 0];
  const bandState = Array.from({ length: 8 }, (_, i) => ({
    freq: initial(`b${i}Freq`, defaultFreqs[i]),
    gain: initial(`b${i}Gain`, 0),
    q: initial(`b${i}Q`, 1),
    type: clamp(Math.round(initial(`b${i}Type`, defaultTypes[i])), 0, 5),
    dyn: clamp(Math.round(initial(`b${i}Dyn`, 0)), 0, 2),
    thresh: initial(`b${i}Thresh`, -24),
    on: initial(`b${i}On`, i < 4 ? 1 : 0) >= 0.5
  }));
  let selected = 0;
  const root = studioPanel("MAD EQ4", ACCENT, "Double-click the graph to add a band. Drag a node for freq and gain. Scroll or pinch for Q.");
  root.style.minWidth = "0";
  root.style.background = "linear-gradient(180deg, rgba(28,24,46,0.97), rgba(11,10,20,0.99))";
  root.style.borderColor = "rgba(167,139,250,0.24)";
  const statusEl = document.createElement("div");
  statusEl.style.cssText = 'display:flex;align-items:center;justify-content:space-between;gap:8px;min-width:0;padding:4px 7px;border-radius:7px;border:1px solid rgba(167,139,250,0.16);background:rgba(167,139,250,0.06);font-family:"JetBrains Mono",ui-monospace,monospace;font-size:8px;letter-spacing:0.04em;color:#c4b5fd;';
  const bandCountEl = document.createElement("span");
  bandCountEl.style.cssText = "flex:none;white-space:nowrap;";
  bandCountEl.textContent = "4 / 8 bands";
  const hintEl = document.createElement("span");
  hintEl.style.cssText = "flex:1 1 auto;min-width:0;color:#8d98ab;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;";
  hintEl.textContent = "DBL-CLICK: ADD NODE \xB7 SCROLL/PINCH: Q";
  statusEl.append(bandCountEl, hintEl);
  root.appendChild(statusEl);
  const canvas = document.createElement("canvas");
  canvas.className = "pp-mad-eq-graph";
  canvas.setAttribute("aria-label", "MAD EQ4 spectrum and EQ graph");
  canvas.style.cssText = "display:block;width:100%;height:300px;border-radius:10px;border:1px solid rgba(167,139,250,0.22);background:radial-gradient(120% 100% at 50% 0%, rgba(76,29,149,0.28), rgba(5,6,12,0.97) 72%);touch-action:none;cursor:crosshair;";
  root.appendChild(canvas);
  const ctx = canvas.getContext("2d");
  const chipRow = document.createElement("div");
  chipRow.className = "pp-band-chips";
  chipRow.style.cssText = "display:grid;grid-template-columns:repeat(8,minmax(0,1fr));gap:4px;min-width:0;";
  const chips = BAND_COLORS.map((color, i) => {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.textContent = String(i + 1);
    btn.setAttribute("aria-label", `Select band ${i + 1}`);
    btn.style.cssText = 'min-height:26px;padding:0;border-radius:7px;border:1px solid rgba(255,255,255,0.1);font-family:"JetBrains Mono",ui-monospace,monospace;font-size:10px;font-weight:700;cursor:pointer;touch-action:manipulation;color:#fff;';
    btn.addEventListener("click", () => {
      selected = i;
      paintAll();
    });
    chipRow.appendChild(btn);
    return btn;
  });
  root.appendChild(chipRow);
  const editor = document.createElement("div");
  editor.style.cssText = "display:flex;flex-direction:column;gap:6px;padding:8px;border-radius:10px;border:1px solid rgba(255,255,255,0.08);background:rgba(0,0,0,0.26);";
  root.appendChild(editor);
  const editorHead = document.createElement("div");
  editorHead.style.cssText = "display:flex;align-items:center;justify-content:space-between;gap:8px;";
  const editorTitleWrap = document.createElement("div");
  editorTitleWrap.style.cssText = "display:flex;align-items:center;gap:6px;min-width:0;";
  const editorDot = document.createElement("span");
  editorDot.style.cssText = "width:8px;height:8px;border-radius:50%;flex:none;";
  const editorTitle = document.createElement("span");
  editorTitle.style.cssText = 'font-family:"JetBrains Mono",ui-monospace,monospace;font-size:9.5px;font-weight:700;color:#f2ede2;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;';
  editorTitleWrap.append(editorDot, editorTitle);
  const onBtn = document.createElement("button");
  onBtn.type = "button";
  onBtn.style.cssText = "flex:none;min-width:44px;min-height:34px;padding:0 10px;border-radius:7px;border:1px solid rgba(255,255,255,0.12);background:rgba(255,255,255,0.04);color:#d7dce5;font-family:inherit;font-size:9px;font-weight:700;letter-spacing:0.08em;cursor:pointer;touch-action:manipulation;";
  onBtn.addEventListener("click", () => {
    const band = bandState[selected];
    band.on = !band.on;
    send(`b${selected}On`, band.on ? 1 : 0);
    paintAll();
  });
  editorHead.append(editorTitleWrap, onBtn);
  editor.appendChild(editorHead);
  const makeChoiceButtons = (labels, accentGetter) => {
    const row = document.createElement("div");
    row.style.cssText = "display:flex;gap:4px;flex-wrap:wrap;min-width:0;";
    const buttons = labels.map((label, index) => {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.textContent = label;
      btn.style.cssText = "flex:1 1 44px;min-width:44px;min-height:34px;padding:0 4px;border-radius:7px;border:1px solid rgba(255,255,255,0.1);background:rgba(255,255,255,0.04);color:#aab4c5;font-family:inherit;font-size:9px;font-weight:700;cursor:pointer;touch-action:manipulation;";
      btn.addEventListener("click", () => index >= 0 ? null : null);
      row.appendChild(btn);
      return { btn, index, label };
    });
    return { row, buttons, accentGetter };
  };
  const typeGroup = makeChoiceButtons(TYPE_NAMES, () => ACCENT);
  typeGroup.row.className = "pp-type-grid";
  typeGroup.buttons.forEach(({ btn, index }) => {
    btn.addEventListener("click", () => {
      const band = bandState[selected];
      band.type = index;
      if (index === 3 || index === 4 || index === 5) band.gain = 0;
      send(`b${selected}Type`, index);
      if (index === 3 || index === 4 || index === 5) send(`b${selected}Gain`, 0);
      paintAll();
    });
  });
  editor.appendChild(typeGroup.row);
  const dynRow = document.createElement("div");
  dynRow.style.cssText = "display:flex;align-items:center;gap:4px;flex-wrap:wrap;";
  const dynLabel = document.createElement("span");
  dynLabel.style.cssText = "font-size:8px;font-weight:700;letter-spacing:0.1em;color:#8d98ab;margin-right:2px;";
  dynLabel.textContent = "DYN";
  dynRow.appendChild(dynLabel);
  const dynGroup = makeChoiceButtons(["Off", "Comp", "Expand"], () => ACCENT);
  dynGroup.buttons.forEach(({ btn, index }) => {
    btn.style.flex = "0 1 auto";
    btn.style.padding = "0 10px";
    btn.addEventListener("click", () => {
      bandState[selected].dyn = index;
      send(`b${selected}Dyn`, index);
      paintAll();
    });
  });
  dynRow.appendChild(dynGroup.row);
  editor.appendChild(dynRow);
  const makeSlider = (label, min, max, accent, step, onInput) => {
    const wrap = document.createElement("div");
    wrap.style.cssText = "display:flex;flex-direction:column;gap:2px;min-width:0;flex:1 1 0;";
    const top = document.createElement("div");
    top.style.cssText = "display:flex;align-items:baseline;justify-content:space-between;gap:6px;min-width:0;";
    const name = document.createElement("span");
    name.style.cssText = "flex:1 1 auto;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-size:9px;font-weight:700;color:#b6c0cf;";
    name.textContent = label;
    const valEl = document.createElement("span");
    valEl.style.cssText = 'flex:none;white-space:nowrap;font-family:"JetBrains Mono",ui-monospace,monospace;font-size:8.5px;color:#aab4c5;';
    top.append(name, valEl);
    const input = document.createElement("input");
    input.type = "range";
    input.min = String(min);
    input.max = String(max);
    input.step = String(step);
    input.setAttribute("aria-label", label);
    input.style.cssText = `width:100%;min-width:0;height:26px;margin:0;accent-color:${accent};cursor:pointer;touch-action:pan-y;`;
    input.addEventListener("input", () => {
      const value = parseFloat(input.value);
      if (!Number.isFinite(value)) return;
      onInput(value);
    });
    wrap.append(top, input);
    return {
      el: wrap,
      input,
      set(value, text) {
        if (document.activeElement !== input) input.value = String(value);
        valEl.textContent = text;
      },
      setDisabled(disabled) {
        input.disabled = disabled;
        wrap.style.opacity = disabled ? "0.45" : "1";
      }
    };
  };
  const sliderRow = document.createElement("div");
  sliderRow.style.cssText = "display:flex;gap:8px;min-width:0;";
  const qSlider = makeSlider("Q", 0, 1e3, ACCENT, 1, (p) => {
    const band = bandState[selected];
    band.q = 0.2 * Math.pow(12 / 0.2, p / 1e3);
    send(`b${selected}Q`, Math.round(band.q * 1e3) / 1e3);
    paintEditor();
  });
  const threshSlider = makeSlider("Threshold", -60, 0, "#f472b6", 1, (value) => {
    const band = bandState[selected];
    band.thresh = value;
    send(`b${selected}Thresh`, value);
    paintEditor();
  });
  sliderRow.append(qSlider.el, threshSlider.el);
  editor.appendChild(sliderRow);
  const meterLine = document.createElement("div");
  meterLine.style.cssText = 'font-family:"JetBrains Mono",ui-monospace,monospace;font-size:8px;color:#8d98ab;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;';
  meterLine.textContent = "LEVEL \u2014 \xB7 GR 0.0 dB";
  editor.appendChild(meterLine);
  const paintEditor = () => {
    const band = bandState[selected];
    const color = BAND_COLORS[selected];
    editorDot.style.background = color;
    editorDot.style.boxShadow = `0 0 7px ${color}`;
    editorTitle.textContent = `Band ${selected + 1} \xB7 ${formatFreq(band.freq)} \xB7 ${band.gain >= 0 ? "+" : ""}${band.gain.toFixed(1)} dB \xB7 Q ${band.q.toFixed(2)}`;
    onBtn.textContent = band.on ? "ON" : "OFF";
    onBtn.style.borderColor = band.on ? color : "rgba(255,255,255,0.12)";
    onBtn.style.background = band.on ? "color-mix(in srgb, " + color + " 24%, transparent)" : "rgba(255,255,255,0.04)";
    onBtn.style.color = band.on ? "#fff" : "#8d98ab";
    onBtn.setAttribute("aria-pressed", String(band.on));
    for (const { btn, index } of typeGroup.buttons) {
      const on = index === band.type;
      btn.style.borderColor = on ? color : "rgba(255,255,255,0.1)";
      btn.style.background = on ? "rgba(167,139,250,0.2)" : "rgba(255,255,255,0.04)";
      btn.style.color = on ? "#fff" : "#aab4c5";
      btn.setAttribute("aria-pressed", String(on));
      btn.title = TYPE_SHORT[index];
    }
    const dynAccent = band.dyn === 1 ? "#f472b6" : band.dyn === 2 ? "#22d3ee" : "#94a3b8";
    for (const { btn, index } of dynGroup.buttons) {
      const on = index === band.dyn;
      btn.style.borderColor = on ? dynAccent : "rgba(255,255,255,0.1)";
      btn.style.background = on ? "color-mix(in srgb, " + dynAccent + " 22%, transparent)" : "rgba(255,255,255,0.04)";
      btn.style.color = on ? "#fff" : "#aab4c5";
      btn.setAttribute("aria-pressed", String(on));
    }
    const qPos = Math.round(Math.log(clamp(band.q, 0.2, 12) / 0.2) / Math.log(12 / 0.2) * 1e3);
    qSlider.set(qPos, band.q.toFixed(2));
    qSlider.setDisabled(!band.on);
    threshSlider.set(band.thresh, `${band.thresh.toFixed(0)} dB`);
    threshSlider.setDisabled(!band.on || band.dyn === 0);
  };
  const paintChips = () => {
    let activeCount = 0;
    chips.forEach((btn, i) => {
      const band = bandState[i];
      if (band.on) activeCount++;
      const color = BAND_COLORS[i];
      btn.style.background = band.on ? `color-mix(in srgb, ${color} 34%, transparent)` : "rgba(255,255,255,0.03)";
      btn.style.borderColor = i === selected ? "#f2ede2" : band.on ? color : "rgba(255,255,255,0.09)";
      btn.style.color = band.on ? "#fff" : "#5b6678";
      btn.style.boxShadow = i === selected ? `0 0 8px ${color}` : "none";
      btn.setAttribute("aria-pressed", String(i === selected));
      btn.title = `Band ${i + 1}: ${band.on ? TYPE_SHORT[band.type] : "off"}`;
    });
    bandCountEl.textContent = `${activeCount} / 8 bands`;
  };
  const paintAll = () => {
    paintChips();
    paintEditor();
  };
  paintAll();
  let statusTimer = 0;
  const flashStatus = (text) => {
    hintEl.textContent = text;
    if (statusTimer) window.clearTimeout(statusTimer);
    statusTimer = window.setTimeout(() => {
      if (alive) hintEl.textContent = "DBL-CLICK: ADD NODE \xB7 SCROLL/PINCH: Q";
    }, 1600);
  };
  const analyser = typeof node.getAnalyser === "function" ? node.getAnalyser() : null;
  let spectrumData = null;
  let dpr = 1;
  let cssW = 0;
  let cssH = 0;
  const PAD = { left: 32, right: 10, top: 10, bottom: 20 };
  let raf = 0;
  let alive = true;
  let lastMeterText = "";
  let lastLevelText = "";
  let chipClock = 0;
  const plot = () => ({
    x0: PAD.left,
    y0: PAD.top,
    w: Math.max(10, cssW - PAD.left - PAD.right),
    h: Math.max(10, cssH - PAD.top - PAD.bottom),
    fx: (f) => PAD.left + freqToNorm(f) * Math.max(10, cssW - PAD.left - PAD.right),
    fy: (db) => PAD.top + (DB_RANGE - clamp(db, -DB_RANGE, DB_RANGE)) / (DB_RANGE * 2) * Math.max(10, cssH - PAD.top - PAD.bottom),
    fInv: (x) => normToFreq((x - PAD.left) / Math.max(10, cssW - PAD.left - PAD.right)),
    dbInv: (y) => DB_RANGE - (y - PAD.top) / Math.max(10, cssH - PAD.top - PAD.bottom) * DB_RANGE * 2
  });
  const resizeCanvas = () => {
    const rect = canvas.getBoundingClientRect();
    const w = Math.max(180, Math.round(rect.width || canvas.clientWidth || 360));
    const h = Math.max(140, Math.round(rect.height || canvas.clientHeight || 300));
    const nextDpr = Math.min(2, Math.max(1, window.devicePixelRatio || 1));
    if (w !== cssW || h !== cssH || nextDpr !== dpr) {
      cssW = w;
      cssH = h;
      dpr = nextDpr;
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
    }
  };
  const nodeGain = (band) => band.type === 3 || band.type === 4 || band.type === 5 ? 0 : clamp(band.gain, -18, 18);
  const draw = () => {
    if (!alive) return;
    resizeCanvas();
    if (!ctx) {
      raf = requestAnimationFrame(draw);
      return;
    }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, cssW, cssH);
    const p = plot();
    const sr = node.context?.sampleRate || plugin.audioContext?.sampleRate || 48e3;
    ctx.save();
    ctx.beginPath();
    ctx.rect(p.x0, p.y0, p.w, p.h);
    ctx.clip();
    ctx.font = '600 8px "JetBrains Mono", ui-monospace, monospace';
    ctx.textBaseline = "middle";
    for (let db = -18; db <= 18; db += 9) {
      const y = p.fy(db);
      ctx.strokeStyle = db === 0 ? "rgba(255,255,255,0.18)" : "rgba(255,255,255,0.07)";
      ctx.lineWidth = db === 0 ? 1.2 : 1;
      ctx.beginPath();
      ctx.moveTo(p.x0, y);
      ctx.lineTo(p.x0 + p.w, y);
      ctx.stroke();
      ctx.fillStyle = db === 0 ? "#c4b5fd" : "#64748b";
      ctx.textAlign = "right";
      ctx.fillText(`${db > 0 ? "+" : ""}${db}`, p.x0 - 5, y);
    }
    const ticks = [50, 100, 200, 500, 1e3, 2e3, 5e3, 1e4];
    for (const f of ticks) {
      const x = p.fx(f);
      ctx.strokeStyle = "rgba(255,255,255,0.055)";
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(x, p.y0);
      ctx.lineTo(x, p.y0 + p.h);
      ctx.stroke();
      if (f === 100 || f === 1e3 || f === 1e4) {
        ctx.fillStyle = "#7e8aa0";
        ctx.textAlign = "center";
        ctx.textBaseline = "top";
        ctx.fillText(f >= 1e3 ? `${f / 1e3}k` : `${f}`, x, p.y0 + p.h + 5);
      }
    }
    if (analyser) {
      if (!spectrumData || spectrumData.length !== analyser.frequencyBinCount) {
        spectrumData = new Uint8Array(analyser.frequencyBinCount);
      }
      analyser.getByteFrequencyData(spectrumData);
      const bins = spectrumData.length;
      const nyquist = sr / 2;
      ctx.beginPath();
      ctx.moveTo(p.x0, p.y0 + p.h);
      for (let x = 0; x <= p.w; x += 2) {
        const f = normToFreq(x / p.w);
        const binF = f / nyquist * (bins - 1);
        const b0 = Math.floor(binF);
        const frac = binF - b0;
        const a = spectrumData[Math.min(bins - 1, Math.max(0, b0))] || 0;
        const b = spectrumData[Math.min(bins - 1, Math.max(0, b0 + 1))] || 0;
        const value = (a + (b - a) * frac) / 255;
        const y = p.y0 + p.h - Math.pow(value, 1.15) * p.h;
        ctx.lineTo(p.x0 + x, y);
      }
      ctx.lineTo(p.x0 + p.w, p.y0 + p.h);
      ctx.closePath();
      const grad = ctx.createLinearGradient(0, p.y0, 0, p.y0 + p.h);
      grad.addColorStop(0, "rgba(125,211,252,0.30)");
      grad.addColorStop(0.6, "rgba(125,211,252,0.10)");
      grad.addColorStop(1, "rgba(125,211,252,0.02)");
      ctx.fillStyle = grad;
      ctx.fill();
      ctx.strokeStyle = "rgba(186,230,253,0.65)";
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      for (let x = 0; x <= p.w; x += 2) {
        const f = normToFreq(x / p.w);
        const binF = f / nyquist * (bins - 1);
        const b0 = Math.floor(binF);
        const frac = binF - b0;
        const a = spectrumData[Math.min(bins - 1, Math.max(0, b0))] || 0;
        const b = spectrumData[Math.min(bins - 1, Math.max(0, b0 + 1))] || 0;
        const value = (a + (b - a) * frac) / 255;
        const y = p.y0 + p.h - Math.pow(value, 1.15) * p.h;
        if (x === 0) ctx.moveTo(p.x0 + x, y);
        else ctx.lineTo(p.x0 + x, y);
      }
      ctx.stroke();
    }
    const activeBands = [];
    for (let i = 0; i < 8; i++) if (bandState[i].on) activeBands.push(i);
    const coefs = activeBands.map((i) => {
      const band = bandState[i];
      return rbjCoeffs(band.type, band.freq, band.gain, band.q, sr);
    });
    ctx.beginPath();
    let started = false;
    for (let x = 0; x <= p.w; x += 2) {
      const f = normToFreq(x / p.w);
      let db = 0;
      for (let k = 0; k < coefs.length; k++) db += magnitudeDb(coefs[k], f, sr);
      const y = p.fy(db);
      if (!started) {
        ctx.moveTo(p.x0 + x, y);
        started = true;
      } else ctx.lineTo(p.x0 + x, y);
    }
    ctx.save();
    ctx.shadowColor = "rgba(167,139,250,0.65)";
    ctx.shadowBlur = 9;
    ctx.strokeStyle = ACCENT;
    ctx.lineWidth = 2.2;
    ctx.stroke();
    ctx.restore();
    ctx.restore();
    ctx.strokeStyle = "rgba(167,139,250,0.25)";
    ctx.lineWidth = 1;
    ctx.strokeRect(p.x0 + 0.5, p.y0 + 0.5, p.w - 1, p.h - 1);
    const meter = typeof node.getMeterState === "function" ? node.getMeterState() : null;
    const meterBands = meter && Array.isArray(meter.bands) ? meter.bands : null;
    for (let i = 0; i < 8; i++) {
      const band = bandState[i];
      if (!band.on) continue;
      const color = BAND_COLORS[i];
      const nx = p.fx(band.freq);
      const ny = p.fy(nodeGain(band));
      const isSel = i === selected;
      const mb = meterBands ? meterBands[i] : null;
      const gr = mb && Number.isFinite(mb.grDb) ? mb.grDb : 0;
      if (isSel) {
        const halo = ctx.createRadialGradient(nx, ny, 2, nx, ny, 26);
        halo.addColorStop(0, "rgba(255,255,255,0.22)");
        halo.addColorStop(0.5, "rgba(167,139,250,0.22)");
        halo.addColorStop(1, "rgba(0,0,0,0)");
        ctx.fillStyle = halo;
        ctx.beginPath();
        ctx.arc(nx, ny, 26, 0, TAU);
        ctx.fill();
      }
      if (gr < -0.1) {
        const arc = Math.max(-18, gr);
        ctx.beginPath();
        ctx.arc(nx, ny, 15, Math.PI * 0.25, Math.PI * 0.25 + Math.PI * 1.5 * (-arc / 18));
        ctx.strokeStyle = band.dyn === 2 ? "#22d3ee" : "#f472b6";
        ctx.lineWidth = 3;
        ctx.lineCap = "round";
        ctx.stroke();
      }
      ctx.beginPath();
      ctx.arc(nx, ny, 11, 0, TAU);
      ctx.fillStyle = color;
      ctx.globalAlpha = 0.94;
      ctx.fill();
      ctx.globalAlpha = 1;
      ctx.lineWidth = isSel ? 2.8 : 1.4;
      ctx.strokeStyle = isSel ? "#ffffff" : "rgba(0,0,0,0.55)";
      ctx.stroke();
      ctx.fillStyle = "#0b0f15";
      ctx.font = '700 10px "JetBrains Mono", ui-monospace, monospace';
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(String(i + 1), nx, ny + 0.5);
    }
    const mbSel = meterBands ? meterBands[selected] : null;
    const bandSel = bandState[selected];
    const dynOn = bandSel.dyn !== 0 && bandSel.on;
    const levelTxt = dynOn && mbSel && Number.isFinite(mbSel.levelDb) && mbSel.levelDb > -119 ? `${mbSel.levelDb.toFixed(1)} dB` : "\u2014";
    const grTxt = dynOn && mbSel && Number.isFinite(mbSel.grDb) ? `${mbSel.grDb <= -0.05 ? "" : "+"}${mbSel.grDb.toFixed(1)} dB` : "0.0 dB";
    const nextMeter = `LEVEL ${levelTxt} \xB7 GR ${grTxt} \xB7 ${bandSel.on ? TYPE_SHORT[bandSel.type].toUpperCase() : "BAND OFF"}`;
    if (nextMeter !== lastMeterText) {
      lastMeterText = nextMeter;
      meterLine.textContent = nextMeter;
      meterLine.style.color = dynOn && (mbSel?.grDb ?? 0) < -0.1 ? bandSel.dyn === 2 ? "#67e8f9" : "#f9a8d4" : "#8d98ab";
    }
    chipClock++;
    if (chipClock % 18 === 0) {
      const countNow = bandState.reduce((sum, band) => sum + (band.on ? 1 : 0), 0);
      const nextCount = `${countNow} / 8 bands`;
      if (bandCountEl.textContent !== nextCount) bandCountEl.textContent = nextCount;
    }
    raf = requestAnimationFrame(draw);
  };
  const pointers = /* @__PURE__ */ new Map();
  let dragBand = -1;
  let pinchDist = 0;
  const localPoint = (event) => {
    const rect = canvas.getBoundingClientRect();
    return { x: event.clientX - rect.left, y: event.clientY - rect.top };
  };
  const hitNode = (x, y) => {
    const p = plot();
    let best = -1;
    let bestD = 17;
    for (let i = 0; i < 8; i++) {
      const band = bandState[i];
      if (!band.on) continue;
      const dx = p.fx(band.freq) - x;
      const dy = p.fy(nodeGain(band)) - y;
      const d = Math.sqrt(dx * dx + dy * dy);
      if (d <= bestD) {
        bestD = d;
        best = i;
      }
    }
    return best;
  };
  const pointerDistance = () => {
    const list = Array.from(pointers.values());
    if (list.length < 2) return 0;
    const dx = list[0].x - list[1].x;
    const dy = list[0].y - list[1].y;
    return Math.sqrt(dx * dx + dy * dy);
  };
  const onPointerDown = (event) => {
    if (event.button !== void 0 && event.button !== 0 && event.pointerType === "mouse") return;
    const pt = localPoint(event);
    pointers.set(event.pointerId, pt);
    try {
      canvas.setPointerCapture(event.pointerId);
    } catch {
    }
    if (pointers.size >= 2) {
      dragBand = -1;
      pinchDist = pointerDistance();
      return;
    }
    const hit = hitNode(pt.x, pt.y);
    if (hit >= 0) {
      selected = hit;
      dragBand = hit;
      paintAll();
    }
  };
  const onPointerMove = (event) => {
    if (!pointers.has(event.pointerId)) return;
    const pt = localPoint(event);
    pointers.set(event.pointerId, pt);
    if (pointers.size >= 2) {
      const dist = pointerDistance();
      if (pinchDist > 1 && dist > 1) {
        const band2 = bandState[selected];
        if (band2.on) {
          const ratio = Math.pow(dist / pinchDist, 1.5);
          band2.q = clamp(band2.q * ratio, 0.2, 12);
          pinchDist = dist;
          send(`b${selected}Q`, Math.round(band2.q * 1e3) / 1e3);
          paintEditor();
          paintChips();
        }
      }
      return;
    }
    if (dragBand < 0) return;
    const band = bandState[dragBand];
    if (!band.on) return;
    const p = plot();
    const f = normToFreq(clamp((pt.x - PAD.left) / p.w, 0, 1));
    band.freq = clamp(f, FREQ_MIN, FREQ_MAX);
    send(`b${dragBand}Freq`, Math.round(band.freq * 10) / 10);
    if (band.type === 0 || band.type === 1 || band.type === 2) {
      const db = p.dbInv(pt.y);
      band.gain = Math.round(clamp(db, -18, 18) * 10) / 10;
      send(`b${dragBand}Gain`, band.gain);
    } else {
      band.gain = 0;
    }
    if (dragBand === selected) paintEditor();
    paintChips();
  };
  const endPointer = (event) => {
    pointers.delete(event.pointerId);
    if (pointers.size < 2) pinchDist = 0;
    if (pointers.size === 0) dragBand = -1;
    try {
      if (canvas.hasPointerCapture?.(event.pointerId)) canvas.releasePointerCapture(event.pointerId);
    } catch {
    }
  };
  const onWheel = (event) => {
    event.preventDefault();
    const band = bandState[selected];
    if (!band.on) return;
    const delta = event.deltaY || 0;
    if (delta === 0) return;
    const factor = Math.exp(-clamp(delta, -300, 300) * 16e-4);
    band.q = clamp(band.q * factor, 0.2, 12);
    send(`b${selected}Q`, Math.round(band.q * 1e3) / 1e3);
    paintEditor();
    paintChips();
  };
  const onDoubleClick = (event) => {
    event.preventDefault();
    const pt = localPoint(event);
    const hit = hitNode(pt.x, pt.y);
    const p = plot();
    if (hit >= 0) {
      selected = hit;
      paintAll();
      return;
    }
    const off = bandState.findIndex((band2) => !band2.on);
    if (off < 0) {
      let best = 0;
      let bestD = Infinity;
      for (let i = 0; i < 8; i++) {
        const band2 = bandState[i];
        if (!band2.on) continue;
        const dx = p.fx(band2.freq) - pt.x;
        const dy = p.fy(nodeGain(band2)) - pt.y;
        const d = dx * dx + dy * dy;
        if (d < bestD) {
          bestD = d;
          best = i;
        }
      }
      selected = best;
      paintAll();
      flashStatus("ALL 8 BANDS ARE ON");
      return;
    }
    const band = bandState[off];
    band.on = true;
    band.type = 0;
    band.dyn = 0;
    band.q = 1;
    band.freq = Math.round(clamp(normToFreq(clamp((pt.x - PAD.left) / p.w, 0, 1)), FREQ_MIN, FREQ_MAX));
    band.gain = Math.round(clamp(p.dbInv(pt.y), -18, 18) * 10) / 10;
    selected = off;
    send(`b${off}On`, 1);
    send(`b${off}Type`, 0);
    send(`b${off}Dyn`, 0);
    send(`b${off}Q`, 1);
    send(`b${off}Freq`, band.freq);
    send(`b${off}Gain`, band.gain);
    paintAll();
    flashStatus(`BAND ${off + 1} ADDED`);
  };
  canvas.addEventListener("pointerdown", onPointerDown);
  canvas.addEventListener("pointermove", onPointerMove);
  canvas.addEventListener("pointerup", endPointer);
  canvas.addEventListener("pointercancel", endPointer);
  canvas.addEventListener("wheel", onWheel, { passive: false });
  canvas.addEventListener("dblclick", onDoubleClick);
  canvas.addEventListener("contextmenu", (event) => event.preventDefault());
  const PARAM_RE = /^b(\d)(Freq|Gain|Q|Type|Dyn|Thresh|On)$/;
  const onAutomation = (event) => {
    const data = event && event.detail && event.detail.data;
    if (!data || !data.id) return;
    const info = infos.get(data.id);
    let value = Number(data.value);
    if (!Number.isFinite(value)) return;
    if (!info) return;
    if (data.normalized) value = info.minValue + value * (info.maxValue - info.minValue);
    const m = PARAM_RE.exec(data.id);
    if (!m) return;
    const idx = Number(m[1]);
    const key = m[2];
    if (!(idx >= 0 && idx < 8)) return;
    const band = bandState[idx];
    if (key === "Freq") band.freq = clamp(value, 20, 2e4);
    else if (key === "Gain") band.gain = clamp(value, -18, 18);
    else if (key === "Q") band.q = clamp(value, 0.2, 12);
    else if (key === "Type") band.type = clamp(Math.round(value), 0, 5);
    else if (key === "Dyn") band.dyn = clamp(Math.round(value), 0, 2);
    else if (key === "Thresh") band.thresh = clamp(value, -60, 0);
    else if (key === "On") band.on = value >= 0.5;
    paintChips();
    if (idx === selected) paintEditor();
  };
  node.addEventListener("wam-automation", onAutomation);
  const onResize = () => resizeCanvas();
  window.addEventListener("resize", onResize);
  raf = requestAnimationFrame(draw);
  root.disconnectGui = () => {
    if (!alive) return;
    alive = false;
    cancelAnimationFrame(raf);
    if (statusTimer) window.clearTimeout(statusTimer);
    window.removeEventListener("resize", onResize);
    canvas.removeEventListener("pointerdown", onPointerDown);
    canvas.removeEventListener("pointermove", onPointerMove);
    canvas.removeEventListener("pointerup", endPointer);
    canvas.removeEventListener("pointercancel", endPointer);
    canvas.removeEventListener("wheel", onWheel);
    canvas.removeEventListener("dblclick", onDoubleClick);
    node.removeEventListener("wam-automation", onAutomation);
    if (analyser) {
      try {
        node.disconnect(analyser);
      } catch {
      }
    }
  };
  return root;
}
export {
  createGui
};
