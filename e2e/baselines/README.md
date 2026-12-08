# Visual baselines

The reference images for the `@visual` tests in `e2e/tests/`.

They are made on the GitHub Linux runner by the **update visual baselines**
workflow (`.github/workflows/update-baselines.yml`), which opens a PR with them,
and `tests.yml` compares against them on the same kind of runner.

Do not add images made on another OS: fonts and anti-aliasing differ, so they
fail on CI when nothing has changed. To try the visual tests on your own machine:

```bash
npm run test:ui:visual:local:update   # make baselines outside git
npm run test:ui:visual:local          # compare against them
```

## Updating them

1. GitHub → Actions → **update visual baselines** → Run workflow, on the branch whose UI changed.
2. It opens a PR against that branch with the new images. Look at each one in "Files changed"; for an image that already existed, GitHub offers a swipe view of old against new.
3. Merge it.

Things that are not obvious:

- The workflow can only be run once its file is on the repository's default branch.
- It runs on branches of the repository it is started in. For a pull request from a fork, run it in the fork, on the fork's branch, and merge the PR it opens there.
- The repository setting "Allow GitHub Actions to create and approve pull requests" (Settings → Actions → General) must be on. Without it the run still pushes the images to a `visual-baselines/<branch>` branch, and fails at opening the PR; open that PR by hand.
- The PR the workflow opens does not start `tests` by itself. Run `tests` by hand on its branch if you want it checked before merging.
- A PR that was opened before the baselines it needs reached its base branch stays red, and "Re-run jobs" does not help: a re-run tests the same merge as the first run did. Update the PR's branch from its base (or push to it) to get a new run.

When a visual test fails on CI, the `playwright-report` artifact of the run has the expected and actual images and a slider between them: download it and open it with `npx playwright show-report <folder>`.
