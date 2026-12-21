import type { Request, Response } from "express";
import { reportIdSchema, submitReportSchema } from "../schemas/report.schema.js";
import { ReportPersistenceError, reportService } from "../services/report.service.js";

export function createSubmitReport(service = reportService) {
  return async (req: Request, res: Response) => {
    const parsed = submitReportSchema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ success: false, message: "Check the report details and consent, then try again." });
    try {
      const result = await service.submit(parsed.data);
      return res.status(result.existing ? 200 : 201).json({ success: true, ...result });
    } catch (error) {
      if (error instanceof ReportPersistenceError) {
        return res.status(503).json({ success: false, message: "Report storage is temporarily unavailable. Your details were not submitted; please try again." });
      }
      return res.status(500).json({ success: false, message: "The report could not be prepared. Your details were not submitted; please try again." });
    }
  };
}

export function createGetPublicReport(service = reportService) {
  return async (req: Request, res: Response) => {
    const parsed = reportIdSchema.safeParse(req.params.reportId);
    if (!parsed.success) return res.status(404).json({ success: false, message: "Report not found." });
    try {
      const report = await service.getPublic(parsed.data);
      if (!report) return res.status(404).json({ success: false, message: "Report not found." });
      return res.status(200).json({ success: true, report });
    } catch {
      return res.status(503).json({ success: false, message: "Reports are temporarily unavailable." });
    }
  };
}
