"use client";

import {
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type HTMLAttributes,
  type KeyboardEvent,
  type PointerEvent,
  type ReactNode,
} from "react";
import { cn } from "../lib/cn.js";

/**
 * Kolor serii: jedno z ośmiu miejsc palety wykresów (`--mr-chart-1`…`--mr-chart-8`) albo szary `muted`
 * dla tła porównania (np. zakres cyklu obok ukończonych). Kolor idzie za serią: ta sama seria ma ten sam
 * kolor także po filtrowaniu.
 */
export type ChartColor = 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | "muted";

/** Zmienna CSS koloru serii, np. `chartColor(2)` → `var(--mr-chart-2)`. */
export function chartColor(color: ChartColor): string {
  return color === "muted" ? "var(--mr-chart-muted)" : `var(--mr-chart-${color})`;
}

const SLOTS: readonly ChartColor[] = [1, 2, 3, 4, 5, 6, 7, 8];

const numberFormat = new Intl.NumberFormat("pl-PL", { maximumFractionDigits: 1 });
const compactFormat = new Intl.NumberFormat("pl-PL", { notation: "compact", maximumFractionDigits: 1 });

/** Domyślny zapis liczby po polsku (`1 284`, `2,5`). */
export function formatChartNumber(value: number): string {
  return numberFormat.format(value);
}

/**
 * Oś Y od zera z równymi podziałkami 1, 2 albo 5 razy potęga dziesięciu (ok. `targetTicks` przedziałów).
 *
 * @example niceScale(37) // { max: 40, ticks: [0, 10, 20, 30, 40] }
 */
export function niceScale(maxValue: number, targetTicks = 4, integer = true): { max: number; ticks: number[] } {
  const top = Number.isFinite(maxValue) && maxValue > 0 ? maxValue : 1;
  const rough = top / Math.max(1, targetTicks);
  const power = 10 ** Math.floor(Math.log10(rough));
  let step = [1, 2, 5, 10].map((m) => m * power).find((candidate) => candidate >= rough) ?? 10 * power;
  if (integer) step = Math.max(1, Math.ceil(step));
  const max = Math.ceil(top / step - 1e-9) * step;
  const ticks: number[] = [];
  for (let index = 0; index * step <= max + 1e-9; index += 1) {
    ticks.push(Math.round(index * step * 1e9) / 1e9);
  }
  return { max, ticks };
}

/** Teksty przełącznika widoku; domyślnie po polsku. */
export interface ChartLabels {
  showTable: string;
  showChart: string;
  empty: string;
  legend: string;
  /** Nagłówek kolumny z okresami w tabeli (ukryty, dla czytników ekranu). */
  period: string;
  /** Podpowiedź dla czytników ekranu, zanim ktoś wybierze punkt strzałkami. */
  keyboardHint: string;
}

export const defaultChartLabels: ChartLabels = {
  showTable: "Tabela",
  showChart: "Wykres",
  empty: "Brak danych w tym okresie",
  legend: "Legenda",
  period: "Okres",
  keyboardHint: "Strzałki w lewo i w prawo pokazują kolejne punkty.",
};

/* ------------------------------------------------------------------------------------------------ */
/* Kafelek z liczbą                                                                                  */
/* ------------------------------------------------------------------------------------------------ */

export interface StatTileProps extends Omit<HTMLAttributes<HTMLDivElement>, "title"> {
  /** Co liczymy, np. „Otwarte zadania”. */
  label: ReactNode;
  /** Sama liczba, np. `42` albo „3,5 dnia”. */
  value: ReactNode;
  /** Krótkie wyjaśnienie pod liczbą, np. „mediana z 18 zadań”. */
  hint?: ReactNode;
}

/** Jedna liczba z opisem: zamiast wykresu z jednym słupkiem. */
export function StatTile({ label, value, hint, className, ...rest }: StatTileProps) {
  return (
    <div
      className={cn(
        "flex min-w-0 flex-col gap-1 rounded-card border border-border-secondary bg-bg-secondary px-4 py-3",
        className,
      )}
      {...rest}
    >
      <span className="truncate text-xs font-medium text-text-tertiary">{label}</span>
      <span className="text-2xl leading-tight font-semibold text-text-primary">{value}</span>
      {hint ? <span className="truncate text-xs text-text-tertiary">{hint}</span> : null}
    </div>
  );
}

/* ------------------------------------------------------------------------------------------------ */
/* Poziome słupki                                                                                    */
/* ------------------------------------------------------------------------------------------------ */

export interface BarListItem {
  key: string;
  /** Nazwa wiersza: tekst albo tekst z ikoną. */
  label: ReactNode;
  value: number;
  /** Kolor tylko dla tego wiersza (np. stała barwa etykiety); domyślnie kolor listy. */
  color?: ChartColor;
  /** Nazwa dla czytników ekranu, gdy `label` nie jest zwykłym tekstem. */
  title?: string;
}

export interface BarListProps extends Omit<HTMLAttributes<HTMLDivElement>, "onSelect" | "color"> {
  items: readonly BarListItem[];
  /** Kolor słupków; domyślnie pierwszy kolor palety. */
  color?: ChartColor;
  formatValue?: (value: number) => string;
  /** Kliknięcie wiersza, np. przejście do listy zadań z tym filtrem. */
  onSelect?: (key: string) => void;
  /** Wspólna skala dla kilku list obok siebie; domyślnie największa wartość listy. */
  max?: number;
  labels?: Partial<Pick<ChartLabels, "empty">>;
}

/**
 * Poziome słupki z nazwą i liczbą w każdym wierszu: porównanie wielkości (np. otwarte zadania według
 * statusu). Liczba jest zawsze widoczna, więc lista jest zarazem swoją tabelą.
 */
export function BarList({
  items,
  color = 1,
  formatValue = formatChartNumber,
  onSelect,
  max,
  labels,
  className,
  ...rest
}: BarListProps) {
  const top = Math.max(max ?? 0, ...items.map((item) => item.value), 0);
  if (items.length === 0) {
    return (
      <div className={cn("px-2 py-6 text-center text-sm text-text-tertiary", className)} {...rest}>
        {labels?.empty ?? defaultChartLabels.empty}
      </div>
    );
  }
  return (
    <div className={cn("min-w-0", className)} {...rest}>
      <ul className="flex flex-col gap-0.5">
        {items.map((item) => {
          const share = top > 0 ? Math.max(0, item.value) / top : 0;
          const body = (
            <>
              <span className="min-w-0 truncate text-left text-sm text-text-secondary [&_svg]:mr-1.5 [&_svg]:inline [&_svg]:size-3.5 [&_svg]:align-[-2px]">
                {item.label}
              </span>
              <span className="text-right text-sm font-medium text-text-primary tabular-nums">
                {formatValue(item.value)}
              </span>
              <span aria-hidden className="col-span-2 block h-2">
                {share > 0 ? (
                  <span
                    className="block h-full rounded-r-[4px]"
                    style={{
                      width: `max(2px, ${(share * 100).toFixed(2)}%)`,
                      background: chartColor(item.color ?? color),
                    }}
                  />
                ) : null}
              </span>
            </>
          );
          const rowClass =
            "grid w-full grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 gap-y-1 rounded-row px-2 py-1.5";
          return (
            <li key={item.key}>
              {onSelect ? (
                <button
                  type="button"
                  aria-label={item.title ? `${item.title}: ${formatValue(item.value)}` : undefined}
                  className={cn(
                    rowClass,
                    "cursor-pointer transition-colors hover:bg-bg-hover focus-visible:bg-bg-hover focus-visible:outline-none",
                  )}
                  onClick={() => onSelect(item.key)}
                >
                  {body}
                </button>
              ) : (
                <div
                  className={rowClass}
                  aria-label={item.title ? `${item.title}: ${formatValue(item.value)}` : undefined}
                >
                  {body}
                </div>
              )}
            </li>
          );
        })}
      </ul>
    </div>
  );
}

/* ------------------------------------------------------------------------------------------------ */
/* Wykres liniowy i warstwowy                                                                        */
/* ------------------------------------------------------------------------------------------------ */

export interface LineChartSeries {
  key: string;
  label: string;
  /** Wartości w kolejności `categories`; `null` to brak danych (przerwa w linii). */
  values: readonly (number | null)[];
  /** Domyślnie kolejny kolor palety według miejsca serii. */
  color?: ChartColor;
}

export interface LineChartProps extends Omit<HTMLAttributes<HTMLElement>, "children"> {
  /** Krótkie podpisy osi X, np. „2 gru”. */
  categories: readonly string[];
  /** Pełne opisy punktów w dymku i tabeli, np. „Tydzień od 2 grudnia”; domyślnie podpisy osi. */
  categoryTitles?: readonly string[];
  series: readonly LineChartSeries[];
  /** Co pokazuje wykres, dla czytników ekranu, np. „Zadania utworzone i zamknięte tygodniowo”. */
  label: string;
  /** Wykres warstwowy: pod linią lekkie wypełnienie w kolorze serii. */
  area?: boolean;
  /** Wysokość całego wykresu razem z podpisami osi X, w pikselach. */
  height?: number;
  formatValue?: (value: number) => string;
  /** Oś Y tylko w liczbach całkowitych (np. liczba zadań). */
  integer?: boolean;
  labels?: Partial<ChartLabels>;
}

const MARGIN = { top: 10, right: 14, bottom: 26 };
const TICK_FONT = 11;
const FALLBACK_WIDTH = 640;

interface Point {
  x: number;
  y: number;
}

function linePath(points: readonly (Point | null)[]): string {
  let path = "";
  let open = false;
  for (const point of points) {
    if (!point) {
      open = false;
      continue;
    }
    path += `${open ? "L" : "M"}${point.x.toFixed(1)} ${point.y.toFixed(1)}`;
    open = true;
  }
  return path;
}

function areaPath(points: readonly (Point | null)[], baseline: number): string {
  let path = "";
  let run: Point[] = [];
  const flush = () => {
    if (run.length > 1) {
      path += `M${run[0]!.x.toFixed(1)} ${baseline.toFixed(1)}`;
      for (const point of run) path += `L${point.x.toFixed(1)} ${point.y.toFixed(1)}`;
      path += `L${run[run.length - 1]!.x.toFixed(1)} ${baseline.toFixed(1)}Z`;
    }
    run = [];
  };
  for (const point of points) {
    if (point) run.push(point);
    else flush();
  }
  flush();
  return path;
}

function useMeasuredWidth() {
  const ref = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState<number | null>(null);
  useEffect(() => {
    const element = ref.current;
    if (!element) return;
    const measure = () => setWidth(element.clientWidth > 0 ? element.clientWidth : FALLBACK_WIDTH);
    measure();
    if (typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    return () => observer.disconnect();
  }, []);
  return { ref, width };
}

/**
 * Wykres liniowy (albo warstwowy z `area`) dla zmian w czasie. Oś Y zaczyna się od zera, siatka jest
 * cienka i cicha. Linia pionowa z dymkiem pokazuje wszystkie serie w punkcie pod myszą albo wybranym
 * strzałkami z klawiatury. Dla dwóch i więcej serii jest legenda, a przełącznik „Tabela” pokazuje te
 * same liczby w tabeli.
 */
export function LineChart({
  categories,
  categoryTitles,
  series,
  label,
  area = false,
  height = 220,
  formatValue = formatChartNumber,
  integer = true,
  labels,
  className,
  ...rest
}: LineChartProps) {
  const text = { ...defaultChartLabels, ...labels };
  const [view, setView] = useState<"chart" | "table">("chart");
  const [active, setActive] = useState<number | null>(null);
  const { ref, width } = useMeasuredWidth();
  const liveId = useId();

  const colored = useMemo(
    () => series.map((item, index) => ({ ...item, color: item.color ?? SLOTS[index % SLOTS.length]! })),
    [series],
  );
  const count = categories.length;
  const titleAt = (index: number) => categoryTitles?.[index] ?? categories[index] ?? "";
  const hasData = count > 0 && colored.some((item) => item.values.some((value) => value !== null));

  const scale = useMemo(() => {
    const top = Math.max(
      0,
      ...colored.flatMap((item) => item.values.filter((value): value is number => value !== null)),
    );
    return niceScale(top, 4, integer);
  }, [colored, integer]);
  const tickText = (value: number) => (scale.max >= 10_000 ? compactFormat.format(value) : formatChartNumber(value));
  const left = Math.max(22, Math.max(...scale.ticks.map((tick) => tickText(tick).length)) * 6.4 + 12);

  const plotWidth = Math.max(40, (width ?? FALLBACK_WIDTH) - left - MARGIN.right);
  const plotHeight = Math.max(40, height - MARGIN.top - MARGIN.bottom);
  const baseline = MARGIN.top + plotHeight;
  const xAt = (index: number) => (count <= 1 ? left + plotWidth / 2 : left + (index * plotWidth) / (count - 1));
  const yAt = (value: number) => MARGIN.top + plotHeight - (value / scale.max) * plotHeight;

  const lines = colored.map((item) => {
    const points = categories.map((_, index) => {
      const value = item.values[index];
      return value === null || value === undefined ? null : { x: xAt(index), y: yAt(value) };
    });
    return { ...item, points };
  });

  // Podpisy osi X tylko co kilka punktów, żeby się nie nakładały
  const labelStride = Math.max(1, Math.ceil(count / Math.max(1, Math.floor(plotWidth / 64))));

  const pickIndex = (event: PointerEvent<SVGRectElement>) => {
    const box = event.currentTarget.getBoundingClientRect();
    const x = event.clientX - box.left;
    if (count <= 1) return 0;
    const index = Math.round((x / Math.max(1, box.width)) * (count - 1));
    return Math.min(count - 1, Math.max(0, index));
  };

  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (count === 0) return;
    if (event.key === "ArrowRight" || event.key === "ArrowLeft") {
      event.preventDefault();
      const delta = event.key === "ArrowRight" ? 1 : -1;
      setActive((current) => Math.min(count - 1, Math.max(0, (current ?? (delta > 0 ? -1 : count)) + delta)));
    } else if (event.key === "Home" || event.key === "End") {
      event.preventDefault();
      setActive(event.key === "Home" ? 0 : count - 1);
    } else if (event.key === "Escape") {
      setActive(null);
    }
  };

  const describePoint = (index: number) =>
    `${titleAt(index)}: ${colored
      .map((item) => {
        const value = item.values[index];
        return `${item.label} ${value === null || value === undefined ? "–" : formatValue(value)}`;
      })
      .join(", ")}`;

  // Dymek obok linii pionowej (po prawej, a przy prawej krawędzi po lewej), żeby nie zasłaniał punktów
  const tooltipOnLeft = active !== null && xAt(active) > (width ?? FALLBACK_WIDTH) * 0.6;
  const tooltipLeft = active === null ? 0 : xAt(active) + (tooltipOnLeft ? -12 : 12);

  return (
    <figure className={cn("m-0 flex min-w-0 flex-col gap-2", className)} {...rest}>
      <div className="flex min-h-6 flex-wrap items-center gap-x-4 gap-y-1">
        {colored.length > 1 ? (
          <ul className="flex flex-wrap items-center gap-x-4 gap-y-1" aria-label={text.legend}>
            {colored.map((item) => (
              <li key={item.key} className="flex items-center gap-1.5 text-xs text-text-secondary">
                <span
                  aria-hidden
                  className="block h-0.5 w-3 rounded-full"
                  style={{ background: chartColor(item.color) }}
                />
                {item.label}
              </li>
            ))}
          </ul>
        ) : null}
        {hasData ? (
          <button
            type="button"
            className="ml-auto rounded-control px-2 py-0.5 text-xs font-medium text-text-tertiary transition-colors hover:bg-bg-hover hover:text-text-primary"
            aria-pressed={view === "table"}
            onClick={() => setView((current) => (current === "chart" ? "table" : "chart"))}
          >
            {view === "chart" ? text.showTable : text.showChart}
          </button>
        ) : null}
      </div>

      {!hasData ? (
        <div className="flex items-center justify-center text-sm text-text-tertiary" style={{ height }} role="note">
          {text.empty}
        </div>
      ) : view === "table" ? (
        <div className="max-h-80 overflow-auto rounded-row border border-border-secondary">
          <table className="w-full border-collapse text-sm">
            <caption className="sr-only">{label}</caption>
            <thead>
              <tr className="text-left text-xs text-text-tertiary">
                <th scope="col" className="px-3 py-2 font-medium">
                  <span className="sr-only">{text.period}</span>
                </th>
                {colored.map((item) => (
                  <th key={item.key} scope="col" className="px-3 py-2 text-right font-medium">
                    {item.label}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {categories.map((category, index) => (
                <tr key={`${category}-${index}`} className="border-t border-border-secondary">
                  <th scope="row" className="px-3 py-1.5 text-left font-normal text-text-secondary">
                    {titleAt(index)}
                  </th>
                  {colored.map((item) => {
                    const value = item.values[index];
                    return (
                      <td key={item.key} className="px-3 py-1.5 text-right text-text-primary tabular-nums">
                        {value === null || value === undefined ? "–" : formatValue(value)}
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <div
          ref={ref}
          className="relative w-full rounded-row outline-none focus-visible:ring-2 focus-visible:ring-accent/40"
          style={{ height }}
          tabIndex={0}
          aria-describedby={liveId}
          onKeyDown={onKeyDown}
          onBlur={() => setActive(null)}
        >
          {width !== null ? (
            <svg width={width} height={height} role="img" aria-label={label} className="block overflow-visible">
              {scale.ticks.map((tick) => (
                <g key={tick}>
                  <line
                    x1={left}
                    x2={left + plotWidth}
                    y1={Math.round(yAt(tick)) + 0.5}
                    y2={Math.round(yAt(tick)) + 0.5}
                    style={{ stroke: tick === 0 ? "var(--mr-chart-axis)" : "var(--mr-chart-grid)" }}
                    strokeWidth={1}
                    shapeRendering="crispEdges"
                  />
                  <text
                    x={left - 8}
                    y={yAt(tick)}
                    textAnchor="end"
                    dominantBaseline="middle"
                    fontSize={TICK_FONT}
                    style={{ fill: "var(--mr-text-tertiary)", fontVariantNumeric: "tabular-nums" }}
                  >
                    {tickText(tick)}
                  </text>
                </g>
              ))}
              {categories.map((category, index) =>
                index % labelStride === 0 ? (
                  <text
                    key={`${category}-${index}`}
                    x={xAt(index)}
                    y={baseline + 17}
                    textAnchor={
                      count > 1 && index === 0 ? "start" : count > 1 && index === count - 1 ? "end" : "middle"
                    }
                    fontSize={TICK_FONT}
                    style={{ fill: "var(--mr-text-tertiary)" }}
                  >
                    {category}
                  </text>
                ) : null,
              )}
              {area
                ? lines.map((line) => (
                    <path
                      key={`area-${line.key}`}
                      d={areaPath(line.points, baseline)}
                      style={{ fill: chartColor(line.color), fillOpacity: 0.1 }}
                    />
                  ))
                : null}
              {lines.map((line) => (
                <path
                  key={line.key}
                  d={linePath(line.points)}
                  fill="none"
                  style={{ stroke: chartColor(line.color) }}
                  strokeWidth={2}
                  strokeLinejoin="round"
                  strokeLinecap="round"
                />
              ))}
              {/* Pojedyncze punkty bez sąsiadów (np. jeden tydzień) nie mają linii, więc dostają kropkę */}
              {lines.flatMap((line) =>
                line.points.map((point, index) =>
                  point && !line.points[index - 1] && !line.points[index + 1] ? (
                    <circle
                      key={`${line.key}-dot-${index}`}
                      cx={point.x}
                      cy={point.y}
                      r={3}
                      style={{ fill: chartColor(line.color) }}
                    />
                  ) : null,
                ),
              )}
              {active !== null ? (
                <g aria-hidden>
                  <line
                    x1={Math.round(xAt(active)) + 0.5}
                    x2={Math.round(xAt(active)) + 0.5}
                    y1={MARGIN.top}
                    y2={baseline}
                    style={{ stroke: "var(--mr-chart-axis)" }}
                    strokeWidth={1}
                    shapeRendering="crispEdges"
                  />
                  {lines.map((line) => {
                    const point = line.points[active];
                    return point ? (
                      <circle
                        key={line.key}
                        cx={point.x}
                        cy={point.y}
                        r={4}
                        style={{ fill: chartColor(line.color), stroke: "var(--mr-bg-primary)" }}
                        strokeWidth={2}
                      />
                    ) : null;
                  })}
                </g>
              ) : null}
              <rect
                x={left}
                y={0}
                width={plotWidth}
                height={baseline}
                fill="transparent"
                onPointerMove={(event) => setActive(pickIndex(event))}
                onPointerLeave={() => setActive(null)}
              />
            </svg>
          ) : null}
          {active !== null ? (
            <div
              aria-hidden
              className={cn(
                "pointer-events-none absolute top-1 z-10 min-w-36 rounded-menu border border-border-primary bg-surface-float px-3 py-2 shadow-[var(--mr-glass-shadow)]",
                tooltipOnLeft && "-translate-x-full",
              )}
              style={{ left: tooltipLeft }}
            >
              <div className="mb-1 text-xs text-text-tertiary">{titleAt(active)}</div>
              <ul className="flex flex-col gap-0.5">
                {colored.map((item) => {
                  const value = item.values[active];
                  return (
                    <li key={item.key} className="flex items-center gap-2 text-xs">
                      <span
                        aria-hidden
                        className="block h-0.5 w-3 rounded-full"
                        style={{ background: chartColor(item.color) }}
                      />
                      <span className="font-semibold text-text-primary tabular-nums">
                        {value === null || value === undefined ? "–" : formatValue(value)}
                      </span>
                      <span className="text-text-secondary">{item.label}</span>
                    </li>
                  );
                })}
              </ul>
            </div>
          ) : null}
          <span id={liveId} className="sr-only" aria-live="polite">
            {active !== null ? describePoint(active) : text.keyboardHint}
          </span>
        </div>
      )}
    </figure>
  );
}
