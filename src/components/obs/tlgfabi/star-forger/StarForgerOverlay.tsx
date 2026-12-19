"use client";

import { useReactiveOverlay, type ReactiveOverlayOptions } from "@/components/obs/shared/use-reactive-overlay";
import { hiddenOutsideLeague } from "@/components/obs/shared/visibility";
import { PANEL, StarPanel, StarPortrait } from "@/components/obs/tlgfabi/star-forger/StarArt";
import { CompactBar, LastGameScene, ReactionScene, SessionScene } from "@/components/obs/tlgfabi/star-forger/StarScenes";
import { STAR_CSS } from "@/components/obs/tlgfabi/star-forger/star-css";
import { sans } from "@/components/obs/tlgfabi/star-forger/star-fonts";

/** TLG Fabi's Aurelion Sol overlay: same behavior as Akuma's, with stars that light up per win in a row. */
export function StarForgerOverlay({ forceVisible, ...options }: ReactiveOverlayOptions) {
	const { data, games, reaction, lastGame, sceneKey, heat, out, compact, rankFrameUrl, championIconUrl } = useReactiveOverlay(options);
	if (!forceVisible && hiddenOutsideLeague(data)) return null;

	const gameName = data.riotId.split("#")[0]?.trim() || "TLG Fabi";
	const className = `sf-hud${heat === 3 ? " is-nova" : ""}${out ? " is-out" : ""}`;
	const font = { fontFamily: sans.style.fontFamily, fontWeight: 600 };

	return (
		<div className="pointer-events-none min-h-screen overflow-hidden bg-transparent p-4">
			{compact ? (
				<section key="compact" className={className} style={font}>
					<CompactBar data={data} games={games} gameName={gameName} championIconUrl={championIconUrl} rankFrameUrl={rankFrameUrl} heat={heat} />
				</section>
			) : (
				<section key="full" className={`${className} relative h-[232px] w-[748px]`} style={font}>
					<div className="absolute left-[216px] top-[10px] h-[212px] w-[532px]">
						<StarPanel />
						<div className="absolute inset-0" style={{ clipPath: `path("${PANEL}")` }}>
							<div key={sceneKey} className="sf-scene absolute inset-0 flex flex-col justify-center pl-[62px] pr-6">
								{reaction ? (
									<ReactionScene reaction={reaction} />
								) : lastGame ? (
									<LastGameScene game={lastGame} />
								) : (
									<SessionScene data={data} gameName={gameName} games={games} />
								)}
							</div>
						</div>
					</div>
					<div className="absolute left-[16px] top-0">
						<StarPortrait name={gameName} imageUrl={data.profileIconUrl} rankFrameUrl={rankFrameUrl} heat={heat} out={out} />
					</div>
				</section>
			)}
			<style>{STAR_CSS}</style>
		</div>
	);
}
