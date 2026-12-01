import { serve } from "@hono/node-server";
import app from "./index";

const port = Number(process.env.PORT ?? 3000);
const server = serve({ fetch: app.fetch, port }, (info) => {
  console.log(`API listening on http://localhost:${info.port}`);
});

server.on("error", (err: NodeJS.ErrnoException) => {
  if (err.code === "EADDRINUSE") {
    console.error(
      `\nPort ${port} is already in use. Stop the other process or set PORT=<n>.\n` +
        `Find it with: lsof -ti:${port} | xargs kill -9\n`,
    );
  } else {
    console.error("API server error:", err);
  }
  process.exit(1);
});
