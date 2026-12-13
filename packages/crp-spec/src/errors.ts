/** Typed protocol error with a stable machine-readable code. */
export class CrpError extends Error {
  readonly code: string;
  constructor(code: string, message: string) {
    super(message);
    this.name = "CrpError";
    this.code = code;
  }
}
