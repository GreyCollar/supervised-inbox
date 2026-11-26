import AgentTools from "./src/pages/agentTools";
import Approvals from "./src/pages/approvals";
import Container from "./src/Container";
import { DashboardLayout } from "@canmingir/link/layouts";
import Performance from "./src/pages/performance";
import Tasks from "./src/pages/tasks";

const routes = [
  {
    container: <Container />,
    childs: [
      {
        layout: <DashboardLayout />,
        pages: [
          { path: "/", element: <Tasks /> },
          { path: "/approvals", element: <Approvals /> },
          { path: "/agent-tools", element: <AgentTools /> },
          { path: "/performance", element: <Performance /> },
        ],
      },
    ],
  },
];

export default routes;
