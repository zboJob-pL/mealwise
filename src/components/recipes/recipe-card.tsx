import Link from "next/link";
import { Clock, Microwave } from "lucide-react";
import type { Recipe } from "@/lib/types";
import { RecipeThumb } from "@/components/food/recipe-thumb";

export function RecipeCard({ recipe, photoUrl }: { recipe: Recipe; photoUrl?: string }) {
  return (
    <Link
      href={`/przepisy/${recipe.id}`}
      className="group block h-full overflow-hidden rounded-3xl bg-surface shadow-soft transition active:scale-[0.98]"
    >
      <div className="relative p-2 pb-0">
        <RecipeThumb
          name={recipe.name}
          tags={recipe.tags ?? []}
          photoUrl={photoUrl}
          className="aspect-[4/3] w-full rounded-[1.25rem]"
          emojiClassName="text-5xl"
        />
        {recipe.fits_container ? (
          <span
            className="absolute left-4 top-4 flex size-8 items-center justify-center rounded-full bg-surface/95 text-accent shadow-soft"
            title="Do pojemnika i mikrofalówki"
            aria-label="Do pojemnika i mikrofalówki"
          >
            <Microwave className="size-4" />
          </span>
        ) : null}
        <span className="absolute right-4 top-4 inline-flex items-center gap-1 rounded-full bg-surface/95 px-2 py-1 text-[11px] font-semibold shadow-soft">
          <Clock className="size-3 text-accent" />
          {recipe.prep_minutes} min
        </span>
      </div>
      <div className="p-3 pt-2.5">
        <p className="line-clamp-2 min-h-[2.5rem] text-[15px] font-bold leading-tight">{recipe.name}</p>
        <div className="mt-2 flex flex-wrap gap-1.5 text-[11px] font-semibold">
          <span className="rounded-full bg-accent-soft px-2 py-0.5 text-accent-strong">
            {Math.round(Number(recipe.kcal_per_serving))} kcal
          </span>
          <span className="rounded-full bg-surface-2 px-2 py-0.5 text-muted">
            {Math.round(Number(recipe.protein_per_serving))} g B
          </span>
        </div>
      </div>
    </Link>
  );
}
