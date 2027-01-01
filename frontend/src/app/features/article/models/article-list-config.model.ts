export interface ArticleListConfig {
  type: string;

  /** Set when the address holds the page. The page links then change it. */
  page?: number;

  filters: {
    tag?: string;
    author?: string;
    favorited?: string;
    limit?: number;
    offset?: number;
  };
}
