import { api } from "../api";

import type { Step, Task } from "../types";
import { useCallback, useEffect, useState } from "react";

function useTasks() {
  const [tasks, setTasks] = useState<Task[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const getTasks = useCallback(async () => {
    try {
      setTasks(await api.listTasks());
      setError(null);
    } catch (reason) {
      const response = (
        reason as { response?: { data?: { message?: string } } }
      ).response;
      setError(
        response?.data?.message ??
          (reason instanceof Error ? reason.message : String(reason))
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    getTasks();
    const interval = setInterval(getTasks, 5000);
    return () => clearInterval(interval);
  }, [getTasks]);

  return { tasks, loading, error, getTasks };
}

function useSteps(taskId: string | null) {
  const [steps, setSteps] = useState<Step[]>([]);

  useEffect(() => {
    if (!taskId) {
      setSteps([]);
      return;
    }

    let active = true;
    const load = () =>
      api
        .listSteps(taskId)
        .then((next) => active && setSteps(next))
        .catch(() => undefined);

    load();
    const interval = setInterval(load, 2000);

    return () => {
      active = false;
      clearInterval(interval);
    };
  }, [taskId]);

  return steps;
}

export { useSteps, useTasks };
