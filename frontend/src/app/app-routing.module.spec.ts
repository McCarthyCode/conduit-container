import {
  HttpClientTestingModule,
  HttpTestingController,
  TestRequest,
} from "@angular/common/http/testing";
import { TestBed } from "@angular/core/testing";
import { Router } from "@angular/router";
import { AppRoutingModule } from "./app-routing.module";
import { UserService } from "./core/services/user.service";

describe("Route guards", () => {
  let router: Router;

  beforeEach(() => {
    localStorage.clear();
    TestBed.configureTestingModule({
      imports: [AppRoutingModule, HttpClientTestingModule],
    });
    router = TestBed.inject(Router);
  });

  afterEach(() => localStorage.clear());

  function signIn() {
    TestBed.inject(UserService).setAuth({
      email: "ann@example.com",
      token: "ann-token",
      username: "ann",
      bio: "",
      image: null,
    });
  }

  for (const url of ["/settings", "/editor", "/editor/a-slug"]) {
    it(`opens ${url} when signed in, or else the sign-in page`, async () => {
      await router.navigateByUrl(url);
      expect(router.url).toBe("/login");
      signIn();
      expect(await router.navigateByUrl(url)).toBeTrue();
      expect(router.url).toBe(url);
    });
  }

  describe("while the app is connecting", () => {
    let userCheck: TestRequest;

    beforeEach(() => {
      localStorage.setItem("jwtToken", "saved");
      TestBed.inject(UserService).restoreSession();
      userCheck = TestBed.inject(HttpTestingController).expectOne("/user");
    });

    it("waits before it opens a page that needs a user", async () => {
      const opened = router.navigateByUrl("/settings");
      await new Promise((resolve) => setTimeout(resolve));
      expect(router.url).toBe("/");

      userCheck.flush({ user: { username: "ann", token: "ann-token" } });
      await opened;
      expect(router.url).toBe("/settings");
    });

    it("opens the sign-in page once the token is refused", async () => {
      const opened = router.navigateByUrl("/settings");
      userCheck.flush("", { status: 401, statusText: "Unauthorized" });
      await opened;
      expect(router.url).toBe("/login");
    });

    it("still opens the sign-in page", async () => {
      await router.navigateByUrl("/login");
      expect(router.url).toBe("/login");
    });
  });

  for (const url of ["/login", "/register"]) {
    it(`opens ${url} only when signed out`, async () => {
      expect(await router.navigateByUrl(url)).toBeTrue();
      await router.navigateByUrl("/article/a-slug");
      signIn();
      expect(await router.navigateByUrl(url)).toBeFalse();
    });
  }
});
