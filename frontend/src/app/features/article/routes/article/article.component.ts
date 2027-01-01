import { Component, DestroyRef, inject, OnInit } from "@angular/core";
import { FormControl, FormsModule, ReactiveFormsModule } from "@angular/forms";
import { ActivatedRoute, Router, RouterLink } from "@angular/router";
import { User } from "../../../../core/models/user.model";
import { Article } from "../../models/article.model";
import { ArticlesService } from "../../services/articles.service";
import { CommentsService } from "../../services/comments.service";
import { UserService } from "../../../../core/services/user.service";
import { ArticleMetaComponent } from "../../components/article-meta.component";
import { AsyncPipe, NgClass, NgForOf, NgIf } from "@angular/common";
import { MarkdownPipe } from "../../../../shared/pipes/markdown.pipe";
import { loadErrorMessage } from "../../../../shared/load-error-message";
import { ListErrorsComponent } from "../../../../shared/components/list-errors.component";
import { ArticleCommentComponent } from "../../components/article-comment.component";
import { catchError } from "rxjs/operators";
import { combineLatest, of } from "rxjs";
import { Comment } from "../../models/comment.model";
import { IfAuthenticatedDirective } from "../../../../shared/directives/if-authenticated.directive";
import { DefaultAvatarDirective } from "../../../../shared/directives/default-avatar.directive";
import { Errors } from "../../../../core/models/errors.model";
import { Profile } from "../../../profile/models/profile.model";
import { takeUntilDestroyed } from "@angular/core/rxjs-interop";
import { FavoriteButtonComponent } from "../../components/favorite-button.component";
import { FollowButtonComponent } from "../../../profile/components/follow-button.component";

@Component({
  selector: "app-article-page",
  templateUrl: "./article.component.html",
  imports: [
    ArticleMetaComponent,
    RouterLink,
    NgClass,
    FollowButtonComponent,
    FavoriteButtonComponent,
    NgForOf,
    MarkdownPipe,
    AsyncPipe,
    ListErrorsComponent,
    FormsModule,
    ArticleCommentComponent,
    ReactiveFormsModule,
    IfAuthenticatedDirective,
    DefaultAvatarDirective,
    NgIf,
  ],
  standalone: true,
})
export default class ArticleComponent implements OnInit {
  article!: Article;
  loadError: string | null = null;
  currentUser!: User | null;
  comments: Comment[] = [];
  commentsFailed = false;
  canModify: boolean = false;

  commentControl = new FormControl<string>("", { nonNullable: true });
  commentFormErrors: Errors | null = null;

  isSubmitting = false;
  isDeleting = false;
  destroyRef = inject(DestroyRef);

  constructor(
    private readonly route: ActivatedRoute,
    private readonly articleService: ArticlesService,
    private readonly commentsService: CommentsService,
    private readonly router: Router,
    private readonly userService: UserService,
  ) {}

  ngOnInit(): void {
    const slug = this.route.snapshot.params["slug"];
    combineLatest([
      this.articleService.get(slug),
      // The article is still worth reading without its comments.
      this.commentsService.getAll(slug).pipe(
        catchError(() => {
          this.commentsFailed = true;
          return of([]);
        }),
      ),
      this.userService.currentUser,
    ])
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: ([article, comments, currentUser]) => {
          this.article = article;
          this.comments = comments;
          this.currentUser = currentUser;
          this.canModify = currentUser?.username === article.author.username;
        },
        error: (err) => (this.loadError = loadErrorMessage("article", err)),
      });
  }

  onToggleFavorite(favorited: boolean): void {
    this.article.favorited = favorited;

    if (favorited) {
      this.article.favoritesCount++;
    } else {
      this.article.favoritesCount--;
    }
  }

  toggleFollowing(profile: Profile): void {
    this.article.author.following = profile.following;
  }

  deleteArticle(): void {
    this.isDeleting = true;

    this.articleService
      .delete(this.article.slug)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe(() => {
        void this.router.navigate(["/"]);
      });
  }

  addComment() {
    this.isSubmitting = true;
    this.commentFormErrors = null;

    this.commentsService
      .add(this.article.slug, this.commentControl.value)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (comment) => {
          this.comments.unshift(comment);
          this.commentControl.reset("");
          this.isSubmitting = false;
        },
        error: (errors) => {
          this.isSubmitting = false;
          this.commentFormErrors = errors;
        },
      });
  }

  deleteComment(comment: Comment): void {
    this.commentsService
      .delete(comment.id, this.article.slug)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: () => {
          this.comments = this.comments.filter((item) => item !== comment);
          this.commentFormErrors = null;
        },
        error: (errors) => {
          // After a double click, the second request fails with a 404.
          if (this.comments.includes(comment)) {
            this.commentFormErrors = errors;
          }
        },
      });
  }
}
