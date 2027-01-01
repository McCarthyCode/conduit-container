import { Injectable } from "@angular/core";
import {
  HttpErrorResponse,
  HttpEvent,
  HttpHandler,
  HttpInterceptor,
  HttpRequest,
} from "@angular/common/http";
import { Router } from "@angular/router";
import { EMPTY, Observable, throwError } from "rxjs";
import { catchError } from "rxjs/operators";
import { JwtService } from "../services/jwt.service";
import { USER_CHECK, UserService } from "../services/user.service";

/**
 * Signs the user out and opens the sign-in page when the API refuses the
 * token, for example after the password was changed on another device.
 *
 * Until the API has said who the user is, only the user check decides about the
 * saved token. Other requests then do without a token that the API refuses.
 */
@Injectable({ providedIn: "root" })
export class SessionInterceptor implements HttpInterceptor {
  constructor(
    private readonly jwtService: JwtService,
    private readonly userService: UserService,
    private readonly router: Router,
  ) {}

  intercept(
    req: HttpRequest<any>,
    next: HttpHandler,
  ): Observable<HttpEvent<any>> {
    const token = this.jwtService.getToken();

    return next.handle(req).pipe(
      catchError((err: HttpErrorResponse) => {
        // A wrong password is a 401 too, but its error isn't about the token.
        const refused = err.status === 401 && !!err.error?.errors?.token;
        const savedToken = this.jwtService.getToken();
        // Another tab may have signed in, or changed the password, since.
        const replaced = savedToken !== null && savedToken !== token;

        if (refused && !this.userService.hasUser()) {
          return req.headers.has("Authorization") &&
            !req.context.get(USER_CHECK)
            ? next.handle(
                req.clone({ headers: req.headers.delete("Authorization") }),
              )
            : throwError(() => err);
        }

        if (!refused || replaced) {
          return throwError(() => err);
        }

        this.userService.purgeAuth();
        void this.router.navigate(["/login"]);

        // The page that asked is closing, so don't let it react to the error.
        return EMPTY;
      }),
    );
  }
}
