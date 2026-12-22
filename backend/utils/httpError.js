export class HttpError extends Error {
  constructor(status, message, errors) {
    super(message);
    this.name = "HttpError";
    this.status = status;
    this.errors = errors;
  }
}

export function assert(condition, status, message, errors) {
  if (!condition) throw new HttpError(status, message, errors);
}
