export class HttpError extends Error {
  statusCode: number;
  details?: unknown;

  constructor(statusCode: number, message: string, details: unknown = undefined) {
    super(message);
    this.statusCode = statusCode;
    this.details = details;
  }
}
