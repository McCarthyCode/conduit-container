import {
  HttpClient,
  HttpContext,
  HttpErrorResponse,
} from "@angular/common/http";
import {
  HttpClientTestingModule,
  HttpTestingController,
  TestRequest,
} from "@angular/common/http/testing";
import { TestBed } from "@angular/core/testing";
import { Router } from "@angular/router";
import { AppModule } from "../../app.module";
import { User } from "../models/user.model";
import { UserService } from "../services/user.service";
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
      client.get("/tags").subscribe();

      const { request } = http.expectOne(() => true);
      expect(request.url).toBe("/api/tags");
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
      client.get("/tags").subscribe();

      const { request } = http.expectOne("/api/tags");
      expect(request.headers.get("Authorization")).toBe("Token ann-token");
    });

    it("sends no Authorization header without a token", () => {
      client.get("/tags").subscribe();

      const { request } = http.expectOne("/api/tags");
      expect(request.headers.has("Authorization")).toBeFalse();
    });
  });

  describe("SessionInterceptor", () => {
    const refused = { errors: { token: ["is invalid"] } };
    let navigate: jasmine.Spy;
    let onError: jasmine.Spy;

    beforeEach(() => {
      navigate = spyOn(TestBed.inject(Router), "navigate");
      onError = jasmine.createSpy("onError");
      TestBed.inject(UserService).setAuth({ token: "ann-token" } as User);
      client.get("/tags").subscribe({ error: onError });
    });

    const answer = (body: object, status = 401) =>
      http.expectOne("/api/tags").flush(body, { status, statusText: "Error" });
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

    it("ignores errors that aren't about the token", () => {
      const wrongPassword = { errors: { credentials: ["invalid"] } };
      answer(wrongPassword);

      expect(savedToken()).toBe("ann-token");
      expect(navigate).not.toHaveBeenCalled();
      expect(onError).toHaveBeenCalledOnceWith(wrongPassword);
    });
  });

  describe("SessionInterceptor, before the user is known", () => {
    const refused = { errors: { token: ["is invalid"] } };
    const unauthorized = { status: 401, statusText: "Unauthorized" };
    let navigate: jasmine.Spy;

    beforeEach(() => {
      navigate = spyOn(TestBed.inject(Router), "navigate");
      localStorage.setItem("jwtToken", "ann-token");
    });

    function expectNothingChanged() {
      expect(localStorage.getItem("jwtToken")).toBe("ann-token");
      expect(navigate).not.toHaveBeenCalled();
    }

    it("asks again without a token that is refused, and keeps it", () => {
      const onNext = jasmine.createSpy("onNext");
      client.get("/tags", { params: { a: 1 } }).subscribe(onNext);
      http.expectOne("/api/tags?a=1").flush(refused, unauthorized);

      const again = http.expectOne("/api/tags?a=1");
      expect(again.request.headers.has("Authorization")).toBeFalse();
      again.flush({ tags: [] });
      expect(onNext).toHaveBeenCalledOnceWith({ tags: [] });
      expectNothingChanged();
    });

    it("passes on the error when the page needs a user", () => {
      const onError = jasmine.createSpy("onError");
      client.get("/articles/feed").subscribe({ error: onError });
      http.expectOne("/api/articles/feed").flush(refused, unauthorized);
      http.expectOne("/api/articles/feed").flush(refused, unauthorized);

      expect(onError).toHaveBeenCalledOnceWith(refused);
      expectNothingChanged();
    });

    it("leaves a refused user check to UserService", () => {
      const userService = TestBed.inject(UserService);
      userService.getCurrentUser().subscribe({ error: () => {} });
      http.expectOne("/api/user").flush(refused, unauthorized);

      expect(localStorage.getItem("jwtToken")).toBeNull();
      expect(navigate).not.toHaveBeenCalled();
    });
  });

  describe("ErrorInterceptor", () => {
    const body = { errors: { email: ["is invalid"] } };

    function failedRequest(context?: HttpContext): unknown {
      let error: unknown;
      client.get("/user", { context }).subscribe({
        error: (err) => (error = err),
      });
      http
        .expectOne("/api/user")
        .flush(body, { status: 422, statusText: "Unprocessable Entity" });
      return error;
    }

    it("passes on only the errors from the API", () => {
      expect(failedRequest()).toEqual(body);
    });

    it("passes on the whole error to a request that sets FULL_ERROR", () => {
      const error = failedRequest(new HttpContext().set(FULL_ERROR, true));

      expect(error).toBeInstanceOf(HttpErrorResponse);
      expect((error as HttpErrorResponse).status).toBe(422);
      expect((error as HttpErrorResponse).error).toEqual(body);
    });

    describe("without errors from the API", () => {
      function shown(fail: (req: TestRequest) => void): string {
        let shown = "";
        client.get("/user").subscribe({
          error: (err) => (shown = Object.values(err?.errors ?? {}).join()),
        });
        fail(http.expectOne("/api/user"));
        return shown;
      }

      const answer = (status: number, body: string | object | null) =>
        shown((req) => req.flush(body, { status, statusText: "Error" }));

      it("says so when the server can't be reached", () => {
        const offline = shown((req) => req.error(new ProgressEvent("error")));

        expect(offline).toContain("Unable to connect");
      });

      for (const status of [502, 503, 504]) {
        it(`says the same when a proxy answers ${status}`, () => {
          expect(answer(status, "<html></html>")).toContain(
            "Unable to connect",
          );
        });
      }

      for (const body of ["<h1>Server Error (500)</h1>", {}, null]) {
        it(`has a general message for ${JSON.stringify(body)}`, () => {
          expect(answer(500, body)).toContain("Something went wrong");
        });
      }

      it("keeps the API's own errors, whatever the status", () => {
        expect(answer(503, { errors: { server: ["is busy"] } })).toBe(
          "is busy",
        );
      });

      it("passes on the whole error to a request that sets FULL_ERROR", () => {
        const context = new HttpContext().set(FULL_ERROR, true);
        const onError = jasmine.createSpy("onError");
        client.get("/user", { context }).subscribe({ error: onError });
        http.expectOne("/api/user").error(new ProgressEvent("error"));

        const [error] = onError.calls.mostRecent().args;
        expect(error).toBeInstanceOf(HttpErrorResponse);
        expect(error.status).toBe(0);
      });
    });
  });
});
