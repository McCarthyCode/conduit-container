import { Component } from "@angular/core";
import { ComponentFixture, TestBed } from "@angular/core/testing";
import {
  DEFAULT_AVATAR_URL,
  DefaultAvatarDirective,
} from "./default-avatar.directive";

@Component({
  template: `<img [defaultAvatar]="image" />`,
  imports: [DefaultAvatarDirective],
  standalone: true,
})
class HostComponent {
  image: string | null | undefined;
}

describe("DefaultAvatarDirective", () => {
  // An address that loads without a server.
  const picture =
    "data:image/gif;base64,R0lGODlhAQABAAAAACH5BAEKAAEALAAAAAABAAEAAAICTAEAOw==";
  let fixture: ComponentFixture<HostComponent>;

  beforeEach(() => (fixture = TestBed.createComponent(HostComponent)));

  function show(image: string | null | undefined): string | null {
    fixture.componentInstance.image = image;
    fixture.detectChanges();
    return fixture.nativeElement.querySelector("img").getAttribute("src");
  }

  it("shows the user's picture", () => {
    expect(show(picture)).toBe(picture);
  });

  for (const image of [null, undefined, ""]) {
    it(`shows the default avatar for ${JSON.stringify(image)}`, () => {
      expect(show(image)).toBe(DEFAULT_AVATAR_URL);
    });
  }

  it("follows the user's changes", () => {
    show(null);
    expect(show(picture)).toBe(picture);
    expect(show(null)).toBe(DEFAULT_AVATAR_URL);
  });
});
