import { HTTP_INTERCEPTORS } from "@angular/common/http";
import {
  HttpClientTestingModule,
  HttpTestingController,
  TestRequest,
} from "@angular/common/http/testing";
import { ComponentFixture, TestBed } from "@angular/core/testing";
import { provideRouter, Router } from "@angular/router";
import { ErrorInterceptor } from "../../core/interceptors/error.interceptor";
import { User } from "../../core/models/user.model";
import { UserService } from "../../core/services/user.service";
import SettingsComponent from "./settings.component";

describe("Settings form", () => {
  const ann: User = {
    email: "ann@example.com",
    token: "ann-token",
    username: "ann",
    bio: "Hi",
    image: "https://example.com/a.png",
  };
  let fixture: ComponentFixture<SettingsComponent>;
  let http: HttpTestingController;
  let navigate: jasmine.Spy;
  let page: HTMLElement;

  beforeEach(() => {
    localStorage.clear();
    TestBed.configureTestingModule({
      imports: [HttpClientTestingModule],
      providers: [
        { provide: HTTP_INTERCEPTORS, useClass: ErrorInterceptor, multi: true },
        provideRouter([]),
      ],
    });
    http = TestBed.inject(HttpTestingController);
    navigate = spyOn(TestBed.inject(Router), "navigate");
  });

  afterEach(() => {
    http.verify();
    localStorage.clear();
  });

  function open(user: User) {
    TestBed.inject(UserService).setAuth(user);
    fixture = TestBed.createComponent(SettingsComponent);
    page = fixture.nativeElement;
    fixture.detectChanges();
  }

  const field = (name: string) =>
    page.querySelector<HTMLInputElement>(`[name=${name}]`)!;
  const shown = () =>
    ["image", "username", "bio", "email", "password"].map(
      (name) => field(name).value,
    );

  function fill(values: { [name: string]: string }) {
    for (const [name, value] of Object.entries(values)) {
      field(name).value = value;
      field(name).dispatchEvent(new Event("input"));
    }
  }

  function send(): TestRequest {
    page.querySelector<HTMLButtonElement>("form button")!.click();
    fixture.detectChanges();
    return http.expectOne({ method: "PUT", url: "/user" });
  }

  it("shows the user's details, and no password", () => {
    open(ann);
    expect(shown()).toEqual([ann.image!, "ann", "Hi", ann.email, ""]);
  });

  it("shows empty fields for details the API sends as null", () => {
    open({ ...ann, bio: null as unknown as string, image: null });
    expect(shown()).toEqual(["", "ann", "", ann.email, ""]);
  });

  for (const changes of [
    { bio: "New" },
    { image: "" },
    { username: "anna", email: "anna@example.com" },
    { password: "new-password" },
  ] as { [name: string]: string }[]) {
    it(`sends only what changed: ${JSON.stringify(changes)}`, () => {
      open(ann);
      fill(changes);
      expect(send().request.body).toEqual({ user: changes });
    });
  }

  it("doesn't send a password that was typed and removed again", () => {
    open(ann);
    fill({ password: "new-password" });
    fill({ password: "", bio: "New" });
    expect(send().request.body).toEqual({ user: { bio: "New" } });
  });

  it("opens the profile under its new name after saving", () => {
    open(ann);
    fill({ username: "anna" });
    send().flush({ user: { ...ann, username: "anna" } });

    expect(navigate).toHaveBeenCalledOnceWith(["/profile/", "anna"]);
  });

  it("shows the errors, and keeps the fields for another try", () => {
    open(ann);
    fill({ username: "bob" });
    send().flush(
      { errors: { username: ["has already been taken"] } },
      { status: 409, statusText: "Conflict" },
    );
    fixture.detectChanges();

    const messages = page.querySelector<HTMLElement>(".error-messages")!;
    expect(messages.innerText.trim()).toBe("username has already been taken");
    expect(navigate).not.toHaveBeenCalled();
    expect(send().request.body).toEqual({ user: { username: "bob" } });
  });

  it("signs out with the button below the form", () => {
    open(ann);
    page.querySelector<HTMLButtonElement>(".btn-outline-danger")!.click();

    expect(localStorage.getItem("jwtToken")).toBeNull();
    expect(navigate).toHaveBeenCalledOnceWith(["/"]);
  });
});
