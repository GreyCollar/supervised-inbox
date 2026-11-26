type Sleep = (ms: number) => Promise<void>;

const realSleep: Sleep = (ms) =>
  new Promise<void>((resolve) => setTimeout(resolve, ms));

let current: Sleep = realSleep;

const clock = {
  sleep(ms: number): Promise<void> {
    return current(ms);
  },
  use(next: Sleep | null): void {
    current = next ?? realSleep;
  },
};

export default clock;
