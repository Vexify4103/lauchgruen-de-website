// Colors of the Divine Architect Porcelain skin: jade hills, gold, ivory mane and ink.
export const JADE = "#9be8c2";
export const GOLD = "#ffcf7d";
export const ASH = "#c6bcab";
export const ROSE = "#ff8f86";
const IVORY = "#f6e7cb";

/** Heat 0 to 3 comes from the win streak; 3 is the supernova. */
export const STAR_CSS = `
.sf-hud { --ivory: ${IVORY}; --gold: ${GOLD}; --deep: #a2551c; color: #fff; text-shadow: 0 1px 2px #000, 0 2px 7px #000; }
.sf-hud.is-nova { --ivory: #fff4dc; --gold: #ffe09a; --deep: #e0701c; }
.sf-hud.is-out { --ivory: ${ASH}; --gold: #b3a68e; --deep: #4d453b; }

@keyframes sf-enter { from { opacity: 0; transform: translateX(-24px); filter: blur(8px); } to { opacity: 1; transform: none; filter: blur(0); } }
@keyframes sf-scene { 0%, 20% { opacity: 0; transform: translateY(10px); } 100% { opacity: 1; transform: none; } }
@keyframes sf-card { from { opacity: 0; transform: scale(.4); } to { opacity: 1; transform: none; } }
@keyframes sf-twinkle { 0%, 100% { opacity: .25; } 50% { opacity: .95; } }
@keyframes sf-slam { 0% { opacity: 0; transform: scale(1.5); filter: blur(6px); } 60% { opacity: 1; transform: scale(.97); filter: blur(0); } 100% { opacity: 1; transform: none; } }
@keyframes sf-pull { 0%, 100% { transform: none; } 30% { transform: translate(7px, 3px) skewX(-2deg); } 65% { transform: translate(-2px, 0); } }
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
.sf-pull { animation: sf-pull 900ms ease-out 250ms both; }
.sf-bar { animation: sf-bar 1.1s cubic-bezier(.16,.84,.2,1) 300ms both; transform-origin: 0 50%; background: linear-gradient(90deg, transparent, var(--deep) 30%, var(--gold)); transition: width 900ms ease; }
.sf-bar-star { animation: sf-bar-star 1.8s ease-in-out infinite; }
.sf-rays { animation: sf-spin 24s linear infinite; transform-box: fill-box; transform-origin: center; }
.sf-gem { animation: sf-gem 3.4s ease-in-out infinite; }
.is-nova .sf-gem { animation-duration: 1.3s; }
`;
