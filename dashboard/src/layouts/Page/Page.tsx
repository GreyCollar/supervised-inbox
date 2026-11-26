import type { ReactNode } from "react";
import { useEffect } from "react";

import { Box, Typography } from "@mui/material";

function Page({ title, children }: { title: string; children: ReactNode }) {
  useEffect(() => {
    document.title = `${title} · Supervised Inbox`;
  }, [title]);

  return (
    <Box>
      <Typography variant="h4" sx={{ px: { xs: 1, md: 2 }, mb: 2 }}>
        {title}
      </Typography>
      {children}
    </Box>
  );
}

export default Page;
