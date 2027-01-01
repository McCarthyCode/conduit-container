import {
  HttpClientTestingModule,
  HttpTestingController,
  TestRequest,
} from "@angular/common/http/testing";
import { TestBed } from "@angular/core/testing";
import { RouterTestingHarness } from "@angular/router/testing";
import { AppModule } from "./app.module";
import { UserService } from "./core/services/user.service";

const user = {
  email: "ann@example.com",
  token: "ann-token",
  username: "ann",
  bio: "",
  image: null,
};
const article = {
  slug: "a-slug",
  title: "Title",
  description: "About",
  body: "Text",
  tagList: [],
  createdAt: "2026-01-01T00:00:00Z",
  updatedAt: "2026-01-01T00:00:00Z",
  favorited: false,
  favoritesCount: 0,
  author: user,
};

// What each page loads before its form shows, and what the form then sends.
const forms = [
  { name: "sign-in", page: "/login", sends: "POST /api/users/login" },
  { name: "sign-up", page: "/register", sends: "POST /api/users" },
  {
    name: "settings",
    page: "/settings",
    signedIn: true,
    sends: "PUT /api/user",
  },
  {
    name: "new article",
    page: "/editor",
    signedIn: true,
    sends: "POST /api/articles",
  },
  {
    name: "edit article",
    page: "/editor/a-slug",
    signedIn: true,
    loads: { "/api/articles/a-slug": { article }, "/api/user": { user } },
    sends: "PUT /api/articles/a-slug",
  },
  {
    name: "comment",
    page: "/article/a-slug",
    signedIn: true,
    loads: {
      "/api/articles/a-slug": { article },
      "/api/articles/a-slug/comments": { comments: [] },
    },
    sends: "POST /api/articles/a-slug/comments",
  },
];

const failures = [
  {
    failure: "the network fails",
    fail: (req: TestRequest) => req.error(new ProgressEvent("error")),
    message: "Unable to connect",
  },
  {
    failure: "the server answers with an HTML page",
    fail: (req: TestRequest) =>
      req.flush("<h1>Server Error (500)</h1>", {
        status: 500,
        statusText: "Internal Server Error",
      }),
    message: "Something went wrong",
  },
];

describe("Forms without an answer from the API", () => {
  beforeEach(() => {
    localStorage.clear();
    TestBed.configureTestingModule({
      imports: [AppModule, HttpClientTestingModule],
    });
  });

  afterEach(() => localStorage.clear());

  for (const { name, page, signedIn, loads, sends } of forms) {
    for (const { failure, fail, message } of failures) {
      it(`${name}: shows an error when ${failure}, and can be sent again`, async () => {
        const http = TestBed.inject(HttpTestingController);
        const expectRequest = (request: string) =>
          http.expectOne(({ method, url }) => `${method} ${url}` === request);

        if (signedIn) {
          TestBed.inject(UserService).setAuth(user);
        }
        const harness = await RouterTestingHarness.create(page);
        for (const [url, body] of Object.entries(loads ?? {})) {
          expectRequest(`GET ${url}`).flush(body);
        }
        harness.detectChanges();

        const element = harness.routeNativeElement!;
        const messages = () =>
          element.querySelector(".error-messages")?.textContent;
        const send = () => {
          element.querySelector<HTMLElement>("form .btn-primary")!.click();
          harness.detectChanges();
          return expectRequest(sends);
        };

        // The sign-in and sign-up forms can't be sent empty.
        element.querySelectorAll("input").forEach((input) => {
          input.value = "text";
          input.dispatchEvent(new Event("input"));
        });
        harness.detectChanges();

        const request = send();
        expect(messages() ?? "").not.toContain(message);
        fail(request);
        harness.detectChanges();

        expect(messages()).toContain(message);
        expect(element.querySelector("fieldset")!.disabled).toBeFalse();
        send();
      });
    }
  }
});
