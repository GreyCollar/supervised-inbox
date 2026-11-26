export type TaskStatus = "IN_PROGRESS" | "COMPLETED" | "FAILED";

export type EffectiveTaskStatus = TaskStatus | "AWAITING";

export type StepStatus =
  | "IN_PROGRESS"
  | "WAITING_FOR_APPROVAL"
  | "COMPLETED"
  | "FAILED";

export type Decision = "APPROVED" | "REJECTED";

export interface Agent {
  id: string;
  name: string;
  icon: string;
  description?: string;
}

export interface Task {
  id: string;
  description: string;
  status: TaskStatus;
  effectiveStatus?: EffectiveTaskStatus;
  result: string | null;
  comment: string | null;
  agentId: string;
  createdAt: string;
  Agent?: Agent;
}

export interface Step {
  id: string;
  taskId: string;
  position: number;
  action: string;
  status: StepStatus;
  result: string | null;
  confidence: number | null;
  attempts: number;
  error: string | null;
  comment: string | null;
  decidedBy: string | null;
  parameters: { question?: string };
  createdAt: string;
}

export interface Approval {
  taskId: string;
  stepId: string;
  action: string;
  question: string | null;
  result: string | null;
  confidence: number | null;
  createdAt: string;
  task: { id: string; description: string };
  agent: Agent;
}

export interface ApprovalInput {
  decision: Decision;
  comment?: string;
}

export type AppEventType =
  | "TASK_UPDATED"
  | "STEP_UPDATED"
  | "APPROVAL_REQUESTED"
  | "APPROVAL_RESOLVED";

export interface AppEvent<T = unknown> {
  id: number;
  type: AppEventType;
  data: T;
  at: string;
}
