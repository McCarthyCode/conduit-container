import {
  HttpClientTestingModule,
  HttpTestingController,
  TestRequest,
} from "@angular/common/http/testing";
import { TestBed } from "@angular/core/testing";
import { ArticlesService } from "./articles.service";

describe("ArticlesService", () => {
  const article = { title: "Hello", description: "Hi", body: "Text" };
  let service: ArticlesService;
  let http: HttpTestingController;
  let onNext: jasmine.Spy;

  beforeEach(() => {
    TestBed.configureTestingModule({ imports: [HttpClientTestingModule] });
    service = TestBed.inject(ArticlesService);
    http = TestBed.inject(HttpTestingController);
    onNext = jasmine.createSpy("onNext");
  });

  afterEach(() => http.verify());

  const expectRequest = (method: string, url: string): TestRequest =>
    http.expectOne(
      (request) => request.url === url && request.method === method,
    );

  it("creates an article", () => {
    service.create(article).subscribe(onNext);

    const req = expectRequest("POST", "/articles");
    expect(req.request.body).toEqual({ article });
    req.flush({ article: { ...article, slug: "hello" } });

    expect(onNext).toHaveBeenCalledOnceWith({ ...article, slug: "hello" });
  });

  it("loads an article", () => {
    service.get("hello").subscribe(onNext);
    expectRequest("GET", "/articles/hello").flush({ article });

    expect(onNext).toHaveBeenCalledOnceWith(article);
  });

  it("updates the article with the given slug", () => {
    const changed = { ...article, slug: "hello" };
    service.update(changed).subscribe(onNext);

    const req = expectRequest("PUT", "/articles/hello");
    expect(req.request.body.article).toEqual(jasmine.objectContaining(article));
    req.flush({ article: changed });

    expect(onNext).toHaveBeenCalledOnceWith(changed);
  });

  it("deletes an article", () => {
    service.delete("hello").subscribe(onNext);
    expectRequest("DELETE", "/articles/hello").flush(null, {
      status: 204,
      statusText: "No Content",
    });

    expect(onNext).toHaveBeenCalledTimes(1);
  });

  it("favorites an article", () => {
    service.favorite("hello").subscribe(onNext);
    expectRequest("POST", "/articles/hello/favorite").flush({ article });

    expect(onNext).toHaveBeenCalledOnceWith(article);
  });

  it("removes a favorite", () => {
    service.unfavorite("hello").subscribe(onNext);
    expectRequest("DELETE", "/articles/hello/favorite").flush({ article });

    expect(onNext).toHaveBeenCalledTimes(1);
  });

  describe("lists", () => {
    const answer = { articles: [article], articlesCount: 11 };

    for (const filters of [
      {},
      { tag: "news" },
      { author: "ann", limit: 10, offset: 0 },
      { favorited: "ann", limit: 10, offset: 20 },
    ]) {
      it(`asks for all articles with ${JSON.stringify(filters)}`, () => {
        service.query({ type: "all", filters }).subscribe(onNext);

        const req = expectRequest("GET", "/articles");
        const { params } = req.request;
        const sent = params.keys().map((key) => [key, `${params.get(key)}`]);
        const expected = Object.entries(filters).map(([k, v]) => [k, `${v}`]);
        expect(sent).toEqual(expected);
        req.flush(answer);

        expect(onNext).toHaveBeenCalledOnceWith(answer);
      });
    }

    it("asks for the feed at its own address", () => {
      const filters = { limit: 10, offset: 10 };
      service.query({ type: "feed", filters }).subscribe(onNext);

      const req = expectRequest("GET", "/articles/feed");
      expect(`${req.request.params.get("limit")}`).toBe("10");
      expect(`${req.request.params.get("offset")}`).toBe("10");
      req.flush(answer);

      expect(onNext).toHaveBeenCalledOnceWith(answer);
    });
  });
});
