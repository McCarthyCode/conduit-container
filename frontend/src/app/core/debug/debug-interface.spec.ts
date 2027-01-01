import {
  HttpClientTestingModule,
  HttpTestingController,
} from "@angular/common/http/testing";
import { TestBed } from "@angular/core/testing";
import { firstValueFrom } from "rxjs";
import { AppModule } from "../../app.module";
import { User } from "../models/user.model";
import { UserService } from "../services/user.service";

describe("Debug interface", () => {
  const ann: User = {
    email: "ann@example.com",
    token: "ann-token",
    username: "ann",
    bio: "",
    image: null,
  };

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

  function expectDebug(
    authState: string,
    token: string | null,
    user: User | null,
  ) {
    const debug = window.__conduit_debug__!;
    expect(debug.getAuthState()).toBe(authState as any);
    expect(debug.getToken()).toBe(token);
    expect(debug.getCurrentUser()).toEqual(user);
  }

  function reset() {
    localStorage.clear();
    delete window.__conduit_debug__;
  }

  beforeEach(reset);
  afterEach(reset);

  it("is there when nobody is signed in", () => {
    start();
    expectDebug("unauthenticated", null, null);
  });

  it("is there while the user loads, and reports the user after", () => {
    const req = start(ann.token).expectOne("/api/user");
    expectDebug("loading", ann.token, null);

    req.flush({ user: ann });
    expectDebug("authenticated", ann.token, ann);
  });

  it("reports that the API couldn't say who is signed in", () => {
    start(ann.token)
      .expectOne("/api/user")
      .flush("", { status: 502, statusText: "Bad Gateway" });
    expectDebug("unavailable", ann.token, null);
  });

  it("reports that the API refused the token", () => {
    start("old-token")
      .expectOne("/api/user")
      .flush({ errors: {} }, { status: 401, statusText: "Unauthorized" });
    expectDebug("unauthenticated", null, null);
  });

  it("follows a sign-in, an update and a sign-out", () => {
    start();
    const userService = TestBed.inject(UserService);

    userService.setAuth(ann);
    expectDebug("authenticated", ann.token, ann);

    const updated = { ...ann, bio: "Hi", token: "new-token" };
    userService.setAuth(updated);
    expectDebug("authenticated", "new-token", updated);

    userService.purgeAuth();
    expectDebug("unauthenticated", null, null);
  });

  it("can't change the app's user", async () => {
    start();
    const userService = TestBed.inject(UserService);
    userService.setAuth({ ...ann });

    window.__conduit_debug__!.getCurrentUser()!.username = "bob";

    expect(await firstValueFrom(userService.currentUser)).toEqual(ann);
    expectDebug("authenticated", ann.token, ann);
  });
});
