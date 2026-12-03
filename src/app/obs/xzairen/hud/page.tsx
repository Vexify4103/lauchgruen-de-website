import { XzairenHudOverlay } from "@/components/obs/xzairen/hud/XzairenHudOverlay";
import { parseHudLayout } from "@/components/obs/xzairen/hud/hud-layout";

/**
 * Full-screen 1920 x 1080 browser source with Akali smoke around the HUD and the minimap.
 * Always visible: it belongs in the in-game OBS scene. Options: ?map=cover|off, ?hud=off, ?elo=off,
 * ?hudx= ?hudy= ?hudscale= ?mapsize= to fit the frame.
 */
export default async function XzairenHudPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
	return <XzairenHudOverlay layout={parseHudLayout(await searchParams)} />;
}
