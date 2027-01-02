import { ApiProblemError } from "../api/problem";

/** The 409 for a change that would leave a database without an Owner. */
export const lastOwner = (): ApiProblemError =>
  new ApiProblemError(
    409,
    "last_owner",
    "A database needs at least one Owner. Make someone else an Owner first",
  );
