import { fireEvent, render, screen, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { BarList, LineChart, niceScale } from "../src/index.js";

describe("wykresy", () => {
  it("oś Y ma równe podziałki od zera", () => {
    expect(niceScale(37)).toEqual({ max: 40, ticks: [0, 10, 20, 30, 40] });
    expect(niceScale(3)).toEqual({ max: 3, ticks: [0, 1, 2, 3] });
    expect(niceScale(0).max).toBe(1);
  });

  it("BarList pokazuje liczby i zgłasza kliknięty wiersz", () => {
    const onSelect = vi.fn();
    render(
      <BarList
        items={[
          { key: "todo", label: "Do zrobienia", value: 11 },
          { key: "review", label: "Do przeglądu", value: 0 },
        ]}
        onSelect={onSelect}
      />,
    );
    expect(screen.getByText("11")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /Do przeglądu/ }));
    expect(onSelect).toHaveBeenCalledWith("review");
  });

  it("LineChart ma legendę, punkt z klawiatury i widok tabeli", () => {
    render(
      <LineChart
        label="Zadania tygodniowo"
        categories={["2 gru", "9 gru"]}
        categoryTitles={["Tydzień od 2 grudnia", "Tydzień od 9 grudnia"]}
        series={[
          { key: "created", label: "Utworzone", values: [14, 6] },
          { key: "completed", label: "Zamknięte", values: [11, null] },
        ]}
      />,
    );
    const legend = screen.getByRole("list", { name: "Legenda" });
    expect(within(legend).getByText("Utworzone")).toBeInTheDocument();

    const plot = screen.getByRole("img", { name: "Zadania tygodniowo" }).parentElement!;
    fireEvent.keyDown(plot, { key: "End" });
    expect(screen.getByText("Tydzień od 9 grudnia: Utworzone 6, Zamknięte –")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Tabela" }));
    const table = screen.getByRole("table", { name: "Zadania tygodniowo" });
    expect(within(table).getByRole("rowheader", { name: "Tydzień od 2 grudnia" })).toBeInTheDocument();
    expect(within(table).getByText("14")).toBeInTheDocument();
  });
});
