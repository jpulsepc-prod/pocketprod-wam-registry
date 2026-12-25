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
  --wgk-ink: #fbf7ff;
  --wgk-ink-soft: #e0cff7;
  --wgk-line: rgba(255, 255, 255, 0.34);
  --wgk-inset: rgba(24, 8, 52, 0.32);
  --wgk-value-bg: rgba(20, 6, 44, 0.55);
  --wgk-accent: #5ce1e6;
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
.pp-wgk-knob-stage { position: relative; width: 100%; max-width: var(--wgk-knob-size, 72px); aspect-ratio: 1 / 1; border-radius: 50%; touch-action: none; cursor: ns-resize; outline: none; filter: drop-shadow(0 3px 4px rgba(0,0,0,0.35)); --wgk-pulse: 0; --wgk-spring: 0; }
.pp-wgk-knob-stage:focus-visible { box-shadow: 0 0 0 2px var(--wgk-accent), 0 0 12px var(--wgk-accent); }
.pp-wgk-knob-stage.is-hot { filter: drop-shadow(0 3px 4px rgba(0,0,0,0.35)) drop-shadow(0 0 calc(5px + var(--wgk-pulse, 0) * 13px) color-mix(in srgb, var(--wgk-accent) 72%, transparent)); }
.pp-wgk-knob-aura { position: absolute; inset: -9%; z-index: 0; border-radius: 50%; pointer-events: none; background: radial-gradient(circle, color-mix(in srgb, var(--wgk-accent) 72%, transparent) 0%, color-mix(in srgb, var(--wgk-accent) 34%, transparent) 42%, transparent 70%); opacity: calc(0.13 + var(--wgk-pulse, 0) * 0.72); transform: scale(calc(0.9 + var(--wgk-spring, 0) * 0.24)); filter: blur(5px); }
.pp-wgk-knob-svg { position: relative; z-index: 1; display: block; width: 100%; height: 100%; overflow: visible; }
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
.pp-wgk-ledmeter { position: relative; display: inline-flex; flex-direction: column; align-items: center; gap: 4px; min-width: 0; }
.pp-wgk-reactive-wrap { position: relative; display: block; width: 100%; min-width: 0; line-height: 0; }
.pp-wgk-reactive-trail { position: absolute !important; inset: 0; width: 100% !important; height: 100% !important; pointer-events: none; mix-blend-mode: screen; background: transparent !important; border: 0 !important; box-shadow: none !important; border-radius: inherit; opacity: calc(0.46 + var(--wgk-peak, 0) * 0.3); }
.pp-wgk--live .pp-wgk-title-dot { animation: pp-wgk-dot-breathe 1.2s ease-in-out infinite; }
@keyframes pp-wgk-dot-breathe { 0%, 100% { transform: scale(1); } 50% { transform: scale(1.35); } }
.pp-wgk-ledmeter-label { font-size: 7.5px; font-weight: 700; letter-spacing: 0.14em; text-transform: uppercase; color: var(--wgk-ink-soft); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; max-width: 100%; }
.pp-wgk-ledmeter-track { display: flex; gap: 2px; padding: 3px; border-radius: 5px; border: 1px solid var(--wgk-line); background: rgba(0,0,0,0.46); box-shadow: inset 0 2px 5px rgba(0,0,0,0.7); }
.pp-wgk-ledmeter--vertical .pp-wgk-ledmeter-track { flex-direction: column-reverse; width: var(--wgk-led-w, 18px); }
.pp-wgk-ledmeter--vertical .pp-wgk-led { width: 100%; height: 4px; border-radius: 1px; }
.pp-wgk-ledmeter--horizontal .pp-wgk-ledmeter-track { flex-direction: row; height: var(--wgk-led-h, 14px); }
.pp-wgk-ledmeter--horizontal .pp-wgk-led { flex: 1 1 0; min-width: 2px; height: 100%; border-radius: 1px; }

/* ---- Purple Frutiger Aero skin: frosted amethyst faceplates ---- */
.pp-wgk.pp-wgk--obsidian:not(.pp-wgk--borderless),
.pp-wgk.pp-wgk--black:not(.pp-wgk--borderless),
.pp-wgk.pp-wgk--aluminum:not(.pp-wgk--borderless),
.pp-wgk.pp-wgk--silver:not(.pp-wgk--borderless),
.pp-wgk.pp-wgk--slate:not(.pp-wgk--borderless),
.pp-wgk.pp-wgk--glass:not(.pp-wgk--borderless),
.pp-wgk.pp-wgk--purple:not(.pp-wgk--borderless),
.pp-wgk.pp-wgk--console:not(.pp-wgk--borderless) {
  --wgk-ink: #fbf7ff;
  --wgk-ink-soft: #e0cff7;
  --wgk-line: rgba(255, 255, 255, 0.38);
  --wgk-inset: rgba(24, 8, 52, 0.34);
  --wgk-value-bg: rgba(18, 5, 40, 0.6);
  background:
    radial-gradient(120% 90% at 14% 0%, rgba(92, 225, 230, 0.24), transparent 52%),
    radial-gradient(110% 90% at 92% 8%, rgba(255, 110, 199, 0.22), transparent 54%),
    linear-gradient(180deg, rgba(255, 255, 255, 0.2) 0%, rgba(255, 255, 255, 0.06) 38%, rgba(255, 255, 255, 0.03) 100%),
    linear-gradient(160deg, #5a2aa0 0%, #3b1869 48%, #240f4a 100%) !important;
  border: 1px solid rgba(255, 255, 255, 0.48) !important;
  color: var(--wgk-ink) !important;
  box-shadow:
    0 16px 36px rgba(12, 2, 30, 0.5),
    0 0 26px rgba(199, 125, 255, 0.24),
    inset 0 1px 0 rgba(255, 255, 255, 0.62),
    inset 0 -2px 10px rgba(20, 5, 44, 0.35) !important;
}
.pp-wgk::before {
  background:
    linear-gradient(180deg, rgba(255, 255, 255, 0.3) 0%, rgba(255, 255, 255, 0.08) 24%, transparent 46%),
    radial-gradient(120% 80% at 14% 0%, rgba(92, 225, 230, 0.2), transparent 55%) !important;
  opacity: 1;
}
.pp-wgk-screw {
  background: radial-gradient(circle at 35% 30%, #ffffff, #d9b8ff 52%, #7c3aed);
  box-shadow: inset 0 1px 1px rgba(255, 255, 255, 0.9), 0 0 8px rgba(199, 125, 255, 0.7), 0 1px 2px rgba(14, 3, 34, 0.55);
  opacity: 0.95;
}
.pp-wgk-screw::after { background: rgba(60, 24, 120, 0.65); }
.pp-wgk-kicker { color: #a9f4f7; text-shadow: 0 0 10px rgba(92, 225, 230, 0.6); }
.pp-wgk-title { color: #ffffff; text-shadow: 0 1px 12px rgba(199, 125, 255, 0.65); }
.pp-wgk-title-dot { width: 9px; height: 9px; box-shadow: 0 0 10px var(--wgk-accent), 0 0 22px rgba(199, 125, 255, 0.85); }
.pp-wgk-subtitle { color: #a9f4f7; text-shadow: 0 0 10px rgba(92, 225, 230, 0.55); }
.pp-wgk-tagline { color: #ecdfff; }
.pp-wgk-section { color: #d6c3f5; }
.pp-wgk-section::after { background: linear-gradient(90deg, rgba(92, 225, 230, 0.6), rgba(199, 125, 255, 0.3), transparent); }
.pp-wgk-panel,
.pp-wgk-panel--navy {
  border: 1px solid rgba(255, 255, 255, 0.34);
  background:
    linear-gradient(180deg, rgba(255, 255, 255, 0.16) 0%, rgba(255, 255, 255, 0.04) 60%, rgba(255, 255, 255, 0.02) 100%),
    radial-gradient(120% 110% at 18% 0%, rgba(92, 225, 230, 0.22), transparent 56%),
    rgba(28, 10, 60, 0.5);
  color: #fbf7ff;
  box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.45), inset 0 -2px 6px rgba(14, 3, 34, 0.35), 0 4px 10px rgba(14, 3, 34, 0.25);
}
.pp-wgk-knob-label,
.pp-wgk-fader-label,
.pp-wgk-switch-label,
.pp-wgk-ledmeter-label { color: #ecdfff; text-shadow: 0 1px 4px rgba(20, 5, 44, 0.55); }
.pp-wgk-knob-stage { filter: drop-shadow(0 4px 6px rgba(10, 2, 28, 0.5)); }
.pp-wgk-knob-stage.is-hot { filter: drop-shadow(0 4px 6px rgba(10, 2, 28, 0.5)) drop-shadow(0 0 calc(6px + var(--wgk-pulse, 0) * 14px) color-mix(in srgb, var(--wgk-accent) 80%, transparent)); }
.pp-wgk-knob-value,
.pp-wgk-fader-value {
  border: 1px solid rgba(255, 255, 255, 0.3);
  border-radius: 999px;
  padding: 1px 7px;
  background: linear-gradient(180deg, rgba(255, 255, 255, 0.16), rgba(255, 255, 255, 0.04) 50%, rgba(255, 255, 255, 0.02)), rgba(18, 5, 40, 0.62);
  color: #a9f4f7;
  text-shadow: 0 0 8px rgba(92, 225, 230, 0.65);
  box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.32), 0 2px 6px rgba(10, 2, 28, 0.35);
}
.pp-wgk-fader-stage {
  border: 1px solid rgba(255, 255, 255, 0.36);
  border-radius: 14px;
  background:
    linear-gradient(90deg, rgba(16, 5, 38, 0.72), rgba(104, 54, 178, 0.55) 50%, rgba(16, 5, 38, 0.72));
  box-shadow: inset 0 2px 7px rgba(8, 1, 24, 0.65), inset 0 1px 0 rgba(255, 255, 255, 0.28), 0 6px 14px rgba(12, 2, 30, 0.35);
}
.pp-wgk-fader-slot {
  width: 7px;
  margin-left: -3.5px;
  border-radius: 999px;
  background: linear-gradient(180deg, rgba(8, 1, 24, 0.85), rgba(30, 10, 66, 0.75));
  box-shadow: inset 0 1px 4px rgba(4, 0, 16, 0.85), 0 0 0 1px rgba(255, 255, 255, 0.16);
}
.pp-wgk-fader-fill {
  border-radius: 999px;
  background: linear-gradient(0deg, var(--wgk-accent), #c77dff 55%, #ff6ec7 100%);
  box-shadow: 0 0 12px var(--wgk-accent), 0 0 20px rgba(199, 125, 255, 0.55);
  opacity: 1;
}
.pp-wgk-fader-ticks { opacity: 0.4; }
.pp-wgk-fader-thumb {
  border-radius: 10px;
  border: 1px solid rgba(255, 255, 255, 0.9);
  background: linear-gradient(180deg, #ffffff 0%, #f3e6ff 30%, #c79bff 46%, #7c3aed 54%, #a877ff 100%);
  box-shadow: 0 4px 12px rgba(14, 3, 34, 0.55), 0 0 16px rgba(199, 125, 255, 0.7), inset 0 2px 0 rgba(255, 255, 255, 0.95), inset 0 -4px 6px rgba(70, 25, 130, 0.6);
}
.pp-wgk-fader-thumb::after {
  top: 9px;
  height: 3px;
  border-radius: 999px;
  background: #ffffff;
  box-shadow: 0 0 9px var(--wgk-accent), 0 0 16px rgba(92, 225, 230, 0.8);
}
.pp-wgk-switch-btn {
  border: 1px solid rgba(255, 255, 255, 0.42);
  border-radius: 999px;
  background:
    linear-gradient(180deg, rgba(255, 255, 255, 0.3) 0%, rgba(255, 255, 255, 0.08) 48%, rgba(255, 255, 255, 0.03) 100%),
    linear-gradient(180deg, rgba(120, 68, 196, 0.6), rgba(60, 26, 122, 0.62));
  color: #ffffff;
  box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.55), 0 4px 10px rgba(14, 3, 34, 0.32);
}
.pp-wgk-switch-rail {
  background: linear-gradient(180deg, rgba(10, 2, 28, 0.8), rgba(60, 26, 122, 0.7));
  box-shadow: inset 0 2px 4px rgba(4, 0, 16, 0.7), 0 0 0 1px rgba(255, 255, 255, 0.24);
}
.pp-wgk-switch-knob {
  background: radial-gradient(circle at 35% 30%, #ffffff, #f0e2ff 55%, #c77dff);
  box-shadow: 0 2px 5px rgba(14, 3, 34, 0.55), inset 0 1px 0 rgba(255, 255, 255, 0.95);
}
.pp-wgk-switch-btn[aria-checked="true"] .pp-wgk-switch-rail {
  background:
    linear-gradient(180deg, rgba(255, 255, 255, 0.35), rgba(255, 255, 255, 0.05) 50%, rgba(255, 255, 255, 0.02)),
    linear-gradient(180deg, #8b5cf6, #3fc8d8);
  box-shadow: inset 0 2px 4px rgba(14, 3, 34, 0.4), 0 0 14px rgba(92, 225, 230, 0.65), 0 0 0 1px rgba(255, 255, 255, 0.45);
}
.pp-wgk-btn {
  position: relative;
  overflow: hidden;
  border-radius: 999px !important;
  border: 1px solid rgba(255, 255, 255, 0.42);
  background:
    linear-gradient(180deg, rgba(255, 255, 255, 0.34) 0%, rgba(255, 255, 255, 0.1) 46%, rgba(255, 255, 255, 0.04) 100%),
    linear-gradient(180deg, rgba(130, 76, 204, 0.64), rgba(64, 28, 128, 0.66));
  color: #fbf7ff;
  box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.58), 0 4px 10px rgba(14, 3, 34, 0.3);
}
.pp-wgk-btn:hover {
  filter: brightness(1.14);
  border-color: rgba(255, 255, 255, 0.78);
  box-shadow: 0 0 16px rgba(199, 125, 255, 0.45), 0 0 10px rgba(92, 225, 230, 0.3), inset 0 1px 0 rgba(255, 255, 255, 0.75);
}
.pp-wgk-btns--push .pp-wgk-btn {
  border-radius: 12px !important;
  border-color: rgba(255, 255, 255, 0.46);
  background:
    linear-gradient(180deg, rgba(255, 255, 255, 0.42) 0%, rgba(255, 255, 255, 0.12) 44%, rgba(255, 255, 255, 0.04) 54%, rgba(255, 255, 255, 0.12) 100%),
    linear-gradient(180deg, #8b5cf6 0%, #5b21b6 55%, #3b1869 100%);
  color: #ffffff;
  box-shadow: 0 5px 12px rgba(14, 3, 34, 0.42), inset 0 1px 0 rgba(255, 255, 255, 0.7), inset 0 -3px 6px rgba(24, 6, 52, 0.45);
}
.pp-wgk-btns--push .pp-wgk-btn[aria-pressed="true"] {
  background:
    linear-gradient(180deg, rgba(255, 255, 255, 0.62) 0%, rgba(255, 255, 255, 0.16) 44%, rgba(255, 255, 255, 0.05) 54%, rgba(255, 255, 255, 0.16) 100%),
    linear-gradient(180deg, #c77dff 0%, #7c3aed 46%, #3fc8d8 100%);
  border-color: rgba(255, 255, 255, 0.85);
  color: #ffffff;
  box-shadow: 0 0 18px rgba(92, 225, 230, 0.6), 0 0 26px rgba(199, 125, 255, 0.45), inset 0 1px 0 rgba(255, 255, 255, 0.9);
}
.pp-wgk-btns--push .pp-wgk-btn[aria-pressed="true"] span { color: #ffffff; }
.pp-wgk-ledmeter-track {
  border: 1px solid rgba(255, 255, 255, 0.34);
  border-radius: 999px;
  background: linear-gradient(180deg, rgba(14, 4, 34, 0.72), rgba(48, 20, 94, 0.55));
  box-shadow: inset 0 2px 5px rgba(6, 1, 18, 0.7), inset 0 1px 0 rgba(255, 255, 255, 0.18);
}
.pp-wgk-ledmeter--vertical .pp-wgk-led,
.pp-wgk-ledmeter--horizontal .pp-wgk-led { border-radius: 999px; }
.pp-wgk-reactive-trail { mix-blend-mode: screen; opacity: calc(0.55 + var(--wgk-peak, 0) * 0.3); }

/* ---- Built-in plugin preset bar (Purple Frutiger Aero) ---- */
.pp-wgk-presetbar {
  flex: 1 0 100%;
  display: flex;
  align-items: center;
  gap: 5px;
  min-width: 0;
  padding: 4px;
  border-radius: 999px;
  border: 1px solid rgba(255, 255, 255, 0.45);
  background:
    linear-gradient(180deg, rgba(255, 255, 255, 0.3) 0%, rgba(255, 255, 255, 0.08) 46%, rgba(255, 255, 255, 0.03) 100%),
    linear-gradient(180deg, rgba(92, 225, 230, 0.22), rgba(59, 24, 105, 0.6));
  box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.6), 0 4px 12px rgba(10, 2, 28, 0.35);
}
.pp-wgk-presetbar[hidden] { display: none; }
.pp-wgk-preset-arrow {
  flex: none;
  width: 27px;
  height: 27px;
  padding: 0;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  border-radius: 50%;
  border: 1px solid rgba(255, 255, 255, 0.62);
  background:
    radial-gradient(circle at 35% 26%, rgba(255, 255, 255, 0.9), rgba(255, 255, 255, 0.18) 38%, transparent 60%),
    linear-gradient(180deg, rgba(199, 125, 255, 0.92), rgba(92, 60, 168, 0.92) 52%, rgba(46, 18, 96, 0.95));
  color: #ffffff;
  font-family: inherit;
  font-size: 9px;
  font-weight: 700;
  line-height: 1;
  cursor: pointer;
  touch-action: manipulation;
  text-shadow: 0 1px 3px rgba(20, 5, 44, 0.7);
  box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.78), 0 2px 6px rgba(10, 2, 28, 0.42);
}
.pp-wgk-preset-arrow:hover,
.pp-wgk-preset-save:hover,
.pp-wgk-preset-confirm:hover,
.pp-wgk-preset-cancel:hover { filter: brightness(1.14); }
.pp-wgk-preset-arrow:focus-visible,
.pp-wgk-preset-save:focus-visible,
.pp-wgk-preset-confirm:focus-visible,
.pp-wgk-preset-cancel:focus-visible,
.pp-wgk-preset-select:focus-visible { outline: 2px solid var(--wgk-accent); outline-offset: 1px; }
.pp-wgk-preset-pick { position: relative; flex: 1 1 auto; min-width: 0; display: flex; align-items: center; }
.pp-wgk-preset-select {
  -webkit-appearance: none;
  appearance: none;
  width: 100%;
  min-width: 0;
  height: 27px;
  padding: 0 22px 0 10px;
  border-radius: 999px;
  border: 1px solid rgba(255, 255, 255, 0.42);
  background:
    linear-gradient(180deg, rgba(255, 255, 255, 0.24), rgba(255, 255, 255, 0.05) 52%, rgba(255, 255, 255, 0.02)),
    rgba(18, 5, 40, 0.62);
  color: #a9f4f7;
  font-family: inherit;
  font-size: 10px;
  font-weight: 700;
  letter-spacing: 0.04em;
  text-overflow: ellipsis;
  cursor: pointer;
  box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.35), inset 0 -1px 2px rgba(8, 1, 24, 0.4);
  text-shadow: 0 0 8px rgba(92, 225, 230, 0.55);
}
.pp-wgk-preset-select option,
.pp-wgk-preset-select optgroup { background: #2a1150; color: #fbf7ff; font-weight: 600; }
.pp-wgk-preset-pick::after {
  content: "\\25BE";
  position: absolute;
  right: 9px;
  top: 50%;
  transform: translateY(-50%);
  pointer-events: none;
  font-size: 9px;
  color: #e9d5ff;
  text-shadow: 0 0 6px rgba(199, 125, 255, 0.8);
}
.pp-wgk-preset-save {
  flex: none;
  height: 27px;
  padding: 0 10px;
  border-radius: 999px;
  border: 1px solid rgba(255, 255, 255, 0.6);
  background:
    linear-gradient(180deg, rgba(255, 255, 255, 0.5), rgba(255, 255, 255, 0.1) 48%, rgba(255, 255, 255, 0.03)),
    linear-gradient(180deg, #ff8fd6 0%, #d946ef 46%, #7c3aed 100%);
  color: #ffffff;
  font-family: inherit;
  font-size: 9px;
  font-weight: 700;
  letter-spacing: 0.06em;
  white-space: nowrap;
  cursor: pointer;
  touch-action: manipulation;
  text-shadow: 0 1px 3px rgba(70, 15, 100, 0.6);
  box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.85), 0 3px 8px rgba(14, 3, 34, 0.4), 0 0 12px rgba(255, 110, 199, 0.32);
}
.pp-wgk-preset-save[data-state="saved"] { filter: brightness(1.22); }
.pp-wgk-preset-form { flex: 1 0 100%; display: flex; align-items: center; gap: 5px; min-width: 0; }
.pp-wgk-preset-form[hidden] { display: none; }
.pp-wgk-preset-input {
  flex: 1 1 auto;
  min-width: 0;
  height: 27px;
  padding: 0 10px;
  border-radius: 999px;
  border: 1px solid rgba(255, 255, 255, 0.45);
  background: rgba(18, 5, 40, 0.68);
  color: #ffffff;
  font-family: inherit;
  font-size: 10px;
  font-weight: 600;
  outline: none;
  box-shadow: inset 0 2px 4px rgba(8, 1, 24, 0.5), inset 0 1px 0 rgba(255, 255, 255, 0.18);
}
.pp-wgk-preset-input::placeholder { color: rgba(224, 207, 247, 0.6); }
.pp-wgk-preset-input:focus-visible { border-color: var(--wgk-accent); box-shadow: 0 0 0 2px color-mix(in srgb, var(--wgk-accent) 45%, transparent), inset 0 2px 4px rgba(8, 1, 24, 0.5); }
.pp-wgk-preset-confirm,
.pp-wgk-preset-cancel {
  flex: none;
  height: 27px;
  padding: 0 9px;
  border-radius: 999px;
  border: 1px solid rgba(255, 255, 255, 0.5);
  font-family: inherit;
  font-size: 9px;
  font-weight: 700;
  color: #ffffff;
  cursor: pointer;
  touch-action: manipulation;
  background:
    linear-gradient(180deg, rgba(255, 255, 255, 0.3), rgba(255, 255, 255, 0.05)),
    linear-gradient(180deg, rgba(130, 76, 204, 0.8), rgba(64, 28, 128, 0.85));
  box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.6), 0 2px 6px rgba(10, 2, 28, 0.4);
}
.pp-wgk-preset-confirm {
  background:
    linear-gradient(180deg, rgba(255, 255, 255, 0.45), rgba(255, 255, 255, 0.08)),
    linear-gradient(180deg, #8b5cf6, #3fc8d8);
  border-color: rgba(255, 255, 255, 0.7);
}
@media (max-width: 330px) {
  .pp-wgk-preset-save { padding: 0 8px; }
}

/* ---- FL Studio skin: graphite faceplates, tangerine and lime LEDs ---- */
.pp-wgk { --wgk-accent: #FF8800 !important; --wgk-lime: #4ADE80; }
.pp-wgk input[type="range"] { accent-color: #FF8800; }
.pp-wgk.pp-wgk--obsidian:not(.pp-wgk--borderless),
.pp-wgk.pp-wgk--black:not(.pp-wgk--borderless),
.pp-wgk.pp-wgk--aluminum:not(.pp-wgk--borderless),
.pp-wgk.pp-wgk--silver:not(.pp-wgk--borderless),
.pp-wgk.pp-wgk--slate:not(.pp-wgk--borderless),
.pp-wgk.pp-wgk--glass:not(.pp-wgk--borderless),
.pp-wgk.pp-wgk--purple:not(.pp-wgk--borderless),
.pp-wgk.pp-wgk--console:not(.pp-wgk--borderless) {
  --wgk-ink: #E3E8EC;
  --wgk-ink-soft: #9AA5AE;
  --wgk-line: #111315;
  --wgk-inset: #1F2326;
  --wgk-value-bg: #15181A;
  border-radius: 3px !important;
  background: linear-gradient(180deg, #30363B 0%, #262B2F 44%, #23272B 46%, #1C2023 100%) !important;
  border: 1px solid #111315 !important;
  color: var(--wgk-ink) !important;
  box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.08), inset 0 -1px 0 rgba(0, 0, 0, 0.55), 0 8px 20px rgba(0, 0, 0, 0.45) !important;
}
.pp-wgk .pp-wgk-body canvas,
.pp-wgk canvas {
  border: 1px solid #111315 !important;
  border-radius: 3px !important;
  background: #0B0D0E !important;
  box-shadow: inset 0 2px 7px rgba(0, 0, 0, 0.8), 0 1px 0 rgba(255, 255, 255, 0.05) !important;
}
.pp-wgk .pp-wgk-reactive-wrap {
  border-radius: 3px;
  overflow: hidden;
}
.pp-wgk canvas.pp-wgk-reactive-trail {
  border: 0 !important;
  background: transparent !important;
  box-shadow: none !important;
}
.pp-wgk::before { background: none !important; opacity: 0 !important; }
.pp-wgk-screw { display: none !important; }
.pp-wgk-kicker { color: #FFB259 !important; text-shadow: none !important; letter-spacing: 0.16em; }
.pp-wgk-title { color: #F2F5F7 !important; text-shadow: none !important; }
.pp-wgk-title-dot { width: 8px !important; height: 8px !important; background: #4ADE80 !important; box-shadow: 0 0 8px rgba(74, 222, 128, 0.75) !important; }
.pp-wgk-subtitle { color: #FFB259 !important; text-shadow: none !important; }
.pp-wgk-tagline { color: #9AA5AE !important; }
.pp-wgk-section { color: #A7B0B8 !important; text-shadow: none !important; }
.pp-wgk-section::after { background: linear-gradient(90deg, #3A4147, transparent) !important; }
.pp-wgk-panel,
.pp-wgk-panel--navy {
  border: 1px solid #111315 !important;
  border-radius: 3px !important;
  background: #15181A !important;
  color: #E3E8EC !important;
  box-shadow: inset 0 1px 3px rgba(0, 0, 0, 0.6) !important;
}
.pp-wgk-knob-label,
.pp-wgk-fader-label,
.pp-wgk-switch-label,
.pp-wgk-ledmeter-label { color: #A7B0B8 !important; text-shadow: none !important; }
.pp-wgk-knob-stage { filter: drop-shadow(0 2px 3px rgba(0, 0, 0, 0.5)) !important; }
.pp-wgk-knob-value,
.pp-wgk-fader-value {
  border: 1px solid #111315 !important;
  border-radius: 2px !important;
  background: #101214 !important;
  color: #4ADE80 !important;
  text-shadow: 0 0 6px rgba(74, 222, 128, 0.35) !important;
  box-shadow: inset 0 1px 2px rgba(0, 0, 0, 0.6) !important;
}
.pp-wgk-fader-stage {
  border: 1px solid #111315 !important;
  border-radius: 3px !important;
  background: linear-gradient(90deg, #0B0D0E, #23282C 50%, #0B0D0E) !important;
  box-shadow: inset 0 2px 5px rgba(0, 0, 0, 0.8) !important;
}
.pp-wgk-fader-slot {
  border-radius: 2px !important;
  background: #101214 !important;
  box-shadow: inset 0 1px 3px rgba(0, 0, 0, 0.9) !important;
}
.pp-wgk-fader-fill {
  border-radius: 1px !important;
  background: linear-gradient(0deg, #FF8800, #FFB259) !important;
  box-shadow: none !important;
  opacity: 1 !important;
}
.pp-wgk-fader-ticks { opacity: 0.35 !important; }
.pp-wgk-fader-thumb {
  border-radius: 2px !important;
  border: 1px solid #0B0D0E !important;
  background: linear-gradient(180deg, #79828B 0%, #4C555D 44%, #2B3035 52%, #3A4148 100%) !important;
  box-shadow: 0 2px 4px rgba(0, 0, 0, 0.65), inset 0 1px 0 rgba(255, 255, 255, 0.3) !important;
}
.pp-wgk-fader-thumb::after {
  top: 50% !important;
  height: 2px !important;
  margin-top: -1px;
  border-radius: 1px !important;
  background: #FF8800 !important;
  box-shadow: 0 0 4px rgba(255, 136, 0, 0.7) !important;
}
.pp-wgk-switch-btn {
  border: 1px solid #111315 !important;
  border-radius: 3px !important;
  background: linear-gradient(180deg, #3A4148, #2A2F34) !important;
  color: #E3E8EC !important;
  box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.08) !important;
}
.pp-wgk-switch-rail {
  border-radius: 2px !important;
  background: #101214 !important;
  box-shadow: inset 0 2px 4px rgba(0, 0, 0, 0.8) !important;
}
.pp-wgk-switch-knob {
  border-radius: 1px !important;
  background: radial-gradient(circle at 35% 30%, #ffffff, #b6bdc8 55%, #535c69) !important;
}
.pp-wgk-switch-btn[aria-checked="true"] .pp-wgk-switch-rail {
  background: #4ADE80 !important;
  box-shadow: 0 0 8px rgba(74, 222, 128, 0.6) !important;
}
.pp-wgk-btn {
  border-radius: 3px !important;
  border: 1px solid #111315 !important;
  background: linear-gradient(180deg, #3E464D 0%, #32383E 50%, #2A2F34 100%) !important;
  color: #DDE3E8 !important;
  text-shadow: none !important;
  box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.1), 0 1px 2px rgba(0, 0, 0, 0.4) !important;
}
.pp-wgk-btn:hover {
  filter: brightness(1.12) !important;
  border-color: #111315 !important;
  box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.12) !important;
}
.pp-wgk-btns--push .pp-wgk-btn {
  border-radius: 2px !important;
  border-color: #111315 !important;
  background: linear-gradient(180deg, #3E464D 0%, #32383E 50%, #2A2F34 100%) !important;
  color: #E3E8EC !important;
  box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.1), 0 1px 2px rgba(0, 0, 0, 0.4) !important;
}
.pp-wgk-btns--push .pp-wgk-btn[aria-pressed="true"] {
  background: linear-gradient(180deg, #FFA033 0%, #FF8800 55%, #E07400 100%) !important;
  border-color: #111315 !important;
  color: #1B1205 !important;
  box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.35), 0 0 8px rgba(255, 136, 0, 0.45) !important;
}
.pp-wgk-btns--push .pp-wgk-btn[aria-pressed="true"] span { color: #1B1205 !important; }
.pp-wgk-btns:not(.pp-wgk-btns--push) .pp-wgk-btn[aria-pressed="true"] {
  background: linear-gradient(180deg, #FFA033 0%, #FF8800 55%, #E07400 100%) !important;
  border-color: #111315 !important;
  color: #1B1205 !important;
  box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.35), 0 0 8px rgba(255, 136, 0, 0.4) !important;
}
.pp-wgk-btns:not(.pp-wgk-btns--push) .pp-wgk-btn[aria-pressed="true"] span { color: #1B1205 !important; }
.pp-wgk-ledmeter-track {
  border: 1px solid #111315 !important;
  border-radius: 2px !important;
  background: #101214 !important;
  box-shadow: inset 0 2px 5px rgba(0, 0, 0, 0.8) !important;
}
.pp-wgk-ledmeter--vertical .pp-wgk-led,
.pp-wgk-ledmeter--horizontal .pp-wgk-led { border-radius: 1px !important; }
.pp-wgk-presetbar {
  border-radius: 999px !important;
  border: 1px solid #111315 !important;
  padding: 3px 4px !important;
  background: linear-gradient(180deg, #2E3338 0%, #23272B 100%) !important;
  box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.08), 0 1px 2px rgba(0, 0, 0, 0.45) !important;
}
.pp-wgk-preset-arrow {
  width: 25px !important;
  height: 25px !important;
  border-radius: 50% !important;
  border: 1px solid #111315 !important;
  background: linear-gradient(180deg, #3E454C, #2A2F34) !important;
  color: #FFB259 !important;
  text-shadow: none !important;
  box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.12), 0 1px 2px rgba(0, 0, 0, 0.45) !important;
}
.pp-wgk-preset-arrow:hover {
  background: linear-gradient(180deg, #FFA033, #E07400) !important;
  color: #1B1205 !important;
}
.pp-wgk-preset-select {
  height: 25px !important;
  border-radius: 999px !important;
  border: 1px solid #111315 !important;
  background: linear-gradient(180deg, #171A1C, #101214) !important;
  color: #E3E8EC !important;
  padding: 0 22px 0 11px !important;
  text-shadow: none !important;
  box-shadow: inset 0 1px 2px rgba(0, 0, 0, 0.75), 0 1px 0 rgba(255, 255, 255, 0.05) !important;
}
.pp-wgk-preset-select:focus-visible {
  outline: 2px solid #FF8800 !important;
  outline-offset: 1px;
}
.pp-wgk-preset-pick { border-radius: 999px; overflow: hidden; }
.pp-wgk-preset-select option,
.pp-wgk-preset-select optgroup { background: #282D32 !important; color: #E3E8EC !important; }
.pp-wgk-preset-pick::after { color: #FF8800 !important; text-shadow: none !important; }
.pp-wgk-preset-save {
  height: 25px !important;
  border-radius: 999px !important;
  border: 1px solid #111315 !important;
  background: linear-gradient(180deg, #FFA033 0%, #FF8800 52%, #E07400 100%) !important;
  color: #1B1205 !important;
  text-shadow: none !important;
  box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.35), 0 0 8px rgba(255, 136, 0, 0.3) !important;
}
.pp-wgk-preset-input {
  height: 25px !important;
  border-radius: 999px !important;
  border: 1px solid #111315 !important;
  background: #101214 !important;
  color: #ffffff !important;
  padding: 0 11px !important;
  box-shadow: inset 0 1px 2px rgba(0, 0, 0, 0.6) !important;
}
.pp-wgk-preset-input::placeholder { color: #7B868E !important; }
.pp-wgk-preset-confirm,
.pp-wgk-preset-cancel {
  height: 25px !important;
  border-radius: 999px !important;
  border: 1px solid #111315 !important;
  background: linear-gradient(180deg, #3E464D, #2A2F34) !important;
  color: #E3E8EC !important;
  box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.1) !important;
}
.pp-wgk-preset-confirm { background: linear-gradient(180deg, #FFA033, #E07400) !important; color: #1B1205 !important; }
`;
var CAP_STOPS = {
  obsidian: ["#6A737C", "#3A4148", "#15181A"],
  black: ["#565E66", "#2C3237", "#0C0E10"],
  bakelite: ["#FFB259", "#C96A00", "#4A2A04"],
  aluminum: ["#F2F5F7", "#C9D0D6", "#7B868E"],
  red: ["#FF9A8E", "#FF4D3D", "#7A1A12"],
  blue: ["#B8E4FF", "#3D9AD9", "#143A5A"],
  green: ["#B8F7CF", "#4ADE80", "#145A32"],
  navy: ["#8E9AA6", "#3A4652", "#131A21"],
  cream: ["#FFFFFF", "#E3E8EC", "#98A2AA"]
};
var WGK_ORANGE = "#FF8800";
var WGK_ORANGE_LIGHT = "#FFB259";
var WGK_GREEN = "#4ADE80";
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
function makeKnobSvg(cap, _accent, pointerColor, uid, defaultNorm = 0) {
  const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  svg.setAttribute("viewBox", "0 0 100 100");
  svg.setAttribute("class", "pp-wgk-knob-svg");
  svg.setAttribute("aria-hidden", "true");
  const stops = CAP_STOPS[cap] || CAP_STOPS.obsidian;
  const defAngle = -135 + clamp01(defaultNorm) * 270;
  const defA = polar(50, 50, 39.6, defAngle);
  const defB = polar(50, 50, 45.2, defAngle);
  const ticks = [];
  for (let i = 0; i <= 12; i++) {
    const deg = -135 + 270 * i / 12;
    const major = i % 2 === 0;
    const p0 = polar(50, 50, major ? 45.5 : 46.2, deg);
    const p1 = polar(50, 50, major ? 49 : 48.2, deg);
    ticks.push(`<line x1="${p0.x.toFixed(2)}" y1="${p0.y.toFixed(2)}" x2="${p1.x.toFixed(2)}" y2="${p1.y.toFixed(2)}" stroke="rgba(210,218,224,${major ? 0.7 : 0.36})" stroke-width="${major ? 1.5 : 1}" stroke-linecap="round"/>`);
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
      <linearGradient id="wgk-arc-${uid}" x1="10%" y1="90%" x2="90%" y2="10%">
        <stop offset="0%" stop-color="${WGK_ORANGE}"/>
        <stop offset="62%" stop-color="${WGK_ORANGE_LIGHT}"/>
        <stop offset="100%" stop-color="${WGK_GREEN}"/>
      </linearGradient>
    </defs>
    <circle cx="50" cy="50" r="41.5" fill="rgba(10,12,14,0.45)" stroke="rgba(255,255,255,0.14)" stroke-width="0.8"/>
    <g>${ticks.join("")}</g>
    <path d="${arcPath(50, 50, 41.5, -135, 135)}" fill="none" stroke="rgba(255,255,255,0.12)" stroke-width="4" stroke-linecap="round"/>
    <path class="pp-wgk-knob-arc-glow" d="" fill="none" stroke="url(#wgk-arc-${uid})" stroke-width="5.2" stroke-linecap="round" filter="url(#wgk-glow-${uid})" opacity="0.6"/>
    <path class="pp-wgk-knob-arc" d="" fill="none" stroke="url(#wgk-arc-${uid})" stroke-width="2.8" stroke-linecap="round"/>
    <line class="pp-wgk-knob-default" x1="${defA.x.toFixed(2)}" y1="${defA.y.toFixed(2)}" x2="${defB.x.toFixed(2)}" y2="${defB.y.toFixed(2)}" stroke="${WGK_GREEN}" stroke-width="2.1" stroke-linecap="round" filter="url(#wgk-glow-${uid})" opacity="0.95"/>
    <circle cx="50" cy="50" r="29" fill="rgba(8,10,12,0.65)"/>
    <circle cx="50" cy="50" r="27.5" fill="url(#wgk-body-${uid})" stroke="#0B0D0E" stroke-width="1.2"/>
    <path d="M 27 50 A 23 23 0 0 1 50 27 A 23 23 0 0 1 73 50 A 23 23 0 0 0 50 38 A 23 23 0 0 0 27 50 Z" fill="rgba(255,255,255,0.16)"/>
    <circle cx="50" cy="50" r="27.5" fill="none" stroke="rgba(255,255,255,0.22)" stroke-width="0.9"/>
    <circle cx="50" cy="50" r="20.5" fill="none" stroke="rgba(0,0,0,0.45)" stroke-width="0.8"/>
    <g class="pp-wgk-knob-pointer" transform="rotate(-135 50 50)">
      <line x1="50" y1="25.5" x2="50" y2="36.5" stroke="${pointerColor}" stroke-width="3.2" stroke-linecap="round"/>
      <circle cx="50" cy="24.2" r="2.2" fill="${WGK_GREEN}"/>
    </g>
  `;
  return svg;
}
var PRESET_DB_NAME = "riffbox-studio";
var PRESET_DB_VERSION = 3;
var PRESET_STORE = "kv";
var presetDbPromise = null;
function openPresetDb() {
  if (presetDbPromise) return presetDbPromise;
  presetDbPromise = new Promise((resolve) => {
    if (typeof indexedDB === "undefined") {
      resolve(null);
      return;
    }
    let settled = false;
    const done = (db) => {
      if (settled) return;
      settled = true;
      resolve(db);
    };
    try {
      const request = indexedDB.open(PRESET_DB_NAME, PRESET_DB_VERSION);
      request.onupgradeneeded = () => {
        const db = request.result;
        if (!db.objectStoreNames.contains("kv")) db.createObjectStore("kv");
        if (!db.objectStoreNames.contains("covers")) db.createObjectStore("covers");
        if (!db.objectStoreNames.contains("audioBlobs")) db.createObjectStore("audioBlobs");
        if (!db.objectStoreNames.contains("downloadedWams")) db.createObjectStore("downloadedWams");
      };
      request.onsuccess = () => done(request.result);
      request.onerror = () => done(null);
      request.onblocked = () => done(null);
      window.setTimeout(() => done(null), 3e3);
    } catch {
      done(null);
    }
  });
  return presetDbPromise;
}
function pluginPresetStorageKey(pluginId) {
  return `pluginUserPresets:${pluginId}`;
}
function sanitizePresetValues(raw) {
  const out = {};
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return out;
  for (const [key, value] of Object.entries(raw)) {
    const num = Number(value);
    if (key && Number.isFinite(num)) out[key] = num;
  }
  return out;
}
function sanitizeUserPresets(raw) {
  if (!Array.isArray(raw)) return [];
  const out = [];
  const seen = /* @__PURE__ */ new Set();
  for (let i = 0; i < raw.length; i++) {
    const item = raw[i];
    if (!item || typeof item !== "object") continue;
    const record = item;
    const name = typeof record.name === "string" ? record.name.trim().slice(0, 32) : "";
    if (!name) continue;
    const baseId = typeof record.id === "string" && record.id ? record.id : `p${i}`;
    let id = baseId;
    let n = 1;
    while (seen.has(id)) {
      n += 1;
      id = `${baseId}-${n}`;
    }
    seen.add(id);
    const createdAt = Number.isFinite(Number(record.createdAt)) ? Number(record.createdAt) : Date.now();
    out.push({ id, name, createdAt, values: sanitizePresetValues(record.values) });
  }
  return out;
}
function localPresetFallbackKey(pluginId) {
  return `riffbox:${pluginPresetStorageKey(pluginId)}`;
}
function readLocalUserPresets(pluginId) {
  try {
    const raw = window.localStorage.getItem(localPresetFallbackKey(pluginId));
    return raw ? sanitizeUserPresets(JSON.parse(raw)) : [];
  } catch {
    return [];
  }
}
function writeLocalUserPresets(pluginId, presets) {
  try {
    window.localStorage.setItem(localPresetFallbackKey(pluginId), JSON.stringify(presets));
    return true;
  } catch {
    return false;
  }
}
async function loadPluginUserPresets(pluginId) {
  const db = await openPresetDb();
  if (!db) return readLocalUserPresets(pluginId);
  return new Promise((resolve) => {
    try {
      const request = db.transaction(PRESET_STORE, "readonly").objectStore(PRESET_STORE).get(pluginPresetStorageKey(pluginId));
      request.onsuccess = () => resolve(sanitizeUserPresets(request.result));
      request.onerror = () => resolve(readLocalUserPresets(pluginId));
    } catch {
      resolve(readLocalUserPresets(pluginId));
    }
  });
}
async function savePluginUserPresets(pluginId, presets) {
  const db = await openPresetDb();
  if (!db) return writeLocalUserPresets(pluginId, presets);
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(PRESET_STORE, "readwrite");
      tx.objectStore(PRESET_STORE).put(JSON.parse(JSON.stringify(presets)), pluginPresetStorageKey(pluginId));
      tx.oncomplete = () => resolve(true);
      tx.onerror = () => resolve(writeLocalUserPresets(pluginId, presets));
      tx.onabort = () => resolve(writeLocalUserPresets(pluginId, presets));
    } catch {
      resolve(writeLocalUserPresets(pluginId, presets));
    }
  });
}
var presetControllersByNode = /* @__PURE__ */ new WeakMap();
var pendingPresetController = null;
var presetUid = 0;
function claimPresetController(node) {
  if (!node || typeof node !== "object" && typeof node !== "function") return null;
  const pending = pendingPresetController;
  if (pending && !pending.node) {
    pending.node = node;
    presetControllersByNode.set(node, pending);
    pendingPresetController = null;
    return pending;
  }
  return presetControllersByNode.get(node) ?? null;
}
function registerPresetControl(node, control) {
  if (!node) return;
  const controller = claimPresetController(node);
  if (controller) controller.addControl(control);
}
function registerPluginPresetControl(node, control) {
  if (!node || !control || typeof control.paramId !== "string" || !control.paramId) return;
  registerPresetControl(node, {
    paramId: control.paramId,
    getValue: control.getValue,
    apply: control.apply,
    defaultValue: Number.isFinite(control.defaultValue) ? Number(control.defaultValue) : 0
  });
}
function normalizeFactoryPresets(presets) {
  const out = [];
  const seen = /* @__PURE__ */ new Set();
  for (const raw of presets ?? []) {
    if (!raw || typeof raw.name !== "string") continue;
    const name = raw.name.trim().slice(0, 40) || "Preset";
    const lower = name.toLowerCase();
    if (seen.has(lower)) continue;
    seen.add(lower);
    out.push({ name, values: sanitizePresetValues(raw.values) });
  }
  if (!seen.has("init") && !seen.has("default")) out.unshift({ name: "Init", values: {} });
  return out;
}
function buildPresetBar(root, header, options) {
  const pluginId = (options.presetId || options.title || "plugin").trim() || "plugin";
  root.dataset.ppPluginId = pluginId;
  const factory = normalizeFactoryPresets(options.presets);
  let user = [];
  const controls = [];
  let activeKey = "__custom";
  let destroyed = false;
  let applying = false;
  let optionSignature = "";
  const bar = document.createElement("div");
  bar.className = "pp-wgk-presetbar";
  bar.setAttribute("role", "group");
  bar.setAttribute("aria-label", "Plugin presets");
  const prevBtn = document.createElement("button");
  prevBtn.type = "button";
  prevBtn.className = "pp-wgk-preset-arrow pp-wgk-preset-prev";
  prevBtn.textContent = "\u25C0";
  prevBtn.title = "Previous preset";
  prevBtn.setAttribute("aria-label", "Previous preset");
  const nextBtn = document.createElement("button");
  nextBtn.type = "button";
  nextBtn.className = "pp-wgk-preset-arrow pp-wgk-preset-next";
  nextBtn.textContent = "\u25B6";
  nextBtn.title = "Next preset";
  nextBtn.setAttribute("aria-label", "Next preset");
  const pick = document.createElement("span");
  pick.className = "pp-wgk-preset-pick";
  const select = document.createElement("select");
  select.className = "pp-wgk-preset-select";
  select.setAttribute("aria-label", "Preset");
  select.title = "Choose a factory or user preset";
  pick.appendChild(select);
  const saveBtn = document.createElement("button");
  saveBtn.type = "button";
  saveBtn.className = "pp-wgk-preset-save";
  saveBtn.textContent = "+ Save";
  saveBtn.title = "Save the current knob positions as a custom preset";
  saveBtn.setAttribute("aria-label", "Save current settings as a custom preset");
  bar.append(prevBtn, pick, nextBtn, saveBtn);
  const form = document.createElement("form");
  form.className = "pp-wgk-preset-form";
  form.hidden = true;
  const input = document.createElement("input");
  input.type = "text";
  input.className = "pp-wgk-preset-input";
  input.maxLength = 32;
  input.placeholder = "Preset name";
  input.setAttribute("aria-label", "New preset name");
  input.autocomplete = "off";
  input.spellcheck = false;
  const confirmBtn = document.createElement("button");
  confirmBtn.type = "submit";
  confirmBtn.className = "pp-wgk-preset-confirm";
  confirmBtn.textContent = "Save";
  const cancelBtn = document.createElement("button");
  cancelBtn.type = "button";
  cancelBtn.className = "pp-wgk-preset-cancel";
  cancelBtn.textContent = "Cancel";
  form.append(input, confirmBtn, cancelBtn);
  header.append(bar, form);
  const flatEntries = () => [
    ...factory.map((preset, index) => ({
      key: `f:${index}`,
      kind: "factory",
      name: preset.name,
      values: preset.values
    })),
    ...user.map((preset) => ({
      key: `u:${preset.id}`,
      kind: "user",
      name: preset.name,
      values: preset.values
    }))
  ];
  const uniqueControls = () => {
    const seen = /* @__PURE__ */ new Set();
    const out = [];
    for (const control of controls) {
      if (seen.has(control.paramId)) continue;
      seen.add(control.paramId);
      out.push(control);
    }
    return out;
  };
  const collectValues = () => {
    const out = {};
    for (const control of uniqueControls()) {
      const value = control.getValue();
      if (Number.isFinite(value)) out[control.paramId] = value;
    }
    return out;
  };
  const expectedValue = (values, control) => {
    if (Object.prototype.hasOwnProperty.call(values, control.paramId) && Number.isFinite(values[control.paramId])) {
      return values[control.paramId];
    }
    return control.defaultValue;
  };
  const matchesPreset = (entry) => {
    const list = uniqueControls();
    if (list.length === 0) return false;
    for (const control of list) {
      const actual = control.getValue();
      const expected = expectedValue(entry.values, control);
      if (!Number.isFinite(actual) || Math.abs(actual - expected) > Math.max(1e-4, Math.abs(expected) * 5e-4)) return false;
    }
    return true;
  };
  const paintSelect = () => {
    const signature = JSON.stringify([factory.map((p) => p.name), user.map((p) => [p.id, p.name])]);
    if (signature !== optionSignature) {
      optionSignature = signature;
      select.innerHTML = "";
      const custom = document.createElement("option");
      custom.value = "__custom";
      custom.textContent = "Custom";
      custom.disabled = true;
      select.appendChild(custom);
      const factoryGroup = document.createElement("optgroup");
      factoryGroup.label = "Factory Presets";
      factory.forEach((preset, index) => {
        const option = document.createElement("option");
        option.value = `f:${index}`;
        option.textContent = preset.name;
        factoryGroup.appendChild(option);
      });
      select.appendChild(factoryGroup);
      const userGroup = document.createElement("optgroup");
      userGroup.label = "User Saved Presets";
      if (user.length === 0) {
        const none = document.createElement("option");
        none.value = "__none";
        none.textContent = "No saved presets yet";
        none.disabled = true;
        userGroup.appendChild(none);
      } else {
        user.forEach((preset) => {
          const option = document.createElement("option");
          option.value = `u:${preset.id}`;
          option.textContent = preset.name;
          userGroup.appendChild(option);
        });
      }
      select.appendChild(userGroup);
    }
    select.value = activeKey;
    if (select.value !== activeKey) select.value = "__custom";
  };
  const detectActive = () => {
    if (applying || destroyed) return;
    const entries = flatEntries();
    const match = entries.find((entry) => matchesPreset(entry));
    activeKey = match ? match.key : "__custom";
    paintSelect();
  };
  const notifyHost = (name, kind, values) => {
    try {
      root.dispatchEvent(
        new CustomEvent("pp-wgk-preset", {
          bubbles: true,
          composed: true,
          detail: { pluginId, presetName: name, presetKind: kind, values: { ...values } }
        })
      );
    } catch {
    }
  };
  const applyEntry = (entry) => {
    applying = true;
    try {
      const targets = /* @__PURE__ */ new Map();
      for (const control of uniqueControls()) targets.set(control.paramId, expectedValue(entry.values, control));
      for (const control of controls) {
        const target = targets.get(control.paramId);
        if (target === void 0) continue;
        try {
          control.apply(target);
        } catch {
        }
      }
    } finally {
      applying = false;
    }
    activeKey = entry.key;
    paintSelect();
    notifyHost(entry.name, entry.kind, collectValues());
  };
  const cycle = (direction) => {
    const entries = flatEntries();
    if (entries.length === 0) return;
    const index = entries.findIndex((entry) => entry.key === activeKey);
    const nextIndex = index < 0 ? direction > 0 ? 0 : entries.length - 1 : (index + direction + entries.length) % entries.length;
    applyEntry(entries[nextIndex]);
    const active = select.value;
    select.value = active;
  };
  prevBtn.addEventListener("click", () => cycle(-1));
  nextBtn.addEventListener("click", () => cycle(1));
  select.addEventListener("change", () => {
    const entry = flatEntries().find((item) => item.key === select.value);
    if (entry) applyEntry(entry);
    else paintSelect();
  });
  let defaultName = "";
  const openForm = () => {
    const current = flatEntries().find((entry) => entry.key === activeKey);
    let candidate = `My Preset ${user.length + 1}`;
    if (current && current.name.toLowerCase() !== "init") candidate = `${current.name} Custom`;
    if (user.some((preset) => preset.name.toLowerCase() === candidate.toLowerCase())) candidate = `My Preset ${user.length + 1}`;
    defaultName = candidate;
    input.value = candidate;
    form.hidden = false;
    window.setTimeout(() => {
      try {
        input.focus({ preventScroll: true });
        input.select();
      } catch {
      }
    }, 0);
  };
  const closeForm = () => {
    form.hidden = true;
  };
  const flashSave = (text, ok) => {
    saveBtn.textContent = text;
    saveBtn.dataset.state = ok ? "saved" : "error";
    window.setTimeout(() => {
      if (destroyed) return;
      saveBtn.textContent = "+ Save";
      delete saveBtn.dataset.state;
    }, 1300);
  };
  const commitSave = async () => {
    const name = input.value.trim().slice(0, 32) || defaultName || `My Preset ${user.length + 1}`;
    const values = collectValues();
    const existing = user.find((preset) => preset.name.toLowerCase() === name.toLowerCase());
    let key = "";
    if (existing) {
      existing.values = values;
      existing.createdAt = Date.now();
      key = `u:${existing.id}`;
    } else {
      presetUid += 1;
      const id = `p${Date.now().toString(36)}${presetUid.toString(36)}`;
      user.push({ id, name, values, createdAt: Date.now() });
      key = `u:${id}`;
    }
    const saved = await savePluginUserPresets(pluginId, user);
    if (destroyed) return;
    closeForm();
    activeKey = key;
    paintSelect();
    flashSave(saved ? "Saved" : "Save failed", saved);
    notifyHost(name, "user", values);
  };
  saveBtn.addEventListener("click", () => {
    if (!form.hidden) {
      closeForm();
      return;
    }
    openForm();
  });
  cancelBtn.addEventListener("click", () => {
    closeForm();
    try {
      saveBtn.focus({ preventScroll: true });
    } catch {
    }
  });
  input.addEventListener("keydown", (event) => {
    if (event.key === "Escape") {
      event.preventDefault();
      closeForm();
    }
  });
  form.addEventListener("submit", (event) => {
    event.preventDefault();
    void commitSave();
  });
  const scheduleDetect = () => {
    window.setTimeout(detectActive, 0);
  };
  root.addEventListener("pointerup", scheduleDetect);
  root.addEventListener("keyup", scheduleDetect);
  root.addEventListener("wheel", () => window.setTimeout(detectActive, 30), { passive: true });
  const controller = {
    node: null,
    element: bar,
    addControl: (control) => {
      controls.push(control);
    }
  };
  pendingPresetController = controller;
  paintSelect();
  const reloadUserPresets = async () => {
    const list = await loadPluginUserPresets(pluginId);
    if (destroyed) return;
    user = list;
    const entries = flatEntries();
    if (activeKey.startsWith("u:") && !entries.some((entry) => entry.key === activeKey)) activeKey = "__custom";
    paintSelect();
    detectActive();
  };
  void reloadUserPresets();
  return {
    element: bar,
    destroy: () => {
      destroyed = true;
      if (pendingPresetController === controller) pendingPresetController = null;
      root.removeEventListener("pointerup", scheduleDetect);
      root.removeEventListener("keyup", scheduleDetect);
    }
  };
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
  const preset = buildPresetBar(root, header, options);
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
  return { root, body, header, titleEl, taglineEl, presetBar: preset.element };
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
var knobUid = 0;
function bindHostParamSetter(el, paramId, apply) {
  el.dataset.paramId = paramId;
  el.addEventListener("pp-wgk-host-set", (event) => {
    const value = event.detail?.value;
    if (typeof value === "number" && Number.isFinite(value)) apply(value);
  });
}
function notifyHostParameterInput(el, paramId, value) {
  try {
    el.dispatchEvent(
      new CustomEvent("pp-wgk-input", {
        bubbles: true,
        composed: true,
        detail: { paramId, value }
      })
    );
  } catch {
  }
}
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
  const accent = options.accent || WGK_ORANGE;
  const size = options.size || 70;
  const cap = options.cap || "obsidian";
  const pointerColor = options.pointerColor || (cap === "aluminum" || cap === "cream" ? "#1b2028" : WGK_ORANGE_LIGHT);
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
  const defaultNorm = normalizeParam(info, Number.isFinite(Number(info.defaultValue)) ? Number(info.defaultValue) : 0);
  const svg = makeKnobSvg(cap, accent, pointerColor, knobUid, defaultNorm);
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
  const auraEl = document.createElement("span");
  auraEl.className = "pp-wgk-knob-aura";
  auraEl.setAttribute("aria-hidden", "true");
  stage.insertBefore(auraEl, svg);
  if (node) registerReactiveKnob(node, wrap, stage, glowEl, arcEl, accent);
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
      notifyHostParameterInput(wrap, info.id, value);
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
  if (node) {
    registerPresetControl(node, {
      paramId: info.id,
      getValue: () => value,
      apply: (next) => setValue(next, true),
      defaultValue: def
    });
  }
  bindHostParamSetter(wrap, info.id, (next) => setValue(next, false));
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
  const accent = options.accent || WGK_ORANGE;
  const row = document.createElement("div");
  row.className = `pp-wgk-btns pp-wgk-btns--${options.variant || "segment"}`;
  row.style.setProperty("--wgk-accent", accent);
  const columns = Math.max(1, options.columns || labels.length || 1);
  row.style.setProperty("--wgk-btn-cols", String(columns));
  if (options.ariaLabel) row.setAttribute("role", "group");
  if (options.ariaLabel) row.setAttribute("aria-label", options.ariaLabel);
  const buttons = [];
  let index = clamp(Math.round(initialIndex), 0, Math.max(0, labels.length - 1));
  const defaultIndex = clamp(Math.round(options.defaultIndex ?? initialIndex), 0, Math.max(0, labels.length - 1));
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
  const setIndex = (next, fire = false) => {
    const clamped = clamp(Math.round(next), 0, Math.max(0, labels.length - 1));
    if (clamped === index) {
      paint();
      return;
    }
    index = clamped;
    paint();
    if (fire && options.onChange) options.onChange(index);
  };
  if (options.node && options.paramId) {
    const paramId = options.paramId;
    registerPresetControl(options.node, {
      paramId,
      getValue: () => index,
      apply: (next) => {
        const target = clamp(Math.round(next), 0, Math.max(0, labels.length - 1));
        setIndex(target, true);
        sendParameter(options.node, paramId, target);
      },
      defaultValue: defaultIndex
    });
  }
  paint();
  return {
    el: row,
    getIndex: () => index,
    setIndex
  };
}
var SPECTRUM_BINS = 32;
var WAVE_POINTS = 64;
var reactiveEngines = /* @__PURE__ */ new WeakMap();
function perfNow() {
  return typeof performance !== "undefined" && typeof performance.now === "function" ? performance.now() : Date.now();
}
function finiteClamp(value, lo = 0, hi = 1) {
  const n = Number(value);
  return Number.isFinite(n) ? clamp(n, lo, hi) : lo;
}
function createEngine(node) {
  const state = {
    level: 0,
    rms: 0,
    peak: 0,
    transient: 0,
    spring: 0,
    kick: 0,
    bass: 0,
    mid: 0,
    high: 0,
    spectrum: new Float32Array(SPECTRUM_BINS),
    wave: new Float32Array(WAVE_POINTS),
    active: false,
    analyser: null,
    time: 0
  };
  return {
    node,
    state,
    analyser: null,
    freq: null,
    timeBytes: null,
    timeFloat: null,
    triedAnalyser: false,
    lastSample: 0,
    prevPeak: 0,
    slowLevel: 0,
    spring: 0,
    springVel: 0,
    kick: 0,
    lastKick: 0,
    meterLevel: 0,
    meterPeak: 0,
    meterAt: 0,
    rawWave: []
  };
}
function attachAnalyser(engine) {
  if (engine.triedAnalyser) return;
  engine.triedAnalyser = true;
  const node = engine.node;
  let analyser = null;
  try {
    if (node && typeof node.getAnalyser === "function") {
      const provided = node.getAnalyser();
      if (provided && typeof provided.getByteFrequencyData === "function") analyser = provided;
    }
  } catch {
  }
  if (!analyser) {
    try {
      const ctx = node && node.context;
      if (ctx && typeof ctx.createAnalyser === "function" && typeof node.connect === "function") {
        const created = ctx.createAnalyser();
        created.fftSize = 512;
        created.smoothingTimeConstant = 0.78;
        created.minDecibels = -92;
        created.maxDecibels = -8;
        node.connect(created);
        analyser = created;
      }
    } catch {
      analyser = null;
    }
  }
  if (analyser) {
    engine.analyser = analyser;
    try {
      engine.freq = new Uint8Array(analyser.frequencyBinCount);
      engine.timeBytes = new Uint8Array(analyser.fftSize);
      engine.timeFloat = new Float32Array(analyser.fftSize);
    } catch {
      engine.analyser = null;
    }
  }
}
function readMeterLevels(engine, now) {
  if (now - engine.meterAt < 30) return;
  engine.meterAt = now;
  const node = engine.node;
  let state = null;
  try {
    if (node && typeof node.getMeterState === "function") state = node.getMeterState();
  } catch {
    state = null;
  }
  if (!state || typeof state !== "object") {
    engine.meterLevel = 0;
    engine.meterPeak = 0;
    return;
  }
  let level = 0;
  let peak = 0;
  const levelKeys = ["level", "fast", "slow", "left", "right", "outPeak", "outRms", "rms", "input", "env", "mid", "side", "l", "r", "peakL", "peakR"];
  for (const key of levelKeys) {
    const value = Number(state[key]);
    if (Number.isFinite(value) && value >= 0) level = Math.max(level, Math.min(1.5, value));
  }
  const peakKeys = ["peak", "transient", "clipped", "clip", "hit", "trigger", "gateEnv"];
  for (const key of peakKeys) {
    const value = Number(state[key]);
    if (Number.isFinite(value) && value >= 0) peak = Math.max(peak, Math.min(1.5, value));
  }
  if (peak === 0 && level > 0) peak = Math.min(1, level * 0.85);
  engine.meterLevel = finiteClamp(level);
  engine.meterPeak = finiteClamp(peak);
}
function sampleEngine(engine, now) {
  const state = engine.state;
  if (engine.lastSample > 0 && now - engine.lastSample < 5) return state;
  const dt = engine.lastSample > 0 ? clamp((now - engine.lastSample) / 1e3, 4e-3, 0.05) : 0.016;
  engine.lastSample = now;
  attachAnalyser(engine);
  readMeterLevels(engine, now);
  let rms = 0;
  let instPeak = 0;
  let bass = 0;
  let mid = 0;
  let high = 0;
  const analyser = engine.analyser;
  if (analyser) {
    try {
      if (engine.timeFloat) {
        analyser.getFloatTimeDomainData(engine.timeFloat);
        const data = engine.timeFloat;
        let sum = 0;
        let peak = 0;
        for (let i = 0; i < data.length; i++) {
          const v = data[i];
          sum += v * v;
          const a = v < 0 ? -v : v;
          if (a > peak) peak = a;
        }
        rms = Math.sqrt(sum / Math.max(1, data.length));
        instPeak = peak;
        const step = Math.max(1, Math.floor(data.length / WAVE_POINTS));
        for (let i = 0; i < WAVE_POINTS; i++) state.wave[i] = clamp(data[Math.min(data.length - 1, i * step)] || 0, -1, 1);
      } else if (engine.timeBytes) {
        analyser.getByteTimeDomainData(engine.timeBytes);
        const data = engine.timeBytes;
        let sum = 0;
        let peak = 0;
        for (let i = 0; i < data.length; i++) {
          const v = (data[i] - 128) / 128;
          sum += v * v;
          const a = v < 0 ? -v : v;
          if (a > peak) peak = a;
        }
        rms = Math.sqrt(sum / Math.max(1, data.length));
        instPeak = peak;
        const step = Math.max(1, Math.floor(data.length / WAVE_POINTS));
        for (let i = 0; i < WAVE_POINTS; i++) state.wave[i] = clamp(((data[Math.min(data.length - 1, i * step)] || 128) - 128) / 128, -1, 1);
      }
      if (engine.freq) {
        analyser.getByteFrequencyData(engine.freq);
        const bins = engine.freq.length;
        const bassEnd = Math.max(2, Math.floor(bins * 0.06));
        const midEnd = Math.max(bassEnd + 1, Math.floor(bins * 0.28));
        const highEnd = Math.max(midEnd + 1, Math.floor(bins * 0.82));
        const avg = (from, to) => {
          let sum = 0;
          const end = Math.min(bins, to);
          for (let i = from; i < end; i++) sum += engine.freq[i];
          return end > from ? sum / (end - from) / 255 : 0;
        };
        bass = avg(1, bassEnd);
        mid = avg(bassEnd, midEnd);
        high = avg(midEnd, highEnd);
        for (let i = 0; i < SPECTRUM_BINS; i++) {
          const u0 = i / SPECTRUM_BINS;
          const u1 = (i + 1) / SPECTRUM_BINS;
          const b0 = Math.max(1, Math.floor(1 + Math.pow(u0, 1.8) * (bins - 2)));
          const b1 = Math.max(b0 + 1, Math.floor(1 + Math.pow(u1, 1.8) * (bins - 2)));
          let top = 0;
          for (let b = b0; b < Math.min(bins, b1); b++) top = Math.max(top, engine.freq[b]);
          state.spectrum[i] = Math.pow(top / 255, 0.82);
        }
      }
    } catch {
    }
  }
  const rawLevel = clamp01(Math.max(rms * 2.8, engine.meterLevel));
  instPeak = clamp01(Math.max(instPeak * 1.35, engine.meterPeak, rawLevel * 0.82));
  const active = rawLevel > 0.014 || instPeak > 0.03;
  if (!analyser) {
    for (let i = 0; i < SPECTRUM_BINS; i++) {
      const target2 = active ? instPeak * Math.pow(1 - i / SPECTRUM_BINS, 0.8) * (0.55 + 0.45 * Math.sin(now * 4e-3 + i * 0.7)) : 0;
      state.spectrum[i] += (Math.max(0, target2) - state.spectrum[i]) * 0.25;
    }
  }
  const attack = clamp(dt * 28, 0.05, 0.7);
  const release = clamp(dt * 6.5, 0.02, 0.25);
  state.level += (rawLevel - state.level) * (rawLevel > state.level ? attack : release);
  state.rms = rms;
  state.peak = Math.max(instPeak, state.peak * Math.exp(-dt * 5.2));
  state.bass += (clamp01(bass * 1.25) - state.bass) * (bass > state.bass ? 0.45 : 0.16);
  state.mid += (clamp01(mid * 1.2) - state.mid) * (mid > state.mid ? 0.45 : 0.16);
  state.high += (clamp01(high * 1.35) - state.high) * (high > state.high ? 0.45 : 0.16);
  state.active = active;
  state.time = now / 1e3;
  engine.slowLevel += (rawLevel - engine.slowLevel) * (rawLevel > engine.slowLevel ? 0.12 : 0.045);
  const rise = Math.max(0, instPeak - engine.prevPeak);
  engine.prevPeak += (instPeak - engine.prevPeak) * (instPeak > engine.prevPeak ? 0.5 : 0.06);
  const transient = clamp01(Math.max(rise * 2.2, (instPeak - engine.slowLevel * 0.55) * 1.15));
  state.transient = transient;
  if (transient > 0.22 && now - engine.lastKick > 90) {
    engine.lastKick = now;
    engine.kick = Math.max(engine.kick, Math.min(1, transient * 1.15));
    engine.springVel += transient * 6.5;
  }
  engine.kick *= Math.exp(-dt * 4.8);
  const target = active ? state.level * 0.55 + state.peak * 0.65 : 0;
  engine.springVel += (target - engine.spring) * 170 * dt;
  engine.springVel *= Math.exp(-11 * dt);
  engine.spring += engine.springVel * dt;
  if (engine.spring < 0) {
    engine.spring = 0;
    engine.springVel = 0;
  } else if (engine.spring > 1.8) {
    engine.spring = 1.8;
  }
  state.spring = engine.spring;
  state.kick = clamp01(Math.max(engine.kick, engine.spring * 0.55));
  return state;
}
function ensureEngine(node) {
  if (!node || typeof node !== "object" && typeof node !== "function") {
    const fallback = createEngine(node);
    fallback.triedAnalyser = true;
    return fallback;
  }
  let engine = reactiveEngines.get(node);
  if (!engine) {
    engine = createEngine(node);
    reactiveEngines.set(node, engine);
  }
  return engine;
}
function getReactiveAudio(node) {
  const engine = ensureEngine(node);
  return sampleEngine(engine, perfNow());
}
var reactiveKnobs = [];
var reactiveMeterHandles = /* @__PURE__ */ new WeakMap();
var reactiveOverlayByCanvas = /* @__PURE__ */ new WeakMap();
var reactiveRoots = /* @__PURE__ */ new WeakMap();
var reactiveUiRaf = 0;
var reactiveUiIdleFrames = 0;
function registerReactiveKnob(node, el, stage, glowEl, arcEl, accent) {
  reactiveKnobs.push({ node, el, stage, glowEl, arcEl, accent, deadFrames: 0 });
  startReactiveUi();
}
function parseAccent(accent) {
  const value = (accent || WGK_ORANGE).trim();
  const hex = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(value);
  if (hex) {
    const raw = hex[1];
    if (raw.length === 3) return [parseInt(raw[0] + raw[0], 16), parseInt(raw[1] + raw[1], 16), parseInt(raw[2] + raw[2], 16)];
    return [parseInt(raw.slice(0, 2), 16), parseInt(raw.slice(2, 4), 16), parseInt(raw.slice(4, 6), 16)];
  }
  const rgb = /rgba?\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)/i.exec(value);
  if (rgb) return [Number(rgb[1]), Number(rgb[2]), Number(rgb[3])];
  return [255, 136, 0];
}
function rgba(accent, alpha) {
  const [r, g, b] = parseAccent(accent);
  return `rgba(${r},${g},${b},${clamp01(alpha).toFixed(3)})`;
}
function wrapCanvasReactive(canvas, binding) {
  if (!canvas || reactiveOverlayByCanvas.has(canvas) || canvas.dataset.ppReactive === "1" || canvas.classList.contains("pp-wgk-reactive-trail")) return;
  const parent = canvas.parentNode;
  if (!parent) return;
  canvas.dataset.ppReactive = "1";
  const wrap = document.createElement("div");
  wrap.className = "pp-wgk-reactive-wrap";
  parent.insertBefore(wrap, canvas);
  wrap.appendChild(canvas);
  const overlay = document.createElement("canvas");
  overlay.className = "pp-wgk-reactive-trail";
  overlay.setAttribute("aria-hidden", "true");
  overlay.width = Math.max(1, canvas.width || 480);
  overlay.height = Math.max(1, canvas.height || 200);
  wrap.appendChild(overlay);
  const item = {
    canvas,
    overlay,
    ctx: overlay.getContext("2d"),
    node: binding.node,
    accent: binding.accent,
    trails: [new Float32Array(WAVE_POINTS), new Float32Array(WAVE_POINTS), new Float32Array(WAVE_POINTS)],
    deadFrames: 0
  };
  binding.overlayList.push(item);
  reactiveOverlayByCanvas.set(canvas, item);
}
function bindReactiveRoot(root, node, accent, now) {
  let binding = reactiveRoots.get(root);
  if (!binding) {
    binding = { node, accent, lastScan: 0, childCount: -1, overlayList: [], meterList: [] };
    reactiveRoots.set(root, binding);
    root.classList.add("pp-wgk--reactive");
  } else {
    binding.node = node;
  }
  if (now - binding.lastScan > 350 || binding.childCount !== root.childElementCount) {
    binding.lastScan = now;
    binding.childCount = root.childElementCount;
    root.querySelectorAll("canvas").forEach((canvas) => wrapCanvasReactive(canvas, binding));
    binding.meterList = Array.from(root.querySelectorAll(".pp-wgk-ledmeter"));
  }
  binding.overlayList = binding.overlayList.filter((item) => item.canvas.isConnected && item.overlay.isConnected);
  return binding;
}
function drawReactiveOverlay(item, state, now) {
  const canvas = item.canvas;
  const overlay = item.overlay;
  const ctx = item.ctx;
  if (!ctx || !overlay.isConnected) return;
  if (overlay.width !== canvas.width || overlay.height !== canvas.height) {
    overlay.width = Math.max(1, canvas.width || 480);
    overlay.height = Math.max(1, canvas.height || 200);
  }
  const w = overlay.width;
  const h = overlay.height;
  ctx.clearRect(0, 0, w, h);
  const t = now / 1e3;
  const level = state.level;
  const peak = state.peak;
  const spring = Math.min(1.4, state.spring);
  const energy = clamp01(level * 0.62 + spring * 0.48 + peak * 0.18);
  const accent = WGK_ORANGE;
  item.trails.pop();
  const fresh = new Float32Array(WAVE_POINTS);
  for (let i = 0; i < WAVE_POINTS; i++) {
    const real = state.wave[i] || 0;
    const idle = Math.sin(t * 2.2 + i * 0.36) * 0.14 + Math.sin(t * 3.7 + i * 0.91) * 0.05;
    fresh[i] = real * (0.35 + peak * 0.9 + spring * 0.35) + idle * (state.active ? 0.25 : 0.55);
  }
  item.trails.unshift(fresh);
  if (item.trails.length > 3) item.trails.length = 3;
  ctx.save();
  ctx.globalCompositeOperation = "lighter";
  const midY = h * 0.58;
  const amp = h * (0.04 + Math.min(0.14, energy * 0.1 + peak * 0.055));
  for (let layer = item.trails.length - 1; layer >= 0; layer--) {
    const trail = item.trails[layer];
    const alpha = (0.1 + energy * 0.32) * (1 - layer * 0.3);
    ctx.beginPath();
    for (let i = 0; i < WAVE_POINTS; i++) {
      const x = i / (WAVE_POINTS - 1) * w;
      const y = midY + trail[i] * amp;
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.strokeStyle = rgba(accent, alpha);
    ctx.lineWidth = Math.max(0.7, (0.8 + energy * 1.35) * (1 - layer * 0.2) * (w / 480));
    ctx.lineJoin = "round";
    ctx.shadowColor = accent;
    ctx.shadowBlur = 4 + peak * 8 + spring * 5;
    ctx.stroke();
  }
  const bars = SPECTRUM_BINS;
  const gap = Math.max(1, w * 35e-4);
  const barW = Math.max(1.2, (w - gap * (bars - 1)) / bars - gap);
  const maxBar = h * (0.06 + Math.min(0.2, energy * 0.15 + spring * 0.06));
  for (let i = 0; i < bars; i++) {
    let s = state.spectrum[i] || 0;
    if (!state.active && s < 0.01) s = 0.05 + 0.05 * Math.max(0, Math.sin(t * 2.4 + i * 0.55));
    const shaped = Math.pow(clamp01(s), 0.85) * (0.35 + energy * 0.75);
    const bh = Math.max(1, shaped * maxBar);
    const x = i * (barW + gap);
    const grad = ctx.createLinearGradient(0, h, 0, h - bh);
    grad.addColorStop(0, rgba(WGK_ORANGE, 0.08 + energy * 0.18));
    grad.addColorStop(0.65, rgba(WGK_GREEN, 0.2 + energy * 0.3));
    grad.addColorStop(1, `rgba(74,222,128,${(0.16 + energy * 0.42).toFixed(3)})`);
    ctx.fillStyle = grad;
    ctx.shadowColor = accent;
    ctx.shadowBlur = 2 + peak * 5;
    ctx.fillRect(x, h - bh, barW, bh);
  }
  ctx.restore();
}
function tickReactiveUi(now) {
  reactiveUiRaf = 0;
  let connected = false;
  for (let i = reactiveKnobs.length - 1; i >= 0; i--) {
    const item = reactiveKnobs[i];
    if (!item.el.isConnected) {
      item.deadFrames += 1;
      if (item.deadFrames > 90) reactiveKnobs.splice(i, 1);
      continue;
    }
    item.deadFrames = 0;
    connected = true;
    const root = item.el.closest(".pp-wgk");
    if (root) bindReactiveRoot(root, item.node, item.accent, now);
    const state = getReactiveAudio(item.node);
    const pulse = clamp01(state.level * 0.52 + state.peak * 0.42 + state.kick * 0.55);
    const spring = clamp(state.spring, 0, 1.4);
    item.stage.style.setProperty("--wgk-pulse", pulse.toFixed(3));
    item.stage.style.setProperty("--wgk-spring", spring.toFixed(3));
    item.stage.classList.toggle("is-hot", pulse > 0.3 || state.kick > 0.25);
    if (item.glowEl) {
      item.glowEl.style.opacity = clamp(0.28 + state.level * 0.32 + spring * 0.45, 0, 1).toFixed(3);
      item.glowEl.style.strokeWidth = (4.4 + Math.min(3.6, spring * 2.6)).toFixed(2);
    }
    if (item.arcEl) item.arcEl.style.filter = spring > 0.15 ? `drop-shadow(0 0 ${(2 + spring * 6).toFixed(1)}px ${item.accent})` : "";
  }
  reactiveKnobs.forEach((item) => {
    if (!item.el.isConnected) return;
    const root = item.el.closest(".pp-wgk");
    if (!root) return;
    const binding = reactiveRoots.get(root);
    if (!binding) return;
    const state = getReactiveAudio(binding.node);
    root.style.setProperty("--wgk-level", state.level.toFixed(3));
    root.style.setProperty("--wgk-peak", state.peak.toFixed(3));
    root.classList.toggle("pp-wgk--live", state.active);
    for (const overlayItem of binding.overlayList) {
      if (!overlayItem.overlay.isConnected) continue;
      if (overlayItem.canvas.offsetParent === null) continue;
      connected = true;
      drawReactiveOverlay(overlayItem, state, now);
    }
    for (const meterEl of binding.meterList) {
      if (!meterEl.isConnected) continue;
      const handle = reactiveMeterHandles.get(meterEl);
      if (!handle) continue;
      const lastSet = Number(meterEl.dataset.ppSet || "0");
      if (now - lastSet > 160) handle.set(state.level, Math.max(state.peak, state.kick));
      meterEl.style.setProperty("--wgk-pulse", clamp01(state.level * 0.5 + state.kick * 0.7).toFixed(3));
    }
  });
  if (connected) {
    reactiveUiIdleFrames = 0;
    reactiveUiRaf = requestAnimationFrame(tickReactiveUi);
  } else {
    reactiveUiIdleFrames += 1;
    if (reactiveUiIdleFrames < 40) reactiveUiRaf = requestAnimationFrame(tickReactiveUi);
  }
}
function startReactiveUi() {
  if (typeof requestAnimationFrame !== "function") return;
  if (reactiveUiRaf) return;
  reactiveUiIdleFrames = 0;
  reactiveUiRaf = requestAnimationFrame(tickReactiveUi);
}

// plugins-src/beatgate-matrix-gui.js
var ACCENT = "#fb923c";
var TAU = 6.283185307179586;
var CURVE_LABELS = ["Ramp", "Swell", "Bounce", "Turntable"];
var PRESETS = [
  { name: "1/2 Gate", gates: [1, 1, 0, 0, 1, 1, 0, 0, 1, 1, 0, 0, 1, 1, 0, 0], reverse: 0, scratch: 0, curve: 0 },
  { name: "Trance Gate", gates: [1, 0, 1, 1, 0, 1, 0, 1, 1, 0, 1, 0, 1, 1, 0, 1], reverse: 0, scratch: 0, curve: 0 },
  { name: "Reverse", gates: [1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1], reverse: 1, scratch: 0, curve: 0 },
  { name: "Turntable", gates: [1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1], reverse: 0, scratch: 1, curve: 3 }
];
var guiWarpCurve = (u, curve, scratch) => {
  const s = Math.max(0, Math.min(1, scratch));
  if (s <= 1e-4) return u;
  if (curve === 0) return Math.pow(u, 1 + 2.2 * s);
  if (curve === 1) return 1 - Math.pow(1 - u, 1 + 2.2 * s);
  if (curve === 2) return Math.max(0, Math.min(1, u + 0.35 * s * Math.sin(TAU * u)));
  return Math.max(0, Math.min(1, u + 0.28 * s * Math.sin(TAU * 2 * u)));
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
    console.warn("BeatGate Matrix GUI could not read parameters", err);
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
  const sendMany = (patch) => {
    const payload = {};
    for (const [id, value] of Object.entries(patch)) {
      if (!infos.get(id) || !Number.isFinite(value)) continue;
      payload[id] = { id, value, normalized: false };
    }
    if (Object.keys(payload).length === 0) return;
    Promise.resolve(node.setParameterValues(payload)).catch(() => void 0);
  };
  const send = (id, value) => sendMany({ [id]: value });
  const clamp012 = (v) => Math.max(0, Math.min(1, Number.isFinite(v) ? v : 0));
  let gates = Array.from({ length: 16 }, (_, i) => initial(`g${i}`) >= 0.5 ? 1 : 0);
  let curCurve = Math.max(0, Math.min(3, Math.round(initial("curve"))));
  let activePreset = 0;
  const plate = createFaceplate({
    title: "BeatGate Matrix",
    subtitle: "16-STEP GATE",
    tagline: "Touch-editable 16-step neon gate matrix with playhead sync, reverse buffer and scratch pitch envelopes.",
    accent: ACCENT,
    variant: "obsidian",
    screws: true,
    presetId: DESCRIPTOR.identifier,
    presets: [
      { name: "1/2 Bar Sidechain Pump", values: { tempo: 120, reverse: 0, scratch: 0, curve: 1, g0: 1, g1: 1, g2: 1, g3: 1, g4: 1, g5: 1, g6: 1, g7: 1, g8: 0, g9: 0, g10: 0, g11: 0, g12: 0, g13: 0, g14: 0, g15: 0 } },
      { name: "Clean Gate", values: { tempo: 120, reverse: 0, scratch: 0, curve: 0, g0: 1, g1: 1, g2: 1, g3: 1, g4: 1, g5: 1, g6: 1, g7: 1, g8: 1, g9: 1, g10: 1, g11: 1, g12: 1, g13: 1, g14: 1, g15: 1 } },
      { name: "Reverse Swell", values: { tempo: 120, reverse: 1, scratch: 0.25, curve: 1, g0: 1, g1: 1, g2: 1, g3: 1, g4: 0, g5: 0, g6: 0, g7: 0, g8: 1, g9: 1, g10: 1, g11: 1, g12: 0, g13: 0, g14: 0, g15: 0 } },
      { name: "Tape Scratch", values: { tempo: 100, reverse: 0.5, scratch: 0.85, curve: 3, g0: 1, g1: 1, g2: 1, g3: 0, g4: 1, g5: 1, g6: 0, g7: 0, g8: 1, g9: 1, g10: 1, g11: 0, g12: 1, g13: 0, g14: 0, g15: 0 } },
      { name: "Bounce Stutter", values: { tempo: 140, reverse: 0.2, scratch: 0.45, curve: 2, g0: 1, g1: 1, g2: 0, g3: 1, g4: 1, g5: 0, g6: 1, g7: 0, g8: 1, g9: 1, g10: 0, g11: 1, g12: 1, g13: 0, g14: 1, g15: 0 } },
      { name: "Slow Chop", values: { tempo: 85, reverse: 0.75, scratch: 0.1, curve: 0, g0: 1, g1: 1, g2: 1, g3: 1, g4: 0, g5: 0, g6: 0, g7: 0, g8: 1, g9: 1, g10: 0, g11: 0, g12: 0, g13: 0, g14: 0, g15: 0 } },
      { name: "Trance Gate", values: { tempo: 138, reverse: 0, scratch: 0, curve: 0, g0: 1, g1: 0, g2: 1, g3: 0, g4: 1, g5: 1, g6: 0, g7: 1, g8: 1, g9: 0, g10: 1, g11: 0, g12: 0, g13: 1, g14: 1, g15: 0 } },
      { name: "1/4 Pump", values: { tempo: 128, reverse: 0, scratch: 0, curve: 0, g0: 1, g1: 1, g2: 1, g3: 0, g4: 1, g5: 1, g6: 1, g7: 0, g8: 1, g9: 1, g10: 1, g11: 0, g12: 1, g13: 1, g14: 1, g15: 0 } }
    ]
  });
  const root = plate.root;
  const body = plate.body;
  root.classList.add("pp-bgm");
  root.style.background = "radial-gradient(120% 90% at 20% 0%, rgba(146, 64, 14, 0.32), transparent 58%), linear-gradient(160deg, #1b120c 0%, #090706 52%, #160e0a 100%)";
  ensureGuiStyles(
    "pp-bgm-style",
    `.pp-bgm-canvas{display:block;width:100%;height:auto;border-radius:13px;border:1px solid rgba(251,146,60,0.24);background:#0b0705;touch-action:none;cursor:crosshair;box-shadow:inset 0 1px 0 rgba(255,255,255,0.08), 0 8px 18px rgba(0,0,0,0.4);}
.pp-bgm-presets{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:5px;min-width:0;}
.pp-bgm-preset{display:flex;flex-direction:column;align-items:center;gap:3px;min-width:0;min-height:52px;padding:4px 3px 3px;border:1px solid rgba(255,255,255,0.1);border-radius:9px;background:linear-gradient(180deg, rgba(255,255,255,0.06), rgba(0,0,0,0.18));color:#b8aa9c;font-family:inherit;font-size:8px;font-weight:700;letter-spacing:0.02em;cursor:pointer;touch-action:manipulation;overflow:hidden;}
.pp-bgm-preset canvas{display:block;width:100%;height:22px;border-radius:4px;background:rgba(0,0,0,0.35);}
.pp-bgm-preset span{display:block;width:100%;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;text-align:center;}
.pp-bgm-preset[aria-pressed="true"]{border-color:#fb923c;color:#fff7ed;background:linear-gradient(180deg, rgba(251,146,60,0.24), rgba(124,45,18,0.24));box-shadow:0 0 12px rgba(251,146,60,0.28), inset 0 1px 0 rgba(255,255,255,0.2);}
@media (max-width:350px){.pp-bgm .pp-wgk-title-wrap{flex-basis:100%;}.pp-bgm .pp-wgk-subtitle{text-align:left;}.pp-bgm .pp-wgk-btns .pp-wgk-btn{padding-left:2px;padding-right:2px;font-size:8px;letter-spacing:0;}}`
  );
  const canvas = document.createElement("canvas");
  canvas.width = 480;
  canvas.height = 195;
  canvas.className = "pp-bgm-canvas";
  canvas.setAttribute("aria-label", "BeatGate Matrix touch-editable 16-step gate editor");
  body.appendChild(canvas);
  body.appendChild(createSectionTitle("Preset Curves"));
  const presetRow = document.createElement("div");
  presetRow.className = "pp-bgm-presets";
  const presetButtons = [];
  const paintPresets = () => {
    presetButtons.forEach((entry, idx) => {
      entry.btn.setAttribute("aria-pressed", String(idx === activePreset));
    });
  };
  PRESETS.forEach((preset, index) => {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "pp-bgm-preset";
    btn.title = preset.name;
    btn.setAttribute("aria-label", `${preset.name} preset`);
    const thumb = document.createElement("canvas");
    thumb.width = 96;
    thumb.height = 28;
    const label = document.createElement("span");
    label.textContent = preset.name;
    btn.append(thumb, label);
    const tctx = thumb.getContext("2d");
    if (tctx) {
      const tw = thumb.width;
      const th = thumb.height;
      tctx.clearRect(0, 0, tw, th);
      tctx.fillStyle = "rgba(251,146,60,0.08)";
      tctx.fillRect(0, 0, tw, th);
      for (let i = 0; i < 16; i++) {
        const open = preset.gates[i] === 1;
        let u = (i + 0.5) / 16;
        if (preset.reverse > 0.5) u = 1 - u;
        const env = open ? guiWarpCurve(u, preset.curve, preset.scratch) : 0;
        const bh = open ? 5 + env * (th - 9) : 2;
        const x = 3 + i * ((tw - 6) / 16);
        const bw = (tw - 6) / 16 - 1.4;
        tctx.fillStyle = open ? preset.reverse > 0.5 ? "#f9a8d4" : preset.scratch > 0.5 ? "#c4b5fd" : "#fb923c" : "rgba(255,255,255,0.14)";
        tctx.fillRect(x, th - 2 - bh, bw, bh);
      }
    }
    btn.addEventListener("click", () => {
      activePreset = index;
      gates = preset.gates.slice();
      curCurve = preset.curve;
      curveRow.setIndex(curCurve);
      const patch = { reverse: preset.reverse, scratch: preset.scratch, curve: preset.curve };
      for (let i = 0; i < 16; i++) patch[`g${i}`] = gates[i];
      sendMany(patch);
      paintPresets();
      updateReadout();
    });
    presetButtons.push({ btn });
    presetRow.appendChild(btn);
  });
  body.appendChild(presetRow);
  body.appendChild(createSectionTitle("Pitch Envelope"));
  const curveRow = createButtonRow(CURVE_LABELS, curCurve, {
    accent: ACCENT,
    variant: "key",
    columns: 4,
    ariaLabel: "Pitch envelope curve",
    node,
    paramId: "curve",
    defaultIndex: Math.round(infos.get("curve")?.defaultValue ?? 0),
    onChange: (index) => {
      curCurve = index;
      activePreset = -1;
      send("curve", index);
      paintPresets();
      updateReadout();
    }
  });
  body.appendChild(curveRow.el);
  if (infos.get("tempo")) infos.get("tempo").format = (v) => `${Math.round(v)} BPM`;
  if (infos.get("reverse")) infos.get("reverse").format = (v) => `${Math.round(v * 100)}%`;
  if (infos.get("scratch")) infos.get("scratch").format = (v) => `${Math.round(v * 100)}%`;
  body.appendChild(createSectionTitle("Transport"));
  const grid = createGrid(3, { gap: "6px 8px", narrowCols: 3 });
  const rows = /* @__PURE__ */ new Map();
  const controls = [];
  const addKnob = (id, accent) => {
    const info = infos.get(id);
    if (!info) return;
    const knob = createKnob(node, info, initial(id), { accent, size: 58, cap: "obsidian" });
    rows.set(id, knob);
    controls.push({ id, knob });
    grid.appendChild(knob.el);
  };
  addKnob("tempo", ACCENT);
  addKnob("reverse", "#f472b6");
  addKnob("scratch", "#a78bfa");
  body.appendChild(grid);
  const valueOf = (id, fallback) => {
    const knob = rows.get(id);
    return knob && Number.isFinite(knob.getValue()) ? knob.getValue() : initial(id) || fallback;
  };
  const updateReadout = () => {
    readoutMain.textContent = `${Math.round(valueOf("tempo", 120))} BPM \xB7 ${CURVE_LABELS[curCurve]} \xB7 ${gates.reduce((a, b) => a + b, 0)}/16 OPEN`;
    readoutTag.textContent = activePreset >= 0 ? PRESETS[activePreset].name.toUpperCase() : "CUSTOM";
  };
  const gateDefaults = [1, 1, 0, 0, 1, 1, 0, 0, 1, 1, 0, 0, 1, 1, 0, 0];
  for (let i = 0; i < 16; i++) {
    const idx = i;
    registerPluginPresetControl(node, {
      paramId: `g${idx}`,
      defaultValue: Number(infos.get(`g${idx}`)?.defaultValue ?? gateDefaults[idx]),
      getValue: () => gates[idx],
      apply: (value) => {
        const next = value >= 0.5 ? 1 : 0;
        gates[idx] = next;
        activePreset = -1;
        send(`g${idx}`, next);
        paintPresets();
        updateReadout();
      }
    });
  }
  const strip = document.createElement("div");
  strip.style.cssText = 'display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:4px 8px;min-width:0;padding:6px 9px;border-radius:9px;border:1px solid rgba(251,146,60,0.2);background:rgba(0,0,0,0.28);font-family:"JetBrains Mono",ui-monospace,monospace;';
  const readoutMain = document.createElement("span");
  readoutMain.style.cssText = "flex:1 1 auto;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-size:9px;font-weight:700;color:#fff1e6;";
  const readoutTag = document.createElement("span");
  readoutTag.style.cssText = "flex:none;white-space:nowrap;font-size:8px;font-weight:700;letter-spacing:0.08em;color:#fdba74;";
  strip.append(readoutMain, readoutTag);
  body.insertBefore(strip, canvas);
  paintPresets();
  updateReadout();
  const onAutomation = (event) => {
    const data = event && event.detail && event.detail.data;
    if (!data || !data.id) return;
    const info = infos.get(data.id);
    if (!info) return;
    let value = Number(data.value);
    if (!Number.isFinite(value)) return;
    if (data.normalized) value = info.minValue + value * (info.maxValue - info.minValue);
    for (const item of controls) {
      if (item.id === data.id) item.knob.setFromCode(value);
    }
    if (/^g\d+$/.test(data.id)) {
      const idx = parseInt(data.id.slice(1), 10);
      if (idx >= 0 && idx < 16) {
        gates[idx] = value >= 0.5 ? 1 : 0;
        activePreset = -1;
        paintPresets();
      }
    } else if (data.id === "curve") {
      curCurve = Math.max(0, Math.min(3, Math.round(value)));
      curveRow.setIndex(curCurve);
    }
    if (data.id === "reverse" || data.id === "scratch") activePreset = -1;
    paintPresets();
    updateReadout();
  };
  node.addEventListener("wam-automation", onAutomation);
  const ctx = canvas.getContext("2d");
  const PAD_L = 18;
  const PAD_R = 18;
  const PAD_T = 24;
  const PAD_B = 24;
  let dragging = false;
  let dragValue = 1;
  let dragLast = -1;
  let raf = 0;
  let alive = true;
  let shownPhase = 0;
  let lastStep = -1;
  let t = 0;
  const colFromEvent = (event) => {
    const rect = canvas.getBoundingClientRect();
    if (!rect.width || !rect.height) return -1;
    const x = (event.clientX - rect.left) / rect.width * canvas.width;
    const plotW = canvas.width - PAD_L - PAD_R;
    const idx = Math.floor((x - PAD_L) / plotW * 16);
    return idx >= 0 && idx < 16 ? idx : -1;
  };
  const applyGate = (idx) => {
    if (idx < 0 || idx >= 16) return;
    if (gates[idx] === dragValue) return;
    gates[idx] = dragValue;
    activePreset = -1;
    send(`g${idx}`, dragValue);
    paintPresets();
    updateReadout();
  };
  const onPointerDown = (event) => {
    const idx = colFromEvent(event);
    if (idx < 0) return;
    dragging = true;
    dragLast = idx;
    dragValue = gates[idx] ? 0 : 1;
    try {
      canvas.setPointerCapture(event.pointerId);
    } catch {
    }
    applyGate(idx);
    event.preventDefault();
  };
  const onPointerMove = (event) => {
    if (!dragging) return;
    const idx = colFromEvent(event);
    if (idx < 0 || idx === dragLast) return;
    dragLast = idx;
    applyGate(idx);
    event.preventDefault();
  };
  const onPointerUp = () => {
    dragging = false;
    dragLast = -1;
  };
  canvas.addEventListener("pointerdown", onPointerDown);
  canvas.addEventListener("pointermove", onPointerMove);
  canvas.addEventListener("pointerup", onPointerUp);
  canvas.addEventListener("pointercancel", onPointerUp);
  const draw = () => {
    if (!alive) return;
    t += 0.016;
    const meter = typeof node.getMeterState === "function" ? node.getMeterState() : { step: 0, phase: 0, gateEnv: 0, reverse: 0, scratch: 0, curve: curCurve };
    const mStep = Number.isFinite(meter.step) ? (Math.round(meter.step) % 16 + 16) % 16 : 0;
    const mPhase = clamp012(meter.phase);
    let diff = mPhase - shownPhase;
    if (diff < -0.5) diff += 1;
    else if (diff > 0.5) diff -= 1;
    shownPhase = (shownPhase + diff * 0.35 + 1) % 1;
    if (mStep !== lastStep) lastStep = mStep;
    const w = canvas.width;
    const h = canvas.height;
    if (!ctx) {
      raf = requestAnimationFrame(draw);
      return;
    }
    ctx.clearRect(0, 0, w, h);
    const bg = ctx.createLinearGradient(0, 0, 0, h);
    bg.addColorStop(0, "#1a0e08");
    bg.addColorStop(0.55, "#090605");
    bg.addColorStop(1, "#120a07");
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);
    const plotW = w - PAD_L - PAD_R;
    const plotH = h - PAD_T - PAD_B;
    const colW = plotW / 16;
    const baseY = PAD_T + plotH;
    const reverseAmt = Math.max(clamp012(Number.isFinite(meter.reverse) ? meter.reverse : 0), valueOf("reverse", 0));
    const scratchAmt = Math.max(clamp012(Number.isFinite(meter.scratch) ? meter.scratch : 0), valueOf("scratch", 0));
    const gateEnv = clamp012(Number.isFinite(meter.gateEnv) ? meter.gateEnv : 0);
    ctx.lineWidth = 1;
    for (let i = 0; i <= 4; i++) {
      const x = PAD_L + plotW * i / 4;
      ctx.strokeStyle = i === 0 || i === 4 ? "rgba(251,146,60,0.3)" : "rgba(251,146,60,0.12)";
      ctx.beginPath();
      ctx.moveTo(x, PAD_T);
      ctx.lineTo(x, PAD_T + plotH);
      ctx.stroke();
    }
    for (let i = 0; i <= 2; i++) {
      const y = PAD_T + plotH * i / 2;
      ctx.strokeStyle = "rgba(255,255,255,0.06)";
      ctx.beginPath();
      ctx.moveTo(PAD_L, y);
      ctx.lineTo(PAD_L + plotW, y);
      ctx.stroke();
    }
    const heights = [];
    for (let i = 0; i < 16; i++) {
      let u = (i + 0.5) / 16;
      if (reverseAmt > 0.5) u = 1 - u;
      const env = gates[i] ? guiWarpCurve(u, curCurve, scratchAmt) : 0;
      const norm = gates[i] ? 0.28 + 0.68 * env : 0.055;
      heights.push(norm);
      const bh = Math.max(3, norm * (plotH - 8));
      const x = PAD_L + i * colW + 2.5;
      const bw = Math.max(2, colW - 5);
      const y = baseY - bh;
      const active = i === mStep;
      if (gates[i]) {
        ctx.save();
        ctx.shadowColor = reverseAmt > 0.5 ? "rgba(244,114,182,0.75)" : scratchAmt > 0.08 ? "rgba(167,139,250,0.7)" : "rgba(251,146,60,0.85)";
        ctx.shadowBlur = active ? 14 : 8;
        const barGrad = ctx.createLinearGradient(0, y, 0, baseY);
        if (reverseAmt > 0.5) {
          barGrad.addColorStop(0, "#fbcfe8");
          barGrad.addColorStop(0.45, "#f472b6");
          barGrad.addColorStop(1, "#831843");
        } else if (scratchAmt > 0.08) {
          barGrad.addColorStop(0, "#ddd6fe");
          barGrad.addColorStop(0.5, "#a78bfa");
          barGrad.addColorStop(1, "#4c1d95");
        } else {
          barGrad.addColorStop(0, "#fed7aa");
          barGrad.addColorStop(0.42, "#fb923c");
          barGrad.addColorStop(1, "#9a3412");
        }
        ctx.fillStyle = barGrad;
        if (ctx.roundRect) {
          ctx.beginPath();
          ctx.roundRect(x, y, bw, bh, Math.min(5, bw / 2));
          ctx.fill();
        } else {
          ctx.fillRect(x, y, bw, bh);
        }
        ctx.restore();
        ctx.fillStyle = "rgba(255,247,237,0.92)";
        ctx.fillRect(x + 1, y + 0.5, Math.max(1, bw - 2), 1.6);
      } else {
        ctx.fillStyle = "rgba(255,255,255,0.1)";
        ctx.fillRect(x, baseY - bh, bw, bh);
        ctx.fillStyle = "rgba(255,255,255,0.22)";
        ctx.fillRect(x, baseY - 2, bw, 2);
      }
    }
    ctx.beginPath();
    for (let i = 0; i < 16; i++) {
      const x = PAD_L + (i + 0.5) * colW;
      const y = baseY - heights[i] * (plotH - 8);
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.strokeStyle = "rgba(253,186,116,0.55)";
    ctx.lineWidth = 1.2;
    ctx.stroke();
    const cursorX = PAD_L + (mStep + shownPhase) / 16 * plotW;
    ctx.fillStyle = "rgba(251,146,60,0.13)";
    ctx.fillRect(PAD_L + mStep * colW, PAD_T, colW, plotH);
    ctx.save();
    ctx.strokeStyle = "rgba(255,247,237,0.92)";
    ctx.lineWidth = 1.7;
    ctx.shadowColor = "rgba(255,237,213,0.8)";
    ctx.shadowBlur = 8;
    ctx.beginPath();
    ctx.moveTo(cursorX, PAD_T);
    ctx.lineTo(cursorX, PAD_T + plotH);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(cursorX, PAD_T, 3.4, 0, Math.PI * 2);
    ctx.fillStyle = "#fff7ed";
    ctx.fill();
    ctx.restore();
    ctx.font = '700 7px "JetBrains Mono", ui-monospace, monospace';
    ctx.textAlign = "center";
    ctx.textBaseline = "top";
    for (let i = 0; i < 16; i++) {
      if (i % 4 === 0 || i === mStep) {
        ctx.fillStyle = i === mStep ? "#fff7ed" : "rgba(253,186,116,0.58)";
        ctx.fillText(String(i + 1), PAD_L + (i + 0.5) * colW, baseY + 6);
      }
    }
    ctx.textAlign = "left";
    ctx.textBaseline = "top";
    ctx.font = '700 9px "JetBrains Mono", ui-monospace, monospace';
    ctx.fillStyle = "#fdba74";
    ctx.fillText("NEON 16-STEP GATE \xB7 TOUCH / DRAG", PAD_L, 7);
    ctx.textAlign = "right";
    ctx.fillStyle = "#fff1e6";
    ctx.fillText(`ENV ${CURVE_LABELS[curCurve].toUpperCase()}${gateEnv > 0.05 ? ` \xB7 GATE ${Math.round(gateEnv * 100)}%` : ""}`, w - PAD_R, 7);
    ctx.textBaseline = "bottom";
    ctx.textAlign = "left";
    ctx.fillStyle = "rgba(253,186,116,0.72)";
    ctx.fillText(`STEP ${String(mStep + 1).padStart(2, "0")} / 16`, PAD_L, h - 6);
    ctx.textAlign = "right";
    ctx.fillStyle = "rgba(255,241,230,0.72)";
    ctx.fillText(`${Math.round(valueOf("tempo", 120))} BPM \xB7 1 BAR`, w - PAD_R, h - 6);
    raf = requestAnimationFrame(draw);
  };
  raf = requestAnimationFrame(draw);
  root.disconnectGui = () => {
    alive = false;
    cancelAnimationFrame(raf);
    node.removeEventListener("wam-automation", onAutomation);
    canvas.removeEventListener("pointerdown", onPointerDown);
    canvas.removeEventListener("pointermove", onPointerMove);
    canvas.removeEventListener("pointerup", onPointerUp);
    canvas.removeEventListener("pointercancel", onPointerUp);
  };
  return root;
}
export {
  createGui
};
