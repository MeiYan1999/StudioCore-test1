import {
  Be_Vietnam_Pro,
  Cormorant_Garamond,
  DM_Sans,
  Noto_Serif,
  Playfair_Display,
} from "next/font/google";
import type { WebsiteFontName } from "./styles";

const beVietnamPro = Be_Vietnam_Pro({
  weight: ["400", "500", "600", "700"],
  subsets: ["latin", "vietnamese"],
  variable: "--font-be-vietnam-pro",
  display: "swap",
});

const cormorantGaramond = Cormorant_Garamond({
  weight: ["400", "500", "600", "700"],
  subsets: ["latin", "vietnamese"],
  variable: "--font-cormorant-garamond",
  display: "swap",
});

const dmSans = DM_Sans({
  subsets: ["latin", "latin-ext"],
  variable: "--font-dm-sans",
  display: "swap",
});

const notoSerif = Noto_Serif({
  subsets: ["latin", "vietnamese"],
  variable: "--font-noto-serif",
  display: "swap",
});

const playfairDisplay = Playfair_Display({
  subsets: ["latin", "vietnamese"],
  variable: "--font-playfair-display",
  display: "swap",
});

export const websiteFontVariables = [
  beVietnamPro.variable,
  cormorantGaramond.variable,
  dmSans.variable,
  notoSerif.variable,
  playfairDisplay.variable,
].join(" ");

const fontCssVariables: Record<WebsiteFontName, string> = {
  "Be Vietnam Pro": "var(--font-be-vietnam-pro), sans-serif",
  "Cormorant Garamond": "var(--font-cormorant-garamond), serif",
  "DM Sans": "var(--font-dm-sans), sans-serif",
  "Noto Serif": "var(--font-noto-serif), serif",
  "Playfair Display": "var(--font-playfair-display), serif",
};

export function websiteFontFamily(font: WebsiteFontName): string {
  return fontCssVariables[font];
}
