import { StartupEntrance } from "../components/StartupEntrance";
import { I18nProvider } from "@apollo/kit";
import { TooltipProvider } from "@/components/ui/tooltip";
import { Toaster } from "@/components/ui/sonner";
import { dictionaries, en } from "../i18n";
import { AppStateProvider } from "../lib/AppStateProvider";
import { RouterProvider } from "../lib/router";
import { StartupSignIn } from "../components/Account";
import { Gate } from "./Gate";
import { ThemeSync } from "./ThemeSync";

export function App() {
  return (
    <I18nProvider dictionaries={dictionaries} fallback={en}>
      <AppStateProvider>
        <RouterProvider>
          <TooltipProvider delayDuration={300}>
            <ThemeSync />
            <StartupEntrance>
              <Gate />
              <StartupSignIn />
            </StartupEntrance>
            <Toaster position="bottom-right" />
          </TooltipProvider>
        </RouterProvider>
      </AppStateProvider>
    </I18nProvider>
  );
}
