/** Shared text rules for Twitch clips on the start page and in the archive. */

export function formatClipDuration(seconds: number): string {
	const total = Math.max(0, Math.round(seconds));
	return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, "0")}`;
}

export function formatClipDay(iso: string, withYear = false): string {
	return new Intl.DateTimeFormat("de-DE", { day: "numeric", month: "long", ...(withYear ? { year: "numeric" } : {}), timeZone: "Europe/Berlin" }).format(new Date(iso));
}

/** Clips often carry the stream title: drop chat commands and emojis, keep the words. */
export function clipTitle(clip: { title: string; createdAt: string }): string {
	const title = clip.title
		.replace(/(^|[^\p{L}\p{N}])!\p{L}[\p{L}\p{N}_]*/gu, "$1")
		.replace(/[\p{Extended_Pictographic}\u200d\ufe0f]/gu, "")
		.replace(/\s+/g, " ")
		.replace(/^[\s,.|·-]+|[\s,|·-]+$/g, "");
	return title || `Clip vom ${formatClipDay(clip.createdAt)}`;
}

/** Twitch serves the same thumbnail in larger sizes. */
export function clipThumbnail(url: string, size: "640x360" | "1280x720"): string {
	return url.replace(/480x272(?=\.jpg)/, size);
}
