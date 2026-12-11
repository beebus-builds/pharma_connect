import { mkdir, writeFile } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import sharp from "sharp";

const here = dirname(fileURLToPath(import.meta.url));
const root = resolve(here, "..");
const outDir = resolve(root, "public/icons");

/**
 * App icon: the flag-blue field carrying the crimson double pennant of the
 * national flag with a white medical cross — the same mark as
 * components/nepal/NepalMotifs.tsx (`NepalLogo`) and public/icon.svg.
 * The blue border of the pennant merges into the blue field on purpose;
 * the crimson field is what reads at 32px.
 */
const pennant = `
  <path d="M14 14 H50 L42 32 L54 50 H14 Z" fill="#C8102E"/>
  <path d="M24.75 26 H29.25 V29.75 H33 V34.25 H29.25 V38 H24.75 V34.25 H21 V29.75 H24.75 Z" fill="#FFFFFF"/>
  <circle cx="27" cy="22.5" r="2" fill="#FFFFFF"/>`;

const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64" width="512" height="512">
  <rect width="64" height="64" rx="14" fill="#003893"/>
  ${pennant}
</svg>`;

/** Maskable icons need the logo inside the safe zone (80% of the canvas). */
const maskableSvg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64" width="512" height="512">
  <rect width="64" height="64" fill="#003893"/>
  <g transform="translate(32 32) scale(0.72) translate(-32 -32)">
    ${pennant}
  </g>
</svg>`;

const targets = [
  { file: "icon-192.png", source: svg, size: 192 },
  { file: "icon-512.png", source: svg, size: 512 },
  { file: "maskable-512.png", source: maskableSvg, size: 512 },
  { file: "apple-touch-icon.png", source: maskableSvg, size: 180 },
  { file: "favicon-32.png", source: svg, size: 32 },
];

await mkdir(outDir, { recursive: true });

for (const { file, source, size } of targets) {
  const buffer = await sharp(Buffer.from(source)).resize(size, size).png({ compressionLevel: 9 }).toBuffer();
  await writeFile(resolve(outDir, file), buffer);
  console.log(`wrote public/icons/${file} (${size}x${size}, ${buffer.length} bytes)`);
}
