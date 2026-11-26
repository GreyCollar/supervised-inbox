import agentFn from "../functions/agent";
import express from "express";
import requireTeam from "../lib/team";

const router = express.Router();

router.use(requireTeam);

router.get("/", async (req, res) => {
  const { projectId: teamId } = req.session;

  return res.status(200).json(await agentFn.waitingApprovals({ teamId }));
});

export default router;
