/**
 * Streamer overlays stay visible while the streamer is offline and hide only while
 * the stream runs in another Twitch category than League of Legends.
 */
export function hiddenOutsideLeague(data: { online: boolean; leagueLive: boolean }): boolean {
	return data.online && !data.leagueLive;
}
