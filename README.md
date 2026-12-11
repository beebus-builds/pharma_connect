<div align="center">

# 🇳🇵 PharmaConnect

### नमस्ते — *“Know which pharmacy has your medicine, right now.”*

**Nepal’s medicine-availability platform.** Search the shared catalog, see live stock at
verified pharmacies near you on a **3D map of the city**, request what’s missing,
and chat directly with the counter — no wasted trips, no empty-handed walk-backs.

[![CI](https://img.shields.io/github/actions/workflow/status/beebus-builds/pharma_connect/ci.yml?style=for-the-badge&label=CI)](https://github.com/beebus-builds/pharma_connect/actions/workflows/ci.yml)
![Next.js](https://img.shields.io/badge/Next.js-16.2-111827?style=for-the-badge)
![React](https://img.shields.io/badge/React-19.2-149ECA?style=for-the-badge&logo=react&logoColor=white)
![TypeScript](https://img.shields.io/badge/TypeScript-5.6-3178C6?style=for-the-badge&logo=typescript&logoColor=white)
![MapLibre 3D](https://img.shields.io/badge/Map-3D%20MapLibre-B22234?style=for-the-badge)
![PostgreSQL](https://img.shields.io/badge/PostgreSQL-Neon%20%2B%20PostGIS-336791?style=for-the-badge&logo=postgresql&logoColor=white)

[**Live network**](#-features) · [Quickstart](#-quickstart) · [3D map](#-the-3d-map) ·
[Design language](#-design-language-namaste-in-every-pixel) · [Contributing](#-contributing)

</div>

---

## ✨ Features

| | |
|---|---|
| 🔍 **Live medicine search** | Generic/brand autocomplete over one shared catalog, nearby results in list **and** 3D map views, radius + verified/in-stock/open-now filters, cheapest/nearest sort, emergency mode |
| 🏥 **Pharmacy storefronts** | Verified badges, live stock with expiry & MRP, photos, call/WhatsApp/Viber, directions — browsable by city from the Valley to the Terai |
| 💬 **Realtime chat** | Socket.IO threads per request with typing indicators, read state, prescription photos and an HTTP fallback |
| 📦 **Inventory console** | Stock CRUD, expiry dates, low-stock alerts, stock history, CSV import/export |
| 🛡️ **Trust & safety** | Licence verification queue, patient listing reports, public trust statistics, emergency `102` shortcuts |
| 📱 **Built for Nepal’s networks** | Lite mode drops the map/photos/animation for 2G, offline catalog caching, Nepali + English, BS calendar dates |

## 🏔️ The 3D map

The map is a **pitched MapLibre GL world**, not flat pins on tiles:

- Every OpenStreetMap building in the CARTO vector basemap is **extruded into a volume**
  (real `height` where mapped, `building:levels × 3.1 m` otherwise, ×1.8 exaggeration)
- Each pharmacy is **its own extruded tower** — crimson when in stock, saffron when low,
  grey when out — plus a pitch-aligned isometric shopfront marker with a flag-blue
  pennant on verified counters
- **2D ⇄ 3D toggle**, compass/pitch controls, ground-pulse on the selected pharmacy,
  and full popup actions (call, directions, chat apps)
- Positron by day, Dark Matter by night — themed automatically

> The map is lazy-loaded and disabled entirely in lite mode, so it never costs
> low-bandwidth users a byte they didn’t ask for.

## 🎨 Design language: नमस्ते in every pixel

*“Lokta paper, Dhaka weave & Himalayan dawn”* — the UI is designed to feel like Nepal,
not like a generic SaaS dashboard that happens to be about Nepal.

| Swatch | Token | Source |
|---|---|---|
| 🟥 `#B22234` | `accent` | Flag crimson |
| 🟦 `#003893` | `nepal` | Flag border blue |
| 🟧 `#FF9900` | `marigold` | Sayapatri & the tilak |
| 🩷 `#C0265A` | `gurans` | Lali gurans, the national flower |
| 🟫 `#B4552D` | `terracotta` | Kathmandu Valley brick |
| 🟩 `#1B6B52` | `pine` | Terai & mid-hills |
| 🟨 `#BE8C16` | `turmeric` | Haldi |
| 🤍 `#FBF6EC` | `canvas` | Lokta paper |

Woven through it: the flag’s double-pennant logo, a Machhapuchhre Himalaya skyline,
dhaka-topi bands, lungta prayer-flag strips, Newari *aankhi jhyal* lattice, real
Devanagari type (Mukta + Noto Serif Devanagari), नमस्ते greetings, “Mechi to Mahakali”
city browsing, रू. pricing, BS (Bikram Sambat) dates and seasonal Dashain/Tihar greetings.

## 🛠️ Technology

| Area | Implementation |
|---|---|
| Web | Next.js 16 App Router, React 19, TypeScript |
| UI | Tailwind CSS (theme-token driven), custom primitives, React Hook Form + Zod |
| API | Next.js route handlers with Zod validation |
| Database | PostgreSQL on Neon, Prisma ORM, PostGIS + `pg_trgm` |
| Auth | NextAuth credentials sessions with email verification |
| Realtime | Express + Socket.IO (separate service in [`pharmaconnect/realtime/`](pharmaconnect/realtime/README.md)) |
| 3D map | MapLibre GL, CARTO basemap vector styles (Positron / Dark Matter) |
| Storage | Vercel Blob, local upload fallback for development |
| Payments | Khalti (NPR) |
| Email | Nodemailer over SMTP |
| Observability | Sentry |
| Testing | Vitest, ESLint + TypeScript CI, bundle-budget guard |

## 🚀 Quickstart

**Requirements:** Node.js 20+, npm, a Neon PostgreSQL project (SQL Editor access).

```bash
git clone https://github.com/beebus-builds/pharma_connect.git
cd pharma_connect/pharmaconnect
npm ci
cp .env.example .env        # fill DATABASE_URL, DIRECT_URL, NEXTAUTH_SECRET, NEXTAUTH_URL
```

Enable extensions in the Neon SQL Editor, then migrate & run:

```sql
CREATE EXTENSION IF NOT EXISTS postgis;
CREATE EXTENSION IF NOT EXISTS pg_trgm;
```

```bash
npm run prisma:deploy       # apply migrations (uses DIRECT_URL)
npm run prisma:generate
npm run dev                 # http://localhost:3000
```

**Realtime chat** is a separate service (`pharmaconnect/realtime/`, port 3001) —
see its [README](pharmaconnect/realtime/README.md). Set `NEXT_PUBLIC_REALTIME_URL`
in the web app to wherever it’s deployed.

### Useful commands

| Command | Does |
|---|---|
| `npm run dev` / `build` / `start` | Develop / build / serve |
| `npm run lint` · `npm run typecheck` · `npm test` | Quality gates |
| `npm run check:bundle` | Lite-mode transfer budget (run after a build) |
| `npm run icons:generate` | Regenerate PWA icons from the pennant mark |
| `npm run prisma:studio` | Browse the database |

## 🔑 Environment variables

See [`pharmaconnect/.env.example`](pharmaconnect/.env.example) for the full template.
The essentials:

| Variable | Required | Purpose |
|---|---|---|
| `DATABASE_URL` | ✅ | Neon pooled connection (runtime) |
| `DIRECT_URL` | ✅ migrations | Neon direct connection for Prisma Migrate |
| `NEXTAUTH_SECRET` · `NEXTAUTH_URL` | ✅ | Sessions, signed websocket tokens, canonical URL |
| `NEXT_PUBLIC_REALTIME_URL` | ✅ for chat | Browser-facing realtime service URL |
| `GEOSPATIC_MODE` | optional | `auto` · `postgis` · `bbox` spatial mode |
| `SMTP_*` | optional | Email delivery (verification, requests, alerts) |
| `BLOB_READ_WRITE_TOKEN` | production photos | Vercel Blob storage |
| `KHALTI_SECRET_KEY` · `KHALTI_BASE_URL` | payments | Khalti subscriptions |
| `REDIS_URL` | optional | Distributed rate limiting + Socket.IO scaling |

> Never commit `.env`. Use a Gmail App Password or a secrets manager for SMTP.

## 🗂️ Project structure

```text
pharmaconnect/
├── prisma/                 schema + PostGIS migrations
├── realtime/               Socket.IO chat service (Express)
├── scripts/                icon generator, bundle-budget check
└── src/
    ├── app/                routes (pages + API handlers)
    ├── components/
    │   ├── nepal/          pennant logo, Himalaya skyline, dhaka/prayer bands
    │   ├── ui/             Button, Card, Badge, Dialog, Tilt3D …
    │   └── MapView.tsx     the 3D MapLibre map
    ├── lib/                geo, i18n, nepalCulture (BS calendar), pharmacyMarker (3D art)
    ├── hooks/              geolocation, lite mode, chat socket
    └── types/
```

## 🧭 Delivery roadmap

**Shipped:** PostGIS spatial search · verified-pharmacy trust flow · inventory/expiry/CSV ·
realtime chat · nearby search with cursor pagination · Nepali localization · offline
lite mode · **the Nepalese design language and true 3D map**.

**Next:** Redis caching + BullMQ workers · PWA/offline catalog · SEO medicine/city pages ·
demand analytics & refill reminders · multi-branch pharmacies · OCR prescription intake ·
Expo mobile client · Playwright E2E + OpenTelemetry.

## 🔒 Security notes

- Keep `.env` local; rotate any exposed credential immediately.
- `DIRECT_URL` (non-pooler) is for migrations — never `prisma db push` against production.
- Secrets live in the deployment platform’s secret store, never in the repo.
- Review the realtime authorization boundary whenever adding a socket event.

## 🤝 Contributing

1. Branch from `main`; keep changes focused and migrations backward-compatible.
2. Run lint, typecheck, tests and a build before opening a PR.
3. Never commit credentials, `.env` files, or build output.

<div align="center">

**Made with सेवा in Nepal — for every counter from Mechi to Mahakali.** 🇳🇵

</div>
