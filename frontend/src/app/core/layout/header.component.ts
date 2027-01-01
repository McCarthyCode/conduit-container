import { Component, inject } from "@angular/core";
import { UserService } from "../services/user.service";
import { RouterLink, RouterLinkActive } from "@angular/router";
import { AsyncPipe } from "@angular/common";
import { IfAuthenticatedDirective } from "../../shared/directives/if-authenticated.directive";
import { DefaultAvatarDirective } from "../../shared/directives/default-avatar.directive";

@Component({
  selector: "app-layout-header",
  templateUrl: "./header.component.html",
  imports: [
    RouterLinkActive,
    RouterLink,
    AsyncPipe,
    IfAuthenticatedDirective,
    DefaultAvatarDirective,
  ],
  standalone: true,
})
export class HeaderComponent {
  private readonly userService = inject(UserService);
  currentUser$ = this.userService.currentUser;
  isConnecting$ = this.userService.isConnecting;

  reconnect(): void {
    this.userService.reconnect();
  }
}
