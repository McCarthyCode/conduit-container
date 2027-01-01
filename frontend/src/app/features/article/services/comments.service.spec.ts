import {
  HttpClientTestingModule,
  HttpTestingController,
} from "@angular/common/http/testing";
import { TestBed } from "@angular/core/testing";
import { CommentsService } from "./comments.service";

describe("CommentsService", () => {
  const comment = { id: 7, body: "Nice" };
  let service: CommentsService;
  let http: HttpTestingController;
  let onNext: jasmine.Spy;

  beforeEach(() => {
    TestBed.configureTestingModule({ imports: [HttpClientTestingModule] });
    service = TestBed.inject(CommentsService);
    http = TestBed.inject(HttpTestingController);
    onNext = jasmine.createSpy("onNext");
  });

  afterEach(() => http.verify());

  it("loads the comments of an article", () => {
    service.getAll("a-slug").subscribe(onNext);
    http
      .expectOne({ method: "GET", url: "/articles/a-slug/comments" })
      .flush({ comments: [comment] });

    expect(onNext.calls.allArgs() as unknown).toEqual([[[comment]]]);
  });

  it("adds a comment", () => {
    service.add("a-slug", "Nice").subscribe(onNext);
    const req = http.expectOne({
      method: "POST",
      url: "/articles/a-slug/comments",
    });
    expect(req.request.body).toEqual({ comment: { body: "Nice" } });
    req.flush({ comment });

    expect(onNext.calls.allArgs() as unknown).toEqual([[comment]]);
  });

  it("deletes a comment of an article", () => {
    service.delete("7", "a-slug").subscribe(onNext);
    http
      .expectOne({ method: "DELETE", url: "/articles/a-slug/comments/7" })
      .flush(null, { status: 204, statusText: "No Content" });

    expect(onNext).toHaveBeenCalledTimes(1);
  });
});
