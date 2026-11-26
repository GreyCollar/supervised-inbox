import type { NextFunction, Request, Response } from "express";

function requireTeam(req: Request, res: Response, next: NextFunction) {
  if (!req.session?.projectId) {
    res.status(403).json({ message: "Select a team first" });
    return;
  }

  next();
}

export default requireTeam;
