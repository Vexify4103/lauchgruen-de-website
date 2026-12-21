import { clipThumbnail, clipTitle, formatClipDay, formatClipDuration } from "@/lib/clip-format";

export interface TwitchClipCardData {
	id: string;
	url: string;
	embedUrl: string;
	title: string;
	thumbnailUrl: string;
	viewCount: number;
	durationSec: number;
	createdAt: string;
	creatorName: string;
}

export function TwitchClipCard({ clip }: { clip: TwitchClipCardData }) {
	return (
		<a href={clip.url} target="_blank" rel="noreferrer">
			<span className="stage-clip-image">
				{/* eslint-disable-next-line @next/next/no-img-element */}
				<img src={clipThumbnail(clip.thumbnailUrl, "640x360")} alt="" width={640} height={360} loading="lazy" />
				<small>{formatClipDuration(clip.durationSec)}</small>
			</span>
			<strong>{clipTitle(clip)}</strong>
			<span className="stage-clip-meta">
				{formatClipDay(clip.createdAt, true)}, {clip.viewCount.toLocaleString("de-DE")} Aufrufe, geclippt von {clip.creatorName}
			</span>
		</a>
	);
}
