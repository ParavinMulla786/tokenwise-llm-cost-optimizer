
import { Router } from "express";
import { rateLimit } from "express-rate-limit";

import { calculateCost } from "../controllers/cost.controller.js";
import { optimizeWorkloads } from "../controllers/optimization.controller.js";
import { createAIIntake } from "../controllers/ai-intake.controller.js";

const router = Router();

const aiIntakeLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 10,
  standardHeaders: "draft-7",
  legacyHeaders: false,
  message: {
    success: false,
    message: "Too many AI intake requests. Please try again later.",
    manualFallback: true,
  },
});

router.post("/calculate", calculateCost);
router.post("/optimize", optimizeWorkloads);
router.post("/ai-intake", aiIntakeLimiter, createAIIntake);

export default router;
