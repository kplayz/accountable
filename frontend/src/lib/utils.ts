import { type ClassValue, clsx } from "clsx";
import { extendTailwindMerge } from "tailwind-merge";

// The theme's own sizes, corners and shadows (styles/index.css). Without these, tailwind-merge
// reads `text-small` as a color, and a later `text-ink-muted` would drop the font size.
const twMerge = extendTailwindMerge({
  extend: {
    theme: {
      text: ["title", "section", "body", "small"],
      radius: ["control", "heading", "panel"],
      shadow: ["card", "lifted", "pop"],
    },
  },
});

/** Joins class names, letting later Tailwind classes win over earlier ones. */
export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}
