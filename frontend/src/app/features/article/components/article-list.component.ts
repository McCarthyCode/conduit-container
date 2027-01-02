import { Component, DestroyRef, inject, Input } from "@angular/core";
import { ArticlesService } from "../services/articles.service";
import { ArticleListConfig } from "../models/article-list-config.model";
import { Article } from "../models/article.model";
import { ArticlePreviewComponent } from "./article-preview.component";
import { NgClass, NgForOf, NgIf } from "@angular/common";
import { LoadingState } from "../../../core/models/loading-state.model";
import { takeUntilDestroyed } from "@angular/core/rxjs-interop";
import { filter, skip, Subscription } from "rxjs";
import { UserService } from "../../../core/services/user.service";
import { ActivatedRoute, Router, RouterLink } from "@angular/router";

@Component({
  selector: "app-article-list",
  template: `
    @if (loading === LoadingState.LOADING) {
      <div class="article-preview">Loading articles...</div>
    }

    @if (loading === LoadingState.LOADED) {
      @for (article of results; track article.slug) {
        <app-article-preview [article]="article" />
      } @empty {
        @if (query.type === "feed" && totalPages.length === 0) {
          <div class="article-preview empty-feed-message">
            Your feed is empty. Follow some people to see their articles here,
            or read the <a routerLink="/">Global Feed</a>.
          </div>
        } @else {
          <div class="article-preview">No articles are here... yet.</div>
        }
      }

      <nav>
        <ul class="pagination">
          @for (pageNumber of totalPages; track pageNumber) {
            <li
              class="page-item"
              [ngClass]="{ active: pageNumber === currentPage }"
            >
              @if (query.page) {
                <a
                  class="page-link"
                  [routerLink]="[]"
                  [queryParams]="pageParams(pageNumber)"
                  queryParamsHandling="merge"
                  >{{ pageNumber }}</a
                >
              } @else {
                <button class="page-link" (click)="setPageTo(pageNumber)">
                  {{ pageNumber }}
                </button>
              }
            </li>
          }
        </ul>
      </nav>
    }
  `,
  imports: [ArticlePreviewComponent, NgForOf, NgClass, NgIf, RouterLink],
  styles: `
    .page-link {
      cursor: pointer;
    }
  `,
  standalone: true,
})
export class ArticleListComponent {
  query!: ArticleListConfig;
  results: Article[] = [];
  currentPage = 1;
  totalPages: Array<number> = [];
  loading = LoadingState.NOT_LOADED;
  LoadingState = LoadingState;
  destroyRef = inject(DestroyRef);
  private request?: Subscription;

  @Input() limit!: number;
  @Input()
  set config(config: ArticleListConfig) {
    if (config) {
      this.query = config;
      this.currentPage = config.page ?? 1;
      this.runQuery();
    }
  }

  constructor(
    private articlesService: ArticlesService,
    private readonly route: ActivatedRoute,
    private readonly router: Router,
    userService: UserService,
  ) {
    // Once the app has connected, try again if the list couldn't be loaded. One
    // that is there stays, because it was loaded with the user's token.
    userService.isConnecting
      .pipe(
        skip(1),
        filter((connecting) => !connecting && userService.hasUser()),
        takeUntilDestroyed(),
      )
      .subscribe(() => {
        if (this.loading === LoadingState.LOADING) {
          this.runQuery();
        }
      });
  }

  /** The first page has no number in the address. */
  pageParams(pageNumber: number) {
    return { page: pageNumber > 1 ? pageNumber : null };
  }

  setPageTo(pageNumber: number) {
    this.currentPage = pageNumber;
    this.runQuery();
  }

  runQuery() {
    this.loading = LoadingState.LOADING;
    this.results = [];

    // Create limit and offset filter (if necessary)
    if (this.limit) {
      this.query.filters.limit = this.limit;
      this.query.filters.offset = this.limit * (this.currentPage - 1);
    }

    // Drop the previous request, so a late answer can't replace this list.
    this.request?.unsubscribe();
    this.request = this.articlesService
      .query(this.query)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((data) => {
        const lastPage = Math.ceil(data.articlesCount / this.limit);

        if (this.query.page && lastPage && this.query.page > lastPage) {
          // Open the last page. Replace the address, or Back would lead here.
          void this.router.navigate([], {
            relativeTo: this.route,
            queryParams: this.pageParams(lastPage),
            queryParamsHandling: "merge",
            replaceUrl: true,
          });
          return;
        }

        this.loading = LoadingState.LOADED;
        this.results = data.articles;

        // Used from http://www.jstips.co/en/create-range-0...n-easily-using-one-line/
        this.totalPages = Array.from(
          new Array(lastPage),
          (val, index) => index + 1,
        );
      });
  }
}
