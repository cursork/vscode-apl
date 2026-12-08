import { expect, test, VSCode } from '../helpers/vscode';

const FILE = 'foo.aplf';

/**
 * Issue #4: with a Vim keymap, Escape is "leave insert mode". These run in a
 * VS Code that has the VSCodeVim extension installed.
 */
test.describe('Escape in an APL editor with a Vim keymap', () => {
	test.use({ extensionSet: 'vim' });

	async function openInNormalMode(vscode: VSCode): Promise<void> {
		await vscode.openFile(FILE);
		await expect(vscode.statusBar).toContainText('-- NORMAL --', { timeout: 30000 });
	}

	async function openInInsertMode(vscode: VSCode): Promise<void> {
		await openInNormalMode(vscode);
		await vscode.press('i');
		await expect(vscode.statusBar).toContainText('-- INSERT --');
	}

	test.describe('apl.escapeClosesEditor on (the default)', () => {

		test('Escape in insert mode leaves insert mode and the editor stays open', async ({ vscode }) => {
			await openInInsertMode(vscode);

			await vscode.press('Escape');
			await expect(vscode.statusBar).toContainText('-- NORMAL --');
			await vscode.expectStaysOpen(FILE);
		});

		test('Escape in normal mode closes the editor', async ({ vscode }) => {
			await openInNormalMode(vscode);

			await vscode.press('Escape');
			await expect(vscode.tab(FILE)).toHaveCount(0);
		});

		test('Escape in insert mode, then again in normal mode', async ({ vscode }) => {
			await openInInsertMode(vscode);

			await vscode.press('Escape');
			await expect(vscode.statusBar).toContainText('-- NORMAL --');
			await vscode.expectStaysOpen(FILE);

			await vscode.press('Escape');
			await expect(vscode.tab(FILE)).toHaveCount(0);
		});
	});

	test.describe('apl.escapeClosesEditor off', () => {
		test.use({ userSettings: { 'apl.escapeClosesEditor': false } });

		test('Escape in insert mode leaves insert mode and the editor stays open', async ({ vscode }) => {
			await openInInsertMode(vscode);

			await vscode.press('Escape');
			await expect(vscode.statusBar).toContainText('-- NORMAL --');
			await vscode.expectStaysOpen(FILE);
		});

		test('Escape in normal mode leaves the editor open', async ({ vscode }) => {
			await openInNormalMode(vscode);

			await vscode.press('Escape');
			await vscode.expectStaysOpen(FILE);
		});
	});
});
