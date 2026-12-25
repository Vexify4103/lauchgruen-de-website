/** Styles for the crest and panel overlays. The crest images have wide empty margins, `overflow: clip` keeps them from adding scrollbars in OBS. `--i` is the size of the profile icon, every crest measure follows from it. */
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

/* Panel styles: rank, goal, score and games at once */
.cro small { font-size: 13px; font-weight: 500; opacity: .72; white-space: nowrap; }
.cro[data-plain="true"] small { opacity: .92; }
.panel-head { display: flex; align-items: center; gap: 16px; min-width: 0; }
.panel-id { display: grid; gap: 1px; flex: 1; min-width: 0; }
.panel-id .cro-name { font-size: 21px; }
.panel-rank { display: flex; align-items: baseline; gap: 8px; font-size: 20px; white-space: nowrap; }
.panel-rank .tier, .hud .tier { color: var(--cro-rank); }
.panel-stats { display: flex; gap: 20px; margin: 0; }
.panel-stats dt { font-size: 13px; opacity: .72; white-space: nowrap; }
.panel-stats dd { margin: 0; font-size: 20px; }
.panel-stats [data-tone="up"] dd { color: #8ff0ae; }
.panel-stats [data-tone="down"] dd { color: #ffaaa5; }
.panel-goal { display: grid; gap: 5px; min-width: 0; }
.panel-goal .cro-goal { display: block; height: 9px; border-radius: 5px; }
.panel-goal > div { display: flex; justify-content: space-between; gap: 12px; }
.panel-games { display: grid; gap: 8px; }
.panel-games > div { display: grid; justify-items: center; gap: 3px; }
.panel-games small[data-badge="true"] { color: #ffd36b; opacity: 1; font-weight: 700; }
.panel-games .cro-game, .tower-body .cro-game, .last-game .cro-game { display: block; }
.panel-score { display: grid; justify-items: end; gap: 3px; font-size: 21px; }
.panel-big { display: grid; gap: 3px; }
.panel-big > .cro-num { font-size: 36px; line-height: 1; }
.panel-live { display: grid; gap: 9px; padding-top: 12px; border-top: 1px solid var(--cro-border); }
.live-head { display: flex; align-items: baseline; justify-content: space-between; gap: 12px; font-size: 15px; }
.live-head b { font-weight: 600; white-space: nowrap; }
.live-teams { display: flex; justify-content: space-between; gap: 14px; }
.live-teams > div { display: flex; gap: 5px; }
.live-player { width: var(--g); height: var(--g); overflow: hidden; border-radius: 7px; border: 2px solid #5aa9e6; }
.live-teams [data-team="200"] .live-player { border-color: #e2575a; }
.live-teams .live-player[data-streamer="true"] { border-color: #b07cff; }
.live-teams .live-player[data-self="true"] { border-color: #ffd36b; }
.live-player img { width: 100%; height: 100%; object-fit: cover; transform: scale(1.12); }
.panel-live[data-stacked="true"] .live-teams { flex-direction: column; justify-content: flex-start; gap: 10px; }
.panel-streamers { display: flex; flex-wrap: wrap; gap: 6px; }
.panel-streamers span { display: flex; align-items: center; gap: 7px; padding-right: 10px; overflow: hidden; border-radius: 7px; background: #6b35c4; color: #fff; font-size: 14px; font-weight: 600; text-shadow: none; }
.panel-streamers img { width: 28px; height: 28px; object-fit: cover; }

.panel-overview, .panel-mini, .panel-wide, .panel-billboard { padding: 6px; }
.panel-overview .cro-panel, .panel-mini .cro-panel, .panel-wide .cro-panel { display: grid; grid-template-columns: minmax(0, 1fr); gap: 14px; border-radius: 16px; }
.panel-overview { --i: 58px; }
.panel-overview .cro-panel { width: 606px; padding: 8px 20px 18px; }
.panel-overview .panel-head { margin-bottom: -6px; }
.panel-overview .cro-emblem { margin-left: -10px; }
.panel-overview .panel-stats { display: grid; grid-template-columns: auto auto; gap: 8px 22px; }

.panel-mini .cro-panel { width: 434px; padding: 14px 16px; gap: 12px; }
.panel-mini .panel-head { gap: 13px; }
.panel-mini .panel-id .cro-name { font-size: 18px; }
.panel-mini .panel-rank { font-size: 18px; }
.panel-mini .live-teams { gap: 8px; }
.panel-mini .live-teams > div { gap: 4px; }
.panel-mini .live-player { width: 35px; height: 35px; }

.panel-wide .cro-panel { width: 762px; padding: 16px 20px 18px; }
.panel-wide .panel-head { gap: 26px; }
.panel-wide .panel-id { justify-items: end; }
.panel-wide .panel-id .cro-name { max-width: 100%; }
.panel-wide .cro-icon { margin-left: -12px; }

.panel-billboard .cro-panel { display: flex; align-items: center; gap: 24px; width: 1188px; min-height: 96px; padding: 12px 22px 12px 18px; border-radius: 16px; }
.panel-billboard .panel-id { flex: none; max-width: 250px; margin-left: -8px; }
.panel-billboard .panel-goal { flex: 1; min-width: 120px; }
.panel-billboard .panel-stats { margin-left: auto; }
.panel-billboard .panel-streamers { flex-direction: column; flex-wrap: nowrap; max-width: 150px; }
.panel-billboard .panel-streamers span { font-size: 13px; white-space: nowrap; }

.panel-tower { --i: 66px; flex-direction: column; align-items: center; width: 300px; padding: 0 6px 6px; }
.panel-tower .cro-emblem { z-index: 1; }
.panel-tower .cro-panel { display: grid; grid-template-columns: minmax(0, 1fr); gap: 14px; width: 100%; margin-top: calc(var(--i) * -.34); padding: calc(var(--i) * .32) 16px 16px; border-radius: 16px; }
.panel-tower .panel-id { justify-items: center; }
.panel-tower .panel-id .cro-name { max-width: 100%; }
.panel-tower .panel-stats { display: grid; grid-template-columns: 1fr 1fr; gap: 10px 16px; }
.tower-body { display: flex; gap: 14px; }
.tower-goal { display: grid; grid-template-rows: auto 1fr auto; justify-items: center; gap: 7px; width: 74px; }
.tower-goal small:first-child { font-weight: 700; opacity: 1; font-size: 12px; }
.tower-goal > div { position: relative; width: 12px; min-height: 90px; border-radius: 6px; background: rgba(255,255,255,.2); overflow: hidden; }
.tower-goal i { position: absolute; inset: auto 0 0; border-radius: inherit; background: var(--cro-accent); transition: height .6s ease; }
.tower-body ul { flex: 1; display: grid; gap: 7px; min-width: 0; margin: 0; padding: 0; list-style: none; --g: 38px; }
.tower-body li { display: flex; align-items: center; gap: 9px; min-width: 0; }
.tower-body .cro-game { flex: none; }
.tower-body li > span:nth-child(2) { display: grid; flex: 1; min-width: 0; }
.tower-body b { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-size: 14px; font-weight: 600; line-height: 1.2; }
.tower-body em { color: #ffd36b; font-size: 12px; font-style: normal; font-weight: 700; }

.hud { display: grid; justify-items: start; gap: 7px; width: 460px; padding: 10px 14px 14px; }
.hud .cro-name { font-size: 21px; max-width: 100%; }
.hud-rank { display: flex; align-items: baseline; gap: 10px; font-size: 34px; line-height: 1.05; white-space: nowrap; }
.hud > small { margin-top: -4px; }
.hud-line { display: flex; align-items: center; gap: 16px; font-size: 21px; }
.hud .panel-goal { width: 100%; margin-top: 3px; }
.hud .cro-goal { background: rgba(10,14,12,.65); box-shadow: 0 0 0 1px rgba(255,255,255,.28); }
.hud .cro-games { margin-top: 3px; }
.hud .cro-game { box-shadow: 0 2px 8px rgba(0,0,0,.6); }
.hud .panel-live { width: 100%; border: 0; padding-top: 6px; }
.hud .live-teams { gap: 8px; }
.hud .live-player { width: 38px; height: 38px; }

.cro[data-flip="true"] .panel-head, .panel-billboard[data-flip="true"] .cro-panel, .cro[data-flip="true"] .live-teams { flex-direction: row-reverse; }
.panel-overview[data-flip="true"] .panel-id, .panel-mini[data-flip="true"] .panel-id, .panel-billboard[data-flip="true"] .panel-id, .hud:is([data-flip="true"] *) { justify-items: end; }
.panel-overview[data-flip="true"] .cro-emblem { margin: 0 -10px 0 0; }
.panel-mini[data-flip="true"] .panel-score { justify-items: start; }
.panel-wide[data-flip="true"] .panel-id { justify-items: start; }
.panel-wide[data-flip="true"] .cro-icon { margin: 0 -12px 0 0; }
.panel-billboard[data-flip="true"] .panel-stats { margin: 0 auto 0 0; }
.panel-billboard[data-flip="true"] .panel-id { margin: 0 -8px 0 0; }

/* Rank card and last game take turns in the same space. */
.cro-scenes { display: grid; grid-template-columns: minmax(0, 1fr); width: 100%; }
.cro-scenes > div { grid-area: 1 / 1; opacity: 0; transition: opacity .5s ease; }
.cro-scenes > div[data-on="true"] { opacity: 1; }
.panel-tower .cro-scenes > div:first-child { display: flex; flex-direction: column; align-items: center; }
.cro .last-game.cro-panel { display: flex; align-items: center; gap: 20px; width: 100%; margin: 0; padding: 16px 20px; border-radius: 16px; }
.last-game { --g: 104px; }
.last-game .cro-game { flex: none; border-width: 3px; border-radius: 12px; }
.last-game > div { display: grid; gap: 4px; min-width: 0; }
.last-game strong { font: 700 23px/1.15 var(--font-space-grotesk), sans-serif; letter-spacing: -.015em; }
.last-game[data-win="true"] strong { color: #8ff0ae; }
.last-game[data-win="false"] strong { color: #ffaaa5; }
.last-game p { margin: 0; font-size: 20px; }
.last-game p span { margin-left: 12px; opacity: .8; }
.last-items { display: flex; flex-wrap: wrap; gap: 4px; margin-top: 4px; }
.last-items img { width: 32px; height: 32px; border-radius: 6px; }
.panel-mini .last-game, .panel-billboard .last-game { --g: 72px; }
.panel-billboard .last-game > div { grid-auto-flow: column; align-items: center; gap: 26px; }
.panel-billboard .last-items { margin: 0; }
.cro.panel-billboard .last-game.cro-panel { padding: 9px 18px; }
.panel-tower .last-game.cro-panel { flex-direction: column; padding: 20px 16px; text-align: center; }
.panel-tower .last-game > div { justify-items: center; }
.panel-tower .last-items { justify-content: center; }
.panel-hud .last-game.cro-panel { background: none; border: 0; }

/* Blocks of "Eigenes Layout" */
.cro-block { --i: 60px; flex-direction: column; justify-content: center; gap: 10px; width: 100%; height: 100%; padding: 14px 16px; }
.cro-block .panel-head { gap: 13px; }
.cro-block .panel-head .cro-name { flex: 1; font-size: 22px; }
.cro-block .panel-rank { font-size: 27px; }
.cro-block[data-block="rank"] { gap: 2px; }
.cro-block .panel-stats { flex-wrap: wrap; gap: 8px 20px; }
.cro-block .panel-live { padding: 0; border: 0; }

/* Nach dem Spiel */
.special-alert { --i: 62px; padding: 8px; overflow: visible; }
.result { --tone: #e2575a; display: flex; flex-direction: column; align-items: center; animation: cro-in .6s cubic-bezier(.2,.9,.25,1.1) both; }
.result[data-win="true"] { --tone: #3fbf74; }
.result[data-leaving="true"] { animation: cro-out .5s ease-in both; }
.result .cro-panel { width: 440px; border-radius: 16px; border-left: 6px solid var(--tone); overflow: hidden; }
.result-main { --g: 76px; display: flex; align-items: center; gap: 16px; padding: 14px 20px 14px 14px; }
.result-main .cro-game { flex: none; border-width: 3px; border-radius: 12px; }
.result-main > div { display: grid; gap: 2px; flex: 1; min-width: 0; }
.result-main strong { font: 700 28px/1.05 var(--font-space-grotesk), "Segoe UI", sans-serif; letter-spacing: -.02em; color: #ffaaa5; }
.result[data-win="true"] .result-main strong { color: #8ff0ae; }
.result p { margin: 0; font-size: 17px; white-space: nowrap; }
.result p em { margin-left: 6px; color: #ffd36b; font-size: 14px; font-style: normal; font-weight: 700; }
.result-rank { display: flex; gap: 7px; }
.result-rank .tier, .result-up .tier { color: var(--cro-rank); }
.result-lp { font-size: 38px; color: #ffaaa5; }
.result[data-win="true"] .result-lp { color: #8ff0ae; }
.cro .result-lp small { font-size: 18px; font-weight: 700; opacity: 1; }
.result .cro-emblem { z-index: 1; margin-bottom: calc(var(--i) * -.34); }
.result[data-promoted="true"] .cro-panel { border: 2px solid var(--cro-rank); }
.result-up { display: flex; align-items: baseline; justify-content: center; gap: 9px; padding: 28px 16px 12px; border-bottom: 1px solid var(--cro-border); font-size: 24px; }
.result-up strong { font: inherit; font-family: var(--font-space-grotesk), "Segoe UI", sans-serif; font-weight: 700; }
@keyframes cro-in { from { opacity: 0; transform: translateY(-26px); } to { opacity: 1; transform: none; } }
@keyframes cro-out { to { opacity: 0; transform: translateY(-18px); } }

/* Live-Spiel */
.special-matchup { --g: 44px; padding: 6px; }
.special-matchup .cro-panel { display: grid; gap: 7px; width: 468px; padding: 14px 16px 16px; border-radius: 16px; animation: cro-in .5s ease both; }
.special-matchup .live-head { margin-bottom: 4px; }
.lane { display: grid; grid-template-columns: minmax(0, 1fr) 18px minmax(0, 1fr); align-items: center; gap: 12px; }
.lane svg { width: 18px; height: 18px; opacity: .7; }
.lane-player { display: flex; align-items: center; gap: 10px; min-width: 0; }
.lane-player[data-team="100"] { flex-direction: row-reverse; text-align: right; }
.lane-player .live-player { flex: none; }
.lane-player[data-team="200"] .live-player { border-color: #e2575a; }
.lane-player[data-streamer="true"] .live-player { border-color: #b07cff; }
.lane-player[data-self="true"] .live-player { border-color: #ffd36b; }
.lane-text { display: grid; flex: 1; min-width: 0; line-height: 1.2; }
.lane-text > * { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.lane-text b { font-size: 16px; font-weight: 600; }
.cro .lane-text small { opacity: 1; color: #cdb0ff; font-weight: 600; }
.cro [data-self="true"] .lane-text small { color: #ffd36b; }

/* Champion-Pool */
.special-pool { --g: 44px; padding: 6px; }
.special-pool .cro-panel { width: 368px; padding: 14px 16px 16px; border-radius: 16px; }
.pool-head { display: flex; align-items: flex-end; justify-content: space-between; gap: 14px; padding-bottom: 11px; margin-bottom: 11px; border-bottom: 1px solid var(--cro-border); font-size: 18px; }
.pool-head > div:last-child { display: grid; justify-items: end; flex: none; }
.special-pool ul { display: grid; gap: 8px; margin: 0; padding: 0; list-style: none; }
.special-pool li { display: grid; grid-template-columns: auto minmax(0, 1fr) auto 76px; align-items: center; gap: 12px; }
.special-pool li .cro-game { border-color: var(--cro-border); }
.special-pool li b { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-weight: 600; }
.special-pool li small { text-align: right; }

/* LP-Verlauf */
.special-climb { padding: 6px; }
.special-climb .cro-panel { display: grid; gap: 10px; width: 374px; padding: 14px 16px; border-radius: 16px; }
.climb-head { display: flex; align-items: center; justify-content: space-between; gap: 14px; }
.climb-head > div { min-width: 0; }
.climb-head .cro-name { font-size: 18px; }
.climb-head .cro-lp { font-size: 20px; padding: 4px 10px; }
.special-climb svg { display: block; width: 100%; height: auto; overflow: visible; }
.special-climb polyline { fill: none; stroke: var(--cro-accent); stroke-width: 3; stroke-linejoin: round; stroke-linecap: round; }
.special-climb .start { stroke: currentColor; stroke-width: 1.5; stroke-dasharray: 3 6; opacity: .4; }
.special-climb circle { fill: #cfd8d3; stroke: #0c1210; stroke-width: 1.5; }
.special-climb circle[data-tone="up"] { fill: #3fbf74; }
.special-climb circle[data-tone="down"] { fill: #e2575a; }

/* Kamera-Rahmen */
.special-frame { --i: 62px; }
.frame { position: relative; }
.frame-hole { border: 4px solid var(--cro-rank); border-bottom: 0; border-radius: 16px 16px 0 0; }
.frame-bar { display: flex; justify-content: space-between; align-items: center; height: 74px; padding: 0 18px; background: var(--cro-background); border: 4px solid var(--cro-rank); border-radius: 0 0 16px 16px; }
.frame-bar > div { display: grid; gap: 1px; width: calc(50% - var(--i) * 1.2); min-width: 0; }
.frame-bar > div:last-child { justify-items: end; font-size: 21px; }
.frame-bar .cro-name { font-size: 20px; }
.frame > .cro-emblem { position: absolute; left: 50%; bottom: 6px; transform: translateX(-50%); }
.frame > .cro-icon { position: absolute; left: 50%; bottom: 30px; transform: translateX(-50%); }
.frame[data-camera="square"] { --i: 50px; }
.frame[data-camera="square"] .frame-bar { padding: 0 12px; }
.frame[data-camera="square"] .panel-rank { gap: 5px; font-size: 16px; }
.frame[data-camera="square"] .cro-name { font-size: 17px; }

@media (prefers-reduced-motion: reduce) { .cro-modes > div, .cro-goal i, .tower-goal i, .cro-scenes > div { transition: none; } .cro-emblem .fire { display: none; } }
`;
