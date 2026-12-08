import { expect, test } from '../helpers/vscode';

const FILE = 'foo.aplf';

/** Add a cursor on the line below: VS Code's default binding differs by platform. */
const ADD_CURSOR_BELOW = process.platform === 'darwin' ? 'Alt+Meta+ArrowDown'
	: process.platform === 'linux' ? 'Shift+Alt+ArrowDown'
		: 'Control+Alt+ArrowDown';

test.describe('Escape in an APL editor', () => {

	test.describe('apl.escapeClosesEditor on (the default)', () => {

		test('Escape closes the editor', async ({ vscode }) => {
			await vscode.openFile(FILE);
			await vscode.press('Escape');
			await expect(vscode.tab(FILE)).toHaveCount(0);
		});

		test('Escape with several cursors drops the extra cursors first', async ({ vscode }) => {
			await vscode.openFile(FILE);
			await vscode.press(ADD_CURSOR_BELOW);
			await expect(vscode.cursors).toHaveCount(2);

			await vscode.press('Escape');
			await expect(vscode.cursors).toHaveCount(1);
			await vscode.expectStaysOpen(FILE);

			await vscode.press('Escape');
			await expect(vscode.tab(FILE)).toHaveCount(0);
		});

		test('Escape with the suggestion list showing dismisses the list first', async ({ vscode }) => {
			await vscode.openFile(FILE);
			await vscode.press('Control+Space');
			await expect(vscode.suggestionList).toBeVisible();

			await vscode.press('Escape');
			await expect(vscode.suggestionList).toHaveCount(0);
			await vscode.expectStaysOpen(FILE);

			await vscode.press('Escape');
			await expect(vscode.tab(FILE)).toHaveCount(0);
		});

		test('Escape with the find widget showing closes the widget first', async ({ vscode }) => {
			await vscode.openFile(FILE);
			await vscode.press('ControlOrMeta+F');
			await expect(vscode.findWidget).toBeVisible();
			// Back to the text: the widget stays open, and the APL binding is in scope again.
			await vscode.page.locator('.editor-group-container .view-lines').click();
			await expect(vscode.focusedEditor).toBeVisible();
			await expect(vscode.findWidget).toBeVisible();

			await vscode.press('Escape');
			await expect(vscode.findWidget).toHaveCount(0);
			await vscode.expectStaysOpen(FILE);

			await vscode.press('Escape');
			await expect(vscode.tab(FILE)).toHaveCount(0);
		});
	});

	test.describe('apl.escapeClosesEditor off', () => {
		test.use({ userSettings: { 'apl.escapeClosesEditor': false } });

		test('Escape leaves the editor open', async ({ vscode }) => {
			await vscode.openFile(FILE);
			await vscode.press('Escape');
			await vscode.expectStaysOpen(FILE);
		});

		test('Escape closes the editor again once the setting is back on', async ({ vscode }) => {
			await vscode.openFile(FILE);
			await vscode.press('Escape');
			await vscode.expectStaysOpen(FILE);

			await vscode.setUserSetting('apl.escapeClosesEditor', true);
			// VS Code picks the change up from the file; press until it has.
			await expect(async () => {
				await vscode.press('Escape');
				await expect(vscode.tab(FILE)).toHaveCount(0, { timeout: 1000 });
			}).toPass();
		});
	});
});
