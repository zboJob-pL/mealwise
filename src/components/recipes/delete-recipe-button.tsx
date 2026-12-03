"use client";
import { useState } from "react";
import { Trash2 } from "lucide-react";
import { deleteRecipe } from "@/app/actions/recipes";
import { Button } from "@/components/ui/button";

export function DeleteRecipeButton({ id }: { id: string }) {
  const [confirming, setConfirming] = useState(false);
  if (!confirming) {
    return (
      <Button type="button" variant="ghost" size="sm" onClick={() => setConfirming(true)}>
        <Trash2 className="size-4" />
        Usuń przepis
      </Button>
    );
  }
  return (
    <form action={deleteRecipe} className="flex items-center gap-2">
      <input type="hidden" name="id" value={id} />
      <Button type="button" variant="ghost" size="sm" onClick={() => setConfirming(false)}>
        Anuluj
      </Button>
      <Button type="submit" variant="danger" size="sm">
        Na pewno usuń
      </Button>
    </form>
  );
}
