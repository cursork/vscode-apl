/**
 * Before any test: get the VS Code the tests run in, and the extensions they
 * need, all at fixed versions so a run means the same thing next month.
 */
import { spawnSync } from 'child_process';
import * as fs from 'fs';
import * as path from 'path';
import { downloadAndUnzipVSCode, resolveCliPathFromVSCodeExecutablePath } from '@vscode/test-electron';

const ROOT = path.resolve(__dirname, '..');
const CACHE = path.join(ROOT, '.vscode-test');

const VSCODE_VERSION = process.env.VSCODE_VERSION || '1.149.0';

/** Registers the `apl` language id, which the editor keybindings are scoped to. */
const APL_LANGUAGE = 'optimasystems.vscode-apl-language@0.0.7';
const VIM = 'vscodevim.vim@1.33.1';

/** One extensions folder per set, so a test without Vim runs in a VS Code that has never had it. */
const EXTENSION_SETS: { [name: string]: string[] } = {
	plain: [APL_LANGUAGE],
	vim: [APL_LANGUAGE, VIM],
};

export default async function globalSetup(): Promise<void> {
	if (!fs.existsSync(path.join(ROOT, 'dist', 'extension.js'))) {
		throw new Error('dist/extension.js is missing: run `npm run build` first (the npm scripts do)');
	}

	const exe = await pinnedVSCode();
	const cli = resolveCliPathFromVSCodeExecutablePath(exe);

	for (const [name, extensions] of Object.entries(EXTENSION_SETS)) {
		const dir = path.join(CACHE, 'e2e', `extensions-${name}`);
		fs.mkdirSync(dir, { recursive: true });
		const installed = fs.readdirSync(dir);
		for (const extension of extensions) {
			const folder = extension.replace('@', '-').toLowerCase();
			if (installed.some(entry => entry.toLowerCase() === folder)) {
				continue;
			}
			const result = spawnSync(cli, [
				`--extensions-dir=${dir}`,
				`--user-data-dir=${path.join(CACHE, 'e2e', 'install-profile')}`,
				'--install-extension', extension,
			], { encoding: 'utf8', env: cleanEnv() });
			if (result.status !== 0) {
				throw new Error(`could not install ${extension}:\n${result.stdout}\n${result.stderr}`);
			}
		}
		process.env[`APL_E2E_EXTENSIONS_${name.toUpperCase()}`] = dir;
	}

	process.env.APL_E2E_VSCODE_EXE = exe;
}

/**
 * The VS Code at VSCODE_VERSION. A VS Code that once ran with its updater on
 * may have replaced itself in place with a newer release, so the version on
 * disk is checked, and a replaced copy is downloaded again.
 */
async function pinnedVSCode(): Promise<string> {
	let exe = await downloadAndUnzipVSCode({ version: VSCODE_VERSION, cachePath: CACHE });
	if (installedVersion(exe) !== VSCODE_VERSION) {
		fs.rmSync(installDir(exe), { recursive: true, force: true });
		exe = await downloadAndUnzipVSCode({ version: VSCODE_VERSION, cachePath: CACHE });
	}
	const version = installedVersion(exe);
	if (version !== VSCODE_VERSION) {
		throw new Error(`expected VS Code ${VSCODE_VERSION} at ${exe}, found ${version}`);
	}
	return exe;
}

/** The folder under .vscode-test/ that holds one downloaded VS Code. */
function installDir(exe: string): string {
	let dir = path.dirname(exe);
	while (path.dirname(dir) !== CACHE && path.dirname(dir) !== dir) {
		dir = path.dirname(dir);
	}
	return dir;
}

/** The version a downloaded VS Code says it is, in its own package.json. */
function installedVersion(exe: string): string | undefined {
	const dir = installDir(exe);
	const candidates = [
		path.join(dir, 'Visual Studio Code.app', 'Contents', 'Resources', 'app', 'package.json'),
		path.join(dir, 'resources', 'app', 'package.json'),
	];
	const found = candidates.find(file => fs.existsSync(file));
	return found ? JSON.parse(fs.readFileSync(found, 'utf8')).version : undefined;
}

/** Started from a VS Code terminal, this variable makes the child run as plain Node instead of VS Code. */
export function cleanEnv(): NodeJS.ProcessEnv {
	const env = { ...process.env };
	delete env.ELECTRON_RUN_AS_NODE;
	return env;
}
