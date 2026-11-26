import { Iconify } from "@canmingir/link/platform/components";
import StatusToolbar from "../../components/StatusToolbar/StatusToolbar";
import TaskDetails from "../../components/TaskDetails/TaskDetails";
import TaskList from "../../components/TaskList/TaskList";

import { Alert, Box, Card, Skeleton, Stack, TextField } from "@mui/material";
import type { EffectiveTaskStatus, Task } from "../../types";
import { useMemo, useState } from "react";
import { useSteps, useTasks } from "../../hooks/useTasks";

type Filter = "All" | EffectiveTaskStatus;

const FILTERS: Filter[] = [
  "All",
  "IN_PROGRESS",
  "AWAITING",
  "COMPLETED",
  "FAILED",
];

function TasksWidget() {
  const { tasks, loading, error } = useTasks();
  const [selectedStatus, setSelectedStatus] = useState<Filter>("All");
  const [query, setQuery] = useState("");
  const [selectedTaskId, setSelectedTaskId] = useState<string | null>(null);

  const filteredTasks = useMemo(() => {
    const q = query.trim().toLowerCase();
    return tasks
      .filter(
        (task) =>
          selectedStatus === "All" ||
          (task.effectiveStatus ?? task.status) === selectedStatus
      )
      .filter((task) => !q || task.description.toLowerCase().includes(q));
  }, [tasks, selectedStatus, query]);

  const selectedTask: Task | null =
    tasks.find((task) => task.id === selectedTaskId) ??
    filteredTasks[0] ??
    null;
  const steps = useSteps(selectedTask?.id ?? null);

  return (
    <Box sx={{ width: "100%", px: { xs: 1, md: 2 }, pb: 2 }}>
      <Stack spacing={2}>
        <Card
          sx={{
            borderRadius: 2,
            border: "1px solid",
            borderColor: "divider",
            p: 2,
          }}
        >
          <Stack
            direction={{ xs: "column", sm: "row" }}
            spacing={2}
            alignItems={{ xs: "stretch", sm: "center" }}
          >
            <StatusToolbar
              statuses={FILTERS}
              selectedStatus={selectedStatus}
              onChange={setSelectedStatus}
            />
            <TextField
              fullWidth
              size="small"
              placeholder="Search tasks by description..."
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              slotProps={{
                input: {
                  startAdornment: (
                    <Iconify
                      icon="eva:search-fill"
                      sx={{ color: "text.disabled", mr: 1 }}
                    />
                  ),
                },
              }}
            />
          </Stack>
        </Card>

        {error && <Alert severity="error">Could not load tasks: {error}</Alert>}

        <Box
          sx={{
            display: "grid",
            gridTemplateColumns: { xs: "1fr", md: "380px 1fr" },
            gap: 2,
            alignItems: "start",
          }}
        >
          <Card
            sx={{
              borderRadius: 2,
              overflow: "hidden",
              border: "1px solid",
              borderColor: "divider",
              minHeight: 480,
            }}
          >
            {loading ? (
              <Stack spacing={1} sx={{ p: 2 }}>
                {[0, 1, 2, 3, 4].map((index) => (
                  <Skeleton key={index} variant="rounded" height={48} />
                ))}
              </Stack>
            ) : (
              <TaskList
                tasks={filteredTasks}
                selectedTaskId={selectedTask?.id ?? null}
                onTaskSelect={(task) => setSelectedTaskId(task.id)}
              />
            )}
          </Card>

          <Card
            sx={{
              borderRadius: 2,
              border: "1px solid",
              borderColor: "divider",
              p: 2,
              minHeight: 480,
            }}
          >
            <TaskDetails task={selectedTask} steps={steps} />
          </Card>
        </Box>
      </Stack>
    </Box>
  );
}

export default TasksWidget;
