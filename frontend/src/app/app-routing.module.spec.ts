import { HttpClientTestingModule } from "@angular/common/http/testing";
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

  for (const url of ["/login", "/register"]) {
    it(`opens ${url} only when signed out`, async () => {
      expect(await router.navigateByUrl(url)).toBeTrue();
      await router.navigateByUrl("/article/a-slug");
      signIn();
      expect(await router.navigateByUrl(url)).toBeFalse();
    });
  }
});
