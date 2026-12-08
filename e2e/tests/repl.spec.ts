import { expect, test } from '../helpers/vscode';

test.describe('REPL panel, with no interpreter', () => {

	test('opens disconnected, with the language bar and an empty input', async ({ vscode }) => {
		await vscode.openRepl();

		await expect(vscode.repl.locator('#status')).toHaveText('Disconnected');
		await expect(vscode.repl.locator('#connect-btn')).toBeVisible();
		await expect(vscode.repl.locator('#interrupt-btn')).toBeDisabled();
		await expect(vscode.repl.locator('#input')).toHaveValue('');
		await expect(vscode.repl.locator('#output')).toBeEmpty();
	});

	test('the Help button lists the REPL commands, and returns focus to the input', async ({ vscode }) => {
		await vscode.openRepl();
		const output = vscode.repl.locator('#output');

		await vscode.repl.locator('#help-btn').click();
		await expect(output).toContainText('/link');
		await expect(output).toContainText('/disconnect');
		await expect(vscode.repl.locator('#input')).toBeFocused();
	});

	test('clicking a language bar character puts it in the input and returns focus there', async ({ vscode }) => {
		await vscode.openRepl();
		const input = vscode.repl.locator('#input');

		await vscode.repl.locator('.langbar-char', { hasText: '⍳' }).click();
		await expect(input).toHaveValue('⍳');
		await expect(input).toBeFocused();

		await vscode.repl.locator('.langbar-char', { hasText: '⍴' }).click();
		await expect(input).toHaveValue('⍳⍴');
	});

	test('the language bar names each character and its backtick key', async ({ vscode }) => {
		await vscode.openRepl();

		await expect(vscode.repl.locator('.langbar-char', { hasText: '⍳' })).toHaveAttribute('title', 'Iota (`i)');
		await expect(vscode.repl.locator('.langbar-char', { hasText: '⍴' })).toHaveAttribute('title', 'Rho (`r)');
	});

	test('backtick then a key types the APL character', async ({ vscode }) => {
		await vscode.openRepl();
		const input = vscode.repl.locator('#input');
		await input.click();

		await vscode.press('`');
		await vscode.press('i');
		await vscode.press('5');
		await expect(input).toHaveValue('⍳5');
	});

	test('backtick then space types a backtick, and Escape cancels a pending backtick', async ({ vscode }) => {
		await vscode.openRepl();
		const input = vscode.repl.locator('#input');
		await input.click();

		await vscode.press('`');
		await vscode.press('Space');
		await expect(input).toHaveValue('`');

		await vscode.press('`');
		await vscode.press('Escape');
		await vscode.press('i');
		await expect(input).toHaveValue('`i');
	});

	test('the APL button hides and shows the language bar', async ({ vscode }) => {
		await vscode.openRepl();
		const characters = vscode.repl.locator('#langbar-content');

		await vscode.repl.locator('#langbar-toggle').click();
		await expect(characters).toBeHidden();

		await vscode.repl.locator('#langbar-toggle').click();
		await expect(characters).toBeVisible();
	});
});
