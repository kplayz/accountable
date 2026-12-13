import type { AssistantMessage, ChatMessage } from "@/api/copilot";

/** A scripted model for the Copilot's tests. */

export const says = (content: string): AssistantMessage => ({ role: "assistant", content });

/** A reply that asks for tools, each as `[name, arguments]`. */
export function uses(...calls: [string, object | string][]): AssistantMessage {
  return {
    role: "assistant",
    content: null,
    tool_calls: calls.map(([name, args], i) => ({
      id: `call-${name}-${i}`,
      type: "function",
      function: { name, arguments: typeof args === "string" ? args : JSON.stringify(args) },
    })),
  };
}

/**
 * Answers `POST /copilot/chat` with each reply in turn, and keeps each conversation sent. A
 * function is called when its turn comes, so it can answer later.
 */
export function model(...replies: (AssistantMessage | Response | (() => unknown))[]) {
  const sent: ChatMessage[][] = [];
  const reply = (body: unknown) => {
    sent.push((body as { messages: ChatMessage[] }).messages);
    const next = replies.shift() ?? says("Nothing more.");
    return typeof next === "function" ? next() : next;
  };
  return { sent, routes: { "POST /copilot/chat": reply, "GET /copilot": { available: true } } };
}

/** What the model was told each tool gave, in the last conversation sent. */
export function results(sent: ChatMessage[][]): string[] {
  return (sent.at(-1) ?? []).flatMap((m) => (m.role === "tool" ? [m.content] : []));
}
