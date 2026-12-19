import { Encode_Sans_Semi_Condensed, Marcellus } from "next/font/google";

/** Carved Roman capitals for the name and big words, a calm narrow sans for the numbers. */
export const carved = Marcellus({ weight: "400", subsets: ["latin"], preload: false, display: "block" });
export const sans = Encode_Sans_Semi_Condensed({ weight: ["500", "600", "700"], subsets: ["latin"], preload: false, display: "block" });
