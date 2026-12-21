export function isValidWorkloadFieldNumber(value: unknown, max: number, integer: boolean) {
  return typeof value === "number" && Number.isFinite(value) && value >= 0 && value <= max && (!integer || Number.isInteger(value));
}
