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
