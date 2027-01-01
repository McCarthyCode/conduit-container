import { Injectable } from "@angular/core";
import {
  HttpContextToken,
  HttpErrorResponse,
  HttpEvent,
  HttpInterceptor,
  HttpHandler,
  HttpRequest,
} from "@angular/common/http";
import { Observable, throwError } from "rxjs";
import { catchError } from "rxjs/operators";
import { Errors } from "../models/errors.model";

/**
 * Set this on a request to get the whole HttpErrorResponse when it fails, for
 * callers that need the status. By default they get only the errors to show.
 */
export const FULL_ERROR = new HttpContextToken(() => false);

/** Statuses without an answer from the API: 0 has none, 502-504 are a proxy's. */
const UNREACHABLE = [0, 502, 503, 504];

/** The API's own errors, or a message if the answer has none. */
function errorsToShow({ error, status }: HttpErrorResponse): Errors {
  if (error?.errors) {
    return error;
  }

  const message = UNREACHABLE.includes(status)
    ? "Unable to connect to the server. Please try again."
    : "Something went wrong. Please try again.";

  // Forms show the key before the message, so leave it empty.
  return { errors: { "": message } };
}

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
          throwError(() =>
            req.context.get(FULL_ERROR) ? err : errorsToShow(err),
          ),
        ),
      );
  }
}
