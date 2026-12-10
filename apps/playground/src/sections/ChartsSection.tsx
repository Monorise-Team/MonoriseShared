import { BarList, Card, CardHeader, CardTitle, LineChart, StatTile } from "@monorise-team/ui";
import { useState } from "react";

const WEEKS = ["14 paź", "21 paź", "28 paź", "4 lis", "11 lis", "18 lis", "25 lis", "2 gru", "9 gru"];
const WEEK_TITLES = WEEKS.map((week) => `Tydzień od ${week}`);

const STATUSES = [
  { key: "backlog", label: "Backlog", value: 18 },
  { key: "todo", label: "Do zrobienia", value: 11 },
  { key: "progress", label: "W toku", value: 7 },
  { key: "review", label: "Do przeglądu", value: 3 },
];

/** Wykresy z przykładowymi danymi zespołu: kafelki, słupki, linie i warstwy. */
export function ChartsSection() {
  const [picked, setPicked] = useState<string | null>(null);
  return (
    <div className="flex flex-col gap-4">
      <div className="grid gap-3 sm:grid-cols-3">
        <StatTile label="Otwarte zadania" value="39" />
        <StatTile label="Zamknięte w 9 tygodni" value="92" hint="średnio 10 tygodniowo" />
        <StatTile label="Czas realizacji" value="2,5 dnia" hint="mediana z 92 zadań" />
      </div>

      <div className="grid gap-4 lg:grid-cols-[2fr_1fr]">
        <Card surface="middle" className="p-4">
          <CardHeader>
            <CardTitle>Utworzone i zamknięte tygodniowo</CardTitle>
          </CardHeader>
          <LineChart
            label="Zadania utworzone i zamknięte tygodniowo"
            categories={WEEKS}
            categoryTitles={WEEK_TITLES}
            series={[
              { key: "created", label: "Utworzone", values: [9, 12, 8, 14, 11, 10, 15, 14, 6], color: 1 },
              { key: "completed", label: "Zamknięte", values: [7, 9, 11, 10, 12, 9, 11, 11, 4], color: 2 },
            ]}
          />
        </Card>
        <Card surface="middle" className="p-4">
          <CardHeader>
            <CardTitle>Otwarte według statusu</CardTitle>
          </CardHeader>
          <BarList items={STATUSES} onSelect={setPicked} />
          <p className="px-2 pt-2 text-xs text-text-tertiary">
            {picked ? `Wybrano: ${picked}` : "Kliknij wiersz, żeby otworzyć listę z filtrem."}
          </p>
        </Card>
      </div>

      <Card surface="middle" className="p-4">
        <CardHeader>
          <CardTitle>Przebieg cyklu 12</CardTitle>
        </CardHeader>
        <LineChart
          label="Zakres i ukończone zadania w cyklu 12"
          area
          height={180}
          categories={["1 gru", "2 gru", "3 gru", "4 gru", "5 gru", "6 gru", "7 gru", "8 gru", "9 gru", "10 gru"]}
          series={[
            { key: "scope", label: "Zakres", values: [20, 20, 22, 22, 23, 23, 23, 25, 25, null], color: "muted" },
            { key: "done", label: "Ukończone", values: [0, 2, 3, 6, 8, 8, 8, 12, 15, null], color: 3 },
          ]}
        />
      </Card>
    </div>
  );
}
