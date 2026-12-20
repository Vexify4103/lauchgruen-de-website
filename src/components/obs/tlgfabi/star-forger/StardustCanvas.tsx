"use client";

import { useEffect, useRef, type ReactNode } from "react";
import { flare, starSprites, stamp, type StarSprites } from "@/components/obs/tlgfabi/star-forger/star-sprites";

const WIDTH = 300;
const HEIGHT = 260;
const CENTER_X = 150;
const CENTER_Y = 130;
const ORBIT_X = 108;
const ORBIT_Y = 36;
const TILT = -0.3;
const INNER = 0.62;
const OUTER = 1.34;
const DUST_COUNT = 260;
// Per heat 0 to 3: share of the dust that is there, its brightness, and how fast it falls in.
const AMOUNT = [0.28, 0.5, 0.75, 1];
const BRIGHTNESS = [0.4, 0.62, 0.82, 1];
const SPEED = [0.35, 0.5, 0.75, 1.5];
const OUT_BRIGHTNESS = 0.12;

type Dust = { radius: number; offset: number; lift: number; size: number; phase: number; share: number; sprite: keyof StarSprites };

/**
 * Stardust that spirals in towards the portrait, like the stardust Aurelion Sol collects. The far half is
 * painted behind `children`, the near half in front. Every win in a row (`heat`) adds dust; -1 dims it.
 */
export function StardustCanvas({ heat, children }: { heat: number; children: ReactNode }) {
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
		const sprites = starSprites();
		const dust: Dust[] = Array.from({ length: DUST_COUNT }, (_, index) => {
			const pick = Math.random();
			return {
				radius: INNER + Math.random() * (OUTER - INNER),
				// Two arms with some loose dust between them.
				offset: (index % 2) * Math.PI + (Math.random() + Math.random() - 1) * (index % 5 ? 0.75 : 2),
				lift: (Math.random() - 0.5) * 8,
				size: 2 + Math.random() * 5,
				phase: Math.random() * Math.PI * 2,
				share: (index + 0.5) / DUST_COUNT,
				sprite: pick < 0.45 ? "gold" : pick < 0.68 ? "jade" : pick < 0.86 ? "ember" : "white",
			};
		});
		const target = () => {
			const level = Math.max(0, heatRef.current);
			return { amount: AMOUNT[level], brightness: heatRef.current < 0 ? OUT_BRIGHTNESS : BRIGHTNESS[level], speed: SPEED[level], burn: level >= 3 ? 1 : 0 };
		};
		const state = target();
		let turn = Math.random() * Math.PI * 2;
		let time = 0;
		let last = performance.now();
		let frame = 0;
		const cosTilt = Math.cos(TILT);
		const sinTilt = Math.sin(TILT);

		const draw = (now: number) => {
			// The first frame can carry a timestamp from before this effect ran.
			const delta = Math.min(0.05, Math.max(0, (now - last) / 1000));
			last = now;
			time += delta;
			const ease = 1 - Math.exp(-delta * 2.2);
			const goal = target();
			state.amount += (goal.amount - state.amount) * ease;
			state.brightness += (goal.brightness - state.brightness) * ease;
			state.speed += (goal.speed - state.speed) * ease;
			state.burn += (goal.burn - state.burn) * ease;
			const { amount, brightness, speed, burn } = state;
			turn += speed * 0.9 * delta;

			for (const context of [back, front]) {
				context.clearRect(0, 0, WIDTH, HEIGHT);
				context.globalCompositeOperation = "lighter";
			}
			const pulse = 0.85 + Math.sin(time * 1.4) * 0.15;
			stamp(back, sprites.ember, CENTER_X - 14, CENTER_Y + 8, 244, brightness * 0.45 * pulse);
			stamp(back, sprites.jade, CENTER_X + 12, CENTER_Y - 10, 216, brightness * 0.45 * pulse * (1 - burn));
			stamp(back, sprites.gold, CENTER_X, CENTER_Y, 256, burn * 0.85 * pulse);

			for (const mote of dust) {
				mote.radius -= speed * 0.13 * delta * (1.5 - mote.radius * 0.4);
				if (mote.radius < INNER) mote.radius = OUTER;
				if (mote.share > amount) continue;
				const angle = turn + mote.offset - Math.log(mote.radius) * 3.4;
				const depth = Math.sin(angle);
				const flatX = Math.cos(angle) * ORBIT_X * mote.radius;
				const flatY = (depth * ORBIT_Y + mote.lift) * mote.radius;
				const x = CENTER_X + flatX * cosTilt - flatY * sinTilt;
				const y = CENTER_Y + flatX * sinTilt + flatY * cosTilt;
				const edge = Math.min(1, (mote.radius - INNER) / 0.12, (OUTER - mote.radius) / 0.2);
				const twinkle = 0.65 + Math.sin(time * 2.6 + mote.phase) * 0.35;
				const alpha = brightness * twinkle * edge * (0.75 + depth * 0.25);
				const context = depth > 0 ? front : back;
				stamp(context, sprites[mote.sprite], x, y, mote.size * (1 + depth * 0.25) * (1 + burn * 0.45), alpha);
				if (mote.size > 6.4) flare(context, x, y, mote.size * (0.9 + burn * 0.5), alpha);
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
