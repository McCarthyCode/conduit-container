import { Component, DestroyRef, inject, OnInit } from "@angular/core";
import { FormControl, FormGroup, ReactiveFormsModule } from "@angular/forms";
import { Router } from "@angular/router";
import { User } from "../../core/models/user.model";
import { UserService } from "../../core/services/user.service";
import { ListErrorsComponent } from "../../shared/components/list-errors.component";
import { Errors } from "../../core/models/errors.model";
import { takeUntilDestroyed } from "@angular/core/rxjs-interop";
import { take } from "rxjs/operators";

interface SettingsForm {
  image: FormControl<string | null>;
  username: FormControl<string>;
  bio: FormControl<string>;
  email: FormControl<string>;
  password: FormControl<string>;
}

@Component({
  selector: "app-settings-page",
  templateUrl: "./settings.component.html",
  imports: [ListErrorsComponent, ReactiveFormsModule],
  standalone: true,
})
export default class SettingsComponent implements OnInit {
  user!: User;
  settingsForm = new FormGroup<SettingsForm>({
    image: new FormControl<string | null>("", { nonNullable: true }),
    username: new FormControl("", { nonNullable: true }),
    bio: new FormControl("", { nonNullable: true }),
    email: new FormControl("", { nonNullable: true }),
    password: new FormControl("", { nonNullable: true }),
  });
  errors: Errors | null = null;
  isSubmitting = false;
  destroyRef = inject(DestroyRef);

  constructor(
    private readonly router: Router,
    private readonly userService: UserService,
  ) {}

  ngOnInit(): void {
    this.userService.currentUser.pipe(take(1)).subscribe((user) => {
      // The API can leave out the bio and image.
      this.settingsForm.patchValue({
        image: user?.image ?? "",
        username: user?.username ?? "",
        bio: user?.bio ?? "",
        email: user?.email ?? "",
      });
    });
  }

  logout(): void {
    this.userService.logout();
  }

  submitForm() {
    this.isSubmitting = true;

    this.userService
      .update(this.changedValues())
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: ({ user }) =>
          void this.router.navigate(["/profile/", user.username]),
        error: (err) => {
          this.errors = err;
          this.isSubmitting = false;
        },
      });
  }

  /**
   * The fields the user edited, so that saving never overwrites a detail the
   * form couldn't show. An empty password means it stays the same.
   */
  private changedValues(): Partial<User> {
    return Object.fromEntries(
      Object.entries(this.settingsForm.controls)
        .filter(([name, { dirty, value }]) =>
          name === "password" ? value !== "" : dirty,
        )
        .map(([name, { value }]) => [name, value]),
    );
  }
}
