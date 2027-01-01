/**
 * - `authenticated`: the user is known.
 * - `unauthenticated`: nobody is signed in.
 * - `loading`: a token is saved, and the API hasn't said yet whose it is.
 * - `unavailable`: the API couldn't say, so the token was kept.
 */
export type AuthState =
  | "authenticated"
  | "unauthenticated"
  | "unavailable"
  | "loading";
