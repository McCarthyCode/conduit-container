import {
  HttpClientTestingModule,
  HttpTestingController,
} from "@angular/common/http/testing";
import { TestBed } from "@angular/core/testing";
import { ArticlesService } from "./articles.service";

describe("ArticlesService", () => {
  it("creates an article", () => {
    TestBed.configureTestingModule({ imports: [HttpClientTestingModule] });
    const http = TestBed.inject(HttpTestingController);
    const article = { title: "Hello", description: "Hi", body: "Text" };
    const onCreate = jasmine.createSpy("onCreate");
    TestBed.inject(ArticlesService).create(article).subscribe(onCreate);

    const req = http.expectOne("/articles");
    expect(req.request.method).toBe("POST");
    expect(req.request.body).toEqual({ article });
    req.flush({ article: { ...article, slug: "hello" } });

    expect(onCreate).toHaveBeenCalledOnceWith({ ...article, slug: "hello" });
    http.verify();
  });
});
