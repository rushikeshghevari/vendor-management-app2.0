/**
 * Standard envelope for every successful API response, so clients (mobile
 * app, Swagger consumers, future integrations) can rely on one shape
 * regardless of which module produced it.
 */
export class ApiResponse<T = unknown> {
  public readonly success = true as const;
  public readonly statusCode: number;
  public readonly message: string;
  public readonly data: T | null;

  constructor(statusCode: number, data: T | null = null, message = 'Success') {
    this.statusCode = statusCode;
    this.message = message;
    this.data = data;
  }
}
