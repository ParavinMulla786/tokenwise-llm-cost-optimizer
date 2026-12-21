import { describe, expect, it } from "vitest";
import { apiErrorMessage } from "./api-client";

describe("API error messages", () => {
  it("shows safe, actionable messages for common HTTP and network failures", () => {
    expect(apiErrorMessage({ isAxiosError: true, response: { status: 429, data: {} } }, "fallback")).toContain("Too many requests");
    expect(apiErrorMessage({ isAxiosError: true, response: { status: 503, data: { message: "Service paused" } } }, "fallback")).toBe("Service paused");
    expect(apiErrorMessage({ isAxiosError: true, response: { status: 403, data: {} } }, "fallback")).toContain("not authorized");
    expect(apiErrorMessage({ isAxiosError: true, code: "ECONNABORTED" }, "fallback")).toContain("timed out");
    expect(apiErrorMessage({ isAxiosError: true, code: "ERR_NETWORK" }, "fallback")).toContain("Could not reach");
  });
});
