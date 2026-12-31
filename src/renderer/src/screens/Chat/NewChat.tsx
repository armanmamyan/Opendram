import { useState } from "react";
import { useI18n } from "@apollo/kit";
import type { AiChatOptions, AiProvider } from "../../../../shared/ai";
import { useRouter } from "../../lib/router";
import { Composer } from "./Composer";
import { startingOptions } from "./chat-options";

/** Before the first message: a few questions people really ask. */
export function NewChat({
  providers,
  hasFolder,
}: {
  providers: AiProvider[];
  hasFolder: boolean;
}) {
  const { t } = useI18n();
  const { navigate } = useRouter();
  const [draft, setDraft] = useState("");
  const [picked, setPicked] = useState<AiChatOptions | null>(null);
  return (
    <div className="m-auto grid w-full max-w-3xl gap-6 px-6 py-8">
      <div className="grid gap-2 text-center">
        <h1 className="text-xl font-semibold">
          {t(hasFolder ? "ai.chat.empty" : "ai.chat.emptyTeam")}
        </h1>
        <p className="text-muted-foreground mx-auto max-w-lg text-sm">
          {t(hasFolder ? "ai.chat.emptyHint" : "ai.chat.teamHint")}
        </p>
      </div>
      <Composer
        chatId={null}
        running={false}
        providers={providers}
        options={picked ?? startingOptions(providers)}
        draft={draft}
        onDraft={setDraft}
        onOptions={setPicked}
        onSent={(id) => navigate(`/chat/${id}`)}
      />
      {hasFolder ? (
        <ul className="grid gap-1">
          {[1, 2, 3].map((n) => (
            <li key={n}>
              <button
                type="button"
                className="text-muted-foreground hover:bg-accent hover:text-foreground w-full cursor-pointer rounded-md px-3 py-2 text-left text-sm"
                onClick={() => setDraft(t(`ai.chat.suggest.${n}`))}
              >
                {t(`ai.chat.suggest.${n}`)}
              </button>
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}
