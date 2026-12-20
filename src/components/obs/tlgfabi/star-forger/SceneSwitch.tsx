"use client";

import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { HOLE_X, HOLE_Y, SWALLOW_MS, swallowScene } from "@/components/obs/tlgfabi/star-forger/infall";
import { SingularityCanvas } from "@/components/obs/tlgfabi/star-forger/SingularityCanvas";

/**
 * Changes scenes through a black hole, like Aurelion Sol's Singularity: the old scene is torn apart and falls in,
 * then the new one bursts out. `dark` is the heavier version for a loss or demotion.
 */
export function SceneSwitch({
	sceneKey,
	dark,
	burning,
	splashUrl,
	className,
	children,
}: {
	sceneKey: string;
	dark: boolean;
	burning: boolean;
	splashUrl: string;
	className: string;
	children: ReactNode;
}) {
	const [shown, setShown] = useState({ key: sceneKey, node: children, first: true });
	const sceneRef = useRef<HTMLDivElement>(null);
	const debrisRef = useRef<HTMLDivElement>(null);
	const leaving = shown.key !== sceneKey;
	// Keep the latest content of the current scene, because the parent stops rendering it once the key changes.
	if (!leaving && shown.node !== children) setShown({ ...shown, node: children });

	useLayoutEffect(() => {
		const debris = debrisRef.current;
		if (!leaving || !sceneRef.current || !debris) return;
		swallowScene(sceneRef.current, debris);
		return () => debris.replaceChildren();
	}, [leaving]);

	useEffect(() => {
		if (!leaving) return;
		const timer = window.setTimeout(() => setShown({ key: sceneKey, node: null, first: false }), SWALLOW_MS);
		return () => window.clearTimeout(timer);
	}, [leaving, sceneKey]);

	return (
		<SingularityCanvas sceneKey={sceneKey} dark={dark} burning={burning} splashUrl={splashUrl}>
			<div
				ref={sceneRef}
				key={shown.key}
				className={`${leaving ? "invisible" : shown.first ? "sf-scene" : "sf-emerge"} ${className}`}
				style={{ transformOrigin: `${HOLE_X}px ${HOLE_Y}px` }}
			>
				{leaving ? shown.node : children}
			</div>
			<div ref={debrisRef} aria-hidden className="sf-debris absolute inset-0" />
		</SingularityCanvas>
	);
}
