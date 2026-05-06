[中文](./README.md) | [English](./README.en.md)

# PP@SS

A full-stack photography platform built for both portfolio presentation and content operations, combining a public gallery, photo detail pages, admin workflows, tagging and collection management, object storage, browser-side image processing, and access control.

PP@SS is more than a static portfolio site. It is designed around the full lifecycle of photographic content: upload, browser-side processing, object storage, database modeling, public presentation, admin-side operations, and asset protection. The result is a deployable and maintainable full-stack system with room to scale.

## Overview

- Public-facing pages include the home gallery, archive search, category entry points, photo detail pages, and an About page
- The admin side includes sign-in, photo upload, publish/unpublish, deletion, tag editing, and collection management
- Images are processed in the browser before upload, including EXIF extraction, compression, watermarking, thumbnails, and blur placeholders
- Data is managed through Supabase PostgreSQL with RLS, while media assets are stored in Cloudflare R2
- The system separates public thumbnails from private originals, and photo detail pages support signed URLs

## Why This Project Is Worth Reviewing

Unlike common portfolio clones, CRUD dashboards, or storefront mockups, this project addresses a set of practical problems that are much closer to a real content product:

- handling large image uploads efficiently
- extracting and structuring EXIF metadata
- separating thumbnails, display assets, and private originals
- modeling categories, tags, and multi-collection relationships
- isolating public access from admin operations
- building URL-driven filters that are shareable, reversible, and reproducible

## Screens

### Home

![Home Preview](design/stitch/home/asymmetric-stacked-home-variant-1.png)

### Filtered / Archive State

![Filtered Preview](design/stitch/home/asymmetric-stacked-home-variant-1-filtered.png)

### Photo Detail

![Detail Preview](design/stitch/home/asymmetric-stacked-home-variant-1-detail.png)

### Category Archive

![Category Preview](design/stitch/category/minimalist-category-navigation.png)

### About

![About Preview](design/stitch/about/about-me-story-page.png)

## Core Capabilities

### 1. Public Photography Gallery

- The homepage supports both a showcase mode and a filtered mode
- The archive page and homepage share the same filtering contract
- Filtering supports keywords, categories, tags, focal length ranges, aperture ranges, and sort order
- The detail page preserves filter context for navigation back to search results

### 2. Admin Content Management

- Supabase-authenticated admin entry
- Protected admin routes with an additional session TTL check
- Upload workflow for title, location, description, tags, collections, and publish status
- Photo management supports search, pagination, editing, publish/unpublish, and deletion
- Collection management supports creating, editing, and organizing archive structures

### 3. Browser-Side Image Processing Pipeline

- Built with `Web Worker + OffscreenCanvas + createImageBitmap`
- Extracts EXIF metadata before upload
- Generates display assets, thumbnails, and blur placeholders
- Applies watermarks before assets are stored
- Reduces the need to push heavy image processing onto the server

### 4. Storage and Secure Access

- Cloudflare R2 is used for object storage
- Thumbnails are public, while original assets remain private
- Photo detail pages can generate signed URLs for private resources
- Admin-side deletion removes both database entries and storage objects
- The project also includes an invite-key-based access gate and basic rate limiting

### 5. Engineering and Maintainability

- End-to-end TypeScript usage across the stack
- `Zod` for upload and category input validation
- `Vitest + React Testing Library + Playwright` for core workflow coverage
- Database migrations, deployment runbooks, and asset rebuild scripts are already included

## Technical Architecture

### Tech Stack

- Frontend: `Next.js 16`, `React 19`, `TypeScript 5`, `Tailwind CSS 4`, `Framer Motion`
- Server: `Next.js App Router`, `Route Handlers`
- Database: `Supabase PostgreSQL`
- Authentication: `Supabase Auth`, `@supabase/ssr`
- Object Storage: `Cloudflare R2`, `AWS S3 SDK`
- Image Processing: `Web Worker`, `OffscreenCanvas`, `exifr`, `sharp`
- Validation: `Zod`
- Testing: `Vitest`, `React Testing Library`, `Playwright`
- Deployment: `Vercel + Supabase + Cloudflare R2`

### System Diagram

```mermaid
flowchart LR
    A["Public Site"] --> B["Next.js App Router"]
    C["Admin Dashboard"] --> B
    B --> D["Route Handlers / Server Components"]
    D --> E["Supabase Auth"]
    D --> F["Supabase PostgreSQL"]
    D --> G["Cloudflare R2"]
    H["Browser Image Worker"] --> D
    G --> I["Public Thumbnails"]
    G --> J["Private Originals"]
```

## Design Highlights

### URL-Driven Filtering Instead of Fragmented Local State

The homepage and archive page share one filtering protocol expressed through query parameters. That gives the project several benefits:

- links are shareable
- browser back/forward behavior stays natural
- SSR and client-side interactions stay aligned
- home, archive, and detail pages can share the same filter context

### Public Thumbnails and Private Originals

Asset protection is one of the most overlooked parts of photography sites. This project does not simply expose every image directly. Public thumbnails live behind a public domain, while originals remain private and are only exposed when needed through signed URLs.

### Data Modeling for Photography Workflows

The system does not flatten everything into one table. Instead, it uses a more realistic data shape for photography content:

- `photos`: primary photo records and EXIF-related fields
- `categories`: archive groups / collections
- `tags` and `photo_tags`: tagging system
- `photo_collections`: many-to-many links between photos and collections

This supports both a primary categorization flow and multi-collection archiving.

## Feature Map

### Public Site

- asymmetric gallery homepage
- masonry layout with incremental loading
- archive search and category browsing
- photo detail pages with EXIF metadata
- tag-based back navigation and filter restoration
- SEO metadata, `robots.txt`, `sitemap.xml`, and `manifest`
- light and dark theme switching

### Admin Side

- admin sign-in
- photo uploads
- publish and unpublish actions
- photo deletion
- editing title, description, location, tags, and EXIF
- collection management
- photo-to-collection assignment management

### Image and Asset Processing

- pre-upload compression
- EXIF extraction
- blur placeholder generation
- thumbnail generation
- watermark application
- bulk thumbnail rebuild script

## Repository Structure

```text
app/                    Next.js pages and API routes
components/             Public and admin UI components
hooks/                  Custom hooks
lib/                    Supabase, R2, image processing, auth, query, and validation logic
supabase/migrations/    Database migration scripts
tests/unit/             Unit and component tests
tests/e2e/              Playwright end-to-end tests
docs/plans/             Design and implementation notes
docs/deploy/            Deployment runbooks
design/stitch/          Design assets and page previews
scripts/                Rebuild and utility scripts
```

## Quick Start

### 1. Install Dependencies

```bash
npm install
```

### 2. Create Local Environment Variables

```bash
cp .env.example .env.local
```

### 3. Fill in Required Environment Variables

Required:

- `NEXT_PUBLIC_SUPABASE_URL`
- `NEXT_PUBLIC_SUPABASE_ANON_KEY`
- `R2_ACCOUNT_ID`
- `R2_ACCESS_KEY_ID`
- `R2_SECRET_ACCESS_KEY`
- `R2_BUCKET_NAME`
- `R2_PUBLIC_DOMAIN`
- `NEXT_PUBLIC_R2_PUBLIC_DOMAIN`

Common optional values:

- `R2_PUBLIC_BUCKET_NAME`
- `R2_PRIVATE_BUCKET_NAME`
- `R2_PHOTO_DIR`
- `R2_THUMBNAIL_DIR`
- `R2_CACHE_CONTROL`
- `R2_SIGNED_URL_TTL_SECONDS`
- `NEXT_PUBLIC_THUMBNAIL_VERSION`
- `ABOUT_IMAGE_KEY` (default: `about/about_img.webp`)
- `SITE_ACCESS_KEY`
- `SITE_ACCESS_KEY_HASH`
- `SITE_ACCESS_COOKIE_SECRET`
- `SITE_ACCESS_RATE_LIMIT_WINDOW_SECONDS`
- `SITE_ACCESS_RATE_LIMIT_MAX_ATTEMPTS`
- `SITE_ACCESS_RATE_LIMIT_BLOCK_SECONDS`

### 4. Start the Development Server

```bash
npm run dev
```

Default local entry points:

- Public site: `http://localhost:3000`
- Admin login: `http://localhost:3000/admin/login`

## Testing and Verification

### Core Verification

```bash
npm run lint
npm run test:unit
npm run test:e2e
npm run build
```

### Asset Rebuild

If you need to regenerate thumbnails or display assets from private originals:

```bash
npm run rebuild:thumbnails -- --dry-run --limit 20
npm run rebuild:thumbnails -- --concurrency 4
```

Optional flags:

- `--rebuild-photos`: rebuild display assets as well
- `--watermark "@ Shawn Si"`: override the default watermark text

## Deployment

Separate deployment runbooks are already included:

- [Vercel Deployment Guide](docs/deploy/vercel.md)
- [Supabase Setup Guide](docs/deploy/supabase.md)
- [Cloudflare R2 Setup Guide](docs/deploy/cloudflare-r2.md)

## Current Maturity

At its current stage, the project already has the following characteristics:

- deployable as a standalone photography portfolio
- supports real admin-side operations instead of a read-only showcase
- includes meaningful database modeling, object storage structure, and permission control
- ships with image processing workflows, tests, and deployment documentation

To move further toward a more mature commercial-grade product, the next steps would likely include:

- more granular role-based access control
- monitoring, alerting, and audit logs
- more complete CI/CD
- analytics and operational dashboards
- richer async task processing

## License

No open-source license is currently declared in this repository. If you plan to publish it publicly, add an explicit license first.
