import { useQuery } from "@tanstack/react-query";
import { api } from "@/api/client";

export type ToolCall = {
  id: string;
  type: "function";
  function: { name: string; arguments: string };
};

/** The model's next message: an answer, or the tools it wants to use. */
export type AssistantMessage = {
  role: "assistant";
  content: string | null;
  tool_calls?: ToolCall[] | null;
};

/** The conversation as the backend and the model read it (3.14). */
export type ChatMessage =
  | { role: "user"; content: string }
  | AssistantMessage
  | { role: "tool"; tool_call_id: string; content: string };

/** Whether the backend has an OpenRouter key. */
export function useCopilotSettings() {
  return useQuery({
    queryKey: ["copilot"],
    queryFn: ({ signal }) => api<{ available: boolean }>("/copilot", { signal }),
  });
}

export function askCopilot(messages: ChatMessage[], signal: AbortSignal) {
  return api<AssistantMessage>("/copilot/chat", { method: "POST", body: { messages }, signal });
}
