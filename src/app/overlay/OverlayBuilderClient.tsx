"use client";

import { useCallback, useEffect, useState } from "react";
import { CommunityOverlayView } from "@/components/obs/CommunityPerformanceOverlay";
import { PageIntro } from "@/components/site/PageIntro";
import { ThemedSelect } from "@/components/ThemedSelect";
import { isApexTier } from "@/components/obs/shared/rank-visuals";
import { COMMUNITY_OVERLAY_REGIONS, normalizeTwitchLogin, type CommunityOverlayConfig, type CommunityOverlayStyle } from "@/lib/community-overlay-config";
import type { CommunityObsSnapshot } from "@/lib/community-obs";
import { DEMO_OVERLAY_CLOCK, DEMO_OVERLAY_SNAPSHOT } from "@/lib/community-overlay-demo";
import { sampleAlert, type AlertSample } from "@/lib/overlay-alert";
import { Field, Toggle, TwitchSearchResult, inputClass, type TwitchLookup, type TwitchLookupUser } from "./builder/controls";
import { FreeformPanel, useFreeformEditor } from "./builder/FreeformPanel";
import { LinkPanel } from "./builder/LinkPanel";
import { FitOverlay, GalleryTile } from "./builder/OverlayStage";
import { ColorPanel, ContentPanel } from "./builder/SettingsPanels";
import { FEATURED_STYLES, MORE_STYLES, SPECIAL_STYLES, STYLE_META, overlaySize, previewData, withStyle } from "./builder/style-meta";
import { usePlayerData } from "./builder/use-player-data";

const BACKDROPS = [
	{ value: "game", label: "Spiel" },
	{ value: "dark", label: "Dunkel" },
	{ value: "light", label: "Hell" },
] as const;

const SAMPLES: Array<{ value: AlertSample; label: string }> = [
	{ value: "win", label: "Sieg" },
	{ value: "loss", label: "Niederlage" },
	{ value: "promotion", label: "Aufstieg" },
];

const NO_GOAL_START = { goalStartScore: null, goalStartLabel: "", goalStartLp: null };

export function OverlayBuilderClient({
	initialConfig,
	baseUrl,
	apexUrl,
	accountUrl,
}: {
	initialConfig: CommunityOverlayConfig;
	baseUrl: string;
	apexUrl: string;
	accountUrl: string;
}) {
	const [config, setConfig] = useState(initialConfig);
	// What the user typed. `config.ingame` takes the official spelling once Riot answered, this value does not.
	const [typedRiotId, setTypedRiotId] = useState(initialConfig.ingame);
	const [twitchInput, setTwitchInput] = useState(initialConfig.streamer);
	const [twitchLookup, setTwitchLookup] = useState<TwitchLookup>(initialConfig.streamer ? { status: "loading", login: initialConfig.streamer } : { status: "idle", login: "" });
	const [showMore, setShowMore] = useState(MORE_STYLES.includes(initialConfig.style));
	const [backdrop, setBackdrop] = useState<(typeof BACKDROPS)[number]["value"]>("game");
	const [sample, setSample] = useState<AlertSample>("win");
	const [clock, setClock] = useState(DEMO_OVERLAY_CLOCK);
	const editor = useFreeformEditor(config, setConfig);

	const player = usePlayerData({ riotId: typedRiotId, accountId: config.accountId, region: config.region, streamer: config.streamer }, (data) => {
		setConfig((current) => ({
			...current,
			accountId: data.accountId,
			ingame: data.riotId,
			...(data.rank
				? {
						goalStartScore: current.goalStartScore ?? data.rank.score,
						goalStartLabel: current.goalStartLabel || data.rank.label,
						goalStartLp: current.goalStartLp ?? (isApexTier(data.rank.tier.toUpperCase()) ? data.rank.leaguePoints : null),
					}
				: {}),
		}));
	});
	const example = !player.data;
	const data: CommunityObsSnapshot = player.data ?? DEMO_OVERLAY_SNAPSHOT;
	const size = overlaySize(config);

	useEffect(() => {
		if (example) return;
		const interval = window.setInterval(() => setClock(Date.now()), 1000);
		return () => window.clearInterval(interval);
	}, [example]);

	useEffect(() => {
		const login = normalizeTwitchLogin(twitchInput);
		if (!login) return;
		const controller = new AbortController();
		const timer = window.setTimeout(async () => {
			try {
				const response = await fetch(`/api/twitch/status?login=${encodeURIComponent(login)}&scope=overlay`, { signal: controller.signal });
				if (!response.ok) throw new Error("Twitch-Suche ist gerade nicht verfügbar.");
				const result = (await response.json()) as { live: boolean; user: TwitchLookupUser | null };
				setTwitchLookup(
					result.user
						? { status: "found", login, live: result.live, user: result.user }
						: { status: "missing", login, message: `Kein Twitch-Kanal für @${login} gefunden.` }
				);
			} catch (error) {
				if (controller.signal.aborted) return;
				setTwitchLookup({ status: "error", login, message: error instanceof Error ? error.message : "Twitch-Kanal konnte nicht gesucht werden." });
			}
		}, 900);
		return () => {
			controller.abort();
			window.clearTimeout(timer);
		};
	}, [twitchInput]);

	const pickStyle = useCallback((style: CommunityOverlayStyle) => setConfig((current) => withStyle(current, style)), []);

	function loadConfig(next: CommunityOverlayConfig) {
		setConfig(next);
		setTypedRiotId(next.ingame);
		setTwitchInput(next.streamer);
		if (next.streamer !== normalizeTwitchLogin(twitchInput)) setTwitchLookup(next.streamer ? { status: "loading", login: next.streamer } : { status: "idle", login: "" });
		if (MORE_STYLES.includes(next.style)) setShowMore(true);
		editor.clearHistory(next.freeformLayout[0]?.type ?? null);
	}

	const tiles = (styles: CommunityOverlayStyle[]) =>
		styles.map((style) => <GalleryTile key={style} style={style} data={data} example={example} selected={config.style === style} onPick={pickStyle} />);

	return (
		<div className="text-[var(--text)]">
			<main id="main-content" tabIndex={-1} className="builder-page">
				<PageIntro
					kicker="Kostenlose OBS-Tools"
					title="Dein Rang im Stream"
					aside={
						<div className="flex flex-wrap gap-2">
							<a href={accountUrl} className="button ghost small">
								Streamer-Profil
							</a>
							<a href={apexUrl} className="button ghost small">
								Zur Hauptseite
							</a>
						</div>
					}
				>
					Design wählen, Riot-ID eintragen, Link in OBS einfügen. Fertig.
				</PageIntro>

				<section className="builder-gallery" aria-labelledby="step-style">
					<div className="builder-gallery-head">
						<h2 id="step-style" className="builder-step">
							<span>1</span> Design wählen
						</h2>
						<p>{example ? "Mit Beispieldaten" : `Mit den Daten von ${data.riotId}`}</p>
					</div>
					<div className="gallery-grid">{tiles(FEATURED_STYLES)}</div>
					<h3 className="gallery-title">Für bestimmte Momente</h3>
					<div className="gallery-grid" data-columns="5">
						{tiles(SPECIAL_STYLES)}
					</div>
					<button type="button" className="button ghost small" aria-expanded={showMore} onClick={() => setShowMore((current) => !current)}>
						{showMore ? "Weniger Designs" : `${MORE_STYLES.length} weitere Designs`}
					</button>
					{showMore ? <div className="gallery-grid">{tiles(MORE_STYLES)}</div> : null}
				</section>

				<div className="builder-layout">
					<section className="builder-panel builder-player" aria-labelledby="step-player">
						<h2 id="step-player" className="builder-step">
							<span>2</span> Spieler eintragen
						</h2>
						<Field label="Riot-ID" hint="Name#Tag">
							<input
								value={config.ingame}
								onChange={(event) => {
									const ingame = event.target.value;
									setTypedRiotId(ingame);
									setConfig((current) => ({ ...current, ingame, accountId: "", ...NO_GOAL_START }));
								}}
								name="riot-id"
								autoComplete="off"
								spellCheck={false}
								placeholder="Spielername#EUW…"
								aria-describedby="player-status"
								className={inputClass}
							/>
						</Field>
						<p
							id="player-status"
							aria-live="polite"
							className="builder-message"
							data-tone={player.status === "error" ? "error" : player.status === "ready" ? "success" : undefined}
						>
							{player.status === "loading" ? "Spieler wird geladen…" : null}
							{player.status === "ready" ? `Gefunden: ${data.riotId}` : null}
							{player.status === "empty" ? "Den Tag findest du im League-Client neben deinem Namen." : null}
							{player.status === "error" ? (
								<>
									{player.error}{" "}
									<button type="button" onClick={player.retry} className="underline underline-offset-2">
										Nochmal versuchen
									</button>
								</>
							) : null}
						</p>
						<Field label="Region">
							<ThemedSelect
								value={config.region}
								onChange={(region) => {
									if (config.ingame.includes("#")) setTypedRiotId(config.ingame);
									setConfig((current) => ({ ...current, region, accountId: "", ...NO_GOAL_START }));
								}}
								options={COMMUNITY_OVERLAY_REGIONS.map((region) => ({ value: region.value, label: region.label }))}
								ariaLabel="Riot-Region"
							/>
						</Field>
						<Field label="Twitch-Kanal" hint="Optional">
							<input
								value={twitchInput}
								onChange={(event) => {
									const login = normalizeTwitchLogin(event.target.value);
									setTwitchInput(event.target.value);
									setTwitchLookup(login ? { status: "loading", login } : { status: "idle", login: "" });
									if (login !== config.streamer) setConfig((current) => ({ ...current, streamer: "", hideOutsideLeague: false }));
								}}
								name="twitch-channel"
								autoComplete="off"
								spellCheck={false}
								placeholder="Kanalname…"
								className={inputClass}
							/>
						</Field>
						<TwitchSearchResult
							lookup={twitchLookup}
							selectedLogin={config.streamer}
							onSelect={(user) => {
								setTwitchInput(user.login);
								setConfig((current) => ({ ...current, streamer: user.login, sessionOnly: true }));
							}}
						/>
						{config.streamer ? (
							<Toggle
								label="Bei anderen Spielen ausblenden"
								checked={config.hideOutsideLeague}
								onChange={(hideOutsideLeague) => setConfig((current) => ({ ...current, hideOutsideLeague }))}
							/>
						) : null}
					</section>

					<div className="builder-preview">
						<section className="builder-panel" aria-label="Vorschau">
							<div className="overlay-stage-head">
								<strong>{STYLE_META[config.style].label}</strong>
								<span>
									{size.width} × {size.height} in OBS
								</span>
								<div className="builder-choice" role="group" aria-label="Hintergrund der Vorschau">
									<div>
										{BACKDROPS.map((entry) => (
											<button key={entry.value} type="button" aria-pressed={entry.value === backdrop} onClick={() => setBackdrop(entry.value)}>
												{entry.label}
											</button>
										))}
									</div>
								</div>
							</div>
							<div className="overlay-stage" data-backdrop={backdrop} data-wide={config.style === "freeform"}>
								<FitOverlay>
									{(scale) => (
										<CommunityOverlayView
											data={previewData(data, config, example)}
											key={config.style === "alert" ? sample : undefined}
											alert={config.style === "alert" ? sampleAlert(data.games, DEMO_OVERLAY_SNAPSHOT.games[0], sample) : undefined}
											config={config}
											clock={example ? DEMO_OVERLAY_CLOCK : clock}
											editor={
												config.style === "freeform"
													? {
															scale,
															grid: editor.grid,
															snap: editor.snap,
															safeArea: editor.safeArea,
															selected: editor.selected,
															onSelect: editor.select,
															onLayoutChange: (layout) => editor.commit(layout),
														}
													: undefined
											}
										/>
									)}
								</FitOverlay>
							</div>
							{config.style === "alert" ? (
								<div className="builder-choice overlay-stage-samples" role="group" aria-label="Beispiel">
									<div>
										{SAMPLES.map((entry) => (
											<button key={entry.value} type="button" aria-pressed={entry.value === sample} onClick={() => setSample(entry.value)}>
												{entry.label}
											</button>
										))}
									</div>
								</div>
							) : null}
							<p className="overlay-stage-note">
								{config.style === "climb" && !example ? "Der Verlauf ist ein Beispiel, das bei deinem Rang endet. " : ""}
								{config.style === "freeform" ? "Bausteine verschieben oder unten rechts größer ziehen. " : ""}
								{example
									? "Beispieldaten. Mit deiner Riot-ID siehst du deine eigenen."
									: config.sessionOnly && config.streamer
										? "Hier siehst du deine letzten Spiele. Im Stream zählen nur Spiele seit Streamstart, dazu kommen deine LP."
										: "Hier siehst du deine echten Daten."}
							</p>
						</section>
						<LinkPanel config={config} ready={Boolean(config.accountId) && player.status === "ready"} baseUrl={baseUrl} onLoad={loadConfig} />
					</div>

					<div className="builder-custom">
						<h2 className="builder-step">Anpassen</h2>
						{config.style === "freeform" ? <FreeformPanel config={config} editor={editor} /> : null}
						<ContentPanel key={config.style} config={config} setConfig={setConfig} rank={player.data?.rank ?? null} accountUrl={accountUrl} />
						<ColorPanel config={config} setConfig={setConfig} />
					</div>
				</div>
			</main>
		</div>
	);
}
