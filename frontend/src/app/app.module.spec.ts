import {
  HttpClientTestingModule,
  HttpTestingController,
} from "@angular/common/http/testing";
import { ApplicationInitStatus } from "@angular/core";
import {
  fakeAsync,
  flushMicrotasks,
  TestBed,
  tick,
} from "@angular/core/testing";
import { firstValueFrom } from "rxjs";
import { AppModule } from "./app.module";
import { UserService } from "./core/services/user.service";

describe("Sign-in at startup", () => {
  const user = { username: "ann", email: "ann@example.com", token: "new" };

  // Creating the injector runs the app's initializers, as a page load does.
  function start(token?: string): HttpTestingController {
    if (token) {
      localStorage.setItem("jwtToken", token);
    }
    TestBed.configureTestingModule({
      imports: [AppModule, HttpClientTestingModule],
    });
    return TestBed.inject(HttpTestingController);
  }

  const started = () => TestBed.inject(ApplicationInitStatus).donePromise;
  const isAuthenticated = () =>
    firstValueFrom(TestBed.inject(UserService).isAuthenticated);

  beforeEach(() => localStorage.clear());
  afterEach(() => localStorage.clear());

  it("starts signed out without a saved token", async () => {
    start().expectNone("/api/user");

    await expectAsync(started()).toBeResolved();
    expect(await isAuthenticated()).toBeFalse();
  });

  it("signs the user in with the saved token", async () => {
    const req = start("saved").expectOne("/api/user");
    expect(req.request.headers.get("Authorization")).toBe("Token saved");
    req.flush({ user });

    await expectAsync(started()).toBeResolved();
    expect(await isAuthenticated()).toBeTrue();
  });

  it("starts when the answer takes too long, and still uses it", fakeAsync(() => {
    const req = start("saved").expectOne("/api/user");
    const status = TestBed.inject(ApplicationInitStatus);

    tick(2999);
    expect(status.done).toBeFalse();
    tick(1);
    expect(status.done).toBeTrue();

    req.flush({ user });
    flushMicrotasks();
    expect(TestBed.inject(UserService).hasUser()).toBeTrue();
  }));

  it("still starts when loading the user fails", async () => {
    start("saved")
      .expectOne("/api/user")
      .flush("", { status: 502, statusText: "Bad Gateway" });

    await expectAsync(started()).toBeResolved();
    expect(await isAuthenticated()).toBeFalse();
  });
});
