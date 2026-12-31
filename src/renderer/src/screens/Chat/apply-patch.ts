import type { AiChat, AiChatPatch } from "../../../../shared/ai";

/** The chat after one change from main. */
export function applyPatch(
  chat: AiChat,
  patch: Exclude<AiChatPatch, { type: "removed" }>,
): AiChat {
  switch (patch.type) {
    case "meta":
      return { ...chat, ...patch.meta };
    case "item": {
      const at = chat.items.findIndex((i) => i.id === patch.item.id);
      return {
        ...chat,
        items:
          at < 0
            ? [...chat.items, patch.item]
            : chat.items.map((item, i) => (i === at ? patch.item : item)),
      };
    }
    case "delta":
      return {
        ...chat,
        items: chat.items.map((item) =>
          item.id === patch.itemId &&
          (item.type === "assistant" || item.type === "reasoning")
            ? { ...item, text: item.text + patch.text }
            : item,
        ),
      };
  }
}
