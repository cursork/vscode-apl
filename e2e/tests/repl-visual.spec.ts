import { expect, test } from '../helpers/vscode';

/**
 * What the extension's own UI looks like. Compared with the baselines in
 * e2e/baselines/, which come from the GitHub Linux runner (see
 * .github/workflows/update-baselines.yml) and match nowhere else.
 */
test.describe('REPL panel @visual', () => {

	test('disconnected, with the language bar', async ({ vscode }) => {
		await vscode.openRepl();
		await expect(vscode.repl.locator('#status')).toHaveText('Disconnected');

		await expect(vscode.panel).toHaveScreenshot('repl-disconnected.png');
	});

	test('with APL characters typed into the input', async ({ vscode }) => {
		await vscode.openRepl();
		const input = vscode.repl.locator('#input');
		await vscode.repl.locator('.langbar-char', { hasText: '⍳' }).click();
		await input.pressSequentially('5');
		await expect(input).toHaveValue('⍳5');

		await expect(vscode.panel).toHaveScreenshot('repl-input.png');
	});
});
