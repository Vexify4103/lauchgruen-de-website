/** Styles for the crest overlays. The crest images have wide empty margins, `overflow: clip` keeps them from adding scrollbars in OBS. `--i` is the size of the profile icon, every crest measure follows from it. */
export const CREST_OVERLAY_CSS = `
.cro { --i: 74px; display: flex; width: fit-content; overflow: clip; box-sizing: border-box; color: var(--cro-text); font-family: var(--font-dm-sans), "Segoe UI", Arial, sans-serif; font-size: 16px; line-height: 1.25; font-weight: 500; }
.cro * { box-sizing: border-box; }
.cro[data-plain="true"] { text-shadow: 0 0 2px #000, 0 1px 3px #000, 0 0 10px rgba(0,0,0,.85); }
.cro-num { font-family: var(--font-space-grotesk), "Segoe UI", Arial, sans-serif; font-weight: 700; font-variant-numeric: tabular-nums; letter-spacing: -0.02em; white-space: nowrap; }
.cro-panel { background: var(--cro-background); border: 1px solid var(--cro-border); }
.cro-soft { opacity: .72; }

.cro-emblem { position: relative; flex: none; width: calc(var(--i) * 2.34); height: calc(var(--i) * 2.24); }
.cro-emblem > * { position: absolute; left: 50%; top: calc(var(--i) * 1.5); transform: translate(-50%, -50%); }
.cro-emblem .crest { width: calc(var(--i) * 4.4); height: calc(var(--i) * 4.4); max-width: none; filter: drop-shadow(0 3px 6px rgba(0,0,0,.55)); }
/* The wing video lies exactly on the crest. It swells and fades, so the metal below stays visible. */
.cro-emblem .fire { width: calc(var(--i) * 2.82); height: calc(var(--i) * 3.65); max-width: none; transform: translate(-50%, -59.8%); pointer-events: none; animation: cro-fire 4.6s ease-in-out infinite; }
@keyframes cro-fire { 0%, 100% { opacity: .4; } 50% { opacity: .88; } }
.cro-icon { display: grid; place-items: center; overflow: hidden; width: var(--i); height: var(--i); border-radius: 50%; background: #131a17; color: #f4f7f5; font: 700 calc(var(--i) * .44)/1 var(--font-space-grotesk), sans-serif; text-shadow: none; }
.cro-icon img { width: 100%; height: 100%; object-fit: cover; }
.cro-icon[data-ring="true"] { box-shadow: 0 0 0 3px var(--cro-rank); }

.cro-name { display: flex; align-items: baseline; gap: 6px; min-width: 0; font-family: var(--font-space-grotesk), "Segoe UI", sans-serif; font-weight: 700; letter-spacing: -0.015em; }
.cro-name b { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-weight: inherit; }
.cro-name span { flex: none; font-size: .72em; font-weight: 500; opacity: .66; letter-spacing: 0; }

/* All lines share one grid cell, so the card keeps its width while they rotate. */
.cro-modes { display: grid; min-width: 0; }
.cro-modes > div { grid-area: 1 / 1; display: flex; align-items: center; gap: 7px; min-width: 0; min-height: 1.35em; white-space: nowrap; opacity: 0; transform: translateY(5px); transition: opacity .35s ease, transform .35s ease; }
.cro-modes > div[data-on="true"] { opacity: 1; transform: none; }
.cro-modes .tier { color: var(--cro-rank); }
.cro-goal { position: relative; flex: 1; min-width: 84px; height: 7px; border-radius: 4px; background: rgba(255,255,255,.2); overflow: hidden; }
.cro-goal i { position: absolute; inset: 0 auto 0 0; border-radius: inherit; background: var(--cro-accent); transition: width .6s ease; }
.cro-goal-label { font-size: .82em; font-weight: 600; }

.cro-lp { padding: 2px 7px; border-radius: 6px; font-size: 15px; background: rgba(255,255,255,.12); }
.cro[data-plain="true"] .cro-lp { background: rgba(8,14,11,.72); }
.cro-lp[data-tone="up"] { color: #8ff0ae; background: rgba(46,164,92,.3); }
.cro-lp[data-tone="down"] { color: #ffaaa5; background: rgba(214,69,69,.32); }
.cro[data-plain="true"] .cro-soft, .cro[data-plain="true"] .cro-name span { opacity: .9; }
.cro-label { font-size: 13px; white-space: nowrap; }

.cro-games { display: grid; gap: 5px; }
.cro-game { position: relative; width: var(--g); height: var(--g); border-radius: 6px; overflow: hidden; background: #131a17; border: 2px solid #e2575a; }
.cro-game[data-win="true"] { border-color: #3fbf74; }
.cro-game img { width: 100%; height: 100%; object-fit: cover; transform: scale(1.12); }
.cro-game span { position: absolute; inset: auto 0 0; background: rgba(8,12,10,.86); color: #ffd36b; text-align: center; font-size: 11px; line-height: 13px; font-weight: 700; text-shadow: none; }
.cro-empty { font-size: 13px; }

/* Wappen */
.crest-card { align-items: center; padding: 4px 8px; }
.crest-card .cro-main { display: grid; gap: 8px; margin-left: calc(var(--i) * -.62); padding-top: calc(var(--i) * .76); }
.crest-card .cro-bar { display: flex; align-items: stretch; border-radius: 10px; min-height: 68px; }
.crest-card .cro-id { display: grid; align-content: center; gap: 1px; min-width: 232px; max-width: 330px; padding: 8px 18px 8px calc(var(--i) * .62 + 6px); }
.crest-card .cro-name { font-size: 20px; }
.crest-card .cro-modes { font-size: 19px; }
.crest-card .cro-score { display: grid; align-content: center; justify-items: center; gap: 1px; padding: 8px 16px; border-left: 1px solid var(--cro-border); }
.crest-card .cro-score > .cro-num:not(.cro-lp) { font-size: 22px; }
.crest-card .cro-games { margin-left: calc(var(--i) * .62 + 6px); }
.crest-card[data-flip="true"] { flex-direction: row-reverse; }
.crest-card[data-flip="true"] .cro-main { margin: 0 calc(var(--i) * -.62) 0 0; justify-items: end; }
.crest-card[data-flip="true"] .cro-bar { flex-direction: row-reverse; }
.crest-card[data-flip="true"] .cro-id { padding: 8px calc(var(--i) * .62 + 6px) 8px 18px; }
.crest-card[data-flip="true"] .cro-name, .crest-card[data-flip="true"] .cro-modes > div { justify-content: flex-end; }
.crest-card[data-flip="true"] .cro-score { border-left: 0; border-right: 1px solid var(--cro-border); }
.crest-card[data-flip="true"] .cro-games { margin: 0 calc(var(--i) * .62 + 6px) 0 0; }

/* Wappen kompakt */
.crest-stack { flex-direction: column; align-items: center; width: 236px; padding: 0 8px 8px; }
.crest-stack .cro-panel { display: grid; justify-items: center; gap: 4px; width: 100%; margin-top: calc(var(--i) * -.34); padding: calc(var(--i) * .3) 12px 12px; border-radius: 12px; }
.crest-stack .cro-emblem { z-index: 1; }
.crest-stack .cro-name { max-width: 100%; font-size: 19px; }
.crest-stack .cro-modes { width: 100%; font-size: 18px; }
.crest-stack .cro-modes > div { justify-content: center; }
.crest-stack .cro-score { display: flex; align-items: center; gap: 8px; margin-top: 2px; font-size: 16px; }
.crest-stack .cro-games { margin-top: 6px; }

/* Session-Karte */
.crest-session { padding: 6px; }
.crest-session .cro-panel { display: grid; gap: 6px; min-width: 232px; max-width: 320px; padding: 14px 16px; border-radius: 14px; }
.crest-session .cro-top { display: flex; align-items: center; justify-content: space-between; gap: 14px; }
.crest-session .cro-top > .cro-num:first-child { font-size: 34px; line-height: 1; }
.crest-session .cro-name { font-size: 16px; }
.crest-session .cro-modes { font-size: 17px; }
.crest-session .cro-foot { display: grid; gap: 2px; margin-top: 4px; padding-top: 9px; border-top: 1px solid var(--cro-border); }
.crest-session .cro-games { margin-top: 5px; }
.crest-session[data-flip="true"] .cro-top { flex-direction: row-reverse; }
.crest-session[data-flip="true"] .cro-label { text-align: right; }
.crest-session[data-flip="true"] .cro-name, .crest-session[data-flip="true"] .cro-modes > div, .crest-session[data-flip="true"] .cro-games { justify-content: flex-end; }

/* Leiste */
.crest-strip { padding: 6px; }
.crest-strip .cro-panel { display: flex; align-items: center; gap: 16px; height: 54px; padding: 0 16px 0 9px; border-radius: 12px; }
.crest-strip .cro-name { max-width: 210px; font-size: 18px; }
.crest-strip .cro-modes { font-size: 17px; }
.crest-strip .cro-score { display: flex; align-items: center; gap: 9px; font-size: 18px; padding-left: 16px; border-left: 1px solid var(--cro-border); }
.crest-strip[data-flip="true"] .cro-panel { flex-direction: row-reverse; padding: 0 9px 0 16px; }
.crest-strip[data-flip="true"] .cro-score { flex-direction: row-reverse; padding: 0 16px 0 0; border-left: 0; border-right: 1px solid var(--cro-border); }

@media (prefers-reduced-motion: reduce) { .cro-modes > div, .cro-goal i { transition: none; } .cro-emblem .fire { display: none; } }
`;
