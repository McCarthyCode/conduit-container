import { Injectable } from "@angular/core";
import { Observable, BehaviorSubject } from "rxjs";
import { JwtService } from "./jwt.service";
import { map, distinctUntilChanged, tap, shareReplay } from "rxjs/operators";
import {
  HttpClient,
  HttpContext,
  HttpErrorResponse,
} from "@angular/common/http";
import { User } from "../models/user.model";
import { FULL_ERROR } from "../interceptors/error.interceptor";
import { Router } from "@angular/router";

@Injectable({ providedIn: "root" })
export class UserService {
  private currentUserSubject = new BehaviorSubject<User | null>(null);
  public currentUser = this.currentUserSubject
    .asObservable()
    .pipe(distinctUntilChanged());

  public isAuthenticated = this.currentUser.pipe(map((user) => !!user));

  constructor(
    private readonly http: HttpClient,
    private readonly jwtService: JwtService,
    private readonly router: Router
  ) {}

  login(credentials: { email: string; password: string }) {
    return this.http
      .post<{ user: User }>(
        "/users/login/",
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
        "/users/",
        { user: credentials }
      )
      .pipe(tap(({ user }) => this.setAuth(user)));
  }

  logout(): void {
    this.purgeAuth();
    void this.router.navigate(["/"]);
  }

  getCurrentUser(): Observable<{ user: User }> {
    const context = new HttpContext().set(FULL_ERROR, true);
    const token = this.jwtService.getToken();

    return this.http.get<{ user: User }>("/user/", { context }).pipe(
      tap({
        next: ({ user }) => this.setAuth(user),
        error: (err: HttpErrorResponse) => {
          // Keep the token after a temporary failure, so that a refresh signs
          // the user back in. Keep a newer one that another tab has saved.
          if (err.status === 401 && this.jwtService.getToken() === token) {
            this.purgeAuth();
          }
        },
      }),
      shareReplay(1)
    );
  }

  update(user: Partial<User>): Observable<{ user: User }> {
    return this.http.put<{ user: User }>("/user/", { user }).pipe(
      // The token changes with the password, so save the new one.
      tap(({ user }) => this.setAuth(user))
    );
  }

  setAuth(user: User): void {
    this.jwtService.saveToken(user.token);
    this.currentUserSubject.next(user);
  }

  purgeAuth(): void {
    this.jwtService.destroyToken();
    this.currentUserSubject.next(null);
  }
}
