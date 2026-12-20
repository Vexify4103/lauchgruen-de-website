// Colors of the Divine Architect Porcelain skin: jade hills, gold, ivory mane and ink.
export const JADE = "#9be8c2";
export const GOLD = "#ffcf7d";
export const ASH = "#c6bcab";
export const ROSE = "#ff8f86";
const IVORY = "#f6e7cb";

// sf-emerge animates only transform and opacity: a blur on the whole scaling scene dropped frames.
/** Heat 0 to 3 comes from the win streak; from 3 on everything burns. */
export const STAR_CSS = `
.sf-hud { --ivory: ${IVORY}; --gold: ${GOLD}; --deep: #a2551c; color: #fff; text-shadow: 0 1px 2px #000, 0 2px 7px #000; }
.sf-hud.is-nova { --ivory: #fff4dc; --gold: #ffe09a; --deep: #e0701c; }
.sf-hud.is-out { --ivory: ${ASH}; --gold: #b3a68e; --deep: #4d453b; }

@keyframes sf-enter { from { opacity: 0; transform: translateX(-24px); filter: blur(8px); } to { opacity: 1; transform: none; filter: blur(0); } }
@keyframes sf-scene { 0%, 20% { opacity: 0; transform: translateY(10px); } 100% { opacity: 1; transform: none; } }
@keyframes sf-card { from { opacity: 0; transform: scale(.4); } to { opacity: 1; transform: none; } }
@keyframes sf-twinkle { 0%, 100% { opacity: .25; } 50% { opacity: .95; } }
@keyframes sf-slam { 0% { opacity: 0; transform: scale(1.5); filter: blur(6px); } 60% { opacity: 1; transform: scale(.97); filter: blur(0); } 100% { opacity: 1; transform: none; } }
@keyframes sf-emerge { 0% { transform: scale(.04) rotate(-50deg); opacity: 0; } 25% { opacity: 1; } 70% { transform: scale(1.03); } 100% { transform: none; opacity: 1; } }
@keyframes sf-quake { 0%, 100% { transform: none; } 12% { transform: translate(-7px, 5px) rotate(-.5deg); } 28% { transform: translate(6px, -4px) rotate(.4deg); } 46% { transform: translate(-4px, 3px); } 64% { transform: translate(3px, -2px); } 82% { transform: translate(-1px, 1px); } }
@keyframes sf-impact { from { opacity: 0; transform: scale(2.4); } to { opacity: 1; transform: none; } }
@keyframes sf-blaze { 0%, 100% { opacity: .5; } 50% { opacity: 1; } }
@keyframes sf-runner { to { stroke-dashoffset: -50; } }
@keyframes sf-shine { 0%, 55% { transform: translateX(-120%) skewX(-18deg); } 85%, 100% { transform: translateX(320%) skewX(-18deg); } }
@keyframes sf-bar { from { transform: scaleX(0); } to { transform: none; } }
@keyframes sf-bar-star { 0%, 100% { transform: translate(-50%, -50%) scale(.85); } 50% { transform: translate(-50%, -50%) scale(1.15); } }
@keyframes sf-spin { to { transform: rotate(360deg); } }
@keyframes sf-gem { 0%, 100% { opacity: .65; } 50% { opacity: 1; } }

.sf-hud { animation: sf-enter 700ms cubic-bezier(.16,.84,.2,1) both; }
.sf-scene { animation: sf-scene 650ms cubic-bezier(.16,.84,.2,1) both; }
.sf-card { animation: sf-card 460ms cubic-bezier(.2,.9,.2,1.2) both; }
.sf-twinkle { animation: sf-twinkle 4s ease-in-out infinite; }
.sf-ivory { color: var(--ivory); transition: color 1.2s ease; }
.sf-gold { color: var(--gold); transition: color 1.2s ease; }
.sf-rim { stroke: var(--gold); transition: stroke 1.2s ease; }
.sf-slam { animation: sf-slam 560ms cubic-bezier(.2,.9,.2,1) 260ms both; }
/* Copies of the old scene on their way into the hole. Their entry animations must not run again. */
.sf-debris > *, .sf-debris * { animation-name: none; transition: none; }
.sf-emerge { animation: sf-emerge 620ms cubic-bezier(.16,.84,.2,1) 120ms both; will-change: transform, opacity; }
.sf-quake { animation: sf-quake 620ms ease-out both; }
.sf-impact { animation: sf-impact 420ms cubic-bezier(.2,.9,.2,1) both; }
.sf-blaze { animation: sf-blaze 1.7s ease-in-out infinite; }
.sf-halo { filter: blur(7px); }
.sf-runner { animation: sf-runner 2.6s linear infinite; filter: drop-shadow(0 0 5px #ffb84d); }
.sf-streak-star { transition: opacity 700ms ease, transform 700ms cubic-bezier(.2,.9,.2,1.6); }
.sf-badge { position: relative; overflow: hidden; border-radius: 7px; color: #2b1505; text-shadow: none; background: linear-gradient(180deg, #fff0c4, #ffc24f 55%, #f09a2c); box-shadow: 0 0 14px rgba(255,160,50,.85); }
.sf-badge::after { content: ""; position: absolute; inset: 0 auto 0 0; width: 34%; background: linear-gradient(90deg, transparent, rgba(255,255,255,.9), transparent); animation: sf-shine 3.2s ease-in-out infinite; }
.sf-bar { animation: sf-bar 1.1s cubic-bezier(.16,.84,.2,1) 300ms both; transform-origin: 0 50%; background: linear-gradient(90deg, transparent, var(--deep) 30%, var(--gold)); transition: width 900ms ease; }
.sf-bar-star { animation: sf-bar-star 1.8s ease-in-out infinite; }
.sf-rays { animation: sf-spin 24s linear infinite; transform-box: fill-box; transform-origin: center; }
.sf-gem { animation: sf-gem 3.4s ease-in-out infinite; }
.is-nova .sf-gem { animation-duration: 1.3s; }
`;
