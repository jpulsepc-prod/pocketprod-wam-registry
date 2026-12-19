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

// plugins-src/sylenth-analog-4-gui.js
async function createGui(plugin) {
  const node = plugin.audioNode;
  const AMBER = "#f59e0b";
  const CYAN = "#38bdf8";
  let infoMap = {};
  let values = {};
  try {
    const [rawInfo, rawValues] = await Promise.all([node.getParameterInfo(), node.getParameterValues(false)]);
    infoMap = rawInfo || {};
    values = rawValues || {};
  } catch (err) {
    console.warn("SylenthAnalog GUI could not read parameters", err);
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
  const fmtHz = (v) => v >= 1e3 ? `${(v / 1e3).toFixed(2)} kHz` : `${Math.round(v)} Hz`;
  const fmtPct = (v) => `${Math.round(v * 100)}%`;
  const fmtMs = (v) => `${Math.round(v * 1e3)} ms`;
  const fmtCt = (v) => `${v >= 0 ? "+" : ""}${Math.round(v)} ct`;
  const fmtPan = (v) => Math.abs(v) < 0.03 ? "C" : v < 0 ? `L${Math.round(-v * 100)}` : `R${Math.round(v * 100)}`;
  const fmtBpm = (v) => `${Math.round(v)} BPM`;
  const plate = createFaceplate({
    title: "Sylenth Analog 4",
    subtitle: "DUAL LAYER VA",
    tagline: "Metallic silver and anthracite dual-layer hardware synth with four oscillators, resonant filters, envelopes and step arp.",
    accent: AMBER,
    variant: "silver",
    screws: true
  });
  const root = plate.root;
  const body = plate.body;
  root.classList.add("pp-sy");
  root.style.background = "repeating-linear-gradient(90deg, rgba(255,255,255,0.34) 0 1px, rgba(0,0,0,0.055) 1px 2px, rgba(255,255,255,0.13) 2px 4px), repeating-linear-gradient(0deg, rgba(255,255,255,0.1) 0 1px, rgba(0,0,0,0.035) 1px 3px), linear-gradient(162deg, #eef1f5 0%, #cdd3dc 24%, #a7aeb9 48%, #7c8490 74%, #545b66 100%)";
  root.style.setProperty("--wgk-ink", "#131923");
  root.style.setProperty("--wgk-ink-soft", "#334155");
  root.style.setProperty("--wgk-line", "rgba(17,24,39,0.3)");
  root.style.setProperty("--wgk-inset", "rgba(17,24,39,0.16)");
  root.style.setProperty("--wgk-value-bg", "rgba(8,11,16,0.86)");
  ensureGuiStyles(
    "pp-sy-style",
    `.pp-sy .pp-wgk-head{align-items:center;}
.pp-sy .pp-wgk-tagline{color:#334155;font-weight:500;}
.pp-sy-lcd{display:flex;flex-direction:column;gap:2px;min-width:0;padding:8px 10px 7px;border-radius:9px;border:1px solid rgba(6,34,27,0.9);background:linear-gradient(165deg, #10261e 0%, #07140f 55%, #0a1d17 100%);box-shadow:inset 0 2px 7px rgba(0,0,0,0.85), inset 0 0 0 1px rgba(125,211,252,0.08), 0 1px 0 rgba(255,255,255,0.55);font-family:"JetBrains Mono",ui-monospace,monospace;}
.pp-sy-lcd-head{display:flex;align-items:center;justify-content:space-between;gap:6px;min-width:0;font-size:7.5px;font-weight:700;letter-spacing:0.12em;color:#67e8f9;text-transform:uppercase;}
.pp-sy-lcd-head span:last-child{color:#86d9a8;flex:none;}
.pp-sy-lcd-main{font-size:14px;font-weight:700;letter-spacing:0.02em;line-height:1.2;color:#fde68a;text-shadow:0 0 10px rgba(251,191,36,0.28);overflow:hidden;text-overflow:ellipsis;white-space:nowrap;}
.pp-sy-lcd-meta{font-size:7.5px;font-weight:600;letter-spacing:0.03em;color:#9fd3b4;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;}
.pp-sy-lcd-wave{display:block;width:100%;height:34px;margin-top:2px;border-radius:4px;background:#040c09;}
.pp-sy-layer-switch{display:flex;flex-direction:column;gap:4px;min-width:0;padding:5px;border-radius:10px;border:1px solid rgba(17,24,39,0.3);background:linear-gradient(180deg, rgba(34,40,48,0.95), rgba(14,17,22,0.96));box-shadow:inset 0 1px 0 rgba(255,255,255,0.12), 0 2px 5px rgba(0,0,0,0.25);}
.pp-sy-layer-switch .pp-wgk-btns{gap:5px;}
.pp-sy-layer-switch .pp-wgk-btn{min-height:40px;border-radius:7px;font-family:"JetBrains Mono",ui-monospace,monospace;font-size:10px;letter-spacing:0.1em;border-color:rgba(255,255,255,0.18);}
.pp-sy-dark{display:flex;flex-direction:column;gap:7px;min-width:0;padding:8px;border-radius:11px;border:1px solid rgba(255,255,255,0.14);background:repeating-linear-gradient(0deg, rgba(255,255,255,0.018) 0 1px, rgba(0,0,0,0.1) 1px 3px), linear-gradient(160deg, #2a2f37 0%, #13161b 50%, #1f242c 100%);color:#eef2f8;box-shadow:inset 0 1px 0 rgba(255,255,255,0.12), inset 0 -2px 5px rgba(0,0,0,0.55), 0 3px 8px rgba(0,0,0,0.28);--wgk-ink:#f3f6fb;--wgk-ink-soft:#9aa7b9;--wgk-line:rgba(255,255,255,0.13);--wgk-inset:rgba(0,0,0,0.28);--wgk-value-bg:rgba(0,0,0,0.56);}
.pp-sy-dark .pp-wgk-section{color:#fbbf24;}
.pp-sy-dark .pp-wgk-section::after{background:linear-gradient(90deg, rgba(251,191,36,0.5), transparent);}
.pp-sy-module{display:flex;flex-direction:column;gap:5px;min-width:0;padding:6px;border-radius:8px;border:1px solid rgba(255,255,255,0.08);background:rgba(0,0,0,0.22);}
.pp-sy-module-head,.pp-sy-minihead{font-family:"JetBrains Mono",ui-monospace,monospace;font-size:7.5px;font-weight:700;letter-spacing:0.12em;text-transform:uppercase;color:#fbbf24;}
.pp-sy-module-head{display:flex;align-items:center;gap:5px;color:#e2e8f0;}
.pp-sy-module-head::before{content:"";width:5px;height:5px;border-radius:50%;background:currentColor;box-shadow:0 0 7px currentColor;flex:none;}
.pp-sy-field{display:flex;flex-direction:column;gap:3px;min-width:0;}
.pp-sy-field-label{font-family:"JetBrains Mono",ui-monospace,monospace;font-size:7px;font-weight:700;letter-spacing:0.1em;text-transform:uppercase;color:#93a3b8;}
.pp-sy-dark .pp-wgk-btn{min-height:32px;padding:0 2px;border-radius:6px;font-size:8px;letter-spacing:0;border-color:rgba(255,255,255,0.14);background:linear-gradient(180deg, rgba(255,255,255,0.1), rgba(0,0,0,0.28));color:#cbd5e1;}
.pp-sy-dark .pp-wgk-btn[aria-pressed="true"]{color:#fff8e6;}
.pp-sy-steps{display:grid;grid-template-columns:repeat(8,minmax(0,1fr));gap:4px;min-width:0;}
.pp-sy-step{min-width:0;min-height:36px;padding:0;border-radius:6px;border:1px solid rgba(255,255,255,0.14);background:linear-gradient(180deg, #343a42 0%, #171b21 50%, #0e1116 100%);color:#8fa0b5;font-family:"JetBrains Mono",ui-monospace,monospace;font-size:9px;font-weight:700;cursor:pointer;touch-action:manipulation;box-shadow:inset 0 1px 0 rgba(255,255,255,0.16), 0 2px 4px rgba(0,0,0,0.5);}
.pp-sy-step[aria-pressed="true"]{border-color:#fbbf24;color:#1b1306;background:linear-gradient(180deg, #fcd34d 0%, #f59e0b 55%, #b45309 100%);box-shadow:inset 0 1px 0 rgba(255,255,255,0.6), 0 0 10px rgba(251,191,36,0.45);}
.pp-sy-steps-label{display:flex;align-items:center;justify-content:space-between;gap:6px;font-family:"JetBrains Mono",ui-monospace,monospace;font-size:7px;font-weight:700;letter-spacing:0.1em;text-transform:uppercase;color:#93a3b8;}
.pp-sy-steps-label span:last-child{color:#fbbf24;}
.pp-sy-out-note{padding:5px 8px;border-radius:8px;border:1px solid rgba(17,24,39,0.24);background:rgba(255,255,255,0.22);font-family:"JetBrains Mono",ui-monospace,monospace;font-size:7.5px;font-weight:700;letter-spacing:0.06em;color:#334155;display:flex;justify-content:space-between;gap:6px;flex-wrap:wrap;}
@media (max-width:350px){
  .pp-sy .pp-wgk-title-wrap{flex-basis:100%;}
  .pp-sy .pp-wgk-subtitle{text-align:left;}
  .pp-sy-lcd-main{font-size:12px;}
  .pp-sy-steps{grid-template-columns:repeat(4,minmax(0,1fr));}
}`
  );
  const lcd = document.createElement("div");
  lcd.className = "pp-sy-lcd";
  const lcdHead = document.createElement("div");
  lcdHead.className = "pp-sy-lcd-head";
  const lcdHeadL = document.createElement("span");
  lcdHeadL.textContent = "PROGRAM A01 \xB7 PART A";
  const lcdHeadR = document.createElement("span");
  lcdHeadR.textContent = "LCD \xB7 VA";
  lcdHead.append(lcdHeadL, lcdHeadR);
  const lcdMain = document.createElement("div");
  lcdMain.className = "pp-sy-lcd-main";
  const lcdMeta = document.createElement("div");
  lcdMeta.className = "pp-sy-lcd-meta";
  const lcdCanvas = document.createElement("canvas");
  lcdCanvas.width = 520;
  lcdCanvas.height = 68;
  lcdCanvas.className = "pp-sy-lcd-wave";
  lcdCanvas.setAttribute("aria-label", "Sylenth Analog 4 LCD waveform");
  lcd.append(lcdHead, lcdMain, lcdMeta, lcdCanvas);
  body.appendChild(lcd);
  let lcdDirty = true;
  const knobById = /* @__PURE__ */ new Map();
  const rowById = /* @__PURE__ */ new Map();
  const setterById = /* @__PURE__ */ new Map();
  const val = (id, fallback = 0) => {
    const knob = knobById.get(id);
    if (knob) return knob.getValue();
    const v = initial(id);
    return Number.isFinite(v) ? v : fallback;
  };
  const cur = (id) => {
    const row = rowById.get(id);
    return row ? row.getIndex() : Math.round(initial(id));
  };
  const addKnob = (parent, id, opts = {}) => {
    const info = infos.get(id);
    if (!info) return null;
    const accent = opts.accent || AMBER;
    const size = opts.size || 48;
    const knob = createKnob(node, info, initial(id), {
      accent,
      size,
      cap: opts.cap || "obsidian",
      label: opts.label || info.label,
      format: opts.format,
      pointerColor: opts.pointerColor,
      onInput: (v) => {
        send(id, v);
        lcdDirty = true;
      }
    });
    knobById.set(id, knob);
    parent.appendChild(knob.el);
    return knob;
  };
  const addChoice = (parent, id, opts = {}) => {
    const info = infos.get(id);
    if (!info) return null;
    const choices = Array.isArray(info.choices) && info.choices.length ? info.choices : ["Off", "On"];
    const columns = opts.columns || Math.min(4, choices.length);
    const accent = opts.accent || AMBER;
    const row = createButtonRow(choices, Math.round(initial(id)), {
      accent,
      columns,
      variant: opts.variant || "segment",
      ariaLabel: opts.label || info.label || id,
      onChange: (index) => {
        send(id, index);
        lcdDirty = true;
      }
    });
    rowById.set(id, row);
    setterById.set(id, (v) => {
      row.setIndex(Math.round(v));
      lcdDirty = true;
    });
    const wrap = document.createElement("div");
    wrap.className = "pp-sy-field";
    const lab = document.createElement("span");
    lab.className = "pp-sy-field-label";
    lab.textContent = opts.labelText || info.label || id;
    wrap.append(lab, row.el);
    parent.appendChild(wrap);
    return row;
  };
  const switchWrap = document.createElement("div");
  switchWrap.className = "pp-sy-layer-switch";
  const layerPanels = [];
  let activeLayer = 0;
  const layerRow = createButtonRow(["PART A", "PART B"], 0, {
    accent: AMBER,
    variant: "push",
    columns: 2,
    ariaLabel: "Synth layer",
    onChange: (index) => {
      activeLayer = index;
      layerPanels.forEach((panel, i) => {
        panel.style.display = i === index ? "" : "none";
      });
      lcdDirty = true;
    }
  });
  switchWrap.appendChild(layerRow.el);
  body.appendChild(switchWrap);
  const buildLayer = (pre, letter, accent) => {
    const panel = createPanel("pp-sy-dark pp-sy-layer");
    panel.appendChild(createSectionTitle(`Part ${letter} \xB7 Oscillators`));
    const oscGrid = createGrid(2, { gap: "8px", narrowCols: 1 });
    for (let n = 1; n <= 2; n++) {
      const osc = document.createElement("div");
      osc.className = "pp-sy-module";
      const head = document.createElement("div");
      head.className = "pp-sy-module-head";
      head.textContent = `OSC ${n}`;
      osc.appendChild(head);
      addChoice(osc, `${pre}Osc${n}Wave`, { labelText: `Osc ${n} Wave`, columns: 3, accent });
      addChoice(osc, `${pre}Osc${n}Oct`, { labelText: `Osc ${n} Octave`, columns: 5, accent });
      const kg = createGrid(2, { gap: "6px 4px", narrowCols: 2 });
      addKnob(kg, `${pre}Osc${n}Level`, { accent, size: 46, label: "Level", format: fmtPct });
      addKnob(kg, `${pre}Osc${n}Detune`, { accent, size: 46, label: "Detune", format: fmtCt });
      osc.appendChild(kg);
      oscGrid.appendChild(osc);
    }
    panel.appendChild(oscGrid);
    panel.appendChild(createSectionTitle(`Part ${letter} \xB7 Resonant Filter`));
    const filt = document.createElement("div");
    filt.className = "pp-sy-module";
    addChoice(filt, `${pre}FilterType`, { labelText: "Filter Type", columns: 3, accent: "#34d399" });
    const fg = createGrid(3, { gap: "7px 4px", narrowCols: 2 });
    addKnob(fg, `${pre}Cutoff`, { accent: "#34d399", size: 48, label: "Cutoff", format: fmtHz });
    addKnob(fg, `${pre}Res`, { accent: "#34d399", size: 48, label: "Resonance", format: fmtPct });
    addKnob(fg, `${pre}ModAmt`, { accent: "#34d399", size: 48, label: "Env Amount", format: fmtPct });
    filt.appendChild(fg);
    panel.appendChild(filt);
    panel.appendChild(createSectionTitle(`Part ${letter} \xB7 Envelopes`));
    const envBox = document.createElement("div");
    envBox.className = "pp-sy-module";
    const envTitle = document.createElement("div");
    envTitle.className = "pp-sy-minihead";
    envTitle.textContent = "Amp Envelope";
    envBox.appendChild(envTitle);
    const ampGrid = createGrid(4, { gap: "7px 4px", narrowCols: 2 });
    ["A", "D", "S", "R"].forEach((suffix, idx) => {
      addKnob(ampGrid, `${pre}Amp${suffix}`, {
        accent,
        size: 46,
        label: ["Attack", "Decay", "Sustain", "Release"][idx],
        format: idx === 2 ? fmtPct : fmtMs
      });
    });
    envBox.appendChild(ampGrid);
    const modTitle = document.createElement("div");
    modTitle.className = "pp-sy-minihead";
    modTitle.textContent = "Mod Envelope";
    envBox.appendChild(modTitle);
    const modGrid = createGrid(4, { gap: "7px 4px", narrowCols: 2 });
    ["A", "D", "S", "R"].forEach((suffix, idx) => {
      addKnob(modGrid, `${pre}Mod${suffix}`, {
        accent: CYAN,
        size: 46,
        label: ["Attack", "Decay", "Sustain", "Release"][idx],
        format: idx === 2 ? fmtPct : fmtMs
      });
    });
    envBox.appendChild(modGrid);
    panel.appendChild(envBox);
    return panel;
  };
  layerPanels[0] = buildLayer("a", "A", AMBER);
  layerPanels[1] = buildLayer("b", "B", CYAN);
  layerPanels[1].style.display = "none";
  body.append(layerPanels[0], layerPanels[1]);
  const arpPanel = createPanel("pp-sy-dark");
  arpPanel.appendChild(createSectionTitle("Arpeggiator & Step Sequencer"));
  const arpChoices = createGrid(2, { gap: "7px 6px", narrowCols: 2 });
  addChoice(arpChoices, "arpOn", { labelText: "Arpeggiator", columns: 2, accent: "#34d399" });
  addChoice(arpChoices, "arpMode", { labelText: "Arp Mode", columns: 2, accent: "#34d399" });
  addChoice(arpChoices, "arpOctaves", { labelText: "Octaves", columns: 3, accent: "#34d399" });
  addChoice(arpChoices, "arpRate", { labelText: "Arp Rate", columns: 3, accent: "#34d399" });
  arpPanel.appendChild(arpChoices);
  const arpKnobs = createGrid(2, { gap: "7px 6px", narrowCols: 2 });
  addKnob(arpKnobs, "arpGate", { accent: "#34d399", size: 50, label: "Arp Gate", format: fmtPct });
  addKnob(arpKnobs, "bpm", { accent: "#34d399", size: 50, label: "Tempo", format: fmtBpm });
  arpPanel.appendChild(arpKnobs);
  const stepsLabel = document.createElement("div");
  stepsLabel.className = "pp-sy-steps-label";
  const stepsLeft = document.createElement("span");
  stepsLeft.textContent = "8-Step Trigger Pattern";
  const stepsRight = document.createElement("span");
  stepsRight.textContent = "TOUCH TO TOGGLE";
  stepsLabel.append(stepsLeft, stepsRight);
  arpPanel.appendChild(stepsLabel);
  const stepsWrap = document.createElement("div");
  stepsWrap.className = "pp-sy-steps";
  const stepState = [];
  const stepButtons = [];
  for (let n = 1; n <= 8; n++) {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "pp-sy-step";
    btn.textContent = String(n);
    btn.setAttribute("aria-label", `Arp step ${n}`);
    const on = initial(`arpStep${n}`) >= 0.5;
    stepState.push(on);
    btn.setAttribute("aria-pressed", String(on));
    btn.addEventListener("click", () => {
      stepState[n - 1] = !stepState[n - 1];
      btn.setAttribute("aria-pressed", String(stepState[n - 1]));
      send(`arpStep${n}`, stepState[n - 1] ? 1 : 0);
      lcdDirty = true;
    });
    stepButtons.push(btn);
    stepsWrap.appendChild(btn);
  }
  arpPanel.appendChild(stepsWrap);
  body.appendChild(arpPanel);
  const outPanel = createPanel("pp-sy-dark");
  outPanel.appendChild(createSectionTitle("Output & Layer Mix"));
  const outGrid = createGrid(3, { gap: "8px 4px", narrowCols: 2 });
  addKnob(outGrid, "aLevel", { accent: AMBER, size: 50, label: "Part A Level", format: fmtPct });
  addKnob(outGrid, "aPan", { accent: AMBER, size: 50, label: "Part A Pan", format: fmtPan });
  addKnob(outGrid, "bLevel", { accent: CYAN, size: 50, label: "Part B Level", format: fmtPct });
  addKnob(outGrid, "bPan", { accent: CYAN, size: 50, label: "Part B Pan", format: fmtPan });
  addKnob(outGrid, "master", { accent: "#f8fafc", size: 52, label: "Master", format: fmtPct });
  outPanel.appendChild(outGrid);
  body.appendChild(outPanel);
  const note = document.createElement("div");
  note.className = "pp-sy-out-note";
  note.innerHTML = "<span>4 OSC \xB7 2 LAYERS \xB7 8 VOICES</span><span>DUAL LAYER VA \xB7 LCD</span>";
  body.appendChild(note);
  const waveChoices = infos.get("aOsc1Wave")?.choices && infos.get("aOsc1Wave").choices.length ? infos.get("aOsc1Wave").choices : ["Saw", "Square", "Pulse", "Triangle", "Sine", "Noise"];
  const filterChoices = infos.get("aFilterType")?.choices && infos.get("aFilterType").choices.length ? infos.get("aFilterType").choices : ["Low Pass", "Band Pass", "High Pass"];
  const refreshLcd = () => {
    const pre = activeLayer === 0 ? "a" : "b";
    const w1 = waveChoices[cur(`${pre}Osc1Wave`)] || "Saw";
    const w2 = waveChoices[cur(`${pre}Osc2Wave`)] || "Saw";
    const ft = filterChoices[cur(`${pre}FilterType`)] || "Low Pass";
    const cutoff = val(`${pre}Cutoff`, 2200);
    const bpm = Math.round(val("bpm", 120));
    const arp = cur("arpOn") ? "ON" : "OFF";
    const mix = Math.round(ySylMix());
    lcdHeadL.textContent = `PROGRAM A01 \xB7 PART ${pre.toUpperCase()}`;
    lcdHeadR.textContent = `A ${Math.round(val("aLevel", 0.72) * 100)}% \xB7 B ${Math.round(val("bLevel", 0.72) * 100)}%`;
    lcdMain.textContent = `${w1.toUpperCase()} 1 + ${w2.toUpperCase()} 2`;
    lcdMeta.textContent = `${ft.toUpperCase()} ${fmtHz(cutoff)} \xB7 ${bpm} BPM \xB7 ARP ${arp} \xB7 MIX ${mix}%`;
  };
  const ySylMix = () => clampSyl((val("aLevel", 0.72) * 0.5 + val("bLevel", 0.72) * 0.5) * 100, 0, 100);
  const clampSyl = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
  const onAutomation = (event) => {
    const data = event && event.detail && event.detail.data;
    if (!data || !data.id) return;
    const info = infos.get(data.id);
    if (!info) return;
    let value = Number(data.value);
    if (!Number.isFinite(value)) return;
    if (data.normalized) value = info.minValue + value * (info.maxValue - info.minValue);
    const knob = knobById.get(data.id);
    if (knob) knob.setFromCode(value);
    const setter = setterById.get(data.id);
    if (setter) setter(value);
    const stepMatch = /^arpStep([1-8])$/.exec(data.id);
    if (stepMatch) {
      const idx = parseInt(stepMatch[1], 10) - 1;
      stepState[idx] = value >= 0.5;
      if (stepButtons[idx]) stepButtons[idx].setAttribute("aria-pressed", String(stepState[idx]));
    }
    lcdDirty = true;
  };
  node.addEventListener("wam-automation", onAutomation);
  const ctx = lcdCanvas.getContext("2d");
  const waveAt = (kind, phase) => {
    const p = phase - Math.floor(phase);
    if (kind === 0) return 2 * p - 1;
    if (kind === 1) return p < 0.5 ? 1 : -1;
    if (kind === 2) return p < 0.25 ? 1 : -1;
    if (kind === 3) return 1 - 4 * Math.abs(p - 0.5);
    if (kind === 4) return Math.sin(p * Math.PI * 2);
    return Math.sin(p * 17.3 + 0.5) * Math.sin(p * 5.7) * 0.9;
  };
  let raf = 0;
  let alive = true;
  let t = 0;
  let lcdFrame = 0;
  const draw = () => {
    if (!alive) return;
    t += 0.016;
    lcdFrame += 1;
    if (ctx) {
      const w = lcdCanvas.width;
      const h = lcdCanvas.height;
      const mid = h * 0.52;
      const bg = ctx.createLinearGradient(0, 0, 0, h);
      bg.addColorStop(0, "#061812");
      bg.addColorStop(0.6, "#04100b");
      bg.addColorStop(1, "#082018");
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, w, h);
      ctx.strokeStyle = "rgba(103,232,249,0.09)";
      ctx.lineWidth = 1;
      for (let x = 0; x <= w; x += 52) {
        ctx.beginPath();
        ctx.moveTo(x + 0.5, 0);
        ctx.lineTo(x + 0.5, h);
        ctx.stroke();
      }
      for (let y = 0; y <= h; y += 17) {
        ctx.beginPath();
        ctx.moveTo(0, y + 0.5);
        ctx.lineTo(w, y + 0.5);
        ctx.stroke();
      }
      ctx.strokeStyle = "rgba(253,230,138,0.16)";
      ctx.beginPath();
      ctx.moveTo(0, mid);
      ctx.lineTo(w, mid);
      ctx.stroke();
      const meter = typeof node.getMeterState === "function" ? node.getMeterState() : { active: false };
      const activePulse = meter && meter.active ? 1.22 : 1;
      const activeAccent = activeLayer === 0 ? "#fbbf24" : "#38bdf8";
      for (let layer = 1; layer >= 0; layer--) {
        const pre = layer === 0 ? "a" : "b";
        const kind1 = cur(`${pre}Osc1Wave`);
        const kind2 = cur(`${pre}Osc2Wave`);
        const lvl1 = val(`${pre}Osc1Level`, 0.75);
        const lvl2 = val(`${pre}Osc2Level`, 0.55);
        const det1 = val(`${pre}Osc1Detune`, 0) / 50;
        const det2 = val(`${pre}Osc2Detune`, 7) / 50;
        const oct1 = cur(`${pre}Osc1Oct`) - 2;
        const oct2 = cur(`${pre}Osc2Oct`) - 2;
        const isActive = layer === activeLayer;
        const amp = h * 0.34 * (isActive ? 1 : 0.45) * activePulse * (0.35 + 0.65 * Math.max(lvl1, lvl2 * 0.8));
        if (!amp) continue;
        ctx.save();
        ctx.globalAlpha = isActive ? 1 : 0.28;
        ctx.strokeStyle = isActive ? activeAccent : layer === 0 ? "#f59e0b" : "#22d3ee";
        ctx.lineWidth = isActive ? 2.2 : 1.2;
        if (isActive) {
          ctx.shadowColor = activeAccent;
          ctx.shadowBlur = 9;
        }
        ctx.beginPath();
        for (let x = 0; x <= w; x += 3) {
          const u = x / w;
          const ph = u * (4.2 + oct1 * 0.9) + t * (0.45 + 0.1 * oct1);
          const s1 = waveAt(kind1, ph * (1 + det1 * 0.018 + 9e-3));
          const s2 = waveAt(kind2, ph * (1 + oct2 * 0.5) * (1 + det2 * 0.024 + 6e-3) + 0.18);
          const s = s1 * lvl1 * 0.72 + s2 * lvl2 * 0.55;
          const y = mid - clampSyl(s, -1.25, 1.25) * amp;
          if (x === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
        ctx.stroke();
        ctx.restore();
      }
      ctx.fillStyle = "rgba(134,217,168,0.8)";
      ctx.font = '700 9px "JetBrains Mono", ui-monospace, monospace';
      ctx.textAlign = "left";
      ctx.textBaseline = "top";
      ctx.fillText(`PART ${activeLayer === 0 ? "A" : "B"} \xB7 LIVE`, 8, 5);
      ctx.textAlign = "right";
      ctx.fillStyle = "rgba(253,230,138,0.75)";
      ctx.fillText(meter && meter.active ? "\u25CF VOICES ACTIVE" : "\u25CB READY", w - 8, 5);
    }
    if (lcdDirty || lcdFrame % 24 === 0) {
      lcdDirty = false;
      refreshLcd();
    }
    raf = requestAnimationFrame(draw);
  };
  refreshLcd();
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
