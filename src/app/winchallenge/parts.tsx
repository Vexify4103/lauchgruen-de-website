/** Building blocks shared by the start page and the Win Challenge page. */
import Link from "next/link";
import type { ReactNode } from "react";
import type { PublicMember, PublicTeam } from "@/lib/winchallenge/view";

type Face = Pick<PublicMember, "name" | "avatar">;

/** Two overlapping Twitch pictures; an empty slot shows that a partner is missing. */
export function DuoAvatars({ members, size = 44 }: { members: Face[]; size?: number }) {
	const slots = [members[0], members[1]];
	return (
		<span className="duo" style={{ "--duo-size": `${size}px` } as React.CSSProperties} aria-hidden="true">
			{slots.map((member, index) =>
				member?.avatar ? (
					// eslint-disable-next-line @next/next/no-img-element
					<img key={index} src={member.avatar} alt="" width={size} height={size} loading="lazy" />
				) : (
					<span key={index} data-empty={member ? undefined : ""}>
						{member ? member.name.slice(0, 1).toUpperCase() : "?"}
					</span>
				)
			)}
		</span>
	);
}

/** Single Twitch picture with the first letter as fallback. */
export function Avatar({ member, size = 44 }: { member: Face; size?: number }) {
	return (
		<span className="duo" style={{ "--duo-size": `${size}px` } as React.CSSProperties} aria-hidden="true">
			{member.avatar ? (
				// eslint-disable-next-line @next/next/no-img-element
				<img src={member.avatar} alt="" width={size} height={size} />
			) : (
				<span>{member.name.slice(0, 1).toUpperCase()}</span>
			)}
		</span>
	);
}

export function BackLink() {
	return (
		<Link href="/winchallenge" className="wc-back">
			<span aria-hidden="true">←</span> Zur Win Challenge
		</Link>
	);
}

/** Top of every Win Challenge subpage. */
export function SubpageHeader({ title, children }: { title: string; children?: ReactNode }) {
	return (
		<header className="wc-sub-header">
			<BackLink />
			<h1>{title}</h1>
			{children ? <p>{children}</p> : null}
		</header>
	);
}

export function Message({ tone, children }: { tone?: "danger" | "amber"; children: ReactNode }) {
	return (
		<p className="wc-message" data-tone={tone}>
			{children}
		</p>
	);
}

/** Shown wherever a team plays a game under its own rule, so nobody wonders why it differs. */
export function TeamRuleNote({ reason }: { reason: string }) {
	return (
		<small className="wc-rule">
			<b>Eigene Regel</b> {reason}
		</small>
	);
}

export function memberNames(team: PublicTeam) {
	return team.members.map((member) => member.name).join(" + ");
}

/** Days, hours, minutes and seconds until `target`. Hidden from screen readers, which get the date instead. */
export function Countdown({ target, now }: { target: string; now: number }) {
	const seconds = Math.max(0, Math.floor((new Date(target).getTime() - now) / 1000));
	const days = Math.floor(seconds / 86_400);
	const parts = [
		{ value: days, label: days === 1 ? "Tag" : "Tage" },
		{ value: Math.floor((seconds % 86_400) / 3600), label: "Std" },
		{ value: Math.floor((seconds % 3600) / 60), label: "Min" },
		{ value: seconds % 60, label: "Sek" },
	];
	return (
		<div className="countdown" aria-hidden="true">
			{parts.map((part) => (
				<span key={part.label}>
					<b suppressHydrationWarning>{String(part.value).padStart(2, "0")}</b>
					<small>{part.label}</small>
				</span>
			))}
		</div>
	);
}

export function formatEventDay(iso: string) {
	return new Intl.DateTimeFormat("de-DE", { weekday: "long", day: "numeric", month: "long", timeZone: "Europe/Berlin" }).format(new Date(iso));
}

export function formatEventTime(iso: string) {
	return `${new Intl.DateTimeFormat("de-DE", { hour: "2-digit", minute: "2-digit", timeZone: "Europe/Berlin" }).format(new Date(iso))} Uhr`;
}

/** One segment per game: done, being played or open. */
export function GameTrack({ team }: { team: PublicTeam }) {
	return (
		<span className="track" role="img" aria-label={`${team.done} von ${team.total} Spielen geschafft`}>
			{team.games.map((game) => (
				<i key={game.id} data-state={game.doneAt ? "done" : team.currentGameId === game.id && !team.finishedAt ? "current" : "open"} />
			))}
		</span>
	);
}
