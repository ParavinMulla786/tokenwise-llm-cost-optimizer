
import express from "express";
import cors from "cors";
import helmet from "helmet";
import { rateLimit } from "express-rate-limit";
import workloadRoutes from "./routes/workload.routes.js";
import { env } from "./config/env.js";
import costRoutes from "./routes/cost.routes.js";
import reportRoutes from "./routes/report.routes.js";
import publicReportRoutes from "./routes/public-report.routes.js";

const app = express();

app.use(helmet());

app.use(
  cors({
    origin: env.CLIENT_URL,
  })
);

app.use(express.json({ limit: "100kb" }));

app.use(
  "/api",
  rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: 100,
    standardHeaders: "draft-7",
    legacyHeaders: false,
  })
);

// Health check
app.get("/api/v1/health", (_req, res) => {
  res.status(200).json({
    success: true,
    message: "TokenWise API is running",
    timestamp: new Date().toISOString(),
  });
});

// Workload routes
app.use("/api/v1/workloads", workloadRoutes);
app.use("/api/v1/costs", costRoutes);
app.use("/api/v1/reports", reportRoutes);
app.use("/public/reports", publicReportRoutes);

export default app;
