/**
 * 3D pharmacy marker artwork (pure string builders — no Leaflet, no DOM).
 *
 * Each pharmacy is drawn as a small isometric shopfront: a lokta-white front
 * wall, a shaded side wall, a green roof slab and an amber awning over
 * the door. The shop sign carries the stock state — green in stock, saffron
 * low, grey out — a tiny flag-blue pennant flies on verified counters, and
 * the active pharmacy stands taller. Out-of-stock buildings are desaturated
 * so the map reads at a glance before anyone opens a popup.
 *
 * Only enums/booleans reach this markup (never names or addresses), so the
 * templates stay injection-safe.
 */

import { viberUrl, whatsappUrl } from "@/lib/contact";
import type { NearbyPharmacyDTO, StockStatus } from "@/types";

/** Shop-sign colour per stock state; also used by the map legend. */
export const STATUS_SIGN: Record<StockStatus, string> = {
  "in-stock": "#178A50",
  "low-stock": "#E8930C",
  "out-of-stock": "#9A938B",
};

interface BuildingPalette {
  front: string;
  side: string;
  roof: string;
  window: string;
  door: string;
  awning: string;
}

const LIVE_PALETTE: BuildingPalette = {
  front: "#FFFBF0",
  side: "#EBDCBE",
  roof: "#175E4C",
  window: "#2F4E68",
  door: "#7A5C3E",
  awning: "#F2A007",
};

const MUTED_PALETTE: BuildingPalette = {
  front: "#EFEAE1",
  side: "#DCD5C6",
  roof: "#8B8578",
  window: "#7C766A",
  door: "#6E6252",
  awning: "#B4AC9C",
};

/**
 * HTML for a DOM map marker: drop-in wrapper + ground pulse when active +
 * the building + an optional distance · quantity pill under the shadow
 * (shown for the nearest few pharmacies and always for the active one).
 */
export function pharmacyMarkerHtml(
  status: StockStatus,
  verified: boolean,
  active: boolean,
  delayBucket: number,
  label?: string
): string {
  return `
    <div class="pc-building-drop" style="position:relative;width:100%;height:100%;animation-delay:${delayBucket * 70}ms">
      ${active ? '<div style="position:absolute;left:calc(50% - 19px);bottom:4px;width:38px;height:38px;border-radius:9999px;background:rgb(23 138 80 / 0.28);animation:pcPing 2s cubic-bezier(0,0,0.2,1) infinite"></div>' : ""}
      <div class="pc-building">${pharmacyBuildingSvg(status, verified, active)}</div>
      ${label ? `<div style="position:absolute;left:50%;bottom:-5px;transform:translateX(-50%);white-space:nowrap" class="rounded-full border border-line bg-surface px-1.5 py-px text-[10px] font-semibold tabular text-fg shadow-sm">${escapeHtml(label)}</div>` : ""}
    </div>`;
}

export interface PharmacyFootprintFeature {
  type: "Feature";
  geometry: { type: "Polygon"; coordinates: number[][][] };
  properties: { id: string; color: string; height: number };
}

export interface PharmacyFootprintCollection {
  type: "FeatureCollection";
  features: PharmacyFootprintFeature[];
}

// Stylised tower heights (metres): exaggerated like the city extrusion so
// pharmacies stay readable at neighbourhood zooms, not just street level.
const FOOTPRINT_HEIGHT: Record<StockStatus, number> = {
  "in-stock": 26,
  "low-stock": 18,
  "out-of-stock": 10,
};

const FOOTPRINT_COLOR: Record<StockStatus, string> = {
  "in-stock": "#175E4C",
  "low-stock": "#E8930C",
  "out-of-stock": "#8B8578",
};

/**
 * A pharmacy as a real extruded volume on the 3D map: a ~25 m square
 * footprint centred on its pin, height by stock (verified counters stand a
 * little taller; the active pharmacy rises well above its neighbours).
 * This is what keeps pharmacies visibly 3D even where OSM has no building
 * mapped at that spot.
 */
export function pharmacyFootprint(
  pharmacy: NearbyPharmacyDTO,
  active: boolean
): PharmacyFootprintFeature {
  const halfLat = 0.00011; // ≈ 12 m
  const halfLng = halfLat / Math.max(Math.cos((pharmacy.latitude * Math.PI) / 180), 0.35);
  const { latitude: lat, longitude: lng } = pharmacy;
  const base = FOOTPRINT_HEIGHT[pharmacy.stockStatus] + (pharmacy.verified ? 6 : 0);
  return {
    type: "Feature",
    geometry: {
      type: "Polygon",
      coordinates: [
        [
          [lng - halfLng, lat - halfLat],
          [lng + halfLng, lat - halfLat],
          [lng + halfLng, lat + halfLat],
          [lng - halfLng, lat + halfLat],
          [lng - halfLng, lat - halfLat],
        ],
      ],
    },
    properties: {
      id: pharmacy.id,
      color: FOOTPRINT_COLOR[pharmacy.stockStatus],
      height: active ? base * 1.5 + 8 : base,
    },
  };
}

export function pharmacyFeatures(
  pharmacies: NearbyPharmacyDTO[],
  activeId: string | null
): PharmacyFootprintCollection {
  return {
    type: "FeatureCollection",
    features: pharmacies.map((p) => pharmacyFootprint(p, p.id === activeId)),
  };
}

export function escapeHtml(value: string): string {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

const STOCK_CHIP: Record<StockStatus, string> = {
  "in-stock": "bg-emerald-50 text-emerald-700 ring-emerald-600/20 dark:bg-emerald-500/10 dark:text-emerald-300",
  "low-stock": "bg-amber-50 text-amber-700 ring-amber-600/20 dark:bg-amber-500/10 dark:text-amber-300",
  "out-of-stock": "bg-red-50 text-red-700 ring-red-600/20 dark:bg-red-500/10 dark:text-red-300",
};

export interface PharmacyPopupLabels {
  verified: string;
  directions: string;
  call: string;
  /** SPECS 7A: the in-popup reserve action — rendered only when in stock. */
  reserve: string;
}

/**
 * Popup markup for the 3D map (MapLibre popups take HTML, not React nodes).
 * Every pharmacy-supplied string is escaped; the only hrefs built from data
 * are tel:/maps links over sanitised coordinates and digits-only phone.
 */
export function pharmacyPopupHtml(pharmacy: NearbyPharmacyDTO, labels: PharmacyPopupLabels): string {
  const tel = `tel:${pharmacy.phone.replace(/[^+\d]/g, "")}`;
  const directions = `https://www.google.com/maps/dir/?api=1&destination=${pharmacy.latitude},${pharmacy.longitude}`;
  const wa = whatsappUrl(pharmacy.phone, pharmacy.name);
  const viber = viberUrl(pharmacy.phone);
  const distance =
    pharmacy.distanceKm < 1
      ? `${Math.round(pharmacy.distanceKm * 1000)} m`
      : `${pharmacy.distanceKm.toFixed(1)} km`;
  const btn =
    "flex-1 rounded-lg px-2 py-2 text-center text-xs font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-ring";
  const contactBtn =
    "flex-1 rounded-lg border border-line px-2 py-2 text-center text-xs font-semibold text-fg transition-colors hover:bg-surface-sunken focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-ring";
  // SPECS 7A: full-width accent Reserve action above the contact row, only
  // when the branch actually has units to commit. Click is wired by MapView
  // (popups take HTML, not React) via the data-pc-reserve hook.
  const reserveRow =
    pharmacy.quantity > 0
      ? `<div style="margin-top:12px"><button type="button" data-pc-reserve class="w-full rounded-lg bg-accent px-2 py-2 text-center text-xs font-semibold text-accent-fg transition-colors hover:bg-accent-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-ring">${escapeHtml(labels.reserve)}</button></div>`
      : "";

  return `
  <div style="min-width:210px">
    <p style="margin:0;font-size:14px;font-weight:600;line-height:1.25">
      <a href="/pharmacies/${pharmacy.id}" style="color:inherit;text-decoration:none">${escapeHtml(pharmacy.name)}</a>
      ${pharmacy.verified ? `<span style="margin-left:6px;display:inline-flex;vertical-align:middle" class="rounded-full bg-sky-50 px-2 py-0.5 text-[10px] font-semibold text-sky-700 ring-1 ring-inset ring-sky-600/20 dark:bg-sky-500/10 dark:text-sky-300">${escapeHtml(labels.verified)}</span>` : ""}
    </p>
    <p style="margin:2px 0 0;font-size:12px;color:rgb(var(--fg-muted))">${escapeHtml(pharmacy.address)}</p>
    <p style="margin:6px 0 0;font-size:12px">
      <a href="${tel}" style="color:rgb(var(--fg-muted))">${escapeHtml(pharmacy.phone)}</a>
    </p>
    <p style="margin:8px 0 0;font-size:12px;display:flex;align-items:center;gap:6px;flex-wrap:wrap">
      <span class="inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-2.5 py-1 text-xs font-semibold ring-1 ring-inset ${STOCK_CHIP[pharmacy.stockStatus]}">${pharmacy.quantity} units · ${escapeHtml(pharmacy.medicine.genericName)}</span>
      <span style="color:rgb(var(--fg-muted))">${distance}</span>
    </p>
    ${reserveRow}
    <div style="margin-top:${pharmacy.quantity > 0 ? 8 : 12}px;display:flex;gap:8px">
      <a href="${directions}" target="_blank" rel="noopener noreferrer" class="${btn} bg-accent text-accent-fg hover:bg-accent-hover" style="text-decoration:none">${escapeHtml(labels.directions)}</a>
      <a href="${tel}" class="${contactBtn}" style="text-decoration:none">${escapeHtml(labels.call)}</a>
    </div>
    ${wa || viber ? `<div style="margin-top:8px;display:flex;gap:8px">
      ${wa ? `<a href="${wa}" target="_blank" rel="noopener noreferrer" class="${contactBtn}" style="text-decoration:none">WhatsApp</a>` : ""}
      ${viber ? `<a href="${viber}" target="_blank" rel="noopener noreferrer" class="${contactBtn}" style="text-decoration:none">Viber</a>` : ""}
    </div>` : ""}
  </div>`;
}

export function pharmacyBuildingSvg(status: StockStatus, verified: boolean, active: boolean): string {
  const pal = status === "out-of-stock" ? MUTED_PALETTE : LIVE_PALETTE;
  const sign = STATUS_SIGN[status];
  const frontH = active ? 30 : 24;
  const groundY = 52;
  const topY = groundY - frontH;
  const dx = 8;
  const dy = 6;
  const signCy = topY + 5.75;
  const stroke = 'stroke="rgb(28 38 34 / 0.20)" stroke-width="0.9" stroke-linejoin="round"';
  const win = (points: string) =>
    `<polygon points="${points}" fill="${pal.window}" opacity="0.85"/>`;

  return `
  <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 48 60" width="${active ? 56 : 48}" height="${active ? 70 : 60}" aria-hidden="true">
    <ellipse cx="25" cy="54.5" rx="${active ? 15 : 13.5}" ry="3" fill="#14201B" opacity="${active ? 0.3 : 0.25}"/>
    ${verified ? `
    <line x1="19" y1="${topY - dy}" x2="19" y2="${topY - dy - 9}" stroke="#5B4A36" stroke-width="1.4" stroke-linecap="round"/>
    <polygon points="19,${topY - dy - 9} 26.5,${topY - dy - 7} 19,${topY - dy - 5}" fill="#175E4C"/>` : ""}
    <polygon points="11,${topY} ${11 + dx},${topY - dy} ${29 + dx},${topY - dy} 29,${topY}" fill="${pal.roof}" ${stroke}/>
    <polygon points="29,${topY} ${29 + dx},${topY - dy} ${29 + dx},${groundY - dy} 29,${groundY}" fill="${pal.side}" ${stroke}/>
    <rect x="11" y="${topY}" width="18" height="${frontH}" fill="${pal.front}" ${stroke}/>
    <rect x="13.5" y="${topY + 3}" width="13" height="5.5" rx="1" fill="${sign}"/>
    <rect x="19.2" y="${signCy - 1.8}" width="1.6" height="3.6" fill="#FFFFFF"/>
    <rect x="18.2" y="${signCy - 0.8}" width="3.6" height="1.6" fill="#FFFFFF"/>
    ${win(`31.6,${topY + 10} 35.2,${topY + 7.6} 35.2,${topY + 11.2} 31.6,${topY + 13.6}`)}
    ${win(`31.6,${topY + 17} 35.2,${topY + 14.6} 35.2,${topY + 18.2} 31.6,${topY + 20.6}`)}
    <rect x="21.8" y="${topY + 11}" width="4.6" height="4.6" rx="0.8" fill="${pal.window}"/>
    <polygon points="13.2,${topY + 11.8} 21,${topY + 11.8} 20.1,${topY + 15} 14.1,${topY + 15}" fill="${pal.awning}"/>
    <rect x="14.5" y="${groundY - 9.5}" width="4.6" height="9.5" rx="1" fill="${pal.door}"/>
  </svg>`;
}
