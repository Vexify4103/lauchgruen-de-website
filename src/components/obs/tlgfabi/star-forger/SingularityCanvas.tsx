"use client";

import { useEffect, useRef, type ReactNode } from "react";
import { createBlackHole } from "@/components/obs/tlgfabi/star-forger/black-hole-gl";
import { HOLE_X, HOLE_Y, infall, SWALLOW_MS } from "@/components/obs/tlgfabi/star-forger/infall";
import { burst, stamp, starSprites, type StarSprites } from "@/components/obs/tlgfabi/star-forger/star-sprites";

const WIDTH = 532;
const HEIGHT = 212;
const SWALLOW = SWALLOW_MS / 1000;
const COLLAPSE = 0.17;
const TOTAL = SWALLOW + COLLAPSE + 0.85;
// Streak behind each dust grain, from the head to the fading end.
const TRAIL = [
	{ alpha: 0.85, width: 1 },
	{ alpha: 0.55, width: 0.85 },
	{ alpha: 0.3, width: 0.65 },
	{ alpha: 0.13, width: 0.45 },
];

type Dust = { distance: number; angle: number; start: number; duration: number; width: number; color: string };
type Spark = { angle: number; speed: number; size: number; life: number; sprite: keyof StarSprites };

const DUST_COLORS = ["#ffd98f", "#ff9a45", "#fff3d6", "#8ff0c0", "#ffc25c"];
const DARK_DUST_COLORS = ["#ff7a3a", "#b4472a", "#d9a37a", "#8d8274"];
const SPARKS: Array<keyof StarSprites> = ["gold", "ember", "gold", "jade", "white"];
const DARK_SPARKS: Array<keyof StarSprites> = ["ember", "dim", "ember", "gold", "dim"];

function holeRadius(elapsed: number, peak: number) {
	const opening = 1 - Math.pow(1 - Math.min(1, elapsed / 0.4), 3);
	// It grows while it feeds.
	const fed = Math.min(1, Math.max(0, (elapsed - 0.3) / (SWALLOW - 0.3)));
	const collapse = Math.min(1, Math.max(0, (elapsed - SWALLOW) / COLLAPSE));
	return peak * opening * (0.72 + 0.28 * fed) * (1 - collapse * collapse);
}

/**
 * Black hole that plays once per change of `sceneKey`, not on the first one. The hole is painted behind
 * `children`, the dust that falls in and the final burst in front of them.
 */
export function SingularityCanvas({
	sceneKey,
	dark,
	burning,
	splashUrl,
	children,
}: {
	sceneKey: string;
	dark: boolean;
	burning: boolean;
	splashUrl: string;
	children: ReactNode;
}) {
	const holeRef = useRef<HTMLCanvasElement>(null);
	const dustRef = useRef<HTMLCanvasElement>(null);
	const blackHole = useRef<ReturnType<typeof createBlackHole>>(null);
	const playedKey = useRef(sceneKey);
	const look = useRef({ dark, burning });

	useEffect(() => {
		look.current = { dark, burning };
	}, [dark, burning]);

	useEffect(() => {
		if (!holeRef.current) return;
		blackHole.current = createBlackHole(holeRef.current, HOLE_X, HOLE_Y, splashUrl);
		// Compiles the shader now instead of during the first scene change.
		blackHole.current?.draw({ radius: 0, time: 0, pull: 0, heavy: false, burning: false });
	}, [splashUrl]);

	useEffect(() => {
		const context = dustRef.current?.getContext("2d");
		if (!context || playedKey.current === sceneKey) return;
		playedKey.current = sceneKey;
		const { dark: heavy, burning: onFire } = look.current;
		const sprites = starSprites();
		const peak = heavy ? 46 : 40;
		const colors = heavy ? DARK_DUST_COLORS : DUST_COLORS;
		const sparkSprites = heavy ? DARK_SPARKS : SPARKS;
		const dust: Dust[] = Array.from({ length: 260 }, (_, index) => ({
			distance: 90 + Math.random() * 270,
			angle: Math.random() * Math.PI * 2,
			start: Math.random() * (SWALLOW - 0.45),
			duration: 0.45 + Math.random() * 0.45,
			width: 0.9 + Math.random() * 1.9,
			color: colors[index % colors.length],
		}));
		const sparks: Spark[] = Array.from({ length: heavy ? 60 : 110 }, (_, index) => ({
			angle: Math.random() * Math.PI * 2,
			speed: 120 + Math.random() * 420,
			size: 3 + Math.random() * 7,
			life: 0.4 + Math.random() * 0.45,
			sprite: sparkSprites[index % sparkSprites.length],
		}));
		// Real time, so the hole stays in step with the scene change when frames are dropped.
		const start = performance.now();
		let frame = 0;

		const drawDust = (elapsed: number, radius: number) => {
			context.lineCap = "butt";
			for (const mote of dust) {
				const progress = (elapsed - mote.start) / mote.duration;
				if (progress <= 0 || progress >= 1) continue;
				const head = infall(mote.distance, mote.angle, progress);
				if (head.distance < radius * 1.02) continue;
				context.strokeStyle = mote.color;
				let from = head;
				for (const [index, part] of TRAIL.entries()) {
					const middle = infall(mote.distance, mote.angle, Math.max(0, progress - index * 0.026 - 0.013));
					const to = infall(mote.distance, mote.angle, Math.max(0, progress - (index + 1) * 0.026));
					context.globalAlpha = Math.min(1, progress * 3) * part.alpha;
					context.lineWidth = mote.width * part.width;
					context.beginPath();
					context.moveTo(HOLE_X + from.x, HOLE_Y + from.y);
					context.quadraticCurveTo(HOLE_X + middle.x * 2 - (from.x + to.x) / 2, HOLE_Y + middle.y * 2 - (from.y + to.y) / 2, HOLE_X + to.x, HOLE_Y + to.y);
					context.stroke();
					from = to;
				}
			}
		};

		const drawBurst = (after: number) => {
			const progress = Math.min(1, after / 0.75);
			const open = 1 - Math.pow(1 - progress, 3);
			const flash = Math.max(0, 1 - after / 0.32);
			stamp(context, heavy ? sprites.ember : sprites.white, HOLE_X, HOLE_Y, 130 + open * 260, flash * (heavy ? 0.55 : 0.95));
			burst(context, heavy ? sprites.ember : sprites.white, HOLE_X, HOLE_Y, 320 * (0.5 + open * 0.5), flash);
			context.strokeStyle = heavy ? "#ff9a52" : "#ffdf9c";
			for (const [scale, width] of [
				[1, 5],
				[0.72, 2],
			]) {
				context.globalAlpha = (1 - progress) * 0.6;
				context.lineWidth = width * (1 - progress * 0.7);
				context.beginPath();
				context.ellipse(HOLE_X, HOLE_Y, open * 330 * scale, open * 150 * scale, 0, 0, Math.PI * 2);
				context.stroke();
			}
			for (const spark of sparks) {
				const age = after / spark.life;
				if (age >= 1) continue;
				const distance = spark.speed * spark.life * (1 - Math.pow(1 - age, 2)) * 0.6;
				stamp(context, sprites[spark.sprite], HOLE_X + Math.cos(spark.angle) * distance, HOLE_Y + Math.sin(spark.angle) * distance * 0.55, spark.size, 1 - age);
			}
		};

		const draw = (now: number) => {
			const elapsed = Math.max(0, (now - start) / 1000);
			context.clearRect(0, 0, WIDTH, HEIGHT);
			if (elapsed >= TOTAL) return;
			const radius = holeRadius(elapsed, peak);
			if (radius > 0.5) {
				const release = Math.max(0, 1 - Math.max(0, elapsed - SWALLOW) / COLLAPSE);
				blackHole.current?.draw({ radius, time: elapsed, pull: Math.min(1, elapsed / 0.9) * release, heavy, burning: onFire });
			} else {
				blackHole.current?.clear();
			}
			context.globalCompositeOperation = "lighter";
			if (elapsed < SWALLOW) drawDust(elapsed, radius);
			const after = elapsed - SWALLOW - COLLAPSE * 0.6;
			if (after > 0) drawBurst(after);
			frame = window.requestAnimationFrame(draw);
		};
		frame = window.requestAnimationFrame(draw);
		return () => {
			window.cancelAnimationFrame(frame);
			context.clearRect(0, 0, WIDTH, HEIGHT);
			blackHole.current?.clear();
		};
	}, [sceneKey]);

	return (
		<>
			<canvas ref={holeRef} aria-hidden width={WIDTH} height={HEIGHT} className="absolute left-0 top-0" />
			{children}
			<canvas ref={dustRef} aria-hidden width={WIDTH} height={HEIGHT} className="absolute left-0 top-0" />
		</>
	);
}
