import { fileURLToPath } from 'node:url';
import { runChecks } from './lib/run-checks.mjs';

// --static: 브라우저 인수 테스트를 빼고 돌린다. CI는 인수 테스트를 묶음으로 나눠 따로 돌린다.
const names = ['lint', 'typecheck', 'test', 'check:acceptance', 'test:acceptance'];
const selected = process.argv.includes('--static') ? names.filter((name) => name !== 'test:acceptance') : names;
const steps = selected.map((name) => [name, 'npm', ['run', '--silent', name]]);
process.exitCode = runChecks(steps, { cwd: fileURLToPath(new URL('..', import.meta.url)) }) ? 0 : 1;
