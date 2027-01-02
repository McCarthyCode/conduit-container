import { HTTP_INTERCEPTORS } from "@angular/common/http";
import {
  HttpClientTestingModule,
  HttpTestingController,
  TestRequest,
} from "@angular/common/http/testing";
import { ComponentFixture, TestBed } from "@angular/core/testing";
import { ActivatedRoute, provideRouter, Router } from "@angular/router";
import { ErrorInterceptor } from "../../../../core/interceptors/error.interceptor";
import EditorComponent from "./editor.component";

describe("Article form", () => {
  const values = { title: "A title", description: "About", body: "Text" };
  let fixture: ComponentFixture<EditorComponent>;
  let http: HttpTestingController;
  let navigate: jasmine.Spy;
  let page: HTMLElement;

  function open(slug?: string) {
    TestBed.configureTestingModule({
      imports: [HttpClientTestingModule],
      providers: [
        { provide: HTTP_INTERCEPTORS, useClass: ErrorInterceptor, multi: true },
        provideRouter([]),
        {
          provide: ActivatedRoute,
          useValue: { snapshot: { params: slug ? { slug } : {} } },
        },
      ],
    });
    http = TestBed.inject(HttpTestingController);
    navigate = spyOn(TestBed.inject(Router), "navigate");
    fixture = TestBed.createComponent(EditorComponent);
    page = fixture.nativeElement;
    fixture.detectChanges();
  }

  beforeEach(() => localStorage.clear());
  afterEach(() => {
    http.verify();
    localStorage.clear();
  });

  const field = (name: string) =>
    page.querySelector<HTMLInputElement>(`[name=${name}]`)!;
  const tagField = () =>
    page.querySelector<HTMLInputElement>('[placeholder="Enter tags"]')!;
  const tags = () =>
    Array.from(
      page.querySelectorAll<HTMLElement>(".tag-list .tag-pill"),
      (el) => el.innerText.trim(),
    );

  function type(input: HTMLInputElement, value: string) {
    input.value = value;
    input.dispatchEvent(new Event("input"));
  }

  function fill() {
    for (const [name, value] of Object.entries(values)) {
      type(field(name), value);
    }
  }

  function addTag(tag: string) {
    type(tagField(), tag);
    tagField().dispatchEvent(new KeyboardEvent("keyup", { key: "Enter" }));
    fixture.detectChanges();
  }

  function send(method: string, url: string): TestRequest {
    page.querySelector<HTMLButtonElement>("form button")!.click();
    fixture.detectChanges();
    return http.expectOne({ method, url });
  }

  describe("for a new article", () => {
    beforeEach(() => open());

    it("sends the fields and tags, and opens the article", () => {
      fill();
      addTag("news");
      addTag("web design");

      const req = send("POST", "/articles");
      expect(req.request.body).toEqual({
        article: { ...values, tagList: ["news", "web design"] },
      });
      req.flush({ article: { ...values, slug: "a-slug" } });

      expect(navigate).toHaveBeenCalledOnceWith(["/article/", "a-slug"]);
    });

    it("adds a tag with Enter, and empties the field for the next one", () => {
      addTag("news");
      expect(tags()).toEqual(["news"]);
      expect(tagField().value).toBe("");
    });

    it("ignores an empty tag and one that is there already", () => {
      addTag("news");
      addTag("  ");
      addTag("news");
      expect(tags()).toEqual(["news"]);
    });

    it("removes a tag with its icon", () => {
      addTag("news");
      addTag("python");
      page.querySelector<HTMLElement>(".ion-close-round")!.click();
      fixture.detectChanges();

      expect(tags()).toEqual(["python"]);
      const { request } = send("POST", "/articles");
      expect(request.body.article.tagList).toEqual(["python"]);
    });

    it("includes a tag that was typed without Enter", () => {
      type(tagField(), "news");
      const { request } = send("POST", "/articles");
      expect(request.body.article.tagList).toEqual(["news"]);
    });

    it("shows the errors, and keeps the fields for another try", () => {
      fill();
      addTag("news");
      send("POST", "/articles").flush(
        { errors: { title: ["can't be blank"] } },
        { status: 422, statusText: "Unprocessable Entity" },
      );
      fixture.detectChanges();

      const messages = page.querySelector<HTMLElement>(".error-messages")!;
      expect(messages.innerText.trim()).toBe("title can't be blank");
      expect(navigate).not.toHaveBeenCalled();
      expect(send("POST", "/articles").request.body).toEqual({
        article: { ...values, tagList: ["news"] },
      });
    });
  });

  describe("for an article that exists", () => {
    const ann = { username: "ann", token: "ann-token" };

    function load(author: string) {
      open("a-slug");
      const article = {
        ...values,
        slug: "a-slug",
        tagList: ["news"],
        author: { username: author },
      };
      http.expectOne("/articles/a-slug").flush({ article });
      http.expectOne("/user").flush({ user: ann });
      fixture.detectChanges();
    }

    it("shows the article, and sends the changes to its address", () => {
      load("ann");
      expect(field("title").value).toBe("A title");
      expect(field("description").value).toBe("About");
      expect(field("body").value).toBe("Text");
      expect(tags()).toEqual(["news"]);

      type(field("title"), "New title");
      addTag("python");
      const req = send("PUT", "/articles/a-slug");
      expect(req.request.body.article).toEqual(
        jasmine.objectContaining({
          ...values,
          title: "New title",
          tagList: ["news", "python"],
        }),
      );
      req.flush({ article: { ...values, slug: "a-slug" } });

      expect(navigate).toHaveBeenCalledOnceWith(["/article/", "a-slug"]);
    });

    it("opens the home page when someone else wrote the article", () => {
      load("bob");
      expect(navigate).toHaveBeenCalledOnceWith(["/"]);
      expect(field("title").value).toBe("");
    });
  });
});
