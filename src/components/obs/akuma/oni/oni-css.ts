export const FLAME = "#8eeaff";
const DEEP = "#2f7bff";
export const BLOOD = "#ff4d5e";
export const ASH = "#b9c4d4";

/** Heat 0 to 3 comes from the win streak; 3 is demon mode. */
export const ONI_CSS = `
.oni-hud { --flame: ${FLAME}; --deep: ${DEEP}; color: #fff; text-shadow: 0 1px 2px #000, 0 2px 7px #000; }
.oni-hud.is-demon { --flame: #b9f3ff; --deep: #1c5cff; }
.oni-hud.is-out { --flame: ${ASH}; --deep: #56657c; }

@keyframes oni-enter { from { opacity: 0; transform: translateX(-24px); filter: blur(8px); } to { opacity: 1; transform: none; filter: blur(0); } }
@keyframes oni-scene { 0%, 20% { opacity: 0; transform: translateY(10px); } 100% { opacity: 1; transform: none; } }
@keyframes oni-glow { 0%, 100% { opacity: .55; } 50% { opacity: 1; } }
@keyframes oni-look { 0%, 38%, 100% { transform: translateX(0); } 44%, 60% { transform: translateX(-3px); } 66%, 84% { transform: translateX(3px); } }
@keyframes oni-card { from { opacity: 0; transform: translateY(10px); } to { opacity: 1; transform: none; } }
@keyframes oni-crack { to { stroke-dashoffset: 0; } }
@keyframes oni-jolt { 0%, 100% { transform: none; } 15% { transform: translate(-5px, 3px); } 35% { transform: translate(4px, -2px); } 60% { transform: translate(-2px, 1px); } }
@keyframes oni-slam { 0% { opacity: 0; transform: scale(1.7); filter: blur(6px); } 60% { opacity: 1; transform: scale(.96); filter: blur(0); } 100% { opacity: 1; transform: none; } }
@keyframes oni-claw { from { clip-path: polygon(100% 0, 100% 0, 100% 100%, 100% 100%); } to { clip-path: polygon(0 0, 100% 0, 100% 100%, 0 100%); } }
@keyframes oni-bar { from { transform: scaleX(0); } to { transform: none; } }
@keyframes oni-bar-tip { 0%, 100% { opacity: .7; } 50% { opacity: 1; } }

.oni-hud { animation: oni-enter 700ms cubic-bezier(.16,.84,.2,1) both; }
.oni-scene { animation: oni-scene 650ms cubic-bezier(.16,.84,.2,1) both; }
.oni-flame-stop-hot { stop-color: var(--flame); transition: stop-color 1.2s ease; }
.oni-glow { animation: oni-glow 3.6s ease-in-out infinite; }
.is-demon .oni-glow { animation-duration: 1.5s; }
.oni-pupil { animation: oni-look 7s ease-in-out infinite; }
.oni-lid { transition: transform 900ms cubic-bezier(.3,0,.2,1); transform-box: fill-box; }
.oni-card { animation: oni-card 420ms cubic-bezier(.16,.84,.2,1) both; }
.oni-accent { color: var(--flame); transition: color 1.2s ease; }
.oni-rim { stroke: var(--flame); transition: stroke 1.2s ease; }
.oni-claws { animation: oni-claw 420ms cubic-bezier(.7,0,.3,1) 480ms both; }
.oni-crack path { stroke-dasharray: 1; stroke-dashoffset: 1; animation: oni-crack 520ms cubic-bezier(.2,.7,.2,1) 180ms forwards; }
.oni-jolt { animation: oni-jolt 420ms ease-out 160ms both; }
.oni-slam { animation: oni-slam 560ms cubic-bezier(.2,.9,.2,1) 260ms both; }
.oni-bar { animation: oni-bar 1.1s cubic-bezier(.16,.84,.2,1) 300ms both; transform-origin: 0 50%; background: linear-gradient(90deg, var(--deep), var(--flame)); transition: width 900ms ease; }
.oni-bar-tip { animation: oni-bar-tip 1.2s ease-in-out infinite; background: #fff; box-shadow: 0 0 8px 2px var(--flame); }
`;
