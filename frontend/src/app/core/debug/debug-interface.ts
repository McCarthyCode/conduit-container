import { AuthState } from "../models/auth-state.model";
import { User } from "../models/user.model";
import { JwtService } from "../services/jwt.service";
import { UserService } from "../services/user.service";

export interface ConduitDebug {
  getToken(): string | null;
  getAuthState(): AuthState;
  getCurrentUser(): User | null;
}

declare global {
  interface Window {
    __conduit_debug__?: ConduitDebug;
  }
}

/**
 * Sets `window.__conduit_debug__`, which the RealWorld spec requires ("Debug
 * Interface" in specs/e2e/SELECTORS.md) and its browser tests read.
 *
 * It ships in production, so it must stay read-only and show nothing that a
 * script on the page can't get already: the token is in localStorage, and the
 * API returns the user for it. Nothing in the app may depend on it.
 */
export function exposeDebugInterface(
  jwtService: JwtService,
  userService: UserService,
) {
  return () => {
    let authState!: AuthState;
    let currentUser: User | null = null;
    userService.authState.subscribe((state) => (authState = state));
    userService.currentUser.subscribe((user) => (currentUser = user));

    window.__conduit_debug__ = {
      getToken: () => jwtService.getToken(),
      getAuthState: () => authState,
      // A copy, so that changing it can't change the app's user.
      getCurrentUser: () => currentUser && { ...currentUser },
    };
  };
}
