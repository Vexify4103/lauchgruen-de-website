"use client";

import { useEffect, useRef } from "react";
import { SWALLOW_MS } from "@/components/obs/tlgfabi/star-forger/infall";
import { burst, flare, starSprites, stamp, type StarSprites } from "@/components/obs/tlgfabi/star-forger/star-sprites";

// The whole browser source, because the shockwave runs over the portrait too.
const WIDTH = 780;
const HEIGHT = 264;
const HIT_X = 365;
const HIT_Y = 132;
const FROM_X = 700;
const FROM_Y = -190;
const FALL_START = SWALLOW_MS / 1000 + 0.1;
const FALL_SECONDS = 0.85;
/** Time from the start of the reaction to the impact. */
export const IMPACT_MS = Math.round((FALL_START + FALL_SECONDS) * 1000);
const IMPACT = IMPACT_MS / 1000;
const TOTAL = IMPACT + 3;
// The impact itself, then the late shockwaves from its edge.
const WAVES = [
	{ delay: 0, color: "#fff1cc", width: 9 },
	{ delay: 0.28, color: "#ffb84d", width: 7 },
	{ delay: 0.55, color: "#9be8c2", width: 4 },
];

type Debris = { angle: number; speed: number; size: number; life: number; sprite: keyof StarSprites };

/** Third win in a row, Aurelion Sol's "The Skies Descend": a giant star crashes down and sends out shockwaves. */
export function SkyfallCanvas() {
	const canvasRef = useRef<HTMLCanvasElement>(null);

	useEffect(() => {
		const context = canvasRef.current?.getContext("2d");
		if (!context) return;
		const sprites = starSprites();
		const colors: Array<keyof StarSprites> = ["gold", "ember", "white", "gold", "jade"];
		const debris: Debris[] = Array.from({ length: 240 }, (_, index) => ({
			angle: Math.random() * Math.PI * 2,
			speed: 60 + Math.random() * 520,
			size: 3 + Math.random() * 9,
			life: 0.7 + Math.random() * 2,
			sprite: colors[index % colors.length],
		}));
		const length = Math.hypot(HIT_X - FROM_X, HIT_Y - FROM_Y);
		const stepX = (HIT_X - FROM_X) / length;
		const stepY = (HIT_Y - FROM_Y) / length;
		// Real time, so the impact lands together with the text.
		const start = performance.now();
		let elapsed = 0;
		let frame = 0;

		const drawStar = (fall: number) => {
			const progress = Math.pow(fall, 1.7);
			const x = FROM_X + (HIT_X - FROM_X) * progress;
			const y = FROM_Y + (HIT_Y - FROM_Y) * progress;
			for (let step = 34; step > 0; step -= 1) {
				const fade = 1 - step / 35;
				const sway = Math.sin(step * 1.7 + elapsed * 40) * (1 - fade) * 16;
				const tailX = x - stepX * step * 13 - stepY * sway;
				const tailY = y - stepY * step * 13 + stepX * sway;
				stamp(context, step % 3 ? sprites.ember : sprites.gold, tailX, tailY, 40 + fade * 110, fade * fade * 0.6);
			}
			stamp(context, sprites.ember, x, y, 270, 0.9);
			stamp(context, sprites.gold, x, y, 190, 1);
			stamp(context, sprites.white, x, y, 120, 1);
			stamp(context, sprites.white, x, y, 70, 1);
			flare(context, x, y, 54, 0.9);
			burst(context, sprites.white, x, y, 190, 0.7);
		};

		const drawImpact = (after: number) => {
			const flash = Math.max(0, 1 - after / 0.5);
			stamp(context, sprites.white, HIT_X, HIT_Y, 520 + after * 500, flash);
			stamp(context, sprites.gold, HIT_X, HIT_Y, 420, Math.max(0, 1 - after / 1.6) * 0.8);
			burst(context, sprites.white, HIT_X, HIT_Y, 420 + after * 300, flash);
			for (const wave of WAVES) {
				const progress = (after - wave.delay) / 1.15;
				if (progress <= 0 || progress >= 1) continue;
				const open = 1 - Math.pow(1 - progress, 2.4);
				context.strokeStyle = wave.color;
				context.beginPath();
				context.ellipse(HIT_X, HIT_Y, 20 + open * 440, 10 + open * 165, -0.06, 0, Math.PI * 2);
				// A wide faint stroke under a thin bright one reads as glow.
				for (const [width, alpha] of [
					[3.4, 0.16],
					[1.8, 0.28],
					[0.5, 0.9],
				]) {
					context.globalAlpha = (1 - progress) * alpha;
					context.lineWidth = wave.width * width * (1 - progress * 0.6);
					context.stroke();
				}
			}
			for (const piece of debris) {
				const age = after / piece.life;
				if (age >= 1) continue;
				const distance = piece.speed * piece.life * (1 - Math.pow(1 - age, 2.2)) * 0.5;
				const twinkle = 0.7 + Math.sin(after * 18 + piece.angle * 9) * 0.3;
				const x = HIT_X + Math.cos(piece.angle) * distance;
				const y = HIT_Y + Math.sin(piece.angle) * distance * 0.5 + age * age * 26;
				stamp(context, sprites[piece.sprite], x, y, piece.size, (1 - age) * twinkle);
			}
		};

		const draw = (now: number) => {
			elapsed = Math.max(0, (now - start) / 1000);
			context.clearRect(0, 0, WIDTH, HEIGHT);
			if (elapsed >= TOTAL) return;
			context.globalCompositeOperation = "lighter";
			const fall = (elapsed - FALL_START) / FALL_SECONDS;
			if (fall > 0 && fall < 1) drawStar(fall);
			if (elapsed >= IMPACT) drawImpact(elapsed - IMPACT);
			frame = window.requestAnimationFrame(draw);
		};
		frame = window.requestAnimationFrame(draw);
		return () => window.cancelAnimationFrame(frame);
	}, []);

	return <canvas ref={canvasRef} aria-hidden width={WIDTH} height={HEIGHT} className="absolute left-[-16px] top-[-16px] max-w-none" />;
}
