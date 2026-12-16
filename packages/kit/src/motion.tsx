import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from "react";

const STORAGE_KEY = "casp.motion-preference";

export type MotionPreference = "full" | "reduced";

interface MotionContextValue {
  preference: MotionPreference;
  /** True when the app should soften motion (explicit toggle or OS setting). */
  reduced: boolean;
  systemReduced: boolean;
  setPreference: (value: MotionPreference) => void;
  toggle: () => void;
}

const MotionContext = createContext<MotionContextValue | null>(null);

function readStored(): MotionPreference | null {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    return raw === "reduced" || raw === "full" ? raw : null;
  } catch {
    return null;
  }
}

export function MotionProvider({ children }: { children: React.ReactNode }) {
  const [preference, setPreferenceState] = useState<MotionPreference>("full");
  const [systemReduced, setSystemReduced] = useState(false);

  // Read after mount so SSR markup and hydration match.
  useEffect(() => {
    const media = window.matchMedia("(prefers-reduced-motion: reduce)");
    const stored = readStored();
    setSystemReduced(media.matches);
    setPreferenceState(stored ?? (media.matches ? "reduced" : "full"));

    const onChange = (e: MediaQueryListEvent) => {
      setSystemReduced(e.matches);
      if (!readStored()) setPreferenceState(e.matches ? "reduced" : "full");
    };
    media.addEventListener("change", onChange);
    return () => media.removeEventListener("change", onChange);
  }, []);

  const reduced = preference === "reduced";

  useEffect(() => {
    document.documentElement.dataset["motion"] = reduced ? "reduced" : "full";
  }, [reduced]);

  const setPreference = useCallback((value: MotionPreference) => {
    setPreferenceState(value);
    try {
      window.localStorage.setItem(STORAGE_KEY, value);
    } catch {
      /* storage unavailable — session-only preference */
    }
  }, []);

  const value = useMemo<MotionContextValue>(
    () => ({
      preference,
      reduced,
      systemReduced,
      setPreference,
      toggle: () => setPreference(reduced ? "full" : "reduced"),
    }),
    [preference, reduced, systemReduced, setPreference],
  );

  return (
    <MotionContext.Provider value={value}>{children}</MotionContext.Provider>
  );
}

export function useMotionPreference(): MotionContextValue {
  const ctx = useContext(MotionContext);
  if (ctx) return ctx;
  return {
    preference: "full",
    reduced: false,
    systemReduced: false,
    setPreference: () => {},
    toggle: () => {},
  };
}
