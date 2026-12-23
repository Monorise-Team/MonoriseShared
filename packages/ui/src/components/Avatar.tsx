import { avatarColor, initials } from "@monorise-team/tokens";
import type { HTMLAttributes } from "react";
import { cn } from "../lib/cn.js";

// Kolor i inicjały osoby są wspólne z aplikacjami na telefon.
export { avatarColor, initials };

export interface AvatarProps extends HTMLAttributes<HTMLSpanElement> {
  name: string;
  /** Adres e-mail albo inny stały klucz koloru. */
  seed?: string;
  src?: string;
  size?: "sm" | "md" | "lg";
}

const sizes = { sm: "size-6 text-[10px]", md: "size-8 text-xs", lg: "size-10 text-sm" };

/** Avatar z inicjałami w stałym kolorze albo ze zdjęciem. */
export function Avatar({ name, seed, src, size = "md", className, style, ...rest }: AvatarProps) {
  return (
    <span
      role="img"
      aria-label={name}
      className={cn(
        "mr-no-text-shadow inline-flex shrink-0 items-center justify-center overflow-hidden rounded-full font-semibold text-white",
        sizes[size],
        className,
      )}
      style={{ backgroundColor: avatarColor(seed ?? name), ...style }}
      {...rest}
    >
      {src ? <img src={src} alt="" className="size-full object-cover" /> : initials(name)}
    </span>
  );
}
