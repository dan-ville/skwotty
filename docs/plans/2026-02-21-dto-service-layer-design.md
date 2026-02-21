# DTO + Service Layer Design

## Goal

Introduce a DTO validation layer and service layer for the workout domain API routes. This cleans up route handlers by extracting Prisma queries, business logic, and input validation into dedicated modules. Other domains (exercises, templates, programs, etc.) will follow the same pattern incrementally.

## Architecture

```
HTTP Request
  -> Route Handler (thin: auth + parse + delegate + respond)
    -> Input DTO (Zod .safeParse() validation)
    -> Service (business logic + Prisma queries)
    -> Output Mapper (Prisma result -> API response type)
  <- HTTP Response
```

## File Structure

```
src/lib/
  dto/
    workout.dto.ts         # Zod input schemas + output mapper functions
  services/
    workout.service.ts     # Business logic + Prisma queries
  api-helpers.ts           # Shared HTTP response helpers
```

## Input DTOs (workout.dto.ts)

Zod schemas that validate request bodies before they reach the service layer.

### CreateWorkoutDto

Covers all three creation paths:
- From source workout (sourceWorkoutId provided)
- With inline exercises array
- Empty workout

Fields: name?, description?, sourceWorkoutId?, notes?, bodyweight?, status?, exercises?[]

### UpdateWorkoutDto

Fields: name?, description?, status?, notes?, bodyweight?, startedAt?, completedAt?, exercises?[]

### ListWorkoutsQuery

Validates query params: status?, from? (ISO date), to? (ISO date)

## Output Mappers (workout.dto.ts)

Functions that transform Prisma results to the existing API response types in `types.ts`:

- `toWorkoutResponse(prismaWorkout)` -> `WorkoutData`
- `toWorkoutListResponse(prismaWorkouts)` -> `WorkoutListItem[]`

Response types in `types.ts` remain unchanged.

## Workout Service (workout.service.ts)

One function per operation. All functions take `userId` as first parameter for ownership scoping.

### listWorkouts(userId, filters)
- Builds Prisma `where` clause from validated filters
- Handles status-based ordering (templates alphabetical, workouts by date)

### getWorkout(userId, id)
- Fetches with ownership check
- Throws NotFoundError if missing

### createWorkout(userId, input)
- Handles all three creation paths
- Deduplicates exercise mapping logic (currently repeated 3x in route)
- Updates source workout's lastUsedAt when copying

### updateWorkout(userId, id, input)
- Status transition logic (planned -> in_progress, * -> completed)
- Duration calculation on completion
- Batch exercise replacement for template/planned workouts
- PR detection on completion

### deleteWorkout(userId, id)
- Ownership verification + delete

### checkPersonalRecords(workoutId, userId)
- Moved from route handler (already a separate function)
- Checks max_weight, estimated_1rm (Epley), max_volume
- Creates PR records when new records detected

## Shared Helpers (api-helpers.ts)

Small response factories to reduce boilerplate:

- `unauthorized()` -> 401 response
- `validationError(zodError)` -> 400 with formatted error messages
- `notFound(resource)` -> 404 response
- `serverError(message, error)` -> console.error + 500 response

## Route Handler Shape (after refactor)

```ts
export async function POST(req: NextRequest) {
  const session = await auth();
  if (!session?.user?.id) return unauthorized();

  const body = await req.json();
  const parsed = createWorkoutDto.safeParse(body);
  if (!parsed.success) return validationError(parsed.error);

  try {
    const workout = await workoutService.createWorkout(session.user.id, parsed.data);
    return NextResponse.json(toWorkoutResponse(workout), { status: 201 });
  } catch (error) {
    if (error instanceof NotFoundError) return notFound("Source workout");
    return serverError("POST /api/workouts", error);
  }
}
```

## Error Handling

Service functions throw typed errors:
- `NotFoundError` -> caught in route, returns 404
- `ForbiddenError` -> caught in route, returns 403
- Unhandled errors -> caught in route, returns 500

These are simple error subclasses defined in `api-helpers.ts`.

## Scope

Phase 1 (this implementation): Workout domain only (~8 routes)
- `/api/workouts` (GET, POST)
- `/api/workouts/[id]` (GET, PUT, DELETE)
- `/api/workouts/[id]/exercises` (POST)
- `/api/workouts/[id]/exercises/[exerciseId]` (PUT, DELETE)
- `/api/workouts/[id]/exercises/[exerciseId]/sets` (POST)
- `/api/workouts/[id]/exercises/[exerciseId]/sets/[setId]` (PUT, DELETE)
- `/api/workouts/[id]/replay` (GET)

Phase 2+: Apply same pattern to exercises, templates, programs, coaching, analytics, user domains.

## Non-Goals

- No repository pattern (Prisma is already the data access layer)
- No middleware abstraction for auth (keep it explicit in each route)
- No changes to frontend API client or hooks
- No changes to existing types in `types.ts`
