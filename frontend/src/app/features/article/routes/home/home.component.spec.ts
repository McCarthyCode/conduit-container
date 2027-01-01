import { Location } from "@angular/common";
import {
  HttpClientTestingModule,
  HttpTestingController,
  TestRequest,
} from "@angular/common/http/testing";
import { TestBed } from "@angular/core/testing";
import { Router } from "@angular/router";
import { RouterTestingHarness } from "@angular/router/testing";
import { AppRoutingModule } from "../../../../app-routing.module";
import { UserService } from "../../../../core/services/user.service";

describe("HomeComponent", () => {
  const tags = {
    news: "/tag/news",
    "two words": "/tag/two%20words",
    "a/b": "/tag/a%2Fb",
    café: "/tag/caf%C3%A9",
    "100% c++?#;(x)": "/tag/100%25%20c%2B%2B%3F%23%3B%28x%29",
  };
  let harness: RouterTestingHarness;
  let http: HttpTestingController;
  let router: Router;

  beforeEach(async () => {
    localStorage.clear();
    TestBed.configureTestingModule({
      imports: [AppRoutingModule, HttpClientTestingModule],
    });
    http = TestBed.inject(HttpTestingController);
    router = TestBed.inject(Router);
    harness = await RouterTestingHarness.create();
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

  /** Waits for the navigation and for the page it opens. */
  async function settle() {
    await harness.fixture.whenStable();
    harness.detectChanges();
  }

  async function open(url: string) {
    await harness.navigateByUrl(url);
    await settle();
  }

  /** The one request for articles that is still wanted. */
  function listRequest(path = "/articles"): TestRequest {
    const requests = http.match(
      ({ url }) => url === "/articles" || url === "/articles/feed",
    );
    const [request, ...others] = requests.filter((req) => !req.cancelled);
    expect(others).toEqual([]);
    expect(request.request.url).toBe(path);
    return request;
  }

  function answer(request: TestRequest, articlesCount: number) {
    request.flush({ articles: [], articlesCount });
    harness.detectChanges();
  }

  /** The tags are drawn a moment after they arrive. */
  async function answerTags() {
    http
      .match("/tags")
      .filter((request) => !request.cancelled)
      .forEach((request) => request.flush({ tags: Object.keys(tags) }));
    while (!elements(".tag-pill").length) {
      await new Promise((resolve) => setTimeout(resolve));
    }
  }

  const elements = (selector: string) =>
    Array.from(
      harness.routeNativeElement!.querySelectorAll<HTMLElement>(selector),
    );
  const texts = (selector: string) =>
    elements(selector).map((element) => element.textContent!.trim());
  const activeTabs = () => texts(".feed-toggle li:not([hidden]) .active");
  const activePages = () => texts(".page-item.active");
  const pageAddresses = () =>
    elements(".page-link").map((link) => link.getAttribute("href"));
  const filter = (request: TestRequest, name: string) =>
    request.request.params.get(name);

  for (const { url, tab, path, tag, offset } of [
    { url: "/", tab: "Global Feed", offset: "0" },
    { url: "/?page=3", tab: "Global Feed", offset: "20" },
    { url: "/tag/news", tab: "news", tag: "news", offset: "0" },
    { url: "/tag/news?page=2", tab: "news", tag: "news", offset: "10" },
    {
      url: "/?feed=following",
      tab: "Your Feed",
      path: "/articles/feed",
      offset: "0",
    },
    {
      url: "/?feed=following&page=2",
      tab: "Your Feed",
      path: "/articles/feed",
      offset: "10",
    },
  ]) {
    it(`opens the list and page of ${url}`, async () => {
      signIn();
      await open(url);

      const request = listRequest(path);
      expect(filter(request, "tag")).toBe(tag ?? null);
      expect(`${filter(request, "offset")}`).toBe(offset);
      expect(activeTabs()).toEqual([tab]);

      answer(request, 30);
      expect(activePages()).toEqual([`${Number(offset) / 10 + 1}`]);
      expect(router.url).toBe(url);
    });
  }

  for (const [url, first, second] of [
    ["/", "/", "/?page=2"],
    ["/?page=2", "/", "/?page=2"],
    ["/tag/news", "/tag/news", "/tag/news?page=2"],
    ["/tag/a%2Fb?page=2", "/tag/a%2Fb", "/tag/a%2Fb?page=2"],
    ["/?feed=following&page=2", "/?feed=following", "/?feed=following&page=2"],
  ]) {
    it(`links the pages of ${url}`, async () => {
      signIn();
      await open(url);
      answer(
        listRequest(url.includes("feed=") ? "/articles/feed" : undefined),
        11,
      );

      expect(pageAddresses()).toEqual([first, second]);
    });
  }

  for (const [tag, address] of Object.entries(tags)) {
    it(`links the tag "${tag}" to ${address}, which opens it`, async () => {
      await open("/");
      listRequest();
      await answerTags();
      const link = elements(".tag-pill").find((el) => el.innerText === tag)!;
      expect(link.getAttribute("href")).toBe(address);

      link.click();
      await settle();
      expect(router.url).toBe(address);
      expect(filter(listRequest(), "tag")).toBe(tag);
      expect(activeTabs()).toEqual([tag]);
    });

    it(`opens the tag "${tag}" from ${address} itself`, async () => {
      await open(address);
      expect(filter(listRequest(), "tag")).toBe(tag);
    });
  }

  it("follows the page links, and goes back", async () => {
    router.setUpLocationChangeListener();
    await open("/tag/news");
    answer(listRequest(), 11);
    elements(".page-link")[1].click();
    await settle();
    expect(router.url).toBe("/tag/news?page=2");
    answer(listRequest(), 11);
    expect(activePages()).toEqual(["2"]);

    TestBed.inject(Location).back();
    await new Promise((resolve) => setTimeout(resolve));
    await settle();
    expect(router.url).toBe("/tag/news");
    expect(`${filter(listRequest(), "offset")}`).toBe("0");
  });

  for (const page of ["0", "-1", "1.5", "two", "", "1e3", "9".repeat(30)]) {
    it(`opens the first page for ?page=${page}`, async () => {
      await open(`/?page=${page}`);
      const request = listRequest();
      expect(`${filter(request, "offset")}`).toBe("0");
      answer(request, 11);
      expect(activePages()).toEqual(["1"]);
    });
  }

  for (const [count, last] of [
    [11, "/tag/news?page=2"],
    [3, "/tag/news"],
  ] as const) {
    it(`opens the last page of ${count} articles for a page after it`, async () => {
      await open("/tag/news?page=9");
      const navigate = spyOn(router, "navigateByUrl").and.callThrough();
      answer(listRequest(), count);
      await settle();

      expect(router.url).toBe(last);
      expect(navigate.calls.mostRecent().args[1]?.replaceUrl).toBeTrue();
      answer(listRequest(), count);
      expect(activePages()).toEqual([last.endsWith("2") ? "2" : "1"]);
    });
  }

  it("shows the empty message on any page of an empty list", async () => {
    await open("/tag/news?page=9");
    answer(listRequest(), 0);
    await settle();

    expect(router.url).toBe("/tag/news?page=9");
    expect(texts(".article-preview")).toEqual(["No articles are here... yet."]);
  });

  it("reloads the list when its own link is followed again", async () => {
    await open("/");
    listRequest();
    elements(".feed-toggle a")[1].click();
    await settle();
    listRequest();
  });
});
