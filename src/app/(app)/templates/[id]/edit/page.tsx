"use client";

import { use } from "react";
import { TemplateBuilder } from "@/components/workout/template-builder";

export default function EditTemplatePage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = use(params);
  return <TemplateBuilder templateId={id} />;
}
