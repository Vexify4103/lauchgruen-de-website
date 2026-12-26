/** "Bin ich bereit?": what a player still has to do before the start. Pure and tested. */
export type ReadyCheck = {
	id: "partner" | "twitch" | "sub" | "overlay";
	label: string;
	/** null: could not be checked right now. */
	ok: boolean | null;
	hint: string;
	/** Nice to have. Missing it does not make a player "not ready". */
	optional?: boolean;
};

export type ReadyInput = {
	hasPartner: boolean;
	twitchLinked: boolean;
	/** Whether subs can be gifted on the chosen channel; null when Twitch did not answer. */
	subOk: boolean | null;
	subChannel: string;
	fallbackChannel: string;
	overlaySeen: boolean;
};

export function readyChecks(input: ReadyInput): ReadyCheck[] {
	return [
		{ id: "partner", label: "Partner gefunden", ok: input.hasPartner, hint: "Ohne Partner könnt ihr nicht starten. Gib deinen Team-Code weiter oder frag im Discord." },
		{ id: "twitch", label: "Twitch verknüpft", ok: input.twitchLinked, hint: "Darüber prüfen wir, ob einer von euch live ist." },
		{
			id: "sub",
			label: `Subs gehen an ${input.subChannel}`,
			ok: input.subOk,
			hint:
				input.subOk === null
					? "Twitch antwortet gerade nicht, wir prüfen es gleich nochmal."
					: `Auf ${input.subChannel} kann niemand Subs verschenken. Deine gewonnenen Subs gehen sonst an ${input.fallbackChannel}.`,
		},
		{
			id: "overlay",
			label: "Overlay in OBS geöffnet",
			ok: input.overlaySeen,
			hint: "Freiwillig. Füge das Overlay einmal in OBS ein, dann siehst du, ob es läuft.",
			optional: true,
		},
	];
}

/** Open required points. An unanswered check does not count against the player. */
export function missingChecks(checks: ReadyCheck[]): ReadyCheck[] {
	return checks.filter((check) => check.ok === false && !check.optional);
}

/** Streaming programs name themselves in the browser source. A normal browser tab must not count as "in OBS". */
export function isStreamingSoftware(userAgent: string | null): boolean {
	return /\b(OBS|Streamlabs|SLOBS|Meld)\b/i.test(userAgent ?? "");
}
