# End-to-end tests

These tests drive a real VS Code window with [Playwright](https://playwright.dev): they press keys, click, and read what is on screen, the REPL panel included. They cover what the other tests cannot reach, such as whether a keybinding's `when` clause lets a key through.

## Running them

```bash
npm run test:ui                       # the functional tests; no interpreter needed
npm run test:ui:dyalog                # the tests that need a real Dyalog
npm run test:ui:record                # the functional tests, with a captioned video of each in the report
npm run test:ui:report                # open the report of the last run
npm run test:ui:visual:local:update   # make screenshot baselines for this machine, outside git
npm run test:ui:visual:local          # compare against them
```

To run one file or one test, call Playwright directly after `npm run build`:

```bash
npx playwright test --project=functional e2e/tests/repl.spec.ts
npx playwright test --project=functional -g "language bar"
```

The first run downloads VS Code and the extensions the tests need into `.vscode-test/`. Windows open and close on your desktop while the tests run; leave them alone, since a test checks where keyboard focus is.

## The three projects

A test belongs to a project by a tag in its title (`playwright.config.ts`).

| Project | Tag | What it is | Where it runs |
|---|---|---|---|
| `functional` | none | What VS Code does, with no interpreter. The extension is told never to start one, so the result does not depend on whether Dyalog is installed. | Anywhere, and on CI |
| `dyalog` | `@dyalog` | The same with a real interpreter: connecting, Link, breakpoints. Fails if no Dyalog is found. | Where Dyalog is installed; not on CI |
| `visual` | `@visual` | Screenshots of the extension's own UI, compared with the images in `baselines/`. | CI; locally only against local baselines |

## What is here

| Path | Purpose |
|---|---|
| `tests/` | The tests, one file per area |
| `helpers/vscode.ts` | The `vscode` fixture: starts VS Code for a test, and the `VSCode` class the test drives it with |
| `global-setup.ts` | Runs once before the tests: downloads VS Code and installs the extensions, all at fixed versions |
| `baselines/` | The reference screenshots, and [how to update them](baselines/README.md) |
| `tsconfig.json` | Type-checking only (`npm run typecheck`); Playwright compiles the tests itself |

## How a test runs

Each test gets its own VS Code, started by the `vscode` fixture with:

- this extension, loaded from the working tree (`dist/`, so build first; the npm scripts do)
- a new, empty profile, with settings that keep VS Code quiet and the same on every machine
- its own copy of `sampleWorkspace/`, so nothing a test does reaches the repository
- a fixed window size

Nothing carries over from one test to the next. Tests run one at a time, because two windows cannot both have keyboard focus.

## Writing a test

```ts
import { expect, test } from '../helpers/vscode';

test('Escape closes the editor', async ({ vscode }) => {
	await vscode.openFile('foo.aplf');
	await vscode.press('Escape');
	await expect(vscode.tab('foo.aplf')).toHaveCount(0);
});
```

- **Keys:** send them with `vscode.press`, not `page.keyboard`. It fails if the key did not reach the window, so a test that expects a key to do nothing cannot pass because the key went missing.
- **The REPL:** `vscode.openRepl()` shows it, and `vscode.repl` reaches inside its webview, e.g. `vscode.repl.locator('#input')`. `vscode.replExecute('⍳5')` types an expression and runs it.
- **Files:** `vscode.openFile` goes through Quick Open and leaves focus in the editor. While the REPL has focus use `vscode.openFromExplorer`.
- **The gutter:** `vscode.clickGutter(line)` sets a breakpoint, and `vscode.expectGlyphOnLine` checks which line a breakpoint or the stopped-here arrow is on. Lines count from 1, as the editor shows them.
- **Nothing happened:** to assert that a key did *not* close a file, use `vscode.expectStaysOpen`, which gives VS Code time to react first.
- **Settings:** `test.use({ userSettings: { 'apl.escapeClosesEditor': false } })` for a group of tests, or `vscode.setUserSetting` to change one while VS Code runs.
- **Other extensions:** `test.use({ extensionSet: 'vim' })` runs in a VS Code that also has VSCodeVim. The sets are in `global-setup.ts`.
- **An interpreter:** tag the group `@dyalog` and add `test.use({ interpreter: true })`.
- **A screenshot comparison:** tag the group `@visual` and use `expect(...).toHaveScreenshot('name.png')` on the part of the window the test is about, not the whole window.
- **A screenshot for the report:** `vscode.snap('name')` attaches the whole window as it is at that step.

Write the assertion for what the extension should do. If that fails, the extension has a bug; do not relax the test to match.

## When a test fails

The report (`npm run test:ui:report`) has, for each failed test, a screenshot of the window and a Playwright trace: every action, with the DOM before and after it. For a failed screenshot comparison it shows the expected and actual images with a slider between them.

`npm run test:ui:record` is the quickest way to see what a test does: each video is captioned with the test's name, the keys as they are pressed, and how it ended.

## On CI

`.github/workflows/tests.yml` runs the functional and visual projects on a Linux runner for every pull request and every push to `main`, and uploads the report as the `playwright-report` artifact. A UI change that alters a screenshot fails the visual step until the baselines are updated: see [baselines/README.md](baselines/README.md).
