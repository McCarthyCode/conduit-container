import { Directive, HostBinding, HostListener, Input } from "@angular/core";

export const DEFAULT_AVATAR_URL = "assets/vendor/realworld/default-avatar.svg";

/**
 * Shows a user's avatar, or the bundled default when there is no image or the
 * image fails to load. Use it in place of `[src]`:
 *
 *     <img [defaultAvatar]="profile.image" />
 */
@Directive({
  selector: "img[defaultAvatar]",
  standalone: true,
})
export class DefaultAvatarDirective {
  @HostBinding("src") src = DEFAULT_AVATAR_URL;

  @Input({ required: true })
  set defaultAvatar(image: string | null | undefined) {
    this.src = image || DEFAULT_AVATAR_URL;
  }

  // If the default itself fails, src doesn't change, so nothing is reloaded.
  @HostListener("error")
  onError(): void {
    this.src = DEFAULT_AVATAR_URL;
  }
}
