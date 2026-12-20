"use client";

import { winStreak } from "@/components/obs/akuma/oni/oni-tracker";
import { useReactiveOverlay, type ReactiveOverlayOptions } from "@/components/obs/shared/use-reactive-overlay";
import { hiddenOutsideLeague } from "@/components/obs/shared/visibility";
import { SceneSwitch } from "@/components/obs/tlgfabi/star-forger/SceneSwitch";
import { IMPACT_MS, SkyfallCanvas } from "@/components/obs/tlgfabi/star-forger/SkyfallCanvas";
import { PANEL, SPLASH_URL, StarPanel, StarPortrait } from "@/components/obs/tlgfabi/star-forger/StarArt";
import { CompactBar, LastGameScene, ReactionScene, SessionScene } from "@/components/obs/tlgfabi/star-forger/StarScenes";
import { STAR_CSS } from "@/components/obs/tlgfabi/star-forger/star-css";
import { sans } from "@/components/obs/tlgfabi/star-forger/star-fonts";
import { SKYFALL_STREAK } from "@/components/obs/tlgfabi/star-forger/star-labels";

/**
 * TLG Fabi's Aurelion Sol overlay: same behavior as Akuma's, built on the champion's current kit.
 * Wins in a row collect stardust, the third one brings down the sky, and a black hole swaps the scenes.
 */
export function StarForgerOverlay({ forceVisible, ...options }: ReactiveOverlayOptions) {
	const { data, games, reaction, lastGame, sceneKey, heat: streakHeat, out, compact, rankFrameUrl, championIconUrl } = useReactiveOverlay(options);
	if (!forceVisible && hiddenOutsideLeague(data)) return null;

	// The third win keeps two stars until the giant star lands, so the fire starts with it.
	const heat = reaction && reaction.kind !== "demon" && winStreak(games) === SKYFALL_STREAK ? Math.min(2, streakHeat) : streakHeat;
	const gameName = data.riotId.split("#")[0]?.trim() || "TLG Fabi";
	const className = `sf-hud${heat === 3 ? " is-nova" : ""}${out ? " is-out" : ""}`;
	const skyfall = reaction?.kind === "demon";
	const font = { fontFamily: sans.style.fontFamily, fontWeight: 600 };

	return (
		<div className="pointer-events-none min-h-screen overflow-hidden bg-transparent p-4">
			{compact ? (
				<section key="compact" className={className} style={font}>
					<CompactBar data={data} games={games} gameName={gameName} championIconUrl={championIconUrl} rankFrameUrl={rankFrameUrl} heat={heat} />
				</section>
			) : (
				<section key="full" className={`${className} relative h-[232px] w-[748px]`} style={font}>
					<div className={`absolute inset-0 ${skyfall ? "sf-quake" : ""}`} style={{ animationDelay: `${IMPACT_MS}ms` }}>
						<div className="absolute left-[216px] top-[10px] h-[212px] w-[532px]">
							<StarPanel streak={out ? 0 : heat} />
							<div className="absolute inset-0" style={{ clipPath: `path("${PANEL}")` }}>
								<SceneSwitch
									sceneKey={sceneKey}
									dark={out}
									burning={heat >= SKYFALL_STREAK && !out}
									splashUrl={SPLASH_URL}
									className="absolute inset-0 flex flex-col justify-center pl-[62px] pr-6"
								>
									{reaction ? (
										<ReactionScene reaction={reaction} />
									) : lastGame ? (
										<LastGameScene game={lastGame} />
									) : (
										<SessionScene data={data} gameName={gameName} games={games} />
									)}
								</SceneSwitch>
							</div>
						</div>
						<div className="absolute left-[16px] top-0">
							<StarPortrait name={gameName} imageUrl={data.profileIconUrl} rankFrameUrl={rankFrameUrl} heat={heat} out={out} />
						</div>
					</div>
					{skyfall ? <SkyfallCanvas key={reaction.id} /> : null}
				</section>
			)}
			<style>{STAR_CSS}</style>
		</div>
	);
}
