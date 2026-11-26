import { Link as RouterLink } from "react-router-dom";

import {
  Alert,
  Avatar,
  Box,
  Chip,
  Stack,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableRow,
  Typography,
} from "@mui/material";
import type { Step, StepStatus, Task } from "../../types";

const STEP_STATUS: Record<StepStatus, { label: string; color: string }> = {
  IN_PROGRESS: { label: "In Progress", color: "primary.main" },
  WAITING_FOR_APPROVAL: {
    label: "Waiting for approval",
    color: "warning.main",
  },
  COMPLETED: { label: "Completed", color: "success.main" },
  FAILED: { label: "Failed", color: "error.main" },
};

function TaskDetails({ task, steps }: { task: Task | null; steps: Step[] }) {
  if (!task) {
    return (
      <Box sx={{ py: 6, textAlign: "center", color: "text.secondary" }}>
        Select a task from the list to see details.
      </Box>
    );
  }

  const waiting = steps.find((step) => step.status === "WAITING_FOR_APPROVAL");

  return (
    <Stack spacing={2}>
      <Stack direction="row" spacing={2} alignItems="center">
        <Avatar sx={{ width: 44, height: 44 }}>
          {task.Agent?.name?.[0] ?? "?"}
        </Avatar>
        <Box sx={{ minWidth: 0 }}>
          <Typography variant="h6" noWrap>
            {task.description}
          </Typography>
          <Typography variant="body2" color="text.secondary">
            {task.Agent?.name} · {new Date(task.createdAt).toLocaleString()}
          </Typography>
        </Box>
      </Stack>

      {waiting && (
        <Alert
          severity="warning"
          action={
            <Typography
              component={RouterLink}
              to="/approvals"
              variant="body2"
              sx={{ fontWeight: 700 }}
            >
              Open approvals
            </Typography>
          }
        >
          {waiting.parameters.question}
        </Alert>
      )}

      {task.result && (
        <Alert
          severity={task.status === "FAILED" ? "error" : "success"}
          icon={false}
        >
          {task.result}
        </Alert>
      )}

      <Table size="small">
        <TableHead>
          <TableRow>
            <TableCell>#</TableCell>
            <TableCell>Action</TableCell>
            <TableCell>Status</TableCell>
            <TableCell>Result</TableCell>
            <TableCell align="right">Confidence</TableCell>
          </TableRow>
        </TableHead>
        <TableBody>
          {steps.map((step) => (
            <TableRow key={step.id}>
              <TableCell>{step.position + 1}</TableCell>
              <TableCell>{step.action}</TableCell>
              <TableCell>
                <Chip
                  size="small"
                  label={STEP_STATUS[step.status].label}
                  sx={{
                    height: 20,
                    fontSize: 11,
                    fontWeight: 700,
                    bgcolor: STEP_STATUS[step.status].color,
                    color: "common.white",
                  }}
                />
              </TableCell>
              <TableCell sx={{ maxWidth: 420 }}>
                <Typography variant="body2">
                  {step.result ?? step.error ?? "—"}
                </Typography>
                {step.comment && (
                  <Typography variant="caption" color="text.secondary">
                    {step.decidedBy ? `${step.decidedBy}: ` : ""}
                    {step.comment}
                  </Typography>
                )}
              </TableCell>
              <TableCell align="right">
                {step.confidence === null
                  ? "—"
                  : `${Math.round(step.confidence * 100)}%`}
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </Stack>
  );
}

export default TaskDetails;
