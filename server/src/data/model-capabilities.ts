
export type ModelQualityTier =
  | "Cost-optimized"
  | "Balanced"
  | "High-quality";

export type ModelCapability = {
  provider: string;
  model: string;
  qualityTier: ModelQualityTier;
  supportedTasks: string[];
  recommendedForSelection: boolean;
  sourceUrl: string;
};

// Add models only after verifying their capabilities
// against official provider documentation.
export const modelCapabilities: ModelCapability[] = [];
