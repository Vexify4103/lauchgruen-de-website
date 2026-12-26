/** When Win Challenge messages are due and what they say. Pure and tested; sending lives in `notify.ts`. */
import { missingChecks, type ReadyCheck } from "@/lib/winchallenge/readiness";
import { formatElapsed } from "@/lib/winchallenge/timer";
import type { WinChallenge } from "@/lib/winchallenge/types";

export const SITE = "https://lauchgruen.de";
const HOUR = 3_600_000;
const DAY = 24 * HOUR;

export type Reminder = { kind: "day" | "hour" | "subs"; key: string };

/**
 * Reminders due at `now`. Every reminder has a window, so switching messages on late (or a server that was down)
 * never sends an outdated one. A moved start time gets a new key and is announced again.
 */
export function dueReminders(challenge: Pick<WinChallenge, "id" | "status" | "startAt" | "endedAt">, now: number): Reminder[] {
	if (challenge.status === "open") {
		const left = Date.parse(challenge.startAt) - now;
		const key = (kind: string) => `${challenge.id}:${kind}:${challenge.startAt}`;
		if (left > 20 * HOUR && left <= DAY) return [{ kind: "day", key: key("day") }];
		if (left > HOUR / 3 && left <= HOUR) return [{ kind: "hour", key: key("hour") }];
		return [];
	}
	if (challenge.status !== "ended" || !challenge.endedAt) return [];
	const since = now - Date.parse(challenge.endedAt);
	return [2, 7].filter((days) => since >= days * DAY && since < (days + 1) * DAY).map((days) => ({ kind: "subs", key: `${challenge.id}:subs:${days}` }));
}

export function formatStart(iso: string): string {
	const date = new Date(iso);
	const day = new Intl.DateTimeFormat("de-DE", { weekday: "long", day: "numeric", month: "long", timeZone: "Europe/Berlin" }).format(date);
	const time = new Intl.DateTimeFormat("de-DE", { hour: "2-digit", minute: "2-digit", timeZone: "Europe/Berlin" }).format(date);
	return `${day}, ${time} Uhr`;
}

/** Discord turns `*`, `_`, `~`, `` ` `` and `|` into formatting; team names must stay readable. */
export function plain(text: string): string {
	return text.replace(/([\\*_~`|>])/g, "\\$1");
}

export function startReminder(input: {
	kind: "day" | "hour";
	challenge: Pick<WinChallenge, "name" | "startAt">;
	team: string | null;
	partner: string | null;
	checks: ReadyCheck[];
}): string {
	const { challenge, team, partner } = input;
	const missing = missingChecks(input.checks);
	const tracking = input.checks.find((check) => check.id === "tracking" && !check.ok);
	return [
		input.kind === "hour" ? `**${plain(challenge.name)} startet in weniger als einer Stunde.**` : `**${plain(challenge.name)} startet bald.**`,
		`Start: ${formatStart(challenge.startAt)}`,
		team && partner ? `Du spielst mit ${plain(partner)} im Team ${plain(team)}.` : null,
		missing.length ? `\nDas fehlt dir noch:\n${missing.map((check) => `- ${check.hint}`).join("\n")}` : "Bei dir ist alles bereit.",
		tracking ? `\nFreiwillig, aber hilft uns: Schalte in der Steuerung die Sub-Erkennung ein. ${tracking.hint}` : null,
		"\nDenk dran: Einer von euch muss auf Twitch live sein, sonst könnt ihr nicht starten.",
		`Steuerung: ${SITE}/winchallenge/control`,
	]
		.filter((line) => line !== null)
		.join("\n");
}

export function subReminder(input: { challenge: Pick<WinChallenge, "name">; recipient: string; channel: string }): string {
	return [
		`**Dein Sub von der ${plain(input.challenge.name)} ist noch offen.**`,
		`Bitte verschenke einen Sub an ${plain(input.recipient)} auf twitch.tv/${input.channel}.`,
		"Wer seinen Sub nicht verschenkt, ist bei der nächsten Win Challenge gesperrt.",
		`So geht's: ${SITE}/winchallenge/einsatz`,
	].join("\n");
}

export function progressPost(input: { team: string; slug: string; game: string; done: number; total: number; finalMs: number | null; place: number }): {
	title: string;
	description: string;
	url: string;
} {
	const url = `${SITE}/winchallenge/team/${input.slug}`;
	if (input.finalMs !== null) {
		const time = formatElapsed(input.finalMs);
		return {
			title: input.place === 1 ? `${plain(input.team)} ist als erstes Team fertig` : `${plain(input.team)} ist fertig`,
			description: `Alle ${input.total} Spiele geschafft in ${time}. ${input.place === 1 ? "Das ist der Sieg." : `Aktuell Platz ${input.place}.`}`,
			url,
		};
	}
	return { title: `${plain(input.team)} hat ${plain(input.game)} geschafft`, description: `${input.done} von ${input.total} Spielen.`, url };
}
