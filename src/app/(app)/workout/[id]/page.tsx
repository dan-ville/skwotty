"use client";

import { use } from "react";
import { WorkoutBuilder } from "@/components/workout/workout-builder";

export default function WorkoutDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = use(params);
  return <WorkoutBuilder mode="completed" workoutId={id} />;
}
