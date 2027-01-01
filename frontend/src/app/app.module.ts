import { APP_INITIALIZER, NgModule } from "@angular/core";
import { BrowserModule } from "@angular/platform-browser";

import { AppComponent } from "./app.component";
import { AppRoutingModule } from "./app-routing.module";
import { FooterComponent } from "./core/layout/footer.component";
import { HeaderComponent } from "./core/layout/header.component";
import { JwtService } from "./core/services/jwt.service";
import { UserService } from "./core/services/user.service";
import { exposeDebugInterface } from "./core/debug/debug-interface";
import { filter, race, take, timer } from "rxjs";
import { HTTP_INTERCEPTORS, HttpClientModule } from "@angular/common/http";
import { TokenInterceptor } from "./core/interceptors/token.interceptor";
import { ErrorInterceptor } from "./core/interceptors/error.interceptor";
import { SessionInterceptor } from "./core/interceptors/session.interceptor";
import { ApiInterceptor } from "./core/interceptors/api.interceptor";

/** How long the page may stay blank while the API says who is signed in. */
const MAX_WAIT = 3000;

export function initAuth(jwtService: JwtService, userService: UserService) {
  return () => {
    if (!jwtService.getToken()) {
      return;
    }

    userService.restoreSession();

    // After that, or a failure, the app starts and shows that it's connecting.
    return race(
      userService.authState.pipe(filter((state) => state !== "loading")),
      timer(MAX_WAIT),
    ).pipe(take(1));
  };
}

@NgModule({
  declarations: [AppComponent],
  imports: [
    BrowserModule,
    FooterComponent,
    HeaderComponent,
    AppRoutingModule,
    HttpClientModule,
  ],
  providers: [
    // Before initAuth, so that it's there while the user loads.
    {
      provide: APP_INITIALIZER,
      useFactory: exposeDebugInterface,
      deps: [JwtService, UserService],
      multi: true,
    },
    {
      provide: APP_INITIALIZER,
      useFactory: initAuth,
      deps: [JwtService, UserService],
      multi: true,
    },
    { provide: HTTP_INTERCEPTORS, useClass: ApiInterceptor, multi: true },
    { provide: HTTP_INTERCEPTORS, useClass: TokenInterceptor, multi: true },
    { provide: HTTP_INTERCEPTORS, useClass: ErrorInterceptor, multi: true },
    // After ErrorInterceptor, which hides the status from the ones before it.
    { provide: HTTP_INTERCEPTORS, useClass: SessionInterceptor, multi: true },
  ],
  bootstrap: [AppComponent],
})
export class AppModule {}
