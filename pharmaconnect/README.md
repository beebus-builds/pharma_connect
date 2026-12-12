<div align="center">

# PharmaConnect — Web App

### नमस्ते — find your medicine, right here in Nepal

Medicine-availability search with a **true 3D map**: live stock from verified
pharmacies, requests and realtime chat with the counter.

[← Root README](../README.md) · [Realtime service](realtime/README.md)

![Next.js](https://img.shields.io/badge/Next.js-16.2-111827?style=for-the-badge)
![React](https://img.shields.io/badge/React-19.2-149ECA?style=for-the-badge&logo=react&logoColor=white)
![MapLibre 3D](https://img.shields.io/badge/Map-3D%20MapLibre-B22234?style=for-the-badge)
![PostgreSQL](https://img.shields.io/badge/PostgreSQL-Neon%20%2B%20PostGIS-336791?style=for-the-badge&logo=postgresql&logoColor=white)

</div>

## ✨ Highlights

- 🔍 Shared medicine catalog with trigram autocomplete; nearby results in list + **3D map** views
- 🏥 Verified pharmacy storefronts with live stock, expiry, MRP and contact links
- 💬 Realtime request chat (Socket.IO service in [`realtime/`](realtime/README.md))
- 📦 Inventory console: stock CRUD, low-stock alerts, CSV import/export, stock history
- 🗺️ **MapLibre GL 3D map** — pitched camera, extruded OSM buildings, pharmacy towers + 2D/3D toggle
- 🇳🇵 Nepali + English UI, BS calendar dates, lite mode for low-bandwidth networks

## 🛠️ Stack

| Area | Implementation |
|---|---|
| Framework | Next.js 16 App Router · React 19 · TypeScript |
| UI | Tailwind CSS design tokens · React Hook Form · Zod |
| Data | Neon PostgreSQL · Prisma · PostGIS geography + `pg_trgm` |
| Auth | NextAuth credentials, email verification, role-based (PATIENT / PHARMACY / ADMIN) |
| Map | MapLibre GL · CARTO Positron/Dark Matter vector styles |
| Storage / mail / pay | Vercel Blob · Nodemailer SMTP · Khalti |

## 🚀 Quickstart

**Requirements:** Node.js 20+, npm, a Neon PostgreSQL project.

```bash
npm ci
cp .env.example .env      # DATABASE_URL, DIRECT_URL, NEXTAUTH_SECRET, NEXTAUTH_URL
```

In the Neon SQL Editor:

```sql
CREATE EXTENSION IF NOT EXISTS postgis;
CREATE EXTENSION IF NOT EXISTS pg_trgm;
```

```bash
npm run prisma:deploy     # migrations (DIRECT_URL)
npm run prisma:generate
npm run dev               # http://localhost:3000
```

Chat needs the realtime service too — see [`realtime/README.md`](realtime/README.md) —
and `NEXT_PUBLIC_REALTIME_URL` pointing at it.

## 📜 Scripts

| Script | Purpose |
|---|---|
| `npm run dev` · `build` · `start` | Develop / build / serve |
| `npm run lint` · `typecheck` · `test` | Quality gates |
| `npm run check:bundle` | Homepage transfer budget (after a build) |
| `npm run icons:generate` | Regenerate PWA icons (pennant mark) |
| `npm run prisma:studio` | Database browser |

## 🌍 Deployment

- **Web → Vercel.** If the repo root is selected, set Root Directory to `pharmaconnect/`.
  `postinstall` runs `prisma generate`; run `prisma migrate deploy` against production first.
  Full env-var table: [root README](../README.md#-environment-variables).
- **Realtime → Render** via the root `render.yaml` blueprint — see
  [`realtime/README.md`](realtime/README.md).

## 📂 Layout

```text
src/
├── app/          pages + API route handlers
├── components/   nepal/ motifs · ui/ primitives · MapView (3D) · chat/ …
├── lib/          geo · i18n · nepalCulture · pharmacyMarker · inventory · plans …
├── hooks/        geolocation · lite mode · chat socket
└── types/
prisma/           schema + migrations
realtime/         Socket.IO service
scripts/          icons + bundle budget
```

<div align="center">

**Built for patients and pharmacies across Nepal.**

</div>
