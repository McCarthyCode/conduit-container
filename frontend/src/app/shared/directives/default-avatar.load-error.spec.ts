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
  image: string | null = null;
}

// Uses real load events, because the browser decides when a picture has failed.
describe("DefaultAvatarDirective when a picture can't be loaded", () => {
  const picture =
    "data:image/gif;base64,R0lGODlhAQABAAAAACH5BAEKAAEALAAAAAABAAEAAAICTAEAOw==";
  const broken = "data:image/png;base64,broken";
  const alsoBroken = "data:image/png;base64,alsobroken";

  let fixture: ComponentFixture<HostComponent>;
  let img: HTMLImageElement;

  beforeEach(() => {
    fixture = TestBed.createComponent(HostComponent);
    img = fixture.nativeElement.querySelector("img");
  });

  /** Sets the user's picture and waits until it has loaded or failed. */
  async function show(image: string | null): Promise<string> {
    const result = new Promise<string>((resolve) => {
      img.onload = () => resolve("load");
      img.onerror = () => resolve("error");
    });
    fixture.componentInstance.image = image;
    fixture.detectChanges();
    const event = await result;
    fixture.detectChanges();
    return event;
  }

  function expectDefaultInPlaceOfPicture(): void {
    expect(getComputedStyle(img).content).toContain(DEFAULT_AVATAR_URL);
  }

  function expectNoReplacement(): void {
    expect(img.style.content).toBe("");
  }

  it("keeps the picture's address and shows the default avatar", async () => {
    expect(await show(broken)).toBe("error");
    expect(img.getAttribute("src")).toBe(broken);
    expectDefaultInPlaceOfPicture();
  });

  it("leaves a picture that loads alone", async () => {
    expect(await show(picture)).toBe("load");
    expect(img.getAttribute("src")).toBe(picture);
    expectNoReplacement();
  });

  it("shows the next picture after one that failed", async () => {
    await show(broken);
    expect(await show(picture)).toBe("load");
    expect(img.getAttribute("src")).toBe(picture);
    expectNoReplacement();
  });

  it("shows the default avatar again when the next picture fails too", async () => {
    await show(broken);
    expect(await show(alsoBroken)).toBe("error");
    expect(img.getAttribute("src")).toBe(alsoBroken);
    expectDefaultInPlaceOfPicture();
  });

  it("uses the default avatar's address once the picture is removed", async () => {
    await show(broken);
    await show(null);
    expect(img.getAttribute("src")).toBe(DEFAULT_AVATAR_URL);
    expectNoReplacement();
  });

  it("doesn't reload a default avatar that fails", () => {
    fixture.detectChanges();
    const changes = new MutationObserver(() => {});
    changes.observe(img, { attributeFilter: ["src"] });

    for (let i = 0; i < 3; i++) {
      img.dispatchEvent(new Event("error"));
      fixture.detectChanges();
    }

    expect(changes.takeRecords()).toEqual([]);
    expect(img.getAttribute("src")).toBe(DEFAULT_AVATAR_URL);
  });
});
