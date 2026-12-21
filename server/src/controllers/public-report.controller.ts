import type { Request, Response } from "express";
import { env } from "../config/env.js";
import { reportIdSchema } from "../schemas/report.schema.js";
import { reportService } from "../services/report.service.js";
import { renderPublicReportHtml, renderReportPreviewSvg } from "../services/public-report-html.js";

export function createPublicReportPage(service = reportService) {
  return async (req: Request, res: Response) => {
    const parsed = reportIdSchema.safeParse(req.params.reportId);
    if (!parsed.success) return res.status(404).type("html").send("<!doctype html><title>Report not found | TokenWise</title><h1>Report not found</h1>");
    try {
      const report = await service.getPublic(parsed.data);
      if (!report) return res.status(404).type("html").send("<!doctype html><title>Report not found | TokenWise</title><h1>Report not found</h1><p>This report could not be found.</p>");
      const publicApiUrl = env.PUBLIC_API_URL || `http://localhost:${env.PORT}/api/v1`;
      return res.status(200).type("html").send(renderPublicReportHtml(report, publicApiUrl, env.CLIENT_URL));
    } catch {
      return res.status(503).type("html").send("<!doctype html><title>Report unavailable | TokenWise</title><h1>Report temporarily unavailable</h1><p>Please try again later.</p>");
    }
  };
}

export function publicReportPreview(_req: Request, res: Response) {
  const publicApiUrl = env.PUBLIC_API_URL || `http://localhost:${env.PORT}/api/v1`;
  try {
    new URL(publicApiUrl);
    return res.status(200).type("image/svg+xml").set("Cache-Control", "public, max-age=86400").send(renderReportPreviewSvg());
  } catch {
    return res.status(503).type("text/plain").send("Preview unavailable");
  }
}
