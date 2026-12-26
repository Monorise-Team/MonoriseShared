import { AuthError } from "@monorise-team/auth/app";
import {
  AppearanceControls,
  AppText,
  Avatar,
  Badge,
  Banner,
  Button,
  Card,
  EmptyState,
  IconButton,
  IconLabel,
  ListItem,
  LoadingCard,
  MobileThemeProvider,
  NoticeCard,
  OptionItem,
  ProductIcon,
  Screen,
  ScreenHeader,
  SectionHeader,
  SegmentedControl,
  Separator,
  Sheet,
  SignInCard,
  SwitchColumnsHeader,
  SwitchColumnsItem,
  SwitchItem,
  TabBar,
  TextField,
  ToastProvider,
  useToast,
  type MobileAppearance,
} from "@monorise-team/mobile/ui";
import { productThemes, type ThemeName } from "@monorise-team/tokens";
import { useTheme } from "@monorise-team/ui";
import Archive from "lucide-react-native/icons/archive";
import Calendar from "lucide-react-native/icons/calendar";
import CalendarX from "lucide-react-native/icons/calendar-x";
import Check from "lucide-react-native/icons/check";
import CircleDot from "lucide-react-native/icons/circle-dot";
import ExternalLink from "lucide-react-native/icons/external-link";
import Inbox from "lucide-react-native/icons/inbox";
import ListTodo from "lucide-react-native/icons/list-todo";
import Settings from "lucide-react-native/icons/settings";
import X from "lucide-react-native/icons/x";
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
          <ToastProvider>
            <Screen>{children}</Screen>
          </ToastProvider>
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

/** Układ aplikacji: nagłówek, jedna szklana karta z treścią i dolny pasek zakładek. */
function AppLayout() {
  const [tab, setTab] = useState<(typeof TABS)[number]["key"]>("tasks");
  return (
    <>
      <View style={{ paddingHorizontal: 10, paddingTop: 10 }}>
        <ScreenHeader
          title="Moje zadania"
          subtitle="Jan Kowalski · Acme"
          leading={<ProductIcon product="kivotasks" size={28} alt="" />}
        />
      </View>
      <Card fill style={{ margin: 10, marginBottom: 0 }}>
        <ScrollView>
          <SectionHeader title="Po terminie" count={1} tone="danger" />
          <ListItem
            title="Przygotuj ofertę dla Acme"
            leading={<Avatar name="Jan Kowalski" />}
            meta="MAG-12"
            unread
            onPress={nothing}
          >
            <IconLabel icon={CalendarX} label="18 gru" tone="danger" description="Termin minął: 18 grudnia" />
          </ListItem>
          <SectionHeader title="Ten tydzień" count={2} />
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

/** Ekran jednej sprawy: powrót, wybór z arkusza i pole komentarza na dole. */
function DetailLayout() {
  const [open, setOpen] = useState(false);
  const [state, setState] = useState("W toku");
  const [comment, setComment] = useState("");
  return (
    <View style={{ flex: 1, padding: 10, gap: 10 }}>
      <ScreenHeader title="MAG-12" subtitle="Magazyn" onBack={nothing}>
        <IconButton icon={ExternalLink} label="Otwórz w przeglądarce" onPress={nothing} />
      </ScreenHeader>
      <Card fill>
        <ScrollView contentContainerStyle={{ padding: 16, gap: 12 }}>
          <AppText variant="title">Przygotuj ofertę dla Acme</AppText>
          <View style={{ flexDirection: "row" }}>
            <Button label={state} size="sm" variant="outline" icon={CircleDot} onPress={() => setOpen(true)} />
          </View>
          <IconLabel icon={Calendar} label="8 sty 2027" />
          <AppText>Oferta na 12 miesięcy z wdrożeniem w styczniu.</AppText>
        </ScrollView>
      </Card>
      <Card>
        <TextField
          label="Komentarz"
          placeholder="Napisz komentarz…"
          multiline
          value={comment}
          onChangeText={setComment}
        />
        <Button label="Wyślij" size="sm" disabled={comment.trim() === ""} onPress={nothing} />
      </Card>
      <Sheet open={open} title="Zmień status" onClose={() => setOpen(false)}>
        {["Do zrobienia", "W toku", "Zrobione"].map((name) => (
          <OptionItem
            key={name}
            label={name}
            selected={name === state}
            onPress={() => {
              setState(name);
              setOpen(false);
            }}
          />
        ))}
      </Sheet>
    </View>
  );
}

const MESSAGES = ["Faktura za grudzień", "Oferta dla Acme", "Termin dostawy", "Umowa najmu"];

/** Lista z zaznaczaniem: przytrzymanie wiersza zaczyna, a przeniesienie kończy się komunikatem z „Cofnij”. */
function SelectionLayout() {
  const { toast } = useToast();
  const [messages, setMessages] = useState(MESSAGES);
  const [selected, setSelected] = useState<readonly string[]>(["Oferta dla Acme"]);
  const selecting = selected.length > 0;
  const toggle = (title: string) =>
    setSelected((current) =>
      current.includes(title) ? current.filter((item) => item !== title) : [...current, title],
    );
  const archive = () => {
    setMessages((current) => current.filter((title) => !selected.includes(title)));
    setSelected([]);
    toast({
      id: "move",
      title: "Przeniesiono do Archiwum",
      action: { label: "Cofnij", onPress: () => setMessages(MESSAGES) },
    });
  };
  return (
    <View style={{ flex: 1, padding: 10, gap: 10 }}>
      <ScreenHeader title={selecting ? `Zaznaczone: ${selected.length}` : "Odebrane"}>
        {selecting ? (
          <>
            <IconButton icon={Archive} label="Archiwizuj" onPress={archive} />
            <IconButton icon={X} label="Zakończ zaznaczanie" onPress={() => setSelected([])} />
          </>
        ) : null}
      </ScreenHeader>
      <Card fill>
        <ScrollView>
          {messages.map((title) => (
            <ListItem
              key={title}
              title={title}
              subtitle="Anna Nowak"
              leading={<Avatar name="Anna Nowak" />}
              selected={selecting ? selected.includes(title) : undefined}
              onPress={selecting ? () => toggle(title) : nothing}
              onLongPress={() => toggle(title)}
            />
          ))}
        </ScrollView>
      </Card>
    </View>
  );
}

const DELIVERIES = [
  { key: "email", label: "E-mail" },
  { key: "phone", label: "Telefon" },
] as const;

/** Ustawienia: wygląd zapamiętany w telefonie i włączniki powiadomień. */
function SettingsLayout({ theme }: { theme: ThemeName }) {
  const [appearance, setAppearance] = useState<MobileAppearance>({ theme, mode: "system" });
  const [filter, setFilter] = useState<"unread" | "all">("unread");
  const [mentions, setMentions] = useState(true);
  const [comments, setComments] = useState({ email: false, phone: true });
  return (
    <ScrollView contentContainerStyle={{ padding: 10, gap: 10 }}>
      <Card>
        <AppText variant="heading">Wygląd</AppText>
        <AppearanceControls appearance={appearance} onChange={setAppearance} />
      </Card>
      <Card style={{ padding: 0, gap: 0 }}>
        <SwitchItem
          title="Wzmianki"
          description="Gdy ktoś wspomni o Tobie w komentarzu."
          value={mentions}
          onChange={setMentions}
        />
        <Separator />
        <SwitchItem title="Bezpieczeństwo konta" badge="Obowiązkowe" value disabled onChange={nothing} />
      </Card>
      <Card style={{ padding: 0, gap: 0 }}>
        <SwitchColumnsHeader columns={DELIVERIES} note="Osobno dla każdej kategorii." />
        <Separator />
        <SwitchColumnsItem
          title="Komentarze"
          description="Nowe komentarze w zadaniach, które obserwujesz."
          columns={DELIVERIES}
          values={comments}
          onChange={(key, value) => setComments((current) => ({ ...current, [key]: value }))}
        />
        <Separator />
        <SwitchColumnsItem
          title="Bezpieczeństwo konta"
          badge="Obowiązkowe"
          columns={DELIVERIES}
          values={{ email: true, phone: null }}
          disabled
          onChange={nothing}
        />
      </Card>
      <Card>
        <SegmentedControl
          label="Filtr skrzynki"
          options={[
            { key: "unread", label: "Nieprzeczytane" },
            { key: "all", label: "Wszystkie" },
          ]}
          value={filter}
          onChange={setFilter}
        />
        <View style={{ flexDirection: "row", justifyContent: "flex-end" }}>
          <Button label="Przeczytane" size="sm" variant="secondary" icon={Check} onPress={nothing} />
          <Button label="Archiwizuj" size="sm" variant="secondary" icon={Archive} onPress={nothing} />
        </View>
      </Card>
    </ScrollView>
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
          onScanQrCode={async () => "https://auth.example.test/qr#kod"}
        />
      </Phone>
      <Phone label="Układ aplikacji w motywie wybranym na górze" theme={appearance.theme}>
        <AppLayout />
      </Phone>
      <Phone label="Jedna sprawa: powrót, arkusz wyboru i komentarz" theme={appearance.theme}>
        <DetailLayout />
      </Phone>
      <Phone label="Zaznaczanie na liście i komunikat z „Cofnij”" theme={appearance.theme}>
        <SelectionLayout />
      </Phone>
      <Phone label="Ustawienia, włączniki i filtr" theme={appearance.theme}>
        <SettingsLayout theme={appearance.theme} />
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
