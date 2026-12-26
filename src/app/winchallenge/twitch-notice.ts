/** Messages after coming back from Twitch (`?twitch=…`), for every page that can switch on the sub detection. */
export type TwitchNotice = { text: string; error?: boolean };

const NOTICES: Record<string, TwitchNotice> = {
	"subs-connected": { text: "Sub-Erkennung ist an. Die Seite sieht jetzt selbst, wer auf deinem Kanal einen Sub verschenkt." },
	"subs-mismatch": { text: "Das war nicht der Twitch-Kanal, der mit deinem Konto verknüpft ist. Melde dich bei Twitch mit diesem Kanal an.", error: true },
	cancelled: { text: "Abgebrochen. Es wurde nichts geändert.", error: true },
	failed: { text: "Twitch hat nicht geantwortet. Versuch es nochmal.", error: true },
	configuration: { text: "Twitch ist gerade nicht eingerichtet. Sag der Orga Bescheid.", error: true },
};

/** Reads the message once and cleans the address. */
export function takeTwitchNotice(): TwitchNotice | null {
	const url = new URL(window.location.href);
	const status = url.searchParams.get("twitch");
	if (!status) return null;
	url.searchParams.delete("twitch");
	url.searchParams.delete("from");
	window.history.replaceState(null, "", url.pathname + url.search);
	return NOTICES[status] ?? null;
}
