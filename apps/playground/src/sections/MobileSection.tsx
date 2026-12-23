import { AuthError } from "@monorise-team/auth/app";
import {
  AppText,
  Button,
  Card,
  Loading,
  MobileThemeProvider,
  Notice,
  Screen,
  SignInCard,
} from "@monorise-team/mobile/ui";
import { productNames, productThemes } from "@monorise-team/tokens";
import { useTheme } from "@monorise-team/ui";
import type { ReactNode } from "react";

const wait = () => new Promise<void>((resolve) => setTimeout(resolve, 1200));

function Phone({ label, children }: { label: string; children: ReactNode }) {
  return (
    <figure className="flex flex-col gap-2">
      <div className="flex h-[480px] w-[320px] overflow-hidden rounded-[28px] border border-border-primary">
        {children}
      </div>
      <figcaption className="text-xs text-text-tertiary">{label}</figcaption>
    </figure>
  );
}

/** Elementy ekranów z `@monorise-team/mobile/ui`, narysowane w przeglądarce przez react-native-web. */
export function MobileSection() {
  const { appearance } = useTheme();
  return (
    <div className="flex flex-wrap gap-6">
      <Phone label="Logowanie; przycisk kończy się tu komunikatem o błędzie">
        <MobileThemeProvider theme={productThemes.kivotasks} mode={appearance.mode}>
          <Screen>
            <SignInCard
              product={productNames.kivotasks}
              onSignIn={async () => {
                await wait();
                throw new AuthError("UNAUTHENTICATED", "Odpowiedź nie pasuje do tego logowania. Spróbuj ponownie.");
              }}
            />
          </Screen>
        </MobileThemeProvider>
      </Phone>
      <Phone label="Teksty i przyciski w motywie wybranym na górze">
        <MobileThemeProvider theme={appearance.theme} mode={appearance.mode}>
          <Screen style={{ padding: 16, gap: 10 }}>
            <Card>
              <AppText variant="title">Przygotuj ofertę dla Acme</AppText>
              <AppText variant="heading">Opis</AppText>
              <AppText>Oferta na 12 miesięcy z wdrożeniem w styczniu.</AppText>
              <AppText variant="muted">Termin: piątek, 8 stycznia</AppText>
              <AppText variant="error">Nie udało się zapisać zmiany.</AppText>
            </Card>
            <Button label="Oznacz jako zrobione" onPress={() => undefined} />
            <Button label="Otwórz w przeglądarce" variant="secondary" onPress={() => undefined} />
            <Button label="Wyloguj się" variant="danger" onPress={() => undefined} />
            <Button label="Niedostępne" disabled onPress={() => undefined} />
          </Screen>
        </MobileThemeProvider>
      </Phone>
      <Phone label="Brak dostępu do aplikacji">
        <MobileThemeProvider theme={productThemes.kivotasks} mode={appearance.mode}>
          <Screen>
            <Notice
              title="Brak dostępu do KivoTasks"
              text="Poproś osobę, która zarządza firmą w Monorise, o dostęp do tej aplikacji."
              action={{ label: "Wyloguj się", onPress: () => undefined }}
            />
          </Screen>
        </MobileThemeProvider>
      </Phone>
      <Phone label="Wczytywanie">
        <MobileThemeProvider theme={productThemes.kivotasks} mode={appearance.mode}>
          <Screen>
            <Loading />
          </Screen>
        </MobileThemeProvider>
      </Phone>
    </div>
  );
}
