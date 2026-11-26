import type { AppEvent } from "./types";

export function subscribe(onEvent: (event: AppEvent) => void): () => void {
  const source = new EventSource("/api/events");
  const handle = (message: MessageEvent<string>) =>
    onEvent(JSON.parse(message.data) as AppEvent);
  const types = [
    "TASK_UPDATED",
    "STEP_UPDATED",
    "APPROVAL_REQUESTED",
    "APPROVAL_RESOLVED",
  ];

  types.forEach((type) => source.addEventListener(type, handle));

  return () => {
    types.forEach((type) => source.removeEventListener(type, handle));
    source.close();
  };
}
