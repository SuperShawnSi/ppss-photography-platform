# PP@SS Photography Platform

PP@SS is a full-stack photography platform for portfolio presentation, archive navigation, content operations, and protected media delivery.

This public repository is a sanitized source-code release. Production environment files, deployment metadata, local build output, and private media assets are intentionally excluded.

## Why This Project Matters

PP@SS is more than a static portfolio site. It handles a realistic media workflow:

- Browser-side image processing before upload.
- EXIF extraction and structured metadata storage.
- Public thumbnails and protected original assets.
- Admin upload, publishing, tagging, category, and collection workflows.
- Searchable and shareable archive views driven by URL state.
- Supabase PostgreSQL data modeling and Cloudflare R2 object storage.

## Live Site

The deployed site is available at:

[https://photo.supershawnsi.com](https://photo.supershawnsi.com)

Some areas are access-gated because the platform stores private photography assets.

## Core Features

### Public Gallery

- Landing gallery and photo detail pages.
- Category navigation and archive search.
- Keyword, category, tag, focal-length, aperture, and sort filters.
- URL-driven filter state for shareable and restorable browsing.
- SEO metadata, sitemap, robots configuration, and app manifest.

### Admin Operations

- Admin login and protected dashboard.
- Photo upload, publish/unpublish, edit, and deletion workflows.
- Category and collection maintenance.
- Tag editing and many-to-many content organization.
- Dashboard signals for published content and site activity.

### Image Processing

- Browser-side compression.
- EXIF extraction.
- Thumbnail generation.
- Blur placeholder generation.
- Watermark application.
- Optional resource rebuild scripts for object storage.

### Storage and Access Control

- Supabase PostgreSQL for content metadata.
- Supabase Auth for admin access.
- Cloudflare R2 for media objects.
- Public bucket/domain for thumbnails.
- Private bucket access through signed URLs.
- Optional access-key gate for protected site areas.

## Architecture

```mermaid
flowchart LR
    A["Public Gallery"] --> B["Next.js App Router"]
    C["Admin Dashboard"] --> B
    B --> D["Route Handlers / Server Components"]
    D --> E["Supabase Auth"]
    D --> F["Supabase PostgreSQL"]
    D --> G["Cloudflare R2"]
    H["Browser Image Worker"] --> D
    G --> I["Public Thumbnails"]
    G --> J["Private Originals"]
```

## Tech Stack

- Frontend: Next.js 16, React 19, TypeScript, Tailwind CSS, Framer Motion
- Backend: Next.js App Router, Route Handlers, Server Components
- Database/Auth: Supabase PostgreSQL, Supabase Auth, RLS
- Object storage: Cloudflare R2, AWS S3 SDK
- Image processing: Web Worker, OffscreenCanvas, exifr, sharp
- Validation: Zod
- Testing: Vitest, React Testing Library, Playwright
- Deployment: Vercel, Supabase, Cloudflare R2

## Repository Structure

```text
app/                    Next.js pages and API routes
components/             Public and admin UI components
hooks/                  Custom React hooks
lib/                    Supabase, R2, image, auth, query, and validation logic
supabase/migrations/    Database migration scripts
tests/unit/             Unit and component tests
tests/e2e/              Playwright end-to-end tests
design/stitch/          Public-safe design preview assets
scripts/                Media maintenance scripts
```

## Local Setup

Install dependencies:

```bash
npm install
```

Create local environment variables:

```bash
cp .env.example .env.local
```

Fill the required values:

- `NEXT_PUBLIC_SUPABASE_URL`
- `NEXT_PUBLIC_SUPABASE_ANON_KEY`
- `SUPABASE_SERVICE_ROLE_KEY`
- `R2_ACCOUNT_ID`
- `R2_ACCESS_KEY_ID`
- `R2_SECRET_ACCESS_KEY`
- `R2_BUCKET_NAME`
- `R2_PUBLIC_DOMAIN`
- `NEXT_PUBLIC_R2_PUBLIC_DOMAIN`

Start development:

```bash
npm run dev
```

## Verification

```bash
npm run lint
npm run test:unit
npm run test:e2e
npm run build
```

## Public Release Boundaries

This public repository excludes:

- `.env`, `.env.local`, Vercel project metadata, and local deployment state.
- `node_modules`, `.next`, test results, and build output.
- Private original photos and object-storage contents.
- Production credentials and access keys.

The code is published to show the architecture, implementation quality, and product thinking behind the platform.

