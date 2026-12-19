"use client";

import { useEffect, useRef, type ReactNode } from "react";
import { flare, makeStarSprites, stamp, type StarSprites } from "@/components/obs/tlgfabi/star-forger/star-sprites";

const WIDTH = 300;
const HEIGHT = 260;
const CENTER_X = 150;
const CENTER_Y = 130;
const ORBIT_X = 110;
const ORBIT_Y = 33;
const TILT = -0.3;
const STAR_COUNT = 3;
const DUST_COUNT = 170;
// Per heat 0 to 3: orbit speed (radians per second) and dust brightness.
const SPEED = [0.45, 0.6, 0.8, 1.75];
const DUST_ALPHA = [0.4, 0.55, 0.72, 1];
const OUT_DUST_ALPHA = 0.1;

type Dust = { angle: number; radius: number; lift: number; size: number; phase: number; sprite: keyof StarSprites };

/**
 * A tilted disc of stardust with three stars around the portrait. The far half is painted on the
 * canvas behind `children`, the near half in front. `heat` says how many stars burn; -1 puts all out.
 */
export function OrbitCanvas({ heat, children }: { heat: number; children: ReactNode }) {
	const backRef = useRef<HTMLCanvasElement>(null);
	const frontRef = useRef<HTMLCanvasElement>(null);
	const heatRef = useRef(heat);

	useEffect(() => {
		heatRef.current = heat;
	}, [heat]);

	useEffect(() => {
		const back = backRef.current?.getContext("2d");
		const front = frontRef.current?.getContext("2d");
		if (!back || !front) return;
		const sprites = makeStarSprites();
		const dust: Dust[] = Array.from({ length: DUST_COUNT }, () => {
			const pick = Math.random();
			return {
				angle: Math.random() * Math.PI * 2,
				// Dense near the star orbit, thin towards the inner and outer edge.
				radius: 0.98 + (Math.random() + Math.random() - 1) * 0.3,
				lift: (Math.random() - 0.5) * 7,
				size: 2.2 + Math.random() * 4.6,
				phase: Math.random() * Math.PI * 2,
				sprite: pick < 0.45 ? "gold" : pick < 0.65 ? "jade" : pick < 0.85 ? "ember" : "white",
			};
		});
		const dustTarget = (level: number) => (level < 0 ? OUT_DUST_ALPHA : DUST_ALPHA[level]);
		const lit = Array.from({ length: STAR_COUNT }, (_, index) => (index < heatRef.current ? 1 : 0));
		let nova = heatRef.current >= 3 ? 1 : 0;
		let dustAlpha = dustTarget(heatRef.current);
		let speed = SPEED[Math.max(0, heatRef.current)];
		let turn = Math.random() * Math.PI * 2;
		let time = 0;
		let last = performance.now();
		let frame = 0;

		const cosTilt = Math.cos(TILT);
		const sinTilt = Math.sin(TILT);
		const place = (angle: number, radius: number, lift = 0) => {
			const x = Math.cos(angle) * ORBIT_X * radius;
			const y = Math.sin(angle) * ORBIT_Y * radius + lift;
			return { x: CENTER_X + x * cosTilt - y * sinTilt, y: CENTER_Y + x * sinTilt + y * cosTilt, depth: Math.sin(angle) };
		};
		const layer = (depth: number) => (depth > 0 ? front : back);

		const draw = (now: number) => {
			// The first frame can carry a timestamp from before this effect ran.
			const delta = Math.min(0.05, Math.max(0, (now - last) / 1000));
			last = now;
			time += delta;
			const level = heatRef.current;
			const ease = 1 - Math.exp(-delta * 2.2);
			speed += (SPEED[Math.max(0, level)] - speed) * ease;
			dustAlpha += (dustTarget(level) - dustAlpha) * ease;
			nova += ((level >= 3 ? 1 : 0) - nova) * ease;
			turn += speed * delta;

			for (const context of [back, front]) {
				context.clearRect(0, 0, WIDTH, HEIGHT);
				context.globalCompositeOperation = "lighter";
			}
			const pulse = 0.85 + Math.sin(time * 1.4) * 0.15;
			stamp(back, sprites.ember, CENTER_X - 14, CENTER_Y + 8, 244, dustAlpha * 0.45 * pulse * (1 - nova));
			stamp(back, sprites.jade, CENTER_X + 12, CENTER_Y - 10, 216, dustAlpha * 0.5 * pulse * (1 - nova * 0.75));
			stamp(back, sprites.gold, CENTER_X, CENTER_Y, 240, nova * 0.6 * pulse);

			for (const mote of dust) {
				// Inner dust runs faster, like a real disc.
				mote.angle += (speed * 0.55 * delta) / Math.pow(mote.radius, 1.5);
				const { x, y, depth } = place(mote.angle, mote.radius, mote.lift);
				const twinkle = 0.55 + Math.sin(time * 2.6 + mote.phase) * 0.45;
				stamp(layer(depth), sprites[mote.sprite], x, y, mote.size * (1 + depth * 0.25) * (1 + nova * 0.5), dustAlpha * twinkle * (0.72 + depth * 0.28));
			}

			for (let index = 0; index < STAR_COUNT; index += 1) {
				lit[index] += ((index < level ? 1 : 0) - lit[index]) * ease;
				const burn = lit[index];
				const angle = turn + (index / STAR_COUNT) * Math.PI * 2;
				const head = place(angle, 1);
				const scale = 0.9 + head.depth * 0.2;
				const context = layer(head.depth);
				const steps = Math.round(burn * (16 + nova * 12));
				for (let step = steps; step > 0; step -= 1) {
					const fade = 1 - step / (steps + 1);
					const tail = place(angle - step * 0.055, 1);
					stamp(layer(tail.depth), nova > 0.5 ? sprites.gold : sprites.jade, tail.x, tail.y, (5 + fade * 13) * scale, fade * fade * 0.55 * burn);
				}
				// A dark star stays visible as a small cold dot, so the goal of three is clear.
				stamp(context, sprites.dim, head.x, head.y, 15 * scale, (1 - burn) * 0.95);
				stamp(context, sprites.dim, head.x, head.y, 6 * scale, 1 - burn);
				stamp(context, sprites.jade, head.x, head.y, (44 + nova * 10) * scale, burn * (1 - nova * 0.6));
				stamp(context, sprites.gold, head.x, head.y, 52 * scale, burn * nova);
				stamp(context, sprites.white, head.x, head.y, 20 * scale, burn);
				flare(context, head.x, head.y, (12 + nova * 6 + Math.sin(time * 5 + index * 2) * 1.8) * scale, burn);
			}
			frame = window.requestAnimationFrame(draw);
		};
		frame = window.requestAnimationFrame(draw);
		return () => window.cancelAnimationFrame(frame);
	}, []);

	return (
		<>
			<canvas ref={backRef} aria-hidden width={WIDTH} height={HEIGHT} className="absolute left-[-42px] top-[-19px] max-w-none" />
			{children}
			<canvas ref={frontRef} aria-hidden width={WIDTH} height={HEIGHT} className="absolute left-[-42px] top-[-19px] max-w-none" />
		</>
	);
}
