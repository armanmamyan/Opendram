import { createContext } from "react";
import type { RouterValue } from "./types";

export const Ctx = createContext<RouterValue | null>(null);
