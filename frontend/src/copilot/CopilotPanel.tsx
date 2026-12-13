import { useEffect, useId, useRef } from "react";
import { useCopilotSettings } from "@/api/copilot";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Transcript } from "@/copilot/Transcript";
import type { useConversation } from "@/copilot/conversation";

export const NOT_SET_UP = "The Copilot isn't set up. It needs an OpenRouter key.";
export const EXAMPLES = [
  "Which deals are closing this month?",
  "Move the Acme deal to Negotiation",
];
const MAX_LENGTH = 2000;

/** The panel beside the page (2.10). */
export function CopilotPanel({
  items,
  status,
  draft,
  conversation,
  onClose,
}: ReturnType<typeof useConversation> & { onClose: () => void }) {
  const panel = useRef<HTMLElement>(null);
  const box = useRef<HTMLTextAreaElement>(null);
  const boxId = useId();
  const settings = useCopilotSettings();
  const notSetUp = settings.data?.available === false;

  useEffect(() => {
    if (notSetUp) panel.current?.focus();
    else box.current?.focus();
  }, [notSetUp]);

  // Escape closes the panel when the cursor is in it.
  useEffect(() => {
    const element = panel.current;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    element?.addEventListener("keydown", onKeyDown);
    return () => element?.removeEventListener("keydown", onKeyDown);
  }, [onClose]);

  // The card's buttons go once pressed, so the cursor moves to the box rather than being lost.
  const answer = (decision: () => void) => () => {
    decision();
    box.current?.focus();
  };

  return (
    <aside
      ref={panel}
      tabIndex={-1}
      aria-label="Copilot"
      className="sticky top-16 mr-4 mb-4 flex h-[calc(100vh-5rem)] w-[360px] shrink-0 flex-col rounded-panel bg-panel"
    >
      <div className="flex items-center gap-2 px-4 pt-3 pb-2">
        <h2 className="mr-auto text-section font-semibold">Copilot</h2>
        <Button variant="ghost" size="sm" onClick={conversation.clear}>
          Clear
        </Button>
        <Button variant="ghost" size="sm" onClick={onClose}>
          Close
        </Button>
      </div>

      {items.length === 0 && !notSetUp ? (
        <div className="min-h-0 flex-1 overflow-y-auto px-4 py-2">
          <p className="font-serif text-[18px] text-ink-muted italic">
            Ask a question, or ask for a change.
          </p>
          <div className="mt-3 grid justify-items-start gap-2">
            {EXAMPLES.map((example) => (
              <button
                key={example}
                type="button"
                className="rounded-control bg-page px-3 py-2 text-left hover:bg-slot"
                onClick={() => {
                  conversation.setDraft(example);
                  box.current?.focus();
                }}
              >
                {example}
              </button>
            ))}
          </div>
        </div>
      ) : (
        <Transcript
          items={items}
          working={status === "working"}
          onConfirm={answer(conversation.confirm)}
          onCancel={answer(conversation.cancel)}
        />
      )}
      {notSetUp && <p className="px-4 py-2 text-rasp-ink">{NOT_SET_UP}</p>}

      <form
        className="px-4 pt-2 pb-3"
        onSubmit={(event) => {
          event.preventDefault();
          conversation.send();
        }}
      >
        <label htmlFor={boxId} className="sr-only">
          Message
        </label>
        <Textarea
          ref={box}
          id={boxId}
          value={draft}
          disabled={notSetUp}
          maxLength={MAX_LENGTH}
          placeholder="Ask a question or request a change"
          onChange={(event) => conversation.setDraft(event.target.value)}
          onKeyDown={(event) => {
            if (event.key !== "Enter" || event.shiftKey || event.nativeEvent.isComposing) return;
            event.preventDefault();
            conversation.send();
          }}
          className="resize-none"
        />
        <div className="mt-2 flex justify-end gap-2">
          {status !== "idle" && (
            <Button
              variant="secondary"
              onClick={() => {
                conversation.stop();
                box.current?.focus();
              }}
            >
              Stop
            </Button>
          )}
          {status !== "working" && (
            <Button type="submit" disabled={notSetUp}>
              Send
            </Button>
          )}
        </div>
        <p className="mt-2 text-small text-ink-muted">
          Your questions and the records it looks up are sent to OpenRouter.
        </p>
      </form>
    </aside>
  );
}
