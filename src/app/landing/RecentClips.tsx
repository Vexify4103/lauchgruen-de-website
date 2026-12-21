import { clipThumbnail, clipTitle, formatClipDay, formatClipDuration } from "@/lib/clip-format";
import { getClips, type TwitchClip } from "@/lib/twitch";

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
						<img src={clipThumbnail(clip.thumbnailUrl, index === 0 ? "1280x720" : "640x360")} alt="" width={640} height={360} loading="lazy" />
						<small>{formatClipDuration(clip.durationSec)}</small>
					</span>
					<strong>{clipTitle(clip)}</strong>
					<span className="stage-clip-meta">
						{formatClipDay(clip.createdAt)}, geclippt von {clip.creatorName}
					</span>
				</a>
			))}
		</div>
	);
}
