/**
 * A real VS Code for each test.
 *
 * Every test gets its own VS Code window, with this extension loaded from the
 * working tree, a new empty profile and a private copy of sampleWorkspace/.
 * Nothing is carried from one test to the next, and nothing a test does reaches
 * the repository. Keys go through VS Code's own keybinding resolver, so a test
 * sees what a person at the keyboard sees.
 */
import { test as base, expect, _electron as electron, ElectronApplication, FrameLocator, Locator, Page, TestInfo } from '@playwright/test';
import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';
import { cleanEnv } from '../global-setup';
import { findDyalogExe } from '../../src/session/findDyalogExe';

const ROOT = path.resolve(__dirname, '..', '..');

/** Set to record a video of each test, captioned with the keys pressed, and slow enough to watch. */
const RECORDING = !!process.env.APL_E2E_RECORD;

const WINDOW_SIZE = [1280, 800];

/** How long to wait before concluding that a key press changed nothing. */
const SETTLE_MS = 750;

/** Settings every test starts from: quiet, and the same on every machine. */
const BASE_SETTINGS: { [key: string]: unknown } = {
	'window.restoreWindows': 'none',
	// Named, so a change of VS Code's default theme or zoom does not change a screenshot.
	'window.zoomLevel': 0,
	'workbench.colorTheme': 'Default Dark Modern',
	'workbench.startupEditor': 'none',
	'workbench.tips.enabled': false,
	'workbench.enableExperiments': false,
	'workbench.secondarySideBar.defaultVisibility': 'hidden',
	'chat.disableAIFeatures': true,
	'telemetry.telemetryLevel': 'off',
	'update.mode': 'none',
	'extensions.autoUpdate': false,
	'extensions.autoCheckUpdates': false,
	'extensions.ignoreRecommendations': true,
	'security.workspace.trust.enabled': false,
	// Git offers to open the repository above the workspace, in a popup that takes Escape.
	'git.enabled': false,
	'git.openRepositoryInParentFolders': 'never',
	'editor.cursorBlinking': 'solid',
	'editor.minimap.enabled': false,
};

export interface VSCodeOptions {
	/** Which extensions are installed beside this one: see EXTENSION_SETS in global-setup.ts. */
	extensionSet: 'plain' | 'vim';
	/** User settings on top of BASE_SETTINGS. */
	userSettings: { [key: string]: unknown };
	/**
	 * Whether the test has a Dyalog interpreter to start. Without one the
	 * extension is told never to start it, so the REPL stays disconnected on a
	 * machine that has Dyalog as it does on one that has not.
	 */
	interpreter: boolean;
}

/** The `key` a keydown event carries for the last key of a chord such as 'ControlOrMeta+Shift+R'. */
function keyOf(chord: string): string {
	const last = chord === '+' ? '+' : chord.split('+').pop()!;
	return last === 'Space' ? ' ' : last;
}

export class VSCode {
	constructor(
		readonly app: ElectronApplication,
		readonly page: Page,
		private readonly _settingsFile: string,
		private _settings: { [key: string]: unknown },
		private readonly _testInfo: TestInfo,
	) { }

	/** The editor tab of a file. */
	tab(fileName: string): Locator {
		return this.page.locator('.tabs-container .tab', { hasText: fileName });
	}

	/** Where a Vim extension shows its mode. */
	get statusBar(): Locator {
		return this.page.locator('.statusbar');
	}

	/** A text editor that has keyboard focus. */
	get focusedEditor(): Locator {
		return this.page.locator('.editor-group-container .monaco-editor.focused');
	}

	get cursors(): Locator {
		return this.page.locator('.editor-group-container .monaco-editor .cursors-layer .cursor');
	}

	get suggestionList(): Locator {
		return this.page.locator('.editor-group-container .suggest-widget.visible');
	}

	get findWidget(): Locator {
		return this.page.locator('.editor-group-container .find-widget.visible');
	}

	get notifications(): Locator {
		return this.page.locator('.notifications-toasts .notification-toast');
	}

	/** The bottom panel, where the REPL lives. */
	get panel(): Locator {
		return this.page.locator('.part.panel');
	}

	/** The text editor of the active editor group. */
	get editor(): Locator {
		return this.page.locator('.editor-group-container.active .monaco-editor').first();
	}

	/** The language of the active editor, as the status bar names it. */
	get languageMode(): Locator {
		return this.page.locator('.statusbar [id="status.editor.mode"]');
	}

	/**
	 * The inside of the REPL webview (media/repl.js). VS Code nests a webview in
	 * two frames, and keeps the outer one at the top of the document, laid over
	 * the panel, rather than inside it.
	 */
	get repl(): FrameLocator {
		return this.page.frameLocator('iframe.webview.ready').frameLocator('iframe#active-frame');
	}

	/** Run a command from the command palette by its title, e.g. 'APL: Open APL REPL'. */
	async command(title: string): Promise<void> {
		await this.press('F1');
		const quickOpen = this.page.locator('.quick-input-widget');
		await quickOpen.locator('input').fill('>' + title);
		await expect(quickOpen.locator('.quick-input-list .monaco-list-row').first()).toContainText(title);
		await this.press('Enter');
	}

	/** Type an expression into the REPL and run it. */
	async replExecute(expression: string): Promise<void> {
		const input = this.repl.locator('#input');
		await input.click();
		await input.fill(expression);
		await this.press('Enter');
	}

	/**
	 * Open a top-level workspace file by clicking it in the Explorer. Unlike
	 * openFile this works while the REPL has keyboard focus.
	 */
	async openFromExplorer(fileName: string): Promise<void> {
		await this.page.locator('.explorer-folders-view .monaco-list-row', { hasText: fileName }).first().click();
		await expect(this.tab(fileName)).toBeVisible();
	}

	/** The line number, in the active editor's margin, of a line counted from 1 as the editor shows it. */
	lineNumber(line: number): Locator {
		return this.editor.locator('.margin-view-overlays .line-numbers', { hasText: new RegExp(`^\\s*${line}\\s*$`) });
	}

	/** Click the breakpoint gutter beside a line, counted from 1 as the editor shows it. */
	async clickGutter(line: number): Promise<void> {
		const box = (await this.lineNumber(line).boundingBox())!;
		// The glyph margin is just left of the line numbers.
		await this.page.mouse.click(box.x - 10, box.y + box.height / 2);
	}

	/** Assert that a gutter glyph (a breakpoint, the stopped-here arrow) is beside a line, counted from 1. */
	async expectGlyphOnLine(glyph: Locator, line: number): Promise<void> {
		await expect(glyph).toHaveCount(1, { timeout: 30000 });
		await expect(async () => {
			const glyphBox = (await glyph.boundingBox())!;
			const lineBox = (await this.lineNumber(line).boundingBox())!;
			const middle = glyphBox.y + glyphBox.height / 2;
			expect(middle).toBeGreaterThan(lineBox.y);
			expect(middle).toBeLessThan(lineBox.y + lineBox.height);
		}).toPass();
	}

	/** Attach a screenshot of the whole window to the report: what the test looked like at this step. */
	async snap(name: string): Promise<void> {
		await this._testInfo.attach(name, { body: await this.page.screenshot(), contentType: 'image/png' });
	}

	/** Show the REPL panel with its keyboard shortcut, and wait for it to draw. */
	async openRepl(): Promise<void> {
		await this.press('ControlOrMeta+Shift+R');
		await expect(this.repl.locator('#language-bar .langbar-char').first()).toBeVisible({ timeout: 30000 });
	}

	/** Open a workspace file the way a person does, through Quick Open, and leave focus in it. */
	async openFile(fileName: string): Promise<void> {
		await this.press('ControlOrMeta+P');
		const quickOpen = this.page.locator('.quick-input-widget');
		await quickOpen.locator('input').fill(fileName);
		await expect(quickOpen.locator('.quick-input-list .monaco-list-row').first()).toContainText(fileName);
		await this.press('Enter');
		await expect(this.tab(fileName)).toBeVisible();
		await expect(this.focusedEditor).toBeVisible();
		if (/\.apl.$/.test(fileName)) {
			// The editor keybindings are scoped to the apl language, which comes from
			// another extension. Without it a test that expects a key to do nothing passes for no reason.
			await expect(this.languageMode).toHaveText('APL');
		}
		// A notification popup takes Escape before an editor does. There should be none.
		await expect(this.notifications).toHaveCount(0);
	}

	/**
	 * The keys that have gone down since the last call, in the window or in any
	 * frame inside it: a key typed into the REPL lands in the webview's frame.
	 */
	private async _keysSeen(): Promise<string[]> {
		const seen: string[] = [];
		for (const frame of this.page.frames()) {
			const keys = await frame.evaluate(() => {
				const w = window as any;
				if (!w.__aplTestKeys) {
					w.__aplTestKeys = [];
					window.addEventListener('keydown', e => w.__aplTestKeys.push(e.key), true);
				}
				return w.__aplTestKeys.splice(0) as string[];
			}).catch(() => [] as string[]); // a frame that went away while we asked
			seen.push(...keys);
		}
		return seen;
	}

	/**
	 * Press a key or chord, e.g. 'Escape' or 'ControlOrMeta+F'. Fails unless the
	 * window, or a frame in it, saw the key go down, so a test that expects nothing to happen
	 * cannot pass because the key never arrived.
	 */
	async press(key: string): Promise<void> {
		if (RECORDING) {
			await this.page.waitForTimeout(600);
			await this._overlay('apl-test-key', `key: ${key}`, 'bottom: 104px; color: #ffd866; font-size: 22px; font-weight: 600;');
			await this.page.waitForTimeout(400);
		}
		await this._keysSeen();
		await this.page.keyboard.press(key);
		const seen = await this._keysSeen();
		if (!seen.some(k => k.toLowerCase() === keyOf(key).toLowerCase())) {
			throw new Error(`the VS Code window did not receive ${key} (it saw: ${seen.join(', ') || 'no key'})`);
		}
		if (RECORDING) {
			await this.page.waitForTimeout(800);
			await this._overlay('apl-test-key', '', '');
		}
	}

	/** Change a user setting while VS Code runs, as editing settings.json does. */
	async setUserSetting(key: string, value: unknown): Promise<void> {
		this._settings = { ...this._settings, [key]: value };
		fs.writeFileSync(this._settingsFile, JSON.stringify(this._settings, null, '\t'));
	}

	/** Assert that a file is still open once VS Code has had time to react to the last key. */
	async expectStaysOpen(fileName: string): Promise<void> {
		await this.page.waitForTimeout(SETTLE_MS);
		await expect(this.tab(fileName)).toBeVisible();
	}

	/** Shown in a recording only: which test is running, and how it ended. */
	async caption(text: string, colour = '#ffffff'): Promise<void> {
		if (RECORDING) {
			await this._overlay('apl-test-caption', text, `bottom: 48px; color: ${colour}; font-size: 17px;`);
		}
	}

	private async _overlay(id: string, text: string, style: string): Promise<void> {
		await this.page.evaluate(([id, text, style]) => {
			let el = document.getElementById(id);
			if (!el) {
				el = document.createElement('div');
				el.id = id;
				document.body.appendChild(el);
			}
			el.style.cssText = 'position: fixed; left: 50%; transform: translateX(-50%); z-index: 100000;'
				+ 'pointer-events: none; background: rgba(0, 0, 0, 0.88); padding: 10px 18px; border-radius: 8px;'
				+ 'font-family: system-ui, sans-serif; max-width: 90%; text-align: center;' + style;
			el.textContent = text;
			el.style.display = text ? 'block' : 'none';
		}, [id, text, style]);
	}
}

/** Copy the sample workspace, without the .vscode folder other test runs and Link leave in it. */
function copySample(from: string, to: string): void {
	fs.mkdirSync(to, { recursive: true });
	for (const entry of fs.readdirSync(from, { withFileTypes: true })) {
		if (entry.name === '.vscode') {
			continue;
		}
		const source = path.join(from, entry.name);
		const target = path.join(to, entry.name);
		if (entry.isDirectory()) {
			copySample(source, target);
		} else {
			fs.copyFileSync(source, target);
		}
	}
}

export const test = base.extend<VSCodeOptions & { vscode: VSCode }>({
	extensionSet: ['plain', { option: true }],
	userSettings: [{}, { option: true }],
	interpreter: [false, { option: true }],

	vscode: async ({ extensionSet, userSettings, interpreter }, use, testInfo) => {
		const exe = process.env.APL_E2E_VSCODE_EXE;
		const extensionsDir = process.env[`APL_E2E_EXTENSIONS_${extensionSet.toUpperCase()}`];
		if (!exe || !extensionsDir) {
			throw new Error('global setup did not run: start these tests with `npx playwright test`');
		}

		// realpath: on macOS the temp folder is behind a symlink, and VS Code shows resolved paths.
		const scratch = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'apl-e2e-')));
		const workspace = path.join(scratch, 'sampleWorkspace');
		copySample(path.join(ROOT, 'sampleWorkspace'), workspace);
		const dyalog = interpreter ? findDyalogExe() : undefined;
		if (interpreter && !dyalog) {
			throw new Error('this test needs a Dyalog interpreter, and none was found on the PATH or where Dyalog installs');
		}
		// A short name: VS Code keeps a socket under the profile, and macOS caps a socket path at 103 characters.
		const userDataDir = path.join(scratch, 'user');
		const settingsFile = path.join(userDataDir, 'User', 'settings.json');
		const settings = {
			...BASE_SETTINGS,
			...(dyalog ? { 'apl.interpreter.path': dyalog } : { 'apl.connectionTiming': 'never' }),
			...userSettings,
		};
		fs.mkdirSync(path.dirname(settingsFile), { recursive: true });
		fs.writeFileSync(settingsFile, JSON.stringify(settings, null, '\t'));

		const app = await electron.launch({
			executablePath: exe,
			args: [
				`--extensionDevelopmentPath=${ROOT}`,
				`--extensions-dir=${extensionsDir}`,
				`--user-data-dir=${userDataDir}`,
				'--disable-workspace-trust',
				'--skip-welcome',
				'--skip-release-notes',
				'--disable-updates',
				'--new-window',
				// VS Code otherwise starts the user's login shell to read its environment, and
				// puts up an error popup, over the REPL, if that shell is slow. The tests' own
				// environment is the one wanted in any case.
				'--force-disable-user-env',
				// No sandbox for the Linux runner, where VS Code would need a setuid helper.
				...(process.platform === 'linux' ? ['--no-sandbox'] : []),
				workspace,
			],
			env: cleanEnv() as { [key: string]: string },
			...(RECORDING ? { recordVideo: { dir: testInfo.outputPath('video'), size: { width: WINDOW_SIZE[0], height: WINDOW_SIZE[1] } } } : {}),
		});
		await app.context().tracing.start({ screenshots: true, snapshots: true });

		const page = await app.firstWindow();
		// The default window size follows the screen; fix it, so layout is the same everywhere.
		await app.evaluate(({ BrowserWindow }, [width, height]) => {
			BrowserWindow.getAllWindows()[0].setContentSize(width, height);
		}, WINDOW_SIZE);
		await expect(page.locator('.monaco-workbench')).toBeVisible({ timeout: 30000 });
		// The Explorer lists the workspace once the window is ready for input.
		await expect(page.locator('.explorer-folders-view')).toContainText('foo.aplf', { timeout: 30000 });

		const vscode = new VSCode(app, page, settingsFile, settings, testInfo);
		await vscode.caption(testInfo.titlePath.slice(1).join(' — '));

		await use(vscode);

		const failed = testInfo.status !== testInfo.expectedStatus;
		if (RECORDING) {
			await vscode.caption(`${failed ? 'FAILED' : 'PASSED'}: ${testInfo.titlePath.slice(1).join(' — ')}`, failed ? '#ff7b72' : '#7ee787');
			await page.waitForTimeout(failed ? 3000 : 1200);
		}
		if (failed) {
			await testInfo.attach('window', { body: await page.screenshot(), contentType: 'image/png' });
			const trace = testInfo.outputPath('trace.zip');
			await app.context().tracing.stop({ path: trace });
			await testInfo.attach('trace', { path: trace });
		} else {
			await app.context().tracing.stop();
		}
		await app.close();
		if (RECORDING) {
			for (const file of fs.readdirSync(testInfo.outputPath('video'))) {
				await testInfo.attach('video', { path: path.join(testInfo.outputPath('video'), file) });
			}
		}
		// VS Code's helper processes can still be writing to the profile for a moment.
		fs.rmSync(scratch, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 });
	},
});

export { expect };
