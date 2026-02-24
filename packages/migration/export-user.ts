/**
 * Migration Export Script
 *
 * Connects to the existing PostgreSQL database (via Prisma) and exports
 * all data for a given user as a JSON file suitable for import into
 * the new local-first Skwotty app.
 *
 * Usage:
 *   DATABASE_URL="postgresql://..." npx tsx export-user.ts <user-email> [output-file]
 *
 * The script uses raw SQL queries via Prisma's $queryRawUnsafe to avoid
 * needing to regenerate the Prisma client.
 */

import { PrismaClient } from "@prisma/client"

const prisma = new PrismaClient()

interface ExportData {
  version: 1
  exportedAt: string
  user: {
    email: string
    name: string | null
    settings: {
      unitSystem: string
      defaultRestSec: number
      showRpe: boolean
      showRir: boolean
      bodyweight: number | null
      defaultRepsMin: number
      defaultRepsMax: number
      defaultSets: number
      isCoach: boolean
    }
  }
  exercises: Array<{
    id: string
    name: string
    category: string
    primaryMuscles: string
    secondaryMuscles: string
    equipment: string
    instructions: string
    isCustom: boolean
    isBodyweight: boolean
  }>
  workouts: Array<{
    id: string
    name: string
    description: string
    status: string
    startedAt: string | null
    completedAt: string | null
    durationSec: number | null
    notes: string
    bodyweight: number | null
    exercises: Array<{
      id: string
      exerciseId: string
      order: number
      supersetGroup: number | null
      notes: string
      isWarmup: boolean
      restSeconds: number | null
      weightUnit: string
      sets: Array<{
        id: string
        setNumber: number
        setType: string
        weight: number | null
        reps: number | null
        rpe: number | null
        rir: number | null
        completed: boolean
        isBodyweight: boolean
      }>
    }>
  }>
  templates: Array<{
    id: string
    name: string
    description: string
    exercises: Array<{
      id: string
      exerciseId: string
      order: number
      supersetGroup: number | null
      notes: string
      restSeconds: number | null
      weightUnit: string
      sets: Array<{
        setNumber: number
        setType: string
        weight: number | null
        reps: number | null
        rpe: number | null
      }>
    }>
  }>
  personalRecords: Array<{
    id: string
    exerciseId: string
    recordType: string
    value: number
    achievedAt: string
  }>
  programs: Array<{
    id: string
    name: string
    description: string
    startDate: string
    weeks: number
    status: string
    workouts: Array<{
      id: string
      name: string
      dayOfWeek: number
      weekNumber: number
      order: number
      sourceWorkoutId: string | null
    }>
  }>
  coaching: {
    relationships: Array<{
      id: string
      coachId: string
      clientId: string
      status: string
    }>
    invites: Array<{
      id: string
      email: string
      token: string
      claimedAt: string | null
    }>
  }
}

async function exportUser(email: string): Promise<ExportData> {
  // Find the user
  const user = await prisma.user.findUnique({
    where: { email },
  })

  if (!user) {
    throw new Error(`User with email "${email}" not found`)
  }

  console.log(`Exporting data for user: ${user.email} (${user.id})`)

  // Export exercises (custom ones only — seeded exercises exist in the new app)
  const exercises = await prisma.exercise.findMany({
    where: { userId: user.id, isCustom: true },
  })

  // Export workouts with exercises and sets
  const workouts = await prisma.workout.findMany({
    where: { userId: user.id, status: { not: "template" } },
    include: {
      exercises: {
        include: { sets: true },
        orderBy: { order: "asc" },
      },
    },
    orderBy: { startedAt: "desc" },
  })

  // Export templates (workouts with status "template")
  const templates = await prisma.workout.findMany({
    where: { userId: user.id, status: "template" },
    include: {
      exercises: {
        include: { sets: true },
        orderBy: { order: "asc" },
      },
    },
  })

  // Export personal records
  const personalRecords = await prisma.personalRecord.findMany({
    where: { userId: user.id },
  })

  // Export programs (as coach)
  const programs = await prisma.program.findMany({
    where: { coachId: user.id },
    include: { workouts: { orderBy: [{ weekNumber: "asc" }, { dayOfWeek: "asc" }] } },
  })

  // Export coaching relationships
  const coachRelations = await prisma.coachClient.findMany({
    where: { OR: [{ coachId: user.id }, { clientId: user.id }] },
  })

  const sentInvites = await prisma.coachingInvite.findMany({
    where: { coachId: user.id },
  })

  const exportData: ExportData = {
    version: 1,
    exportedAt: new Date().toISOString(),
    user: {
      email: user.email,
      name: user.name,
      settings: {
        unitSystem: user.unitSystem,
        defaultRestSec: user.defaultRestSec,
        showRpe: user.showRpe,
        showRir: user.showRir,
        bodyweight: user.bodyweight,
        defaultRepsMin: user.defaultRepsMin,
        defaultRepsMax: user.defaultRepsMax,
        defaultSets: user.defaultSets,
        isCoach: user.isCoach,
      },
    },
    exercises: exercises.map((e) => ({
      id: e.id,
      name: e.name,
      category: e.category,
      primaryMuscles: e.primaryMuscles,
      secondaryMuscles: e.secondaryMuscles,
      equipment: e.equipment,
      instructions: e.instructions,
      isCustom: e.isCustom,
      isBodyweight: e.isBodyweight,
    })),
    workouts: workouts.map((w) => ({
      id: w.id,
      name: w.name,
      description: w.description,
      status: w.status,
      startedAt: w.startedAt?.toISOString() ?? null,
      completedAt: w.completedAt?.toISOString() ?? null,
      durationSec: w.durationSec,
      notes: w.notes,
      bodyweight: w.bodyweight,
      exercises: w.exercises.map((we: any) => ({
        id: we.id,
        exerciseId: we.exerciseId,
        order: we.order,
        supersetGroup: we.supersetGroup,
        notes: we.notes,
        isWarmup: we.isWarmup,
        restSeconds: we.restSeconds,
        weightUnit: we.weightUnit,
        sets: we.sets.map((s: any) => ({
          id: s.id,
          setNumber: s.setNumber,
          setType: s.setType,
          weight: s.weight,
          reps: s.reps,
          rpe: s.rpe,
          rir: s.rir,
          completed: s.completed,
          isBodyweight: s.isBodyweight,
        })),
      })),
    })),
    templates: templates.map((t) => ({
      id: t.id,
      name: t.name,
      description: t.description,
      exercises: t.exercises.map((te: any) => ({
        id: te.id,
        exerciseId: te.exerciseId,
        order: te.order,
        supersetGroup: te.supersetGroup,
        notes: te.notes,
        restSeconds: te.restSeconds,
        weightUnit: te.weightUnit,
        sets: te.sets.map((s: any) => ({
          setNumber: s.setNumber,
          setType: s.setType,
          weight: s.weight,
          reps: s.reps,
          rpe: s.rpe,
        })),
      })),
    })),
    personalRecords: personalRecords.map((pr) => ({
      id: pr.id,
      exerciseId: pr.exerciseId,
      recordType: pr.recordType,
      value: pr.value,
      achievedAt: pr.achievedAt.toISOString(),
    })),
    programs: programs.map((p) => ({
      id: p.id,
      name: p.name,
      description: p.description,
      startDate: p.startDate.toISOString(),
      weeks: p.weeks,
      status: p.status,
      workouts: p.workouts.map((pw: any) => ({
        id: pw.id,
        name: pw.name,
        dayOfWeek: pw.dayOfWeek,
        weekNumber: pw.weekNumber,
        order: pw.order,
        sourceWorkoutId: pw.sourceWorkoutId,
      })),
    })),
    coaching: {
      relationships: coachRelations.map((cr) => ({
        id: cr.id,
        coachId: cr.coachId,
        clientId: cr.clientId,
        status: cr.status,
      })),
      invites: sentInvites.map((inv) => ({
        id: inv.id,
        email: inv.email,
        token: inv.token,
        claimedAt: inv.claimedAt?.toISOString() ?? null,
      })),
    },
  }

  return exportData
}

// CLI entry point
async function main() {
  const email = process.argv[2]
  if (!email) {
    console.error("Usage: npx tsx export-user.ts <user-email> [output-file]")
    process.exit(1)
  }

  const outputFile = process.argv[3] ?? `export-${email.replace("@", "_at_")}.json`

  try {
    const data = await exportUser(email)

    const { writeFile } = await import("node:fs/promises")
    await writeFile(outputFile, JSON.stringify(data, null, 2))

    console.log(`Export complete:`)
    console.log(`  Exercises: ${data.exercises.length}`)
    console.log(`  Workouts: ${data.workouts.length}`)
    console.log(`  Templates: ${data.templates.length}`)
    console.log(`  Personal Records: ${data.personalRecords.length}`)
    console.log(`  Programs: ${data.programs.length}`)
    console.log(`  Saved to: ${outputFile}`)
  } catch (error) {
    console.error("Export failed:", error)
    process.exit(1)
  } finally {
    await prisma.$disconnect()
  }
}

main()
