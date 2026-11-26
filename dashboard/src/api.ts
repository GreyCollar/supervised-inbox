import http from "@canmingir/link/platform/http";

import type { Agent, Approval, ApprovalInput, Step, Task } from "./types";

export const api = {
  async listTasks(): Promise<Task[]> {
    const { data } = await http.get<Task[]>("/tasks");
    return data;
  },
  async listSteps(taskId: string): Promise<Step[]> {
    const { data } = await http.get<Step[]>(`/tasks/${taskId}/steps`);
    return data;
  },
  async listAgents(): Promise<Agent[]> {
    const { data } = await http.get<Agent[]>("/agents");
    return data;
  },
  async listApprovals(): Promise<Approval[]> {
    const { data } = await http.get<Approval[]>("/approvals");
    return data;
  },
  async approve(
    taskId: string,
    stepId: string,
    input: ApprovalInput
  ): Promise<Step> {
    const { data } = await http.post<Step>(
      `/tasks/${taskId}/steps/${stepId}/approval`,
      input
    );
    return data;
  },
};
