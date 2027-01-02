import { inject, NgModule } from "@angular/core";
import { PreloadAllModules, Router, RouterModule, Routes } from "@angular/router";
import { UserService } from "./core/services/user.service";
import { map } from "rxjs/operators";
import { ProfileComponent } from "./features/profile/routes/profile/profile.component";

/**
 * Opens the sign-in page instead, rather than leaving the page blank. Waits
 * while the app is connecting, because the user may turn out to be signed in.
 */
const requireSignIn = () => {
  const signInPage = inject(Router).createUrlTree(["/login"]);

  return inject(UserService).confirmedAuth.pipe(
    map((isAuth) => isAuth || signInPage),
  );
};

const routes: Routes = [
  {
    path: "",
    loadComponent: () =>
      import("./features/article/routes/home/home.component"),
  },
  {
    path: "tag/:tag",
    loadComponent: () =>
      import("./features/article/routes/home/home.component"),
  },
  {
    path: "login",
    loadComponent: () => import("./core/auth/auth.component"),
    canActivate: [
      () => inject(UserService).isAuthenticated.pipe(map((isAuth) => !isAuth)),
    ],
  },
  {
    path: "register",
    loadComponent: () => import("./core/auth/auth.component"),
    canActivate: [
      () => inject(UserService).isAuthenticated.pipe(map((isAuth) => !isAuth)),
    ],
  },
  {
    path: "settings",
    loadComponent: () => import("./features/settings/settings.component"),
    canActivate: [requireSignIn],
  },
  {
    path: "profile",
    children: [
      {
        path: ":username",
        component: ProfileComponent,
        children: [
          {
            path: "",
            loadComponent: () =>
              import(
                "./features/profile/components/profile-articles.component"
              ),
          },
          {
            path: "favorites",
            loadComponent: () =>
              import(
                "./features/profile/components/profile-favorites.component"
              ),
          },
        ],
      },
    ],
  },
  {
    path: "editor",
    children: [
      {
        path: "",
        loadComponent: () =>
          import("./features/article/routes/editor/editor.component"),
        canActivate: [requireSignIn],
      },
      {
        path: ":slug",
        loadComponent: () =>
          import("./features/article/routes/editor/editor.component"),
        canActivate: [requireSignIn],
      },
    ],
  },
  {
    path: "article/:slug",
    loadComponent: () =>
      import("./features/article/routes/article/article.component"),
  },
];

@NgModule({
  imports: [
    RouterModule.forRoot(routes, {
      preloadingStrategy: PreloadAllModules,
    }),
  ],
  exports: [RouterModule],
})
export class AppRoutingModule {}
