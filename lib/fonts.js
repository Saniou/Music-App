// Self-hosted by next/font: preloaded with the page, no render-blocking request to Google.
// Only the weights the UI uses (font-medium/semibold/bold; the script logo is bold), latin only: every
// subset listed is preloaded on each page; other scripts fall back to the system font.
import { Dancing_Script, Poppins } from "next/font/google";

export const poppins = Poppins({ subsets: ["latin"], weight: ["400", "500", "600", "700"] });
export const script = Dancing_Script({ subsets: ["latin"], weight: ["700"] });
