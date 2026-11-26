import { Iconify } from "@canmingir/link/platform/components";

import {
  Box,
  Chip,
  List,
  ListItem,
  ListItemButton,
  Stack,
  Typography,
  alpha,
} from "@mui/material";
import type { EffectiveTaskStatus, Task } from "../../types";

const STATUS: Record<EffectiveTaskStatus, { label: string; color: string }> = {
  IN_PROGRESS: { label: "In Progress", color: "primary.main" },
  AWAITING: { label: "Awaiting approval", color: "warning.main" },
  COMPLETED: { label: "Completed", color: "success.main" },
  FAILED: { label: "Failed", color: "error.main" },
};

function TaskList({
  tasks,
  selectedTaskId,
  onTaskSelect,
}: {
  tasks: Task[];
  selectedTaskId: string | null;
  onTaskSelect: (task: Task) => void;
}) {
  if (tasks.length === 0) {
    return (
      <Box sx={{ p: 6, textAlign: "center" }}>
        <Iconify
          icon="solar:inbox-line-duotone"
          width={64}
          sx={{ color: "text.disabled", mb: 2 }}
        />
        <Typography variant="h6" color="text.secondary" gutterBottom>
          No tasks found
        </Typography>
        <Typography variant="body2" color="text.disabled">
          Try adjusting your filters
        </Typography>
      </Box>
    );
  }

  return (
    <List disablePadding sx={{ height: "100%", overflow: "auto" }}>
      {tasks.map((task) => {
        const status = STATUS[task.effectiveStatus ?? task.status];

        return (
          <ListItem
            key={task.id}
            disablePadding
            sx={{
              borderBottom: "1px solid",
              borderColor: "divider",
              "&:last-child": { borderBottom: "none" },
            }}
          >
            <ListItemButton
              selected={selectedTaskId === task.id}
              onClick={() => onTaskSelect(task)}
              sx={{
                p: 1.5,
                "&.Mui-selected": {
                  bgcolor: (theme) => alpha(theme.palette.primary.main, 0.08),
                },
              }}
            >
              <Stack spacing={0.75} sx={{ width: "100%", minWidth: 0 }}>
                <Typography variant="body2" sx={{ fontWeight: 700 }} noWrap>
                  {task.description}
                </Typography>
                <Stack direction="row" spacing={1} alignItems="center">
                  <Chip
                    size="small"
                    label={status.label}
                    sx={{
                      height: 20,
                      fontSize: 11,
                      fontWeight: 800,
                      bgcolor: status.color,
                      color: "common.white",
                    }}
                  />
                  <Typography variant="caption" color="text.secondary" noWrap>
                    {task.Agent?.name}
                  </Typography>
                  <Typography
                    variant="caption"
                    color="text.disabled"
                    sx={{
                      display: "flex",
                      alignItems: "center",
                      gap: 0.5,
                      ml: "auto",
                    }}
                  >
                    <Iconify icon="solar:calendar-linear" width={12} />
                    {new Date(task.createdAt).toLocaleString(undefined, {
                      month: "short",
                      day: "numeric",
                      hour: "2-digit",
                      minute: "2-digit",
                    })}
                  </Typography>
                </Stack>
              </Stack>
            </ListItemButton>
          </ListItem>
        );
      })}
    </List>
  );
}

export default TaskList;
