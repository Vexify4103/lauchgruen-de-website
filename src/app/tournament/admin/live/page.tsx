import { redirect } from "next/navigation";
import type { ReactNode } from "react";
import { auth } from "@/lib/auth";
import { getMatchControlContext, type ControlMatch } from "@/lib/match-control";
import { getDraftState } from "@/lib/tournament-draft";
import { createDraftSequence, draftComplete, draftReady } from "@/lib/tournament-draft-shared";
import { bonusBanSideForMatch } from "@/lib/tournament-rules";
import type { TournamentMode } from "@/lib/tournament-mode";
import { getTournamentSettings } from "@/lib/tournament-settings";
import { TOURNAMENT_OWNER_DISCORD_IDS } from "@/lib/tournament-storage";
import { compactPoolLabel } from "@/lib/tournament-wheel-shared";
import { TournamentLink as Link } from "../../TournamentLink";
import { getSwissStageState, listSwissAudit } from "@/lib/tournament-swiss";
import { SwissDrawControl } from "./SwissDrawControl";
import { StageControlPanel } from "./StageControlPanel";
import { openStageTies, standingOverrideTitle } from "@/lib/tournament-stages";
import { PLAY_IN_GROUP } from "@/lib/tournament-runtime";
import { resolveUltimateBraveryMatchPlayers } from "@/lib/ultimate-bravery-match";
import { listUltimateBraveryRolls } from "@/lib/ultimate-bravery";
import { getUltimateBraveryDraftStatus, type UltimateBraveryDraftStatus } from "@/lib/ultimate-bravery-state";
import { usesFlexibleEngine, usesUltimateBravery } from "@/lib/tournament-kind";
import { getAdminVersions } from "@/lib/admin-version";
import { LiveMatchList, type LiveMatchItem } from "./LiveMatchList";
import { TournamentPauseButton } from "./TournamentPauseButton";

const MODE_LABEL: Record<TournamentMode, string> = {
	teaser: "Ankündigung",
	registration: "Anmeldung",
	preparation: "Vorbereitung",
	live: "Turnier live",
	paused: "Turnier pausiert",
	finished: "Abgeschlossen",
};

type LiveMatch = {
	match: ControlMatch;
	draftReady: boolean;
	draftComplete: boolean;
	actions: number;
	total: number;
};

export default async function AdminLiveDashboardPage() {
	const session = await auth();
	const discordId = session?.user?.discordId;
	if (!discordId || !TOURNAMENT_OWNER_DISCORD_IDS.has(discordId)) redirect("/tournament/admin");

	const [ctx, settings] = await Promise.all([getMatchControlContext(), getTournamentSettings()]);
	const isUltimateBravery = usesUltimateBravery(settings.activeTournament);
	const config = settings.structure;
	const swissData =
		config.dayOneFormat === "swiss" || config.dayOneFormat === "swiss-elimination"
			? await Promise.all([getSwissStageState(settings.activeTournament.id), listSwissAudit(settings.activeTournament.id, 12)])
			: null;
	const swissTeams = ctx.teams.filter((team) => team.group !== PLAY_IN_GROUP && team.storageKey);
	const swissTeamNames = swissTeams.map((team) => team.name);
	const stages = ctx.stages;
	const playInPanel =
		stages && config.playInTeamCount > 0
			? {
					required: config.playInTeamCount,
					pairs: stages.playIn
						? stages.playIn.matches.map((match) => ({
								matchId: match.id,
								teamAName: match.teamALabel,
								teamBName: match.teamBLabel,
								winner: match.winner,
								score: match.stored?.scoreA !== undefined && match.stored.scoreB !== undefined ? `${match.stored.scoreA}:${match.stored.scoreB}` : null,
								status: match.status,
							}))
						: null,
					candidates: ctx.teams
						.flatMap((team) => (team.storageKey ? [{ key: team.storageKey, name: team.name }] : []))
						.sort((a, b) => a.name.localeCompare(b.name, "de")),
				}
			: null;
	const playable = ctx.matches.filter((match) => match.teamAName && match.teamBName);
	const live = playable.filter((match) => match.status === "Live");
	const waiting = playable.filter((match) => match.status === "Pending");
	const scheduled = playable.filter((match) => match.status === "Scheduled");
	const finished = playable.filter((match) => match.status === "Finished");
	const running = [...live, ...waiting];
	const nextMatches = getNextMatches(scheduled);
	const missingScores = playable.filter((match) => match.status === "Finished" && (match.scoreA === undefined || match.scoreB === undefined));
	const unresolved = ctx.matches.filter((match) => !match.teamAName || !match.teamBName);
	const ultimateBraveryStatuses = new Map<string, UltimateBraveryDraftStatus>(
		isUltimateBravery
			? await Promise.all(
					playable.map(async (match) => {
						const [players, rolls] = await Promise.all([resolveUltimateBraveryMatchPlayers(match.id), listUltimateBraveryRolls(match.id)]);
						return [match.id, getUltimateBraveryDraftStatus(players ?? [], rolls)] as const;
					})
				)
			: []
	);
	const activeDrafts = isUltimateBravery ? [] : await Promise.all(running.map((match) => loadDraftState(match, settings.activeTournament)));
	const versions = await getAdminVersions(["settings", ...[...running, ...nextMatches].map((match) => `match:${match.id}`)]);
	const draftDetails = new Map(activeDrafts.map((entry) => [entry.match.id, draftDetail(entry)]));
	const toItem = (match: ControlMatch): LiveMatchItem => ({
		id: match.id,
		round: match.round,
		status: match.status,
		detail: isUltimateBravery
			? ultimateBraveryDetail(ultimateBraveryStatuses.get(match.id))
			: (draftDetails.get(match.id) ??
				(match.poolAssignment ? `Pools ${compactPoolLabel(match.poolAssignment.teamAPool)} · ${compactPoolLabel(match.poolAssignment.teamBPool)}` : null)),
		teamA: match.teamALabel,
		teamB: match.teamBLabel,
		casted: Boolean(match.isCasted),
		bestOf: match.bestOf,
		gamesPlayed: match.games.length,
		scoreA: match.scoreA ?? null,
		scoreB: match.scoreB ?? null,
		durationRequired: match.phase === "groups" && match.bestOf === 1,
		poolsDrawn: Boolean(match.poolAssignment),
		version: versions[`match:${match.id}`] ?? 0,
	});
	const mode = settings.activeTournament.mode;
	const flow = isUltimateBravery ? "rolls" : usesFlexibleEngine(settings.activeTournament) ? "fearless" : "pools";
	const tasks = buildTasks({ missingScores, matches: playable, ultimateBraveryStatuses });
	const showTasks = tasks.length > 0 || unresolved.length > 0;
	const ties = stages ? openStageTies(stages, config.advanceTeamCount) : [];
	const decisions = stages ? Object.entries(stages.overrides).map(([key, order]) => ({ key, title: standingOverrideTitle(key), order })) : [];

	return (
		<div className="grid gap-5">
			<section aria-label="Lage" className="flex flex-wrap items-center gap-x-8 gap-y-3 rounded-xl border border-[var(--line)] bg-[var(--admin-step)] px-5 py-4">
				<Figure value={live.length} label="live" tone={live.length ? "live" : undefined} />
				<Figure value={waiting.length} label="im Champ Select" />
				<Figure value={scheduled.length} label="geplant" />
				<Figure value={finished.length} label="beendet" />
				<Figure value={tasks.length} label={tasks.length === 1 ? "Aufgabe" : "Aufgaben"} tone={tasks.length ? "amber" : undefined} />
				<div className="ml-auto flex flex-wrap gap-2">
					<a href="/obs/broadcast" target="_blank" rel="noreferrer" className="button ghost small">
						OBS-Broadcast-Szenen ↗
					</a>
					<StateBadge active={mode === "live"} label={MODE_LABEL[mode]} />
					<StateBadge active={settings.draftEnabled} label={settings.draftEnabled ? "Matchzugriff aktiv" : "Matchzugriff pausiert"} />
					{mode === "live" || mode === "paused" ? <TournamentPauseButton paused={mode === "paused"} version={versions.settings ?? 0} /> : null}
				</div>
				{stages?.dayOne.pendingReason ? <p className="m-0 w-full border-t border-[var(--line)] pt-3 text-sm text-[var(--muted)]">{stages.dayOne.pendingReason}</p> : null}
			</section>

			<div className={`grid items-start gap-5 ${showTasks ? "xl:grid-cols-[minmax(0,1fr)_22rem]" : ""}`}>
				<LiveMatchList running={running.map(toItem)} upcoming={nextMatches.map(toItem)} finished={[...finished].reverse().map(toItem)} flow={flow} />

				{showTasks ? (
					<Panel title="Orga-Aufgaben" aria="Orga-Aufgaben" count={tasks.length}>
						{tasks.length === 0 ? (
							<p className="m-0 px-4 py-4 text-sm text-[var(--accent)]">Nichts offen.</p>
						) : (
							<ul className="m-0 list-none divide-y divide-[var(--line)] p-0">
								{tasks.slice(0, 10).map((task) => (
									<li key={`${task.matchId}-${task.label}`}>
										<Link href={`/tournament/admin/matches/${task.matchId}`} className="block px-4 py-2.5 transition hover:bg-[var(--admin-inset)]">
											<div className="truncate text-sm font-medium text-[var(--text)]">{task.title}</div>
											<div className={`mt-0.5 text-xs ${task.tone === "amber" ? "text-[var(--amber)]" : "text-[var(--muted)]"}`}>{task.label}</div>
										</Link>
									</li>
								))}
							</ul>
						)}
						{unresolved.length ? (
							<p className="m-0 border-t border-[var(--line)] px-4 py-2.5 text-xs text-[var(--muted)]">
								{unresolved.length} {unresolved.length === 1 ? "Match wartet" : "Matches warten"} noch auf Teams aus früheren Runden.
							</p>
						) : null}
					</Panel>
				) : null}
			</div>

			{stages ? <StageControlPanel pendingReason={null} playIn={playInPanel} ties={ties} decisions={decisions} /> : null}

			{swissData ? (
				<SwissDrawControl
					initialState={swissData[0]}
					configuredRounds={config.swissRounds}
					teams={swissTeamNames}
					initialAudit={swissData[1]}
					potTeams={swissTeams.map((team) => ({ key: team.storageKey!, name: team.name }))}
					teamDrawEnabled={config.dayOneFormat === "swiss" && swissTeams.length === 8 && config.advanceTeamCount === 8 && config.swissRounds === 4}
					seededOrder={config.swissRoundOneSeeding === "seeded" ? [...swissTeams].sort((a, b) => a.seed - b.seed).map((team) => team.storageKey!) : undefined}
				/>
			) : null}
		</div>
	);
}

async function loadDraftState(match: ControlMatch, active: Parameters<typeof bonusBanSideForMatch>[1]): Promise<LiveMatch> {
	const draft = await getDraftState(match.id);
	const sequence = createDraftSequence(bonusBanSideForMatch(match, active));
	return { match, draftReady: draftReady(draft), draftComplete: draftComplete(draft, sequence), actions: draft.actions.length, total: sequence.length };
}

function draftDetail(entry: LiveMatch) {
	if (entry.draftComplete) return "Draft fertig, im Spiel";
	return entry.draftReady ? `Draft ${entry.actions}/${entry.total}` : "Wartet auf Captains";
}

/** Play-in first, then Day 1 alternating between groups, then the playoffs. */
function getNextMatches(matches: ControlMatch[]) {
	const playIn = matches.filter((match) => match.phase === "play-in");
	const groupMatches = matches.filter((match) => match.phase === "groups");
	const byGroup = new Map<string, ControlMatch[]>();
	for (const match of groupMatches) {
		const group = match.group ?? /^([a-p])-/.exec(match.id)?.[1]?.toUpperCase() ?? "";
		byGroup.set(group, [...(byGroup.get(group) ?? []), match]);
	}
	const lanes = [...byGroup.values()];
	const interleaved = Array.from({ length: Math.max(0, ...lanes.map((lane) => lane.length)) }, (_, index) => lanes.flatMap((lane) => (lane[index] ? [lane[index]] : []))).flat();
	return [...playIn, ...interleaved, ...matches.filter((match) => match.phase === "playoffs")].slice(0, 6);
}

function buildTasks({
	missingScores,
	matches,
	ultimateBraveryStatuses,
}: {
	missingScores: ControlMatch[];
	matches: ControlMatch[];
	ultimateBraveryStatuses: Map<string, UltimateBraveryDraftStatus>;
}) {
	const title = (match: ControlMatch | undefined, matchId: string) => (match ? `${match.teamALabel} vs ${match.teamBLabel}` : matchId);
	return [
		...[...ultimateBraveryStatuses.entries()]
			.filter(([, status]) => status.rerollRequestCount > 0)
			.map(([matchId, status]) => ({
				matchId,
				title: title(
					matches.find((match) => match.id === matchId),
					matchId
				),
				label: `${status.rerollRequestCount} Reroll-Ausnahme${status.rerollRequestCount === 1 ? "" : "n"} offen`,
				tone: "amber" as const,
			})),
		...missingScores.map((match) => ({ matchId: match.id, title: title(match, match.id), label: "Ergebnis fehlt", tone: "amber" as const })),
	];
}

function ultimateBraveryDetail(status: UltimateBraveryDraftStatus | undefined) {
	if (!status) return null;
	return status.rerollRequestCount ? `${status.rerollRequestCount} Ausnahme offen` : `${status.lockedCount}/${status.totalPlayers} bestätigt`;
}

function Figure({ value, label, tone }: { value: number; label: string; tone?: "live" | "amber" }) {
	const color = tone === "live" ? "text-[var(--live)]" : tone === "amber" ? "text-[var(--amber)]" : value ? "text-[var(--text)]" : "text-[var(--muted)]";
	return (
		<div className="flex items-baseline gap-2">
			<strong className={`font-display text-2xl font-semibold tabular-nums ${color}`}>{value}</strong>
			<span className="text-sm text-[var(--muted)]">{label}</span>
		</div>
	);
}

function Panel({ title, aria, count, children }: { title: string; aria: string; count?: number; children: ReactNode }) {
	return (
		<section aria-label={aria} className="overflow-hidden rounded-xl border border-[var(--line)] bg-[var(--admin-step)]">
			<header className="flex items-center justify-between gap-3 border-b border-[var(--line)] px-4 py-3">
				<h2 className="m-0 text-sm font-semibold text-[var(--text)]">{title}</h2>
				{count !== undefined ? <span className="font-mono text-xs text-[var(--muted)]">{count}</span> : null}
			</header>
			{children}
		</section>
	);
}

function StateBadge({ active, label }: { active: boolean; label: string }) {
	return (
		<span className="tally rounded-full border border-[var(--line)] px-3 py-1.5" data-tone={active ? "ok" : "warn"}>
			{label}
		</span>
	);
}
