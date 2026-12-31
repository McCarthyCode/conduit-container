import { Injectable } from "@angular/core";
import {
  HttpContextToken,
  HttpEvent,
  HttpInterceptor,
  HttpHandler,
  HttpRequest,
} from "@angular/common/http";
import { Observable, throwError } from "rxjs";
import { catchError } from "rxjs/operators";

/**
 * Set this on a request to get the whole HttpErrorResponse when it fails, for
 * callers that need the status. By default they get only the response body.
 */
export const FULL_ERROR = new HttpContextToken(() => false);

@Injectable({ providedIn: "root" })
export class ErrorInterceptor implements HttpInterceptor {
  intercept(
    req: HttpRequest<any>,
    next: HttpHandler
  ): Observable<HttpEvent<any>> {
    return next
      .handle(req)
      .pipe(
        catchError((err) =>
          throwError(() => (req.context.get(FULL_ERROR) ? err : err.error)),
        ),
      );
  }
}
