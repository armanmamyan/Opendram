import { useI18n } from "@apollo/kit";
import { toast } from "sonner";
import type { AiProvider, AiProviderConfig } from "../../../../shared/ai";
import { aiErrorText, configOf, wasDeclined } from "../../components/ai";
import { call } from "../../lib/casp";

/** Saves a change to one provider. Resolves false when it was not saved. */
export function useSaveProvider(
  provider: AiProvider,
  onList: (list: AiProvider[]) => void,
) {
  const { locale } = useI18n();
  return async (patch: Partial<AiProviderConfig>): Promise<boolean> => {
    try {
      onList(
        await call("ai.providers.save", {
          provider: { ...configOf(provider), ...patch },
          create: false,
        }),
      );
      return true;
    } catch (err) {
      if (!wasDeclined(err)) toast.error(aiErrorText(err, locale));
      return false;
    }
  };
}
