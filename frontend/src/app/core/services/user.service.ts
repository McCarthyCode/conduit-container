import { Injectable } from "@angular/core";
import {
  BehaviorSubject,
  defer,
  Observable,
  Subject,
  throwError,
  timer,
} from "rxjs";
import { JwtService } from "./jwt.service";
import {
  catchError,
  distinctUntilChanged,
  filter,
  map,
  retry,
  shareReplay,
  skip,
  startWith,
  switchMap,
  takeUntil,
  tap,
} from "rxjs/operators";
import {
  HttpClient,
  HttpContext,
  HttpContextToken,
  HttpErrorResponse,
} from "@angular/common/http";
import { AuthState } from "../models/auth-state.model";
import { User } from "../models/user.model";
import { FULL_ERROR } from "../interceptors/error.interceptor";
import { Router } from "@angular/router";

/** Set on the request that asks whose token is saved. */
export const USER_CHECK = new HttpContextToken(() => false);

/** Seconds to wait before asking again. The last one repeats. */
const RETRY_DELAYS = [2, 4, 8, 16, 30];

@Injectable({ providedIn: "root" })
export class UserService {
  private currentUserSubject = new BehaviorSubject<User | null>(null);
  public currentUser = this.currentUserSubject
    .asObservable()
    .pipe(distinctUntilChanged());

  public isAuthenticated = this.currentUser.pipe(map((user) => !!user));

  private authStateSubject = new BehaviorSubject<AuthState>("unauthenticated");
  public authState = this.authStateSubject
    .asObservable()
    .pipe(distinctUntilChanged());

  /** Whether a token is saved, but the API hasn't said yet whose it is. */
  public isConnecting = this.authState.pipe(
    map((state) => state === "loading" || state === "unavailable"),
    distinctUntilChanged(),
  );

  /** Like isAuthenticated, but waits for the answer while connecting. */
  public confirmedAuth = this.authState.pipe(
    filter((state) => state === "authenticated" || state === "unauthenticated"),
    map((state) => state === "authenticated"),
  );

  private retryNow = new Subject<void>();

  constructor(
    private readonly http: HttpClient,
    private readonly jwtService: JwtService,
    private readonly router: Router
  ) {}

  login(credentials: { email: string; password: string }) {
    return this.http
      .post<{ user: User }>(
        "/users/login",
        { user: credentials }
      )
      .pipe(tap(({ user }) => this.setAuth(user)));
  }

  register(credentials: {
    username: string;
    email: string;
    password: string;
  }): Observable<{ user: User }> {
    return this.http
      .post<{ user: User }>(
        "/users",
        { user: credentials }
      )
      .pipe(tap(({ user }) => this.setAuth(user)));
  }

  logout(): void {
    this.purgeAuth();
    void this.router.navigate(["/"]);
  }

  /** Signs in with the saved token. Asks the API until it says whose it is. */
  restoreSession(): void {
    // Skip the state from before the first request.
    const settled = this.confirmedAuth.pipe(skip(1));

    this.retryNow
      .pipe(
        startWith(undefined),
        switchMap(() =>
          defer(() => this.getCurrentUser()).pipe(
            retry({
              delay: (_, attempt) =>
                timer(1000 * (RETRY_DELAYS[attempt - 1] ?? RETRY_DELAYS.at(-1)!)),
            }),
          ),
        ),
        takeUntil(settled),
      )
      .subscribe();
  }

  /** Asks again at once, rather than after the current delay. */
  reconnect(): void {
    this.retryNow.next();
  }

  /** Whether the API has said who is signed in. */
  hasUser(): boolean {
    return this.currentUserSubject.value !== null;
  }

  getCurrentUser(): Observable<{ user: User }> {
    const context = new HttpContext()
      .set(FULL_ERROR, true)
      .set(USER_CHECK, true);
    const token = this.jwtService.getToken();

    return this.http.get<{ user: User }>("/user", { context }).pipe(
      tap({
        subscribe: () => {
          // A user who is already signed in stays so while it loads again.
          if (!this.hasUser()) {
            this.authStateSubject.next("loading");
          }
        },
        next: ({ user }) => {
          if (this.jwtService.getToken() === token) {
            this.setAuth(user);
          } else if (!this.hasUser()) {
            throw new Error("The answer is about an old token.");
          }
        },
      }),
      catchError((err: HttpErrorResponse) => {
        if (this.jwtService.getToken() !== token) {
          // Another tab has saved or dropped a token since, so ask again at
          // once. That is usual when several tabs open together, because every
          // answer brings a new token.
          return this.authStateSubject.value === "loading"
            ? this.getCurrentUser()
            : throwError(() => err);
        }

        // Keep the token after any other failure, to try it again later.
        if (err.status >= 400 && err.status < 500) {
          this.purgeAuth();
        }
        return throwError(() => err);
      }),
      // Separate, so that it also sees setAuth() fail on an answer without a user.
      tap({
        error: () => {
          if (this.authStateSubject.value === "loading") {
            this.authStateSubject.next("unavailable");
          }
        },
      }),
      shareReplay(1)
    );
  }

  update(user: Partial<User>): Observable<{ user: User }> {
    return this.http.put<{ user: User }>("/user", { user }).pipe(
      // The token changes with the password, so save the new one.
      tap(({ user }) => this.setAuth(user))
    );
  }

  setAuth(user: User): void {
    this.jwtService.saveToken(user.token);
    this.currentUserSubject.next(user);
    this.authStateSubject.next("authenticated");
  }

  purgeAuth(): void {
    this.jwtService.destroyToken();
    this.currentUserSubject.next(null);
    this.authStateSubject.next("unauthenticated");
  }
}
