"use client";
import { useState } from "react";
import { cn } from "@/lib/cn";
import { foodEmoji, foodTint } from "@/lib/food-visual";

/** Miniatura dania: zdjęcie albo emoji na ciepłym tle (także gdy zdjęcia nie da się wczytać, np. offline). */
export function RecipeThumb({
  name,
  tags,
  photoUrl,
  className,
  emojiClassName,
}: {
  name: string;
  tags?: string[];
  photoUrl?: string | null;
  className?: string;
  emojiClassName?: string;
}) {
  const [failed, setFailed] = useState<string | null>(null);
  if (photoUrl && failed !== photoUrl) {
    return (
      // eslint-disable-next-line @next/next/no-img-element
      <img
        src={photoUrl}
        alt=""
        loading="lazy"
        onError={() => setFailed(photoUrl)}
        className={cn("object-cover", className)}
      />
    );
  }
  const tint = foodTint(name);
  return (
    <div
      aria-hidden
      className={cn("flex items-center justify-center", className)}
      style={{ background: `radial-gradient(circle at 30% 25%, color-mix(in oklab, ${tint} 30%, var(--surface)), color-mix(in oklab, ${tint} 14%, var(--surface)))` }}
    >
      <span className={cn("leading-none drop-shadow-sm", emojiClassName)}>{foodEmoji(name, tags)}</span>
    </div>
  );
}
