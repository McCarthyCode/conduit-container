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

describe("Article page load errors", () => {
  const article = {
    slug: "a-slug",
    title: "A title",
    body: "Some text",
    tagList: [],
    author: { username: "bob", image: null, following: false },
  };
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
    harness = await RouterTestingHarness.create("/article/a-slug");
  });

  afterEach(() => localStorage.clear());

  const articleRequest = () => http.expectOne("/api/articles/a-slug");
  const commentsRequest = () => http.expectOne("/api/articles/a-slug/comments");
  const failure = (status: number) => ({ status, statusText: "Error" });
  const url = () => TestBed.inject(Router).url;

  function find(selector: string): string[] {
    harness.detectChanges();
    const found = harness.fixture.nativeElement.querySelectorAll(selector);
    return Array.from<HTMLElement>(found).map((el) => el.innerText.trim());
  }

  for (const [status, message] of [
    [404, "This article doesn't exist."],
    [500, "The article couldn't be loaded. Try again later."],
  ] as const) {
    it(`stays open and says why after a ${status}`, () => {
      commentsRequest().flush({ errors: {} }, failure(status));
      articleRequest().flush({ errors: {} }, failure(status));

      expect(find(".article-page")).toEqual([message]);
      expect(find(".error-messages")).toEqual([message]);
      expect(url()).toBe("/article/a-slug");
    });
  }

  it("stays open and says why after a network failure", () => {
    articleRequest().error(new ProgressEvent("error"));

    expect(find(".article-page")).toEqual([
      "Unable to connect. Check your connection and reload the page.",
    ]);
    expect(url()).toBe("/article/a-slug");
  });

  it("shows the article and a message when only the comments fail", () => {
    articleRequest().flush({ article });
    commentsRequest().flush({ errors: {} }, failure(500));

    expect(find("h1")).toEqual(["A title"]);
    expect(find(".error-messages")).toEqual([
      "The comments couldn't be loaded. Try again later.",
    ]);
  });

  it("shows no message when everything loads", () => {
    const comment = { id: 1, body: "Nice", author: article.author };
    articleRequest().flush({ article });
    commentsRequest().flush({ comments: [comment] });

    expect(find("h1")).toEqual(["A title"]);
    expect(find("app-article-comment .card-block")).toEqual(["Nice"]);
    expect(find(".error-messages")).toEqual([]);
  });

  for (const [name, request] of [
    ["article", articleRequest],
    ["comments", commentsRequest],
  ] as const) {
    it(`opens the sign-in page when the ${name} request's token is refused`, async () => {
      const navigated = firstValueFrom(
        TestBed.inject(Router).events.pipe(
          filter((event) => event instanceof NavigationEnd),
        ),
      );
      TestBed.inject(UserService).setAuth({ token: "a-token" } as User);
      request().flush({ errors: { token: ["is invalid"] } }, failure(401));
      await navigated;

      expect(url()).toBe("/login");
      expect(localStorage.getItem("jwtToken")).toBeNull();
    });
  }
});
