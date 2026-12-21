"use client";

import Image from "next/image";
import Link from "next/link";
import { useEffect, useState } from "react";

export type HeroStream = { gameName: string; title: string; viewerCount: number; thumbnailUrl: string };

const POLL_MS = 60_000;

function largeThumbnail(url: string) {
	return url.replace("640x360", "1280x720");
}

/** First screen: the bear while the channel is offline, the running stream while it is live. */
export function HomeHero({ login, initialStream, tournamentUrl }: { login: string; initialStream: HeroStream | null; tournamentUrl: string }) {
	const [stream, setStream] = useState(initialStream);
	const twitchUrl = `https://twitch.tv/${login}`;

	useEffect(() => {
		async function poll() {
			if (document.visibilityState !== "visible") return;
			try {
				const response = await fetch(`/api/twitch/status?login=${encodeURIComponent(login)}`, { cache: "no-store" });
				if (!response.ok) return;
				const result = (await response.json()) as { live: boolean; stream: HeroStream | null };
				setStream(result.live ? result.stream : null);
			} catch {
				// Keep the last state.
			}
		}
		const timer = window.setInterval(poll, POLL_MS);
		return () => window.clearInterval(timer);
	}, [login]);

	return (
		<section className="stage-hero" data-live={stream ? "" : undefined}>
			{stream ? null : (
				<div className="stage-bear" aria-hidden="true">
					<Image src="/tournament-bear-mark.png" alt="" width={640} height={640} priority unoptimized />
				</div>
			)}
			<div className="stage-wrap stage-hero-grid">
				<div className="stage-hero-copy">
					{stream ? (
						<>
							<p className="stage-live">
								<i aria-hidden="true" /> Live mit {stream.viewerCount.toLocaleString("de-DE")} Zuschauern
							</p>
							<h1>
								{!stream.gameName || stream.gameName === "Just Chatting" ? (
									<>
										Luca ist <span>live.</span>
									</>
								) : (
									<>
										Luca spielt <span>{stream.gameName}.</span>
									</>
								)}
							</h1>
							<p>{stream.title}</p>
						</>
					) : (
						<>
							<h1>
								Gute Games. <span>Leichtes Chaos.</span>
							</h1>
							<p>Luca streamt League of Legends, TFT und Schach, veranstaltet Community-Turniere und lässt den Chat gelegentlich bessere Entscheidungen treffen.</p>
						</>
					)}
					<div className="stage-actions">
						<a href={twitchUrl} target="_blank" rel="noreferrer" className="button primary">
							{stream ? "Jetzt zuschauen" : "Auf Twitch folgen"}
						</a>
						<Link href={tournamentUrl} className="button ghost">
							Zum Turnier
						</Link>
					</div>
				</div>
				{stream ? (
					<a href={twitchUrl} target="_blank" rel="noreferrer" className="stage-stream" aria-label="Stream auf Twitch öffnen">
						{/* eslint-disable-next-line @next/next/no-img-element */}
						<img src={largeThumbnail(stream.thumbnailUrl)} alt="" width={1280} height={720} fetchPriority="high" />
					</a>
				) : null}
			</div>
		</section>
	);
}
