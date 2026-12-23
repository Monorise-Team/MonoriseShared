import { AuthError } from "@monorise-team/auth/app";
import {
  AppText,
  Avatar,
  Badge,
  Banner,
  Button,
  Card,
  EmptyState,
  IconButton,
  ListItem,
  LoadingCard,
  MobileThemeProvider,
  NoticeCard,
  Screen,
  Separator,
  SignInCard,
  TabBar,
} from "@monorise-team/mobile/ui";
import { productThemes, type ThemeName } from "@monorise-team/tokens";
import { useTheme } from "@monorise-team/ui";
import Inbox from "lucide-react-native/icons/inbox";
import ListTodo from "lucide-react-native/icons/list-todo";
import Settings from "lucide-react-native/icons/settings";
import { useState, type ReactNode } from "react";
import { ScrollView, View } from "react-native";

const wait = () => new Promise<void>((resolve) => setTimeout(resolve, 1200));
const nothing = () => undefined;

function Phone({
  label,
  theme = productThemes.kivotasks,
  children,
}: {
  label: string;
  theme?: ThemeName;
  children: ReactNode;
}) {
  const { appearance } = useTheme();
  return (
    <figure className="flex flex-col gap-2">
      <div className="relative flex h-[680px] w-[340px] overflow-hidden rounded-[36px] border border-border-primary [text-shadow:none]">
        <MobileThemeProvider theme={theme} mode={appearance.mode}>
          <Screen>{children}</Screen>
        </MobileThemeProvider>
      </div>
      <figcaption className="text-xs text-text-tertiary">{label}</figcaption>
    </figure>
  );
}

const TABS = [
  { key: "tasks", label: "Zadania", icon: ListTodo },
  { key: "inbox", label: "Skrzynka", icon: Inbox, count: 3 },
  { key: "settings", label: "Ustawienia", icon: Settings },
] as const;

/** Układ aplikacji: jedna szklana karta z treścią i dolny pasek zakładek jako druga. */
function AppLayout() {
  const [tab, setTab] = useState<(typeof TABS)[number]["key"]>("tasks");
  return (
    <>
      <Card fill style={{ margin: 10, marginBottom: 0 }}>
        <ScrollView>
          <AppText variant="title" style={{ padding: 16, paddingBottom: 8 }}>
            Moje zadania
          </AppText>
          <AppText variant="caption" style={{ paddingHorizontal: 16, paddingVertical: 6 }}>
            Po terminie
          </AppText>
          <ListItem
            title="Przygotuj ofertę dla Acme"
            subtitle="MAG-12 · 18 grudnia"
            leading={<Avatar name="Jan Kowalski" />}
            meta="Pilne"
            unread
            onPress={nothing}
          />
          <Separator />
          <ListItem title="Sprawdź umowę najmu" subtitle="WAW-4" onPress={nothing}>
            <Badge label="W toku" tone="warning" />
          </ListItem>
          <Separator />
          <ListItem title="Zamów identyfikatory" subtitle="WAW-7" meta="jutro" onPress={nothing} />
        </ScrollView>
      </Card>
      <Card style={{ margin: 10, padding: 0 }}>
        <EmptyState
          icon={Inbox}
          title="Brak zadań na dziś"
          description="Tu pojawią się zadania z dzisiejszym terminem."
        />
      </Card>
      <View style={{ paddingHorizontal: 10, paddingBottom: 10 }}>
        <TabBar tabs={TABS} active={tab} onChange={setTab} />
      </View>
    </>
  );
}

/** Elementy ekranów z `@monorise-team/mobile/ui`, narysowane w przeglądarce przez react-native-web. */
export function MobileSection() {
  const { appearance } = useTheme();
  return (
    <div className="flex flex-wrap gap-6">
      <Phone label="Logowanie; przycisk kończy się tu komunikatem o błędzie">
        <SignInCard
          product="kivotasks"
          onSignIn={async () => {
            await wait();
            throw new AuthError("UNAUTHENTICATED", "Odpowiedź nie pasuje do tego logowania. Spróbuj ponownie.");
          }}
        />
      </Phone>
      <Phone label="Układ aplikacji w motywie wybranym na górze" theme={appearance.theme}>
        <AppLayout />
      </Phone>
      <Phone label="Teksty, przyciski i komunikaty w motywie wybranym na górze" theme={appearance.theme}>
        <ScrollView contentContainerStyle={{ padding: 10, gap: 10 }}>
          <Card>
            <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
              <AppText variant="title" style={{ flex: 1 }}>
                Przygotuj ofertę dla Acme
              </AppText>
              <IconButton icon={Settings} label="Ustawienia" onPress={nothing} />
            </View>
            <AppText variant="heading">Opis</AppText>
            <AppText>Oferta na 12 miesięcy z wdrożeniem w styczniu.</AppText>
            <AppText variant="muted">Termin: piątek, 8 stycznia</AppText>
            <AppText variant="error">Nie udało się zapisać zmiany.</AppText>
            <Button label="Oznacz jako zrobione" icon={ListTodo} onPress={nothing} />
            <Button label="Otwórz w przeglądarce" variant="outline" onPress={nothing} />
            <Button label="Przełącz konto" variant="secondary" onPress={nothing} />
            <Button label="Wyloguj się" variant="danger" onPress={nothing} />
            <Button label="Niedostępne" disabled onPress={nothing} />
          </Card>
          <Card>
            <Banner message="Nowa wersja jest gotowa." />
            <Banner tone="success" message="Zapisano." />
            <Banner tone="warning" title="Termin jutro" message="Zadanie MAG-12 czeka na Ciebie." />
            <Banner tone="danger" message="Brak połączenia z serwerem." />
          </Card>
        </ScrollView>
      </Phone>
      <Phone label="Brak dostępu do aplikacji">
        <NoticeCard
          product="kivotasks"
          heading="Brak dostępu do KivoTasks"
          person="Jan Kowalski · Acme"
          tone="warning"
          message="Poproś osobę, która zarządza firmą w Monorise, o dostęp do tej aplikacji."
          actions={[
            { label: "Odśwież", onPress: nothing },
            { label: "Wyloguj", onPress: nothing },
          ]}
        />
      </Phone>
      <Phone label="Wczytywanie" theme={productThemes.timotime}>
        <LoadingCard product="timotime" />
      </Phone>
    </div>
  );
}
