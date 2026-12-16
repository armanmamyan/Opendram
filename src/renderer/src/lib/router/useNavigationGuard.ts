import { useEffect, useRef } from "react";
import { useRouter } from "./useRouter";

/** A successful save can clear the guard synchronously before navigating. */
export function useNavigationGuard(dirty: boolean) {
  const { registerGuard } = useRouter();
  const dirtyRef = useRef(dirty);
  dirtyRef.current = dirty;
  useEffect(() => registerGuard(() => dirtyRef.current), [registerGuard]);
  return () => {
    dirtyRef.current = false;
  };
}
