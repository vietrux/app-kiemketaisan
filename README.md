# Lahukiemke — QR inventory (kiểm kê tài sản)

A self-hosted web app for inventorying ~5000 physical assets via printed QR
stickers. Staff scan the QR with a phone → land on the asset page → fill in
actual location / condition / notes / photos. Admins track progress and export
Excel.

## Tech

- **Next.js 16** (App Router) + TypeScript + Tailwind + shadcn/ui
- **Drizzle ORM** + **better-sqlite3** (WAL mode) — stores metadata in `./data/app.db`
- **MinIO** (S3-compatible) in Docker for images, accessed via `@aws-sdk/client-s3`
- **sharp** for image resize, **qrcode** + **pdf-lib** for batch QR PDF printing
- **exceljs** for export
- PIN-based auth with bcrypt, JWT cookies via `jose`, rate-limited login
- Package manager: **bun**

## Prerequisites

- [Bun](https://bun.sh/) (tested with 1.x)
- Docker + Docker Compose (for MinIO only; the Next.js app runs on host)

## Setup

```bash
# 1. Copy env
cp .env.example .env.local
# (optional) edit .env.local to set AUTH_SECRET, MinIO creds, APP_BASE_URL

# 2. Install deps (already run if you just cloned and built)
bun install

# 3. Start MinIO
docker compose up -d minio minio-init
# MinIO API: http://localhost:9000   Console: http://localhost:9001
# Default creds: minioadmin / minioadmin123   Bucket: inventory-images

# 4. Initialize database and seed users
bun run db:migrate
bun run db:seed

# 5. Run dev server
bun run dev
# → http://localhost:3000
```

### Seeded credentials

| Role         | Name           | PIN     |
|--------------|----------------|---------|
| Quản trị     | `Admin`        | `123456`|
| Kiểm kê viên | `Kiểm kê viên` | `000000`|

The seed script is idempotent — it will **not** overwrite existing users.
Change PINs from `/users` after first login.

## Useful scripts

```bash
bun run dev          # dev server (http://localhost:3000)
bun run build        # production build (also runs TypeScript check)
bun run start        # start production build
bun run db:generate  # generate new drizzle migration from schema
bun run db:migrate   # apply migrations
bun run db:seed      # seed default users
bun run db:push      # push schema directly (dev only)
```

## How to use the app

### Admin workflow

1. Login as Admin (PIN `123456`).
2. **Assets → Thêm tài sản** or **Nhập CSV** to bulk import.
   - CSV columns: `code, name, category, defaultLocation, purchaseDate, originalValue, notes`
3. Select assets → **In mã QR** (4 cols × 8 rows per A4 page).
   - Important: the QR URL uses `APP_BASE_URL` from `.env.local`.
     Set it to your LAN IP (e.g. `http://192.168.1.10:3000`) before printing
     so phones on the same network can open scanned links.
4. **Đợt kiểm kê → Tạo đợt mới** — choose scope (all / by category / manual).
5. Open the campaign → **Bắt đầu** to activate it.
6. Watch the progress dashboard.
7. **Xuất Excel** to download the results as `.xlsx`.

### Inspector (mod) workflow

1. Login as Kiểm kê viên (PIN `000000`).
2. Scan the QR on the asset with a phone camera → lands on `/a/{token}`
   (prompts login if not signed in).
3. Tap **Kiểm kê ngay** → fill form → snap photos → submit.
4. If already checked by someone, a mod cannot override (only admins can).

## Routes overview

| Path                       | Who       | Notes                            |
|----------------------------|-----------|----------------------------------|
| `/login`                   | public    | role + PIN                       |
| `/dashboard`               | auth      | KPIs + active campaigns          |
| `/assets`                  | auth      | list/search/filter/import/print  |
| `/assets/new`, `/:id/edit` | admin     |                                  |
| `/assets/:id`              | auth      | detail, images, history          |
| `/assets/print-qr?ids=...` | auth      | PDF QR grid                      |
| `/campaigns`               | auth      | list                             |
| `/campaigns/new`           | admin     | scope: all/category/manual       |
| `/campaigns/:id`           | auth      | progress + tabs + export         |
| `/campaigns/:id/export`    | auth      | Excel download                   |
| `/a/:qrToken`              | auth      | QR landing (mobile)              |
| `/a/:qrToken/check`        | auth      | mobile check form                |
| `/users`                   | admin     | create / reset PIN / delete      |
| `/api/img/:key`            | auth      | proxied image stream from MinIO  |

## Decisions / deviations

- **Next 16 instead of 15**: the shadcn preset `buFywKm` installs Next 16.1.7.
  Next 16 renames `middleware.ts` → `proxy.ts` (the exported function is now
  `proxy`). Everything else works the same.
- **shadcn `form` component**: the `buFywKm` preset registry doesn't include a
  `form` entry under that name. A standard shadcn-equivalent
  `components/ui/form.tsx` (React Hook Form + Label + Slot) was added by hand
  to match the project's `radix-ui` consolidated import style. (Not actually
  used at runtime since the forms use React state + server actions directly,
  but kept for future use.)
- **QR PDF text is ASCII-only**. `pdf-lib` + `Helvetica` can't render Vietnamese
  diacritics without embedding a custom TTF. The code + name on each QR label
  are diacritic-stripped for print. Asset data in the DB keeps full Vietnamese.
- **Rate limiter is in-memory** (Map keyed by IP). Single-instance only — fine
  for this self-hosted deployment.
- **Unique constraint on `(campaignId, assetId)`** in `inventory_checks`, not
  per-inspector. Admin can override with a new submission which deletes the
  previous row (and its images cascade).
- **Image storage**: client uploads via presigned PUT to MinIO directly, then a
  server action downloads it, runs `sharp` (resize 1600px, JPEG q80), and
  overwrites the same key. Reads go through `/api/img/[...key]` which
  auth-checks then streams the object from MinIO.
- **No zip export of images** (optional per brief, skipped).
- **papaparse** was added (not in original dep list) for CSV parsing.

## Troubleshooting

- **Cannot connect to MinIO**: ensure `docker compose up -d minio minio-init`
  succeeded and the bucket exists. Console at http://localhost:9001.
- **Phones can't open scanned QR**: `APP_BASE_URL` in `.env.local` must be a
  host the phone can reach (your LAN IP, not `localhost`). Restart dev server
  after changing.
- **PIN locked out**: 6 failed attempts within 15 minutes per IP → 15 min
  lockout. Restart the Next dev server to clear the in-memory map.

## Data locations

- `./data/app.db` — SQLite
- `./minio-data/` — MinIO object storage (gitignored)
- `./drizzle/` — generated migrations (committed)
