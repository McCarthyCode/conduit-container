import { Component, DestroyRef, inject, OnInit } from "@angular/core";
import {
  ActivatedRoute,
  NavigationSkipped,
  Router,
  RouterLink,
} from "@angular/router";
import { TagsService } from "../../services/tags.service";
import { ArticleListConfig } from "../../models/article-list-config.model";
import { AsyncPipe, NgClass, NgForOf } from "@angular/common";
import { ArticleListComponent } from "../../components/article-list.component";
import { combineLatest } from "rxjs";
import {
  distinctUntilChanged,
  filter,
  map,
  startWith,
  tap,
} from "rxjs/operators";
import { UserService } from "../../../../core/services/user.service";
import { RxLet } from "@rx-angular/template/let";
import { IfAuthenticatedDirective } from "../../../../shared/directives/if-authenticated.directive";
import { takeUntilDestroyed } from "@angular/core/rxjs-interop";

@Component({
  selector: "app-home-page",
  templateUrl: "./home.component.html",
  styleUrls: ["./home.component.css"],
  imports: [
    NgClass,
    ArticleListComponent,
    AsyncPipe,
    RouterLink,
    RxLet,
    NgForOf,
    IfAuthenticatedDirective,
  ],
  standalone: true,
})
export default class HomeComponent implements OnInit {
  listConfig: ArticleListConfig = {
    type: "all",
    filters: {},
  };
  tags$ = inject(TagsService)
    .getAll()
    .pipe(tap(() => (this.tagsLoaded = true)));
  tagsLoaded = false;
  destroyRef = inject(DestroyRef);

  constructor(
    private readonly route: ActivatedRoute,
    private readonly router: Router,
    private readonly userService: UserService,
  ) {}

  ngOnInit(): void {
    // The router skips a link to the address that is already open. Following
    // one still has to reload the list.
    const sameAddress = this.router.events.pipe(
      filter((event) => event instanceof NavigationSkipped),
      startWith(null),
    );

    combineLatest([
      this.route.paramMap,
      this.route.queryParamMap,
      // While connecting the state changes with every try. Don't reload then.
      this.userService.authState.pipe(
        map((state) => (state === "loading" ? "unavailable" : state)),
        distinctUntilChanged(),
      ),
      sameAddress,
    ])
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe(([params, query, authState]) => {
        const tag = params.get("tag");
        const following = !tag && query.get("feed") === "following";

        if (following && authState === "unauthenticated") {
          // Replace the address, or Back would lead straight here again.
          void this.router.navigate(["/login"], { replaceUrl: true });
          return;
        }

        this.listConfig = {
          type: following ? "feed" : "all",
          page: pageNumber(query.get("page")),
          filters: tag ? { tag } : {},
        };
      });
  }
}

/** Anything that isn't a page number opens the first page. */
function pageNumber(value: string | null): number {
  const page = /^\d+$/.test(value ?? "") ? Number(value) : 1;

  return page > 0 && Number.isSafeInteger(page) ? page : 1;
}
