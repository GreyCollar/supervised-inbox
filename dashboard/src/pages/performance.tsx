import { Iconify } from "@canmingir/link/platform/components";
import Page from "../layouts/Page/Page";

import { Box, Card, Typography } from "@mui/material";

function Performance() {
  return (
    <Page title="Performance">
      <Box sx={{ px: { xs: 1, md: 2 }, pb: 2 }}>
        <Card
          sx={{
            borderRadius: 2,
            border: "1px dashed",
            borderColor: "divider",
            p: 6,
            textAlign: "center",
          }}
        >
          <Iconify
            icon="solar:graph-up-bold-duotone"
            width={64}
            sx={{ color: "text.disabled", mb: 2 }}
          />
          <Typography variant="h6" color="text.secondary">
            Not built yet
          </Typography>
          <Typography variant="body2" color="text.disabled">
            See task F4 in TASKS.md.
          </Typography>
        </Card>
      </Box>
    </Page>
  );
}

export default Performance;
