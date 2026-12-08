import { defineConfig } from '@playwright/test';

// Pixel-diff tolerance for the visual tests. Baselines and comparison runs must
// come from the same OS and the same VS Code build, so both happen on the GitHub
// Linux runner: tests.yml compares, update-baselines.yml regenerates. Do not
// commit baselines made on another OS; they differ from CI with no real change.
const MAX_DIFF_PIXELS = parseInt(process.env.MAX_DIFF_PIXELS || '100', 10);
const THRESHOLD = parseFloat(process.env.THRESHOLD || '0.2');
// The committed baselines are the Linux ones. To try the visual tests on another
// OS, point this at a folder outside git, make baselines there with
// UPDATE_BASELINES=1, then run again to compare: npm run test:ui:visual:local.
const BASELINE_DIR = process.env.BASELINE_DIR || 'e2e/baselines';
const UPDATE_BASELINES = process.env.UPDATE_BASELINES === '1' || process.env.UPDATE_BASELINES === 'true';

export default defineConfig({
	testDir: './e2e/tests',
	globalSetup: './e2e/global-setup.ts',
	timeout: 90000,
	expect: {
		timeout: 10000,
		toHaveScreenshot: {
			maxDiffPixels: MAX_DIFF_PIXELS,
			threshold: THRESHOLD,
			// Nothing that moves is compared: no transitions, no blinking text cursor.
			animations: 'disabled',
			caret: 'hide',
		},
	},
	// Each test starts its own VS Code; one at a time keeps keyboard focus unambiguous.
	fullyParallel: false,
	workers: 1,
	retries: 0,
	forbidOnly: !!process.env.CI,
	// list names each test as it finishes, github annotates failures in the PR,
	// html keeps traces, screenshots and videos for a post-mortem.
	reporter: process.env.CI
		? [['list'], ['github'], ['html', { open: 'never' }]]
		: [['list'], ['html', { open: 'never' }]],
	outputDir: 'test-results',
	snapshotDir: BASELINE_DIR,
	// No {platform}: there is one set of baselines, from the Linux runner.
	snapshotPathTemplate: '{snapshotDir}/{testFileName}-snapshots/{arg}{ext}',
	updateSnapshots: UPDATE_BASELINES ? 'all' : 'none',
	projects: [
		// What VS Code does: runs anywhere.
		{ name: 'functional', grepInvert: /@visual|@dyalog/ },
		// The same with a real interpreter behind it: runs where Dyalog is installed, and fails where it is not.
		{ name: 'dyalog', grep: /@dyalog/ },
		// What VS Code looks like: only meaningful where the baselines were made.
		{ name: 'visual', grep: /@visual/ },
	],
});
