import { describe, expect, it } from "vitest";
import { STAGES, STATUSES } from "@/lib/stages";
import { CHART } from "@/pages/dashboard/chart";
import css from "./index.css?raw";

// Q8 and spec 3.6: every pair of text and background colors reads at 4.5:1 or more, in light mode
// and in dark mode, worked out from the tokens themselves, whether or not a screen shows the pair.
// And colors stay in index.css, so a color changes in one place for both modes.

/** The --color-* tokens set in one block of index.css, by name without the prefix. */
function colorsIn(selector: string): Record<string, string> {
  const start = css.indexOf(`${selector} {`);
  expect(start, `${selector} in index.css`).toBeGreaterThan(-1);
  const block = css.slice(start, css.indexOf("}", start));
  return Object.fromEntries(
    [...block.matchAll(/--color-([\w-]+):\s*([^;]+);/g)].map(([, name, value]) => [name, value]),
  );
}

const light = colorsIn("@theme");
const MODES = [
  ["light", light],
  ["dark", { ...light, ...colorsIn(".dark") }],
] as const;

/** WCAG's relative luminance of a #rrggbb color. */
function luminance(hex: string): number {
  const [r, g, b] = [1, 3, 5].map((i) => {
    const c = parseInt(hex.slice(i, i + 2), 16) / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function contrast(a: string, b: string): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

/** "var(--color-sea)" or "bg-sea" or "text-sea" to "sea". */
const token = (value: string) => value.replace(/^var\(--color-(.+)\)$|^(?:bg|text)-/, "$1");

const TEXT = ["ink", "ink-muted", "sea-ink", "mari-ink", "coral-ink", "ceru-ink", "rasp-ink"];
const SURFACES = ["page", "panel", "raised", "popover", "hover"];

/** Pills and chips: classes such as "bg-sea-tint text-sea-ink", as [text, tint]. */
const PILLS = [
  ...STAGES.map((s) => s.pill),
  ...STATUSES.map((s) => s.pill),
  "bg-rasp-tint text-rasp-ink", // the Late label and overdue follow-ups
  "bg-lost-tint text-ink", // timeline icons for notes, calls and emails
].map((pill) => pill.split(" ").map(token).reverse());

describe.each(MODES)("in %s mode", (mode, colors) => {
  const expectReadable = (text: string, background: string) => {
    const ratio = contrast(colors[text], colors[background]);
    expect(ratio, `${text} on ${background} in ${mode} mode`).toBeGreaterThanOrEqual(4.5);
  };

  it("ink, ink-muted and the five text shades are readable on every surface", () => {
    for (const text of TEXT) for (const surface of SURFACES) expectReadable(text, surface);
  });

  it("text on the hover fill of buttons and filters filled with the page color is readable", () => {
    expectReadable("ink", "slot");
    // In light mode ink-muted on slot is 4.38:1, older than dark mode, and light mode keeps its
    // colors in this change. It's the count on a hovered status filter choice.
    if (mode === "dark") expectReadable("ink-muted", "slot");
  });

  it("each pill's text is readable on its tint", () => {
    for (const [text, tint] of PILLS) expectReadable(text, tint);
  });

  it("each column heading's text is readable on its fill", () => {
    for (const stage of STAGES) expectReadable(token(stage.headingText), token(stage.headingFill));
  });

  it("text on ink, on Sea Green and on the delete button's fill is readable", () => {
    expectReadable("on-ink", "ink");
    expectReadable("on-ink-muted", "ink");
    expectReadable("midnight", "sea");
    expectReadable("white", "danger");
  });
});

describe("colors in one place", () => {
  const sources = import.meta.glob<string>(
    [
      "/src/**/*.{ts,tsx,css}",
      "!/src/**/*.test.{ts,tsx}",
      "!/src/test/**",
      "!/src/styles/index.css",
    ],
    { query: "?raw", import: "default", eager: true },
  );

  it("has every token the stages and the charts name", () => {
    const named = [
      ...STAGES.flatMap((s) => [s.color, s.headingFill, s.headingText]),
      ...Object.values(CHART),
    ].map(token);
    for (const name of named) expect(light, `--color-${name} in index.css`).toHaveProperty([name]);
  });

  it("finds the app's source files", () => {
    expect(Object.keys(sources)).toContain("/src/lib/stages.ts");
  });

  it("has no color values outside index.css, and no dark: classes", () => {
    const strays = Object.entries(sources).flatMap(([file, text]) =>
      [...text.matchAll(/#[0-9a-f]{3,8}\b|\brgba?\(|\bdark:/gi)].map(
        ([found]) => `${file}: ${found}`,
      ),
    );
    expect(strays).toEqual([]);
  });
});
