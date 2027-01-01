import {
  HttpClientTestingModule,
  HttpTestingController,
} from "@angular/common/http/testing";
import { ComponentFixture, TestBed } from "@angular/core/testing";
import { NavigationEnd, Router } from "@angular/router";
import { filter, firstValueFrom } from "rxjs";
import { AppComponent } from "../../../../app.component";
import { AppModule } from "../../../../app.module";
import { UserService } from "../../../../core/services/user.service";

describe("Signing in from the article page", () => {
  const ann = { username: "ann", bio: "", image: null };
  const article = {
    slug: "a-slug",
    title: "A title",
    body: "Some text",
    tagList: [],
    author: { username: "bob", image: null, following: false },
  };
  let fixture: ComponentFixture<AppComponent>;

  // Opens the whole app, because the header is part of the page.
  async function openArticle(): Promise<void> {
    fixture = TestBed.createComponent(AppComponent);
    await TestBed.inject(Router).navigateByUrl("/article/a-slug");
    fixture.detectChanges();
    const http = TestBed.inject(HttpTestingController);
    http.expectOne("/api/articles/a-slug").flush({ article });
    http.expectOne("/api/articles/a-slug/comments").flush({ comments: [] });
    fixture.detectChanges();
  }

  const findAll = (selector: string): HTMLElement[] =>
    Array.from(fixture.nativeElement.querySelectorAll(selector));

  beforeEach(() => {
    localStorage.clear();
    TestBed.configureTestingModule({
      imports: [AppModule, HttpClientTestingModule],
    });
  });

  afterEach(() => localStorage.clear());

  it("has one link to the sign-in page, in the header", async () => {
    await openArticle();

    expect(findAll('a[href="/login"]').length).toBe(1);
    expect(findAll('nav.navbar a[href="/login"]').length).toBe(1);
  });

  it("offers to sign in or sign up below the article", async () => {
    await openArticle();

    expect(findAll(".article-page")[0].innerText).toMatch(
      /Sign in\s+or\s+sign up\s+to add comments on this article\./,
    );
    expect(findAll('.article-page a[href="/register"]').length).toBe(1);
    expect(findAll(".comment-form").length).toBe(0);
  });

  it("opens the sign-in page from a button that the keyboard reaches", async () => {
    await openArticle();
    const router = TestBed.inject(Router);
    const navigated = firstValueFrom(
      router.events.pipe(filter((event) => event instanceof NavigationEnd)),
    );

    const [button] = findAll(".article-page button.link-button");
    button.focus();
    expect(document.activeElement).toBe(button);
    button.click();
    await navigated;

    expect(router.url).toBe("/login");
  });

  it("shows the comment form instead to a signed-in reader", async () => {
    TestBed.inject(UserService).setAuth({
      ...ann,
      email: "ann@example.com",
      token: "a-token",
    });
    await openArticle();

    expect(findAll(".comment-form").length).toBe(1);
    expect(findAll(".link-button").length).toBe(0);
  });
});
