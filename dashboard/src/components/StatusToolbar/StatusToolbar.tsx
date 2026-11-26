import {
  FormControl,
  InputLabel,
  MenuItem,
  OutlinedInput,
  Select,
  type SelectChangeEvent,
} from "@mui/material";

const LABELS: Record<string, string> = {
  All: "All",
  IN_PROGRESS: "In Progress",
  AWAITING: "Awaiting approval",
  COMPLETED: "Completed",
  FAILED: "Failed",
};

function StatusToolbar<T extends string>({
  statuses,
  selectedStatus,
  onChange,
}: {
  statuses: T[];
  selectedStatus: T;
  onChange: (status: T) => void;
}) {
  return (
    <FormControl sx={{ flexShrink: 0, width: { xs: 1, md: 220 } }} size="small">
      <InputLabel>Status</InputLabel>
      <Select
        value={selectedStatus}
        onChange={(event: SelectChangeEvent<T>) =>
          onChange(event.target.value as T)
        }
        input={<OutlinedInput label="Status" />}
      >
        {statuses.map((status) => (
          <MenuItem key={status} value={status}>
            {LABELS[status] ?? status}
          </MenuItem>
        ))}
      </Select>
    </FormControl>
  );
}

export default StatusToolbar;
