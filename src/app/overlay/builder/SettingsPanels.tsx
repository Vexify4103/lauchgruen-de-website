"use client";

import type { Dispatch, SetStateAction } from "react";
import { ThemedSelect } from "@/components/ThemedSelect";
import {
	COMMUNITY_OVERLAY_GOALS,
	OVERLAY_DISPLAY_MODES,
	OVERLAY_ROTATION_SECONDS,
	OVERLAY_SCALES,
	CAMERA_SIZES,
	type CameraShape,
	isCrestStyle,
	isModernStyle,
	isPanelStyle,
	isSpecialStyle,
	supportsLiveGame,
	type CommunityOverlayConfig,
	type OverlayDisplayMode,
} from "@/lib/community-overlay-config";
import type { CommunityObsRank } from "@/lib/community-obs";
import { RANK_LABELS, isApexTier } from "@/components/obs/shared/rank-visuals";
import { ColorField, Field, Panel, Toggle } from "./controls";
import { maxHistoryRows, styleColors } from "./style-meta";

type SettingsProps = {
	config: CommunityOverlayConfig;
	setConfig: Dispatch<SetStateAction<CommunityOverlayConfig>>;
	rank: CommunityObsRank;
	accountUrl: string;
};

const MODE_LABELS: Record<OverlayDisplayMode, string> = { rank: "Rang und LP", winrate: "Winrate", goal: "Rangziel" };

export function ContentPanel({ config, setConfig, rank, accountUrl }: SettingsProps) {
	const update = <K extends keyof CommunityOverlayConfig>(key: K, value: CommunityOverlayConfig[K]) => setConfig((current) => ({ ...current, [key]: value }));
	const crest = isCrestStyle(config.style);
	const panel = isPanelStyle(config.style);
	const modern = crest || panel;
	const freeform = config.style === "freeform";
	const has = (type: string) => freeform && config.freeformLayout.some((element) => element.type === type);
	const history = freeform ? has("history") : config.showHistory;
	const goal = freeform ? has("goal") : crest ? config.displayModes.includes("goal") : config.showGoal && config.style !== "wide";
	const liveGame = freeform ? has("liveGame") : config.showLiveGame;

	if (config.style === "portrait")
		return (
			<Panel title="Inhalt" defaultOpen>
				<p className="builder-note">
					Profilicon, Rahmen in deiner Rangfarbe und eine Zeile, die zwischen Rang, Session und Gesamtbilanz wechselt. Hier gibt es nichts einzustellen.
				</p>
			</Panel>
		);

	if (isSpecialStyle(config.style)) return <SpecialOptions config={config} setConfig={setConfig} accountUrl={accountUrl} />;

	return (
		<Panel title="Inhalt" defaultOpen>
			{crest ? <CrestOptions config={config} setConfig={setConfig} /> : null}
			{modern ? <ScaleChoice config={config} setConfig={setConfig} /> : null}
			<div className="grid gap-2">
				{!crest && !freeform ? (
					<>
						<Toggle label="Rang" checked={config.showRank} onChange={(value) => update("showRank", value)} />
						<Toggle label="Warteschlange" checked={config.showQueue} onChange={(value) => update("showQueue", value)} />
						{config.style !== "mini" ? <Toggle label="Winrate" checked={config.showWinRate} onChange={(value) => update("showWinRate", value)} /> : null}
						{config.style !== "wide" ? <Toggle label="Rangziel" checked={config.showGoal} onChange={(value) => update("showGoal", value)} /> : null}
					</>
				) : null}
				{crest && config.style !== "score" ? <Toggle label="Bilanz" checked={config.showScore} onChange={(value) => update("showScore", value)} /> : null}
				{!freeform ? <Toggle label="LP-Veränderung im Stream" checked={config.showLp} onChange={(value) => update("showLp", value)} /> : null}
				{!freeform ? <Toggle label="Letzte Spiele" checked={config.showHistory} onChange={(value) => update("showHistory", value)} /> : null}
				<Toggle label="MVP und ACE markieren" checked={config.showBadges} onChange={(value) => update("showBadges", value)} disabled={!history} />
				<Toggle
					label="Nur Spiele aus dem laufenden Stream"
					checked={config.sessionOnly && Boolean(config.streamer || !modern)}
					onChange={(value) => update("sessionOnly", value)}
					disabled={modern && !config.streamer}
				/>
				{!crest && !freeform && supportsLiveGame(config.style) ? (
					<Toggle label="Spieler im laufenden Spiel" checked={config.showLiveGame} onChange={(value) => update("showLiveGame", value)} />
				) : null}
				{!crest ? (
					<Toggle
						label="Andere Streamer im Spiel markieren"
						checked={config.showStreamerParticipants}
						onChange={(value) => update("showStreamerParticipants", value)}
						disabled={freeform && !liveGame}
					/>
				) : null}
				{!crest && !freeform ? (
					<Toggle label="Alle 30 Sekunden das letzte Spiel zeigen" checked={config.rotateLastGame} onChange={(value) => update("rotateLastGame", value)} />
				) : null}
				{["crest", "crest-compact", "overview", "tower"].includes(config.style) ? (
					<Toggle label="Wappen animieren" checked={config.animateCrest} onChange={(value) => update("animateCrest", value)} />
				) : null}
				{modern ? <Toggle label="#Tag anzeigen" checked={config.showTag} onChange={(value) => update("showTag", value)} /> : null}
				{!freeform && config.style !== "crest-compact" && config.style !== "tower" ? (
					<Toggle label="Spiegeln" checked={config.flip} onChange={(value) => update("flip", value)} />
				) : null}
			</div>
			{config.showStreamerParticipants && !crest ? (
				<p className="builder-note">
					Markiert werden nur Streamer, die das in ihrem{" "}
					<a href={accountUrl} className="underline underline-offset-2">
						Streamer-Profil
					</a>{" "}
					erlaubt haben.
				</p>
			) : null}
			{history && config.style !== "strip" && config.style !== "billboard" ? (
				<Field label="Zeilen für letzte Spiele">
					<ThemedSelect
						value={String(Math.min(config.historyRows, maxHistoryRows(config.style)))}
						onChange={(value) => update("historyRows", Number(value) as 1 | 2 | 3)}
						options={(maxHistoryRows(config.style) === 2 ? [1, 2] : [1, 2, 3]).map((rows) => ({
							value: String(rows),
							label: rows === 1 ? "1 Zeile" : `${rows} Zeilen`,
						}))}
						ariaLabel="Zeilen für letzte Spiele"
					/>
				</Field>
			) : null}
			{goal ? <GoalFields config={config} setConfig={setConfig} rank={rank} /> : null}
			{!freeform && history ? <p className="builder-note">MVP und ACE berechnen wir selbst. Riot liefert dafür keinen offiziellen Wert.</p> : null}
		</Panel>
	);
}

const CAMERA_LABELS: Record<CameraShape, string> = { wide: "16:9", classic: "4:3", square: "1:1" };

function SpecialOptions({ config, setConfig, accountUrl }: Pick<SettingsProps, "config" | "setConfig" | "accountUrl">) {
	const update = <K extends keyof CommunityOverlayConfig>(key: K, value: CommunityOverlayConfig[K]) => setConfig((current) => ({ ...current, [key]: value }));
	const { style } = config;
	const [cameraWidth, cameraHeight] = CAMERA_SIZES[config.camera];
	return (
		<Panel title="Inhalt" defaultOpen>
			{style === "alert" ? (
				<Choice
					label="Einblenden für (Sekunden)"
					value={config.rotationSeconds}
					options={OVERLAY_ROTATION_SECONDS.map((value) => ({ value, label: String(value) }))}
					onChange={(value) => update("rotationSeconds", value)}
				/>
			) : null}
			{style === "pool" ? (
				<Choice
					label="Anzahl Champions"
					value={config.historyRows}
					options={[1, 2, 3].map((value) => ({ value, label: String(value + 2) }))}
					onChange={(value) => update("historyRows", value as 1 | 2 | 3)}
				/>
			) : null}
			{style === "frame" ? (
				<fieldset className="builder-choice">
					<legend>Kamera-Format</legend>
					<div>
						{(Object.keys(CAMERA_LABELS) as CameraShape[]).map((camera) => (
							<button key={camera} type="button" aria-pressed={camera === config.camera} onClick={() => update("camera", camera)}>
								{CAMERA_LABELS[camera]}
							</button>
						))}
					</div>
				</fieldset>
			) : null}
			<ScaleChoice config={config} setConfig={setConfig} />
			<div className="grid gap-2">
				{style === "alert" ? <Toggle label="Auch Niederlagen zeigen" checked={config.showLosses} onChange={(value) => update("showLosses", value)} /> : null}
				{style === "alert" || style === "frame" ? <Toggle label="Rang" checked={config.showRank} onChange={(value) => update("showRank", value)} /> : null}
				{style === "frame" ? <Toggle label="Bilanz" checked={config.showScore} onChange={(value) => update("showScore", value)} /> : null}
				{style === "alert" || style === "climb" || style === "frame" ? (
					<Toggle label="LP-Veränderung" checked={config.showLp} onChange={(value) => update("showLp", value)} disabled={style === "frame" && !config.showScore} />
				) : null}
				{style === "alert" ? <Toggle label="MVP und ACE markieren" checked={config.showBadges} onChange={(value) => update("showBadges", value)} /> : null}
				{style === "alert" || style === "frame" ? (
					<Toggle label="Wappen animieren" checked={config.animateCrest} onChange={(value) => update("animateCrest", value)} />
				) : null}
				{style === "matchup" ? (
					<>
						<Toggle label="Warteschlange" checked={config.showQueue} onChange={(value) => update("showQueue", value)} />
						<Toggle label="Andere Streamer im Spiel nennen" checked={config.showStreamerParticipants} onChange={(value) => update("showStreamerParticipants", value)} />
					</>
				) : null}
				{style === "pool" || style === "frame" ? (
					<Toggle
						label="Nur Spiele aus dem laufenden Stream"
						checked={config.sessionOnly && Boolean(config.streamer)}
						onChange={(value) => update("sessionOnly", value)}
						disabled={!config.streamer}
					/>
				) : null}
				{style === "pool" || style === "climb" || style === "frame" ? (
					<Toggle label="#Tag anzeigen" checked={config.showTag} onChange={(value) => update("showTag", value)} />
				) : null}
			</div>
			{style === "alert" ? (
				<p className="builder-note">
					Erscheint ein bis vier Minuten nach dem Spiel, sobald Riot das Ergebnis liefert. Zum Platzieren in OBS hängst du <strong>&amp;test=1</strong> an den Link. Dann
					bleibt ein Beispiel stehen.
				</p>
			) : null}
			{style === "matchup" ? (
				<p className="builder-note">
					Außerhalb eines Spiels ist das Overlay leer. Zum Platzieren in OBS hängst du <strong>&amp;test=1</strong> an den Link. Die Rollen schätzen wir anhand der
					Champions.
					{config.showStreamerParticipants ? (
						<>
							{" "}
							Genannt werden nur Streamer, die es in ihrem{" "}
							<a href={accountUrl} className="text-[var(--accent)] underline-offset-2 hover:underline">
								Streamer-Profil
							</a>{" "}
							erlaubt haben.
						</>
					) : null}
				</p>
			) : null}
			{style === "climb" ? (
				<p className="builder-note">
					{config.streamer
						? "Die Kurve beginnt mit deinem Stream und bekommt nach jedem Ranked-Spiel einen Punkt. Das Overlay muss dafür in OBS laufen."
						: "Trage oben deinen Twitch-Kanal ein. Ohne ihn wissen wir nicht, wann dein Stream beginnt, und die Kurve bleibt leer."}
				</p>
			) : null}
			{style === "frame" ? (
				<p className="builder-note">
					Lege den Rahmen in OBS über deine Kamera und mach das Kamerabild {cameraWidth * config.scale} × {cameraHeight * config.scale} groß. Der Rahmen ist an jeder
					Seite 4 Pixel breit.
				</p>
			) : null}
		</Panel>
	);
}

function CrestOptions({ config, setConfig }: Pick<SettingsProps, "config" | "setConfig">) {
	return (
		<>
			<fieldset className="builder-choice">
				<legend>Zeile unter dem Namen</legend>
				<div>
					{OVERLAY_DISPLAY_MODES.map((mode) => {
						const active = config.displayModes.includes(mode);
						const last = active && config.displayModes.length === 1;
						return (
							<button
								key={mode}
								type="button"
								aria-pressed={active}
								aria-disabled={last}
								title={last ? "Eine Anzeige muss bleiben" : undefined}
								onClick={() => {
									if (last) return;
									setConfig((current) => ({
										...current,
										displayModes: OVERLAY_DISPLAY_MODES.filter((entry) => (entry === mode ? !active : current.displayModes.includes(entry))),
									}));
								}}
							>
								{MODE_LABELS[mode]}
							</button>
						);
					})}
				</div>
			</fieldset>
			{config.displayModes.length > 1 ? (
				<Choice
					label="Wechsel alle"
					value={config.rotationSeconds}
					options={OVERLAY_ROTATION_SECONDS.map((value) => ({ value, label: `${value} s` }))}
					onChange={(rotationSeconds) => setConfig((current) => ({ ...current, rotationSeconds }))}
				/>
			) : null}
		</>
	);
}

function ScaleChoice({ config, setConfig }: Pick<SettingsProps, "config" | "setConfig">) {
	return (
		<Choice
			label="Größe in OBS"
			value={config.scale}
			options={OVERLAY_SCALES.map((value) => ({ value, label: `${String(value).replace(".", ",")}×` }))}
			onChange={(scale) => setConfig((current) => ({ ...current, scale }))}
		/>
	);
}

function Choice({ label, value, options, onChange }: { label: string; value: number; options: Array<{ value: number; label: string }>; onChange: (value: number) => void }) {
	return (
		<fieldset className="builder-choice">
			<legend>{label}</legend>
			<div>
				{options.map((option) => (
					<button key={option.value} type="button" aria-pressed={option.value === value} onClick={() => onChange(option.value)}>
						{option.label}
					</button>
				))}
			</div>
		</fieldset>
	);
}

function GoalFields({ config, setConfig, rank }: Pick<SettingsProps, "config" | "setConfig" | "rank">) {
	const tier = rank?.tier.toUpperCase() ?? "";
	return (
		<>
			<Field label="Rangziel">
				<ThemedSelect
					value={config.goalTier}
					onChange={(value) => setConfig((current) => ({ ...current, goalTier: value as CommunityOverlayConfig["goalTier"] }))}
					options={COMMUNITY_OVERLAY_GOALS.map((goal) => ({ value: goal.value, label: goal.label }))}
					ariaLabel="Rangziel"
				/>
			</Field>
			{isApexTier(tier) ? (
				<Field label="LP am Start" hint="Ab hier zählt der Balken">
					<input
						type="number"
						name="goal-start-lp"
						autoComplete="off"
						inputMode="numeric"
						min="0"
						max="10000"
						value={config.goalStartLp ?? rank?.leaguePoints ?? 0}
						onChange={(event) => {
							const goalStartLp = Math.max(0, Math.min(10_000, Number(event.target.value) || 0));
							setConfig((current) => ({ ...current, goalStartLp }));
						}}
						className="builder-input"
					/>
				</Field>
			) : tier ? (
				<p className="builder-note">Der Balken startet bei {RANK_LABELS[tier] ?? tier} IV mit 0 LP.</p>
			) : null}
		</>
	);
}

export function ColorPanel({ config, setConfig }: Pick<SettingsProps, "config" | "setConfig">) {
	const update = <K extends keyof CommunityOverlayConfig>(key: K, value: CommunityOverlayConfig[K]) => setConfig((current) => ({ ...current, [key]: value }));
	const modern = isModernStyle(config.style) || config.modernBlocks;
	const surfaces = config.style !== "floating" && config.style !== "hud" && config.style !== "freeform";
	if (config.style === "portrait") return null;
	return (
		<Panel title="Farben">
			{surfaces ? (
				<div className="grid gap-2">
					<Toggle label="Hintergrund" checked={config.showBackground} onChange={(value) => update("showBackground", value)} />
					<Toggle label="Rahmen" checked={config.showBorder} onChange={(value) => update("showBorder", value)} />
				</div>
			) : null}
			<div className="grid grid-cols-2 gap-3">
				<ColorField label="Text" value={config.text} onChange={(value) => update("text", value)} />
				<ColorField label={modern ? "Zielbalken" : "Primär"} value={config.primary} onChange={(value) => update("primary", value)} />
				{!modern ? <ColorField label="Sekundär" value={config.secondary} onChange={(value) => update("secondary", value)} /> : null}
				{!modern ? <ColorField label="Highlight" value={config.highlight} onChange={(value) => update("highlight", value)} /> : null}
				{config.style === "freeform" || (surfaces && config.showBackground) ? (
					<ColorField label="Hintergrund" value={config.background} onChange={(value) => update("background", value)} />
				) : null}
				{config.style === "freeform" || (surfaces && config.showBorder) ? (
					<ColorField label="Rahmen" value={config.border} onChange={(value) => update("border", value)} />
				) : null}
			</div>
			{surfaces && config.showBackground ? (
				<Field label="Deckkraft" hint={`${config.backgroundOpacity} %`}>
					<input
						type="range"
						min="0"
						max="100"
						value={config.backgroundOpacity}
						onChange={(event) => update("backgroundOpacity", Number(event.target.value))}
						className="w-full accent-lime-300"
					/>
				</Field>
			) : null}
			{modern ? <p className="builder-note">Der Rang nimmt automatisch die Farbe deines Tiers an.</p> : null}
			{config.style === "freeform" ? <p className="builder-note">Einzelne Bausteine können eigene Farben haben.</p> : null}
			<button type="button" className="button ghost small" onClick={() => setConfig((current) => ({ ...current, ...styleColors(current.style) }))}>
				Farben zurücksetzen
			</button>
		</Panel>
	);
}
