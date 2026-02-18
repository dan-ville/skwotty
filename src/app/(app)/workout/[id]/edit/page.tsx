"use client";

import { use } from "react";
import { WorkoutBuilder } from "@/components/workout/workout-builder";

export default function EditWorkoutPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = use(params);
  return <WorkoutBuilder mode="planned" workoutId={id} />;
}
