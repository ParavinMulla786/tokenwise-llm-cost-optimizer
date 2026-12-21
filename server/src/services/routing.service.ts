// Compatibility re-exports. Routing candidates are not yet verified or applied;
// optimization behavior is maintained in one place to avoid divergent estimates.
export {
  optimizeWorkload,
  optimizeWorkloads,
} from "./optimization.service.js";
export type {
  OptimizedWorkload,
  OptimizationOptions,
} from "./optimization.service.js";
