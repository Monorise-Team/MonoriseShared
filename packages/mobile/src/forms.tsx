import Check from "lucide-react-native/icons/check";
import X from "lucide-react-native/icons/x";
import { useState, type ComponentProps, type ReactNode } from "react";
import {
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  TextInput,
  useWindowDimensions,
  View,
  type StyleProp,
  type ViewStyle,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { AppText, Badge, IconButton } from "./components.js";
import { useMobileTheme } from "./theme.js";

export interface TextFieldProps extends Omit<ComponentProps<typeof TextInput>, "editable" | "placeholderTextColor"> {
  /** Co wpisać; czyta to czytnik ekranu. */
  label: string;
  disabled?: boolean;
}

/** Pole tekstowe; z `multiline` rośnie razem z treścią do `maxHeight` ze stylu. */
export function TextField({
  label,
  disabled = false,
  multiline = false,
  style,
  onFocus,
  onBlur,
  ...props
}: TextFieldProps) {
  const { colors, mode, radius } = useMobileTheme();
  const [focused, setFocused] = useState(false);
  return (
    <TextInput
      {...props}
      multiline={multiline}
      accessibilityLabel={label}
      accessibilityState={{ disabled }}
      editable={!disabled}
      placeholderTextColor={colors.textMuted}
      selectionColor={colors.accent}
      cursorColor={colors.accentText}
      keyboardAppearance={mode}
      onFocus={(event) => {
        setFocused(true);
        onFocus?.(event);
      }}
      onBlur={(event) => {
        setFocused(false);
        onBlur?.(event);
      }}
      style={[
        styles.field,
        multiline ? styles.fieldMultiline : null,
        {
          borderRadius: radius.row,
          borderColor: focused ? colors.accent : colors.border,
          backgroundColor: colors.control,
          color: colors.text,
        },
        disabled ? styles.inactive : null,
        style,
      ]}
    />
  );
}

export interface SegmentedControlOption<Key extends string> {
  key: Key;
  label: string;
}

export interface SegmentedControlProps<Key extends string> {
  /** Co się tu wybiera, np. „Filtr skrzynki”; czyta to czytnik ekranu. */
  label: string;
  options: readonly SegmentedControlOption<Key>[];
  value: Key;
  onChange: (key: Key) => void;
}

/** Wybór jednej z dwóch do czterech krótkich opcji, np. „Nieprzeczytane” i „Wszystkie”. */
export function SegmentedControl<Key extends string>({ label, options, value, onChange }: SegmentedControlProps<Key>) {
  const { colors, radius } = useMobileTheme();
  return (
    <View
      role="radiogroup"
      aria-label={label}
      style={[styles.segments, { borderRadius: radius.row, backgroundColor: colors.control }]}
    >
      {options.map((option) => {
        const selected = option.key === value;
        return (
          <Pressable
            key={option.key}
            role="radio"
            aria-checked={selected}
            aria-label={option.label}
            // Pasek ma 36 punktów, a cel dotyku 44
            hitSlop={{ top: 4, bottom: 4 }}
            onPress={() => onChange(option.key)}
            style={({ pressed }) => [
              styles.segment,
              { borderRadius: radius.control },
              selected ? { backgroundColor: colors.cardOpaque } : pressed ? { backgroundColor: colors.pressed } : null,
            ]}
          >
            <AppText
              variant="muted"
              numberOfLines={1}
              style={[styles.segmentLabel, selected ? { color: colors.text } : null]}
            >
              {option.label}
            </AppText>
          </Pressable>
        );
      })}
    </View>
  );
}

export interface SwitchItemProps {
  title: string;
  description?: string;
  value: boolean;
  onChange: (value: boolean) => void;
  disabled?: boolean;
  /** Etykieta obok nazwy, np. „Obowiązkowe”. */
  badge?: string;
}

/** Sam rysunek włącznika: dotyk i opis dla czytnika ma element nad nim. */
function SwitchImage({ value, disabled }: { value: boolean; disabled: boolean }) {
  const { colors } = useMobileTheme();
  return (
    <View pointerEvents="none" aria-hidden importantForAccessibility="no-hide-descendants">
      <Switch
        value={value}
        disabled={disabled}
        trackColor={{ true: colors.accent, false: colors.border }}
        ios_backgroundColor={colors.border}
        thumbColor={colors.knob}
      />
    </View>
  );
}

function SettingText({ title, description, badge }: Pick<SwitchItemProps, "title" | "description" | "badge">) {
  return (
    <>
      <View style={styles.rowTitle}>
        <AppText style={styles.shrink}>{title}</AppText>
        {badge ? <Badge label={badge} /> : null}
      </View>
      {description ? <AppText variant="muted">{description}</AppText> : null}
    </>
  );
}

/** Wiersz ustawienia z włącznikiem; dotknąć można całego wiersza. */
export function SwitchItem({ title, description, value, onChange, disabled = false, badge }: SwitchItemProps) {
  const { colors } = useMobileTheme();
  return (
    <Pressable
      role="switch"
      aria-checked={value}
      aria-disabled={disabled}
      aria-label={[title, badge, description].filter(Boolean).join(". ")}
      disabled={disabled}
      onPress={() => onChange(!value)}
      style={({ pressed }) => [styles.row, pressed ? { backgroundColor: colors.pressed } : null]}
    >
      <View style={styles.rowText}>
        <SettingText title={title} description={description} badge={badge} />
      </View>
      <SwitchImage value={value} disabled={disabled} />
    </Pressable>
  );
}

export interface SwitchColumn<Key extends string> {
  key: Key;
  /** Krótka nazwa kolumny, np. „E-mail”. */
  label: string;
}

/** Przy większej czcionce tekst potrzebuje więcej miejsca, więc kolumny schodzą wtedy pod niego. */
function useColumnTextStyle(): ViewStyle {
  const { fontScale } = useWindowDimensions();
  return { flexGrow: 1, flexShrink: 1, flexBasis: COLUMN_TEXT_WIDTH * fontScale, gap: 2 };
}

export interface SwitchColumnsHeaderProps {
  columns: readonly SwitchColumn<string>[];
  /** Zdanie obok nazw kolumn, np. kiedy działają powiadomienia na telefon. */
  note?: string;
}

/** Nazwy kolumn nad wierszami `SwitchColumnsItem`. */
export function SwitchColumnsHeader({ columns, note }: SwitchColumnsHeaderProps) {
  const textStyle = useColumnTextStyle();
  return (
    <View style={[styles.row, styles.columnsRow, styles.columnsHeader]}>
      <View style={textStyle}>{note ? <AppText variant="muted">{note}</AppText> : null}</View>
      {/* Każdy przełącznik ma nazwę kolumny w swoim opisie */}
      <View style={styles.columns} aria-hidden importantForAccessibility="no-hide-descendants">
        {columns.map(({ key, label }) => (
          <AppText key={key} variant="muted" numberOfLines={1} maxFontSizeMultiplier={1.4} style={styles.columnLabel}>
            {label}
          </AppText>
        ))}
      </View>
    </View>
  );
}

export interface SwitchColumnsItemProps<Key extends string> {
  title: string;
  description?: string;
  /** Etykieta obok nazwy, np. „Obowiązkowe”. */
  badge?: string;
  columns: readonly SwitchColumn<Key>[];
  /** Stan w każdej kolumnie; `null` zostawia w niej puste miejsce. */
  values: Readonly<Record<Key, boolean | null>>;
  onChange: (key: Key, value: boolean) => void;
  disabled?: boolean;
}

/** Wiersz ustawienia z osobnym włącznikiem w każdej kolumnie, np. „E-mail” i „Telefon”. */
export function SwitchColumnsItem<Key extends string>({
  title,
  description,
  badge,
  columns,
  values,
  onChange,
  disabled = false,
}: SwitchColumnsItemProps<Key>) {
  const { colors, radius } = useMobileTheme();
  const textStyle = useColumnTextStyle();
  return (
    <View style={[styles.row, styles.columnsRow]}>
      <View style={textStyle}>
        <SettingText title={title} description={description} badge={badge} />
      </View>
      <View style={styles.columns}>
        {columns.map(({ key, label }) => {
          const value = values[key];
          if (value === null) return <View key={key} style={styles.column} />;
          return (
            <Pressable
              key={key}
              role="switch"
              aria-checked={value}
              aria-disabled={disabled}
              aria-label={[`${title}, ${label}`, badge].filter(Boolean).join(". ")}
              disabled={disabled}
              onPress={() => onChange(key, !value)}
              style={({ pressed }) => [
                styles.column,
                { borderRadius: radius.control },
                pressed ? { backgroundColor: colors.pressed } : null,
              ]}
            >
              <SwitchImage value={value} disabled={disabled} />
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

export interface SheetProps {
  open: boolean;
  /** Nagłówek arkusza, np. „Zmień status”. */
  title: string;
  onClose: () => void;
  children: ReactNode;
}

/** Arkusz od dołu ekranu: wybór z listy albo krótkie działanie. Zamyka go tło, krzyżyk i gest powrotu Androida. */
export function Sheet({ open, title, onClose, children }: SheetProps) {
  const { colors, radius, gap, shadow } = useMobileTheme();
  const insets = useSafeAreaInsets();
  return (
    <Modal
      visible={open}
      transparent
      statusBarTranslucent
      navigationBarTranslucent
      animationType="fade"
      onRequestClose={onClose}
    >
      <View
        style={[
          styles.overlay,
          { backgroundColor: colors.overlay, paddingTop: insets.top + 48, paddingHorizontal: gap },
        ]}
      >
        <Pressable style={StyleSheet.absoluteFill} aria-hidden onPress={onClose} />
        <View
          role="dialog"
          aria-modal
          accessibilityViewIsModal
          aria-label={title}
          style={[
            styles.sheet,
            {
              marginBottom: Math.max(gap, insets.bottom),
              borderRadius: radius.card,
              borderColor: colors.cardBorder,
              backgroundColor: colors.sheet,
              boxShadow: shadow,
            },
          ]}
        >
          <View style={styles.sheetHeader}>
            <AppText variant="heading" style={styles.grow}>
              {title}
            </AppText>
            <IconButton icon={X} label="Zamknij" onPress={onClose} />
          </View>
          <ScrollView style={styles.sheetBody} alwaysBounceVertical={false} keyboardShouldPersistTaps="handled">
            {children}
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
}

export interface OptionItemProps {
  label: string;
  description?: string;
  /** Ikona albo awatar przed nazwą. */
  leading?: ReactNode;
  selected?: boolean;
  disabled?: boolean;
  onPress: () => void;
  style?: StyleProp<ViewStyle>;
}

/** Jedna opcja do wyboru, zwykle w `Sheet`; wybrana ma znacznik. */
export function OptionItem({
  label,
  description,
  leading,
  selected = false,
  disabled = false,
  onPress,
  style,
}: OptionItemProps) {
  const { colors } = useMobileTheme();
  return (
    <Pressable
      role="radio"
      aria-checked={selected}
      aria-disabled={disabled}
      aria-label={description ? `${label}. ${description}` : label}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [
        styles.row,
        selected ? { backgroundColor: colors.selected } : pressed ? { backgroundColor: colors.pressed } : null,
        disabled ? styles.inactive : null,
        style,
      ]}
    >
      {leading}
      <View style={styles.rowText}>
        <AppText>{label}</AppText>
        {description ? <AppText variant="muted">{description}</AppText> : null}
      </View>
      {selected ? <Check size={18} color={colors.accentText} /> : null}
    </Pressable>
  );
}

/** Przełącznik iPhone'a ma 63 punkty szerokości. */
const COLUMN_WIDTH = 72;
/** Najmniejsza szerokość opisu obok kolumn, przy zwykłej czcionce; na ekranie 360 punktów mieszczą się dwie. */
const COLUMN_TEXT_WIDTH = 148;

const styles = StyleSheet.create({
  // W przeglądarce pole bez własnej pozycji chowa się pod szkłem karty
  field: {
    position: "relative",
    minHeight: 44,
    borderWidth: 1,
    paddingHorizontal: 14,
    paddingVertical: 10,
    fontSize: 15,
  },
  fieldMultiline: { textAlignVertical: "top", lineHeight: 21 },
  inactive: { opacity: 0.5 },
  segments: { flexDirection: "row", gap: 2, padding: 2 },
  segment: { flex: 1, minHeight: 32, paddingHorizontal: 8, alignItems: "center", justifyContent: "center" },
  segmentLabel: { fontWeight: "500", textAlign: "center" },
  row: {
    minHeight: 48,
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    paddingHorizontal: 16,
    paddingVertical: 10,
  },
  rowText: { flex: 1, gap: 2 },
  rowTitle: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: 8 },
  columnsRow: { flexWrap: "wrap", rowGap: 4 },
  columnsHeader: { minHeight: 0, alignItems: "flex-end" },
  columns: { flexDirection: "row", marginLeft: "auto" },
  column: { width: COLUMN_WIDTH, minHeight: 44, alignItems: "center", justifyContent: "center" },
  columnLabel: { width: COLUMN_WIDTH, textAlign: "center" },
  shrink: { flexShrink: 1 },
  grow: { flex: 1 },
  overlay: { flex: 1, justifyContent: "flex-end" },
  sheet: { flexShrink: 1, borderWidth: 1, overflow: "hidden", width: "100%", maxWidth: 560, alignSelf: "center" },
  sheetHeader: { flexDirection: "row", alignItems: "center", paddingLeft: 16, paddingRight: 6, paddingVertical: 6 },
  sheetBody: { flexGrow: 0, flexShrink: 1 },
});
