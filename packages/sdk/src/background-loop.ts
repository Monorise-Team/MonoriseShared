/** Wspólna pętla zleceń z Core (eksport i usuwanie danych firmy, ADR-0120). Nie jest częścią publicznego API paczki. */
export interface BackgroundLoop {
  /** Wykonuje jeden przebieg. Równoległe wywołania dostają ten sam przebieg. */
  runOnce(): Promise<void>;
  /** Sprawdza od razu, np. po zdarzeniu z Core. Bez `start()` nic nie robi. */
  wake(): void;
  /** Uruchamia sprawdzanie w tle. Zwrócona funkcja przerywa także trwający przebieg. */
  start(): () => void;
}

interface BackgroundSession {
  stopped: boolean;
  readonly controller: AbortController;
  timer: ReturnType<typeof setTimeout> | null;
  runningStep: boolean;
  wakePending: boolean;
}

/** Łączy zatrzymanie pętli z limitem czasu jednego żądania. */
export function combineSignal(stopSignal: AbortSignal | undefined, timeoutMs: number): AbortSignal {
  const timeout = AbortSignal.timeout(timeoutMs);
  return stopSignal ? AbortSignal.any([stopSignal, timeout]) : timeout;
}

/** Powtarza `execute` co `intervalMs` i po `wake()`. `execute` sam obsługuje swoje błędy. */
export function createBackgroundLoop(
  execute: (stopSignal: AbortSignal | undefined) => Promise<void>,
  intervalMs: number,
): BackgroundLoop {
  let flight: Promise<void> | null = null;
  let activeSession: BackgroundSession | null = null;

  function runWithSignal(stopSignal: AbortSignal | undefined): Promise<void> {
    flight ??= execute(stopSignal).finally(() => {
      flight = null;
    });
    return flight;
  }

  function scheduleNext(session: BackgroundSession): void {
    if (session.stopped) return;
    session.timer = setTimeout(() => {
      session.timer = null;
      void runSessionStep(session);
    }, intervalMs);
    // W Node.js oczekiwanie na następne sprawdzenie nie może wstrzymywać zamknięcia procesu.
    (session.timer as { unref?: () => void }).unref?.();
  }

  async function runSessionStep(session: BackgroundSession): Promise<void> {
    if (session.stopped || session.runningStep) return;
    session.runningStep = true;
    try {
      do {
        session.wakePending = false;
        await runWithSignal(session.controller.signal);
      } while (!session.stopped && session.wakePending);
    } finally {
      session.runningStep = false;
    }
    scheduleNext(session);
  }

  return {
    runOnce: () => runWithSignal(activeSession?.controller.signal),
    wake() {
      const session = activeSession;
      if (session === null || session.stopped) return;
      if (session.runningStep) {
        session.wakePending = true;
        return;
      }
      if (session.timer !== null) {
        clearTimeout(session.timer);
        session.timer = null;
      }
      void runSessionStep(session);
    },
    start() {
      const session: BackgroundSession = {
        stopped: false,
        controller: new AbortController(),
        timer: null,
        runningStep: false,
        wakePending: false,
      };
      activeSession = session;
      void runSessionStep(session);
      return () => {
        if (session.stopped) return;
        session.stopped = true;
        if (session.timer !== null) {
          clearTimeout(session.timer);
          session.timer = null;
        }
        if (activeSession === session) {
          activeSession = null;
        }
        session.controller.abort();
      };
    },
  };
}
