export type EventType =
  | "TASK_UPDATED"
  | "STEP_UPDATED"
  | "APPROVAL_REQUESTED"
  | "APPROVAL_RESOLVED";

export interface AppEvent<T = unknown> {
  id: number;
  type: EventType;
  data: T;
  at: string;
}

type Listener = (event: AppEvent) => void;

const history: AppEvent[] = [];
const listeners = new Set<Listener>();
let sequence = 0;

function publish<T>(type: EventType, data: T): AppEvent<T> {
  sequence += 1;
  const event: AppEvent<T> = {
    id: sequence,
    type,
    data,
    at: new Date().toISOString(),
  };
  history.push(event);
  if (history.length > 1000) history.shift();
  listeners.forEach((listener) => listener(event));
  return event;
}

function subscribe(listener: Listener): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

function since(id: number): AppEvent[] {
  return history.filter((event) => event.id > id);
}

function ofType(type: EventType): AppEvent[] {
  return history.filter((event) => event.type === type);
}

function clear(): void {
  history.length = 0;
}

export default { publish, subscribe, since, ofType, clear };
