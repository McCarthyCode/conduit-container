import {
  HttpClientTestingModule,
  HttpTestingController,
} from "@angular/common/http/testing";
import { TestBed } from "@angular/core/testing";
import { NavigationEnd, Router } from "@angular/router";
import { RouterTestingHarness } from "@angular/router/testing";
import { filter, firstValueFrom } from "rxjs";
import { AppModule } from "../../../../app.module";
import { User } from "../../../../core/models/user.model";
import { UserService } from "../../../../core/services/user.service";

describe("Profile page", () => {
  let harness: RouterTestingHarness;
  let http: HttpTestingController;

  beforeEach(async () => {
    localStorage.clear();
    TestBed.configureTestingModule({
      imports: [AppModule, HttpClientTestingModule],
    });
    http = TestBed.inject(HttpTestingController);
    // Saved after the startup, which would sign in with it.
    localStorage.setItem("jwtToken", "a-token");
    harness = await RouterTestingHarness.create("/profile/bob");
  });

  afterEach(() => localStorage.clear());

  const profileRequest = (username = "bob") =>
    http.expectOne(`/api/profiles/${username}`);
  const failure = (status: number) => ({ status, statusText: "Error" });
  const url = () => TestBed.inject(Router).url;

  function load(username: string) {
    profileRequest(username).flush({ profile: { username, image: null } });
    harness.detectChanges();
    // The list of articles inside the page asks for the profile again.
    profileRequest(username).flush({ profile: { username, image: null } });
    harness.detectChanges();
    http.expectOne(
      ({ url, params }) =>
        url === "/api/articles" && params.get("author") === username,
    );
  }

  function find(selector: string): string[] {
    harness.detectChanges();
    const found = harness.fixture.nativeElement.querySelectorAll(selector);
    return Array.from<HTMLElement>(found).map((el) => el.innerText.trim());
  }

  for (const [status, message] of [
    [404, "This profile doesn't exist."],
    [500, "The profile couldn't be loaded. Try again later."],
  ] as const) {
    it(`stays open and says why after a ${status}`, () => {
      profileRequest().flush({ errors: {} }, failure(status));

      expect(find(".profile-page, .user-info")).toEqual([message]);
      expect(find(".error-messages")).toEqual([message]);
      expect(url()).toBe("/profile/bob");
    });
  }

  it("stays open and says why after a network failure", () => {
    profileRequest().error(new ProgressEvent("error"));

    expect(find(".profile-page, .user-info")).toEqual([
      "Unable to connect. Check your connection and reload the page.",
    ]);
    expect(url()).toBe("/profile/bob");
  });

  it("opens another profile after a failure", async () => {
    profileRequest().flush({ errors: {} }, failure(404));
    await harness.navigateByUrl("/profile/ann");
    load("ann");

    expect(find("h4")).toEqual(["ann"]);
    expect(find(".error-messages")).toEqual([]);
  });

  it("replaces one profile and its articles with another", async () => {
    load("bob");
    expect(find("h4")).toEqual(["bob"]);

    await harness.navigateByUrl("/profile/ann");
    load("ann");
    expect(find("h4")).toEqual(["ann"]);
  });

  it("opens the sign-in page when the token is refused", async () => {
    const navigated = firstValueFrom(
      TestBed.inject(Router).events.pipe(
        filter((event) => event instanceof NavigationEnd),
      ),
    );
    TestBed.inject(UserService).setAuth({ token: "a-token" } as User);
    profileRequest().flush({ errors: { token: ["is invalid"] } }, failure(401));
    await navigated;

    expect(url()).toBe("/login");
    expect(localStorage.getItem("jwtToken")).toBeNull();
  });
});
