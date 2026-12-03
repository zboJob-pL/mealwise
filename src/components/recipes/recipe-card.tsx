import Link from "next/link";
import { Clock, Microwave, UtensilsCrossed } from "lucide-react";
import type { Recipe } from "@/lib/types";

export function RecipeCard({ recipe, photoUrl }: { recipe: Recipe; photoUrl?: string }) {
  return (
    <Link
      href={`/przepisy/${recipe.id}`}
      className="group block overflow-hidden rounded-2xl border border-border bg-surface transition active:scale-[0.98]"
    >
      <div className="relative aspect-[4/3] bg-surface-2">
        {photoUrl ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={photoUrl} alt="" className="absolute inset-0 size-full object-cover" loading="lazy" />
        ) : (
          <div className="absolute inset-0 flex items-center justify-center bg-gradient-to-br from-accent-soft to-surface-2">
            <UtensilsCrossed className="size-8 text-accent/60" />
          </div>
        )}
        {recipe.fits_container ? (
          <span
            className="absolute left-2 top-2 flex size-7 items-center justify-center rounded-full bg-surface/90 text-accent shadow-sm"
            title="Do pojemnika i mikrofalówki"
          >
            <Microwave className="size-4" />
          </span>
        ) : null}
        <span className="absolute bottom-2 right-2 inline-flex items-center gap-1 rounded-full bg-black/55 px-2 py-0.5 text-[11px] font-medium text-white backdrop-blur">
          <Clock className="size-3" />
          {recipe.prep_minutes} min
        </span>
      </div>
      <div className="p-3">
        <p className="line-clamp-2 min-h-[2.5rem] text-[15px] font-semibold leading-tight">{recipe.name}</p>
        <p className="mt-1.5 truncate text-xs text-muted">
          {Math.round(Number(recipe.kcal_per_serving))} kcal · {Math.round(Number(recipe.protein_per_serving))} g białka
        </p>
      </div>
    </Link>
  );
}
