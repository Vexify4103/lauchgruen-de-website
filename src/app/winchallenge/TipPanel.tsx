"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";
import { DiscordSignInButton } from "@/app/tournament/DiscordSignInButton";
import { ThemedSelect } from "@/components/ThemedSelect";
import { formatElapsed } from "@/lib/winchallenge/timer";
import type { PublicTips } from "@/lib/winchallenge/tips";
import type { PublicTeam } from "@/lib/winchallenge/view";
import { Message, memberNames } from "./parts";
import { winFetch } from "./win-api";

type TipState = { loggedIn: false } | { loggedIn: true; name: string; tip: { team: string; teamName: string; guessMs: number } | null };

const SHOWN_TEAMS = 5;

function tipCount(total: number) {
	return total === 1 ? "1 Tipp" : `${total} Tipps`;
}

function shortTime(ms: number) {
	const minutes = Math.round(ms / 60_000);
	return `${Math.floor(minutes / 60)} Std ${minutes % 60} Min`;
}

/** Guess the winning team and its time. Open until the start; afterwards it shows what everybody guessed. */
export function TipPanel({ teams, tips, open }: { teams: PublicTeam[]; tips: PublicTips; open: boolean }) {
	const [state, setState] = useState<TipState | null>(null);
	const [team, setTeam] = useState("");
	const [hours, setHours] = useState("");
	const [minutes, setMinutes] = useState("");
	const [busy, setBusy] = useState(false);
	const [message, setMessage] = useState<{ text: string; danger?: boolean } | null>(null);
	const full = teams.filter((entry) => entry.members.length === 2);

	const apply = useCallback((next: TipState) => {
		setState(next);
		if (next.loggedIn && next.tip) {
			const total = Math.round(next.tip.guessMs / 60_000);
			setTeam(next.tip.team);
			setHours(String(Math.floor(total / 60)));
			setMinutes(String(total % 60));
		}
	}, []);

	useEffect(() => {
		winFetch<TipState>("/api/winchallenge/tip")
			.then(apply)
			.catch(() => setMessage({ text: "Dein Tipp konnte nicht geladen werden.", danger: true }));
	}, [apply]);

	const total = Number(hours || 0) * 60 + Number(minutes || 0);
	const valid = Boolean(team) && Number.isInteger(total) && total >= 1 && total <= 59_940;

	async function send(method: "POST" | "DELETE", success: string) {
		setBusy(true);
		setMessage(null);
		try {
			await winFetch("/api/winchallenge/tip", method === "POST" ? { body: { team, minutes: total } } : { method });
			if (method === "DELETE") {
				setTeam("");
				setHours("");
				setMinutes("");
			}
			apply(await winFetch<TipState>("/api/winchallenge/tip"));
			setMessage({ text: success });
		} catch (cause) {
			setMessage({ text: cause instanceof Error ? cause.message : "Das hat nicht geklappt.", danger: true });
		} finally {
			setBusy(false);
		}
	}

	if (!open && tips.total === 0) return null;
	const own = state?.loggedIn ? state.tip : null;

	return (
		<section className="wc-block">
			<div className="stage-heading">
				<h2>{open ? "Wer gewinnt?" : "So habt ihr getippt"}</h2>
			</div>
			<div className="wc-tip" data-closed={open ? undefined : ""}>
				<div className="wc-tip-form">
					{open ? (
						<p>
							Tippe das Siegerteam und wie lange es ab dem Start braucht. Am Ende steht oben, wer das richtige Team und die beste Zeit hatte. Ändern geht bis zum
							Start.
						</p>
					) : null}
					{open && state && !state.loggedIn ? (
						<DiscordSignInButton redirectTo="/winchallenge" returnToCurrentPage className="button primary">
							Mit Discord anmelden und tippen
						</DiscordSignInButton>
					) : null}
					{open && state?.loggedIn ? (
						<form
							onSubmit={(event: FormEvent) => {
								event.preventDefault();
								if (valid) void send("POST", "Dein Tipp ist gespeichert.");
							}}
						>
							<ThemedSelect
								value={team}
								onChange={setTeam}
								ariaLabel="Siegerteam"
								placeholder="Siegerteam wählen…"
								options={full.map((entry) => ({ value: entry.slug, label: entry.name, description: memberNames(entry) }))}
							/>
							<div className="wc-tip-time">
								<label>
									<input
										className="wc-input"
										type="number"
										inputMode="numeric"
										min={0}
										max={999}
										value={hours}
										onChange={(event) => setHours(event.target.value)}
									/>{" "}
									Stunden
								</label>
								<label>
									<input
										className="wc-input"
										type="number"
										inputMode="numeric"
										min={0}
										max={59}
										value={minutes}
										onChange={(event) => setMinutes(event.target.value)}
									/>{" "}
									Minuten
								</label>
							</div>
							<div className="stage-actions">
								<button type="submit" className="button primary" disabled={busy || !valid}>
									{own ? "Tipp ändern" : "Tippen"}
								</button>
								{own ? (
									<button type="button" className="button ghost" disabled={busy} onClick={() => void send("DELETE", "Dein Tipp ist gelöscht.")}>
										Tipp löschen
									</button>
								) : null}
							</div>
							<small>In der Rangliste stehst du öffentlich als „{state.name}“.</small>
						</form>
					) : null}
					{!open && own ? (
						<p>
							Dein Tipp: <strong>{own.teamName}</strong> in {shortTime(own.guessMs)}.
						</p>
					) : null}
					<div aria-live="polite">{message ? <Message tone={message.danger ? "danger" : undefined}>{message.text}</Message> : null}</div>
				</div>
				{tips.total ? <TipShare teams={teams} tips={tips} /> : null}
			</div>
		</section>
	);
}

function TipShare({ teams, tips }: { teams: PublicTeam[]; tips: PublicTips }) {
	const rows = teams
		.flatMap((team) => (tips.byTeam[team.slug] ? [{ team, count: tips.byTeam[team.slug] }] : []))
		.sort((a, b) => b.count - a.count)
		.slice(0, SHOWN_TEAMS);
	return (
		<div className="wc-tip-share">
			<h3>{tipCount(tips.total)}</h3>
			<ul>
				{rows.map(({ team, count }) => (
					<li key={team.slug}>
						<span>{team.name}</span>
						<span>{count}</span>
						<i aria-hidden="true" style={{ width: `${(count / tips.total) * 100}%` }} />
					</li>
				))}
			</ul>
		</div>
	);
}

/** Best guessers after the end. */
export function TipRanking({ tips }: { tips: PublicTips }) {
	if (tips.ranking.length === 0) return null;
	return (
		<section className="wc-block">
			<div className="stage-heading">
				<h2>Die besten Tipps</h2>
			</div>
			<ol className="wc-tip-ranking">
				{tips.ranking.map((row) => (
					<li key={row.rank} data-correct={row.correct ? "" : undefined}>
						<b>{row.rank}</b>
						<span>
							<strong>{row.name}</strong>
							<small>
								{row.team}
								{row.correct ? ", richtiges Team" : ", falsches Team"}
							</small>
						</span>
						<time>{formatElapsed(row.diffMs)} daneben</time>
					</li>
				))}
			</ol>
		</section>
	);
}
