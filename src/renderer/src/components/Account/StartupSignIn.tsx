import { useEffect, useRef, useState } from "react";
import { useI18n } from "@apollo/kit";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { useApp } from "../../lib/store";
import { SignInActions } from "./SignInActions";

/** Prompt once per launch, after silent session restoration has finished. */
export function StartupSignIn() {
  const { ready, auth, workspace, workspaceDialog } = useApp();
  const { t } = useI18n();
  const checked = useRef(false);
  const [open, setOpen] = useState(false);

  useEffect(() => {
    if (!ready || !auth?.initialized || checked.current) return;
    checked.current = true;
    setOpen(
      auth.hasRegisteredAccount &&
        (auth.state === "signedOut" || auth.state === "expired"),
    );
  }, [ready, auth]);

  useEffect(() => {
    if (auth?.state === "signedIn" || auth?.state === "offlineGrace")
      setOpen(false);
  }, [auth?.state]);

  return (
    <Dialog
      open={open && !workspace && !workspaceDialog}
      onOpenChange={setOpen}
    >
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{t("app.signInAgain")}</DialogTitle>
          <DialogDescription>{t("auth.returningUser")}</DialogDescription>
        </DialogHeader>
        <DialogFooter>
          <Button variant="ghost" onClick={() => setOpen(false)}>
            {t("auth.continueWithoutAccount")}
          </Button>
          <SignInActions showSignUp={false} />
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
