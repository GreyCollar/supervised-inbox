import events, { type AppEvent } from "../lib/events";
import express from "express";

const router = express.Router();

router.get("/", (req, res) => {
  res.writeHead(200, {
    "Content-Type": "text/event-stream",
    "Cache-Control": "no-cache",
    Connection: "keep-alive",
  });

  const send = (event: AppEvent) => {
    res.write(
      `id: ${event.id}\nevent: ${event.type}\ndata: ${JSON.stringify(
        event
      )}\n\n`
    );
  };

  const lastEventId = Number(req.header("Last-Event-ID") ?? 0);
  if (lastEventId > 0) events.since(lastEventId).forEach(send);

  const unsubscribe = events.subscribe(send);
  const heartbeat = setInterval(() => res.write(": ping\n\n"), 15_000);

  req.on("close", () => {
    clearInterval(heartbeat);
    unsubscribe();
  });
});

export default router;
