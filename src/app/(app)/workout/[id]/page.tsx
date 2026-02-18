"use client";

import { use } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { WorkoutBuilder } from "@/components/workout/workout-builder";

export default function WorkoutDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = use(params);
  const router = useRouter();
  const searchParams = useSearchParams();

  if (searchParams.get("edit") === "true") {
    router.replace(`/workout/${id}/edit`);
    return null;
  }

  return <WorkoutBuilder mode="completed" workoutId={id} />;
}
