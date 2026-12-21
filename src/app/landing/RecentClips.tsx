import { getClips, type TwitchClip } from "@/lib/twitch";

function formatDuration(seconds: number) {
	const total = Math.max(0, Math.round(seconds));
	return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, "0")}`;
}

function formatDay(iso: string) {
	return new Intl.DateTimeFormat("de-DE", { day: "numeric", month: "long", timeZone: "Europe/Berlin" }).format(new Date(iso));
}

/** Clips often carry the stream title: drop chat commands and emojis, keep the words. */
function clipTitle(clip: TwitchClip) {
	const title = clip.title
		.replace(/(^|[^\p{L}\p{N}])!\p{L}[\p{L}\p{N}_]*/gu, "$1")
		.replace(/[\p{Extended_Pictographic}\u200d\ufe0f]/gu, "")
		.replace(/\s+/g, " ")
		.replace(/^[\s,.|·-]+|[\s,|·-]+$/g, "");
	return title || `Clip vom ${formatDay(clip.createdAt)}`;
}

/** Twitch serves the same thumbnail in larger sizes. */
function thumbnail(clip: TwitchClip, size: string) {
	return clip.thumbnailUrl.replace(/480x272(?=\.jpg)/, size);
}

/** One large clip and four smaller ones. */
export async function RecentClips({ login }: { login: string }) {
	const { clips } = await getClips(login, 5).catch(() => ({ clips: [] as TwitchClip[] }));
	if (clips.length === 0) return <p className="text-[var(--muted)]">Gerade sind keine Clips da. Auf Twitch gibt es alle vergangenen Streams.</p>;
	return (
		<div className="stage-clips">
			{clips.map((clip, index) => (
				<a key={clip.id} href={clip.url} target="_blank" rel="noreferrer">
					<span className="stage-clip-image">
						{/* eslint-disable-next-line @next/next/no-img-element */}
						<img src={thumbnail(clip, index === 0 ? "1280x720" : "640x360")} alt="" width={640} height={360} loading="lazy" />
						<small>{formatDuration(clip.durationSec)}</small>
					</span>
					<strong>{clipTitle(clip)}</strong>
					<span className="stage-clip-meta">
						{formatDay(clip.createdAt)}, geclippt von {clip.creatorName}
					</span>
				</a>
			))}
		</div>
	);
}
