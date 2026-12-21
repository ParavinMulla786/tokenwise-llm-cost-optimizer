import { Router } from "express";
import { rateLimit } from "express-rate-limit";
import { createGetPublicReport, createSubmitReport } from "../controllers/report.controller.js";

const router = Router();
export function createReportSubmissionLimiter(limit = 5) {
  return rateLimit({
    windowMs: 60 * 60 * 1000,
    limit,
    standardHeaders: "draft-7",
    legacyHeaders: false,
    message: { success: false, message: "Too many report requests. Please try again later." },
  });
}

const submissionLimiter = createReportSubmissionLimiter();

router.post("/email", submissionLimiter, createSubmitReport());
router.get("/:reportId", createGetPublicReport());
export default router;
