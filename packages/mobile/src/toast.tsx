import CircleAlert from "lucide-react-native/icons/circle-alert";
import CircleCheck from "lucide-react-native/icons/circle-check";
import TriangleAlert from "lucide-react-native/icons/triangle-alert";
import X from "lucide-react-native/icons/x";
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import {
  AccessibilityInfo,
  Animated,
  Easing,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  useAnimatedValue,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { AppText, IconButton, type IconComponent } from "./components.js";
import { useMobileTheme } from "./theme.js";

export type ToastTone = "neutral" | "success" | "warning" | "danger";

export interface ToastAction {
  label: string;
  onPress: () => void;
}

export interface ToastOptions {
  title: string;
  description?: string;
  tone?: ToastTone;
  /** Jedna akcja, np. „Cofnij”; dotknięcie zamyka komunikat. */
  action?: ToastAction;
  /** Czas wyświetlania w ms; `Infinity` zostawia komunikat, aż ktoś go zamknie. */
  duration?: number;
  /** Komunikat o tym samym identyfikatorze zastępuje poprzedni, np. „Wysyłanie…” i „Wysłano”. */
  id?: string;
}

export interface ToastContextValue {
  /** Pokazuje komunikat i zwraca jego identyfikator. */
  toast: (options: ToastOptions) => string;
  /** Zamyka komunikat; bez identyfikatora zamyka wszystkie. */
  dismiss: (id?: string) => void;
}

interface ToastRecord extends ToastOptions {
  id: string;
  /** Rośnie z każdym komunikatem, więc zastąpiony zaczyna odliczanie od nowa. */
  order: number;
  open: boolean;
}

const DEFAULT_DURATION = 5000;
const FADE_MS = 160;
/** Wysokość dolnego paska (`TabBar`), nad którym stają komunikaty. */
const TAB_BAR_HEIGHT = 62;

const TONE_ICON: Record<Exclude<ToastTone, "neutral">, IconComponent> = {
  success: CircleCheck,
  warning: TriangleAlert,
  danger: CircleAlert,
};

const ToastContext = createContext<ToastContextValue | null>(null);

function ToastCard({
  item,
  duration,
  onDismiss,
  onGone,
}: {
  item: ToastRecord;
  duration: number;
  onDismiss: (order: number) => void;
  onGone: (order: number) => void;
}) {
  const { colors, radius, shadow } = useMobileTheme();
  const { action, description, open, order, title, tone = "neutral" } = item;
  const shown = useAnimatedValue(0);

  useEffect(() => {
    let mounted = true;
    void AccessibilityInfo.isReduceMotionEnabled().then((reduced) => {
      if (!mounted) return;
      Animated.timing(shown, {
        toValue: open ? 1 : 0,
        duration: reduced ? 0 : FADE_MS,
        easing: Easing.out(Easing.quad),
        useNativeDriver: true,
        isInteraction: false,
      }).start(() => {
        if (mounted && !open) onGone(order);
      });
    });
    return () => {
      mounted = false;
    };
  }, [onGone, open, order, shown]);

  useEffect(() => {
    if (!Number.isFinite(duration)) return;
    const timer = setTimeout(() => onDismiss(order), duration);
    return () => clearTimeout(timer);
  }, [duration, onDismiss, order]);

  // Android i przeglądarka czytają komunikat dzięki `accessibilityLiveRegion`, iPhone tylko na prośbę.
  useEffect(() => {
    if (Platform.OS === "ios") {
      AccessibilityInfo.announceForAccessibility(description ? `${title}. ${description}` : title);
    }
  }, [description, title]);

  const Icon = tone === "neutral" ? null : TONE_ICON[tone];
  return (
    <Animated.View
      pointerEvents={open ? "auto" : "none"}
      style={[
        styles.toast,
        {
          borderRadius: radius.card,
          borderColor: colors.cardBorder,
          backgroundColor: colors.sheet,
          boxShadow: shadow,
          opacity: shown,
          transform: [{ translateY: shown.interpolate({ inputRange: [0, 1], outputRange: [12, 0] }) }],
        },
      ]}
    >
      <View
        role={tone === "danger" ? "alert" : "status"}
        accessible
        accessibilityLiveRegion={tone === "danger" ? "assertive" : "polite"}
        style={styles.message}
      >
        {Icon && tone !== "neutral" ? (
          <Icon size={18} color={tone === "danger" ? colors.dangerText : colors[tone]} />
        ) : null}
        <View style={styles.text}>
          <AppText variant="secondary" style={[styles.title, { color: colors.text }]}>
            {title}
          </AppText>
          {description ? <AppText variant="muted">{description}</AppText> : null}
        </View>
      </View>
      {action ? (
        <Pressable
          accessibilityRole="button"
          onPress={() => {
            onDismiss(order);
            action.onPress();
          }}
          style={({ pressed }) => [
            styles.action,
            { borderRadius: radius.control },
            pressed ? { backgroundColor: colors.pressed } : null,
          ]}
        >
          <Text style={[styles.actionLabel, { color: colors.accentText }]}>{action.label}</Text>
        </Pressable>
      ) : null}
      <IconButton icon={X} label="Zamknij komunikat" onPress={() => onDismiss(order)} />
    </Animated.View>
  );
}

export interface ToastProviderProps {
  children: ReactNode;
  /** Domyślny czas wyświetlania w ms. */
  duration?: number;
}

/**
 * Krótkie komunikaty nad dolnym paskiem, np. „Przeniesiono do Archiwum” z „Cofnij”. Umieść raz, w
 * `MobileThemeProvider`, wokół całej aplikacji. Ekran otwarty jako okno systemu (np. `fullScreenModal`) je zasłania.
 */
export function ToastProvider({ children, duration = DEFAULT_DURATION }: ToastProviderProps) {
  const { gap } = useMobileTheme();
  const insets = useSafeAreaInsets();
  const [toasts, setToasts] = useState<ToastRecord[]>([]);
  const last = useRef(0);

  const toast = useCallback((options: ToastOptions): string => {
    const order = ++last.current;
    const id = options.id ?? `toast-${order}`;
    setToasts((current) => [...current.filter((item) => item.id !== id), { ...options, id, order, open: true }]);
    return id;
  }, []);
  const close = useCallback((matches: (item: ToastRecord) => boolean) => {
    setToasts((current) => current.map((item) => (item.open && matches(item) ? { ...item, open: false } : item)));
  }, []);
  const dismiss = useCallback((id?: string) => close((item) => id === undefined || item.id === id), [close]);
  const dismissOne = useCallback((order: number) => close((item) => item.order === order), [close]);
  const remove = useCallback((order: number) => {
    setToasts((current) => current.filter((item) => item.order !== order));
  }, []);

  const value = useMemo(() => ({ toast, dismiss }), [dismiss, toast]);
  return (
    <ToastContext value={value}>
      {children}
      <View
        pointerEvents="box-none"
        style={[styles.stack, { gap, paddingHorizontal: gap, bottom: insets.bottom + TAB_BAR_HEIGHT + gap * 2 }]}
      >
        {toasts.map((item) => (
          <ToastCard
            key={item.order}
            item={item}
            duration={item.duration ?? duration}
            onDismiss={dismissOne}
            onGone={remove}
          />
        ))}
      </View>
    </ToastContext>
  );
}

/** Pokazywanie i zamykanie krótkich komunikatów. */
export function useToast(): ToastContextValue {
  const context = useContext(ToastContext);
  if (!context) throw new Error("Brak <ToastProvider> nad tym ekranem.");
  return context;
}

const styles = StyleSheet.create({
  stack: { position: "absolute", left: 0, right: 0, alignItems: "center" },
  toast: {
    width: "100%",
    maxWidth: 480,
    minHeight: 48,
    flexDirection: "row",
    alignItems: "center",
    borderWidth: 1,
    paddingLeft: 14,
    paddingRight: 4,
    paddingVertical: 2,
  },
  message: { flex: 1, flexDirection: "row", alignItems: "center", gap: 10, paddingVertical: 8 },
  text: { flex: 1, gap: 1 },
  title: { fontWeight: "600" },
  action: { minHeight: 44, minWidth: 44, justifyContent: "center", paddingHorizontal: 10 },
  actionLabel: { fontSize: 14, fontWeight: "600" },
});
