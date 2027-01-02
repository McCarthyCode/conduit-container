import { HTTP_INTERCEPTORS } from "@angular/common/http";
import {
  HttpClientTestingModule,
  HttpTestingController,
} from "@angular/common/http/testing";
import { ComponentFixture, TestBed } from "@angular/core/testing";
import { ActivatedRoute, provideRouter, Router } from "@angular/router";
import { ErrorInterceptor } from "../interceptors/error.interceptor";
import AuthComponent from "./auth.component";

describe("Sign-in and sign-up forms", () => {
  const ann = { email: "ann@example.com", password: "a-password" };
  const unprocessable = { status: 422, statusText: "Unprocessable Entity" };
  let fixture: ComponentFixture<AuthComponent>;
  let http: HttpTestingController;
  let navigate: jasmine.Spy;
  let page: HTMLElement;

  function open(path: "login" | "register") {
    TestBed.configureTestingModule({
      imports: [HttpClientTestingModule],
      providers: [
        { provide: HTTP_INTERCEPTORS, useClass: ErrorInterceptor, multi: true },
        provideRouter([]),
        {
          provide: ActivatedRoute,
          useValue: { snapshot: { url: [{ path }] } },
        },
      ],
    });
    http = TestBed.inject(HttpTestingController);
    navigate = spyOn(TestBed.inject(Router), "navigate");
    fixture = TestBed.createComponent(AuthComponent);
    page = fixture.nativeElement;
    fixture.detectChanges();
  }

  beforeEach(() => localStorage.clear());
  afterEach(() => {
    http.verify();
    localStorage.clear();
  });

  const button = () => page.querySelector<HTMLButtonElement>("form button")!;
  const fields = () =>
    Array.from(page.querySelectorAll("input"), (input) => input.name);
  const errors = () =>
    Array.from(page.querySelectorAll<HTMLElement>(".error-messages li"), (el) =>
      el.innerText.trim(),
    );

  function fill(values: { [name: string]: string }) {
    for (const [name, value] of Object.entries(values)) {
      const input = page.querySelector<HTMLInputElement>(`[name=${name}]`)!;
      input.value = value;
      input.dispatchEvent(new Event("input"));
    }
    fixture.detectChanges();
  }

  function send() {
    button().click();
    fixture.detectChanges();
  }

  for (const { path, url, title, values } of [
    { path: "login", url: "/users/login", title: "Sign in", values: ann },
    {
      path: "register",
      url: "/users",
      title: "Sign up",
      values: { username: "ann", ...ann },
    },
  ] as const) {
    describe(title, () => {
      beforeEach(() => open(path));

      it("has the fields it needs", () => {
        expect(page.querySelector("h1")!.textContent).toBe(title);
        expect(button().textContent!.trim()).toBe(title);
        expect(fields()).toEqual(Object.keys(values));
      });

      it("can be sent only when every field is filled in", () => {
        expect(button().disabled).toBeTrue();
        fill(values);
        expect(button().disabled).toBeFalse();

        for (const [name, value] of Object.entries(values)) {
          fill({ [name]: "" });
          expect(button().disabled).withContext(name).toBeTrue();
          fill({ [name]: value });
        }
      });

      it("sends the fields once, and opens the home page", () => {
        fill(values);
        send();
        send();

        const req = http.expectOne({ method: "POST", url });
        expect(req.request.body).toEqual({ user: values });
        expect(navigate).not.toHaveBeenCalled();
        req.flush({ user: { username: "ann", token: "ann-token" } });

        expect(navigate).toHaveBeenCalledOnceWith(["/"]);
      });

      it("shows the errors, and keeps the fields for another try", () => {
        fill(values);
        send();
        http
          .expectOne(url)
          .flush({ errors: { email: ["is invalid"] } }, unprocessable);
        fixture.detectChanges();

        expect(errors()).toEqual(["email is invalid"]);
        expect(navigate).not.toHaveBeenCalled();

        send();
        expect(errors()).toEqual([]);
        const again = http.expectOne(url);
        expect(again.request.body).toEqual({ user: values });
      });
    });
  }
});
