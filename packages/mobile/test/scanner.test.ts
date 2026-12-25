import { beforeEach, describe, expect, it, vi } from "vitest";

/** Telefon: system, zgoda na aparat i skaner systemowy. */
const phone = vi.hoisted(() => ({
  os: "ios",
  available: true,
  granted: true,
  launch: (async () => undefined) as () => Promise<void>,
  calls: [] as string[],
  listeners: new Set<(event: { data: string }) => void>(),
}));

vi.mock("react-native", () => ({
  Platform: {
    get OS() {
      return phone.os;
    },
  },
}));
vi.mock("expo-camera", () => ({
  Camera: {
    requestCameraPermissionsAsync: async () => {
      phone.calls.push("pytanie o aparat");
      return { granted: phone.granted };
    },
  },
  CameraView: {
    get isModernBarcodeScannerAvailable() {
      return phone.available;
    },
    launchScanner: (options: unknown) => {
      phone.calls.push(`skaner ${JSON.stringify(options)}`);
      return phone.launch();
    },
    dismissScanner: async () => void phone.calls.push("zamknięcie"),
    onModernBarcodeScanned: (listener: (event: { data: string }) => void) => {
      phone.listeners.add(listener);
      return { remove: () => void phone.listeners.delete(listener) };
    },
  },
}));

const { createQrScanner } = await import("../src/scanner.js");

const CODE = "https://auth.example.test/qr#kod";
const OPENED = 'skaner {"barcodeTypes":["qr"]}';
const show = (data: string) => phone.listeners.forEach((listener) => listener({ data }));
const opened = (times = 1) =>
  vi.waitFor(() => expect(phone.calls.filter((call) => call === OPENED)).toHaveLength(times));

beforeEach(() => {
  Object.assign(phone, { os: "ios", available: true, granted: true, launch: async () => undefined, calls: [] });
  phone.listeners.clear();
});

describe("skaner na iPhonie", () => {
  it("pyta o aparat dopiero przy skanowaniu i zamyka okno, zanim odda kod", async () => {
    const scan = createQrScanner()!;
    expect(phone.calls).toEqual([]);
    const result = scan();
    await opened();
    // iPhone zgłasza ten sam kod wiele razy, dopóki widzi go aparat.
    show(CODE);
    show("inny");
    expect(await result).toBe(CODE);
    expect(phone.calls).toEqual(["pytanie o aparat", OPENED, "zamknięcie"]);
    expect(phone.listeners.size).toBe(0);
  });

  it("bez zgody na aparat mówi, co zrobić, i nie otwiera skanera", async () => {
    phone.granted = false;
    await expect(createQrScanner()!()).rejects.toThrow("Włącz go w ustawieniach telefonu");
    expect(phone.calls).toEqual(["pytanie o aparat"]);
  });

  it("po zsunięciu okna można skanować drugi raz", async () => {
    const scan = createQrScanner()!;
    const first = scan();
    await opened();
    const second = scan();
    expect(await first).toBeNull();
    await opened(2);
    show(CODE);
    expect(await second).toBe(CODE);
    expect(phone.listeners.size).toBe(0);
  });

  it("dwa szybkie stuknięcia otwierają jeden skaner", async () => {
    const scan = createQrScanner()!;
    const first = scan();
    expect(await scan()).toBeNull();
    await opened();
    show(CODE);
    expect(await first).toBe(CODE);
    expect(phone.calls.filter((call) => call === OPENED)).toHaveLength(1);
  });

  it("gdy skaner się nie otworzy, proponuje zwykłe logowanie i pozwala spróbować ponownie", async () => {
    const scan = createQrScanner()!;
    phone.launch = () => Promise.reject(new Error("Scanner unavailable"));
    await expect(scan()).rejects.toThrow("Nie udało się otworzyć skanera");
    phone.launch = async () => undefined;
    const again = scan();
    await opened(2);
    show(CODE);
    expect(await again).toBe(CODE);
  });
});

describe("skaner na Androidzie", () => {
  beforeEach(() => {
    phone.os = "android";
  });

  it("nie pyta o aparat, bo skanuje aplikacja Google", async () => {
    phone.launch = async () => show(CODE);
    expect(await createQrScanner()!()).toBe(CODE);
    expect(phone.calls).toEqual([OPENED]);
  });

  it("zamknięcie skanera to nie błąd", async () => {
    phone.launch = () => Promise.reject(Object.assign(new Error(), { code: "ERR_BARCODE_SCANNING_CANCELLED" }));
    expect(await createQrScanner()!()).toBeNull();
    expect(phone.listeners.size).toBe(0);
  });

  it("bez usług Google nie ma skanera", () => {
    phone.available = false;
    expect(createQrScanner()).toBeUndefined();
  });
});
