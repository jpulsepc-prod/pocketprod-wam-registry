// src/audio/wamGuiKit.ts
var clamp01 = (value) => Math.max(0, Math.min(1, value));
var clamp = (value, lo, hi) => value < lo ? lo : value > hi ? hi : value;
function ensureGuiStyles(id, css) {
  if (typeof document === "undefined") return null;
  let el = document.getElementById(id);
  if (!el) {
    el = document.createElement("style");
    el.id = id;
    el.textContent = css;
    (document.head || document.documentElement).appendChild(el);
  }
  return el;
}
function normalizeParam(info, value) {
  if (!Number.isFinite(value)) return 0;
  const exponent = Number.isFinite(info.exponent) ? Number(info.exponent) : 0;
  const min = Number.isFinite(info.minValue) ? Number(info.minValue) : 0;
  const max = Number.isFinite(info.maxValue) ? Number(info.maxValue) : 1;
  const normExp = (x) => exponent === 0 ? x : Math.pow(x, Math.pow(1.5, -exponent));
  if (min === 0 && max === 1) return clamp01(normExp(value));
  const scaled = (value - min) / (max - min || 1);
  return clamp01(normExp(Number.isFinite(scaled) ? scaled : 0));
}
function denormalizeParam(info, normalized) {
  const n = clamp01(normalized);
  const exponent = Number.isFinite(info.exponent) ? Number(info.exponent) : 0;
  const min = Number.isFinite(info.minValue) ? Number(info.minValue) : 0;
  const max = Number.isFinite(info.maxValue) ? Number(info.maxValue) : 1;
  const denormExp = (x) => exponent === 0 ? x : Math.pow(x, Math.pow(1.5, exponent));
  const raw = min === 0 && max === 1 ? denormExp(n) : denormExp(n) * (max - min) + min;
  const step = Number.isFinite(info.discreteStep) && Number(info.discreteStep) > 0 ? Number(info.discreteStep) : 0;
  let value = raw;
  if (step > 0) value = min + Math.round((raw - min) / step) * step;
  return clamp(value, min, max);
}
function formatParam(info, value) {
  if (typeof info.format === "function") return info.format(value);
  if (info.type === "boolean") return value >= 0.5 ? "On" : "Off";
  if (Array.isArray(info.choices) && info.choices.length > 0) {
    const min2 = Number.isFinite(info.minValue) ? Number(info.minValue) : 0;
    return info.choices[Math.round(value - min2)] ?? String(Math.round(value));
  }
  const min = Number.isFinite(info.minValue) ? Number(info.minValue) : 0;
  const max = Number.isFinite(info.maxValue) ? Number(info.maxValue) : 1;
  const range = max - min;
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
function sendParameter(node, id, value) {
  if (!node || typeof node.setParameterValues !== "function" || !id) return;
  Promise.resolve(node.setParameterValues({ [id]: { id, value, normalized: false } })).catch(() => void 0);
}
function centeredText(text) {
  const el = document.createElement("span");
  el.textContent = text;
  return el;
}
var BASE_CSS = `
.pp-wgk {
  --wgk-ink: #e8eef7;
  --wgk-ink-soft: #8c98ab;
  --wgk-line: rgba(255, 255, 255, 0.09);
  --wgk-inset: rgba(2, 5, 9, 0.38);
  --wgk-value-bg: rgba(0, 0, 0, 0.36);
  --wgk-accent: #22d3ee;
  position: relative;
  isolation: isolate;
  display: flex;
  flex-direction: column;
  gap: 10px;
  width: 100%;
  max-width: 100%;
  min-width: 0;
  padding: 15px 13px 13px;
  border-radius: 16px;
  border: 1px solid var(--wgk-line);
  color: var(--wgk-ink);
  font-family: "Space Grotesk", "Segoe UI", system-ui, sans-serif;
  box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.08), inset 0 -1px 0 rgba(0, 0, 0, 0.45), 0 10px 24px rgba(0, 0, 0, 0.4);
  overflow: hidden;
  box-sizing: border-box;
}
.pp-wgk *, .pp-wgk *::before, .pp-wgk *::after { box-sizing: border-box; }
.pp-wgk::before {
  content: "";
  position: absolute;
  inset: 0;
  z-index: -1;
  pointer-events: none;
  background: linear-gradient(118deg, rgba(255,255,255,0.13) 0%, rgba(255,255,255,0.035) 16%, transparent 34%, rgba(255,255,255,0.025) 68%, transparent 82%);
  opacity: 0.7;
}
.pp-wgk--obsidian {
  background:
    repeating-linear-gradient(90deg, rgba(255,255,255,0.014) 0 1px, rgba(0,0,0,0.06) 1px 2px, transparent 2px 4px),
    radial-gradient(120% 90% at 18% 0%, rgba(52, 78, 98, 0.24), transparent 55%),
    linear-gradient(155deg, #161b22 0%, #080a0e 46%, #10141b 78%, #06080b 100%);
  --wgk-line: rgba(255,255,255,0.09);
}
.pp-wgk--black {
  background:
    repeating-linear-gradient(0deg, rgba(255,255,255,0.012) 0 1px, rgba(0,0,0,0.07) 1px 3px),
    radial-gradient(130% 90% at 20% 0%, rgba(88, 96, 110, 0.16), transparent 50%),
    linear-gradient(160deg, #17191d 0%, #090a0c 52%, #101216 100%);
  --wgk-line: rgba(255,255,255,0.08);
}
.pp-wgk--aluminum {
  background:
    repeating-linear-gradient(90deg, rgba(255,255,255,0.24) 0 1px, rgba(0,0,0,0.045) 1px 2px, rgba(255,255,255,0.08) 2px 3px),
    repeating-linear-gradient(0deg, rgba(255,255,255,0.06) 0 1px, rgba(0,0,0,0.025) 1px 3px),
    linear-gradient(180deg, #f0ede4 0%, #d6d2c6 27%, #bdb8aa 54%, #9f9a8c 81%, #8c887c 100%);
  --wgk-ink: #24231f;
  --wgk-ink-soft: #4f4a40;
  --wgk-line: rgba(40, 36, 28, 0.35);
  --wgk-inset: rgba(40, 36, 28, 0.16);
  --wgk-value-bg: rgba(28, 25, 20, 0.86);
  box-shadow: inset 0 1px 0 rgba(255,255,255,0.85), inset 0 -2px 4px rgba(0,0,0,0.3), 0 10px 24px rgba(0,0,0,0.4);
}
.pp-wgk--silver {
  background:
    repeating-linear-gradient(90deg, rgba(255,255,255,0.26) 0 1px, rgba(0,0,0,0.05) 1px 2px, rgba(255,255,255,0.09) 2px 4px),
    linear-gradient(180deg, #eceff3 0%, #cdd2da 30%, #aeb5c0 61%, #8d95a2 86%, #7b8390 100%);
  --wgk-ink: #0f1c33;
  --wgk-ink-soft: #3d4d68;
  --wgk-line: rgba(12, 25, 48, 0.28);
  --wgk-inset: rgba(8, 20, 42, 0.14);
  --wgk-value-bg: rgba(9, 19, 39, 0.88);
  box-shadow: inset 0 1px 0 rgba(255,255,255,0.9), inset 0 -2px 4px rgba(0,0,0,0.32), 0 10px 24px rgba(0,0,0,0.42);
}
.pp-wgk--slate {
  background:
    repeating-linear-gradient(90deg, rgba(255,255,255,0.02) 0 1px, rgba(0,0,0,0.05) 1px 3px),
    linear-gradient(180deg, #2b333e 0%, #1a2029 40%, #10151c 100%);
  --wgk-line: rgba(255,255,255,0.09);
}
.pp-wgk--purple {
  background:
    radial-gradient(120% 100% at 15% 0%, rgba(124, 58, 237, 0.26), transparent 54%),
    radial-gradient(100% 85% at 92% 10%, rgba(34, 211, 238, 0.14), transparent 58%),
    linear-gradient(155deg, #211636 0%, #0e0a18 48%, #171126 100%);
  --wgk-line: rgba(196, 181, 253, 0.2);
}
.pp-wgk--glass {
  background:
    radial-gradient(100% 85% at 50% 0%, rgba(76, 29, 149, 0.22), transparent 62%),
    linear-gradient(180deg, rgba(15, 18, 30, 0.7), rgba(4, 6, 12, 0.92));
  --wgk-line: rgba(167, 139, 250, 0.2);
}
.pp-wgk--console {
  background:
    repeating-linear-gradient(90deg, rgba(255,255,255,0.05) 0 1px, rgba(0,0,0,0.05) 1px 2px, transparent 2px 4px),
    linear-gradient(180deg, #34312c 0%, #211f1c 34%, #171614 100%);
  --wgk-line: rgba(255,255,255,0.1);
}
.pp-wgk--borderless {
  padding: 0;
  border: 0;
  border-radius: 0;
  background: transparent;
  box-shadow: none;
  overflow: visible;
}
.pp-wgk--borderless::before { display: none; }
.pp-wgk--borderless .pp-wgk-screw { display: none; }
.pp-wgk-screw {
  position: absolute;
  z-index: 3;
  width: 8px;
  height: 8px;
  border-radius: 50%;
  background: radial-gradient(circle at 35% 30%, #f1eee6, #8c8a82 52%, #3d3a35);
  box-shadow: inset 0 1px 1px rgba(255,255,255,0.65), 0 1px 2px rgba(0,0,0,0.55);
  pointer-events: none;
  opacity: 0.85;
}
.pp-wgk-screw::after {
  content: "";
  position: absolute;
  left: 1px;
  right: 1px;
  top: 3.4px;
  height: 1.2px;
  background: rgba(25, 24, 22, 0.7);
  transform: rotate(-28deg);
}
.pp-wgk-screw--tl { top: 6px; left: 6px; }
.pp-wgk-screw--tr { top: 6px; right: 6px; }
.pp-wgk-screw--bl { bottom: 6px; left: 6px; }
.pp-wgk-screw--br { bottom: 6px; right: 6px; }
.pp-wgk-head {
  display: flex;
  flex-wrap: wrap;
  align-items: flex-end;
  justify-content: space-between;
  gap: 3px 10px;
  min-width: 0;
}
.pp-wgk-title-wrap { display: flex; flex-direction: column; gap: 1px; min-width: 0; flex: 1 1 130px; }
.pp-wgk-kicker { font-size: 7.5px; font-weight: 700; letter-spacing: 0.22em; text-transform: uppercase; color: var(--wgk-ink-soft); line-height: 1.3; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.pp-wgk-title { display: inline-flex; align-items: center; gap: 7px; min-width: 0; font-size: 21px; font-weight: 700; letter-spacing: 0.04em; line-height: 1.1; color: var(--wgk-ink); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.pp-wgk-title-dot { flex: none; width: 7px; height: 7px; border-radius: 50%; background: var(--wgk-accent); box-shadow: 0 0 10px var(--wgk-accent); }
.pp-wgk-subtitle { flex: 0 1 auto; max-width: 100%; font-size: 8px; font-weight: 700; letter-spacing: 0.16em; text-transform: uppercase; color: var(--wgk-accent); text-align: right; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; line-height: 1.4; }
.pp-wgk-tagline { margin-top: -3px; font-size: 9px; line-height: 1.35; color: var(--wgk-ink-soft); }
.pp-wgk-body { display: flex; flex-direction: column; gap: 9px; min-width: 0; }
.pp-wgk-section { display: flex; align-items: center; gap: 7px; min-width: 0; font-size: 8px; font-weight: 700; letter-spacing: 0.18em; text-transform: uppercase; color: var(--wgk-ink-soft); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.pp-wgk-section::after { content: ""; flex: 1 1 auto; min-width: 12px; height: 1px; background: linear-gradient(90deg, var(--wgk-line), transparent); }
.pp-wgk-panel { min-width: 0; padding: 8px; border-radius: 11px; border: 1px solid var(--wgk-line); background: var(--wgk-inset); box-shadow: inset 0 1px 0 rgba(255,255,255,0.05); }
.pp-wgk-panel--navy { border-color: rgba(56, 189, 248, 0.3); background: radial-gradient(120% 120% at 20% 0%, #172b4d 0%, #0a162b 54%, #050c19 100%); color: #e2edff; box-shadow: inset 0 1px 0 rgba(255,255,255,0.14), inset 0 -2px 6px rgba(0,0,0,0.55), 0 3px 8px rgba(0,0,0,0.35); }
.pp-wgk-grid { display: grid; grid-template-columns: repeat(var(--wgk-cols, 2), minmax(0, 1fr)); gap: var(--wgk-gap, 8px); align-items: start; min-width: 0; }
@media (max-width: 330px) {
  .pp-wgk-grid[data-narrow="true"] { grid-template-columns: repeat(var(--wgk-narrow, 1), minmax(0, 1fr)); }
}
.pp-wgk-knob { display: flex; flex-direction: column; align-items: center; gap: 3px; width: 100%; min-width: 0; user-select: none; -webkit-user-select: none; }
.pp-wgk-knob-label { max-width: 100%; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-size: 8.5px; font-weight: 700; letter-spacing: 0.1em; text-transform: uppercase; color: var(--wgk-ink-soft); line-height: 1.25; }
.pp-wgk-knob-stage { width: 100%; max-width: var(--wgk-knob-size, 72px); aspect-ratio: 1 / 1; border-radius: 50%; touch-action: none; cursor: ns-resize; outline: none; filter: drop-shadow(0 3px 4px rgba(0,0,0,0.35)); }
.pp-wgk-knob-stage:focus-visible { box-shadow: 0 0 0 2px var(--wgk-accent), 0 0 12px var(--wgk-accent); }
.pp-wgk-knob-svg { display: block; width: 100%; height: 100%; overflow: visible; }
.pp-wgk-knob-value { max-width: 100%; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; padding: 1px 5px; border-radius: 4px; background: var(--wgk-value-bg); color: var(--wgk-accent); font-family: "JetBrains Mono", ui-monospace, monospace; font-size: 8.5px; font-weight: 700; line-height: 1.4; text-align: center; box-shadow: inset 0 1px 2px rgba(0,0,0,0.45); }
.pp-wgk-fader { display: flex; flex-direction: column; align-items: center; gap: 4px; width: 100%; min-width: 0; user-select: none; -webkit-user-select: none; }
.pp-wgk-fader-label { max-width: 100%; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-size: 8.5px; font-weight: 700; letter-spacing: 0.12em; text-transform: uppercase; color: var(--wgk-ink-soft); line-height: 1.25; }
.pp-wgk-fader-stage { position: relative; width: 46px; max-width: 100%; height: var(--wgk-fader-h, 160px); border-radius: 12px; border: 1px solid var(--wgk-line); background: linear-gradient(90deg, rgba(0,0,0,0.35), rgba(255,255,255,0.04) 50%, rgba(0,0,0,0.35)); box-shadow: inset 0 2px 6px rgba(0,0,0,0.55); touch-action: none; cursor: ns-resize; outline: none; }
.pp-wgk-fader-stage:focus-visible { box-shadow: 0 0 0 2px var(--wgk-accent), inset 0 2px 6px rgba(0,0,0,0.55); }
.pp-wgk-fader-slot { position: absolute; left: 50%; top: 12px; bottom: 12px; width: 5px; margin-left: -2.5px; border-radius: 3px; background: #06080c; box-shadow: inset 0 1px 3px rgba(0,0,0,0.9), 0 1px 0 rgba(255,255,255,0.08); overflow: hidden; }
.pp-wgk-fader-fill { position: absolute; left: 0; right: 0; bottom: 0; height: 50%; border-radius: 3px; background: linear-gradient(0deg, var(--wgk-accent), color-mix(in srgb, var(--wgk-accent) 38%, #0b1220)); box-shadow: 0 0 10px var(--wgk-accent); opacity: 0.85; }
.pp-wgk-fader-ticks { position: absolute; inset: 10px 4px; pointer-events: none; background: repeating-linear-gradient(0deg, transparent 0 14px, var(--wgk-line) 14px 15px); opacity: 0.55; }
.pp-wgk-fader-thumb { position: absolute; left: 50%; width: 36px; height: 22px; margin-left: -18px; margin-bottom: -11px; bottom: 50%; border-radius: 6px; border: 1px solid rgba(255,255,255,0.28); background: linear-gradient(180deg, #f0f3f7 0%, #a9b1bc 38%, #4d5663 46%, #2a3039 62%, #6a7480 100%); box-shadow: 0 3px 7px rgba(0,0,0,0.55), inset 0 1px 0 rgba(255,255,255,0.65); pointer-events: none; }
.pp-wgk-fader-thumb::after { content: ""; position: absolute; left: 7px; right: 7px; top: 10px; height: 2px; border-radius: 1px; background: var(--wgk-accent); box-shadow: 0 0 7px var(--wgk-accent); }
.pp-wgk-fader-value { max-width: 100%; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; padding: 1px 5px; border-radius: 4px; background: var(--wgk-value-bg); color: var(--wgk-accent); font-family: "JetBrains Mono", ui-monospace, monospace; font-size: 8.5px; font-weight: 700; line-height: 1.4; text-align: center; }
.pp-wgk-switch { display: flex; flex-direction: column; gap: 4px; min-width: 0; }
.pp-wgk-switch-label { font-size: 8px; font-weight: 700; letter-spacing: 0.15em; text-transform: uppercase; color: var(--wgk-ink-soft); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.pp-wgk-switch-btn { display: flex; align-items: center; justify-content: space-between; gap: 7px; width: 100%; min-width: 0; min-height: 38px; padding: 5px 8px; border-radius: 9px; border: 1px solid var(--wgk-line); background: linear-gradient(180deg, rgba(255,255,255,0.07), rgba(0,0,0,0.24)); color: var(--wgk-ink); font-family: inherit; cursor: pointer; touch-action: manipulation; box-shadow: inset 0 1px 0 rgba(255,255,255,0.12), 0 2px 4px rgba(0,0,0,0.28); }
.pp-wgk-switch-btn:focus-visible { outline: 2px solid var(--wgk-accent); outline-offset: 2px; }
.pp-wgk-switch-rail { position: relative; flex: none; width: 40px; height: 21px; border-radius: 999px; background: linear-gradient(180deg, #10141b, #262d38); box-shadow: inset 0 2px 4px rgba(0,0,0,0.7), 0 1px 0 rgba(255,255,255,0.12); transition: background 140ms ease, box-shadow 140ms ease; }
.pp-wgk-switch-knob { position: absolute; top: 2px; left: 2px; width: 17px; height: 17px; border-radius: 50%; background: radial-gradient(circle at 35% 30%, #ffffff, #b6bdc8 55%, #535c69); box-shadow: 0 2px 4px rgba(0,0,0,0.55), inset 0 1px 0 rgba(255,255,255,0.8); transition: transform 140ms ease; }
.pp-wgk-switch-btn[aria-checked="true"] .pp-wgk-switch-knob { transform: translateX(19px); }
.pp-wgk-switch-btn[aria-checked="true"] .pp-wgk-switch-rail { background: color-mix(in srgb, var(--wgk-accent) 55%, #0a1320); box-shadow: inset 0 2px 4px rgba(0,0,0,0.45), 0 0 9px color-mix(in srgb, var(--wgk-accent) 48%, transparent); }
.pp-wgk-switch-text { flex: 1 1 auto; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; text-align: right; font-size: 8.5px; font-weight: 700; letter-spacing: 0.1em; text-transform: uppercase; color: var(--wgk-ink); }
.pp-wgk-btns { display: grid; grid-template-columns: repeat(var(--wgk-btn-cols, 2), minmax(0, 1fr)); gap: 4px; min-width: 0; }
.pp-wgk-btn { min-width: 0; min-height: 34px; padding: 0 4px; border-radius: 8px; border: 1px solid var(--wgk-line); background: linear-gradient(180deg, rgba(255,255,255,0.07), rgba(0,0,0,0.2)); color: var(--wgk-ink-soft); font-family: inherit; font-size: 9px; font-weight: 700; letter-spacing: 0.04em; cursor: pointer; touch-action: manipulation; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; box-shadow: inset 0 1px 0 rgba(255,255,255,0.09), 0 2px 4px rgba(0,0,0,0.24); }
.pp-wgk-btn:focus-visible { outline: 2px solid var(--wgk-accent); outline-offset: 1px; }
.pp-wgk-btns--pill .pp-wgk-btn { border-radius: 999px; }
.pp-wgk-btns--key .pp-wgk-btn { min-height: 31px; border-radius: 6px; font-family: "JetBrains Mono", ui-monospace, monospace; }
.pp-wgk-btns--push .pp-wgk-btn { min-height: 41px; border-radius: 5px; padding: 0 2px; font-family: "JetBrains Mono", ui-monospace, monospace; font-size: 9.5px; letter-spacing: 0.02em; border-color: rgba(255,255,255,0.16); background: linear-gradient(180deg, #3a3f47 0%, #1c2026 45%, #0d0f12 100%); box-shadow: inset 0 1px 0 rgba(255,255,255,0.22), 0 3px 5px rgba(0,0,0,0.55); }
.pp-wgk-btns--push .pp-wgk-btn[aria-pressed="true"] { background: linear-gradient(180deg, color-mix(in srgb, var(--wgk-accent) 72%, #fff 8%), color-mix(in srgb, var(--wgk-accent) 52%, #000 25%)); border-color: var(--wgk-accent); color: #061018; box-shadow: inset 0 1px 0 rgba(255,255,255,0.55), 0 0 12px color-mix(in srgb, var(--wgk-accent) 55%, transparent); }
.pp-wgk-btns--push .pp-wgk-btn[aria-pressed="true"] span { color: #061018; }
.pp-wgk-ledmeter { display: inline-flex; flex-direction: column; align-items: center; gap: 4px; min-width: 0; }
.pp-wgk-ledmeter-label { font-size: 7.5px; font-weight: 700; letter-spacing: 0.14em; text-transform: uppercase; color: var(--wgk-ink-soft); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; max-width: 100%; }
.pp-wgk-ledmeter-track { display: flex; gap: 2px; padding: 3px; border-radius: 5px; border: 1px solid var(--wgk-line); background: rgba(0,0,0,0.46); box-shadow: inset 0 2px 5px rgba(0,0,0,0.7); }
.pp-wgk-ledmeter--vertical .pp-wgk-ledmeter-track { flex-direction: column-reverse; width: var(--wgk-led-w, 18px); }
.pp-wgk-ledmeter--vertical .pp-wgk-led { width: 100%; height: 4px; border-radius: 1px; }
.pp-wgk-ledmeter--horizontal .pp-wgk-ledmeter-track { flex-direction: row; height: var(--wgk-led-h, 14px); }
.pp-wgk-ledmeter--horizontal .pp-wgk-led { flex: 1 1 0; min-width: 2px; height: 100%; border-radius: 1px; }
`;
var CAP_STOPS = {
  obsidian: ["#556174", "#1c232d", "#06090d"],
  black: ["#3a3f47", "#171a1f", "#040506"],
  bakelite: ["#6a4934", "#2c1a10", "#0c0704"],
  aluminum: ["#ffffff", "#cdd2d8", "#767e88"],
  red: ["#ffb0a1", "#b72820", "#490b08"],
  blue: ["#a8ddff", "#2063b6", "#081d3f"],
  green: ["#a5f4b8", "#1e8a49", "#073318"],
  navy: ["#6a82b1", "#152646", "#060c19"],
  cream: ["#fff9ea", "#ddcba8", "#7e6e55"]
};
function polar(cx, cy, radius, deg) {
  const rad = (deg - 90) * Math.PI / 180;
  return { x: cx + Math.cos(rad) * radius, y: cy + Math.sin(rad) * radius };
}
function arcPath(cx, cy, radius, startDeg, endDeg) {
  const start = polar(cx, cy, radius, startDeg);
  const end = polar(cx, cy, radius, endDeg);
  const large = Math.abs(endDeg - startDeg) > 180 ? 1 : 0;
  return `M ${start.x.toFixed(2)} ${start.y.toFixed(2)} A ${radius} ${radius} 0 ${large} 1 ${end.x.toFixed(2)} ${end.y.toFixed(2)}`;
}
function makeKnobSvg(cap, accent, pointerColor, uid) {
  const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  svg.setAttribute("viewBox", "0 0 100 100");
  svg.setAttribute("class", "pp-wgk-knob-svg");
  svg.setAttribute("aria-hidden", "true");
  const stops = CAP_STOPS[cap] || CAP_STOPS.obsidian;
  const ticks = [];
  for (let i = 0; i <= 12; i++) {
    const deg = -135 + 270 * i / 12;
    const major = i % 2 === 0;
    const p0 = polar(50, 50, major ? 45.5 : 46.2, deg);
    const p1 = polar(50, 50, major ? 49 : 48.2, deg);
    ticks.push(`<line x1="${p0.x.toFixed(2)}" y1="${p0.y.toFixed(2)}" x2="${p1.x.toFixed(2)}" y2="${p1.y.toFixed(2)}" stroke="rgba(160,175,195,${major ? 0.42 : 0.22})" stroke-width="${major ? 1.5 : 1}" stroke-linecap="round"/>`);
  }
  svg.innerHTML = `
    <defs>
      <radialGradient id="wgk-body-${uid}" cx="34%" cy="28%" r="78%">
        <stop offset="0%" stop-color="${stops[0]}"/>
        <stop offset="46%" stop-color="${stops[1]}"/>
        <stop offset="100%" stop-color="${stops[2]}"/>
      </radialGradient>
      <filter id="wgk-glow-${uid}" x="-60%" y="-60%" width="220%" height="220%">
        <feGaussianBlur stdDeviation="2.3" result="blur"/>
        <feMerge><feMergeNode in="blur"/><feMergeNode in="SourceGraphic"/></feMerge>
      </filter>
    </defs>
    <circle cx="50" cy="50" r="41.5" fill="rgba(0,0,0,0.2)"/>
    <g>${ticks.join("")}</g>
    <path d="${arcPath(50, 50, 41.5, -135, 135)}" fill="none" stroke="rgba(140,155,175,0.24)" stroke-width="4" stroke-linecap="round"/>
    <path class="pp-wgk-knob-arc-glow" d="" fill="none" stroke="${accent}" stroke-width="5.2" stroke-linecap="round" filter="url(#wgk-glow-${uid})" opacity="0.72"/>
    <path class="pp-wgk-knob-arc" d="" fill="none" stroke="${accent}" stroke-width="2.8" stroke-linecap="round"/>
    <circle cx="50" cy="50" r="29" fill="rgba(0,0,0,0.45)"/>
    <circle cx="50" cy="50" r="27.5" fill="url(#wgk-body-${uid})" stroke="rgba(0,0,0,0.6)" stroke-width="1.2"/>
    <circle cx="50" cy="50" r="27.5" fill="none" stroke="rgba(255,255,255,0.24)" stroke-width="0.9"/>
    <circle cx="50" cy="50" r="20.5" fill="none" stroke="rgba(255,255,255,0.13)" stroke-width="0.8"/>
    <g class="pp-wgk-knob-pointer" transform="rotate(-135 50 50)">
      <line x1="50" y1="25.5" x2="50" y2="36.5" stroke="${pointerColor}" stroke-width="3.2" stroke-linecap="round"/>
      <circle cx="50" cy="24.2" r="2.2" fill="${accent}"/>
    </g>
  `;
  return svg;
}
function createFaceplate(options) {
  ensureGuiStyles("pp-wgk-base", BASE_CSS);
  const root = document.createElement("div");
  root.className = `pp-wgk pp-wgk--${options.variant || "obsidian"}${options.borderless ? " pp-wgk--borderless" : ""}`;
  if (options.accent) root.style.setProperty("--wgk-accent", options.accent);
  if (options.screws !== false && !options.borderless) {
    for (const corner of ["tl", "tr", "bl", "br"]) {
      const screw = document.createElement("span");
      screw.className = `pp-wgk-screw pp-wgk-screw--${corner}`;
      root.appendChild(screw);
    }
  }
  const header = document.createElement("div");
  header.className = "pp-wgk-head";
  const titleWrap = document.createElement("div");
  titleWrap.className = "pp-wgk-title-wrap";
  if (options.title) {
    const kicker = document.createElement("span");
    kicker.className = "pp-wgk-kicker";
    kicker.textContent = options.brand || "PocketProd \xB7 WAM 2.0";
    titleWrap.appendChild(kicker);
  }
  const titleEl = document.createElement("span");
  titleEl.className = "pp-wgk-title";
  const dot = document.createElement("span");
  dot.className = "pp-wgk-title-dot";
  const titleText = document.createElement("span");
  titleText.textContent = options.title;
  titleText.style.minWidth = "0";
  titleText.style.overflow = "hidden";
  titleText.style.textOverflow = "ellipsis";
  titleEl.append(dot, titleText);
  titleWrap.appendChild(titleEl);
  header.appendChild(titleWrap);
  if (options.subtitle) {
    const subtitle = centeredText(options.subtitle);
    subtitle.className = "pp-wgk-subtitle";
    header.appendChild(subtitle);
  }
  root.appendChild(header);
  let taglineEl = null;
  if (options.tagline) {
    taglineEl = document.createElement("div");
    taglineEl.className = "pp-wgk-tagline";
    taglineEl.textContent = options.tagline;
    root.appendChild(taglineEl);
  }
  const body = document.createElement("div");
  body.className = "pp-wgk-body";
  root.appendChild(body);
  return { root, body, header, titleEl, taglineEl };
}
function createGrid(columns = 2, options = {}) {
  ensureGuiStyles("pp-wgk-base", BASE_CSS);
  const grid = document.createElement("div");
  grid.className = "pp-wgk-grid";
  grid.style.setProperty("--wgk-cols", String(columns));
  if (options.gap) grid.style.setProperty("--wgk-gap", options.gap);
  if (options.narrowCols) {
    grid.dataset.narrow = "true";
    grid.style.setProperty("--wgk-narrow", String(options.narrowCols));
  }
  return grid;
}
function createSectionTitle(text) {
  ensureGuiStyles("pp-wgk-base", BASE_CSS);
  const el = document.createElement("div");
  el.className = "pp-wgk-section";
  el.textContent = text;
  return el;
}
function createPanel(className = "") {
  ensureGuiStyles("pp-wgk-base", BASE_CSS);
  const el = document.createElement("div");
  el.className = `pp-wgk-panel${className ? ` ${className}` : ""}`;
  return el;
}
var knobUid = 0;
function createKnob(node, rawInfo, initialValue, options = {}) {
  ensureGuiStyles("pp-wgk-base", BASE_CSS);
  knobUid += 1;
  const info = {
    ...rawInfo || {},
    id: rawInfo && typeof rawInfo.id === "string" && rawInfo.id || `param-${knobUid}`,
    minValue: Number.isFinite(rawInfo?.minValue) ? rawInfo?.minValue : 0,
    maxValue: Number.isFinite(rawInfo?.maxValue) ? rawInfo?.maxValue : 1,
    defaultValue: Number.isFinite(rawInfo?.defaultValue) ? rawInfo?.defaultValue : 0
  };
  if (options.label) info.label = options.label;
  if (options.format) info.format = options.format;
  const accent = options.accent || "#22d3ee";
  const size = options.size || 70;
  const cap = options.cap || "obsidian";
  const pointerColor = options.pointerColor || (cap === "aluminum" || cap === "cream" ? "#1b2028" : "#f1f5fb");
  const label = info.label || info.id;
  const wrap = document.createElement("div");
  wrap.className = "pp-wgk-knob";
  wrap.style.setProperty("--wgk-knob-size", `${size}px`);
  wrap.style.setProperty("--wgk-accent", accent);
  if (options.showLabel !== false) {
    const labelEl = centeredText(label.toUpperCase());
    labelEl.className = "pp-wgk-knob-label";
    labelEl.title = label;
    wrap.appendChild(labelEl);
  }
  const stage = document.createElement("div");
  stage.className = "pp-wgk-knob-stage";
  stage.tabIndex = 0;
  stage.setAttribute("role", "slider");
  stage.setAttribute("aria-label", label);
  const svg = makeKnobSvg(cap, accent, pointerColor, knobUid);
  stage.appendChild(svg);
  wrap.appendChild(stage);
  let valueEl = null;
  if (options.showValue !== false) {
    valueEl = centeredText("");
    valueEl.className = "pp-wgk-knob-value";
    wrap.appendChild(valueEl);
  }
  const arcEl = svg.querySelector(".pp-wgk-knob-arc");
  const glowEl = svg.querySelector(".pp-wgk-knob-arc-glow");
  const pointerEl = svg.querySelector(".pp-wgk-knob-pointer");
  const min = Number(info.minValue);
  const max = Number(info.maxValue);
  const def = Number(info.defaultValue);
  let value = denormalizeParam(info, normalizeParam(info, Number.isFinite(initialValue) ? initialValue : def));
  const paint = () => {
    const norm = normalizeParam(info, value);
    const angle = -135 + norm * 270;
    if (arcEl && glowEl) {
      if (norm > 4e-3) {
        const d = arcPath(50, 50, 41.5, -135, angle);
        arcEl.setAttribute("d", d);
        glowEl.setAttribute("d", d);
        arcEl.style.opacity = "1";
        glowEl.style.opacity = "0.7";
      } else {
        arcEl.setAttribute("d", "");
        glowEl.setAttribute("d", "");
      }
    }
    if (pointerEl) pointerEl.setAttribute("transform", `rotate(${angle.toFixed(2)} 50 50)`);
    if (valueEl) valueEl.textContent = formatParam(info, value);
    stage.setAttribute("aria-valuemin", String(min));
    stage.setAttribute("aria-valuemax", String(max));
    stage.setAttribute("aria-valuenow", String(value));
    stage.setAttribute("aria-valuetext", formatParam(info, value));
  };
  const setValue = (next, write = false) => {
    if (!Number.isFinite(next)) return;
    const quant = denormalizeParam(info, normalizeParam(info, next));
    if (!write && Math.abs(quant - value) < 1e-12) {
      paint();
      return;
    }
    value = quant;
    paint();
    if (write) {
      if (options.onInput) options.onInput(value);
      else sendParameter(node, info.id, value);
    }
  };
  const changeNorm = (norm, write = false) => setValue(denormalizeParam(info, clamp01(norm)), write);
  let drag = null;
  stage.addEventListener("pointerdown", (event) => {
    if (event.button !== void 0 && event.button !== 0) return;
    drag = { pointerId: event.pointerId, startY: event.clientY, startNorm: normalizeParam(info, value) };
    try {
      stage.setPointerCapture(event.pointerId);
    } catch {
    }
    stage.style.cursor = "grabbing";
    stage.focus({ preventScroll: true });
    event.preventDefault();
  });
  stage.addEventListener("pointermove", (event) => {
    if (!drag || drag.pointerId !== event.pointerId) return;
    const range = event.shiftKey ? 480 : 150;
    changeNorm(drag.startNorm + (drag.startY - event.clientY) / range, true);
  });
  const endDrag = (event) => {
    if (!drag || event && drag.pointerId !== event.pointerId) return;
    drag = null;
    stage.style.cursor = "ns-resize";
  };
  stage.addEventListener("pointerup", endDrag);
  stage.addEventListener("pointercancel", endDrag);
  stage.addEventListener("lostpointercapture", endDrag);
  stage.addEventListener(
    "wheel",
    (event) => {
      event.preventDefault();
      const norm = normalizeParam(info, value);
      const delta = (event.deltaY < 0 ? 1 : -1) * (event.shiftKey ? 8e-3 : 0.025);
      changeNorm(norm + delta, true);
    },
    { passive: false }
  );
  stage.addEventListener("dblclick", () => setValue(def, true));
  stage.addEventListener("keydown", (event) => {
    let norm = normalizeParam(info, value);
    if (event.key === "ArrowUp" || event.key === "ArrowRight") norm += event.shiftKey ? 0.1 : 0.02;
    else if (event.key === "ArrowDown" || event.key === "ArrowLeft") norm -= event.shiftKey ? 0.1 : 0.02;
    else if (event.key === "PageUp") norm += 0.1;
    else if (event.key === "PageDown") norm -= 0.1;
    else if (event.key === "Home") norm = 0;
    else if (event.key === "End") norm = 1;
    else return;
    event.preventDefault();
    changeNorm(norm, true);
  });
  paint();
  return {
    el: wrap,
    info,
    getValue: () => value,
    setValue,
    setFromCode: (next) => {
      if (!Number.isFinite(next)) return;
      value = denormalizeParam(info, normalizeParam(info, next));
      paint();
    }
  };
}
function createButtonRow(labels, initialIndex, options = {}) {
  ensureGuiStyles("pp-wgk-base", BASE_CSS);
  const accent = options.accent || "#22d3ee";
  const row = document.createElement("div");
  row.className = `pp-wgk-btns pp-wgk-btns--${options.variant || "segment"}`;
  row.style.setProperty("--wgk-accent", accent);
  const columns = Math.max(1, options.columns || labels.length || 1);
  row.style.setProperty("--wgk-btn-cols", String(columns));
  if (options.ariaLabel) row.setAttribute("role", "group");
  if (options.ariaLabel) row.setAttribute("aria-label", options.ariaLabel);
  const buttons = [];
  let index = clamp(Math.round(initialIndex), 0, Math.max(0, labels.length - 1));
  const paint = () => {
    buttons.forEach((btn, i) => {
      const on = i === index;
      btn.setAttribute("aria-pressed", String(on));
      btn.style.borderColor = on ? accent : "";
      btn.style.background = on ? options.variant === "push" ? "" : `color-mix(in srgb, ${accent} 24%, rgba(12,16,22,0.78))` : "";
      btn.style.color = on ? options.variant === "push" ? "" : "#ffffff" : "";
      btn.style.boxShadow = on && options.variant !== "push" ? `0 0 12px color-mix(in srgb, ${accent} 36%, transparent), inset 0 1px 0 rgba(255,255,255,0.22)` : "";
    });
  };
  labels.forEach((label, i) => {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "pp-wgk-btn";
    btn.title = label;
    btn.setAttribute("aria-label", label);
    const span = centeredText(label);
    span.style.display = "block";
    span.style.overflow = "hidden";
    span.style.textOverflow = "ellipsis";
    span.style.whiteSpace = "nowrap";
    btn.appendChild(span);
    btn.addEventListener("click", () => {
      if (index === i) return;
      index = i;
      paint();
      if (options.onChange) options.onChange(index);
    });
    buttons.push(btn);
    row.appendChild(btn);
  });
  paint();
  return {
    el: row,
    getIndex: () => index,
    setIndex: (next) => {
      index = clamp(Math.round(next), 0, Math.max(0, labels.length - 1));
      paint();
    }
  };
}

// plugins-src/planterra-tune-gui.js
var ACCENT = "#fb923c";
var BLUE = "#38bdf8";
var NOTE_NAMES = ["C", "C#", "D", "D#", "E", "F", "F#", "G", "G#", "A", "A#", "B"];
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
    if (!infos.get(id)) return;
    Promise.resolve(node.setParameterValues({ [id]: { id, value, normalized: false } })).catch(() => void 0);
  };
  let keyIndex = Math.round(initial("key"));
  let scaleIndex = Math.round(initial("scale"));
  let trackIndex = Math.round(initial("tracking"));
  const SCALE_CHOICES = ["Chromatic", "Major", "Minor", "Pentatonic"];
  const TRACK_CHOICES = ["Classic", "Modern"];
  ensureGuiStyles("pp-planterra-gui-css", `
      .pp-pl-navy { --wgk-ink:#e8f1ff; --wgk-ink-soft:#9fb4d4; --wgk-line:rgba(56,189,248,0.25); --wgk-inset:rgba(0,0,0,0.28); --wgk-value-bg:rgba(2,7,16,0.8); }
      .pp-pl-display { display:flex; flex-direction:column; gap:8px; min-width:0; padding:9px; border-radius:12px; }
      .pp-pl-digits { display:grid; grid-template-columns:repeat(3,minmax(0,1fr)); gap:5px; min-width:0; }
      .pp-pl-digit { display:flex; flex-direction:column; gap:2px; min-width:0; padding:5px 6px 6px; border-radius:7px; border:1px solid rgba(56,189,248,0.22); background:linear-gradient(180deg, rgba(4,12,24,0.95), rgba(2,6,13,0.98)); box-shadow:inset 0 2px 6px rgba(0,0,0,0.7), 0 1px 0 rgba(255,255,255,0.07); overflow:hidden; }
      .pp-pl-digit-label { font-size:7px; font-weight:700; letter-spacing:0.18em; color:#6f8cae; text-transform:uppercase; white-space:nowrap; overflow:hidden; text-overflow:ellipsis; }
      .pp-pl-digit-value { font-family:"JetBrains Mono",ui-monospace,monospace; font-size:17px; font-weight:700; letter-spacing:0.04em; line-height:1.15; color:#fdba74; text-shadow:0 0 10px rgba(251,146,60,0.55); white-space:nowrap; overflow:hidden; text-overflow:ellipsis; }
      .pp-pl-digit--blue .pp-pl-digit-value { color:#7dd3fc; text-shadow:0 0 10px rgba(56,189,248,0.6); }
      .pp-pl-live { display:flex; flex-wrap:wrap; align-items:center; justify-content:space-between; gap:3px 8px; min-width:0; padding:4px 6px; border-radius:7px; border:1px solid rgba(56,189,248,0.14); background:rgba(2,8,18,0.55); font-family:"JetBrains Mono",ui-monospace,monospace; font-size:8.5px; font-weight:700; }
      .pp-pl-live-left { display:flex; flex-wrap:wrap; align-items:center; gap:3px 6px; min-width:0; }
      .pp-pl-live-label { font-size:7px; letter-spacing:0.14em; color:#6f8cae; }
      .pp-pl-det { color:#7dd3fc; text-shadow:0 0 8px rgba(56,189,248,0.55); }
      .pp-pl-tgt { color:#fdba74; text-shadow:0 0 8px rgba(251,146,60,0.55); }
      .pp-pl-live-arrow { color:#5f7796; }
      .pp-pl-leds { display:flex; flex-wrap:wrap; align-items:center; gap:4px 7px; }
      .pp-pl-led { display:inline-flex; align-items:center; gap:3px; font-size:7px; letter-spacing:0.1em; color:#86a0bf; }
      .pp-pl-led i { display:inline-block; width:7px; height:7px; border-radius:50%; background:#1e3a52; box-shadow:inset 0 1px 2px rgba(0,0,0,0.7); }
      .pp-pl-led.is-voice i { background:#38bdf8; box-shadow:0 0 8px #38bdf8; }
      .pp-pl-led.is-tune i { background:#fb923c; box-shadow:0 0 8px #fb923c; }
      .pp-pl-graph { display:block; width:100%; height:auto; border-radius:8px; border:1px solid rgba(56,189,248,0.22); background:#081326; box-shadow:inset 0 2px 8px rgba(0,0,0,0.7); }
      .pp-pl-choice-grid { display:grid; grid-template-columns:minmax(0,1fr) minmax(0,1fr); gap:8px; min-width:0; }
      .pp-pl-mini-label { margin-bottom:3px; font-size:8px; font-weight:700; letter-spacing:0.15em; text-transform:uppercase; color:#9fb4d4; white-space:nowrap; overflow:hidden; text-overflow:ellipsis; }
      @media (max-width: 330px) { .pp-pl-choice-grid { grid-template-columns:minmax(0,1fr); } .pp-pl-digits { grid-template-columns:repeat(3,minmax(0,1fr)); } }
    `);
  const face = createFaceplate({
    title: "Planterra Tune",
    subtitle: "CLASSIC HARD TUNE",
    tagline: "Instant scale snap with amber target tracking, blue voice tracking and tactile metallic controls.",
    variant: "silver",
    accent: ACCENT
  });
  const root = face.root;
  root.style.minWidth = "0";
  const display = createPanel("pp-wgk-panel--navy pp-pl-navy pp-pl-display");
  const digits = document.createElement("div");
  digits.className = "pp-pl-digits";
  const digitKey = document.createElement("div");
  digitKey.className = "pp-pl-digit";
  const digitKeyLabel = document.createElement("span");
  digitKeyLabel.className = "pp-pl-digit-label";
  digitKeyLabel.textContent = "KEY";
  const digitKeyValue = document.createElement("span");
  digitKeyValue.className = "pp-pl-digit-value";
  digitKey.append(digitKeyLabel, digitKeyValue);
  const digitScale = document.createElement("div");
  digitScale.className = "pp-pl-digit pp-pl-digit--blue";
  const digitScaleLabel = document.createElement("span");
  digitScaleLabel.className = "pp-pl-digit-label";
  digitScaleLabel.textContent = "SCALE";
  const digitScaleValue = document.createElement("span");
  digitScaleValue.className = "pp-pl-digit-value";
  digitScale.append(digitScaleLabel, digitScaleValue);
  const digitTrack = document.createElement("div");
  digitTrack.className = "pp-pl-digit";
  const digitTrackLabel = document.createElement("span");
  digitTrackLabel.className = "pp-pl-digit-label";
  digitTrackLabel.textContent = "TRACK";
  const digitTrackValue = document.createElement("span");
  digitTrackValue.className = "pp-pl-digit-value";
  digitTrack.append(digitTrackLabel, digitTrackValue);
  digits.append(digitKey, digitScale, digitTrack);
  const live = document.createElement("div");
  live.className = "pp-pl-live";
  const liveLeft = document.createElement("div");
  liveLeft.className = "pp-pl-live-left";
  const detLabel = document.createElement("span");
  detLabel.className = "pp-pl-live-label";
  detLabel.textContent = "DETECTED";
  const detEl = document.createElement("span");
  detEl.className = "pp-pl-det";
  detEl.textContent = "--";
  const arrowEl = document.createElement("span");
  arrowEl.className = "pp-pl-live-arrow";
  arrowEl.textContent = "\u203A";
  const tgtLabel = document.createElement("span");
  tgtLabel.className = "pp-pl-live-label";
  tgtLabel.textContent = "TARGET";
  const tgtEl = document.createElement("span");
  tgtEl.className = "pp-pl-tgt";
  tgtEl.textContent = "--";
  liveLeft.append(detLabel, detEl, arrowEl, tgtLabel, tgtEl);
  const leds = document.createElement("div");
  leds.className = "pp-pl-leds";
  const voiceLed = document.createElement("span");
  voiceLed.className = "pp-pl-led";
  const voiceDot = document.createElement("i");
  const voiceText = document.createElement("span");
  voiceText.textContent = "VOICE";
  voiceLed.append(voiceDot, voiceText);
  const tuneLed = document.createElement("span");
  tuneLed.className = "pp-pl-led";
  const tuneDot = document.createElement("i");
  const tuneText = document.createElement("span");
  tuneText.textContent = "IN TUNE";
  tuneLed.append(tuneDot, tuneText);
  leds.append(voiceLed, tuneLed);
  live.append(liveLeft, leds);
  const canvas = document.createElement("canvas");
  canvas.width = 560;
  canvas.height = 190;
  canvas.className = "pp-pl-graph";
  canvas.setAttribute("aria-label", "LED pitch tracking graph with amber target and blue detected traces");
  display.append(digits, live, canvas);
  face.body.appendChild(display);
  const paintDigits = () => {
    digitKeyValue.textContent = NOTE_NAMES[(keyIndex % 12 + 12) % 12];
    digitScaleValue.textContent = (SCALE_CHOICES[scaleIndex] || SCALE_CHOICES[0]).toUpperCase();
    digitTrackValue.textContent = (TRACK_CHOICES[trackIndex] || TRACK_CHOICES[0]).toUpperCase();
  };
  const choiceGrid = document.createElement("div");
  choiceGrid.className = "pp-pl-navy pp-pl-choice-grid";
  choiceGrid.style.padding = "8px";
  choiceGrid.style.borderRadius = "12px";
  choiceGrid.style.background = "linear-gradient(180deg, #142238, #071120)";
  choiceGrid.style.border = "1px solid rgba(56,189,248,0.25)";
  const keyWrap = document.createElement("div");
  keyWrap.style.gridColumn = "1 / -1";
  keyWrap.style.minWidth = "0";
  const keyLabel = document.createElement("div");
  keyLabel.className = "pp-pl-mini-label";
  keyLabel.textContent = "KEY";
  const keyButtons = createButtonRow(NOTE_NAMES, keyIndex, {
    variant: "key",
    columns: 6,
    accent: ACCENT,
    ariaLabel: "Key",
    onChange: (index) => {
      keyIndex = index;
      send("key", keyIndex);
      paintDigits();
    }
  });
  keyWrap.append(keyLabel, keyButtons.el);
  const scaleWrap = document.createElement("div");
  scaleWrap.style.minWidth = "0";
  const scaleLabel = document.createElement("div");
  scaleLabel.className = "pp-pl-mini-label";
  scaleLabel.textContent = "SCALE";
  const scaleButtons = createButtonRow(SCALE_CHOICES, scaleIndex, {
    variant: "pill",
    columns: 2,
    accent: ACCENT,
    ariaLabel: "Scale",
    onChange: (index) => {
      scaleIndex = index;
      send("scale", index);
      paintDigits();
    }
  });
  scaleWrap.append(scaleLabel, scaleButtons.el);
  const trackWrap = document.createElement("div");
  trackWrap.style.minWidth = "0";
  const trackLabel = document.createElement("div");
  trackLabel.className = "pp-pl-mini-label";
  trackLabel.textContent = "TRACKING";
  const trackButtons = createButtonRow(TRACK_CHOICES, trackIndex, {
    variant: "pill",
    columns: 1,
    accent: BLUE,
    ariaLabel: "Tracking",
    onChange: (index) => {
      trackIndex = index;
      send("tracking", index);
      paintDigits();
    }
  });
  trackWrap.append(trackLabel, trackButtons.el);
  choiceGrid.append(keyWrap, scaleWrap, trackWrap);
  face.body.appendChild(choiceGrid);
  face.body.appendChild(createSectionTitle("Tactile Controls"));
  const grid = createGrid(2, { narrowCols: 1, gap: "12px 8px" });
  const controls = /* @__PURE__ */ new Map();
  const addKnob = (id, options) => {
    const info = infos.get(id);
    if (!info) return;
    const knob = createKnob(node, info, initial(id), { size: 82, cap: "aluminum", pointerColor: "#1c2533", ...options });
    controls.set(id, knob);
    grid.appendChild(knob.el);
  };
  addKnob("retune", { accent: ACCENT, format: (v) => v < 0.5 ? "Hard \xB7 0 ms" : `${Math.round(v)} ms` });
  addKnob("flexTune", { accent: BLUE, format: (v) => `${Math.round(v * 100)}%` });
  addKnob("vibrato", { accent: BLUE, format: (v) => `${Math.round(v * 100)}%` });
  addKnob("throat", { accent: ACCENT, format: (v) => `${v >= 0 ? "+" : ""}${v.toFixed(1)} st` });
  face.body.appendChild(grid);
  paintDigits();
  const onAutomation = (event) => {
    const data = event && event.detail && event.detail.data;
    if (!data || !data.id) return;
    const info = infos.get(data.id);
    if (!info) return;
    let value = Number(data.value);
    if (!Number.isFinite(value)) return;
    if (data.normalized) value = info.minValue + value * (info.maxValue - info.minValue);
    const control = controls.get(data.id);
    if (control) {
      control.setFromCode(value);
      return;
    }
    if (data.id === "key") {
      keyIndex = (Math.round(value) % 12 + 12) % 12;
      keyButtons.setIndex(keyIndex);
      paintDigits();
    } else if (data.id === "scale") {
      scaleIndex = Math.max(0, Math.min(3, Math.round(value)));
      scaleButtons.setIndex(scaleIndex);
      paintDigits();
    } else if (data.id === "tracking") {
      trackIndex = Math.max(0, Math.min(1, Math.round(value)));
      trackButtons.setIndex(trackIndex);
      paintDigits();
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
    voiceLed.classList.toggle("is-voice", active);
    const inTune = active && target > 0 && Math.abs(midi - target) < 0.35;
    tuneLed.classList.toggle("is-tune", inTune);
    if (ctx) {
      const w = canvas.width;
      const h = canvas.height;
      ctx.clearRect(0, 0, w, h);
      const plate = ctx.createLinearGradient(0, 0, 0, h);
      plate.addColorStop(0, "#0b1a31");
      plate.addColorStop(0.5, "#071224");
      plate.addColorStop(1, "#040b18");
      ctx.fillStyle = plate;
      ctx.fillRect(0, 0, w, h);
      ctx.strokeStyle = "rgba(125,211,252,0.035)";
      ctx.lineWidth = 1;
      ctx.beginPath();
      for (let y = 1.5; y < h; y += 3) {
        ctx.moveTo(0, y);
        ctx.lineTo(w, y);
      }
      ctx.stroke();
      const left = 34;
      const right = 12;
      const top = 8;
      const bottom = 9;
      const low = centerMidi - 6.5;
      const high = centerMidi + 6.5;
      const xOf = (i, total2) => left + i / Math.max(1, total2 - 1) * (w - left - right);
      const yOf = (m) => top + (1 - (m - low) / (high - low)) * (h - top - bottom);
      ctx.font = '700 9px "JetBrains Mono", ui-monospace, monospace';
      ctx.textBaseline = "middle";
      for (let m = Math.ceil(low); m <= Math.floor(high); m++) {
        const y = Math.round(yOf(m)) + 0.5;
        const inScale = isScaleNote(m);
        ctx.strokeStyle = inScale ? "rgba(251,146,60,0.16)" : "rgba(148,163,184,0.07)";
        ctx.beginPath();
        ctx.moveTo(left, y);
        ctx.lineTo(w - right, y);
        ctx.stroke();
        const isC = (m % 12 + 12) % 12 === 0;
        if (inScale && (isC || m === Math.round(centerMidi))) {
          ctx.fillStyle = isC ? "rgba(203,213,225,0.85)" : "rgba(253,186,116,0.9)";
          ctx.fillText(noteName(m), 4, y);
        }
      }
      for (let i = 0; i <= 8; i++) {
        const x = left + (w - left - right) * i / 8;
        ctx.strokeStyle = "rgba(56,189,248,0.055)";
        ctx.beginPath();
        ctx.moveTo(x, top);
        ctx.lineTo(x, h - bottom);
        ctx.stroke();
      }
      const total = history.length;
      ctx.save();
      ctx.beginPath();
      ctx.rect(left, 0, w - left - right, h);
      ctx.clip();
      ctx.strokeStyle = "#fb923c";
      ctx.fillStyle = "#fb923c";
      ctx.lineWidth = 2;
      ctx.shadowColor = "#fb923c";
      ctx.shadowBlur = 10;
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
      ctx.shadowBlur = 0;
      for (let i = 0; i < total; i += 2) {
        const point = history[i];
        if (!point.active || point.target <= 0) continue;
        const y = Math.max(top + 2, Math.min(h - bottom - 2, yOf(point.target)));
        ctx.fillStyle = "#fdba74";
        ctx.beginPath();
        ctx.arc(xOf(i, total), y, 1.7, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.strokeStyle = "#38bdf8";
      ctx.lineWidth = 2;
      ctx.shadowColor = "#38bdf8";
      ctx.shadowBlur = 10;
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
      ctx.shadowBlur = 0;
      ctx.restore();
      const livePoint = history[total - 1];
      if (livePoint && livePoint.active && livePoint.target > 0) {
        const ty = Math.max(top + 2, Math.min(h - bottom - 2, yOf(livePoint.target)));
        ctx.fillStyle = "#fdba74";
        ctx.shadowColor = "#fb923c";
        ctx.shadowBlur = 12;
        ctx.beginPath();
        ctx.arc(w - right - 2, ty, 3.5, 0, Math.PI * 2);
        ctx.fill();
        if (livePoint.midi > 0) {
          const my = Math.max(top + 2, Math.min(h - bottom - 2, yOf(livePoint.midi)));
          ctx.fillStyle = "#7dd3fc";
          ctx.shadowColor = "#38bdf8";
          ctx.beginPath();
          ctx.arc(w - right - 2, my, 2.7, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.shadowBlur = 0;
      }
      const sheen = ctx.createLinearGradient(0, 0, w * 0.7, h);
      sheen.addColorStop(0, "rgba(255,255,255,0.08)");
      sheen.addColorStop(0.28, "rgba(255,255,255,0.015)");
      sheen.addColorStop(0.5, "rgba(255,255,255,0)");
      ctx.fillStyle = sheen;
      ctx.fillRect(0, 0, w, h);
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
