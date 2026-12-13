import { useEffect, useState, useSyncExternalStore } from "react";
import { askCopilot, type ChatMessage, type ToolCall } from "@/api/copilot";
import { ApiError, reloadEverything } from "@/api/client";
import { type Card, CHANGES, type Change, type Prepared } from "@/copilot/changes";
import { type LineIcon, type Lookup, LOOKUPS } from "@/copilot/lookups";

/**
 * The conversation with the Copilot and the loop that runs it (3.14): ask the model, run the tools
 * it wants, wait for a card, and ask again. It lives outside the panel, so it carries on while the
 * panel is closed.
 */

export const MAX_REQUESTS = 8;
export const TOO_MANY_STEPS = "That took too many steps. Try asking for less at once.";

const CANCELLED = "The person cancelled. Nothing changed.";

export type ToolState = "running" | "done" | "failed";
export type CardState = "waiting" | "saving" | "done" | "cancelled" | "failed";

/** What the panel shows, in order. */
export type Item =
  | { kind: "question" | "answer" | "problem"; id: number; text: string }
  | { kind: "tool"; id: number; text: string; icon: LineIcon; state: ToolState }
  | { kind: "card"; id: number; card: Card; state: CardState; error?: string };

type NewItem = Item extends infer I ? (I extends Item ? Omit<I, "id"> : never) : never;

export type Snapshot = {
  items: Item[];
  /** Working on an answer, or waiting for the person to answer a card. */
  status: "idle" | "working" | "waiting";
  draft: string;
};

const EMPTY: Snapshot = { items: [], status: "idle", draft: "" };

export class Conversation {
  private snapshot = EMPTY;
  private listeners = new Set<() => void>();
  private messages: ChatMessage[] = [];
  private turn: AbortController | null = null;
  private decide: ((confirmed: boolean) => void) | null = null;
  private lastId = 0;
  /** What the model is told if Stop comes while a confirmed change is on its way. */
  private inFlight: string | null = null;

  subscribe = (listener: () => void) => {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  };

  getSnapshot = () => this.snapshot;

  setDraft = (draft: string) => this.set({ draft });

  /** Sends what's in the box. A card still waiting is cancelled first. */
  send = () => {
    const text = this.snapshot.draft.trim();
    if (!text || this.snapshot.status === "working") return;
    this.stop();
    void this.run(text);
  };

  /** Ends the answer here. A change already confirmed and sent isn't undone. */
  stop = () => {
    if (!this.turn) return;
    this.turn.abort();
    this.turn = null;
    this.decide?.(false);
    this.decide = null;
    this.closeCalls();
    this.set({
      status: "idle",
      items: this.snapshot.items
        // A tool stopped halfway has nothing to say.
        .filter((item) => !(item.kind === "tool" && item.state === "running"))
        .map((item) =>
          item.kind === "card" && item.state === "waiting" ? { ...item, state: "cancelled" } : item,
        ),
    });
  };

  clear = () => {
    this.stop();
    this.messages = [];
    this.set({ items: [] });
  };

  confirm = () => {
    this.decide?.(true);
    this.decide = null;
  };

  cancel = () => {
    this.decide?.(false);
    this.decide = null;
  };

  private async run(text: string) {
    const turn = new AbortController();
    this.turn = turn;
    const start = this.messages.length;
    this.messages.push({ role: "user", content: text });
    this.add({ kind: "question", text });
    this.set({ status: "working", draft: "" });
    try {
      await this.answer(turn.signal);
    } catch (error) {
      if (turn.signal.aborted) return;
      this.closeCalls();
      // With nothing done yet, the question is dropped, so asking again doesn't ask it twice.
      if (this.messages.length === start + 1) this.messages.pop();
      this.add({ kind: "problem", text: (error as Error).message });
      this.set({ draft: this.snapshot.draft || text });
    }
    if (turn.signal.aborted) return;
    this.turn = null;
    this.set({ status: "idle" });
  }

  private async answer(signal: AbortSignal) {
    for (let request = 1; request <= MAX_REQUESTS; request++) {
      const reply = await askCopilot(this.messages, signal);
      signal.throwIfAborted();
      this.messages.push(reply);
      if (reply.content) this.add({ kind: "answer", text: reply.content });
      const calls = reply.tool_calls ?? [];
      if (calls.length === 0) return;
      // Their results would need another request, so they aren't run.
      if (request === MAX_REQUESTS) break;
      for (const call of calls) {
        const result = await this.runTool(call, signal);
        signal.throwIfAborted();
        this.addResult(call, result);
      }
    }
    throw new Error(TOO_MANY_STEPS);
  }

  /** Runs one tool call and gives what the model is told. */
  private async runTool(call: ToolCall, signal: AbortSignal): Promise<string> {
    const { name, arguments: json } = call.function;
    if (Object.hasOwn(LOOKUPS, name)) return this.lookUp(LOOKUPS[name], json, signal);
    if (Object.hasOwn(CHANGES, name)) return this.change(CHANGES[name], json, signal);
    return `There's no tool called ${name}. Nothing was done.`;
  }

  private async lookUp(tool: Lookup, json: string, signal: AbortSignal): Promise<string> {
    const line = this.add({
      kind: "tool",
      icon: tool.icon,
      state: "running",
      text: tool.running(json),
    });
    try {
      const found = await tool.run(json, signal);
      this.update(line, { state: "done", text: found.line });
      return JSON.stringify(found.result);
    } catch (error) {
      signal.throwIfAborted();
      this.update(line, { state: "failed", text: tool.failed(json) });
      return `It failed: ${(error as Error).message}`;
    }
  }

  private async change(tool: Change, json: string, signal: AbortSignal): Promise<string> {
    let prepared: Prepared;
    try {
      prepared = await tool.prepare(json, signal);
    } catch (error) {
      signal.throwIfAborted();
      this.add({
        kind: "tool",
        icon: "record",
        state: "failed",
        text: "Couldn't prepare the change",
      });
      return `It failed, and nothing changed: ${(error as Error).message}`;
    }
    signal.throwIfAborted();
    const card = this.add({ kind: "card", card: prepared.card, state: "waiting" });
    const confirmed = await this.decision();
    signal.throwIfAborted();
    if (!confirmed) {
      this.update(card, { state: "cancelled" });
      this.set({ status: "working" });
      return CANCELLED;
    }
    return this.saveChange(card, prepared, signal);
  }

  private decision(): Promise<boolean> {
    return new Promise((resolve) => {
      this.decide = resolve;
      this.set({ status: "waiting" });
    });
  }

  private async saveChange(card: number, prepared: Prepared, signal: AbortSignal) {
    this.update(card, { state: "saving" });
    this.set({ status: "working" });
    this.inFlight = "Confirmed and sent. The person then stopped, so the outcome isn't known.";
    try {
      const saved = await prepared.send();
      this.update(card, { state: "done" });
      void reloadEverything();
      return `Done. The change was saved: ${JSON.stringify(saved)}`;
    } catch (error) {
      const message = error instanceof ApiError ? error.message : "Couldn't save. Try again.";
      this.update(card, { state: "failed", error: message });
      return `It failed, and nothing changed: ${message}`;
    } finally {
      this.inFlight = null;
      signal.throwIfAborted();
    }
  }

  /**
   * Gives every tool call a result. A provider refuses a conversation where one has none, which
   * Stop, a new message or a failure partway can all leave behind.
   */
  private closeCalls() {
    const answered = new Set(
      this.messages.flatMap((m) => (m.role === "tool" ? [m.tool_call_id] : [])),
    );
    const open = this.messages.flatMap((m) =>
      m.role === "assistant" ? (m.tool_calls ?? []).filter((c) => !answered.has(c.id)) : [],
    );
    for (const [i, call] of open.entries()) {
      this.addResult(call, i === 0 && this.inFlight ? this.inFlight : CANCELLED);
    }
  }

  private addResult(call: ToolCall, content: string) {
    this.messages.push({ role: "tool", tool_call_id: call.id, content });
  }

  private add(item: NewItem): number {
    const id = ++this.lastId;
    this.set({ items: [...this.snapshot.items, { ...item, id } as Item] });
    return id;
  }

  private update(
    id: number,
    fields: Partial<{ state: ToolState | CardState; text: string; error: string }>,
  ) {
    this.set({
      items: this.snapshot.items.map((item) =>
        item.id === id ? ({ ...item, ...fields } as Item) : item,
      ),
    });
  }

  private set(fields: Partial<Snapshot>) {
    this.snapshot = { ...this.snapshot, ...fields };
    for (const listener of this.listeners) listener();
  }
}

/**
 * The conversation for as long as the app is on screen. Signing out takes the app away, which
 * stops any answer on its way.
 */
export function useConversation() {
  const [conversation] = useState(() => new Conversation());
  const snapshot = useSyncExternalStore(conversation.subscribe, conversation.getSnapshot);
  useEffect(() => () => conversation.stop(), [conversation]);
  return { ...snapshot, conversation };
}
