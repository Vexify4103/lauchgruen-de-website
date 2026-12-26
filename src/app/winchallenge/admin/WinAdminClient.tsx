"use client";

import { useCallback, useEffect, useMemo, useState, type ReactNode } from "react";
import { ThemedSelect } from "@/components/ThemedSelect";
import type { DeckKeyInfo } from "@/lib/winchallenge/extras";
import { missingChecks, type ReadyCheck } from "@/lib/winchallenge/readiness";
import type { SubChannelInfo } from "@/lib/winchallenge/subcheck";
import { formatElapsed } from "@/lib/winchallenge/timer";
import type { WinChallenge, WinGame, WinParticipant, WinPayout, WinTeam, WinTeamStatus } from "@/lib/winchallenge/types";
import { DiscordPanel } from "./DiscordPanel";
import { Message, SubpageHeader } from "../parts";
import { formatDateTime, fromLocalInput, toLocalInput, winFetch } from "../win-api";

type AdminTeam = WinTeam & { elapsedMs: number; playMs: Record<string, number> };
type AdminEvent = { id: string; at: string; actor: string; kind: string; teamId?: string; gameId?: string; reason?: string; liveCheck?: string };
type AdminState = {
	serverNow: number;
	challenge: WinChallenge | null;
	teams: AdminTeam[];
	participants: (WinParticipant & { subChannel: string; subChannelOk: boolean | null; readiness: ReadyCheck[]; deckKey: DeckKeyInfo | null })[];
	payouts: WinPayout[];
	events: AdminEvent[];
	subChannels: SubChannelInfo[];
	fallbackChannel: string;
};

const STATUS_LABEL: Record<WinTeamStatus, string> = {
	forming: "sucht Partner",
	ready: "bereit",
	running: "läuft",
	paused: "pausiert",
	finished: "fertig",
	"gave-up": "aufgegeben",
};

const CHALLENGE_STATUS: Record<WinChallenge["status"], string> = { draft: "Entwurf", open: "offen", ended: "beendet", archived: "archiviert" };

const EVENT_LABEL: Record<string, string> = {
	signup: "Anmeldung",
	withdraw: "Abgemeldet",
	"team-create": "Team erstellt",
	"team-join": "Team beigetreten",
	"team-leave": "Team verlassen",
	start: "Start",
	pause: "Pause",
	resume: "Weiter",
	done: "Geschafft",
	undo: "Rückgängig",
	plus: "+1",
	minus: "−1",
	reset: "Zurückgesetzt",
	current: "Aktuelles Spiel",
	"give-up": "Aufgegeben",
	"game-done": "Spiel geschafft",
	"team-finished": "Team fertig",
	admin: "Admin-Korrektur",
	"challenge-ended": "Challenge beendet",
	payout: "Sub-Status",
};

const input =
	"w-full rounded-lg border border-[var(--line-strong)] bg-[var(--bg)] px-3 py-2 text-sm text-[var(--text)] focus-visible:outline-2 focus-visible:outline-[var(--accent)]";
const label = "grid gap-1.5 text-xs font-medium text-[var(--muted)]";

function Panel({ title, description, children, actions }: { title: string; description?: string; children: ReactNode; actions?: ReactNode }) {
	return (
		<section className="wc-panel">
			<div className="flex flex-wrap items-start justify-between gap-3">
				<div>
					<h2 className="wc-block-title">{title}</h2>
					{description ? <p className="mt-1 max-w-3xl text-sm leading-6 text-[var(--muted)]">{description}</p> : null}
				</div>
				{actions}
			</div>
			<div className="mt-5">{children}</div>
		</section>
	);
}

export function WinAdminClient() {
	const [state, setState] = useState<AdminState | null>(null);
	const [error, setError] = useState<string | null>(null);
	const [notice, setNotice] = useState<string | null>(null);

	const load = useCallback(async () => {
		try {
			setState(await winFetch<AdminState>("/api/winchallenge/admin"));
			setError(null);
		} catch (cause) {
			setError(cause instanceof Error ? cause.message : "Laden fehlgeschlagen.");
		}
	}, []);

	useEffect(() => {
		void load();
	}, [load]);

	const run = useCallback(
		async (body: Record<string, unknown>, success: string) => {
			setNotice(null);
			try {
				await winFetch("/api/winchallenge/admin", { body });
				setNotice(success);
				setError(null);
				await load();
				return true;
			} catch (cause) {
				setError(cause instanceof Error ? cause.message : "Aktion fehlgeschlagen.");
				return false;
			}
		},
		[load]
	);

	if (!state) {
		return <p className="text-sm text-[var(--muted)]">{error ?? "Lade Admin-Daten…"}</p>;
	}

	return (
		<div className="stage wc">
			<SubpageHeader title="Admin">
				{state.challenge
					? `${state.challenge.name}, ${CHALLENGE_STATUS[state.challenge.status]}, Start ${formatDateTime(state.challenge.startAt)}`
					: "Noch keine Challenge angelegt."}
			</SubpageHeader>
			<div aria-live="polite" className="wc-messages">
				{error ? <Message tone="danger">{error}</Message> : null}
				{notice ? <Message>{notice}</Message> : null}
			</div>
			<SetupPanel
				challenge={state.challenge}
				hasTeams={state.teams.some((team) => team.segments.length > 0)}
				onSave={(body) => run({ action: "save-challenge", ...body }, "Challenge gespeichert.")}
			/>
			{state.challenge ? (
				<>
					{state.challenge.status === "open" ? <ReadyPanel state={state} /> : null}
					<TeamsPanel state={state} run={run} />
					<GameTimesPanel state={state} />
					<AssignPanel state={state} run={run} />
					<ParticipantsPanel state={state} run={run} />
					<DiscordPanel />
					<EndPanel state={state} run={run} />
					<EventsPanel state={state} />
				</>
			) : null}
		</div>
	);
}

/* ------------------------------------------------------------------ setup */

function emptyGame(index: number): WinGame {
	return { id: `spiel-${index + 1}`, title: "", goal: "", type: "check" };
}

function SetupPanel({ challenge, hasTeams, onSave }: { challenge: WinChallenge | null; hasTeams: boolean; onSave: (body: Record<string, unknown>) => Promise<boolean> }) {
	const [name, setName] = useState(challenge?.name ?? "Win Challenge");
	const [startAt, setStartAt] = useState(toLocalInput(challenge?.startAt));
	const [signupOpen, setSignupOpen] = useState(challenge?.signupOpen ?? true);
	const [split, setSplit] = useState<[number, number, number]>(challenge?.split ?? [50, 30, 20]);
	const [games, setGames] = useState<WinGame[]>(challenge?.games.length ? challenge.games : [emptyGame(0)]);
	const [saving, setSaving] = useState(false);
	const locked = challenge !== null && challenge.status !== "draft" && challenge.status !== "open";
	const splitSum = split[0] + split[1] + split[2];

	function updateGame(index: number, patch: Partial<WinGame>) {
		setGames((current) => current.map((game, position) => (position === index ? { ...game, ...patch } : game)));
	}
	function moveGame(index: number, delta: number) {
		setGames((current) => {
			const target = index + delta;
			if (target < 0 || target >= current.length) return current;
			const next = [...current];
			[next[index], next[target]] = [next[target], next[index]];
			return next;
		});
	}

	async function save(status?: "draft" | "open") {
		if (!startAt) return;
		setSaving(true);
		await onSave({
			name,
			startAt: fromLocalInput(startAt),
			signupOpen,
			split,
			status,
			games: games.map((game) => ({
				id: game.id.trim(),
				title: game.title.trim(),
				goal: game.goal.trim(),
				type: game.type,
				...(game.type === "counter" ? { target: game.target ?? 1 } : {}),
				...(game.icon?.trim() ? { icon: game.icon.trim() } : {}),
				...(game.note?.trim() ? { note: game.note.trim() } : {}),
			})),
		});
		setSaving(false);
	}

	return (
		<Panel
			title="Einrichtung"
			description="Name, Startzeit, Spieleliste und Aufteilung des Einsatzes. Vor dem Start ist der Timer gesperrt. Die Uhr läuft für alle ab dem Start, wer zuerst fertig ist, gewinnt. Die Reihenfolge der Spiele ist nur für die Anzeige."
		>
			{hasTeams ? (
				<p className="mb-4 rounded-lg border border-[var(--amber)] px-3 py-2 text-sm text-[var(--amber)]">
					Teams spielen schon. Änderungen an der Spieleliste wirken sofort auf alle Overlays.
				</p>
			) : null}
			<fieldset disabled={locked || saving} className="grid gap-5">
				<div className="grid gap-4 sm:grid-cols-2">
					<label className={label}>
						Name
						<input className={input} value={name} onChange={(event) => setName(event.target.value)} maxLength={80} />
					</label>
					<label className={label}>
						Start (deutsche Zeit)
						<input className={input} type="datetime-local" value={startAt} onChange={(event) => setStartAt(event.target.value)} />
					</label>
					<label className="flex items-center gap-2 text-sm text-[var(--text)]">
						<input type="checkbox" checked={signupOpen} onChange={(event) => setSignupOpen(event.target.checked)} />
						Anmeldung offen
					</label>
					<div className={label}>
						Aufteilung Platz 1 / 2 / 3 in %{splitSum !== 100 ? <span className="text-[var(--danger)]"> (Summe {splitSum}, muss 100 sein)</span> : null}
						<div className="flex gap-2">
							{split.map((value, index) => (
								<input
									key={index}
									aria-label={`Platz ${index + 1} in Prozent`}
									className={input}
									type="number"
									min={0}
									max={100}
									value={value}
									onChange={(event) =>
										setSplit(
											(current) => current.map((entry, position) => (position === index ? Number(event.target.value) : entry)) as [number, number, number]
										)
									}
								/>
							))}
						</div>
					</div>
				</div>

				<div className="grid gap-3">
					<h3 className="text-sm font-semibold text-[var(--text)]">Spiele ({games.length})</h3>
					{games.map((game, index) => (
						<div key={index} className="grid gap-3 rounded-xl border border-[var(--line)] p-3 md:grid-cols-[120px_1fr_1.4fr_120px_90px_auto]">
							<label className={label}>
								ID
								<input className={input} value={game.id} onChange={(event) => updateGame(index, { id: event.target.value.toLowerCase() })} />
							</label>
							<label className={label}>
								Spiel
								<input className={input} value={game.title} onChange={(event) => updateGame(index, { title: event.target.value })} placeholder="z. B. Mario Kart" />
							</label>
							<label className={label}>
								Ziel
								<input
									className={input}
									value={game.goal}
									onChange={(event) => updateGame(index, { goal: event.target.value })}
									placeholder="z. B. 150cc Cup gewinnen"
								/>
							</label>
							<label className={label}>
								Art
								<ThemedSelect
									value={game.type}
									onChange={(value) => updateGame(index, { type: value as WinGame["type"] })}
									ariaLabel="Art"
									options={[
										{ value: "check", label: "Abhaken" },
										{ value: "counter", label: "Zähler" },
									]}
								/>
							</label>
							<label className={label}>
								Ziel-Zahl
								<input
									className={input}
									type="number"
									min={1}
									disabled={game.type !== "counter"}
									value={game.type === "counter" ? (game.target ?? 1) : ""}
									onChange={(event) => updateGame(index, { target: Number(event.target.value) })}
								/>
							</label>
							<label className={`${label} md:col-span-5`}>
								Hinweis für Spieler (optional, nicht im Overlay)
								<input
									className={input}
									value={game.note ?? ""}
									onChange={(event) => updateGame(index, { note: event.target.value })}
									maxLength={300}
									placeholder="z. B. Map-Code 1234-5678-9012"
								/>
							</label>
							<div className="flex items-end gap-1 md:col-start-6 md:row-start-1">
								<button type="button" className="button small ghost" onClick={() => moveGame(index, -1)} aria-label={`${game.title || game.id} nach oben`}>
									↑
								</button>
								<button type="button" className="button small ghost" onClick={() => moveGame(index, 1)} aria-label={`${game.title || game.id} nach unten`}>
									↓
								</button>
								<button
									type="button"
									className="button small ghost"
									onClick={() => setGames((current) => current.filter((_, position) => position !== index))}
									aria-label={`${game.title || game.id} entfernen`}
								>
									✕
								</button>
							</div>
						</div>
					))}
					<button type="button" className="button small ghost justify-self-start" onClick={() => setGames((current) => [...current, emptyGame(current.length)])}>
						Spiel hinzufügen
					</button>
				</div>

				<div className="flex flex-wrap gap-3">
					<button type="button" className="button primary" disabled={!startAt || splitSum !== 100} onClick={() => save()}>
						{saving ? "Speichere…" : "Speichern"}
					</button>
					{!challenge || challenge.status === "draft" ? (
						<button type="button" className="button ghost" disabled={!startAt || splitSum !== 100} onClick={() => save("open")}>
							Speichern und veröffentlichen
						</button>
					) : null}
				</div>
				{!challenge || challenge.status === "draft" ? <p className="text-xs text-[var(--muted)]">Ein Entwurf ist öffentlich noch nicht sichtbar.</p> : null}
			</fieldset>
		</Panel>
	);
}

/* ------------------------------------------------------------------ readiness */

const MISSING_LABEL: Record<ReadyCheck["id"], string> = {
	partner: "kein Partner",
	twitch: "Twitch nicht verknüpft",
	sub: "Sub-Kanal ist kein Affiliate",
	tracking: "Sub-Erkennung aus",
	overlay: "Overlay nie geöffnet",
};

/** Who still has to do something before the start. */
function ReadyPanel({ state }: { state: AdminState }) {
	const open = state.participants.map((participant) => ({ participant, missing: missingChecks(participant.readiness) })).filter((row) => row.missing.length);
	const noOverlay = state.teams.filter((team) => {
		const member = state.participants.find((participant) => participant.teamId === team.id);
		return member?.readiness.some((check) => check.id === "overlay" && !check.ok);
	});
	const noTracking = state.participants.filter((participant) => participant.readiness.some((check) => check.id === "tracking" && !check.ok));
	return (
		<Panel
			title={`Bereit: ${state.participants.length - open.length} von ${state.participants.length} Spielern`}
			description="Bereit heißt: Partner gefunden, Twitch verknüpft und ein Sub-Kanal, auf dem man Subs verschenken kann. Das Overlay ist freiwillig."
		>
			{open.length ? (
				<ul className="grid gap-1">
					{open.map(({ participant, missing }) => (
						<li key={participant.id} className="flex flex-wrap justify-between gap-x-4 rounded-lg px-3 py-2 text-sm odd:bg-[var(--bg)]">
							<span className="text-[var(--text)]">{participant.discordName}</span>
							<span className="text-[var(--amber)]">{missing.map((check) => MISSING_LABEL[check.id]).join(", ")}</span>
						</li>
					))}
				</ul>
			) : (
				<p className="text-sm text-[var(--muted)]">Alle Spieler sind bereit.</p>
			)}
			{noTracking.length ? (
				<p className="mt-4 text-sm text-[var(--muted)]">Sub-Erkennung noch aus (freiwillig): {noTracking.map((participant) => participant.discordName).join(", ")}</p>
			) : null}
			{noOverlay.length ? <p className="mt-4 text-sm text-[var(--muted)]">Overlay noch nicht in OBS geöffnet: {noOverlay.map((team) => team.name).join(", ")}</p> : null}
		</Panel>
	);
}

/* ------------------------------------------------------------------ teams */

type Run = (body: Record<string, unknown>, success: string) => Promise<boolean>;

function TeamsPanel({ state, run }: { state: AdminState; run: Run }) {
	const [openId, setOpenId] = useState<string | null>(null);
	const names = useMemo(() => new Map(state.participants.map((entry) => [entry.id, entry])), [state.participants]);
	const games = state.challenge?.games ?? [];

	return (
		<Panel title={`Teams (${state.teams.length})`} description="Zeit, Status und Fortschritt korrigieren. Jede Korrektur braucht einen Grund und landet im Protokoll.">
			{state.teams.length === 0 ? <p className="text-sm text-[var(--muted)]">Noch keine Teams.</p> : null}
			<ul className="grid gap-2">
				{state.teams.map((team) => {
					const done = games.filter((game) => team.progress[game.id]?.doneAt).length;
					return (
						<li key={team.id} className="rounded-xl border border-[var(--line)]">
							<button
								type="button"
								className="grid w-full gap-1 px-4 py-3 text-left sm:grid-cols-[1.4fr_1.6fr_110px_90px_110px] sm:items-center"
								aria-expanded={openId === team.id}
								onClick={() => setOpenId((current) => (current === team.id ? null : team.id))}
							>
								<span className="font-semibold text-[var(--text)]">{team.name}</span>
								<span className="text-sm text-[var(--muted)]">{team.memberIds.map((id) => names.get(id)?.discordName ?? "?").join(" + ")}</span>
								<span className="text-sm text-[var(--muted)]">{STATUS_LABEL[team.status]}</span>
								<span className="text-sm tabular-nums text-[var(--text)]">
									{done}/{games.length}
								</span>
								<span className="font-mono text-sm tabular-nums text-[var(--text)]">{formatElapsed(team.elapsedMs)}</span>
							</button>
							{openId === team.id ? (
								<>
									<TeamGameTimes team={team} games={games} />
									<TeamRuleForm team={team} games={games} run={run} />
									<TeamCorrectionForm team={team} games={games} run={run} />
								</>
							) : null}
						</li>
					);
				})}
			</ul>
		</Panel>
	);
}

/** Play time per game: time the game was marked current while the team's timer ran. */
function TeamGameTimes({ team, games }: { team: AdminTeam; games: WinGame[] }) {
	return (
		<div className="border-t border-[var(--line)] px-4 py-3">
			<p className="text-xs font-semibold text-[var(--muted)]">Zeit pro Spiel</p>
			<ul className="mt-2 grid gap-1 text-sm sm:grid-cols-2">
				{games.map((game) => {
					const progress = team.progress[game.id];
					const current = team.currentGameId === game.id;
					return (
						<li key={game.id} className="flex items-center justify-between gap-3 rounded-lg px-2 py-1 odd:bg-[var(--bg)]">
							<span className="truncate text-[var(--text)]">
								{progress?.doneAt ? "✓ " : current ? "▶ " : ""}
								{game.title}
							</span>
							<span className="shrink-0 text-[var(--muted)]">
								<span className="font-mono tabular-nums text-[var(--text)]">{formatElapsed(team.playMs[game.id] ?? 0)}</span>
								{game.type === "counter" ? ` · ${(progress?.tries ?? 0) + 1}. Versuch` : ""}
							</span>
						</li>
					);
				})}
			</ul>
		</div>
	);
}

/** Fastest finished teams per game, by play time. */
function GameTimesPanel({ state }: { state: AdminState }) {
	const games = state.challenge?.games ?? [];
	const rows = games.map((game) => ({
		game,
		best: state.teams
			.filter((team) => team.progress[game.id]?.doneAt && (team.playMs[game.id] ?? 0) > 0)
			.sort((a, b) => a.playMs[game.id] - b.playMs[game.id])
			.slice(0, 3),
	}));
	return (
		<Panel
			title="Schnellste pro Spiel"
			description="Gespielte Zeit pro Spiel: läuft, solange das Spiel bei laufendem Timer als aktuelles Spiel markiert ist. Pausen zählen nicht, Wechsel zwischen Spielen werden zusammengerechnet."
		>
			<ul className="grid gap-2 sm:grid-cols-2">
				{rows.map(({ game, best }) => (
					<li key={game.id} className="rounded-xl border border-[var(--line)] px-4 py-3">
						<p className="font-semibold text-[var(--text)]">{game.title}</p>
						{best.length === 0 ? <p className="mt-1 text-sm text-[var(--muted)]">Noch kein Team fertig.</p> : null}
						<ol className="mt-1 grid gap-0.5 text-sm">
							{best.map((team, index) => (
								<li key={team.id} className="flex justify-between gap-3">
									<span className="truncate text-[var(--muted)]">
										{index + 1}. {team.name}
									</span>
									<span className="font-mono tabular-nums text-[var(--text)]">{formatElapsed(team.playMs[game.id])}</span>
								</li>
							))}
						</ol>
					</li>
				))}
			</ul>
		</Panel>
	);
}

/** Own rule for one game of this team. Players and visitors see title, goal and reason. Counter games can also get their own target. */
function TeamRuleForm({ team, games, run }: { team: AdminTeam; games: WinGame[]; run: Run }) {
	const [gameId, setGameId] = useState("");
	const [title, setTitle] = useState("");
	const [goal, setGoal] = useState("");
	const [target, setTarget] = useState("");
	const [reason, setReason] = useState("");
	const [busy, setBusy] = useState(false);
	const saved = gameId ? team.gameRules?.[gameId] : undefined;
	const isCounter = games.find((entry) => entry.id === gameId)?.type === "counter";
	const targetNumber = Number(target);
	const targetOk = !isCounter || (Number.isInteger(targetNumber) && targetNumber >= 1 && targetNumber <= 100_000);

	function pick(id: string) {
		const game = games.find((entry) => entry.id === id);
		const rule = team.gameRules?.[id];
		setGameId(id);
		setTitle(rule?.title ?? game?.title ?? "");
		setGoal(rule?.goal ?? game?.goal ?? "");
		setTarget(String(rule?.target ?? game?.target ?? 1));
		setReason(rule?.reason ?? "");
	}

	async function send(rule: { title: string; goal: string; reason: string; target?: number } | null) {
		setBusy(true);
		const ok = await run(
			{ action: "team-rule", teamId: team.id, gameId, rule },
			rule ? `Eigene Regel für ${team.name} gespeichert.` : `Eigene Regel für ${team.name} entfernt.`
		);
		setBusy(false);
		if (ok && !rule) setGameId("");
	}

	return (
		<div className="grid gap-3 border-t border-[var(--line)] px-4 py-4">
			<p className="text-xs text-[var(--muted)]">Eigene Regel für ein Spiel, wenn das Team es nicht normal spielen kann. Alle sehen sie samt Begründung.</p>
			<div className={label}>
				Spiel
				<ThemedSelect
					value={gameId}
					onChange={pick}
					ariaLabel="Spiel mit eigener Regel"
					options={[
						{ value: "", label: "Spiel wählen" },
						...games.map((game) => ({ value: game.id, label: team.gameRules?.[game.id] ? `${game.title} (eigene Regel)` : game.title })),
					]}
				/>
			</div>
			{gameId ? (
				<>
					<div className="grid gap-3 sm:grid-cols-2">
						<label className={label}>
							Titel für dieses Team
							<input className={input} value={title} onChange={(event) => setTitle(event.target.value)} maxLength={80} />
						</label>
						<label className={label}>
							Ziel für dieses Team
							<input className={input} value={goal} onChange={(event) => setGoal(event.target.value)} maxLength={200} />
						</label>
					</div>
					{isCounter ? (
						<label className={label}>
							Zielzahl für dieses Team (Zähler)
							<input className={input} type="number" min={1} max={100000} value={target} onChange={(event) => setTarget(event.target.value)} />
						</label>
					) : null}
					<label className={label}>
						Begründung (öffentlich)
						<input className={input} value={reason} onChange={(event) => setReason(event.target.value)} maxLength={300} />
					</label>
					<div className="flex flex-wrap gap-3">
						<button
							type="button"
							className="button primary"
							disabled={busy || !title.trim() || !goal.trim() || !targetOk || reason.trim().length < 3}
							onClick={() => send({ title: title.trim(), goal: goal.trim(), reason: reason.trim(), ...(isCounter ? { target: targetNumber } : {}) })}
						>
							Regel speichern
						</button>
						{saved ? (
							<button type="button" className="button ghost" disabled={busy} onClick={() => send(null)}>
								Regel entfernen
							</button>
						) : null}
					</div>
				</>
			) : null}
		</div>
	);
}

function TeamCorrectionForm({ team, games, run }: { team: AdminTeam; games: WinGame[]; run: Run }) {
	const [reason, setReason] = useState("");
	const [minutes, setMinutes] = useState("");
	const [status, setStatus] = useState<WinTeamStatus>(team.status);
	const [name, setName] = useState(team.name);
	const [progress, setProgress] = useState(() =>
		Object.fromEntries(
			games.map((game) => [game.id, { count: team.progress[game.id]?.count ?? 0, tries: team.progress[game.id]?.tries ?? 0, done: Boolean(team.progress[game.id]?.doneAt) }])
		)
	);
	const [busy, setBusy] = useState(false);

	async function submit() {
		const delta = Number(minutes.replace(",", "."));
		const changedProgress = Object.fromEntries(
			Object.entries(progress).filter(([gameId, value]) => {
				const before = team.progress[gameId];
				return value.count !== (before?.count ?? 0) || value.tries !== (before?.tries ?? 0) || value.done !== Boolean(before?.doneAt);
			})
		);
		setBusy(true);
		const ok = await run(
			{
				action: "team-correct",
				teamId: team.id,
				reason,
				...(minutes.trim() && Number.isFinite(delta) && delta !== 0 ? { adjustMs: team.adjustMs + Math.round(delta * 60_000) } : {}),
				...(status !== team.status ? { status } : {}),
				...(name.trim() !== team.name ? { name: name.trim() } : {}),
				...(Object.keys(changedProgress).length ? { progress: changedProgress } : {}),
			},
			`${team.name} korrigiert.`
		);
		setBusy(false);
		if (ok) {
			setMinutes("");
			setReason("");
		}
	}

	return (
		<div className="grid gap-4 border-t border-[var(--line)] px-4 py-4">
			<p className="text-xs text-[var(--muted)]">
				Beitrittscode: <span className="font-mono text-[var(--text)]">{team.joinCode}</span> · Korrektur bisher: {Math.round(team.adjustMs / 60_000)} min · Overlay-Slug:{" "}
				{team.slug}
			</p>
			<div className="grid gap-4 sm:grid-cols-3">
				<label className={label}>
					Zeit korrigieren um (Minuten, z. B. -480)
					<input className={input} inputMode="decimal" value={minutes} onChange={(event) => setMinutes(event.target.value)} />
				</label>
				<label className={label}>
					Status
					<ThemedSelect
						value={status}
						onChange={(value) => setStatus(value as WinTeamStatus)}
						ariaLabel="Status"
						options={Object.entries(STATUS_LABEL).map(([value, text]) => ({ value, label: text }))}
					/>
				</label>
				<label className={label}>
					Teamname
					<input className={input} value={name} onChange={(event) => setName(event.target.value)} maxLength={40} />
				</label>
			</div>
			<div className="grid gap-2">
				{games.map((game) => (
					<div key={game.id} className="grid grid-cols-[1fr_80px_80px_auto] items-center gap-2 text-sm">
						<span className="text-[var(--text)]">{game.title || game.id}</span>
						<input
							aria-label={`${game.title} Zähler`}
							className={input}
							type="number"
							min={0}
							value={progress[game.id]?.count ?? 0}
							onChange={(event) => setProgress((current) => ({ ...current, [game.id]: { ...current[game.id], count: Number(event.target.value) } }))}
						/>
						<input
							aria-label={`${game.title} Versuche`}
							className={input}
							type="number"
							min={0}
							value={progress[game.id]?.tries ?? 0}
							onChange={(event) => setProgress((current) => ({ ...current, [game.id]: { ...current[game.id], tries: Number(event.target.value) } }))}
						/>
						<label className="flex items-center gap-1 text-xs text-[var(--muted)]">
							<input
								type="checkbox"
								checked={progress[game.id]?.done ?? false}
								onChange={(event) => setProgress((current) => ({ ...current, [game.id]: { ...current[game.id], done: event.target.checked } }))}
							/>
							geschafft
						</label>
					</div>
				))}
				<p className="text-xs text-[var(--muted)]">Spalten: Zähler, Versuche, geschafft.</p>
			</div>
			<label className={label}>
				Grund (Pflicht)
				<input className={input} value={reason} onChange={(event) => setReason(event.target.value)} placeholder="z. B. Spiel versehentlich abgehakt" maxLength={300} />
			</label>
			<div className="flex flex-wrap gap-3">
				<button type="button" className="button primary" disabled={busy || reason.trim().length < 3} onClick={submit}>
					Korrektur speichern
				</button>
				<button
					type="button"
					className="button danger"
					disabled={busy || reason.trim().length < 3}
					onClick={() => {
						if (window.confirm(`Team "${team.name}" wirklich entfernen? Die Spieler bleiben angemeldet.`))
							void run({ action: "team-remove", teamId: team.id, reason }, `${team.name} entfernt.`);
					}}
				>
					Team entfernen
				</button>
			</div>
		</div>
	);
}

/* ------------------------------------------------------------------ participants */

function AssignPanel({ state, run }: { state: AdminState; run: Run }) {
	const [playerId, setPlayerId] = useState("");
	const [partnerKey, setPartnerKey] = useState("");
	const [name, setName] = useState("");
	const solos = state.participants.filter((entry) => !entry.teamId);
	const names = new Map(state.participants.map((entry) => [entry.id, entry.discordName]));
	const waiting = state.teams.filter((team) => team.status === "forming" && team.memberIds.length === 1);
	const player = solos.find((entry) => entry.id === playerId);
	const partnerSolo = partnerKey.startsWith("p:") ? solos.find((entry) => `p:${entry.id}` === partnerKey) : undefined;
	const suggested = player && partnerSolo ? `${player.discordName} & ${partnerSolo.discordName}`.slice(0, 40) : "";
	const partnerOptions = [
		...waiting.map((team) => ({ value: `t:${team.id}`, label: team.name, description: `Team wartet · ${names.get(team.memberIds[0]) ?? "?"}`, group: "Wartende Teams" })),
		...solos
			.filter((entry) => entry.id !== playerId)
			.map((entry) => ({ value: `p:${entry.id}`, label: entry.discordName, description: `twitch.tv/${entry.twitchLogin}`, group: "Spieler ohne Team" })),
	];

	async function assign() {
		if (!player || !partnerKey) return;
		const body = partnerKey.startsWith("t:")
			? { action: "team-assign", participantId: player.id, teamId: partnerKey.slice(2) }
			: { action: "team-assign", participantId: player.id, partnerId: partnerKey.slice(2), name: name.trim() || suggested };
		if (await run(body, "Team gebildet.")) {
			setPlayerId("");
			setPartnerKey("");
			setName("");
		}
	}

	return (
		<Panel
			title={`Team zuweisen (${solos.length} ohne Team)`}
			description="Spieler ohne Partner zusammensetzen oder in ein wartendes Team stecken. Geht nur, bis der Timer des Teams läuft."
		>
			{solos.length === 0 ? (
				<p className="text-sm text-[var(--muted)]">Alle Spieler haben ein Team.</p>
			) : (
				<div className="grid gap-3 sm:grid-cols-[1fr_1fr_1fr_auto] sm:items-end">
					<div className={label}>
						Spieler
						<ThemedSelect
							value={playerId}
							placeholder="Spieler wählen…"
							ariaLabel="Spieler"
							onChange={(value) => {
								setPlayerId(value);
								if (partnerKey === `p:${value}`) setPartnerKey("");
							}}
							options={solos.map((entry) => ({ value: entry.id, label: entry.discordName, description: `twitch.tv/${entry.twitchLogin}` }))}
						/>
					</div>
					<div className={label}>
						Partner oder Team
						<ThemedSelect
							value={partnerKey}
							placeholder="Partner wählen…"
							ariaLabel="Partner oder Team"
							disabled={!player}
							onChange={setPartnerKey}
							options={partnerOptions}
							emptyMessage="Niemand frei."
						/>
					</div>
					<label className={label}>
						Teamname
						<input
							className={input}
							value={partnerKey.startsWith("t:") ? "" : name}
							onChange={(event) => setName(event.target.value)}
							maxLength={40}
							placeholder={partnerKey.startsWith("t:") ? "bleibt wie es ist" : suggested || "z. B. Lauch Duo"}
							disabled={!partnerSolo}
						/>
					</label>
					<button type="button" className="button primary" disabled={!player || !partnerKey} onClick={() => void assign()}>
						Team bilden
					</button>
				</div>
			)}
		</Panel>
	);
}

function ParticipantsPanel({ state, run }: { state: AdminState; run: Run }) {
	const teams = useMemo(() => new Map(state.teams.map((team) => [team.id, team.name])), [state.teams]);
	const teamStatus = useMemo(() => new Map(state.teams.map((team) => [team.id, team.status])), [state.teams]);
	return (
		<Panel title={`Spieler (${state.participants.length})`} description="Alle Anmeldungen. Entfernen nimmt den Spieler auch aus seinem Team.">
			{state.participants.length === 0 ? <p className="text-sm text-[var(--muted)]">Noch keine Anmeldungen.</p> : null}
			<ul className="grid gap-1">
				{state.participants.map((participant) => (
					<li key={participant.id} className="grid gap-1 rounded-lg px-3 py-2 text-sm odd:bg-[var(--bg)] sm:grid-cols-[1.2fr_1fr_1fr_1fr_auto] sm:items-center">
						<span className="text-[var(--text)]">{participant.discordName}</span>
						<a
							className="text-[var(--muted)] underline-offset-2 hover:underline"
							href={`https://twitch.tv/${participant.twitchLogin}`}
							target="_blank"
							rel="noreferrer"
						>
							twitch.tv/{participant.twitchLogin}
						</a>
						<span className="text-[var(--muted)]">{participant.teamId ? (teams.get(participant.teamId) ?? "?") : "ohne Team"}</span>
						<span className={participant.subChannelOk === false ? "text-[var(--danger)]" : "text-[var(--muted)]"}>
							Sub auf: {participant.subChannel}
							{participant.subChannelOk === false ? " (kein Affiliate)" : ""}
						</span>
						<div className="flex flex-wrap gap-2">
							{participant.deckKey ? (
								<button
									type="button"
									className="button small ghost"
									onClick={() => {
										if (window.confirm(`Stream-Deck-Schlüssel von ${participant.discordName} löschen?`))
											void run({ action: "deck-revoke", participantId: participant.id }, `Stream Deck von ${participant.discordName} getrennt.`);
									}}
								>
									Stream Deck trennen
								</button>
							) : null}
							{participant.teamId && (teamStatus.get(participant.teamId) === "forming" || teamStatus.get(participant.teamId) === "ready") ? (
								<button
									type="button"
									className="button small ghost"
									onClick={() => {
										const reason = window.prompt(`Grund, warum ${participant.discordName} aus dem Team kommt:`);
										if (reason && reason.trim().length >= 3)
											void run({ action: "team-unassign", participantId: participant.id, reason }, `${participant.discordName} ist jetzt ohne Team.`);
									}}
								>
									Aus Team nehmen
								</button>
							) : null}
							<button
								type="button"
								className="button small ghost"
								onClick={() => {
									const reason = window.prompt(`Grund für das Entfernen von ${participant.discordName}:`);
									if (reason && reason.trim().length >= 3)
										void run({ action: "participant-remove", participantId: participant.id, reason }, `${participant.discordName} entfernt.`);
								}}
							>
								Entfernen
							</button>
						</div>
					</li>
				))}
			</ul>
		</Panel>
	);
}

/* ------------------------------------------------------------------ end and payout */

function EndPanel({ state, run }: { state: AdminState; run: Run }) {
	const [confirm, setConfirm] = useState("");
	const challenge = state.challenge!;
	const names = useMemo(() => new Map(state.participants.map((entry) => [entry.id, entry])), [state.participants]);
	const confirmed = state.payouts.filter((payout) => payout.status === "confirmed").length;

	return (
		<Panel
			title="Ende und Einsatz"
			description="Beenden stoppt alle Timer, friert die Platzierung ein und verteilt die Subs. Die ersten drei fertigen Teams bekommen die Subs und zahlen nichts. Alle anderen schenken je einen Sub."
		>
			{challenge.status === "open" ? (
				<div className="flex flex-wrap items-end gap-3">
					<label className={label}>
						Zum Bestätigen BEENDEN eingeben
						<input className={input} value={confirm} onChange={(event) => setConfirm(event.target.value)} />
					</label>
					<button
						type="button"
						className="button danger"
						disabled={confirm !== "BEENDEN"}
						onClick={() => run({ action: "end", confirm }, "Challenge beendet, Subs verteilt.")}
					>
						Challenge beenden
					</button>
				</div>
			) : null}
			{state.payouts.length ? (
				<>
					<p className="mb-3 text-sm text-[var(--muted)]">
						{confirmed} von {state.payouts.length} Subs bestätigt.
					</p>
					<ul className="grid gap-1">
						{state.payouts.map((payout) => (
							<li key={payout.id} className="grid gap-2 rounded-lg px-3 py-2 text-sm odd:bg-[var(--bg)] sm:grid-cols-[1fr_1fr_60px_1fr_130px_150px] sm:items-center">
								<span className="text-[var(--text)]">{names.get(payout.payerId)?.discordName ?? "?"}</span>
								<span className="text-[var(--text)]">an {names.get(payout.recipientId)?.discordName ?? "?"}</span>
								<span className="text-[var(--muted)]">Platz {payout.place}</span>
								<span className="text-[var(--muted)]">
									Kanal {payout.channel}
									{payout.fallbackFrom ? <span className="block text-xs">statt {payout.fallbackFrom} (kein Affiliate)</span> : null}
									{payout.confirmedBy === "Twitch" ? <span className="block text-xs text-[var(--accent)]">per Twitch geprüft</span> : null}
								</span>
								<ThemedSelect
									compact
									ariaLabel="Status"
									value={payout.status}
									onChange={(value) => run({ action: "payout-set", payoutId: payout.id, status: value }, "Status gespeichert.")}
									options={[
										{ value: "open", label: "offen" },
										{ value: "paid", label: "verschenkt" },
										{ value: "confirmed", label: "bestätigt" },
									]}
								/>
								<ThemedSelect
									compact
									ariaLabel="Empfänger ändern"
									value=""
									placeholder="Neu zuteilen…"
									onChange={(value) => {
										const recipient = names.get(value);
										if (recipient && window.confirm(`Sub von ${names.get(payout.payerId)?.discordName ?? "?"} neu an ${recipient.discordName} geben?`)) {
											void run({ action: "payout-reassign", payoutId: payout.id, recipientId: recipient.id }, "Sub neu zugeteilt.");
										}
									}}
									options={state.participants
										.filter((entry) => entry.id !== payout.recipientId && entry.teamId !== names.get(payout.payerId)?.teamId)
										.map((entry) => ({ value: entry.id, label: entry.discordName, description: `twitch.tv/${entry.subChannel}` }))}
								/>
							</li>
						))}
					</ul>
				</>
			) : challenge.status !== "open" ? (
				<p className="text-sm text-[var(--muted)]">Keine Subs zu verteilen.</p>
			) : null}
			{state.payouts.length ? <SubCheckBlock state={state} run={run} /> : null}
		</Panel>
	);
}

/** Which payout channels the owners connected for the automatic Twitch check. */
function SubCheckBlock({ state, run }: { state: AdminState; run: Run }) {
	const channels = [...new Set(state.payouts.filter((payout) => payout.status !== "confirmed").map((payout) => payout.channel))].sort();
	const connected = new Map(state.subChannels.map((entry) => [entry.login, entry]));
	return (
		<div className="mt-6 border-t border-[var(--line)] pt-4">
			<h3 className="text-sm font-semibold text-[var(--text)]">Automatische Prüfung</h3>
			<p className="mt-1 text-sm text-[var(--muted)]">
				Kanalbesitzer verbinden ihren Kanal einmal auf der Einsatz-Seite. Dann bestätigt die Seite verschenkte Subs selbst. Anonyme Gifts erkennt Twitch nicht.
			</p>
			{channels.length === 0 ? (
				<p className="mt-3 text-sm text-[var(--muted)]">Alle Subs sind bestätigt.</p>
			) : (
				<ul className="mt-3 grid gap-1">
					{channels.map((channel) => {
						const info = connected.get(channel);
						return (
							<li key={channel} className="flex flex-wrap items-center justify-between gap-2 rounded-lg px-3 py-1.5 text-sm odd:bg-[var(--bg)]">
								<span className="text-[var(--text)]">{channel}</span>
								<span className={info?.lastError ? "text-[var(--danger)]" : "text-[var(--muted)]"}>
									{!info ? "nicht verbunden" : info.lastError ? info.lastError : info.lastCheckAt ? `geprüft ${formatDateTime(info.lastCheckAt)}` : "verbunden"}
								</span>
							</li>
						);
					})}
				</ul>
			)}
			<div className="mt-3 flex flex-wrap gap-3">
				{channels.some((channel) => connected.has(channel)) ? (
					<button type="button" className="button small" onClick={() => void run({ action: "subcheck" }, "Prüfung abgeschlossen.")}>
						Jetzt alle prüfen
					</button>
				) : null}
				{channels.includes(state.fallbackChannel) && !connected.has(state.fallbackChannel) ? (
					<a href="/api/twitch/connect?purpose=subs" className="button small ghost">
						Kanal {state.fallbackChannel} verbinden
					</a>
				) : null}
			</div>
		</div>
	);
}

/* ------------------------------------------------------------------ events */

function EventsPanel({ state }: { state: AdminState }) {
	const teams = useMemo(() => new Map(state.teams.map((team) => [team.id, team.name])), [state.teams]);
	return (
		<Panel title="Protokoll" description="Die letzten 200 Aktionen, neueste zuerst.">
			<ol className="grid max-h-[480px] gap-1 overflow-y-auto pr-1">
				{state.events.map((event) => (
					<li key={event.id} className="grid gap-1 rounded-lg px-3 py-1.5 text-xs odd:bg-[var(--bg)] sm:grid-cols-[150px_120px_1fr_1fr_1.5fr]">
						<span className="tabular-nums text-[var(--muted)]">{formatDateTime(event.at)}</span>
						<span className="text-[var(--text)]">{EVENT_LABEL[event.kind] ?? event.kind}</span>
						<span className="text-[var(--muted)]">{event.teamId ? (teams.get(event.teamId) ?? "gelöschtes Team") : "–"}</span>
						<span className="text-[var(--muted)]">{event.actor}</span>
						<span className="text-[var(--muted)]">
							{[event.gameId, event.reason, event.liveCheck === "twitch-down" ? "Twitch nicht erreichbar" : null].filter(Boolean).join(" · ")}
						</span>
					</li>
				))}
			</ol>
		</Panel>
	);
}
