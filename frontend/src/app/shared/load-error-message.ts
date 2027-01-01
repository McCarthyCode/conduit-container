import { HttpErrorResponse } from "@angular/common/http";

/** Tells the reader why `what`, for example "article", couldn't be loaded. */
export function loadErrorMessage(
  what: string,
  { status }: HttpErrorResponse,
): string {
  switch (status) {
    case 0:
      return "Unable to connect. Check your connection and reload the page.";
    case 404:
      return `This ${what} doesn't exist.`;
    default:
      return `The ${what} couldn't be loaded. Try again later.`;
  }
}
