"use client";

import { use } from "react";
import { WorkoutBuilder } from "@/components/workout/workout-builder";

export default function LiveWorkoutPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = use(params);
  return <WorkoutBuilder mode="live" workoutId={id} />;
}
