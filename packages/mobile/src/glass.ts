/**
 * Rozmycie szkła na Androidzie takie samo jak `backdrop-filter: blur()` w przeglądarce.
 *
 * CSS podaje odchylenie standardowe w punktach, a Android promień w pikselach ekranu, z którego sam liczy odchylenie
 * (`σ = 0,57735 · r + 0,5`). `expo-blur` dzieli `intensity` przez `blurReductionFactor`, a biblioteka pod nim mnoży
 * wynik przez 4. `intensity` steruje też własną mgiełką dodatku, więc zostaje najmniejsza możliwa: kolor szkła daje
 * wyłącznie token karty.
 */
export function androidBlur(blur: number, density: number): { intensity: number; blurReductionFactor: number } {
  const radius = Math.max(1, (blur * density - 0.5) / 0.57735);
  return { intensity: 1, blurReductionFactor: 4 / radius };
}
