import { Cinzel, Rajdhani } from "next/font/google";

/** Engraved Piltover lettering for names, narrow technical type for numbers. */
export const engraved = Cinzel({ weight: "variable", subsets: ["latin"], preload: false, display: "block" });
export const technical = Rajdhani({ weight: ["500", "600", "700"], subsets: ["latin"], preload: false, display: "block" });
