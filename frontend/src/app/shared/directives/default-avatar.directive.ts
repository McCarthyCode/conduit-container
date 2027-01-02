import { Directive, HostBinding, HostListener, Input } from "@angular/core";

export const DEFAULT_AVATAR_URL = "assets/vendor/realworld/default-avatar.svg";

/**
 * Shows a user's avatar, or the bundled default when there is no image. Use it
 * in place of `[src]`:
 *
 *     <img [defaultAvatar]="profile.image" />
 *
 * An image that fails to load keeps its address in `src`, as the RealWorld spec
 * expects. CSS then shows the default in its place.
 */
@Directive({
  selector: "img[defaultAvatar]",
  standalone: true,
})
export class DefaultAvatarDirective {
  @HostBinding("src") src = DEFAULT_AVATAR_URL;

  @HostBinding("style.content") content: string | null = null;

  @Input({ required: true })
  set defaultAvatar(image: string | null | undefined) {
    this.src = image || DEFAULT_AVATAR_URL;
    this.content = null;
  }

  // Changes only the style, never src. So if the default itself fails, the
  // browser doesn't load it again and again.
  @HostListener("error")
  onError(): void {
    this.content = `url("${DEFAULT_AVATAR_URL}")`;
  }
}
