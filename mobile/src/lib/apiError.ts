/** An error from the sync server. `status` is 0 when the request never got an HTTP answer. */
export class ApiError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
  }
}
