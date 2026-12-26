"use client";

import Link from "next/link";
import { useCallback, useEffect, useState, type FormEvent, type ReactNode } from "react";
import { ThemedSelect } from "@/components/ThemedSelect";
import type { MyState } from "@/lib/winchallenge/me";
import { NeedsPartnerNotice } from "../NeedsPartnerNotice";
import { Avatar, DuoAvatars, Message } from "../parts";
import { winFetch } from "../win-api";

type MeResponse = ({ loggedIn: false } | ({ loggedIn: true; isOwner: boolean } & MyState)) & { message?: string };

const TWITCH_NOTICE: Record<string, string> = {
	connected: "Twitch ist verknüpft.",
	cancelled: "Twitch-Verknüpfung abgebrochen.",
	failed: "Twitch-Verknüpfung fehlgeschlagen. Bitte nochmal versuchen.",
	"invalid-state": "Die Verknüpfung ist abgelaufen. Bitte nochmal versuchen.",
	configuration: "Twitch-Verknüpfung ist gerade nicht verfügbar.",
};

function Step({ number, title, done, children }: { number: number; title: string; done?: boolean; children: ReactNode }) {
	return (
		<li data-done={done ? "" : undefined}>
			<span className="wc-step-mark" aria-hidden="true">
				{done ? "✓" : number}
			</span>
			<div>
				<h2>
					{title}
					{done ? <span className="sr-only"> (erledigt)</span> : null}
				</h2>
				<div className="wc-step-body">{children}</div>
			</div>
		</li>
	);
}

export function MitmachenClient({ twitchStatus }: { twitchStatus: string | null }) {
	const [me, setMe] = useState<MeResponse | null>(null);
	const [error, setError] = useState<string | null>(null);
	const [notice, setNotice] = useState<string | null>(twitchStatus ? (TWITCH_NOTICE[twitchStatus] ?? null) : null);
	const [busy, setBusy] = useState(false);

	const load = useCallback(async () => {
		try {
			setMe(await winFetch<MeResponse>("/api/winchallenge/me"));
		} catch (cause) {
			setError(cause instanceof Error ? cause.message : "Laden fehlgeschlagen.");
		}
	}, []);

	useEffect(() => {
		void load();
	}, [load]);

	const act = useCallback(
		async (url: string, body: unknown, success: string | null, method?: string) => {
			setBusy(true);
			setError(null);
			setNotice(null);
			try {
				await winFetch(url, { body, method });
				if (success) setNotice(success);
				await load();
				return true;
			} catch (cause) {
				setError(cause instanceof Error ? cause.message : "Aktion fehlgeschlagen.");
				return false;
			} finally {
				setBusy(false);
			}
		},
		[load]
	);

	if (!me) return <p className="text-sm text-[var(--muted)]">{error ?? "Lade…"}</p>;
	if (!me.loggedIn) return null;
	if (!me.challenge) {
		return <p className="text-[var(--muted)]">Aktuell läuft keine Win Challenge. Sobald die nächste angekündigt ist, kannst du dich hier anmelden.</p>;
	}

	const challenge = me.challenge;
	const signedUp = Boolean(me.participant);
	const closed = challenge.status !== "open";

	return (
		<div className="min-w-0">
			<div aria-live="polite" className="wc-messages">
				{error ? <Message tone="danger">{error}</Message> : null}
				{notice ? <Message>{notice}</Message> : null}
			</div>

			<ol className="wc-steps">
				<Step number={1} title="Twitch verknüpfen" done={Boolean(me.twitch)}>
					{me.twitch ? (
						<div className="flex items-center gap-3">
							<Avatar member={{ name: me.twitch.login, avatar: me.twitch.profileImageUrl || null }} size={40} />
							<p>
								Verknüpft mit <span className="font-semibold text-[var(--text)]">twitch.tv/{me.twitch.login}</span>. Darüber prüfen wir, ob einer von euch live ist.
							</p>
						</div>
					) : (
						<>
							<p>Während der Timer läuft, muss einer von euch beiden auf Twitch live sein. Dafür brauchen wir deinen Twitch-Namen.</p>
							<a href="/api/twitch/connect?from=winchallenge" className="button twitch mt-4">
								Twitch verknüpfen
							</a>
						</>
					)}
				</Step>

				<Step number={2} title="Anmelden" done={signedUp}>
					{signedUp ? (
						<div className="flex flex-wrap items-center justify-between gap-3">
							<p>Du bist dabei.</p>
							{closed || (me.team && me.team.status !== "forming" && me.team.status !== "ready") ? null : (
								<button
									type="button"
									className="button small ghost"
									disabled={busy}
									onClick={() => {
										const warning = me.team ? "Wirklich abmelden? Du verlässt dabei auch dein Team." : "Wirklich abmelden?";
										if (window.confirm(warning)) void act("/api/winchallenge/signup", undefined, "Du bist abgemeldet.", "DELETE");
									}}
								>
									Abmelden
								</button>
							)}
						</div>
					) : (
						<SignUpForm
							disabled={busy || !me.twitch || closed || !challenge.signupOpen}
							reason={!me.twitch ? "Verknüpfe zuerst Twitch." : !challenge.signupOpen || closed ? "Die Anmeldung ist gerade geschlossen." : null}
							onSubmit={() => act("/api/winchallenge/signup", { acceptRules: true }, "Du bist angemeldet.")}
						/>
					)}
				</Step>

				{signedUp ? (
					<Step number={3} title="Team bilden" done={Boolean(me.team && me.team.members.length === 2)}>
						{me.team && me.team.members.length === 2 ? null : <NeedsPartnerNotice />}
						{me.team ? <TeamBox me={me} busy={busy} closed={closed} act={act} /> : <TeamForms busy={busy || closed} act={act} />}
					</Step>
				) : null}

				{signedUp && me.participant ? <SubTarget me={me} busy={busy} act={act} /> : null}
			</ol>
		</div>
	);
}

function SignUpForm({ disabled, reason, onSubmit }: { disabled: boolean; reason: string | null; onSubmit: () => void }) {
	const [accepted, setAccepted] = useState(false);
	return (
		<>
			<ul className="grid list-disc gap-1.5 pl-5">
				<li>Ihr spielt zu zweit eine feste Liste an Spielen durch, in beliebiger Reihenfolge. Wer zuerst alles geschafft hat, gewinnt.</li>
				<li>Die Uhr läuft für alle ab dem offiziellen Start, auch in Pausen. Pause zeigt nur auf Stream und Rangliste, dass ihr gerade nicht spielt.</li>
				<li>Start, Weiter, Erledigt und Fortschritt gehen nur, wenn einer von euch auf Twitch live ist.</li>
				<li>
					Einsatz: Die ersten drei Teams, die fertig werden, zahlen nichts. Alle anderen schenken ihnen nach dem Ende je 1 Twitch-Sub. Die Seite sagt dir, an wen.
					Verschenke mit deinem verknüpften Twitch-Konto und nicht anonym.
				</li>
				<li>Wer seinen Sub nicht verschenkt, steht öffentlich in der Rangliste und ist bei der nächsten Win Challenge gesperrt.</li>
				<li>Fair Play unter Freunden. Die Orga kann Zeiten korrigieren und Teams entfernen.</li>
			</ul>
			<label className="wc-check">
				<input type="checkbox" checked={accepted} onChange={(event) => setAccepted(event.target.checked)} />
				Ich habe die Regeln gelesen und verschenke 1 Sub, wenn wir nicht in den Top 3 landen.
			</label>
			<button type="button" className="button primary mt-4" disabled={disabled || !accepted} onClick={onSubmit}>
				Mitmachen
			</button>
			{reason ? <p className="mt-2 text-xs">{reason}</p> : null}
		</>
	);
}

type Act = (url: string, body: unknown, success: string | null, method?: string) => Promise<boolean>;

function TeamForms({ busy, act }: { busy: boolean; act: Act }) {
	const [name, setName] = useState("");
	const [code, setCode] = useState("");
	function create(event: FormEvent) {
		event.preventDefault();
		void act("/api/winchallenge/team", { action: "create", name }, "Team erstellt. Gib deinem Partner den Code.");
	}
	function join(event: FormEvent) {
		event.preventDefault();
		void act("/api/winchallenge/team", { action: "join", code }, "Du bist dem Team beigetreten.");
	}
	return (
		<div className="grid gap-5 sm:grid-cols-2">
			<form onSubmit={create} className="grid content-start gap-2">
				<label htmlFor="wc-team-name" className="font-semibold text-[var(--text)]">
					Team erstellen
				</label>
				<input
					id="wc-team-name"
					className="wc-input"
					value={name}
					onChange={(event) => setName(event.target.value)}
					minLength={2}
					maxLength={40}
					placeholder="Teamname"
					autoComplete="off"
				/>
				<button type="submit" className="button primary justify-self-start" disabled={busy || name.trim().length < 2}>
					Erstellen
				</button>
			</form>
			<form onSubmit={join} className="grid content-start gap-2">
				<label htmlFor="wc-join-code" className="font-semibold text-[var(--text)]">
					Team beitreten
				</label>
				<input
					id="wc-join-code"
					className="wc-input font-mono uppercase tracking-[0.2em]"
					value={code}
					onChange={(event) => setCode(event.target.value)}
					maxLength={12}
					placeholder="Code"
					autoComplete="off"
					spellCheck={false}
				/>
				<button type="submit" className="button ghost justify-self-start" disabled={busy || code.trim().length < 4}>
					Beitreten
				</button>
			</form>
		</div>
	);
}

function TeamBox({ me, busy, closed, act }: { me: Extract<MeResponse, { loggedIn: true }>; busy: boolean; closed: boolean; act: Act }) {
	const team = me.team!;
	const [copied, setCopied] = useState(false);
	const started = team.status !== "forming" && team.status !== "ready";
	async function copy() {
		await navigator.clipboard.writeText(team.joinCode).catch(() => undefined);
		setCopied(true);
		window.setTimeout(() => setCopied(false), 1500);
	}
	return (
		<div className="grid gap-4">
			<div className="flex items-center gap-4">
				<DuoAvatars members={team.members} size={56} />
				<p>
					<strong className="block text-lg text-[var(--text)]">{team.name}</strong>
					{team.members.map((member) => member.name).join(" + ")}
					{team.members.length < 2 ? " wartet auf einen Partner" : ""}
				</p>
			</div>
			{!started ? (
				<div className="flex flex-wrap items-center gap-3">
					<span>Code für deinen Partner</span>
					<span className="wc-code">{team.joinCode}</span>
					<button type="button" className="button small ghost" onClick={() => void copy()}>
						{copied ? "Kopiert" : "Kopieren"}
					</button>
					<button
						type="button"
						className="button small ghost"
						disabled={busy || closed}
						onClick={() => void act("/api/winchallenge/team", { action: "new-code" }, "Neuer Code erstellt. Der alte gilt nicht mehr.")}
					>
						Neuer Code
					</button>
				</div>
			) : null}
			<div className="flex flex-wrap gap-3">
				{team.members.length === 2 ? (
					<Link href="/winchallenge/control" className="button primary">
						Zur Steuerung
					</Link>
				) : null}
				<Link href={`/winchallenge/team/${team.slug}`} className="button ghost">
					Teamseite
				</Link>
				{!started ? (
					<button
						type="button"
						className="button ghost"
						disabled={busy || closed}
						onClick={() => {
							if (window.confirm("Team wirklich verlassen?")) void act("/api/winchallenge/team", { action: "leave" }, "Du hast das Team verlassen.");
						}}
					>
						Team verlassen
					</button>
				) : (
					<p className="self-center text-xs">Euer Timer wurde gestartet. Teamänderungen nur noch über die Orga.</p>
				)}
			</div>
		</div>
	);
}

function SubTarget({ me, busy, act }: { me: MyState; busy: boolean; act: Act }) {
	const participant = me.participant!;
	const current = participant.subTarget;
	const own = participant.twitchLogin;
	const partner = me.team?.members.find((member) => member.id !== participant.id);
	const [choice, setChoice] = useState<string>(current);
	const [channel, setChannel] = useState(participant.subChannelLogin ?? "");
	const destination = participant.subDestination;
	function change(value: string) {
		setChoice(value);
		if (value === "self" || value === "partner") void act("/api/winchallenge/me", { subTarget: value }, "Gespeichert.", "PATCH");
	}
	function saveChannel(event: FormEvent) {
		event.preventDefault();
		void act("/api/winchallenge/me", { subTarget: "channel", channel }, "Kanal gespeichert.", "PATCH");
	}
	return (
		<Step number={4} title="Subs bei Gewinn" done={choice === current && destination.receivesSubs === true}>
			<p>Falls ihr in die Top 3 kommt: auf welchem Kanal sollen deine geschenkten Subs landen? Nur Twitch-Affiliates und Partner können Subs bekommen.</p>
			<div className="mt-4 max-w-sm">
				<ThemedSelect
					value={choice}
					disabled={busy}
					onChange={change}
					ariaLabel="Empfänger der Subs"
					options={[
						{ value: "self", label: "Mein Kanal", description: own ? `twitch.tv/${own}` : undefined },
						{
							value: "partner",
							label: partner ? `Kanal von ${partner.name}` : "Kanal meines Partners",
							description: partner ? `twitch.tv/${partner.twitch}` : "Noch kein Partner im Team",
							disabled: !partner,
						},
						{ value: "channel", label: "Anderer Kanal", description: "Zum Beispiel ein Freund mit Affiliate. Die Subs werden dir dort geschenkt." },
					]}
				/>
			</div>
			{choice === "channel" ? (
				<form className="mt-3 flex max-w-sm flex-wrap items-end gap-2" onSubmit={saveChannel}>
					<label className="grid flex-1 gap-1 text-sm text-[var(--muted)]">
						Twitch-Kanal
						<input
							className="wc-input"
							value={channel}
							onChange={(event) => setChannel(event.target.value)}
							placeholder="kanalname…"
							autoComplete="off"
							spellCheck={false}
						/>
					</label>
					<button type="submit" className="button small primary" disabled={busy || !channel.trim()}>
						Speichern
					</button>
				</form>
			) : null}
			{choice === current && destination.receivesSubs === false ? (
				<Message tone="danger">
					twitch.tv/{destination.login} ist kein Affiliate, dort kann niemand Subs verschenken. Wähl einen anderen Kanal. Sonst werden dir deine Subs auf twitch.tv/
					{destination.fallback} geschenkt.
				</Message>
			) : choice === current && destination.receivesSubs ? (
				<p className="mt-3">Subs gehen auf twitch.tv/{destination.login}.</p>
			) : null}
		</Step>
	);
}
