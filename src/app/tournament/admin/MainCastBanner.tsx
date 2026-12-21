"use client";

import { useRouter } from "next/navigation";
import { useEffect, useEffectEvent, useRef, useState } from "react";
import { adminMatchStatusLabel } from "@/lib/match-status";
import { MAIN_CAST_EVENT, MAIN_STREAMER_NAME, type MainCastView } from "@/lib/tournament-cast-shared";
import { TournamentLink as Link } from "../TournamentLink";

const POLL_MS = 5000;

function clock(iso: string) {
	return new Date(iso).toLocaleTimeString("de-DE", { timeZone: "Europe/Berlin", hour: "2-digit", minute: "2-digit" });
}

/** Stays on top of every admin page: which match is on the main stream, and whether the streamer knows. */
export function MainCastBanner({ initial }: { initial: MainCastView }) {
	const router = useRouter();
	const [view, setView] = useState(initial);
	const [offline, setOffline] = useState(false);
	const [sending, setSending] = useState(false);
	const [error, setError] = useState("");
	const revision = useRef(initial.revision);
	// A slow poll that started earlier must not bring back an older cast.
	const requestNumber = useRef(0);

	function apply(next: MainCastView) {
		setView(next);
		setOffline(false);
		if (next.revision !== revision.current) {
			revision.current = next.revision;
			setError("");
			router.refresh();
		}
	}

	const poll = useEffectEvent(async () => {
		const number = ++requestNumber.current;
		try {
			const response = await fetch("/api/tournament/cast", { cache: "no-store" });
			if (!response.ok) throw new Error(String(response.status));
			const next = (await response.json()) as MainCastView;
			if (number === requestNumber.current) apply(next);
		} catch {
			if (number === requestNumber.current) setOffline(true);
		}
	});

	useEffect(() => {
		// Runs in the background too: the tab title has to change while the streamer looks at another tab.
		const timer = window.setInterval(() => void poll(), POLL_MS);
		const now = () => void poll();
		window.addEventListener(MAIN_CAST_EVENT, now);
		window.addEventListener("focus", now);
		return () => {
			window.clearInterval(timer);
			window.removeEventListener(MAIN_CAST_EVENT, now);
			window.removeEventListener("focus", now);
		};
	}, []);

	const { cast, viewerIsStreamer } = view;
	const unseen = Boolean(cast && !cast.seenAt);
	const alarm = unseen && viewerIsStreamer;
	const alarmTitle = alarm && cast ? `🔴 Main Cast: ${cast.teamA} vs ${cast.teamB}` : null;

	useEffect(() => {
		if (!alarmTitle) return;
		let pageTitle = document.title;
		// Next.js writes the page title after loading and on every refresh, so put the alarm back.
		function keepAlarm() {
			if (document.title === alarmTitle) return;
			pageTitle = document.title;
			document.title = alarmTitle!;
		}
		keepAlarm();
		const timer = window.setInterval(keepAlarm, 1000);
		return () => {
			window.clearInterval(timer);
			document.title = pageTitle;
		};
	}, [alarmTitle]);

	async function confirmSeen() {
		if (!cast || sending) return;
		setSending(true);
		setError("");
		const number = ++requestNumber.current;
		try {
			const response = await fetch("/api/tournament/cast", {
				method: "POST",
				headers: { "content-type": "application/json" },
				body: JSON.stringify({ action: "seen", revision: cast.revision }),
			});
			const json = (await response.json().catch(() => null)) as (Partial<MainCastView> & { message?: string }) | null;
			if (json && "cast" in json && number === requestNumber.current) apply(json as MainCastView);
			if (!response.ok) setError(json?.message ?? "Konnte nicht bestätigt werden. Bitte erneut klicken.");
		} catch {
			setError("Konnte nicht bestätigt werden. Bitte erneut klicken.");
		} finally {
			setSending(false);
		}
	}

	if (!cast && !view.tournamentLive) return null;

	return (
		<section className="cast-banner" data-state={!cast ? "none" : alarm ? "alarm" : unseen ? "unseen" : "seen"} aria-label="Main Cast">
			<div className="cast-banner-copy" role="status">
				<span>{cast ? `Main Cast · ${cast.round} · ${adminMatchStatusLabel(cast.status)}` : "Main Cast"}</span>
				<strong>
					{cast ? (
						<Link href={`/tournament/admin/matches/${encodeURIComponent(cast.matchId)}`}>
							{cast.teamA} <i>vs</i> {cast.teamB}
						</Link>
					) : (
						"Kein Match ausgewählt"
					)}
				</strong>
			</div>
			<div className="cast-banner-side">
				{error ? <span role="alert">{error}</span> : null}
				{offline ? <span role="alert">Keine Verbindung, Stand kann alt sein</span> : null}
				{cast ? (
					<span>
						Gesetzt {clock(cast.changedAt)} von {cast.changedBy}
						{viewerIsStreamer ? null : (
							<b data-seen={!unseen}>
								{cast.seenAt ? `${MAIN_STREAMER_NAME} hat es gesehen (${clock(cast.seenAt)})` : `${MAIN_STREAMER_NAME} hat es noch nicht bestätigt`}
							</b>
						)}
					</span>
				) : (
					<Link href="/tournament/admin/live" className="button ghost small">
						Im Live-Cockpit wählen
					</Link>
				)}
				{alarm ? (
					<button type="button" className="button" disabled={sending} onClick={() => void confirmSeen()}>
						{sending ? "Speichert…" : "Gesehen"}
					</button>
				) : null}
			</div>
		</section>
	);
}
