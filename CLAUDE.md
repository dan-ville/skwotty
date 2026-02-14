# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project

Skwotty — A full-stack exercise tracker web app for logging workouts, tracking progress, and crushing personal records.

## Tech Stack

- **Framework**: Next.js 16 (App Router) + TypeScript
- **Styling**: Tailwind CSS v4 + custom dark theme
- **Database**: SQLite via Prisma 7 + better-sqlite3 adapter
- **Auth**: NextAuth.js v5 (beta) with credentials provider
- **State**: TanStack Query + React Context
- **Drag & Drop**: @dnd-kit
- **Charts**: Recharts
- **Validation**: Zod
- **Icons**: Lucide React

## Key Commands

- `npm run dev` — Start dev server
- `npm run build` — Production build
- `npm run db:migrate` — Run Prisma migrations
- `npm run db:seed` — Seed exercise library (55 exercises)
- `npm run db:studio` — Open Prisma Studio

## Architecture

- `src/app/(app)/` — Authenticated app routes (dashboard, exercises, templates, workout, analytics)
- `src/app/api/` — REST API routes
- `src/components/` — UI components and feature components
- `src/lib/` — Utilities, auth, db, hooks, validators
- `src/generated/prisma/` — Prisma generated client (don't edit)
- `prisma/schema.prisma` — Database schema

## Database

Prisma 7 with SQLite requires the `@prisma/adapter-better-sqlite3` driver adapter. The PrismaClient is initialized in `src/lib/db.ts` with the adapter pattern.

## Design Principles

- Dark-mode first (gym-friendly)
- Large touch targets (min 44px) for sweaty-hand gym use
- Autosave on every set completion
- Previous workout overlay for progressive overload tracking
- RPE/RIR tracking is optional but integrated
