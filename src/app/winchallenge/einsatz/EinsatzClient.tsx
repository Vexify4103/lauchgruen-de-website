"use client";

import { useCallback, useEffect, useState } from "react";
import type { MyPayout, MyState } from "@/lib/winchallenge/me";
import type { WinPayoutStatus } from "@/lib/winchallenge/types";
import { Avatar, Message } from "../parts";
import { formatDateTime, winFetch } from "../win-api";

type MeResponse = ({ loggedIn: false } | ({ loggedIn: true } & MyState)) & { message?: string };

const STATUS: Record<WinPayoutStatus, string> = { open: "offen", paid: "verschenkt", confirmed: "bestätigt" };

const TWITCH_NOTICE: Record<string, { text: string; error?: boolean }> = {
	"subs-connected": { text: "Kanal verbunden. Verschenkte Subs werden ab jetzt automatisch erkannt." },
	"subs-mismatch": { text: "Das war nicht der Twitch-Kanal, der mit deinem Konto verknüpft ist. Melde dich bei Twitch mit diesem Kanal an.", error: true },
	cancelled: { text: "Verbindung abgebrochen.", error: true },
	failed: { text: "Verbindung mit Twitch fehlgeschlagen. Versuch es nochmal.", error: true },
	configuration: { text: "Twitch ist gerade nicht eingerichtet. Sag der Orga Bescheid.", error: true },
};

export function EinsatzClient() {
	const [me, setMe] = useState<MeResponse | null>(null);
	const [error, setError] = useState<string | null>(null);
	const [notice, setNotice] = useState<{ text: string; error?: boolean } | null>(null);
	const [busy, setBusy] = useState<string | null>(null);

	const load = useCallback(async () => {
		try {
			setMe(await winFetch<MeResponse>("/api/winchallenge/me"));
		} catch (cause) {
			setError(cause instanceof Error ? cause.message : "Laden fehlgeschlagen.");
		}
	}, []);

	useEffect(() => {
		void load();
		const url = new URL(window.location.href);
		const status = url.searchParams.get("twitch");
		if (status && TWITCH_NOTICE[status]) setNotice(TWITCH_NOTICE[status]);
		if (status) {
			url.searchParams.delete("twitch");
			url.searchParams.delete("from");
			window.history.replaceState(null, "", url.pathname + url.search);
		}
	}, [load]);

	const mark = useCallback(
		async (id: string, action: "paid" | "confirm") => {
			setBusy(id);
			setError(null);
			try {
				const result = await winFetch<{ status: WinPayoutStatus }>("/api/winchallenge/payout", { body: { id, action } });
				if (action === "paid") {
					setNotice(
						result.status === "confirmed"
							? { text: "Twitch hat deinen Sub gefunden. Bestätigt." }
							: { text: "Als verschenkt markiert. Der Empfänger oder die Twitch-Prüfung bestätigt ihn." }
					);
				}
				await load();
			} catch (cause) {
				setError(cause instanceof Error ? cause.message : "Speichern fehlgeschlagen.");
			} finally {
				setBusy(null);
			}
		},
		[load]
	);

	const check = useCallback(async () => {
		setBusy("check");
		setError(null);
		try {
			const result = await winFetch<{ confirmed: number }>("/api/winchallenge/subcheck", { body: {} });
			setNotice({ text: result.confirmed ? `${result.confirmed} ${result.confirmed === 1 ? "Sub" : "Subs"} gefunden und bestätigt.` : "Keine neuen Subs gefunden." });
			await load();
		} catch (cause) {
			setError(cause instanceof Error ? cause.message : "Prüfung fehlgeschlagen.");
		} finally {
			setBusy(null);
		}
	}, [load]);

	if (!me) return <p className="text-sm text-[var(--muted)]">{error ?? "Lade…"}</p>;
	if (!me.loggedIn) return null;
	if (!me.challenge || !me.participant) return <Box>Du bist bei der aktuellen Win Challenge nicht angemeldet.</Box>;
	if (me.challenge.status === "open") return <Box>Die Challenge läuft noch. Sobald sie beendet ist, steht hier, an wen dein Sub geht.</Box>;

	const { give, receive } = me.payouts;
	const payerLogin = me.twitch?.login ?? me.participant.twitchLogin;
	return (
		<div className="wc-stake">
			<div aria-live="polite" className="wc-messages">
				{error ? <Message tone="danger">{error}</Message> : null}
				{notice ? <Message tone={notice.error ? "danger" : undefined}>{notice.text}</Message> : null}
			</div>

			{give.length === 0 ? (
				<section className="wc-block">
					<h2 className="wc-block-title">Du schenkst nichts</h2>
					<p className="mt-2 text-[var(--muted)]">Entweder warst du ohne Partner, oder es gibt niemanden außerhalb deines Teams, der etwas bekommt.</p>
				</section>
			) : (
				give.map((payout) => <GiveCard key={payout.id} payout={payout} payerLogin={payerLogin} busy={busy === payout.id} onPaid={() => mark(payout.id, "paid")} />)
			)}

			{me.subChannel ? <SubChannelBox channel={me.subChannel} busy={busy === "check"} onCheck={check} /> : null}

			{receive.length ? (
				<section className="wc-block">
					<h2 className="wc-block-title">Du bekommst {receive.length === 1 ? "1 Sub" : `${receive.length} Subs`}</h2>
					<p className="mt-2 text-[var(--muted)]">
						{receive.every((payout) => payout.channelConnected)
							? "Die Seite prüft die Subs selbst über Twitch. Manuell bestätigen musst du nur anonyme Gifts."
							: "Bestätige jeden Sub, sobald er angekommen ist. Verbundene Kanäle prüft die Seite selbst."}
					</p>
					<ul className="wc-rows">
						{receive.map((payout) => (
							<li key={payout.id}>
								<Avatar member={{ name: payout.otherName, avatar: payout.otherAvatar }} />
								<span>
									<strong>{payout.otherName}</strong>
									<span className="block text-sm text-[var(--muted)]">
										auf Kanal {payout.channel}
										{payout.fallbackFrom ? ` (statt ${payout.fallbackFrom}, kein Affiliate)` : ""} · {STATUS[payout.status]}
										{payout.confirmedBy === "Twitch"
											? " (per Twitch geprüft)"
											: payout.status !== "confirmed" && payout.channelConnected
												? " · wird automatisch geprüft"
												: ""}
									</span>
								</span>
								{payout.status === "confirmed" ? (
									<span className="text-sm font-semibold text-[var(--accent)]">Erhalten ✓</span>
								) : payout.channelConnected ? (
									<button
										type="button"
										className="text-sm text-[var(--muted)] underline underline-offset-2 hover:text-[var(--text)] disabled:opacity-50"
										disabled={busy === payout.id}
										onClick={() => {
											if (window.confirm(`Sub von ${payout.otherName} manuell bestätigen? Nur nötig, wenn er anonym verschenkt wurde.`))
												void mark(payout.id, "confirm");
										}}
									>
										Manuell bestätigen
									</button>
								) : (
									<button type="button" className="button small primary" disabled={busy === payout.id} onClick={() => void mark(payout.id, "confirm")}>
										Erhalten
									</button>
								)}
							</li>
						))}
					</ul>
				</section>
			) : null}
		</div>
	);
}

function Box({ children }: { children: React.ReactNode }) {
	return <p className="wc-notice">{children}</p>;
}

function SubChannelBox({ channel, busy, onCheck }: { channel: NonNullable<MyState["subChannel"]>; busy: boolean; onCheck: () => void }) {
	const info = channel.connected;
	return (
		<section className="wc-block">
			<h2 className="wc-block-title">Automatische Prüfung</h2>
			{info ? (
				<>
					<p className="mt-2 max-w-[65ch] text-[var(--muted)]">
						Kanal <span className="text-[var(--text)]">{channel.login}</span> ist verbunden. Die Seite bestätigt verschenkte Subs auf deinem Kanal selbst.
						{info.lastCheckAt ? ` Zuletzt geprüft ${formatDateTime(info.lastCheckAt)}.` : ""}
					</p>
					{info.lastError ? <p className="mt-2 text-sm text-[var(--danger)]">{info.lastError}</p> : null}
					<div className="mt-4 flex flex-wrap gap-3">
						<button type="button" className="button small primary" disabled={busy} onClick={onCheck}>
							{busy ? "Prüfe…" : "Jetzt prüfen"}
						</button>
						{info.lastError ? (
							<a href="/api/twitch/connect?purpose=subs" className="button small ghost">
								Neu verbinden
							</a>
						) : null}
					</div>
				</>
			) : (
				<>
					<p className="mt-2 max-w-[65ch] text-[var(--muted)]">
						Auf deinem Kanal <span className="text-[var(--text)]">{channel.login}</span> werden Subs verschenkt. Verbinde ihn einmal mit Twitch, dann erkennt die Seite
						die Subs selbst und bestätigt sie. Die Seite liest dafür nur deine Abonnentenliste.
					</p>
					<a href="/api/twitch/connect?purpose=subs" className="button twitch mt-4">
						Kanal mit Twitch verbinden
					</a>
				</>
			)}
		</section>
	);
}

function GiveCard({ payout, payerLogin, busy, onPaid }: { payout: MyPayout; payerLogin: string; busy: boolean; onPaid: () => void }) {
	// Twitch does not let a streamer receive a sub on their own channel: then any viewer gets the gift.
	const ownChannel = payout.channel.toLowerCase() === payout.otherTwitch.toLowerCase();
	const done = payout.status !== "open";
	return (
		<section className="wc-give" data-done={done ? "" : undefined}>
			<Avatar member={{ name: payout.otherName, avatar: payout.otherAvatar }} size={96} />
			<div className="min-w-0">
				<h2>Schenk {payout.otherName} einen Sub</h2>
				<p>
					auf dem Kanal <strong>{payout.channel}</strong>, für Platz {payout.place}
				</p>
				{payout.fallbackFrom ? (
					<p>
						Gewählt war twitch.tv/{payout.fallbackFrom}, aber der Kanal ist kein Affiliate. Deshalb geht der Sub auf {payout.channel}.
					</p>
				) : null}
				<ol>
					<li>
						Öffne den Kanal mit deinem verknüpften Twitch-Konto <strong>{payerLogin}</strong>, sonst erkennt die Seite den Sub nicht.
					</li>
					<li>
						{ownChannel ? (
							<>
								Wähle „Sub verschenken“ und verschenke 1 Sub an die Community oder an einen beliebigen Zuschauer. Der Streamer selbst kann auf seinem eigenen Kanal
								keinen Sub bekommen.
							</>
						) : (
							<>
								Wähle „Sub verschenken“ und gib als Empfänger <strong>{payout.otherTwitch || payout.otherName}</strong> ein. Hat {payout.otherName} dort schon einen
								Sub und Twitch lässt es nicht zu, verschenke den Sub an einen beliebigen Zuschauer.
							</>
						)}
					</li>
					<li>Nicht anonym verschenken. Anonyme Gifts kann dir niemand zuordnen.</li>
				</ol>
				<div className="stage-actions">
					<a href={`https://www.twitch.tv/${payout.channel}`} target="_blank" rel="noreferrer" className="button twitch">
						Kanal öffnen
					</a>
					{done ? (
						<span className="wc-done">{STATUS[payout.status]} ✓</span>
					) : (
						<button type="button" className="button primary" disabled={busy} onClick={onPaid}>
							Erledigt
						</button>
					)}
				</div>
				{done ? null : <p className="wc-give-rule">Wer seinen Sub nicht verschenkt, steht öffentlich in der Rangliste und ist bei der nächsten Win Challenge gesperrt.</p>}
			</div>
		</section>
	);
}
