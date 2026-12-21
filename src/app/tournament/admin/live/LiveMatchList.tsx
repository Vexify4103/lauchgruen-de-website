"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState, type FormEvent } from "react";
import { isAdminVersionConflict, useAdminConflict } from "@/components/AdminConflictProvider";
import { ConfirmDialog } from "@/components/ConfirmDialog";
import { useUnsavedChanges } from "@/components/UnsavedChangesProvider";
import { parseGameDuration } from "@/lib/match-duration";
import { adminMatchStatusLabel } from "@/lib/match-status";
import { TournamentLink as Link } from "../../TournamentLink";
import { MainCastButton, saveMainCast } from "../MainCastButton";

const REFRESH_MS = 15000;

export type LiveMatchFlow = "rolls" | "fearless" | "pools";
export type LiveMatchItem = {
	id: string;
	round: string;
	status: string;
	detail: string | null;
	teamA: string;
	teamB: string;
	casted: boolean;
	bestOf: number;
	gamesPlayed: number;
	scoreA: number | null;
	scoreB: number | null;
	/** Bo1 on day 1: the game time is a tiebreaker and must be entered. */
	durationRequired: boolean;
	poolsDrawn: boolean;
	version: number;
};
type Notify = (message: string, failed?: boolean) => void;

/** Everything a running match needs: release, main cast, draft and result. */
export function LiveMatchList({ running, upcoming, finished, flow }: { running: LiveMatchItem[]; upcoming: LiveMatchItem[]; finished: LiveMatchItem[]; flow: LiveMatchFlow }) {
	const router = useRouter();
	const [notice, setNotice] = useState<{ text: string; failed: boolean } | null>(null);
	const [releasing, setReleasing] = useState<LiveMatchItem | null>(null);
	const [castOnRelease, setCastOnRelease] = useState(false);
	const [pendingId, setPendingId] = useState<string | null>(null);
	const notify: Notify = (text, failed = false) => setNotice({ text, failed });
	const castedMatch = [...running, ...upcoming].find((match) => match.casted) ?? null;

	// Captains, drafts and other admins change matches all the time; inputs keep their state on a refresh.
	useEffect(() => {
		const timer = window.setInterval(() => {
			if (document.visibilityState === "visible") router.refresh();
		}, REFRESH_MS);
		return () => window.clearInterval(timer);
	}, [router]);

	function askRelease(match: LiveMatchItem) {
		setCastOnRelease(match.casted);
		setReleasing(match);
	}

	async function release() {
		const match = releasing;
		if (!match || pendingId) return;
		setReleasing(null);
		setPendingId(match.id);
		setNotice(null);
		try {
			const response = await fetch("/api/tournament/matches/start", {
				method: "POST",
				headers: { "content-type": "application/json" },
				body: JSON.stringify({ id: match.id, action: "start" }),
			});
			const json = (await response.json().catch(() => null)) as { message?: string } | null;
			if (!response.ok) {
				notify(json?.message ?? "Match konnte nicht freigegeben werden.", true);
				return;
			}
			const released = json?.message ?? (flow === "pools" ? "Pools gezogen." : "Match freigegeben.");
			const cast = castOnRelease && !match.casted ? await saveMainCast(match.id) : null;
			notify([released, cast ? (cast.message ?? `Main Cast: ${match.teamA} vs ${match.teamB}.`) : null].filter(Boolean).join(" "), cast ? !cast.ok : false);
		} catch {
			notify("Match konnte nicht freigegeben werden. Bitte Verbindung prüfen.", true);
		} finally {
			setPendingId(null);
			router.refresh();
		}
	}

	const row = (match: LiveMatchItem) => (
		<LiveMatchRow
			key={match.id}
			match={match}
			flow={flow}
			releasing={pendingId === match.id}
			releaseBlocked={pendingId !== null}
			onRelease={() => askRelease(match)}
			onMessage={notify}
		/>
	);

	return (
		<section aria-label="Matches" className="live-matches">
			{notice ? (
				<p role={notice.failed ? "alert" : "status"} className="live-notice" data-failed={notice.failed}>
					{notice.text}
				</p>
			) : null}
			<h2>Läuft gerade</h2>
			{running.length ? <ul>{running.map(row)}</ul> : <p className="live-empty">Gerade läuft kein Match.</p>}
			<h2>Als Nächstes</h2>
			{upcoming.length ? (
				<ul>{upcoming.map(row)}</ul>
			) : (
				<p className="live-empty">
					{running.length || finished.length ? "Kein weiteres Match angesetzt." : "Sobald Teams und Matches erstellt sind, erscheinen sie hier."}
				</p>
			)}
			{finished.length ? (
				<details className="live-finished">
					<summary>Beendete Matches ({finished.length})</summary>
					<ul>
						{finished.map((match) => (
							<li key={match.id}>
								<Link href={`/tournament/admin/matches/${encodeURIComponent(match.id)}`}>
									<span>{match.round}</span>
									<strong>
										{match.teamA} <b>{match.scoreA === null || match.scoreB === null ? "Ergebnis fehlt" : `${match.scoreA}:${match.scoreB}`}</b> {match.teamB}
									</strong>
									<span>Korrigieren</span>
								</Link>
							</li>
						))}
					</ul>
				</details>
			) : null}

			<ConfirmDialog
				open={releasing !== null}
				title={releasing ? `${releasing.teamA} vs ${releasing.teamB} ${flow === "pools" ? "vorbereiten?" : "freigeben?"}` : ""}
				description={
					<>
						<p>
							{flow === "pools"
								? "Zieht die A-Z-Pools für beide Teams."
								: flow === "rolls"
									? "Gibt die persönlichen Rolls frei und pingt beide Teams in ihren Discord-Kanälen."
									: "Öffnet den Champ Select und pingt beide Teams in ihren Discord-Kanälen."}
						</p>
						{releasing?.casted ? (
							<p className="mt-3">Dieses Match ist bereits der Main Cast.</p>
						) : (
							<label className="live-cast-choice">
								<input type="checkbox" name="cast-on-release" checked={castOnRelease} onChange={(event) => setCastOnRelease(event.target.checked)} />
								<span>
									<strong>Als Main Cast setzen</strong>
									{castedMatch ? ` Ersetzt ${castedMatch.teamA} vs ${castedMatch.teamB}.` : null}
								</span>
							</label>
						)}
					</>
				}
				confirmLabel={flow === "pools" ? "Pools ziehen" : "Freigeben & Teams pingen"}
				onCancel={() => setReleasing(null)}
				onConfirm={() => void release()}
			/>
		</section>
	);
}

function LiveMatchRow({
	match,
	flow,
	releasing,
	releaseBlocked,
	onRelease,
	onMessage,
}: {
	match: LiveMatchItem;
	flow: LiveMatchFlow;
	releasing: boolean;
	releaseBlocked: boolean;
	onRelease: () => void;
	onMessage: Notify;
}) {
	// The version from the moment the form opened: a background refresh must not hide another admin's save.
	const [resultVersion, setResultVersion] = useState<number | null>(null);
	const live = match.status === "Live";
	const active = live || match.status === "Pending";
	const label = `${match.teamA} vs ${match.teamB}`;
	const needsRelease = match.status === "Scheduled" && !(flow === "pools" && match.poolsDrawn);
	const hasResult = active || (flow === "pools" && match.poolsDrawn);

	return (
		<li className="live-row" data-live={live} data-cast={match.casted}>
			<div className="live-row-main">
				<div className="live-row-state">
					<span className="tally" data-tone={live ? "live" : active ? "warn" : undefined}>
						{adminMatchStatusLabel(match.status)}
					</span>
					<small>{match.detail}</small>
				</div>
				<div className="live-row-teams">
					<small>
						{match.round}
						{match.bestOf > 1 ? ` · Bo${match.bestOf}` : ""}
						{match.gamesPlayed ? ` · Stand ${match.scoreA ?? 0}:${match.scoreB ?? 0}` : ""}
					</small>
					<Link href={`/tournament/admin/matches/${encodeURIComponent(match.id)}`} title="Alle Details: Seitenwahl, Ersatzspieler, Replays, Korrekturen">
						{match.teamA} <i>vs</i> {match.teamB}
					</Link>
				</div>
				<div className="live-row-actions">
					<MainCastButton matchId={match.id} active={match.casted} matchLabel={label} onMessage={onMessage} />
					{needsRelease ? (
						<button type="button" className="button primary small" disabled={releaseBlocked} onClick={onRelease} aria-label={`Freigeben: ${label}`}>
							{releasing ? "Läuft…" : flow === "pools" ? "Pools ziehen" : "Freigeben"}
						</button>
					) : (
						<Link
							href={flow === "rolls" ? `/tournament/matches/${encodeURIComponent(match.id)}` : `/tournament/champ-select/${encodeURIComponent(match.id)}`}
							target="_blank"
							className="button ghost small"
							aria-label={`${flow === "rolls" ? "Rolls" : "Draft"} öffnen: ${label}`}
						>
							{flow === "rolls" ? "Rolls" : "Draft"}
						</Link>
					)}
					{hasResult ? (
						<button
							type="button"
							className="button ghost small"
							aria-expanded={resultVersion !== null}
							aria-label={`Ergebnis eintragen: ${label}`}
							onClick={() => setResultVersion((current) => (current === null ? match.version : null))}
						>
							Ergebnis
						</button>
					) : null}
				</div>
			</div>
			{resultVersion !== null && hasResult ? (
				<ResultForm key={`${resultVersion}-${match.gamesPlayed}`} match={match} version={resultVersion} onClose={() => setResultVersion(null)} onMessage={onMessage} />
			) : null}
		</li>
	);
}

/** Winner and game time. Bo1 saves the match, a series saves the next game. */
function ResultForm({ match, version, onClose, onMessage }: { match: LiveMatchItem; version: number; onClose: () => void; onMessage: Notify }) {
	const router = useRouter();
	const { showConflict } = useAdminConflict();
	const [winner, setWinner] = useState<"teamA" | "teamB" | null>(null);
	const [duration, setDuration] = useState("");
	const [saving, setSaving] = useState(false);
	const [error, setError] = useState("");
	const series = match.bestOf > 1;
	const game = match.gamesPlayed + 1;

	async function save(): Promise<boolean> {
		if (saving) return false;
		if (!winner) {
			setError("Bitte den Sieger auswählen.");
			return false;
		}
		const time = duration.trim();
		if (time ? parseGameDuration(time) === null : match.durationRequired) {
			setError("Bitte die Spielzeit als mm:ss eintragen, zum Beispiel 31:45.");
			return false;
		}
		setError("");
		setSaving(true);
		try {
			const response = await fetch(series ? "/api/tournament/matches/game" : "/api/tournament/matches", {
				method: series ? "POST" : "PATCH",
				headers: { "content-type": "application/json" },
				body: JSON.stringify(
					series
						? { action: "record", id: match.id, expectedVersion: version, winner, gameDuration: time }
						: { id: match.id, expectedVersion: version, scoreA: winner === "teamA" ? 1 : 0, scoreB: winner === "teamB" ? 1 : 0, gameDuration: time }
				),
			});
			const json = (await response.json().catch(() => null)) as { message?: string; decided?: boolean } | null;
			if (!response.ok) {
				if (isAdminVersionConflict(response, json)) showConflict(json);
				else setError(json?.message ?? "Ergebnis konnte nicht gespeichert werden.");
				return false;
			}
			const name = winner === "teamA" ? match.teamA : match.teamB;
			onMessage(
				!series
					? `${name} gewinnt. Match ist beendet.`
					: json?.decided
						? `${name} gewinnt die Serie. Match ist beendet.`
						: `Spiel ${game} geht an ${name}. Der Champ Select für Spiel ${game + 1} ist bereit.`
			);
			onClose();
			router.refresh();
			return true;
		} catch {
			setError("Ergebnis konnte nicht gespeichert werden. Bitte Verbindung prüfen.");
			return false;
		} finally {
			setSaving(false);
		}
	}

	useUnsavedChanges({ dirty: winner !== null || duration !== "", label: `Ergebnis ${match.teamA} vs ${match.teamB}`, save });

	return (
		<form
			className="live-result"
			onSubmit={(event: FormEvent) => {
				event.preventDefault();
				void save();
			}}
		>
			<fieldset>
				<legend>{series ? `Sieger von Spiel ${game}` : "Sieger"}</legend>
				{(["teamA", "teamB"] as const).map((side) => (
					<button key={side} type="button" className="button ghost" aria-pressed={winner === side} onClick={() => setWinner(side)}>
						{side === "teamA" ? match.teamA : match.teamB}
					</button>
				))}
			</fieldset>
			<label>
				<span>Spielzeit{match.durationRequired ? "" : " (optional)"}</span>
				<input
					name={`duration-${match.id}`}
					autoComplete="off"
					inputMode="numeric"
					placeholder="mm:ss…"
					value={duration}
					onChange={(event) => setDuration(event.target.value)}
				/>
			</label>
			<div className="live-result-actions">
				<button type="submit" className="button primary" disabled={saving}>
					{saving ? "Speichert…" : series ? `Spiel ${game} speichern` : "Match beenden"}
				</button>
				<button type="button" className="button ghost" onClick={onClose}>
					Abbrechen
				</button>
			</div>
			{error ? <p role="alert">{error}</p> : null}
		</form>
	);
}
