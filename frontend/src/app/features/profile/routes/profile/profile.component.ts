import { Component, DestroyRef, inject, OnInit } from "@angular/core";
import {
  ActivatedRoute,
  RouterLink,
  RouterLinkActive,
  RouterOutlet,
} from "@angular/router";
import { catchError, switchMap } from "rxjs/operators";
import { combineLatest, EMPTY } from "rxjs";
import { UserService } from "../../../../core/services/user.service";
import { Profile } from "../../models/profile.model";
import { ProfileService } from "../../services/profile.service";
import { AsyncPipe, NgIf } from "@angular/common";
import { takeUntilDestroyed } from "@angular/core/rxjs-interop";
import { FollowButtonComponent } from "../../components/follow-button.component";
import { loadErrorMessage } from "../../../../shared/load-error-message";
import { DefaultAvatarDirective } from "../../../../shared/directives/default-avatar.directive";

@Component({
  selector: "app-profile-page",
  templateUrl: "./profile.component.html",
  imports: [
    FollowButtonComponent,
    NgIf,
    RouterLink,
    AsyncPipe,
    RouterLinkActive,
    RouterOutlet,
    FollowButtonComponent,
    DefaultAvatarDirective,
  ],
  standalone: true,
})
export class ProfileComponent implements OnInit {
  profile: Profile | null = null;
  loadError: string | null = null;
  isUser: boolean = false;
  destroyRef = inject(DestroyRef);

  constructor(
    private readonly route: ActivatedRoute,
    private readonly userService: UserService,
    private readonly profileService: ProfileService,
  ) {}

  ngOnInit() {
    // The router keeps this component when the header's profile link is clicked
    // on another profile, so load again whenever the username changes.
    this.route.params
      .pipe(
        switchMap(({ username }) => {
          this.profile = null;
          this.loadError = null;

          return combineLatest([
            this.profileService.get(username),
            this.userService.currentUser,
          ]).pipe(
            catchError((err) => {
              this.loadError = loadErrorMessage("profile", err);
              return EMPTY;
            }),
          );
        }),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe(([profile, user]) => {
        this.profile = profile;
        this.isUser = profile.username === user?.username;
      });
  }

  onToggleFollowing(profile: Profile) {
    this.profile = profile;
  }
}
