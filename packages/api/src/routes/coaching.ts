import { Hono } from "hono"
import { and, desc, eq, gte, inArray, isNull, lte, ne, or, sql } from "drizzle-orm"
import type { AppEnv } from "../types"
import { createDb } from "../db/connection"
import {
  workouts,
  workoutExercises,
  workoutSets,
  programs,
  programWorkouts,
  coachClients,
  coachingInvites,
  users,
  personalRecords,
  exercises,
} from "../db/schema"
import { success, error, noContent } from "../lib/response"
import {
  createInviteDto,
  updateProgramDto,
  expandProgramDto,
  createProgramWorkoutDto,
  updateProgramWorkoutDto,
  copyProgramWorkoutDto,
} from "@skwotty/core"
import { generateInviteToken } from "../lib/invite-token"
import { sendInviteEmail } from "../lib/email"
import {
  computeWeeklyCompletion,
  computeAdherence,
  computePRsThisMonth,
  computeAvgRpe,
} from "../lib/coaching-kpis"
import { computeDeviation } from "../lib/coaching-deviation"

// Auth-guarded coaching routes — mounted under /v1/coaching after authMiddleware.
export const coachingRoutes = new Hono<AppEnv>()

// Public coaching routes — mounted under /v1/coaching-public BEFORE authMiddleware.
// Currently just the invite landing lookup so the SPA can render coach name pre-signin.
export const coachingPublicRoutes = new Hono<AppEnv>()

// Route handlers are added in subsequent tasks.
