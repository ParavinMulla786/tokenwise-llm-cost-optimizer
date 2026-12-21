
import type { Request, Response } from "express";
import { workloadsRequestSchema } from "../schemas/workload.schema.js";
import { calculateTotalCost } from "../services/cost.service.js";

export function calculateCost(req: Request, res: Response) {
  const validation = workloadsRequestSchema.safeParse(req.body);

  if (!validation.success) {
    return res.status(400).json({
      success: false,
      message: "Invalid workload data",
      errors: validation.error.flatten(),
    });
  }

  const result = calculateTotalCost(validation.data.workloads);

  return res.status(200).json(result);
}
