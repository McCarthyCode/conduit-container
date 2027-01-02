import { HttpClientTestingModule } from "@angular/common/http/testing";
import { Component } from "@angular/core";
import { ComponentFixture, TestBed } from "@angular/core/testing";
import { UserService } from "../../core/services/user.service";
import { IfAuthenticatedDirective } from "./if-authenticated.directive";

@Component({
  template: `
    <p *ifAuthenticated="true">signed in</p>
    <p *ifAuthenticated="false">signed out</p>
  `,
  imports: [IfAuthenticatedDirective],
  standalone: true,
})
class HostComponent {}

describe("IfAuthenticatedDirective", () => {
  const ann = {
    email: "ann@example.com",
    token: "ann-token",
    username: "ann",
    bio: "",
    image: null,
  };
  let fixture: ComponentFixture<HostComponent>;
  let userService: UserService;

  beforeEach(() => {
    localStorage.clear();
    TestBed.configureTestingModule({ imports: [HttpClientTestingModule] });
    userService = TestBed.inject(UserService);
    fixture = TestBed.createComponent(HostComponent);
  });

  afterEach(() => localStorage.clear());

  function shown(): string[] {
    fixture.detectChanges();
    const found = fixture.nativeElement.querySelectorAll("p");
    return Array.from<HTMLElement>(found).map((el) => el.textContent!);
  }

  it("shows each part only to the readers it is for", () => {
    expect(shown()).toEqual(["signed out"]);
  });

  it("follows a sign-in and a sign-out while the page is open", () => {
    shown();
    userService.setAuth(ann);
    expect(shown()).toEqual(["signed in"]);

    userService.purgeAuth();
    expect(shown()).toEqual(["signed out"]);
  });

  it("keeps the same element when the user's details change", () => {
    userService.setAuth(ann);
    shown();
    const element = fixture.nativeElement.querySelector("p");

    userService.setAuth({ ...ann, bio: "Hi" });

    expect(shown()).toEqual(["signed in"]);
    expect(fixture.nativeElement.querySelector("p")).toBe(element);
  });
});
