import { ChangeDetectionStrategy, Component, Input } from "@angular/core";
import { Article } from "../models/article.model";
import { RouterLink } from "@angular/router";
import { DatePipe } from "@angular/common";
import { DefaultAvatarDirective } from "../../../shared/directives/default-avatar.directive";

@Component({
  selector: "app-article-meta",
  template: `
    <div class="article-meta">
      <a [routerLink]="['/profile', article.author.username]">
        <img [defaultAvatar]="article.author.image" />
      </a>

      <div class="info">
        <a class="author" [routerLink]="['/profile', article.author.username]">
          {{ article.author.username }}
        </a>
        <span class="date">
          {{ article.createdAt | date: "longDate" }}
        </span>
      </div>

      <ng-content></ng-content>
    </div>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink, DatePipe, DefaultAvatarDirective],
  standalone: true,
})
export class ArticleMetaComponent {
  @Input() article!: Article;
}
