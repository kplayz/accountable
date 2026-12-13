import { FileText, LayoutDashboard, Search } from "lucide-react";
import { useEffect, useRef } from "react";
import { ConfirmCard } from "@/copilot/ConfirmCard";
import type { Item } from "@/copilot/conversation";
import type { LineIcon } from "@/copilot/lookups";
import { cn } from "@/lib/utils";

const ICONS: Record<LineIcon, typeof Search> = {
  search: Search,
  record: FileText,
  dashboard: LayoutDashboard,
};

function Entry({
  item,
  onConfirm,
  onCancel,
}: {
  item: Item;
  onConfirm: () => void;
  onCancel: () => void;
}) {
  switch (item.kind) {
    case "question":
      return (
        <p className="ml-8 justify-self-end rounded-control bg-page px-3 py-2 break-words whitespace-pre-wrap">
          {item.text}
        </p>
      );
    // Plain text, so nothing in an answer becomes a link or an image (R30).
    case "answer":
      return <p className="break-words whitespace-pre-wrap">{item.text}</p>;
    case "problem":
      return <p className="text-rasp-ink">{item.text}</p>;
    case "tool": {
      const Icon = ICONS[item.icon];
      return (
        <p
          className={cn(
            "flex items-start gap-2 text-small text-ink-muted",
            item.state === "failed" && "text-rasp-ink",
          )}
        >
          <Icon aria-hidden className="mt-px size-3.5 shrink-0" />
          <span className="min-w-0 break-words">{item.text}</span>
        </p>
      );
    }
    case "card":
      return (
        <ConfirmCard
          card={item.card}
          state={item.state}
          error={item.error}
          onConfirm={onConfirm}
          onCancel={onCancel}
        />
      );
  }
}

/** The questions, the tools used, the cards and the answers, newest at the bottom. */
export function Transcript({
  items,
  working,
  onConfirm,
  onCancel,
}: {
  items: Item[];
  working: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}) {
  const log = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const element = log.current;
    if (element) element.scrollTop = element.scrollHeight;
  }, [items, working]);
  return (
    <div
      ref={log}
      role="log"
      aria-label="Conversation"
      className="grid min-h-0 flex-1 content-start gap-3 overflow-y-auto px-4 py-2"
    >
      {items.map((item) => (
        <Entry key={item.id} item={item} onConfirm={onConfirm} onCancel={onCancel} />
      ))}
      {working && <p className="text-small text-ink-muted">Working…</p>}
    </div>
  );
}
