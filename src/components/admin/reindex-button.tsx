"use client";

import { SparklesIcon } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";

// ponytail: placeholder until embeddings + hybrid search land (PLAN.md Phase 8); search is Postgres full-text for now.
export function ReindexButton() {
  return (
    <Button variant="outline" onClick={() => toast("AI хайлт хараахан холбогдоогүй", { description: "Одоогоор хайлт Postgres бүрэн текст хайлтаар ажиллаж байгаа тул дахин индексжүүлэх зүйлгүй." })}>
      <SparklesIcon /> Embedding дахин индексжүүлэх
    </Button>
  );
}
