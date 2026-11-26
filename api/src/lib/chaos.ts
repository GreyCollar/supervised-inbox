import type { NextFunction, Request, Response } from "express";

const wait = (ms: number) =>
  new Promise<void>((resolve) => setTimeout(resolve, ms));

function isApprovalRequest(req: Request) {
  return (
    req.path.startsWith("/approvals") ||
    /\/steps\/[^/]+\/approval$/.test(req.path)
  );
}

function isStatisticsRequest(req: Request) {
  return req.path.startsWith("/statistics");
}

async function chaos(req: Request, res: Response, next: NextFunction) {
  const statistics = isStatisticsRequest(req);
  if (!isApprovalRequest(req) && !statistics) return next();

  await wait(300 + Math.random() * 1200);

  if ((req.method === "POST" || statistics) && Math.random() < 0.25) {
    res.status(500).json({ error: "CHAOS", message: "Injected failure" });
    return;
  }

  next();
}

export default chaos;
