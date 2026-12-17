"use client";

import "maplibre-gl/dist/maplibre-gl.css";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import maplibregl from "maplibre-gl";
import { Box, Loader2 } from "lucide-react";
import { useTheme } from "@/components/ThemeProvider";
import { useLocale } from "@/components/LocaleProvider";
import { useSession, appToast as toast } from "@/components/Providers";
import { useRouter } from "next/navigation";
import HoldDialog, { type HoldTarget } from "@/components/HoldDialog";
import { MAX_HOLD_QUANTITY } from "@/lib/holds";
import { FALLBACK_CENTER, filterValidPharmacies, isValidLocation } from "@/lib/geo";
import {
  STATUS_SIGN,
  pharmacyFeatures,
  pharmacyMarkerHtml,
  pharmacyPopupHtml,
  type PharmacyPopupLabels,
} from "@/lib/pharmacyMarker";
import type { NearbyPharmacyDTO } from "@/types";

/**
 * The map, in 3D.
 *
 * MapLibre GL with the CARTO basemap styles (Positron by day, Dark Matter by
 * night — the same tiles the old Leaflet raster map used, now vector). The
 * camera sits at a 55° pitch; every OSM building in the
 * `buildings` source-layer is extruded (`buildings-3d`, height from the
 * tile's `height` / `building:levels` with a 12 m floor, ×1.8 exaggeration
 * and a 140 m cap), and
 * each pharmacy is additionally drawn as its own extruded volume
 * (`pharmacies-3d`, see lib/pharmacyMarker) so counters stand out — and
 * stand up — even where OSM has no footprint mapped.
 *
 * Pharmacy markers are the isometric SVG buildings from the Leaflet era,
 * now pitch-aligned to the map plane so they lean with the terrain.
 * This module is only ever reached through dynamic imports
 * (see MapViewClient / bundle-graph tests): MapLibre must never land on the
 * homepage critical path, and lite mode disables the map entirely.
 */

const LIGHT_STYLE = "https://basemaps.cartocdn.com/gl/positron-gl-style/style.json";
const DARK_STYLE = "https://basemaps.cartocdn.com/gl/dark-matter-gl-style/style.json";

const PITCH_3D = 55;
const BEARING = -17;
const PHARMACY_SOURCE = "pharmacies-3d";
const PHARMACY_LAYER = "pharmacies-3d-layer";
const BUILDINGS_LAYER = "buildings-3d";
const ROUTE_SOURCE = "route-src";
const EMPTY_ROUTE = { type: "FeatureCollection", features: [] } as const;

/**
 * OSM height where mapped, else levels × 3.1 m, else a believable 12 m —
 * then exaggerated ×1.8 (capped at 140 m) so the skyline reads at the
 * street zooms this map actually opens at. True-scale 9–12 m walls are
 * only a couple of pixels of side-face at zoom 15.
 */
const BUILDING_HEIGHT = [
  "min",
  [
    "*",
    [
      "max",
      ["to-number", ["get", "height"], 0],
      ["*", ["to-number", ["get", "building:levels"], 0], 3.1],
      ["to-number", ["get", "render_height"], 0],
      12,
    ],
    1.8,
  ],
  140,
] as unknown as maplibregl.ExpressionSpecification;

function add3DLayers(
  map: maplibregl.Map,
  theme: string,
  features: ReturnType<typeof pharmacyFeatures>
) {
  const style = map.getStyle();
  if (!style) return;
  const firstSymbol = style.layers.find((l) => l.type === "symbol")?.id;

  if (!map.getLayer(BUILDINGS_LAYER)) {
    map.addLayer(
      {
        id: BUILDINGS_LAYER,
        source: "protomaps",
        "source-layer": "buildings",
        type: "fill-extrusion",
        minzoom: 12,
        paint: {
          "fill-extrusion-color": theme === "dark" ? "#5F7191" : "#E3CDA3",
          "fill-extrusion-height": BUILDING_HEIGHT,
          "fill-extrusion-base": 0,
          "fill-extrusion-opacity": 0.92,
          "fill-extrusion-vertical-gradient": true,
        },
      },
      firstSymbol
    );
  }

  const source = map.getSource(PHARMACY_SOURCE) as maplibregl.GeoJSONSource | undefined;
  if (!source) {
    map.addSource(PHARMACY_SOURCE, { type: "geojson", data: features });
  } else {
    source.setData(features);
  }

  if (!map.getLayer(PHARMACY_LAYER)) {
    map.addLayer(
      {
        id: PHARMACY_LAYER,
        source: PHARMACY_SOURCE,
        type: "fill-extrusion",
        minzoom: 11,
        paint: {
          "fill-extrusion-color": ["get", "color"],
          "fill-extrusion-height": ["get", "height"],
          "fill-extrusion-base": 0,
          "fill-extrusion-opacity": 0.95,
          "fill-extrusion-vertical-gradient": true,
        },
      },
      firstSymbol
    );
  }

  // Route from the visitor to the selected pharmacy (drawn by the
  // route effect): white casing under a crimson core, dashed amber
  // when the straight-line fallback is in use.
  if (!map.getSource(ROUTE_SOURCE)) {
    map.addSource(ROUTE_SOURCE, {
      type: "geojson",
      data: { type: "FeatureCollection", features: [] },
    });
  }
  if (!map.getLayer("route-casing")) {
    map.addLayer(
      {
        id: "route-casing",
        source: ROUTE_SOURCE,
        type: "line",
        layout: { "line-cap": "round", "line-join": "round" },
        paint: { "line-color": "#FFFFFF", "line-width": 8, "line-opacity": 0.85 },
      },
      firstSymbol
    );
  }
  if (!map.getLayer("route-core")) {
    map.addLayer(
      {
        id: "route-core",
        source: ROUTE_SOURCE,
        type: "line",
        layout: { "line-cap": "round", "line-join": "round" },
        paint: { "line-color": "#C8102E", "line-width": 4.5, "line-opacity": 0.95 },
      },
      firstSymbol
    );
  }
}

/** Stable per-pharmacy drop-in delay bucket (survives list reordering). */
function stableBucket(id: string): number {
  let sum = 0;
  for (let i = 0; i < id.length; i++) sum += id.charCodeAt(i);
  return sum % 8;
}

const USER_MARKER_HTML = `
  <div style="position:relative;width:24px;height:24px">
    <div style="position:absolute;inset:0;border-radius:9999px;background:#2563eb;opacity:0.28;animation:pcPing 2s cubic-bezier(0,0,0.2,1) infinite"></div>
    <div style="position:absolute;left:4px;top:4px;width:16px;height:16px;border-radius:9999px;background:#2563eb;border:2px solid #fff;box-shadow:0 1px 4px rgb(20 28 26 / 0.3)"></div>
  </div>`;

interface MapViewProps {
  userLocation: { lat: number; lng: number } | null;
  pharmacies: NearbyPharmacyDTO[];
  /** Pharmacy currently hovered/selected in the results list. */
  activePharmacyId?: string | null;
  /** Called when a pharmacy marker is clicked on the map. */
  onSelectPharmacy?: (id: string) => void;
  /** Pharmacy to draw the route from the visitor's location to (chat results). */
  routeToId?: string | null;
}

export default function MapView({ userLocation, pharmacies, activePharmacyId, onSelectPharmacy, routeToId }: MapViewProps) {
  const { theme } = useTheme();
  const { t, locale } = useLocale();
  const { data: session } = useSession();
  const router = useRouter();
  const containerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<maplibregl.Map | null>(null);
  const markersRef = useRef(new Map<string, maplibregl.Marker>());
  const userMarkerRef = useRef<maplibregl.Marker | null>(null);
  const popupRef = useRef<maplibregl.Popup | null>(null);
  const lastActiveRef = useRef<string | null>(null);

  const [mapReady, setMapReady] = useState(false);
  const [loadError, setLoadError] = useState(false);
  const [pitch3d, setPitch3d] = useState(true);
  const [holdTarget, setHoldTarget] = useState<HoldTarget | null>(null);
  const pitchRef = useRef(true);

  // Never hand the map a NaN — a single bad coordinate used to crash the page.
  const safeUserLocation = isValidLocation(userLocation) ? userLocation : null;
  const safeList = useMemo(() => filterValidPharmacies(pharmacies), [pharmacies]);
  // Latest-value refs for one-time map handlers (registered once at init).
  const safePharmacies = useRef(safeList);
  const activeIdRef = useRef<string | null>(activePharmacyId ?? null);
  const onSelectRef = useRef(onSelectPharmacy);
  const themeRef = useRef(theme);
  const appliedThemeRef = useRef(theme);
  useEffect(() => {
    safePharmacies.current = safeList;
  }, [safeList]);
  useEffect(() => {
    activeIdRef.current = activePharmacyId ?? null;
  }, [activePharmacyId]);
  useEffect(() => {
    onSelectRef.current = onSelectPharmacy;
  }, [onSelectPharmacy]);
  useEffect(() => {
    themeRef.current = theme;
  }, [theme]);

  const labelsRef = useRef<PharmacyPopupLabels>({
    verified: "",
    directions: "",
    call: "",
    reserve: "",
  });
  useEffect(() => {
    labelsRef.current = {
      verified: t("badge.verified"),
      directions: t("card.directions"),
      call: t("card.call"),
      reserve: t("hold.reserve"),
    };
  }, [t, locale]);

  /** Latest-value handler for the popup's Reserve button — the popup is built
   * inside a mount-once callback, so the click routes through a ref (SPECS 7A). */
  const onPopupReserveRef = useRef<(pharmacy: NearbyPharmacyDTO) => void>(() => {});
  useEffect(() => {
    onPopupReserveRef.current = (pharmacy: NearbyPharmacyDTO) => {
      if (!session) {
        toast.error(t("card.requestLogin"));
        router.push("/login");
        return;
      }
      if (session.user.role !== "PATIENT") {
        toast.error(t("card.requestPatientsOnly"));
        return;
      }
      setHoldTarget({
        pharmacyId: pharmacy.pharmacyId,
        pharmacyName: pharmacy.name,
        medicineId: pharmacy.medicine.id,
        medicineLabel: `${pharmacy.medicine.genericName} (${pharmacy.medicine.brandName}) ${pharmacy.medicine.strength}`,
        locationId: pharmacy.id,
        maxQuantity: Math.min(pharmacy.quantity, MAX_HOLD_QUANTITY),
      });
    };
  }, [session, t, router]);

  const openPopup = useCallback((pharmacy: NearbyPharmacyDTO) => {
    const map = mapRef.current;
    if (!map) return;
    popupRef.current ??= new maplibregl.Popup({
      maxWidth: "280px",
      className: "pc-popup",
      closeOnClick: true,
    });
    popupRef.current
      .setLngLat([pharmacy.longitude, pharmacy.latitude])
      .setHTML(pharmacyPopupHtml(pharmacy, labelsRef.current))
      .addTo(map);
    // MapLibre popups take HTML, not React — wire the in-popup Reserve button
    // (rendered only when in stock) through the latest-value ref.
    popupRef.current
      .getElement()
      ?.querySelector("[data-pc-reserve]")
      ?.addEventListener("click", () => onPopupReserveRef.current(pharmacy));
  }, []);
  const openPopupRef = useRef(openPopup);
  useEffect(() => {
    openPopupRef.current = openPopup;
  }, [openPopup]);

  /* ---------------------------------------------------------- map lifecycle */
  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;
    let loaded = false;

    const initial = safeUserLocation ?? FALLBACK_CENTER;
    const map = new maplibregl.Map({
      container,
      style: themeRef.current === "dark" ? DARK_STYLE : LIGHT_STYLE,
      center: [initial.lng, initial.lat],
      // Pitched cameras need a closer default zoom for the extrusions to read.
      zoom: safeUserLocation ? 14.5 : 16,
      pitch: PITCH_3D,
      bearing: BEARING,
      maxPitch: 70,
      attributionControl: { compact: true },
      // Phones render at 3× DPR by default; capping at 2 cuts GPU fill cost
      // dramatically on the low-end devices this app targets, at no visible
      // loss on a 6-inch screen.
      pixelRatio: Math.min(window.devicePixelRatio || 1, 2),
      // On touch devices, one finger scrolls the page; the map takes over
      // with two fingers (or a deliberate drag after the hint). Without
      // this the map traps page scroll and the site feels stuck.
      cooperativeGestures: window.matchMedia?.("(pointer: coarse)").matches === true,
    });
    mapRef.current = map;
    map.addControl(new maplibregl.NavigationControl({ visualizePitch: true, showCompass: true }), "bottom-right");

    map.on("load", () => {
      loaded = true;
      add3DLayers(map, themeRef.current, pharmacyFeatures(safePharmacies.current, activeIdRef.current));
      setMapReady(true);
    });
    map.on("error", () => {
      if (!loaded) setLoadError(true);
    });
    map.on("mousemove", PHARMACY_LAYER, () => {
      map.getCanvas().style.cursor = "pointer";
    });
    map.on("mouseleave", PHARMACY_LAYER, () => {
      map.getCanvas().style.cursor = "";
    });
    map.on("click", PHARMACY_LAYER, (e) => {
      const id = e.features?.[0]?.properties?.id;
      if (typeof id !== "string") return;
      const pharmacy = safePharmacies.current.find((p) => p.id === id);
      if (!pharmacy) return;
      onSelectRef.current?.(pharmacy.id);
      openPopupRef.current(pharmacy);
    });

    return () => {
      markersRef.current.forEach((m) => m.remove());
      markersRef.current.clear();
      userMarkerRef.current?.remove();
      userMarkerRef.current = null;
      popupRef.current?.remove();
      popupRef.current = null;
      map.remove();
      mapRef.current = null;
    };
    // Initial centre is captured once; later location changes go through
    // the fit effect below.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  /* -------------------------------------------------------- theme switching */
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !mapReady || appliedThemeRef.current === theme) return;
    appliedThemeRef.current = theme;
    map.setStyle(theme === "dark" ? DARK_STYLE : LIGHT_STYLE);
    const onStyleLoad = () => {
      add3DLayers(map, theme, pharmacyFeatures(safePharmacies.current, activeIdRef.current));
      map.off("style.load", onStyleLoad);
    };
    map.on("style.load", onStyleLoad);
  }, [theme, mapReady]);

  /* ------------------------------------------- pharmacy markers + volumes */
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !mapReady) return;
    const list = safeList;

    const source = map.getSource(PHARMACY_SOURCE) as maplibregl.GeoJSONSource | undefined;
    source?.setData(pharmacyFeatures(list, activePharmacyId ?? null));

    const seen = new Set<string>();
    list.forEach((pharmacy, i) => {
      seen.add(pharmacy.id);
      const active = pharmacy.id === activePharmacyId;
      // Distance · quantity pill under the building for the nearest few
      // (and always for the active one) so the map reads without clicks.
      const label =
        i < 6 || active
          ? `${pharmacy.distanceKm < 1 ? `${Math.round(pharmacy.distanceKm * 1000)} m` : `${pharmacy.distanceKm.toFixed(1)} km`} · ${pharmacy.quantity}`
          : undefined;
      const htmlKey = `${pharmacy.stockStatus}|${pharmacy.verified ? 1 : 0}|${active ? 1 : 0}|${stableBucket(pharmacy.id)}|${label ?? ""}`;
      const existing = markersRef.current.get(pharmacy.id);
      if (!existing) {
        const el = document.createElement("div");
        el.dataset.pcHtml = htmlKey;
        el.innerHTML = pharmacyMarkerHtml(pharmacy.stockStatus, pharmacy.verified, active, stableBucket(pharmacy.id), label);
        const marker = new maplibregl.Marker({
          element: el,
          anchor: "bottom",
          pitchAlignment: "map",
          rotationAlignment: "map",
        })
          .setLngLat([pharmacy.longitude, pharmacy.latitude])
          .addTo(map);
        el.addEventListener("click", (ev) => {
          ev.stopPropagation();
          onSelectRef.current?.(pharmacy.id);
          openPopupRef.current(pharmacy);
        });
        markersRef.current.set(pharmacy.id, marker);
      } else {
        existing.setLngLat([pharmacy.longitude, pharmacy.latitude]);
        const el = existing.getElement();
        if (el.dataset.pcHtml !== htmlKey) {
          el.dataset.pcHtml = htmlKey;
          el.innerHTML = pharmacyMarkerHtml(pharmacy.stockStatus, pharmacy.verified, active, stableBucket(pharmacy.id), label);
        }
      }
    });
    markersRef.current.forEach((marker, id) => {
      if (!seen.has(id)) {
        marker.remove();
        markersRef.current.delete(id);
      }
    });
  }, [mapReady, safeList, activePharmacyId, locale]);

  /* --------------------------------------------------------- user location */
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !mapReady) return;
    if (!safeUserLocation) {
      userMarkerRef.current?.remove();
      userMarkerRef.current = null;
      return;
    }
    if (!userMarkerRef.current) {
      const el = document.createElement("div");
      el.innerHTML = USER_MARKER_HTML;
      userMarkerRef.current = new maplibregl.Marker({
        element: el,
        anchor: "center",
        pitchAlignment: "viewport",
        rotationAlignment: "viewport",
      })
        .setLngLat([safeUserLocation.lng, safeUserLocation.lat])
        .addTo(map);
    } else {
      userMarkerRef.current.setLngLat([safeUserLocation.lng, safeUserLocation.lat]);
    }
  }, [mapReady, safeUserLocation]);

  /* -------------------------------------------------------------- fit bounds */
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !mapReady) return;
    const list = safeList;
    if (!safeUserLocation && list.length === 0) return;
    const pitch = pitchRef.current ? PITCH_3D : 0;

    if (list.length === 0 && safeUserLocation) {
      map.flyTo({
        center: [safeUserLocation.lng, safeUserLocation.lat],
        zoom: 15.5,
        pitch,
        bearing: BEARING,
        duration: 1200,
      });
      return;
    }
    const bounds = new maplibregl.LngLatBounds();
    if (safeUserLocation) bounds.extend([safeUserLocation.lng, safeUserLocation.lat]);
    for (const p of list) bounds.extend([p.longitude, p.latitude]);
    if (!bounds.isEmpty()) {
      map.fitBounds(bounds, { padding: 40, maxZoom: 16.5, pitch, bearing: BEARING });
    }
  }, [mapReady, safeUserLocation, safeList]);

  /* ------------------------------------------------- active pharmacy flights */
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !mapReady) return;
    if (activePharmacyId) {
      if (lastActiveRef.current === activePharmacyId) return;
      lastActiveRef.current = activePharmacyId;
      const pharmacy = safeList.find((p) => p.id === activePharmacyId);
      if (!pharmacy) return;
      map.flyTo({
        center: [pharmacy.longitude, pharmacy.latitude],
        zoom: Math.max(map.getZoom(), 16),
        pitch: pitchRef.current ? 60 : 0,
        bearing: map.getBearing(),
        duration: 600,
      });
      return;
    }
    const wasActive = lastActiveRef.current !== null;
    lastActiveRef.current = null;
    if (wasActive && safeList.length > 0) {
      const bounds = new maplibregl.LngLatBounds();
      if (safeUserLocation) bounds.extend([safeUserLocation.lng, safeUserLocation.lat]);
      for (const p of safeList) bounds.extend([p.longitude, p.latitude]);
      if (!bounds.isEmpty()) {
        map.fitBounds(bounds, { padding: 40, maxZoom: 16.5, pitch: pitchRef.current ? PITCH_3D : 0, bearing: BEARING });
      }
    }
  }, [activePharmacyId, mapReady, safeUserLocation, safeList]);

  /* ------------------------------------------------- route to selected pharmacy */
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !mapReady) return;
    const source = map.getSource(ROUTE_SOURCE) as maplibregl.GeoJSONSource | undefined;
    if (!source) return;
    if (!routeToId || !safeUserLocation) {
      source.setData(EMPTY_ROUTE as never);
      return;
    }
    const target = safeList.find((p) => p.id === routeToId);
    if (!target) {
      source.setData(EMPTY_ROUTE as never);
      return;
    }

    let cancelled = false;
    const origin: [number, number] = [safeUserLocation.lng, safeUserLocation.lat];
    const dest: [number, number] = [target.longitude, target.latitude];

    const draw = (coords: number[][], dashed: boolean) => {
      if (cancelled) return;
      source.setData({
        type: "FeatureCollection",
        features: [
          { type: "Feature", properties: {}, geometry: { type: "LineString", coordinates: coords } },
        ],
      } as never);
      try {
        map.setPaintProperty("route-core", "line-color", dashed ? "#E8930C" : "#C8102E");
        map.setPaintProperty("route-core", "line-dasharray", dashed ? [2, 1.5] : [1, 0]);
      } catch {
        // Paint property unavailable mid-style-swap; the line still draws.
      }
      const bounds = new maplibregl.LngLatBounds();
      for (const c of coords) bounds.extend(c as [number, number]);
      if (!bounds.isEmpty()) {
        map.fitBounds(bounds, {
          padding: 56,
          pitch: pitchRef.current ? PITCH_3D : 0,
          bearing: BEARING,
          duration: 900,
        });
      }
    };

    // Real road route via OSRM (free, no key); straight dashed fallback
    // keeps the direction readable when the router is unreachable.
    const url = `https://router.project-osrm.org/route/v1/driving/${origin[0]},${origin[1]};${dest[0]},${dest[1]}?overview=full&geometries=geojson`;
    fetch(url)
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error(`OSRM ${r.status}`))))
      .then((data) => {
        const coords = data?.routes?.[0]?.geometry?.coordinates as number[][] | undefined;
        if (coords && coords.length > 1) draw(coords, false);
        else draw([origin, dest], true);
      })
      .catch(() => draw([origin, dest], true));

    return () => {
      cancelled = true;
    };
  }, [routeToId, safeUserLocation, safeList, mapReady]);

  const togglePitch = () => {
    const next = !pitch3d;
    setPitch3d(next);
    pitchRef.current = next;
    mapRef.current?.easeTo({ pitch: next ? PITCH_3D : 0, bearing: next ? BEARING : 0, duration: 700 });
  };

  return (
    <div className="relative h-full w-full">
      <div ref={containerRef} className="h-full w-full bg-surface-sunken" aria-label={t("map.legendTitle")} />

      {/* 2D / 3D camera toggle */}
      <button
        type="button"
        onClick={togglePitch}
        aria-pressed={pitch3d}
        className="absolute right-3 top-3 z-[500] inline-flex items-center gap-1.5 rounded-full border border-line bg-surface/90 px-3 py-1.5 text-[11px] font-semibold text-fg shadow-popover backdrop-blur transition-colors hover:bg-surface-sunken focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-ring"
      >
        <Box className="h-3.5 w-3.5 text-accent" aria-hidden="true" />
        {pitch3d ? t("map.view2d") : t("map.view3d")}
      </button>

      {/* Legend for the 3D buildings: sign colour = stock, pennant = verified. */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute bottom-3 left-3 z-[500] rounded-xl border border-line bg-surface/90 px-3 py-2 shadow-popover backdrop-blur"
      >
        <p className="text-[10px] font-bold uppercase tracking-[0.12em] text-fg-subtle">
          {t("map.legendTitle")}
        </p>
        <ul className="mt-1.5 space-y-1 text-[11px] font-medium text-fg-muted">
          {(["in-stock", "low-stock", "out-of-stock"] as const).map((status) => (
            <li key={status} className="flex items-center gap-1.5">
              <span
                className="h-2.5 w-2.5 rounded-[3px] ring-1 ring-line"
                style={{ background: STATUS_SIGN[status] }}
              />
              {t(status === "in-stock" ? "badge.inStock" : status === "low-stock" ? "badge.lowStock" : "badge.outOfStock")}
            </li>
          ))}
          <li className="flex items-center gap-1.5">
            <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="#178A50" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M20 6 9 17l-5-5" />
            </svg>
            {t("badge.verified")}
          </li>
        </ul>
      </div>

      {!mapReady && !loadError && (
        <div className="pointer-events-none absolute inset-0 z-[500] flex items-center justify-center" role="status">
          <span className="sr-only">{t("map.loading")}</span>
          <span className="inline-flex items-center gap-2 rounded-full border border-line bg-surface/90 px-3.5 py-2 text-xs font-medium text-fg-muted backdrop-blur">
            <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
            {t("map.loading")}
          </span>
        </div>
      )}

      {loadError && (
        <div className="absolute inset-0 z-[600] flex items-center justify-center bg-canvas/70 p-4 backdrop-blur-[2px]" role="alert">
          <div className="max-w-xs rounded-xl border border-line bg-surface px-4 py-3 text-center shadow-popover">
            <p className="text-sm font-semibold text-fg">{t("map.failed")}</p>
            <p className="mt-1 text-xs text-fg-muted">{t("map.failedBody")}</p>
          </div>
        </div>
      )}

      {holdTarget && <HoldDialog target={holdTarget} onClose={() => setHoldTarget(null)} />}
    </div>
  );
}
