"use client";

/**
 * Patient-first homepage: one chat in the middle, results on the 3D map.
 *
 * The patient types a medicine need in plain words ("Paracetamol 500mg"),
 * the assistant resolves it against the live catalog (same
 * /api/medicines/search the old search bar used), then answers in the
 * thread *and* on the map: pharmacy towers with distance · quantity
 * pills, the nearest in-stock counter activated, and a routed line
 * from the visitor's location drawn over the pitched 3D city.
 *
 * Dashboards and pharmacy-management surfaces are untouched — this is
 * only the public patient entry point. The old search/filter/results
 * machinery below is transplanted unchanged so behaviour (radius,
 * verified/in-stock/open-now, emergency mode, requests) is identical.
 */

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useSession, appToast as toast } from "@/components/Providers";
import {
  MapPin,
  LocateFixed,
  Search,
  ShieldAlert,
  SlidersHorizontal,
  List,
  Map as MapIcon,
  Siren,
  ArrowDownUp,
  BadgeCheck,
  Clock,
  Filter,
  PackageCheck,
  Loader2,
  Navigation,
  Phone,
  Pill,
  Send,
  Sparkles,
  X,
} from "lucide-react";
import PharmacyCard from "@/components/PharmacyCard";
import { ListSkeleton } from "@/components/ui/Skeleton";
import { Button, buttonClasses } from "@/components/ui/Button";
import { Chip, ChipGroup } from "@/components/ui/Chip";
import { EmptyState } from "@/components/ui/EmptyState";
import { Sheet } from "@/components/ui/Dialog";
import { Container } from "@/components/ui/Container";
import { useGeolocation } from "@/hooks/useGeolocation";
import { useLiteMode } from "@/hooks/useLiteMode";
import { isOpenNow } from "@/lib/hours";
import { useLocale } from "@/components/LocaleProvider";
import { NEPAL_CITIES } from "@/lib/nepalPlaces";
import type { MessageKey } from "@/lib/i18n";
import { StockBadge } from "@/components/ui/Badge";
import { cn } from "@/lib/utils";
import type { MedicineDTO, NearbyPharmacyDTO } from "@/types";

// The map is only ever rendered when lite mode is off. A plain runtime
// `lite` check is not enough — the module still ships in the critical path — so
// it stays a dynamic import. See scripts/check-bundle-budget.mjs.
const MapViewClient = dynamic(() => import("@/components/MapViewClient"), { ssr: false });

const RADII = [2, 5, 10, 20] as const;

const QUICK_PICKS = ["Paracetamol", "Amoxicillin", "Ibuprofen", "ORS", "Cetirizine", "Azithromycin"];

const FEATURED_CITY_SLUGS = [
  "kathmandu",
  "pokhara",
  "lalitpur",
  "bhaktapur",
  "biratnagar",
  "chitwan",
  "birgunj",
] as const;

const FEATURED_CITIES = FEATURED_CITY_SLUGS.flatMap((slug) => {
  const city = NEPAL_CITIES.find((c) => c.slug === slug);
  return city ? [city] : [];
});

interface PublicStats {
  verifiedPharmacies: number;
  medicineCount: number;
}

type ChatMsg =
  | { id: number; kind: "greeting" }
  | { id: number; kind: "user"; text: string }
  | { id: number; kind: "assistant"; textKey: MessageKey; params?: Record<string, string | number> }
  | { id: number; kind: "options"; options: MedicineDTO[] }
  | {
      id: number;
      kind: "results";
      medicine: MedicineDTO;
      totalCount: number;
      items: NearbyPharmacyDTO[];
      bestId: string;
    };

type DistributiveOmit<T, K extends keyof T> = T extends unknown ? Omit<T, K> : never;

function medLabel(med: MedicineDTO): string {
  return `${med.genericName} ${med.strength}`.trim();
}

function fmtDistance(km: number): string {
  return km < 1 ? `${Math.round(km * 1000)} m` : `${km.toFixed(1)} km`;
}

export default function PatientChatHome() {
  const { data: session } = useSession();
  const { location, error, loading: locLoading, requestLocation } = useGeolocation();
  const searchParams = useSearchParams();
  const deepLinkQuery = (searchParams.get("q") ?? "").trim();
  const [medicine, setMedicine] = useState<MedicineDTO | null>(null);
  const [pharmacies, setPharmacies] = useState<NearbyPharmacyDTO[]>([]);
  const [pharmacyCursor, setPharmacyCursor] = useState<string | null>(null);
  const [hasMorePharmacies, setHasMorePharmacies] = useState(false);
  const [searching, setSearching] = useState(false);
  const [failed, setFailed] = useState(false);
  const searchAbortRef = useRef<AbortController | null>(null);
  const [requestingId, setRequestingId] = useState<string | null>(null);
  const [radiusKm, setRadiusKm] = useState(5);
  const router = useRouter();
  const [activeTab, setActiveTab] = useState<"list" | "map">("list");
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [activePharmacyId, setActivePharmacyId] = useState<string | null>(null);
  const [routeToId, setRouteToId] = useState<string | null>(null);
  const pharmacyRefs = useRef<Record<string, HTMLDivElement | null>>({});
  const { lite, ready: liteModeReady } = useLiteMode();
  const [filterVerifiedOnly, setFilterVerifiedOnly] = useState(false);
  const [filterInStockOnly, setFilterInStockOnly] = useState(false);
  const [filterOpenNow, setFilterOpenNow] = useState(false);
  const [sortBy, setSortBy] = useState<"nearest" | "cheapest">("nearest");
  const { t, locale } = useLocale();
  const [emergency, setEmergency] = useState(false);
  const [stats, setStats] = useState<PublicStats | null>(null);
  const resultsRef = useRef<HTMLDivElement>(null);
  const tRef = useRef(t);
  useEffect(() => {
    tRef.current = t;
  }, [t]);

  /* ------------------------------------------------------------- chat state */
  const [messages, setMessages] = useState<ChatMsg[]>([{ id: 0, kind: "greeting" }]);
  const msgIdRef = useRef(1);
  const [chatInput, setChatInput] = useState("");
  const [suggestions, setSuggestions] = useState<MedicineDTO[]>([]);
  const [suggestOpen, setSuggestOpen] = useState(false);
  const [activeSuggestion, setActiveSuggestion] = useState(-1);
  const [resolving, setResolving] = useState(false);
  const suggestAbortRef = useRef<AbortController | null>(null);
  const threadRef = useRef<HTMLDivElement>(null);
  const lastResultKeyRef = useRef<string | null>(null);

  const pushMsg = useCallback((msg: DistributiveOmit<ChatMsg, "id">) => {
    const id = msgIdRef.current++;
    setMessages((prev) => [...prev, { ...msg, id } as ChatMsg]);
  }, []);

  useEffect(() => {
    const el = threadRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [messages, searching]);

  // Real trust counts for the chat header — decoration only.
  useEffect(() => {
    const controller = new AbortController();
    fetch("/api/stats/public", { signal: controller.signal })
      .then((r) => (r.ok ? r.json() : null))
      .then((d: PublicStats | null) => {
        if (d && typeof d.verifiedPharmacies === "number") setStats(d);
      })
      .catch(() => {});
    return () => controller.abort();
  }, []);

  const mapAvailable = liteModeReady && !lite;
  const activeView = lite ? "list" : activeTab;
  const listVisible = !mapAvailable || activeView === "list";

  const visiblePharmacies = useMemo(
    () =>
      pharmacies
        .filter((p) => {
          if (filterVerifiedOnly && !p.verified) return false;
          if (filterInStockOnly && p.stockStatus === "out-of-stock") return false;
          if (filterOpenNow && !isOpenNow(p.openingHours)) return false;
          return true;
        })
        .sort((a, b) => {
          if (sortBy === "cheapest") {
            const am = a.mrp ?? Number.POSITIVE_INFINITY;
            const bm = b.mrp ?? Number.POSITIVE_INFINITY;
            if (am !== bm) return am - bm;
          }
          return a.distanceKm - b.distanceKm;
        }),
    [pharmacies, filterVerifiedOnly, filterInStockOnly, filterOpenNow, sortBy]
  );

  const activeFilterCount =
    Number(filterVerifiedOnly) + Number(filterInStockOnly) + Number(filterOpenNow);

  useEffect(() => {
    if (!activePharmacyId) return;
    const el = pharmacyRefs.current[activePharmacyId];
    if (el) el.scrollIntoView({ behavior: "smooth", block: "nearest" });
  }, [activePharmacyId]);

  /* ------------------------------------------- medicine resolution (chat) */
  const applyMedicine = useCallback(
    (med: MedicineDTO, opts?: { alreadyMessaged?: boolean }) => {
      if (!opts?.alreadyMessaged) {
        pushMsg({ kind: "user", text: tRef.current("chat.youNeed", { name: medLabel(med) }) });
      }
      setMedicine(med);
      setFiltersOpen(false);
      setRouteToId(null);
      setChatInput("");
      setSuggestions([]);
      setSuggestOpen(false);
      setActiveSuggestion(-1);
      window.setTimeout(() => {
        const el = resultsRef.current;
        if (el && el.getBoundingClientRect().top > window.innerHeight) {
          el.scrollIntoView({ behavior: "smooth", block: "start" });
        }
      }, 120);
    },
    [pushMsg]
  );

  const resolveInquiry = useCallback(
    async (text: string) => {
      setResolving(true);
      try {
        const params = new URLSearchParams({ q: text, limit: "6" });
        const res = await fetch(`/api/medicines/search?${params.toString()}`);
        const data = res.ok ? await res.json() : null;
        const list = (data?.medicines ?? []) as MedicineDTO[];
        if (list.length === 0) {
          pushMsg({ kind: "assistant", textKey: "chat.inquiryNotFound", params: { query: text } });
          return;
        }
        const q = text.toLowerCase();
        const matchIdx = list.findIndex((m) =>
          `${m.genericName} ${m.brandName} ${m.strength}`.toLowerCase().includes(q)
        );
        if (matchIdx >= 0) {
          applyMedicine(list[matchIdx], { alreadyMessaged: true });
        } else if (list.length > 1) {
          pushMsg({ kind: "options", options: list });
        } else {
          applyMedicine(list[0], { alreadyMessaged: true });
        }
      } catch {
        pushMsg({ kind: "assistant", textKey: "home.searchFailed" });
      } finally {
        setResolving(false);
      }
    },
    [applyMedicine, pushMsg]
  );

  const submitChat = () => {
    const text = chatInput.trim();
    if (!text || resolving) return;
    pushMsg({ kind: "user", text });
    setChatInput("");
    setSuggestions([]);
    setSuggestOpen(false);
    setActiveSuggestion(-1);
    void resolveInquiry(text);
  };

  const submitQuickPick = (name: string) => {
    if (resolving) return;
    pushMsg({ kind: "user", text: name });
    void resolveInquiry(name);
  };

  // `?q=` deep link (e.g. SearchAction from structured data / medicine pages).
  useEffect(() => {
    if (!deepLinkQuery) return;
    pushMsg({ kind: "user", text: deepLinkQuery });
    void resolveInquiry(deepLinkQuery);
    // Run once per distinct deep-link term.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [deepLinkQuery]);

  // Live suggestions while typing (debounced, catalog-backed).
  useEffect(() => {
    const q = chatInput.trim();
    if (q.length < 2 || medicine) {
      setSuggestions([]);
      setActiveSuggestion(-1);
      return;
    }
    const controller = new AbortController();
    suggestAbortRef.current?.abort();
    suggestAbortRef.current = controller;
    const timer = window.setTimeout(() => {
      const params = new URLSearchParams({ q, limit: "6" });
      fetch(`/api/medicines/search?${params.toString()}`, { signal: controller.signal })
        .then((r) => (r.ok ? r.json() : null))
        .then((data) => {
          if (data) {
            setSuggestions((data.medicines ?? []) as MedicineDTO[]);
            setActiveSuggestion(-1);
          }
        })
        .catch(() => {});
    }, 180);
    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [chatInput, medicine]);

  const fetchPharmacyPage = useCallback(
    async (cursor: string | null, append: boolean, signal: AbortSignal) => {
      if (!medicine || !location) return;

      setSearching(true);
      setFailed(false);
      try {
        const params = new URLSearchParams({
          lat: String(location.lat),
          lng: String(location.lng),
          medicineId: medicine.id,
          radiusKm: String(radiusKm),
          limit: "20",
        });
        if (cursor) params.set("cursor", cursor);

        const res = await fetch(`/api/pharmacies/nearby?${params.toString()}`, { signal });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || tRef.current("home.searchFailed"));

        const next = (data.pharmacies ?? []) as NearbyPharmacyDTO[];
        setPharmacies((previous) => {
          if (!append) return next;
          const existing = new Set(previous.map((pharmacy) => pharmacy.id));
          return [...previous, ...next.filter((pharmacy) => !existing.has(pharmacy.id))];
        });
        setPharmacyCursor(data.pagination?.nextCursor ?? null);
        setHasMorePharmacies(Boolean(data.pagination?.hasMore));
      } catch (e: unknown) {
        if (e instanceof Error && e.name !== "AbortError") {
          setFailed(true);
          toast.error(e.message || tRef.current("common.error"));
        }
      } finally {
        if (!signal.aborted) setSearching(false);
      }
    },
    [medicine, location, radiusKm]
  );

  useEffect(() => {
    searchAbortRef.current?.abort();
    setSearching(false);
    setPharmacies([]);
    setPharmacyCursor(null);
    setHasMorePharmacies(false);
    setFailed(false);

    if (!medicine || !location) return;

    const controller = new AbortController();
    searchAbortRef.current = controller;
    void fetchPharmacyPage(null, false, controller.signal);

    return () => controller.abort();
  }, [fetchPharmacyPage, medicine, location, radiusKm]);

  /* --------------------------------- answer in-thread when results land */
  useEffect(() => {
    if (!medicine || searching) return;
    const key = `${medicine.id}|${radiusKm}|${failed ? "err" : "ok"}`;
    if (lastResultKeyRef.current === key) return;
    lastResultKeyRef.current = key;

    if (failed) {
      pushMsg({ kind: "assistant", textKey: "home.searchFailedBody" });
      return;
    }
    if (pharmacies.length === 0) {
      pushMsg({
        kind: "assistant",
        textKey: "chat.noPharmacies",
        params: { km: radiusKm, name: medicine.genericName },
      });
      return;
    }
    const sorted = [...pharmacies].sort((a, b) => a.distanceKm - b.distanceKm);
    const best = sorted.find((p) => p.stockStatus === "in-stock") ?? sorted[0];
    pushMsg({
      kind: "results",
      medicine,
      totalCount: pharmacies.length,
      items: sorted.slice(0, 5),
      bestId: best.id,
    });
    setActivePharmacyId(best.id);
    setRouteToId(best.id);
  }, [medicine, searching, failed, pharmacies, radiusKm, pushMsg]);

  const loadMorePharmacies = useCallback(() => {
    if (!hasMorePharmacies || !pharmacyCursor || searching) return;
    const controller = new AbortController();
    searchAbortRef.current?.abort();
    searchAbortRef.current = controller;
    void fetchPharmacyPage(pharmacyCursor, true, controller.signal);
  }, [fetchPharmacyPage, hasMorePharmacies, pharmacyCursor, searching]);

  async function handleRequest(pharmacy: NearbyPharmacyDTO) {
    if (!session) {
      toast.error(t("card.requestLogin"));
      router.push("/login?next=/");
      return;
    }
    if (session.user.role !== "PATIENT") {
      toast.error(t("card.requestPatientsOnly"));
      return;
    }
    setRequestingId(pharmacy.id);
    try {
      const res = await fetch("/api/requests", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          pharmacyId: pharmacy.pharmacyId,
          locationId: pharmacy.id,
          medicineId: pharmacy.medicine.id,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || t("card.requestFailed"));
      toast.success(t("card.requestSentTo", { name: pharmacy.name }));
      setTimeout(() => router.push(`/chat/${data.request.id}`), 700);
    } catch (e: unknown) {
      toast.error(e instanceof Error ? e.message : t("common.error"));
    } finally {
      setRequestingId(null);
    }
  }

  const scrollToResults = () => {
    resultsRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  };

  const showRoute = (pharmacy: NearbyPharmacyDTO) => {
    setActivePharmacyId(pharmacy.id);
    setRouteToId(pharmacy.id);
    if (typeof window !== "undefined" && window.innerWidth < 1024) {
      setActiveTab("map");
    }
    scrollToResults();
  };

  const clearChatMedicine = () => {
    setMedicine(null);
    setRouteToId(null);
    setActivePharmacyId(null);
    lastResultKeyRef.current = null;
    pushMsg({ kind: "assistant", textKey: "chat.askAgain" });
  };

  const filterControls = (variant: "inline" | "sheet") => (
    <>
      <ChipGroup label={t("home.radius")} icon={<SlidersHorizontal className="h-3 w-3" />}>
        {RADII.map((r) => (
          <Chip
            key={r}
            size={variant === "sheet" ? "md" : "sm"}
            selected={radiusKm === r}
            onClick={() => setRadiusKm(r)}
          >
            {r} km
          </Chip>
        ))}
      </ChipGroup>

      <ChipGroup label={t("home.filter")} icon={<Filter className="h-3 w-3" />}>
        <Chip tone="accent" size={variant === "sheet" ? "md" : "sm"} selected={filterVerifiedOnly} onClick={() => setFilterVerifiedOnly((v) => !v)}>
          <BadgeCheck className="h-3.5 w-3.5" aria-hidden="true" />
          {t("home.verifiedOnly")}
        </Chip>
        <Chip tone="accent" size={variant === "sheet" ? "md" : "sm"} selected={filterInStockOnly} onClick={() => setFilterInStockOnly((v) => !v)}>
          <PackageCheck className="h-3.5 w-3.5" aria-hidden="true" />
          {t("home.inStockOnly")}
        </Chip>
        <Chip tone="accent" size={variant === "sheet" ? "md" : "sm"} selected={filterOpenNow} onClick={() => setFilterOpenNow((v) => !v)}>
          <Clock className="h-3.5 w-3.5" aria-hidden="true" />
          {t("home.openNowOnly")}
        </Chip>
      </ChipGroup>

      <ChipGroup label={t("home.sort")} icon={<ArrowDownUp className="h-3 w-3" />}>
        {(
          [
            ["nearest", t("home.sortNearest")],
            ["cheapest", t("home.sortCheapest")],
          ] as const
        ).map(([value, label]) => (
          <Chip key={value} size={variant === "sheet" ? "md" : "sm"} selected={sortBy === value} onClick={() => setSortBy(value)}>
            {label}
          </Chip>
        ))}
      </ChipGroup>
    </>
  );

  const firstName = session?.user.name?.split(" ")[0] || "there";
  const isPatient = !session || session.user.role === "PATIENT";

  const renderMessage = (msg: ChatMsg) => {
    if (msg.kind === "user") {
      return (
        <div key={msg.id} className="ml-auto max-w-[85%] rounded-2xl rounded-br-md bg-accent px-3.5 py-2.5 text-sm leading-relaxed text-accent-fg">
          {msg.text}
        </div>
      );
    }
    if (msg.kind === "options") {
      return (
        <div key={msg.id} className="flex max-w-[92%] items-start gap-2">
          <span className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-lg bg-accent-soft"><Pill className="h-3.5 w-3.5 text-accent" aria-hidden="true" /></span>
          <div className="rounded-2xl rounded-bl-md bg-surface-sunken px-3.5 py-2.5">
            <p className="text-sm text-fg-muted">{t("chat.didYouMean")}</p>
            <div className="mt-2 flex flex-wrap gap-1.5">
              {msg.options.map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => applyMedicine(opt)}
                  className="inline-flex min-h-9 items-center rounded-full border border-line bg-surface px-3 py-1.5 text-xs font-semibold text-fg transition-colors hover:border-accent/40 hover:bg-accent-soft hover:text-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-ring"
                >
                  {medLabel(opt)}
                  {opt.brandName ? <span className="ml-1 text-fg-subtle">· {opt.brandName}</span> : null}
                </button>
              ))}
            </div>
          </div>
        </div>
      );
    }
    if (msg.kind === "results") {
      const best = msg.items.find((p) => p.id === msg.bestId) ?? msg.items[0];
      return (
        <div key={msg.id} className="flex max-w-[96%] items-start gap-2">
          <span className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-lg bg-accent-soft"><Pill className="h-3.5 w-3.5 text-accent" aria-hidden="true" /></span>
          <div className="min-w-0 flex-1 rounded-2xl rounded-bl-md bg-surface-sunken px-3.5 py-3">
            {best && (
              <p className="text-sm leading-relaxed text-fg">
                {t("chat.foundSummary", {
                  count: msg.totalCount,
                  name: msg.medicine.genericName,
                  pharmacy: best.name,
                  distance: fmtDistance(best.distanceKm),
                  quantity: best.quantity,
                })}
              </p>
            )}
            <ul className="mt-2.5 divide-y divide-line">
              {msg.items.map((p) => (
                <li
                  key={p.id}
                  className={cn(
                    "flex items-center gap-2 py-2.5",
                    p.id === routeToId && "-mx-2 rounded-lg bg-accent-soft px-2"
                  )}
                >
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-semibold text-fg">
                      <Link href={`/pharmacies/${p.id}`} className="rounded transition-colors hover:text-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-ring">
                        {p.name}
                      </Link>
                      {p.verified && (
                        <span className="ml-1.5 inline-flex items-center gap-0.5 rounded-full bg-sky-50 px-1.5 py-px align-middle text-[10px] font-bold text-sky-700 ring-1 ring-inset ring-sky-600/20 dark:bg-sky-500/10 dark:text-sky-300">
                          <BadgeCheck className="h-3 w-3" aria-hidden="true" />
                          {t("badge.verified")}
                        </span>
                      )}
                    </p>
                    <p className="tabular truncate text-xs text-fg-muted">
                      <span className="font-bold text-accent">{fmtDistance(p.distanceKm)}</span>
                      {" · "}
                      {t("card.quantityLabel", { count: p.quantity })}
                      {p.mrp != null ? ` · ${locale === "ne" ? "रू." : "Rs."} ${p.mrp}` : ""}
                      {p.stockStatus !== "in-stock" && (
                        <span className="ml-1.5">
                          <StockBadge status={p.stockStatus} />
                        </span>
                      )}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => showRoute(p)}
                    aria-label={t("chat.routeTo", { name: p.name })}
                    className="inline-flex h-9 shrink-0 items-center gap-1 rounded-lg bg-accent px-2.5 text-xs font-semibold text-accent-fg transition-colors hover:bg-accent-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-ring"
                  >
                    <Navigation className="h-3.5 w-3.5" aria-hidden="true" />
                    <span className="hidden sm:inline">{t("chat.showRoute")}</span>
                  </button>
                  <a
                    href={`tel:${p.phone.replace(/[^+\d]/g, "")}`}
                    aria-label={t("card.callAria", { name: p.name })}
                    className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-line bg-surface text-fg-muted transition-colors hover:bg-surface-sunken hover:text-fg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-ring"
                  >
                    <Phone className="h-4 w-4" aria-hidden="true" />
                  </a>
                </li>
              ))}
            </ul>
          </div>
        </div>
      );
    }
    const text = msg.kind === "greeting" ? t("chat.greeting") : t(msg.textKey, msg.params);
    return (
      <div key={msg.id} className="flex max-w-[92%] items-start gap-2">
        <span className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-lg bg-accent-soft"><Pill className="h-3.5 w-3.5 text-accent" aria-hidden="true" /></span>
        <div className="rounded-2xl rounded-bl-md bg-surface-sunken px-3.5 py-2.5 text-sm leading-relaxed text-fg">
          {text}
        </div>
      </div>
    );
  };

  return (
    <div className="flex flex-col pb-14 sm:pb-24">
      {/* ------------------------------------------------------------ Chat hero */}
      <section className="relative overflow-hidden">
        <div className="mesh pointer-events-none absolute inset-0" aria-hidden="true" />

        <Container className="relative pb-12 pt-10 sm:pt-14">
          <div className="mx-auto max-w-3xl text-center">
            {session ? (
              <>
                <p className="eyebrow justify-center">{t("home.welcomeBack")}</p>
                <h1 className="headline mt-3 font-display text-3xl font-semibold text-fg sm:text-5xl">
                  {t("home.greeting", { name: firstName })}
                </h1>
              </>
            ) : (
              <>
                <span className="inline-flex items-center gap-2 rounded-full border border-line bg-surface/70 px-3 py-1 text-[11px] font-semibold text-fg-muted backdrop-blur">
                  <span className="relative flex h-1.5 w-1.5" aria-hidden="true">
                    <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-500 opacity-75" />
                    <span className="relative inline-flex h-1.5 w-1.5 rounded-full bg-emerald-500" />
                  </span>
                  {stats
                    ? t("home.liveNetwork", { count: stats.verifiedPharmacies })
                    : t("home.liveNetworkUnknown")}
                </span>
                <h1 className="headline mt-4 font-display text-3xl font-semibold text-fg sm:text-5xl">
                  {t("chat.heading")}
                </h1>
              </>
            )}
            <p className="lede mx-auto mt-3 max-w-[56ch] text-sm text-fg-muted sm:text-base">
              {t("chat.subheading")}
            </p>

          </div>

          {/* Chat panel — the whole patient flow starts here. */}
          <div className="surface mx-auto mt-8 max-w-3xl overflow-hidden shadow-card-hover">
            <div className="flex items-center gap-2.5 border-b border-line px-4 py-3">
              <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-accent-soft">
                <Pill className="h-4.5 w-4.5 text-accent" aria-hidden="true" />
              </span>
              <div className="min-w-0 flex-1 text-left">
                <p className="truncate text-sm font-semibold text-fg">{t("chat.assistantName")}</p>
                <p className="truncate text-[11px] text-fg-muted">
                  {stats
                    ? t("home.liveNetwork", { count: stats.verifiedPharmacies })
                    : t("home.liveNetworkUnknown")}
                </p>
              </div>
              {medicine && (
                <button
                  type="button"
                  onClick={clearChatMedicine}
                  className="inline-flex min-h-9 shrink-0 items-center gap-1 rounded-full bg-accent-soft px-2.5 py-1 text-xs font-semibold text-accent transition-colors hover:bg-accent-soft/70 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-ring"
                >
                  {medLabel(medicine)}
                  <X className="h-3.5 w-3.5" aria-hidden="true" />
                  <span className="sr-only">{t("search.clear")}</span>
                </button>
              )}
            </div>

            <div
              ref={threadRef}
              role="log"
              aria-live="polite"
              aria-label={t("chat.assistantName")}
              className="custom-scrollbar flex max-h-[380px] flex-col gap-2.5 overflow-y-auto px-4 py-4"
            >
              {messages.map(renderMessage)}
              {(searching || resolving) && (
                <div className="flex items-center gap-2 text-xs text-fg-muted">
                  <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                  {t("chat.asking")}
                </div>
              )}
            </div>

            {messages.length <= 1 && !medicine && (
              <div className="flex flex-wrap items-center gap-1.5 px-4 pb-1">
                <span className="flex items-center gap-1 pr-1 text-[11px] font-semibold text-fg-subtle">
                  <Sparkles className="h-3 w-3" aria-hidden="true" />
                  {t("home.tryOneOf")}
                </span>
                {QUICK_PICKS.map((name) => (
                  <button
                    key={name}
                    type="button"
                    onClick={() => submitQuickPick(name)}
                    disabled={resolving}
                    className="inline-flex min-h-9 items-center rounded-full border border-line bg-surface px-2.5 py-1.5 text-[11px] font-medium text-fg-muted transition-colors hover:border-accent/40 hover:bg-accent-soft hover:text-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-ring disabled:opacity-50"
                  >
                    {name}
                  </button>
                ))}
              </div>
            )}

            <form
              className="relative flex items-center gap-2 px-4 pb-4 pt-2"
              onSubmit={(e) => {
                e.preventDefault();
                submitChat();
              }}
            >
              {suggestOpen && suggestions.length > 0 && !medicine && (
                <ul
                  id="medicine-suggestions"
                  role="listbox"
                  aria-label={t("search.suggestions")}
                  className="absolute inset-x-4 bottom-full z-20 mb-2 max-h-56 overflow-y-auto rounded-2xl border border-line bg-surface p-1.5 shadow-overlay"
                >
                  {suggestions.map((s, suggestionIndex) => (
                    <li key={s.id}>
                      <button
                        type="button"
                        id={`medicine-suggestion-${s.id}`}
                        role="option"
                        aria-selected={activeSuggestion === suggestionIndex}
                        onMouseDown={(e) => e.preventDefault()}
                        onMouseEnter={() => setActiveSuggestion(suggestionIndex)}
                        onClick={() => applyMedicine(s, { alreadyMessaged: true })}
                        className={cn(
                          "flex w-full items-center justify-between gap-3 rounded-xl px-3 py-2 text-left transition-colors hover:bg-surface-sunken focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-ring",
                          activeSuggestion === suggestionIndex && "bg-accent-soft"
                        )}
                      >
                        <span className="min-w-0">
                          <span className="block truncate text-sm font-medium text-fg">{s.genericName}</span>
                          <span className="block truncate text-xs text-fg-muted">
                            {[s.brandName, s.strength, s.manufacturer].filter(Boolean).join(" · ")}
                          </span>
                        </span>
                        <span className="tabular shrink-0 text-xs text-fg-subtle">{s.strength}</span>
                      </button>
                    </li>
                  ))}
                </ul>
              )}
              <label htmlFor="chat-inquiry" className="sr-only">
                {t("search.label")}
              </label>
              <input
                id="chat-inquiry"
                type="text"
                role="combobox"
                aria-autocomplete="list"
                aria-haspopup="listbox"
                aria-expanded={suggestOpen && suggestions.length > 0}
                aria-controls="medicine-suggestions"
                aria-activedescendant={
                  activeSuggestion >= 0 ? `medicine-suggestion-${suggestions[activeSuggestion]?.id}` : undefined
                }
                value={chatInput}
                autoComplete="off"
                placeholder={t("chat.askPlaceholder")}
                onChange={(e) => {
                  setChatInput(e.target.value);
                  setActiveSuggestion(-1);
                  setSuggestOpen(true);
                }}
                onFocus={() => setSuggestOpen(true)}
                onBlur={() => window.setTimeout(() => setSuggestOpen(false), 120)}
                onKeyDown={(e) => {
                  if (e.key === "Escape") {
                    setSuggestOpen(false);
                    setActiveSuggestion(-1);
                    return;
                  }
                  if (suggestions.length === 0) return;
                  if (e.key === "ArrowDown") {
                    e.preventDefault();
                    setSuggestOpen(true);
                    setActiveSuggestion((current) => (current + 1) % suggestions.length);
                  } else if (e.key === "ArrowUp") {
                    e.preventDefault();
                    setSuggestOpen(true);
                    setActiveSuggestion((current) =>
                      current <= 0 ? suggestions.length - 1 : current - 1
                    );
                  } else if (e.key === "Enter" && activeSuggestion >= 0) {
                    e.preventDefault();
                    const selected = suggestions[activeSuggestion];
                    if (selected) applyMedicine(selected, { alreadyMessaged: true });
                  }
                }}
                className="h-11 min-w-0 flex-1 rounded-full border border-line bg-surface px-4 text-sm text-fg placeholder:text-fg-subtle focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-ring"
              />
              <button
                type="submit"
                disabled={resolving || !chatInput.trim()}
                aria-label={t("chat.send")}
                className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-accent text-accent-fg shadow-xs transition-colors hover:bg-accent-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-ring disabled:opacity-50"
              >
                {resolving ? (
                  <Loader2 className="h-4.5 w-4.5 animate-spin" aria-hidden="true" />
                ) : (
                  <Send className="h-4.5 w-4.5" aria-hidden="true" />
                )}
              </button>
            </form>
          </div>

          {/* Location + radius status */}
          <div className="mx-auto mt-4 flex max-w-3xl flex-wrap items-center justify-center gap-2">
            {locLoading ? (
              <span className="inline-flex items-center gap-2 rounded-full border border-line bg-surface px-3 py-1.5 text-xs text-fg-muted">
                <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                {t("home.detectingLocation")}
              </span>
            ) : location ? (
              <>
                <span className="inline-flex items-center gap-2 rounded-full border border-accent/25 bg-accent-soft px-3 py-1.5 text-xs font-medium text-accent">
                  <MapPin className="h-3.5 w-3.5" aria-hidden="true" />
                  <span className="tabular">
                    {location.lat.toFixed(3)}, {location.lng.toFixed(3)}
                  </span>
                  <span className="text-accent/60">·</span>
                  {t("home.withinKm", { km: radiusKm })}
                </span>
                <button
                  onClick={requestLocation}
                  className="inline-flex items-center gap-1 rounded-lg px-2 py-1.5 text-xs font-semibold text-fg-muted transition-colors hover:bg-surface-sunken hover:text-fg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-ring"
                >
                  <LocateFixed className="h-3.5 w-3.5" aria-hidden="true" />
                  {t("home.updateLocation")}
                </button>
              </>
            ) : error ? (
              <span className="inline-flex flex-wrap items-center gap-2 rounded-xl border border-amber-300/60 bg-amber-50 px-3 py-2 text-xs text-amber-900 dark:border-amber-500/25 dark:bg-amber-500/10 dark:text-amber-200">
                <ShieldAlert className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span className="min-w-[180px] flex-1">{error}</span>
                <button
                  onClick={requestLocation}
                  className="inline-flex shrink-0 items-center gap-1 rounded-md bg-surface px-2.5 py-1 text-xs font-semibold text-amber-900 transition-colors hover:bg-amber-100 dark:text-amber-100 dark:hover:bg-amber-500/20"
                >
                  <LocateFixed className="h-3 w-3" aria-hidden="true" />
                  {t("home.retry")}
                </button>
              </span>
            ) : (
              <button
                onClick={requestLocation}
                className="inline-flex items-center gap-1.5 rounded-lg border border-line bg-surface px-3 py-1.5 text-xs font-semibold text-fg-muted transition-colors hover:border-line-strong hover:text-fg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-ring"
              >
                <Navigation className="h-3.5 w-3.5" aria-hidden="true" />
                {t("home.enableLocation")}
              </button>
            )}
          </div>

          {/* City browsing — directory pages by valley / hill / Terai city. */}
          {!medicine && (
            <div className="mx-auto mt-4 flex max-w-3xl flex-wrap items-center justify-center gap-1.5">
              <span className="flex items-center gap-1 pr-1 text-[11px] font-semibold text-fg-subtle">
                <MapPin className="h-3 w-3" aria-hidden="true" />
                {t("home.browseCity")}
              </span>
              {FEATURED_CITIES.map((city) => (
                <Link
                  key={city.slug}
                  href={`/pharmacies/in/${city.slug}`}
                  className="inline-flex min-h-9 items-center rounded-full border border-line bg-surface/80 px-2.5 py-1.5 text-[11px] font-medium text-fg-muted backdrop-blur transition-colors hover:border-accent/40 hover:bg-accent-soft hover:text-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-ring"
                >
                  {city.name}
                </Link>
              ))}
              <Link
                href="/pharmacies"
                className="rounded-full px-2 py-1 text-[11px] font-semibold text-accent transition-colors hover:text-accent-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-ring"
              >
                {t("dir.title")}
              </Link>
            </div>
          )}
        </Container>
      </section>

      {/* ------------------------------------------------------------ Emergency */}
      {emergency && medicine && pharmacies.length > 0 && (
        <Container className="pt-8">
          <div className="overflow-hidden rounded-2xl border border-red-300/70 bg-red-50 dark:border-red-500/30 dark:bg-red-950/40">
            <div className="flex items-center justify-between gap-3 border-b border-red-300/70 px-4 py-3 dark:border-red-500/25 sm:px-5">
              <p className="flex items-center gap-2 text-xs font-bold uppercase tracking-[0.14em] text-red-700 dark:text-red-300">
                <Siren className="h-4 w-4" aria-hidden="true" />
                {t("home.emergencyTitle")}
              </p>
              <button
                onClick={() => setEmergency(false)}
                className="rounded-lg p-1.5 text-red-600 transition-colors hover:bg-red-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-500/40 dark:text-red-300 dark:hover:bg-red-500/15"
                aria-label={t("home.exitEmergency")}
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
            <div className="divide-y divide-red-200/70 dark:divide-red-500/20">
              {[...visiblePharmacies]
                .sort((a, b) => a.distanceKm - b.distanceKm)
                .slice(0, 3)
                .map((p, i) => (
                  <div key={p.id} className="flex items-center gap-3 px-4 py-3.5 sm:px-5">
                    <span className="tabular flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-surface text-xs font-bold text-fg ring-1 ring-line">
                      {i + 1}
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-semibold text-fg">
                        {p.name}
                        {p.branchName ? ` · ${p.branchName}` : ""}
                      </p>
                      <p className="tabular truncate text-xs text-fg-muted">
                        {p.distanceKm.toFixed(1)} km
                        {p.mrp != null ? ` · ${locale === "ne" ? "रू." : "Rs."} ${p.mrp}` : ""}
                        {p.quantity > 0 ? ` · ${t("card.quantityLabel", { count: p.quantity })}` : ""}
                      </p>
                    </div>
                    <a
                      href={`tel:${p.phone.replace(/[^+\d]/g, "")}`}
                      className="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-lg bg-red-600 px-3.5 text-xs font-bold text-white transition-colors hover:bg-red-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-500 focus-visible:ring-offset-2 dark:bg-red-600 dark:hover:bg-red-500"
                    >
                      <Phone size={14} />
                      {t("card.call")}
                    </a>
                  </div>
                ))}
            </div>
          </div>
        </Container>
      )}

      {/* -------------------------------------------------------------- Results */}
      <Container wide as="section" className="scroll-mt-24 pt-10 sm:pt-14">
        <div ref={resultsRef} id="pharmacies" className="scroll-mt-24">
          <div className="mb-5 flex flex-col gap-4 sm:mb-6">
            <div className="flex flex-wrap items-end justify-between gap-x-4 gap-y-3">
              <div className="min-w-0">
                <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-fg-subtle">
                  {t("home.resultsEyebrow")}
                </p>
                <h2 className="headline mt-1 font-display text-2xl text-fg sm:text-3xl">
                  {medicine ? (
                    <span className="truncate">
                      {t("home.whoHolds")}{" "}
                      <span className="italic text-accent">{medicine.genericName}</span>
                    </span>
                  ) : (
                    <span className="text-fg-subtle">{t("home.readyPrompt")}</span>
                  )}
                </h2>
                {medicine && (
                  <p className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-fg-muted" aria-live="polite">
                    {searching ? (
                      <span className="inline-flex items-center gap-2">
                        <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                        {t("home.searchingWithin", { km: radiusKm })}
                      </span>
                    ) : failed ? (
                      <span className="text-red-600 dark:text-red-400">{t("home.searchFailed")}</span>
                    ) : (
                      <span className="tabular">
                        {t("home.foundCount", { count: visiblePharmacies.length })}
                        {sortBy === "cheapest" && (
                          <span className="font-semibold text-fg"> · {t("home.sortCheapest")}</span>
                        )}
                      </span>
                    )}
                    {medicine.brandName && (
                      <span className="truncate text-xs text-fg-subtle">
                        {medicine.brandName} · {medicine.strength}
                      </span>
                    )}
                  </p>
                )}
              </div>

              <div className="flex flex-wrap items-center justify-end gap-2">
                {medicine && (
                  <Button variant="secondary" size="sm" onClick={() => setFiltersOpen(true)} className="sm:hidden">
                    <SlidersHorizontal className="h-3.5 w-3.5" aria-hidden="true" />
                    {t("home.filters")}
                    {activeFilterCount > 0 && (
                      <span className="tabular ml-0.5 rounded-full bg-accent px-1.5 py-0.5 text-[10px] font-bold text-accent-fg">
                        {activeFilterCount}
                      </span>
                    )}
                  </Button>
                )}

                {medicine && (
                  <Chip tone="danger" size="sm" selected={emergency} onClick={() => setEmergency((v) => !v)}>
                    <Siren className="h-3.5 w-3.5" aria-hidden="true" />
                    {t("home.emergency")}
                  </Chip>
                )}

                {mapAvailable && (
                  <div className="flex rounded-xl border border-line bg-surface p-0.5" role="group" aria-label={t("home.viewMode")}>
                    <button
                      type="button"
                      aria-pressed={activeView === "list"}
                      onClick={() => setActiveTab("list")}
                      className={cn(
                        "inline-flex items-center gap-1.5 rounded-[0.625rem] px-3 py-1.5 text-xs font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-ring",
                        activeView === "list" ? "bg-surface-sunken text-fg" : "text-fg-subtle hover:text-fg"
                      )}
                    >
                      <List className="h-3.5 w-3.5" aria-hidden="true" />
                      {t("home.listView")}
                    </button>
                    <button
                      type="button"
                      aria-pressed={activeView === "map"}
                      onClick={() => setActiveTab("map")}
                      className={cn(
                        "inline-flex items-center gap-1.5 rounded-[0.625rem] px-3 py-1.5 text-xs font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-ring",
                        activeView === "map" ? "bg-surface-sunken text-fg" : "text-fg-subtle hover:text-fg"
                      )}
                    >
                      <MapIcon className="h-3.5 w-3.5" aria-hidden="true" />
                      {t("home.mapView")}
                    </button>
                  </div>
                )}
              </div>
            </div>

            {medicine && pharmacies.length > 0 && (
              <div className="hidden flex-wrap items-center gap-x-5 gap-y-3 rounded-2xl border border-line bg-surface px-4 py-3 sm:flex">
                {filterControls("inline")}
                {(filterVerifiedOnly || filterInStockOnly || filterOpenNow || sortBy === "cheapest") && (
                  <Button
                    variant="ghost"
                    size="xs"
                    onClick={() => {
                      setFilterVerifiedOnly(false);
                      setFilterInStockOnly(false);
                      setFilterOpenNow(false);
                      setSortBy("nearest");
                    }}
                    className="ml-auto"
                  >
                    {t("common.clearFilters")}
                  </Button>
                )}
              </div>
            )}

            {medicine && !location && !locLoading && (
              <p className="inline-flex items-center gap-1.5 rounded-lg bg-amber-50 px-2.5 py-1.5 text-xs text-amber-800 dark:bg-amber-500/10 dark:text-amber-300">
                <MapPin className="h-3.5 w-3.5" aria-hidden="true" />
                {t("home.enableLocationForDistance")}
              </p>
            )}
          </div>

          <div className={cn("grid gap-6 lg:gap-8", mapAvailable && "lg:grid-cols-12")}>
            <div
              className={cn(mapAvailable && "lg:col-span-5", "space-y-4", listVisible ? "block" : "hidden lg:block")}
              role="region"
              aria-label={t("home.listView")}
              aria-live="polite"
              aria-busy={searching}
            >
              {searching && <ListSkeleton count={3} />}

              {!searching && failed && (
                <EmptyState
                  tone="error"
                  icon={ShieldAlert}
                  title={t("home.searchFailed")}
                  body={t("home.searchFailedBody")}
                  action={
                    <Button
                      onClick={() => {
                        const controller = new AbortController();
                        searchAbortRef.current = controller;
                        void fetchPharmacyPage(null, false, controller.signal);
                      }}
                    >
                      {t("common.retry")}
                    </Button>
                  }
                />
              )}

              {!searching && !failed && medicine && pharmacies.length === 0 && (
                <EmptyState
                  icon={ShieldAlert}
                  title={t("home.empty.title")}
                  body={t("home.empty.body", { km: radiusKm })}
                  action={
                    <>
                      <ChipGroup label={t("home.radius")} icon={<SlidersHorizontal className="h-3 w-3" />}>
                        {[5, 10, 20].map((r) => (
                          <Chip key={r} selected={radiusKm === r} onClick={() => setRadiusKm(r)}>
                            {r} km
                          </Chip>
                        ))}
                      </ChipGroup>
                      {isPatient && (
                        <Link href="/how-it-works" className={buttonClasses({ variant: "secondary" })}>
                          {t("home.empty.learnMore")}
                        </Link>
                      )}
                    </>
                  }
                />
              )}

              {!searching && !failed && (
                <div
                  className={cn(
                    "space-y-3 sm:space-y-4",
                    lite ? "overflow-visible" : "max-h-[70vh] overflow-y-auto lg:sticky lg:top-24 lg:max-h-[calc(100dvh-8rem)]"
                  )}
                >
                  {(emergency && medicine ? [] : visiblePharmacies).map((p, i) => (
                    <div
                      key={p.id}
                      className={lite ? undefined : "animate-rise motion-reduce:animate-none"}
                      style={lite ? undefined : { animationDelay: `${Math.min(i, 8) * 45}ms` }}
                    >
                      <div
                        ref={(el) => {
                          pharmacyRefs.current[p.id] = el;
                        }}
                        onMouseEnter={() => setActivePharmacyId(p.id)}
                        onMouseLeave={() => setActivePharmacyId((cur) => (cur === p.id ? null : cur))}
                      >
                        <PharmacyCard
                          pharmacy={p}
                          onRequest={handleRequest}
                          requesting={requestingId === p.id}
                          canRequest={isPatient}
                          highlighted={activePharmacyId === p.id}
                          userLocation={location}
                          lite={lite}
                        />
                      </div>
                    </div>
                  ))}
                </div>
              )}

              {!searching && !failed && visiblePharmacies.length === 0 && pharmacies.length > 0 && (
                <EmptyState
                  icon={Filter}
                  title={t("home.filteredOut.title")}
                  body={t("home.filteredOut.body")}
                  action={
                    <Button
                      variant="secondary"
                      onClick={() => {
                        setFilterVerifiedOnly(false);
                        setFilterInStockOnly(false);
                        setFilterOpenNow(false);
                      }}
                    >
                      {t("common.clearFilters")}
                    </Button>
                  }
                />
              )}

              {!searching && hasMorePharmacies && pharmacyCursor && (
                <Button variant="outline" block onClick={loadMorePharmacies} disabled={searching}>
                  {t("home.loadMore")}
                </Button>
              )}
            </div>

            {mapAvailable && (
              <div
                className={cn(
                  "relative h-[420px] overflow-hidden rounded-2xl border border-line shadow-card sm:h-[520px] lg:sticky lg:top-24 lg:h-[calc(100dvh-8rem)] lg:col-span-7",
                  activeView === "list" ? "hidden lg:block" : "block"
                )}
                role="region"
                aria-label={t("home.mapView")}
              >
                <MapViewClient
                  userLocation={location}
                  pharmacies={pharmacies}
                  activePharmacyId={activePharmacyId}
                  onSelectPharmacy={setActivePharmacyId}
                  routeToId={routeToId}
                />

                {!medicine && (
                  <div className="absolute inset-0 z-10 flex items-center justify-center bg-canvas/60 p-4 backdrop-blur-[2px] sm:p-6">
                    <div className="w-full max-w-sm rounded-2xl border border-line bg-surface p-6 text-center shadow-overlay">
                      <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-2xl bg-accent-soft text-accent">
                        <Search className="h-5 w-5" aria-hidden="true" />
                      </div>
                      <h3 className="text-base font-semibold text-fg">{t("home.mapOverlay.title")}</h3>
                      <p className="mt-1 text-sm text-fg-muted">{t("home.mapOverlay.body")}</p>
                      <p className="mt-3 text-xs font-semibold text-accent">{t("home.mapOverlay.hint")}</p>
                    </div>
                  </div>
                )}

                {medicine && pharmacies.length > 0 && (
                  <div className="absolute bottom-3 left-3 right-3 z-10 flex items-center gap-2 rounded-xl border border-line bg-surface/95 px-3 py-2 text-xs font-medium text-fg-muted shadow-popover backdrop-blur sm:left-4 sm:right-auto">
                    <span className="relative flex h-2 w-2 shrink-0" aria-hidden="true">
                      <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-500 opacity-75" />
                      <span className="relative inline-flex h-2 w-2 rounded-full bg-emerald-500" />
                    </span>
                    <span className="truncate">{t("home.mapSummary", { count: pharmacies.length, name: medicine.genericName })}</span>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      </Container>

      <Sheet
        open={filtersOpen}
        onClose={() => setFiltersOpen(false)}
        title={t("home.refine")}
        description={medicine ? medicine.genericName : undefined}
        footer={
          <Button block onClick={() => setFiltersOpen(false)}>
            {t("home.showResults", { count: visiblePharmacies.length })}
          </Button>
        }
      >
        <div className="flex flex-col gap-4">{filterControls("sheet")}</div>
      </Sheet>
    </div>
  );
}
