import axios, { type AxiosError } from "axios";

export const apiClient = axios.create({
  baseURL: import.meta.env.VITE_API_URL || "http://localhost:5000/api/v1",
  headers: { "Content-Type": "application/json" },
  timeout: 30_000,
});

type APIErrorBody = { message?: unknown };

export function apiErrorMessage(error: unknown, fallback: string) {
  if (!axios.isAxiosError<APIErrorBody>(error)) {
    return error instanceof Error ? error.message : fallback;
  }
  const status = error.response?.status;
  const message = error.response?.data?.message;
  if (status === 429) return typeof message === "string" ? message : "Too many requests. Please wait a moment and try again.";
  if (status === 401 || status === 403) return "This request is not authorized. Please check your access and try again.";
  if (status === 404) return typeof message === "string" ? message : "The requested resource was not found.";
  if (status === 503) return typeof message === "string" ? message : "This service is temporarily unavailable. Please try again later.";
  if (status && status >= 500) return typeof message === "string" ? message : "The service encountered an error. Please try again.";
  if (error.code === "ECONNABORTED") return "The request timed out. Please try again.";
  if (!error.response) return "Could not reach the TokenWise API. Check that the backend is running and try again.";
  return typeof message === "string" ? message : fallback;
}

export function isAxiosError(error: unknown): error is AxiosError<APIErrorBody> {
  return axios.isAxiosError<APIErrorBody>(error);
}
