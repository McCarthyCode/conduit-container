import {
  HttpClientTestingModule,
  HttpTestingController,
} from "@angular/common/http/testing";
import { ComponentFixture, TestBed } from "@angular/core/testing";
import { provideRouter } from "@angular/router";
import { ArticleListConfig } from "../models/article-list-config.model";
import { ArticleListComponent } from "./article-list.component";

describe("ArticleListComponent", () => {
  const feed: ArticleListConfig = { type: "feed", filters: {} };
  const others: ArticleListConfig[] = [
    { type: "all", filters: {} },
    { type: "all", filters: { tag: "a-tag" } },
    { type: "all", filters: { author: "ann" } },
    { type: "all", filters: { favorited: "ann" } },
  ];
  let fixture: ComponentFixture<ArticleListComponent>;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [ArticleListComponent, HttpClientTestingModule],
      providers: [provideRouter([])],
    });
    http = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(ArticleListComponent);
    fixture.componentInstance.limit = 10;
  });

  afterEach(() => http.verify());

  function open(config: ArticleListConfig) {
    fixture.componentInstance.config = {
      ...config,
      filters: { ...config.filters },
    };
    fixture.detectChanges();
  }

  function answer(path: string, articlesCount = 0) {
    http
      .expectOne((request) => request.url === path)
      .flush({ articles: [], articlesCount });
    fixture.detectChanges();
  }

  const text = () => fixture.nativeElement.textContent;
  const emptyFeed = (): HTMLElement | null =>
    fixture.nativeElement.querySelector(".empty-feed-message");

  it("links an empty feed to the Global Feed", () => {
    open(feed);
    answer("/articles/feed");
    expect(emptyFeed()?.textContent).toContain("Your feed is empty");
    expect(emptyFeed()?.querySelector("a")?.getAttribute("href")).toBe("/");
    expect(text()).not.toContain("No articles are here");
  });

  for (const config of others) {
    it(`keeps the message of an empty list with ${JSON.stringify(
      config.filters,
    )}`, () => {
      open(config);
      answer("/articles");
      expect(emptyFeed()).toBeNull();
      expect(text()).toContain("No articles are here... yet.");
    });
  }

  it("shows no empty message while a list is loading", () => {
    const expectLoading = () => {
      expect(text().trim()).toBe("Loading articles...");
      expect(emptyFeed()).toBeNull();
    };
    open(feed);
    expectLoading();
    answer("/articles/feed");
    open(others[0]);
    expectLoading();
    answer("/articles");
    open(feed);
    expectLoading();
    answer("/articles/feed");
  });

  it("doesn't call the feed empty when only this page of it is", () => {
    open(feed);
    answer("/articles/feed", 11);
    expect(emptyFeed()).toBeNull();
    expect(text()).toContain("No articles are here... yet.");
  });
});
