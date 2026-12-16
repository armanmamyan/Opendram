import { useContext } from "react";
import { Ctx } from "./context";
import type { RouterValue } from "./types";

export function useRouter(): RouterValue {
  const v = useContext(Ctx);
  if (!v) throw new Error("useRouter outside RouterProvider");
  return v;
}
