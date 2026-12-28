/** The caller's mistake, in words meant for them. Routes answer it with a 4xx; see `failed`. */
export class InputError extends Error {
  readonly status: number;
  constructor(message: string, status = 400) {
    super(message);
    this.status = status;
  }
}
