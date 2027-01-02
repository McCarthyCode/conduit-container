import { HTTP_INTERCEPTORS } from "@angular/common/http";
import {
  HttpClientTestingModule,
  HttpTestingController,
} from "@angular/common/http/testing";
import { fakeAsync, TestBed, tick } from "@angular/core/testing";
import { Router } from "@angular/router";
import { ErrorInterceptor } from "../interceptors/error.interceptor";
import { User } from "../models/user.model";
import { UserService } from "./user.service";

describe("UserService", () => {
  const ann: User = {
    email: "ann@example.com",
    token: "ann-token",
    username: "ann",
    bio: "",
    image: null,
  };

  let service: UserService;
  let http: HttpTestingController;
  let currentUser: User | null;
  let isAuthenticated: boolean;
  let authStates: string[];

  const savedToken = () => localStorage.getItem("jwtToken");

  beforeEach(() => {
    localStorage.clear();
    TestBed.configureTestingModule({
      imports: [HttpClientTestingModule],
      providers: [
        // It decides whether getCurrentUser() can see the status of an error.
        { provide: HTTP_INTERCEPTORS, useClass: ErrorInterceptor, multi: true },
      ],
    });
    service = TestBed.inject(UserService);
    http = TestBed.inject(HttpTestingController);
    service.currentUser.subscribe((user) => (currentUser = user));
    service.isAuthenticated.subscribe((value) => (isAuthenticated = value));
    authStates = [];
    service.authState.subscribe((state) => authStates.push(state));
  });

  afterEach(() => {
    http.verify();
    localStorage.clear();
  });

  function expectSignedIn(user: User) {
    expect(currentUser).toEqual(user);
    expect(isAuthenticated).toBeTrue();
    expect(savedToken()).toBe(user.token);
  }

  function expectSignedOut() {
    expect(currentUser).toBeNull();
    expect(isAuthenticated).toBeFalse();
  }

  it("starts signed out", () => {
    expectSignedOut();
  });

  it("signs the user in after a login", () => {
    const credentials = { email: ann.email, password: "secret" };
    service.login(credentials).subscribe();

    const req = http.expectOne("/users/login");
    expect(req.request.method).toBe("POST");
    expect(req.request.body).toEqual({ user: credentials });
    req.flush({ user: ann });

    expectSignedIn(ann);
  });

  it("stays signed out after a failed login", () => {
    const onError = jasmine.createSpy("onError");
    service
      .login({ email: ann.email, password: "wrong" })
      .subscribe({ error: onError });
    http
      .expectOne("/users/login")
      .flush({ errors: {} }, { status: 401, statusText: "Unauthorized" });

    expect(onError).toHaveBeenCalled();
    expectSignedOut();
    expect(savedToken()).toBeNull();
  });

  it("signs the user in after a sign-up", () => {
    const details = { username: "ann", email: ann.email, password: "secret" };
    service.register(details).subscribe();

    const req = http.expectOne("/users");
    expect(req.request.method).toBe("POST");
    expect(req.request.body).toEqual({ user: details });
    req.flush({ user: ann });

    expectSignedIn(ann);
  });

  it("signs the user in when the current user loads", () => {
    service.getCurrentUser().subscribe();
    http.expectOne("/user").flush({ user: ann });

    expectSignedIn(ann);
  });

  for (const status of [400, 401, 403, 404, 422]) {
    it(`signs the user out and deletes the token on a ${status}`, () => {
      service.setAuth(ann);
      service.getCurrentUser().subscribe({ error: () => {} });
      http
        .expectOne("/user")
        .flush({ errors: {} }, { status, statusText: "Error" });

      expectSignedOut();
      expect(savedToken()).toBeNull();
    });
  }

  it("keeps the token when the current user fails to load for now", () => {
    service.setAuth(ann);

    service.getCurrentUser().subscribe({ error: () => {} });
    http
      .expectOne("/user")
      .flush("", { status: 502, statusText: "Bad Gateway" });
    expect(savedToken()).toBe(ann.token);

    service.getCurrentUser().subscribe({ error: () => {} });
    http.expectOne("/user").error(new ProgressEvent("error"));
    expect(savedToken()).toBe(ann.token);
  });

  it("keeps a token that another tab saved before a 401", () => {
    service.setAuth(ann);
    service.getCurrentUser().subscribe({ error: () => {} });
    localStorage.setItem("jwtToken", "newer-token");
    http
      .expectOne("/user")
      .flush({ errors: {} }, { status: 401, statusText: "Unauthorized" });

    expect(savedToken()).toBe("newer-token");
  });

  describe("authState", () => {
    const load = () => {
      service.getCurrentUser().subscribe({ error: () => {} });
      return http.expectOne("/user");
    };

    it("goes from loading to authenticated, and back on a sign-out", () => {
      spyOn(TestBed.inject(Router), "navigate");
      load().flush({ user: ann });
      service.logout();

      expect(authStates).toEqual([
        "unauthenticated",
        "loading",
        "authenticated",
        "unauthenticated",
      ]);
    });

    it("goes back to unauthenticated on a 401", () => {
      localStorage.setItem("jwtToken", ann.token);
      load().flush("", { status: 401, statusText: "Unauthorized" });

      expect(authStates).toEqual([
        "unauthenticated",
        "loading",
        "unauthenticated",
      ]);
    });

    it("is unavailable when the API doesn't say who the user is", () => {
      load().flush("", { status: 502, statusText: "Bad Gateway" });
      load().error(new ProgressEvent("error"));
      load().flush(null);

      expect(authStates).toEqual([
        "unauthenticated",
        "loading",
        "unavailable",
        "loading",
        "unavailable",
        "loading",
        "unavailable",
      ]);
    });

    it("stays authenticated when a signed-in user loads again", () => {
      service.setAuth(ann);
      load().flush("", { status: 502, statusText: "Bad Gateway" });
      load().flush({ user: ann });

      expect(authStates).toEqual(["unauthenticated", "authenticated"]);
    });
  });

  describe("restoreSession", () => {
    const unavailable = { status: 502, statusText: "Bad Gateway" };
    const refused = { status: 401, statusText: "Unauthorized" };
    const bob: User = { ...ann, username: "bob", token: "bob-token" };
    let isConnecting: boolean;
    const check = () => http.expectOne("/user");

    beforeEach(() => {
      service.isConnecting.subscribe((value) => (isConnecting = value));
      localStorage.setItem("jwtToken", "saved");
      service.restoreSession();
    });

    it("keeps asking until the API says who the user is", fakeAsync(() => {
      for (const seconds of [2, 4, 8, 16, 30, 30]) {
        check().flush("", unavailable);
        expect(isConnecting).toBeTrue();
        expect(savedToken()).toBe("saved");

        tick(seconds * 1000 - 1);
        http.expectNone("/user");
        tick(1);
      }
      check().flush({ user: ann });

      expectSignedIn(ann);
      expect(isConnecting).toBeFalse();
      tick(60_000);
    }));

    it("asks again after an answer that can't be read", fakeAsync(() => {
      check().flush(null);
      expect(isConnecting).toBeTrue();
      expect(savedToken()).toBe("saved");

      tick(2000);
      check().flush({ user: ann });
      expectSignedIn(ann);
    }));

    it("stops when the API refuses the token", fakeAsync(() => {
      check().flush("", unavailable);
      tick(2000);
      check().flush("", refused);

      expectSignedOut();
      expect(savedToken()).toBeNull();
      expect(isConnecting).toBeFalse();
      tick(60_000);
    }));

    it("asks at once when told to", fakeAsync(() => {
      check().flush("", unavailable);
      service.reconnect();
      check().flush({ user: ann });

      expectSignedIn(ann);
      service.reconnect();
      tick(60_000);
    }));

    it("stops when the user signs in with the form", fakeAsync(() => {
      check().flush("", unavailable);
      service.login({ email: bob.email, password: "secret" }).subscribe();
      http.expectOne("/users/login").flush({ user: bob });

      tick(60_000);
      expectSignedIn(bob);
    }));

    for (const [name, answer] of [
      ["the old user", [{ user: ann }]],
      ["a refusal", ["", refused]],
      ["a failure", ["", unavailable]],
    ] as const) {
      it(`ignores ${name} that comes after a sign-in`, fakeAsync(() => {
        const late = check();
        service.setAuth(bob);
        late.flush(...(answer as [any, any]));

        tick(60_000);
        expectSignedIn(bob);
        expect(authStates.at(-1)).toBe("authenticated");
      }));
    }

    it("asks about the token that another tab saved since", fakeAsync(() => {
      const late = check();
      localStorage.setItem("jwtToken", bob.token);
      late.flush({ user: ann });
      expectSignedOut();
      expect(savedToken()).toBe(bob.token);

      check().flush({ user: bob });
      expectSignedIn(bob);
    }));

    it("isn't delayed by tabs that got a new token for the same user", () => {
      for (const token of ["second", "third"]) {
        const late = check();
        localStorage.setItem("jwtToken", token);
        late.flush({ user: ann });
      }
      check().flush({ user: ann });

      expectSignedIn(ann);
      expect(authStates).toEqual([
        "unauthenticated",
        "loading",
        "authenticated",
      ]);
    });

    it("asks at once when the token that was refused is an old one", () => {
      const late = check();
      localStorage.setItem("jwtToken", bob.token);
      late.flush("", refused);
      check().flush({ user: bob });

      expectSignedIn(bob);
    });

    it("doesn't sign in again after another tab has signed out", fakeAsync(() => {
      const late = check();
      localStorage.clear();
      late.flush({ user: ann });
      check().flush("", refused);

      expectSignedOut();
      expect(savedToken()).toBeNull();
      expect(isConnecting).toBeFalse();
    }));
  });

  it("publishes the updated user and saves the new token", () => {
    service.setAuth(ann);
    const updated = { ...ann, bio: "Hi", token: "new-token" };
    service.update({ bio: "Hi" }).subscribe();

    const req = http.expectOne("/user");
    expect(req.request.method).toBe("PUT");
    expect(req.request.body).toEqual({ user: { bio: "Hi" } });
    req.flush({ user: updated });

    expectSignedIn(updated);
  });

  it("signs out and opens the home page", () => {
    const navigate = spyOn(TestBed.inject(Router), "navigate");
    service.setAuth(ann);
    service.logout();

    expectSignedOut();
    expect(savedToken()).toBeNull();
    expect(navigate).toHaveBeenCalledOnceWith(["/"]);
  });
});
