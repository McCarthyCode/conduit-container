import { HTTP_INTERCEPTORS } from "@angular/common/http";
import {
  HttpClientTestingModule,
  HttpTestingController,
  TestRequest,
} from "@angular/common/http/testing";
import { ComponentFixture, TestBed } from "@angular/core/testing";
import { ActivatedRoute, provideRouter } from "@angular/router";
import { ErrorInterceptor } from "../../../../core/interceptors/error.interceptor";
import { UserService } from "../../../../core/services/user.service";
import ArticleComponent from "./article.component";

describe("Comment form", () => {
  const ann = { username: "ann", bio: "", image: null, following: false };
  const makeComment = (id: number, body: string) => ({
    id,
    body,
    createdAt: "2026-01-01T00:00:00Z",
    author: ann,
  });
  let fixture: ComponentFixture<ArticleComponent>;
  let http: HttpTestingController;
  let page: HTMLElement;

  beforeEach(() => {
    localStorage.clear();
    TestBed.configureTestingModule({
      imports: [HttpClientTestingModule],
      providers: [
        { provide: HTTP_INTERCEPTORS, useClass: ErrorInterceptor, multi: true },
        provideRouter([]),
        {
          provide: ActivatedRoute,
          useValue: { snapshot: { params: { slug: "a-slug" } } },
        },
      ],
    });
    http = TestBed.inject(HttpTestingController);
    TestBed.inject(UserService).setAuth({
      ...ann,
      email: "ann@example.com",
      token: "ann-token",
    });
    fixture = TestBed.createComponent(ArticleComponent);
    page = fixture.nativeElement;
    fixture.detectChanges();
    http.expectOne("/articles/a-slug").flush({
      article: {
        slug: "a-slug",
        title: "A title",
        body: "Text",
        tagList: [],
        author: { ...ann, username: "bob" },
      },
    });
    http
      .expectOne("/articles/a-slug/comments")
      .flush({ comments: [makeComment(1, "First")] });
    fixture.detectChanges();
  });

  afterEach(() => {
    http.verify();
    localStorage.clear();
  });

  const text = () => page.querySelector<HTMLTextAreaElement>("textarea")!;
  const button = () =>
    page.querySelector<HTMLButtonElement>(".comment-form button")!;
  const comments = () =>
    Array.from(page.querySelectorAll("app-article-comment .card-text"), (el) =>
      el.textContent!.trim(),
    );

  function write(body: string) {
    text().value = body;
    text().dispatchEvent(new Event("input"));
  }

  function send(): TestRequest {
    button().click();
    fixture.detectChanges();
    return http.expectOne({ method: "POST", url: "/articles/a-slug/comments" });
  }

  it("puts a new comment above the others, and empties the form", () => {
    write("Second");
    const req = send();
    expect(req.request.body).toEqual({ comment: { body: "Second" } });
    expect(button().matches(":disabled")).toBeTrue();
    req.flush({ comment: makeComment(2, "Second") });
    fixture.detectChanges();

    expect(comments()).toEqual(["Second", "First"]);
    expect(text().value).toBe("");
    expect(button().matches(":disabled")).toBeFalse();
  });

  it("shows the errors, and keeps the text for another try", () => {
    write("Second");
    send().flush(
      { errors: { body: ["is invalid"] } },
      { status: 422, statusText: "Unprocessable Entity" },
    );
    fixture.detectChanges();

    const messages = page.querySelector<HTMLElement>(".error-messages")!;
    expect(messages.innerText.trim()).toBe("body is invalid");
    expect(comments()).toEqual(["First"]);
    expect(send().request.body).toEqual({ comment: { body: "Second" } });
  });
});
