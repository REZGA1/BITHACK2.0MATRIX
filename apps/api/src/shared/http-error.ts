// An error carrying an HTTP status and a client-safe code/message.
// Services throw these; the central error handler maps them to responses.
export class HttpError extends Error {
  constructor(
    public readonly status: number,
    public readonly code: string,
    message: string,
  ) {
    super(message);
    this.name = 'HttpError';
  }
}
