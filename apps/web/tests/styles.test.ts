// @vitest-environment node
// (no DOM needed; under node, import.meta.url is a file URL)
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { expect, test } from 'vitest';

// Read from disk: Vitest does not load CSS, `?raw` included.
const css = readFileSync(fileURLToPath(new URL('../src/styles.css', import.meta.url)), 'utf8');

type Rgb = [number, number, number];

/** A `--color-<name>: oklch(L C h)` token from styles.css, as sRGB 0–1 (clipped). */
function token(name: string): Rgb {
  const match = css.match(new RegExp(`--color-${name}:\\s*oklch\\(([\\d.]+) ([\\d.]+) ([\\d.]+)\\)`));
  if (!match) throw new Error(`no oklch token --color-${name}`);
  const [L, C, h] = match.slice(1).map(Number) as Rgb;
  const a = C * Math.cos((h * Math.PI) / 180);
  const b = C * Math.sin((h * Math.PI) / 180);
  const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3;
  const m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3;
  const s = (L - 0.0894841775 * a - 1.291485548 * b) ** 3;
  const linear = [
    4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s,
    -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s,
    -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s,
  ];
  return linear.map((v) => Math.min(1, Math.max(0, v))).map((v) => (v <= 0.0031308 ? 12.92 * v : 1.055 * v ** (1 / 2.4) - 0.055)) as Rgb;
}

const luminance = (color: Rgb) => {
  const [r, g, b] = color.map((v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)) as Rgb;
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
/** WCAG 2 contrast ratio. */
const contrast = (x: Rgb, y: Rgb) => {
  const [hi, lo] = [luminance(x), luminance(y)].sort((p, q) => q - p) as [number, number];
  return (hi + 0.05) / (lo + 0.05);
};
/** `color` at `alpha` over `background` (Tailwind's `/5`, `/10`). */
const over = (color: Rgb, alpha: number, background: Rgb) => color.map((v, i) => alpha * v + (1 - alpha) * background[i]!) as Rgb;

const background = token('background');
const muted = token('muted');

test('destructive text (Alert in a card and on the page, badge) and white on destructive reach 4.5:1', () => {
  const destructive = token('destructive');
  expect(contrast(destructive, over(destructive, 0.05, background))).toBeGreaterThanOrEqual(4.5);
  expect(contrast(destructive, over(destructive, 0.05, muted))).toBeGreaterThanOrEqual(4.5);
  expect(contrast(destructive, over(destructive, 0.1, background))).toBeGreaterThanOrEqual(4.5);
  expect(contrast([1, 1, 1], destructive)).toBeGreaterThanOrEqual(4.5);
});

test('input, select and outline button borders reach 3:1 against white and the page', () => {
  expect(contrast(token('input'), background)).toBeGreaterThanOrEqual(3);
  expect(contrast(token('input'), muted)).toBeGreaterThanOrEqual(3);
});
