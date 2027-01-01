import {
  HttpClientTestingModule,
  HttpTestingController,
  TestRequest,
} from "@angular/common/http/testing";
import { ComponentFixture, TestBed } from "@angular/core/testing";
import { ActivatedRoute } from "@angular/router";
import { AppModule } from "../../../../app.module";
import { UserService } from "../../../../core/services/user.service";
import ArticleComponent from "./article.component";

describe("Comments on the article page", () => {
  const ann = { username: "ann", bio: "", image: "", following: false };
  const makeComment = (id: number, body: string) => ({
    id,
    body,
    createdAt: "2026-01-01T00:00:00Z",
    author: ann,
  });
  const forbidden = { errors: { comment: ["forbidden"] } };
  const notFound = { errors: { comment: ["not found"] } };

  let fixture: ComponentFixture<ArticleComponent>;
  let http: HttpTestingController;
  let page: HTMLElement;

  beforeEach(() => {
    localStorage.clear();
    TestBed.configureTestingModule({
      imports: [AppModule, HttpClientTestingModule],
      providers: [
        {
          provide: ActivatedRoute,
          useValue: { snapshot: { params: { slug: "a-slug" } } },
        },
      ],
    });
    http = TestBed.inject(HttpTestingController);
    TestBed.inject(UserService).setAuth({
      email: "ann@example.com",
      token: "ann-token",
      username: "ann",
      bio: "",
      image: null,
    });

    fixture = TestBed.createComponent(ArticleComponent);
    page = fixture.nativeElement;
    fixture.detectChanges();
    http.expectOne("/api/articles/a-slug").flush({
      article: {
        slug: "a-slug",
        title: "A title",
        description: "",
        body: "A body",
        tagList: [],
        createdAt: "2026-01-01T00:00:00Z",
        updatedAt: "2026-01-01T00:00:00Z",
        favorited: false,
        favoritesCount: 0,
        author: { ...ann, username: "bob" },
      },
    });
    http.expectOne("/api/articles/a-slug/comments").flush({
      comments: [makeComment(2, "Second"), makeComment(1, "First")],
    });
    fixture.detectChanges();
  });

  afterEach(() => {
    http.verify();
    localStorage.clear();
  });

  const texts = (selector: string) =>
    Array.from(page.querySelectorAll(selector), (el) => el.textContent?.trim());
  const comments = () => texts(".card:not(.comment-form) .card-block");
  const errors = () => texts(".error-messages li");

  /** Clicks the delete icon of the comment at `index`, and returns the request. */
  function clickDelete(index: number, id: number): TestRequest {
    page
      .querySelectorAll<HTMLElement>(".mod-options .ion-trash-a")
      [index].click();
    return http.expectOne({
      method: "DELETE",
      url: `/api/articles/a-slug/comments/${id}`,
    });
  }

  function refuse(request: TestRequest, body: object, status: number) {
    request.flush(body, { status, statusText: "Error" });
    fixture.detectChanges();
  }

  function accept(request: TestRequest) {
    request.flush(null, { status: 204, statusText: "No Content" });
    fixture.detectChanges();
  }

  it("removes a deleted comment", () => {
    accept(clickDelete(0, 2));

    expect(comments()).toEqual(["First"]);
    expect(errors()).toEqual([]);
  });

  it("keeps the comment and shows the error when deleting fails", () => {
    refuse(clickDelete(0, 2), forbidden, 403);

    expect(comments()).toEqual(["Second", "First"]);
    expect(errors()).toEqual(["comment forbidden"]);
  });

  it("removes the error when a comment is deleted", () => {
    refuse(clickDelete(0, 2), forbidden, 403);
    accept(clickDelete(1, 1));

    expect(comments()).toEqual(["Second"]);
    expect(errors()).toEqual([]);
  });

  it("removes the error when a comment is added", () => {
    refuse(clickDelete(0, 2), forbidden, 403);
    page.querySelector<HTMLElement>(".comment-form button")!.click();
    http
      .expectOne({ method: "POST", url: "/api/articles/a-slug/comments" })
      .flush({ comment: makeComment(3, "Third") });
    fixture.detectChanges();

    expect(comments()).toEqual(["Third", "Second", "First"]);
    expect(errors()).toEqual([]);
  });

  it("shows no error when a double click deletes a comment", () => {
    const first = clickDelete(0, 2);
    const second = clickDelete(0, 2);
    accept(first);
    refuse(second, notFound, 404);

    expect(comments()).toEqual(["First"]);
    expect(errors()).toEqual([]);
  });
});
