import { LifeBuoy } from "lucide-react";
import type { HTMLAttributes, ReactNode } from "react";
import { cn } from "../lib/cn.js";
import { Card } from "./Card.js";

export interface SupportBannerProps extends Omit<HTMLAttributes<HTMLDivElement>, "children"> {
  /** Koniec zgody Ownera: `context.support.expiresAt` z `@monorise-team/auth` albo ten sam czas jako tekst ISO. */
  expiresAt: Date | string;
  /** Strefa czasowa terminu; domyślnie strefa przeglądarki operatora. */
  timeZone?: string;
  /** Miejsce na wyjście z trybu wsparcia, np. formularz wylogowania z aplikacji. */
  action?: ReactNode;
}

function formatEnd(expiresAt: Date | string, timeZone: string | undefined): string | null {
  const date = new Date(expiresAt);
  if (Number.isNaN(date.getTime())) return null;
  const day = new Intl.DateTimeFormat("pl-PL", { day: "numeric", month: "long", timeZone }).format(date);
  const time = new Intl.DateTimeFormat("pl-PL", { hour: "2-digit", minute: "2-digit", timeZone }).format(date);
  return `${day} ${time}`;
}

/**
 * Pasek trybu wsparcia (ADR-0119): operator Monorise widzi, że ogląda dane firmy, tylko do odczytu i do kiedy.
 * Zawsze widoczny i bez zamykania; w `AppShell` podaj go jako `titleBar` (ma już odstęp jak karty).
 */
export function SupportBanner({ expiresAt, timeZone, action, className, ...rest }: SupportBannerProps) {
  const end = formatEnd(expiresAt, timeZone);
  return (
    <Card
      role="note"
      aria-label="Tryb wsparcia"
      className={cn("m-card flex shrink-0 items-center gap-3 px-3.5 py-2 text-sm", className)}
      {...rest}
    >
      <LifeBuoy size={16} className="shrink-0 text-warning" aria-hidden />
      <p className="min-w-0 flex-1">
        <span className="font-semibold">Tryb wsparcia Monorise</span>
        <span className="text-text-secondary">, tylko odczyt{end ? `, do ${end}` : null}</span>
      </p>
      {action}
    </Card>
  );
}
