"use client";

import { OniPanel, OniPortrait, OniScroll } from "@/components/obs/akuma/oni/OniArt";
import { CompactBar, LastGameScene, ReactionScene, SessionScene } from "@/components/obs/akuma/oni/OniScenes";
import { ONI_CSS } from "@/components/obs/akuma/oni/oni-css";
import { narrow } from "@/components/obs/akuma/oni/oni-fonts";
import { useReactiveOverlay, type ReactiveOverlayOptions } from "@/components/obs/shared/use-reactive-overlay";
import { hiddenOutsideLeague } from "@/components/obs/shared/visibility";

/** Akuma's oni overlay: session and last game in turn, reactions after games, small bar in game. */
export function OniOverlay({ forceVisible, ...options }: ReactiveOverlayOptions) {
	const { data, games, reaction, lastGame, sceneKey, heat, out, compact, rankFrameUrl, championIconUrl } = useReactiveOverlay(options);
	if (!forceVisible && hiddenOutsideLeague(data)) return null;

	const gameName = data.riotId.split("#")[0]?.trim() || "Aoi Akuma";
	const className = `oni-hud${heat === 3 ? " is-demon" : ""}${out ? " is-out" : ""}`;
	const font = { fontFamily: narrow.style.fontFamily, fontWeight: 600 };

	return (
		<div className="pointer-events-none min-h-screen overflow-hidden bg-transparent p-4">
			{compact ? (
				<section key="compact" className={className} style={font}>
					<CompactBar data={data} games={games} gameName={gameName} championIconUrl={championIconUrl} rankFrameUrl={rankFrameUrl} heat={heat} />
				</section>
			) : (
				<section key="full" className={`${className} relative h-[232px] w-[748px]`} style={font}>
					<OniScroll />
					<div className="absolute left-[216px] top-[10px] h-[212px] w-[532px]">
						<OniPanel />
						<div className="absolute inset-0 overflow-hidden">
							<div key={sceneKey} className="oni-scene absolute inset-0 flex flex-col justify-center pl-9 pr-[58px]">
								{reaction ? <ReactionScene reaction={reaction} /> : lastGame ? <LastGameScene game={lastGame} /> : <SessionScene data={data} gameName={gameName} games={games} />}
							</div>
						</div>
					</div>
					<div className="absolute left-[16px] top-0">
						<OniPortrait name={gameName} imageUrl={data.profileIconUrl} rankFrameUrl={rankFrameUrl} heat={heat} flamesOut={out} />
					</div>
				</section>
			)}
			<style>{ONI_CSS}</style>
		</div>
	);
}
