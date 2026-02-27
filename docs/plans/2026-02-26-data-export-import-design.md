# Data Export/Import Feature Design

## Goal

Allow users to freely export their Skwotty data in multiple formats (JSON, CSV, TSV) and import workout data from Skwotty exports, Hevy, and Strong. Core value: data freedom and ownership for tech-minded users.

## Export

### Formats

**JSON** — Full-fidelity export using the existing `MigrationData` shape. Includes workouts, exercises, templates, programs, personal records. Can round-trip back into Skwotty perfectly.

**CSV/TSV** — Flat format, one row per set. Columns:

```
Date,Workout Name,Exercise Name,Equipment,Set Number,Set Type,Weight,Reps,RPE,RIR,Duration (s),Distance,Weight Unit,Exercise Notes,Workout Notes,Superset Group
```

This denormalized shape matches what Hevy/Strong export, making it familiar for spreadsheet analysis.

### Implementation

- `src/lib/data-io/export/json.ts` — Queries all user data via existing services, builds `MigrationData` object
- `src/lib/data-io/export/csv.ts` — Queries completed workouts, flattens to rows, generates CSV or TSV based on delimiter param
- Both produce a `Blob` that the UI triggers as a file download

### Filename

`skwotty-export-YYYY-MM-DD.{json|csv|tsv}`

## Import

### Strategy

All importers normalize data into the existing `MigrationData` intermediate format. The actual DB insertion reuses the existing `importData()` function from `src/lib/migration/importer.ts`.

### Supported Sources

**Skwotty JSON** — Direct parse into `MigrationData`. Already supported by existing importer.

**Skwotty CSV/TSV** — Parse flat rows back into grouped workouts/exercises/sets. Exercise matching by name against user's library + seed exercises.

**Hevy CSV** — Known columns: `title, start_time, end_time, description, exercise_title, superset_id, exercise_notes, set_index, set_type, weight_lbs, reps, distance_miles, duration_seconds, rpe`. Map to MigrationData.

**Strong CSV** — Known columns: `Date, Workout Name, Duration, Exercise Name, Set Order, Weight, Reps, Distance, Seconds, Notes, Workout No, RPE`. Map to MigrationData.

### Format Detection

`src/lib/data-io/import/detector.ts`:
1. Check file extension (.json vs .csv vs .tsv)
2. For JSON: validate `version` and `user` fields → Skwotty JSON
3. For CSV/TSV: parse header row, match column signatures:
   - Contains `exercise_title` + `set_index` → Hevy
   - Contains `Exercise Name` + `Set Order` + `Workout Name` → Strong
   - Contains `Exercise Name` + `Set Number` + `Weight Unit` → Skwotty CSV
   - Otherwise → unknown format, show error

### Exercise Matching

On import from external apps:
1. Normalize exercise name (lowercase, trim)
2. Match against seed library (55 exercises) by name
3. Match against user's custom exercises by name
4. If no match: create as custom exercise

### Conflict Handling

Workouts are always added (no dedup). Each workout is a unique event — even if the same workout is imported twice, it creates separate entries. This is simple and predictable.

## UI

### Location

New collapsible "Data" section on the Settings page (`/packages/web/src/routes/_app/settings.tsx`), below existing sections.

### Export Panel

- Three segmented buttons: JSON / CSV / TSV
- "Export All Data" button
- On click: generates file, triggers browser download

### Import Panel

- File drop zone with drag-and-drop + click-to-browse
- On file select: auto-detect format, show detected source ("Hevy CSV", "Strong CSV", "Skwotty JSON", etc.)
- Preview summary: count of workouts found, exercises, date range
- "Import" button with progress bar
- Success/error toast on completion

## File Structure

```
src/lib/data-io/
  export/
    json.ts         # Full MigrationData JSON export
    csv.ts          # Flat CSV/TSV export
    index.ts        # exportData(format) orchestrator
  import/
    detector.ts     # Auto-detect file format/source
    skwotty-csv.ts  # Parse Skwotty CSV/TSV → MigrationData
    hevy.ts         # Parse Hevy CSV → MigrationData
    strong.ts       # Parse Strong CSV → MigrationData
    index.ts        # importFile(file) orchestrator
  types.ts          # Shared types
```

The existing `src/lib/migration/importer.ts` is reused for the actual DB insertion step.

## Non-Goals (for now)

- Live API sync with Hevy/Strong (would require OAuth, rate limiting, etc.)
- Selective export (e.g., date range filter, specific workouts)
- Excel (.xlsx) format
- JEFIT, Fitbod, or other app imports (can add later using same pattern)
