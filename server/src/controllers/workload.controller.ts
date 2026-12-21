
import type { Request, Response } from "express";
import { workloadsRequestSchema } from "../schemas/workload.schema.js";

export function validateWorkloads(req: Request, res: Response) {
  const result = workloadsRequestSchema.safeParse(req.body);

  if (!result.success) {
    return res.status(400).json({
      success: false,
      message: "Invalid workload data",
      errors: result.error.flatten(),
    });
  }

  return res.status(200).json({
    success: true,
    message: "Workloads validated successfully",
    data: result.data,
  });
}
