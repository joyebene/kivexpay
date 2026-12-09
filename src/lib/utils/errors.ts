export class AppError extends Error {
  constructor(
    public status: number,
    message: string,
    public code = "error",
    public extra?: Record<string, unknown>,
  ) {
    super(message);
  }
}
export const badRequest = (m: string, code = "bad_request") => new AppError(400, m, code);
export const unauthorized = (m = "Authentication required", code = "unauthorized") => new AppError(401, m, code);
export const forbidden = (m = "You do not have permission to do this", code = "forbidden") => new AppError(403, m, code);
export const notFound = (m = "Not found") => new AppError(404, m, "not_found");
export const conflict = (m: string, code = "conflict") => new AppError(409, m, code);
export const tooMany = (retryAfter: number) => new AppError(429, "Too many requests. Please try again later.", "rate_limited", { retryAfter });
