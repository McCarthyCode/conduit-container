import {
  HttpClient,
  HttpContext,
  HttpErrorResponse,
} from "@angular/common/http";
import {
  HttpClientTestingModule,
  HttpTestingController,
} from "@angular/common/http/testing";
import { TestBed } from "@angular/core/testing";
import { Router } from "@angular/router";
import { AppModule } from "../../app.module";
import { FULL_ERROR } from "./error.interceptor";

// These use the interceptors as AppModule registers them, so a missing
// registration fails too.
describe("HTTP interceptors", () => {
  let client: HttpClient;
  let http: HttpTestingController;

  beforeEach(() => {
    localStorage.clear();
    TestBed.configureTestingModule({
      imports: [AppModule, HttpClientTestingModule],
    });
    client = TestBed.inject(HttpClient);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    http.verify();
    localStorage.clear();
  });

  describe("ApiInterceptor", () => {
    it("sends relative URLs to the API", () => {
      client.get("/tags/").subscribe();

      const { request } = http.expectOne(() => true);
      expect(request.url).toBe("/api/tags/");
    });

    it("leaves absolute URLs alone", () => {
      client.get("https://example.com/tags/").subscribe();

      const { request } = http.expectOne(() => true);
      expect(request.url).toBe("https://example.com/tags/");
    });
  });

  describe("TokenInterceptor", () => {
    it("sends the saved token", () => {
      localStorage.setItem("jwtToken", "ann-token");
      client.get("/tags/").subscribe();

      const { request } = http.expectOne("/api/tags/");
      expect(request.headers.get("Authorization")).toBe("Token ann-token");
    });

    it("sends no Authorization header without a token", () => {
      client.get("/tags/").subscribe();

      const { request } = http.expectOne("/api/tags/");
      expect(request.headers.has("Authorization")).toBeFalse();
    });
  });

  describe("SessionInterceptor", () => {
    const refused = { errors: { token: ["is invalid"] } };
    let navigate: jasmine.Spy;
    let onError: jasmine.Spy;

    beforeEach(() => {
      const router = TestBed.inject(Router);
      router.navigated = true;
      navigate = spyOn(router, "navigate");
      onError = jasmine.createSpy("onError");
      localStorage.setItem("jwtToken", "ann-token");
      client.get("/tags/").subscribe({ error: onError });
    });

    const answer = (body: object, status = 401) =>
      http.expectOne("/api/tags/").flush(body, { status, statusText: "Error" });
    const savedToken = () => localStorage.getItem("jwtToken");

    it("signs out and opens the sign-in page when a token is refused", () => {
      answer(refused);

      expect(savedToken()).toBeNull();
      expect(navigate).toHaveBeenCalledOnceWith(["/login"]);
      expect(onError).not.toHaveBeenCalled();
    });

    it("does the same after another tab has signed out", () => {
      localStorage.clear();
      answer(refused);

      expect(navigate).toHaveBeenCalledOnceWith(["/login"]);
    });

    it("keeps a token that another tab has saved since", () => {
      localStorage.setItem("jwtToken", "newer-token");
      answer(refused);

      expect(savedToken()).toBe("newer-token");
      expect(navigate).not.toHaveBeenCalled();
      expect(onError).toHaveBeenCalledOnceWith(refused);
    });

    it("leaves the page alone while the app starts", () => {
      TestBed.inject(Router).navigated = false;
      answer(refused);

      expect(navigate).not.toHaveBeenCalled();
      expect(onError).toHaveBeenCalledOnceWith(refused);
    });

    it("ignores errors that aren't about the token", () => {
      const wrongPassword = { errors: { credentials: ["invalid"] } };
      answer(wrongPassword);

      expect(savedToken()).toBe("ann-token");
      expect(navigate).not.toHaveBeenCalled();
      expect(onError).toHaveBeenCalledOnceWith(wrongPassword);
    });
  });

  describe("ErrorInterceptor", () => {
    const body = { errors: { email: ["is invalid"] } };

    function failedRequest(context?: HttpContext): unknown {
      let error: unknown;
      client.get("/user/", { context }).subscribe({
        error: (err) => (error = err),
      });
      http
        .expectOne("/api/user/")
        .flush(body, { status: 422, statusText: "Unprocessable Entity" });
      return error;
    }

    it("passes on only the response body", () => {
      expect(failedRequest()).toEqual(body);
    });

    it("passes on the whole error to a request that sets FULL_ERROR", () => {
      const error = failedRequest(new HttpContext().set(FULL_ERROR, true));

      expect(error).toBeInstanceOf(HttpErrorResponse);
      expect((error as HttpErrorResponse).status).toBe(422);
      expect((error as HttpErrorResponse).error).toEqual(body);
    });
  });
});
