import { Barlow_Semi_Condensed, Shippori_Mincho } from "next/font/google";

/** Thin Japanese serif for the name and kanji, narrow sans for the numbers. */
export const mincho = Shippori_Mincho({ weight: ["500", "600"], subsets: ["latin"], preload: false, display: "block" });
export const narrow = Barlow_Semi_Condensed({ weight: ["500", "600", "700"], subsets: ["latin"], preload: false, display: "block" });
