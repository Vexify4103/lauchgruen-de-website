"use client";

import { useEffect, useRef } from "react";
import { flare, starSprites, stamp, type StarSprites } from "@/components/obs/tlgfabi/star-forger/star-sprites";

const WIDTH = 532;
const HEIGHT = 212;
const MAX_MOTES = 420;

type Effect = "comet" | "starfall";
type Sprite = keyof StarSprites;
type Comet = { x: number; y: number; endX: number; endY: number; start: number; duration: number; size: number; sprite: Sprite };
type Mote = { x: number; y: number; vx: number; vy: number; age: number; life: number; size: number; sprite: Sprite };

function cometFlight(): Comet[] {
	return [
		{ x: -60, y: 22, endX: 620, endY: 168, start: 0.1, duration: 0.95, size: 1, sprite: "gold" },
		{ x: -40, y: -20, endX: 560, endY: 92, start: 0.45, duration: 1.05, size: 0.45, sprite: "jade" },
		{ x: -80, y: 110, endX: 520, endY: 238, start: 0.65, duration: 0.95, size: 0.4, sprite: "ember" },
	];
}

function starfall(): Comet[] {
	const colors: Sprite[] = ["gold", "jade", "ember"];
	return Array.from({ length: 28 }, (_, index) => {
		const x = 130 + Math.random() * 560;
		return {
			x,
			y: -40,
			endX: x - 210,
			endY: HEIGHT + 60,
			start: index * 0.08 + Math.random() * 0.12,
			duration: 0.55 + Math.random() * 0.35,
			// The last one is the big one.
			size: index === 27 ? 1.15 : 0.35 + Math.random() * 0.5,
			sprite: colors[index % colors.length],
		};
	});
}

/** One-time sky effect on the panel: comets after a win or a starfall on promotion. */
export function SkyCanvas({ effect }: { effect: Effect }) {
	const canvasRef = useRef<HTMLCanvasElement>(null);

	useEffect(() => {
		const context = canvasRef.current?.getContext("2d");
		if (!context) return;
		const sprites = starSprites();
		const comets = effect === "comet" ? cometFlight() : starfall();
		const end = Math.max(...comets.map((comet) => comet.start + comet.duration));
		let motes: Mote[] = [];
		let elapsed = 0;
		let last = performance.now();
		let frame = 0;

		const drawComets = (delta: number) => {
			for (const comet of comets) {
				const progress = (elapsed - comet.start) / comet.duration;
				if (progress < 0 || progress > 1) continue;
				const x = comet.x + (comet.endX - comet.x) * progress;
				const y = comet.y + (comet.endY - comet.y) * progress;
				const length = Math.hypot(comet.endX - comet.x, comet.endY - comet.y);
				const stepX = (comet.endX - comet.x) / length;
				const stepY = (comet.endY - comet.y) / length;
				for (let step = 26; step > 0; step -= 1) {
					const fade = 1 - step / 27;
					const behind = step * 9 * comet.size;
					stamp(context, sprites[comet.sprite], x - stepX * behind, y - stepY * behind, (10 + fade * 46) * comet.size, fade * fade * 0.85);
				}
				stamp(context, sprites[comet.sprite], x, y, 96 * comet.size, 0.9);
				stamp(context, sprites.white, x, y, 42 * comet.size, 1);
				flare(context, x, y, 34 * comet.size, 0.95);
				const count = Math.floor(190 * comet.size * delta + Math.random());
				for (let made = 0; made < count && motes.length < MAX_MOTES; made += 1) {
					motes.push({
						x: x - stepX * Math.random() * 40,
						y: y - stepY * Math.random() * 40 + (Math.random() - 0.5) * 22 * comet.size,
						vx: stepX * (20 + Math.random() * 60),
						vy: 8 + Math.random() * 34,
						age: 0,
						life: 0.7 + Math.random() * 1.3,
						size: 2 + Math.random() * 6,
						sprite: Math.random() < 0.3 ? "white" : Math.random() < 0.4 ? "gold" : comet.sprite,
					});
				}
			}
			motes = motes.filter((mote) => {
				mote.age += delta;
				const progress = mote.age / mote.life;
				if (progress >= 1) return false;
				mote.x += mote.vx * (1 - progress) * delta;
				mote.y += mote.vy * delta;
				stamp(context, sprites[mote.sprite], mote.x, mote.y, mote.size, (1 - progress) * (0.6 + Math.sin(mote.age * 14) * 0.4));
				return true;
			});
		};

		const draw = (now: number) => {
			// The first frame can carry a timestamp from before this effect ran.
			const delta = Math.min(0.05, Math.max(0, (now - last) / 1000));
			last = now;
			elapsed += delta;
			context.clearRect(0, 0, WIDTH, HEIGHT);
			if (elapsed > end && !motes.length) return;
			context.globalCompositeOperation = "lighter";
			drawComets(delta);
			frame = window.requestAnimationFrame(draw);
		};
		frame = window.requestAnimationFrame(draw);
		return () => window.cancelAnimationFrame(frame);
	}, [effect]);

	return <canvas ref={canvasRef} aria-hidden width={WIDTH} height={HEIGHT} className="absolute left-0 top-0" />;
}
