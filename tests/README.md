# Tests

There are four test suites. CI runs them on every pull request to `main` (`.github/workflows/tests.yml`), with the same commands as here.

| Command | What it runs |
| --- | --- |
| `tests/run.sh backend` | The backend's unit tests (Django), in the backend image |
| `tests/run.sh frontend` | The frontend's unit tests (Karma), in headless Chromium |
| `tests/run.sh api` | The RealWorld API suite (Hurl), against the backend image |
| `tests/run.sh browser` | The RealWorld browser suite (Playwright), against both images |

You need Bash, Git and Docker with Compose 2. The first run downloads a few images, of which the one with the browser is the largest at about 1 GB. Each run builds the images from your working copy, starts its own containers with an empty database, and removes them afterwards. No ports are published, so nothing can clash with a running installation.

To run only some tests, add arguments for the test runner:

```bash
tests/run.sh backend conduit.apps.articles
tests/run.sh frontend --include='**/user.service.spec.ts'
tests/run.sh api tags.hurl
tests/run.sh browser health.spec.ts
```

## Settings

All of them are optional environment variables.

| Variable | Default | Use |
| --- | --- | --- |
| `TESTS_PROJECT` | `conduit-tests` | Name of the containers and images. Use different names to run one suite twice at the same time. |
| `BACKEND_IMAGE`, `FRONTEND_IMAGE` | built from the working copy | Test these images instead, such as a published release. The unit tests of the frontend always use the working copy. |
| `REALWORLD_DIR` | `tests/.cache/realworld` | Where the downloaded RealWorld suites are kept |
| `RESULTS_DIR` | `tests/.results` | Where logs and screenshots of failures are saved. CI attaches them to a failed run. |

## The RealWorld suites

They come from [realworld-apps/realworld](https://github.com/realworld-apps/realworld) at the commit named in `run.sh`. They aren't part of this repository, and the script refuses to run a copy that has been changed. To move to another commit, change `SUITE_COMMIT` and `API_FILES` in `run.sh` and the number of tests in `browser/known-failures.json`.

The browser tests have the address of the public demo API, `api.realworld.show`, in their files. They run in a Docker network where that name belongs to a small proxy in front of our frontend image, and which has no route to the internet. So the tests open our app at the demo API's address, but can't reach the demo API itself. `browser/global-setup.ts` checks this before the first test, and then adds the user and articles that the suite expects to find.

## Tests known to fail

`browser/known-failures.json` lists the browser tests that fail today, each with the open issue that covers it. The run succeeds if only those fail. It fails if

- any other test fails or doesn't run,
- the suite doesn't start, or has a different number of tests than the list says, or
- the list names a test that doesn't exist.

Nothing is retried. If a listed test passes, the run still succeeds but shows a warning. **Take the test off the list in the pull request that fixes it.** Until then, nobody would notice if it broke again.

A test that doesn't always fail has the reason under `unreliable`. It gives no warning when it passes.

The API suite and the unit tests have no such list: all of them have to pass.
