import type { Request, Response } from "express";

import {
  workloadsRequestSchema,
} from "../schemas/workload.schema.js";

import {
  optimizeWorkloads as runOptimization,
} from "../services/optimization.service.js";

export function optimizeWorkloads(
  req: Request,
  res: Response
) {
  const validation = workloadsRequestSchema.safeParse(
    req.body
  );

  if (!validation.success) {
    return res.status(400).json({
      success: false,
      message: "Invalid workload data",
      errors: validation.error.flatten(),
    });
  }

  const result = runOptimization(
    validation.data.workloads,
    {
      capacityOfferEligible: false,
    }
  );

  return res.status(200).json({
    ...result,
    message: "Workload optimization completed.",
  });
}