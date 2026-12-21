
import { Router } from "express";
import { validateWorkloads } from "../controllers/workload.controller.js";

const router = Router();

router.post("/validate", validateWorkloads);

export default router;
