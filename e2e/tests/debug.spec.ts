import { expect, test, VSCode } from '../helpers/vscode';

/**
 * The REPL and the debugger as a person drives them, with a real interpreter:
 * the Connect button, the REPL input, the editor gutter. Each test attaches a
 * screenshot of the window at every step to the report.
 *
 * In the dyalog project (npm run test:ui:dyalog), which needs Dyalog installed.
 */
test.describe('REPL, Link and a breakpoint @dyalog', () => {
	test.use({ interpreter: true });

	async function connect(vscode: VSCode): Promise<void> {
		await vscode.openRepl();
		await vscode.repl.locator('#connect-btn').click();
		await expect(vscode.repl.locator('#status')).toHaveClass(/(^| )connected( |$)/, { timeout: 30000 });
	}

	async function connectAndLink(vscode: VSCode): Promise<void> {
		await connect(vscode);
		await vscode.replExecute('/link');
		await expect(vscode.repl.locator('#output')).toContainText('Linked:', { timeout: 30000 });
	}

	test('the REPL connects to an interpreter and runs an expression', async ({ vscode }) => {
		await connect(vscode);
		await vscode.snap('connected');

		await vscode.replExecute('⍳5');
		await expect(vscode.repl.locator('#output')).toContainText('1 2 3 4 5');
		await vscode.snap('ran');
	});

	test('/link links the workspace, and a function from it runs', async ({ vscode }) => {
		await connectAndLink(vscode);
		await vscode.snap('linked');

		// test.aplf prints 1, 233 and their sum, then calls foo.
		await vscode.replExecute('test');
		await expect(vscode.repl.locator('#output')).toContainText('234');
		await vscode.snap('ran');
	});

	test('a breakpoint set in the gutter stops the debugger on that line', async ({ vscode }) => {
		await connectAndLink(vscode);
		await vscode.openFromExplorer('foo.aplf');

		await vscode.clickGutter(3);
		await vscode.expectGlyphOnLine(vscode.editor.locator('.codicon-debug-breakpoint'), 3);
		await vscode.snap('breakpoint set');

		// test calls foo, which should stop before its third line prints 42.
		await vscode.replExecute('test');
		await vscode.expectGlyphOnLine(vscode.editor.locator('.codicon-debug-stackframe'), 3);
		const output = vscode.repl.locator('#output');
		await expect(output).toContainText('foo');
		await expect(output).not.toContainText('42');
		await vscode.snap('stopped');
	});
});
