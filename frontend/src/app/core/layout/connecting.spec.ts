import {
  HttpClientTestingModule,
  HttpTestingController,
} from "@angular/common/http/testing";
import { ComponentFixture, TestBed } from "@angular/core/testing";
import { Router } from "@angular/router";
import { AppComponent } from "../../app.component";
import { AppModule } from "../../app.module";

describe("The app while it can't tell who is signed in", () => {
  const ann = { username: "ann", email: "ann@example.com", token: "new-token" };
  const article = {
    slug: "a-slug",
    title: "A title",
    body: "Some text",
    tagList: [],
    favorited: false,
    favoritesCount: 1,
    author: { username: "bob", image: null, following: false },
  };
  const unavailable = { status: 502, statusText: "Bad Gateway" };
  let fixture: ComponentFixture<AppComponent>;
  let http: HttpTestingController;
  let router: Router;

  beforeEach(() => {
    localStorage.clear();
    localStorage.setItem("jwtToken", "saved");
    TestBed.configureTestingModule({
      imports: [AppModule, HttpClientTestingModule],
    });
    http = TestBed.inject(HttpTestingController);
    router = TestBed.inject(Router);
    http.expectOne("/api/user").flush("", unavailable);
    fixture = TestBed.createComponent(AppComponent);
    fixture.detectChanges();
  });

  afterEach(() => {
    // Ends the tries that are still to come.
    button("Retry now")?.click();
    http.match("/api/user").forEach((request) => request.flush({ user: ann }));
    localStorage.clear();
  });

  const findAll = (selector: string): HTMLElement[] =>
    Array.from(fixture.nativeElement.querySelectorAll(selector));
  const header = () =>
    findAll("nav.navbar .nav-link").map((link) => link.innerText.trim());
  const button = (text: string) =>
    findAll("button").find((el) => el.innerText.includes(text));

  async function open(url: string) {
    await router.navigateByUrl(url);
    fixture.detectChanges();
  }

  function retry(body: object | string, options?: typeof unavailable) {
    button("Retry now")!.click();
    http.expectOne("/api/user").flush(body, options);
    fixture.detectChanges();
  }

  it("says so in the header until the API answers", () => {
    const connecting = ["Home", "Connecting…", "Retry now"];
    expect(header()).toEqual(connecting);

    retry("", unavailable);
    expect(header()).toEqual(connecting);

    retry({ user: ann });
    expect(header()).toEqual(["Home", "New Article", "Settings", "ann"]);
  });

  it("offers to sign in once the API refuses the token", () => {
    retry("", { status: 403, statusText: "Forbidden" });

    expect(header()).toEqual(["Home", "Sign in", "Sign up"]);
    expect(localStorage.getItem("jwtToken")).toBeNull();
  });

  it("keeps Your Feed open, and loads it again for the user", async () => {
    const feed = () =>
      http
        .match(({ url }) => url === "/api/articles/feed")
        .filter((request) => !request.cancelled);
    await open("/?feed=following");
    expect(router.url).toBe("/?feed=following");
    const [early] = feed();

    retry("", unavailable);
    expect(feed().length).toBe(0);
    expect(early.cancelled).toBeFalse();

    retry({ user: ann });
    expect(feed().length).toBe(1);
    expect(early.cancelled).toBeTrue();
  });

  for (const [url, list] of [
    ["/", "/api/articles"],
    ["/?feed=following", "/api/articles/feed"],
  ]) {
    it(`sends a click on a favorite in the list of ${url}`, async () => {
      await open(url);
      http
        .match((request) => request.url === list)
        .filter((request) => !request.cancelled)
        .forEach((request) =>
          request.flush({ articles: [{ ...article }], articlesCount: 1 }),
        );
      fixture.detectChanges();
      findAll("app-favorite-button button")[0].click();

      retry({ user: ann });
      const request = http.expectOne({
        method: "POST",
        url: "/api/articles/a-slug/favorite",
      });
      expect(request.cancelled).toBeFalse();
      request.flush({ article: { ...article, favorited: true } });
      fixture.detectChanges();

      expect(findAll("app-favorite-button .btn-primary").length).toBe(1);
      http.expectNone((request) => request.url === list);
    });
  }

  it("opens the sign-in page for Your Feed if the token is refused", async () => {
    await open("/?feed=following");
    const navigate = spyOn(router, "navigate");
    retry("", { status: 401, statusText: "Unauthorized" });

    expect(navigate).toHaveBeenCalledOnceWith(["/login"], { replaceUrl: true });
  });

  for (const { text, url } of [
    { text: "Favorite", url: "/api/articles/a-slug/favorite" },
    { text: "Follow", url: "/api/profiles/bob/follow" },
  ]) {
    it(`sends a click on ${text} once, when the user is known`, async () => {
      await open("/article/a-slug");
      http.expectOne("/api/articles/a-slug").flush({ article: { ...article } });
      http.expectOne("/api/articles/a-slug/comments").flush({ comments: [] });
      fixture.detectChanges();

      button(text)!.click();
      button(text)!.click();
      http.expectNone(url);
      expect(router.url).toBe("/article/a-slug");

      retry({ user: ann });
      http.expectOne({ method: "POST", url });
    });
  }
});
