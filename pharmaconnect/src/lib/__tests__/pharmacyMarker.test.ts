import { describe, it, expect } from "vitest";
import {
  STATUS_SIGN,
  pharmacyBuildingSvg,
  pharmacyFootprint,
  pharmacyFeatures,
  pharmacyMarkerHtml,
  pharmacyPopupHtml,
  escapeHtml,
} from "../pharmacyMarker";
import type { NearbyPharmacyDTO } from "@/types";

function dto(overrides: Partial<NearbyPharmacyDTO> = {}): NearbyPharmacyDTO {
  return {
    id: "loc-1",
    pharmacyId: "pharm-1",
    name: "Himal Aushadhi",
    branchName: "Main",
    address: "Thamel, Kathmandu",
    phone: "+977-1-4444444",
    latitude: 27.7172,
    longitude: 85.324,
    verified: true,
    plan: "VERIFIED",
    sponsored: false,
    distanceKm: 0.8,
    quantity: 12,
    stockStatus: "in-stock",
    mrp: 250,
    expiryDate: null,
    stockUpdatedAt: null,
    profileImageUrl: null,
    coverImageUrl: null,
    openingHours: null,
    medicine: { id: "med-1", genericName: "Paracetamol", brandName: "Panadol", strength: "500mg", manufacturer: "GSK" },
    ...overrides,
  };
}

describe("pharmacyBuildingSvg (3D map markers)", () => {
  it("colours the shop sign by stock state", () => {
    expect(pharmacyBuildingSvg("in-stock", false, false)).toContain(STATUS_SIGN["in-stock"]);
    expect(pharmacyBuildingSvg("low-stock", false, false)).toContain(STATUS_SIGN["low-stock"]);
    expect(pharmacyBuildingSvg("out-of-stock", false, false)).toContain(STATUS_SIGN["out-of-stock"]);
  });

  it("flies the pennant only on verified counters", () => {
    expect(pharmacyBuildingSvg("in-stock", true, false)).toContain("#175E4C");
    const unverified = pharmacyBuildingSvg("in-stock", false, false);
    expect(unverified).not.toContain('stroke="#5B4A36"');
  });

  it("stands taller when active and desaturates when out of stock", () => {
    expect(pharmacyBuildingSvg("in-stock", false, true)).toContain('height="30"');
    expect(pharmacyBuildingSvg("in-stock", false, false)).toContain('height="24"');
    const out = pharmacyBuildingSvg("out-of-stock", false, false);
    expect(out).toContain("#8B8578"); // muted roof
    expect(out).not.toContain("#B22234"); // no live crimson roof
  });

  it("never interpolates free text into the markup", () => {
    const svg = pharmacyBuildingSvg("in-stock", true, true);
    expect(svg).not.toContain("<script");
    expect(svg).toContain('aria-hidden="true"');
  });
});

describe("3D pharmacy footprints + popup", () => {
  it("centres the footprint on the pin and stretches it east-west more than north-south", () => {
    const f = pharmacyFootprint(dto(), false);
    const ring = f.geometry.coordinates[0];
    const lngs = ring.map((c) => c[0]);
    const lats = ring.map((c) => c[1]);
    expect(Math.min(...lngs)).toBeLessThan(85.324);
    expect(Math.max(...lngs)).toBeGreaterThan(85.324);
    expect(Math.max(...lngs) - Math.min(...lngs)).toBeGreaterThan(Math.max(...lats) - Math.min(...lats));
    expect(f.properties.id).toBe("loc-1");
  });

  it("makes verified in-stock towers tall, muted ones squat, and the active one rise", () => {
    const live = pharmacyFootprint(dto(), false).properties.height;
    const active = pharmacyFootprint(dto(), true).properties.height;
    const out = pharmacyFootprint(dto({ stockStatus: "out-of-stock", verified: false }), false).properties;
    expect(active).toBeGreaterThan(live);
    expect(out.height).toBeLessThan(live);
    expect(out.color).toBe("#8B8578");
  });

  it("builds a FeatureCollection keyed for the active pharmacy", () => {
    const fc = pharmacyFeatures([dto(), dto({ id: "loc-2", stockStatus: "low-stock" })], "loc-2");
    expect(fc.features).toHaveLength(2);
    expect(fc.features[1].properties.height).toBeGreaterThan(fc.features[0].properties.height);
  });

  it("escapes pharmacy-supplied text in popups and marker html", () => {
    const evil = dto({ name: '<script>alert("x")</script>', address: "A & B <Road>" });
    const html = pharmacyPopupHtml(evil, {
      verified: "Verified",
      directions: "Directions",
      call: "Call",
      reserve: "Reserve",
    });
    expect(html).not.toContain("<script>alert");
    expect(html).toContain("&lt;script&gt;");
    expect(html).toContain("A &amp; B &lt;Road&gt;");
    expect(pharmacyMarkerHtml("in-stock", true, false, 0)).toContain("pc-building");
    expect(pharmacyMarkerHtml("in-stock", true, false, 0, "0.8 km · 12")).toContain("0.8 km · 12");
    expect(pharmacyMarkerHtml("in-stock", true, false, 0, "<b>1 km</b>")).toContain("&lt;b&gt;");
    expect(escapeHtml(`"a" 'b'`)).toBe("&quot;a&quot; &#39;b&#39;");
  });

  it("offers the reserve action in the popup only when there is stock", () => {
    const labels = { verified: "V", directions: "D", call: "C", reserve: "R" };
    expect(pharmacyPopupHtml(dto(), labels)).toContain("data-pc-reserve");
    expect(
      pharmacyPopupHtml(dto({ quantity: 0, stockStatus: "out-of-stock" }), labels)
    ).not.toContain("data-pc-reserve");
  });
});
