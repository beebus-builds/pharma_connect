/**
 * Nepalese visual motifs, drawn once as primitives so every page reuses them.
 *
 * - `NepalLogo` — the double-pennant silhouette of the national flag (unique
 *   in the world: the only non-rectangular flag) carrying a white medical
 *   cross, crescent and sun. Brand red/blue are fixed hex, not theme tokens,
 *   so the mark reads identically on the light canvas and in dark mode.
 * - `HimalayaSkyline` — layered ranges with Machhapuchhre's fishtail twin
 *   summit, snow caps, a saffron sun and gurans-dotted front hills. Layers
 *   use the `--nepal-blue` / `--pine` / `--gurans` tokens, so the same SVG
 *   re-themes with `.dark`.
 * - `DhakaBand` / `PrayerFlagStrip` — thin woven bands (see globals.css).
 *   The dhaka stripes echo a dhaka-topi band; the five prayer-flag colours
 *   (blue, white, red, green, yellow) are the lungta sequence.
 * - `RhododendronSprig` — lali gurans, the national flower, as a small
 *   sprig for ledger/section corners.
 *
 * All of these are decoration: `aria-hidden` everywhere, `pointer-events-none`
 * where they sit behind content.
 */

export function NepalLogo({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 48 48" className={className} aria-hidden="true" focusable="false">
      {/* Flag-blue border of the double pennant. */}
      <path d="M10 6 H38 L32 16 L40 26 H10 Z" fill="#003893" />
      {/* Crimson field. */}
      <path d="M13.5 9.5 H34.5 L30.5 16 L36 22.5 H13.5 Z" fill="#C8102E" />
      {/* Crescent (cut from the crimson with an offset disc). */}
      <circle cx="21" cy="10.9" r="1.7" fill="#FFFFFF" />
      <circle cx="21.8" cy="10.3" r="1.4" fill="#C8102E" />
      {/* Medical cross. */}
      <path d="M19.6 12.4 H22.4 V14.6 H24.6 V17.4 H22.4 V19.6 H19.6 V17.4 H17.4 V14.6 H19.6 Z" fill="#FFFFFF" />
      {/* Sun. */}
      <circle cx="21" cy="20.8" r="1.4" fill="#FFFFFF" />
    </svg>
  );
}

export function DhakaBand({ className = "h-2" }: { className?: string }) {
  return <div aria-hidden="true" className={`dhaka-band pointer-events-none ${className}`} />;
}

export function PrayerFlagStrip({ className = "h-1.5" }: { className?: string }) {
  return <div aria-hidden="true" className={`prayer-flag-strip pointer-events-none ${className}`} />;
}

export function HimalayaSkyline({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 1440 220"
      preserveAspectRatio="none"
      aria-hidden="true"
      focusable="false"
      className={className}
    >
      {/* Saffron sun over the range. */}
      <circle cx="196" cy="54" r="34" fill="rgb(var(--saffron) / 0.16)" />
      <circle cx="196" cy="54" r="21" fill="rgb(var(--saffron) / 0.75)" />

      {/* Distant range. */}
      <path
        d="M0 220 V132 L110 96 L210 122 L315 78 L420 114 L530 70 L640 108 L750 82 L860 118 L970 74 L1080 112 L1190 86 L1300 116 L1440 92 V220 Z"
        fill="rgb(var(--nepal-blue) / 0.16)"
      />
      {/* Main range — note the twin summit of Machhapuchhre at x≈520–565. */}
      <path
        d="M0 220 V156 L90 124 L170 148 L250 98 L330 138 L410 84 L468 118 L520 56 L545 80 L567 52 L602 88 L642 72 L722 122 L812 94 L902 134 L982 88 L1062 128 L1152 98 L1242 138 L1332 108 L1440 142 V220 Z"
        fill="rgb(var(--nepal-blue) / 0.34)"
      />
      {/* Snow caps on the named peaks. */}
      <path
        d="M508 68 L520 56 L534 68 L527 74 L520 68 L513 75 Z M554 64 L567 52 L580 65 L572 70 L565 64 L559 71 Z M396 95 L410 84 L424 96 L416 101 L409 95 L402 102 Z M968 99 L982 88 L996 100 L988 105 L981 99 L974 106 Z"
        fill="rgb(255 255 255 / 0.85)"
      />
      {/* Front hills (the Mahabharat / Siwalik foothills). */}
      <path
        d="M0 220 V188 Q240 152 480 180 T960 172 T1440 184 V220 Z"
        fill="rgb(var(--pine) / 0.38)"
      />
      {/* Lali gurans blooming on the front hill. */}
      <g fill="rgb(var(--gurans) / 0.8)">
        <circle cx="318" cy="196" r="4" />
        <circle cx="332" cy="201" r="3" />
        <circle cx="306" cy="203" r="2.6" />
        <circle cx="1086" cy="192" r="4" />
        <circle cx="1100" cy="198" r="3" />
        <circle cx="1248" cy="199" r="3.4" />
        <circle cx="1261" cy="205" r="2.4" />
        <circle cx="702" cy="201" r="3.2" />
      </g>
    </svg>
  );
}

export function RhododendronSprig({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 72 44" aria-hidden="true" focusable="false" className={className}>
      {/* Leaves. */}
      <path d="M8 38 Q22 30 34 36 Q20 44 8 38Z" fill="rgb(var(--pine) / 0.65)" />
      <path d="M40 40 Q54 32 66 38 Q52 46 40 40Z" fill="rgb(var(--pine) / 0.5)" />
      {/* Three gurans blooms: five petals around a darker heart. */}
      {[
        { cx: 24, cy: 22, r: 9 },
        { cx: 44, cy: 14, r: 7 },
        { cx: 52, cy: 28, r: 6 },
      ].map(({ cx, cy, r }) => (
        <g key={`${cx}-${cy}`}>
          {[0, 72, 144, 216, 288].map((deg) => {
            const rad = (deg * Math.PI) / 180;
            return (
              <circle
                key={deg}
                cx={cx + Math.cos(rad) * r * 0.55}
                cy={cy + Math.sin(rad) * r * 0.55}
                r={r * 0.52}
                fill="rgb(var(--gurans) / 0.85)"
              />
            );
          })}
          <circle cx={cx} cy={cy} r={r * 0.3} fill="rgb(var(--saffron) / 0.9)" />
        </g>
      ))}
    </svg>
  );
}
