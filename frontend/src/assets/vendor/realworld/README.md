# RealWorld assets

Unmodified copies of files from [realworld-apps/realworld](https://github.com/realworld-apps/realworld), at commit `4248dbe042138a357578c15a655a38c12abba353`:

| File                 | Source path                       |
| -------------------- | --------------------------------- |
| `styles.css`         | `assets/theme/styles.css`         |
| `default-avatar.svg` | `assets/media/default-avatar.svg` |
| `LICENSE`            | `LICENSE` (MIT)                   |

Don't edit these files. Local style rules go in `src/styles.css`, which is loaded last.

Keep the filename `default-avatar.svg`: RealWorld's end-to-end tests look for it.

## Updating

1. Pick a commit of `realworld-apps/realworld` and copy the three files from the source paths above.
2. Update the commit in this file.
3. Check that the theme still covers every class used in the templates, and that `angular.json` still loads each font weight and style the theme uses.
4. Build the frontend and look at each page.
