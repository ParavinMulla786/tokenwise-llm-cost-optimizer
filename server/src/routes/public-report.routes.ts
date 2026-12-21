import { Router } from "express";
import { rateLimit } from "express-rate-limit";
import { createPublicReportPage, publicReportPreview } from "../controllers/public-report.controller.js";

const router = Router();
router.use(rateLimit({ windowMs: 15 * 60 * 1000, limit: 120, standardHeaders: "draft-7", legacyHeaders: false }));
router.get("/report-preview.svg", publicReportPreview);
router.get("/:reportId", createPublicReportPage());
export default router;
