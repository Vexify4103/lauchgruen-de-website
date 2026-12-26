"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import type { MyState } from "@/lib/winchallenge/me";
import { formatElapsed } from "@/lib/winchallenge/timer";
import { teamGames, type WinTeamGame } from "@/lib/winchallenge/team-rules";
import type { WinTeamStatus } from "@/lib/winchallenge/types";
import { NeedsPartnerNotice } from "../NeedsPartnerNotice";
import { ReadyBlock } from "./ReadyBlock";
import { StreamDeckBlock } from "./StreamDeckBlock";
import { BackLink, DuoAvatars, Message, SubpageHeader, TeamRuleNote } from "../parts";
import { takeTwitchNotice, type TwitchNotice } from "../twitch-notice";
import { winFetch } from "../win-api";

type MeResponse = ({ loggedIn: false } | ({ loggedIn: true } & MyState)) & { message?: string };
type Team = NonNullable<MyState["team"]>;

const STATUS_LABEL: Record<WinTeamStatus, string> = {
	forming: "Wartet auf Partner",
	ready: "Bereit",
	running: "Läuft",
	paused: "Pause",
	finished: "Fertig",
	"gave-up": "Aufgegeben",
};

const POLL_MS = 5000;

function countdown(ms: number): string {
	const minutes = Math.max(1, Math.ceil(ms / 60_000));
	const days = Math.floor(minutes / 1440);
	const hours = Math.floor((minutes % 1440) / 60);
	const rest = minutes % 60;
	return [days ? `${days} d` : "", hours ? `${hours} h` : "", `${rest} min`].filter(Boolean).join(" ");
}

export function ControlClient() {
	const [me, setMe] = useState<MeResponse | null>(null);
	const [receivedAt, setReceivedAt] = useState(0);
	const [now, setNow] = useState(() => Date.now());
	const [error, setError] = useState<string | null>(null);
	const [notice, setNotice] = useState<TwitchNotice | null>(null);
	const [pending, setPending] = useState<string | null>(null);
	const offset = useRef(0);

	const load = useCallback(async () => {
		try {
			const sentAt = Date.now();
			const data = await winFetch<MeResponse>("/api/winchallenge/me");
			const arrived = Date.now();
			if ("serverNow" in data) offset.current = data.serverNow - (sentAt + arrived) / 2;
			setMe(data);
			setReceivedAt(arrived);
		} catch (cause) {
			setError(cause instanceof Error ? cause.message : "Laden fehlgeschlagen.");
		}
	}, []);

	useEffect(() => {
		void load();
		const back = takeTwitchNotice();
		if (back) setNotice(back);
		const poll = window.setInterval(() => {
			if (document.visibilityState === "visible") void load();
		}, POLL_MS);
		const tick = window.setInterval(() => setNow(Date.now()), 250);
		return () => {
			window.clearInterval(poll);
			window.clearInterval(tick);
		};
	}, [load]);

	const press = useCallback(
		async (body: { action: string; gameId?: string | null }, key: string) => {
			setPending(key);
			setError(null);
			try {
				await winFetch("/api/winchallenge/control", { body });
				await load();
			} catch (cause) {
				setError(cause instanceof Error ? cause.message : "Aktion fehlgeschlagen.");
			} finally {
				setPending(null);
			}
		},
		[load]
	);

	if (!me) return <p className="text-sm text-[var(--muted)]">{error ?? "Lade…"}</p>;
	if (!me.loggedIn) return null;
	if (!me.challenge) return <Notice>Aktuell läuft keine Win Challenge.</Notice>;
	if (!me.participant || !me.team) {
		return (
			<Notice>
				Du bist noch in keinem Team.{" "}
				<Link href="/winchallenge/mitmachen" className="font-semibold text-[var(--accent)] underline-offset-2 hover:underline">
					Zur Anmeldung
				</Link>
				{me.participant ? <NeedsPartnerNotice /> : null}
			</Notice>
		);
	}

	const team = me.team;
	const challenge = me.challenge;
	const serverNow = now + offset.current;
	const elapsed = team.running ? team.elapsedMs + (now - receivedAt) : team.elapsedMs;
	const untilStart = new Date(challenge.startAt).getTime() - serverNow;
	const ended = challenge.status !== "open";
	const active = team.status === "running" || team.status === "paused";
	const liveOk = team.live !== "offline";
	const busy = pending !== null;

	return (
		<div className="stage wc">
			<BackLink />
			<header className="wc-control">
				<div className="wc-control-team">
					<DuoAvatars members={team.members} size={72} />
					<div className="min-w-0">
						<h1>{team.name}</h1>
						<p>
							{team.members.map((member) => member.name).join(" + ")} <LiveBadge live={team.live} />
						</p>
					</div>
				</div>
				<div className="wc-control-clock">
					<b aria-live="off">{formatElapsed(elapsed)}</b>
					<small>
						{STATUS_LABEL[team.status]}, {team.done} von {challenge.games.length} geschafft
					</small>
				</div>
				<div className="wc-control-actions">
					{team.status === "ready" ? (
						<BigButton primary disabled={busy || ended || untilStart > 0 || !liveOk} onClick={() => press({ action: "start" }, "start")}>
							{untilStart > 0 ? `Start möglich in ${countdown(untilStart)}` : "Start"}
						</BigButton>
					) : null}
					{team.status === "running" ? (
						<BigButton disabled={busy || ended} onClick={() => press({ action: "pause" }, "pause")}>
							Pause
						</BigButton>
					) : null}
					{team.status === "paused" ? (
						<BigButton primary disabled={busy || ended || !liveOk} onClick={() => press({ action: "resume" }, "resume")}>
							Weiter
						</BigButton>
					) : null}
				</div>
			</header>

			<div className="wc-messages">
				{team.status === "forming" ? (
					<>
						<NeedsPartnerNotice />
						<p className="flex flex-wrap items-center gap-3 text-[var(--muted)]">
							Code für deinen Partner <span className="wc-code">{team.joinCode}</span>
						</p>
					</>
				) : null}
				{!liveOk && (team.status === "ready" || active) ? <Message tone="amber">Einer von euch muss auf Twitch live sein.</Message> : null}
				{team.live === "twitch-down" ? <Message>Twitch ist gerade nicht erreichbar. Aktionen gehen trotzdem und werden vermerkt.</Message> : null}
				<div aria-live="polite">
					{error ? <Message tone="danger">{error}</Message> : null}
					{notice ? <Message tone={notice.error ? "danger" : undefined}>{notice.text}</Message> : null}
				</div>
				{active ? (
					<p className="text-sm text-[var(--muted)]">Die Uhr läuft ab dem offiziellen Start, auch in der Pause. Pause zeigt nur, dass ihr gerade nicht spielt.</p>
				) : null}
			</div>

			{!ended && (team.status === "forming" || team.status === "ready") ? <ReadyBlock checks={me.readiness} /> : null}

			<section className="wc-block">
				<h2 className="wc-block-title">Spiele</h2>
				<ul className="wc-tasks">
					{teamGames(challenge.games, team.gameRules).map((game) => (
						<GameRow
							key={game.id}
							game={game}
							team={team}
							disabled={busy || ended || !(active || team.status === "finished")}
							liveOk={liveOk}
							pending={pending}
							press={press}
						/>
					))}
				</ul>
			</section>

			<OverlayLinks slug={team.slug} />
			{ended ? null : <StreamDeckBlock info={me.deckKey} reload={load} />}

			<div className="wc-control-footer">
				<Link href={`/winchallenge/team/${team.slug}`}>Öffentliche Teamseite</Link>
				{active && !ended ? (
					<button
						type="button"
						className="button small danger"
						disabled={busy}
						onClick={() => {
							if (window.confirm("Wirklich aufgeben? Ihr landet am Ende der Rangliste. Euer Einsatz bleibt fällig.")) void press({ action: "give-up" }, "give-up");
						}}
					>
						Aufgeben
					</button>
				) : null}
			</div>
		</div>
	);
}

function Notice({ children }: { children: React.ReactNode }) {
	return (
		<div className="stage wc">
			<SubpageHeader title="Steuerung" />
			<div className="wc-notice">{children}</div>
		</div>
	);
}

function LiveBadge({ live }: { live: Team["live"] }) {
	return (
		<span className="wc-live" data-off={live === "live" ? undefined : ""}>
			<i aria-hidden="true" /> {live === "live" ? "live" : live === "offline" ? "offline" : "Twitch unbekannt"}
		</span>
	);
}

function BigButton({ children, onClick, disabled, primary }: { children: React.ReactNode; onClick: () => void; disabled?: boolean; primary?: boolean }) {
	return (
		<button type="button" onClick={onClick} disabled={disabled} className={`button ${primary ? "primary" : "ghost"} wc-big-button`}>
			{children}
		</button>
	);
}

function GameRow({
	game,
	team,
	disabled,
	liveOk,
	pending,
	press,
}: {
	game: WinTeamGame;
	team: Team;
	disabled: boolean;
	liveOk: boolean;
	pending: string | null;
	press: (body: { action: string; gameId?: string | null }, key: string) => Promise<void>;
}) {
	const progress = team.progress[game.id] ?? { count: 0, tries: 0 };
	const done = Boolean(progress.doneAt);
	const current = team.currentGameId === game.id;
	const target = Math.max(1, game.target ?? 1);
	const key = (action: string) => `${action}:${game.id}`;
	const button = "button small";

	return (
		<li data-state={done ? "done" : current ? "current" : "open"}>
			<span className="wc-task-mark" aria-hidden="true">
				{done ? "✓" : ""}
			</span>
			<div className="wc-task-text">
				<strong>
					{game.title}
					{done ? <span className="sr-only"> (geschafft)</span> : null}
				</strong>
				<span>
					{game.goal}
					{game.type === "counter" && !done ? `, Versuch ${progress.tries + 1}` : ""}
				</span>
				{game.note ? <small>{game.note}</small> : null}
				{game.ruleReason ? <TeamRuleNote reason={game.ruleReason} /> : null}
			</div>
			<div className="wc-task-actions">
				{game.type === "check" ? (
					done ? (
						<button type="button" className={`${button} ghost`} disabled={disabled} onClick={() => press({ action: "undo", gameId: game.id }, key("undo"))}>
							Rückgängig
						</button>
					) : (
						<button
							type="button"
							className={`${button} primary`}
							disabled={disabled || !liveOk || team.status === "finished"}
							onClick={() => press({ action: "done", gameId: game.id }, key("done"))}
						>
							{pending === key("done") ? "…" : "Erledigt"}
						</button>
					)
				) : (
					<>
						<button
							type="button"
							className={`${button} ghost`}
							disabled={disabled || progress.count === 0}
							onClick={() => press({ action: "minus", gameId: game.id }, key("minus"))}
							aria-label={`${game.title} minus eins`}
						>
							−
						</button>
						<span className="wc-count">
							{progress.count}/{target}
						</span>
						<button
							type="button"
							className={`${button} primary`}
							disabled={disabled || !liveOk || done || team.status === "finished"}
							onClick={() => press({ action: "plus", gameId: game.id }, key("plus"))}
							aria-label={`${game.title} plus eins`}
						>
							+
						</button>
						<button
							type="button"
							className={`${button} ghost`}
							disabled={disabled || !liveOk || done || team.status === "finished"}
							onClick={() => {
								if (window.confirm(`${game.title}: Versuch zurücksetzen?`)) void press({ action: "reset", gameId: game.id }, key("reset"));
							}}
						>
							Reset
						</button>
					</>
				)}
				{!done && team.status !== "finished" ? (
					<button
						type="button"
						className={`${button} ghost`}
						disabled={disabled}
						aria-pressed={current}
						onClick={() => press({ action: "current", gameId: current ? null : game.id }, key("current"))}
					>
						{current ? "Spielen wir gerade" : "Als aktuell markieren"}
					</button>
				) : null}
			</div>
		</li>
	);
}

function OverlayLinks({ slug }: { slug: string }) {
	const [copied, setCopied] = useState<string | null>(null);
	const [origin, setOrigin] = useState("");
	useEffect(() => setOrigin(window.location.origin), []);
	const links = [
		{ key: "main", label: "Tracker (Seitenleiste, 420 × 900)", url: `${origin}/obs/winchallenge/${slug}/main` },
		{ key: "bar", label: "Leiste (1920 × 80)", url: `${origin}/obs/winchallenge/${slug}/bar` },
		{ key: "leaderboard", label: "Rangliste aller Teams (560 × 600)", url: `${origin}/obs/winchallenge/leaderboard?team=${encodeURIComponent(slug)}` },
	];
	async function copy(key: string, url: string) {
		await navigator.clipboard.writeText(url).catch(() => undefined);
		setCopied(key);
		window.setTimeout(() => setCopied(null), 1500);
	}
	return (
		<section className="wc-block">
			<h2 className="wc-block-title">Overlays für OBS</h2>
			<p className="mt-2 text-[var(--muted)]">Als Browserquelle einfügen, mit der angegebenen Größe. „Vorschau“ zeigt einen Probelauf mit erfundenen Zahlen.</p>
			<ul className="wc-rows">
				{links.map((link) => (
					<li key={link.key}>
						<span>{link.label}</span>
						<span className="flex gap-2">
							<a href={`${link.url}${link.url.includes("?") ? "&" : "?"}demo=1`} target="_blank" rel="noreferrer" className="button small ghost">
								Vorschau
							</a>
							<button type="button" className="button small ghost" onClick={() => void copy(link.key, link.url)}>
								{copied === link.key ? "Kopiert" : "Link kopieren"}
							</button>
						</span>
					</li>
				))}
			</ul>
		</section>
	);
}
