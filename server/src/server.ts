
import app from "./app.js";
import { env } from "./config/env.js";

const server = app.listen(env.PORT, () => {
  console.log(`TokenWise API running at http://localhost:${env.PORT}`);
});

function shutdown(signal: "SIGTERM" | "SIGINT") {
  console.log(`Received ${signal}; shutting down gracefully.`);
  server.close((error) => {
    if (error) {
      console.error("Graceful shutdown failed:", error);
      process.exitCode = 1;
      return;
    }
    process.exit(0);
  });
  setTimeout(() => {
    console.error("Graceful shutdown timed out.");
    process.exit(1);
  }, 10_000).unref();
}

process.once("SIGTERM", () => shutdown("SIGTERM"));
process.once("SIGINT", () => shutdown("SIGINT"));
