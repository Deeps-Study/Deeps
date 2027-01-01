// .env 파일이 없는 임시 사본에서 앱을 빌드하고 시작한다.
// 저장소에서 직접 실행하면 Next가 .env.local을 읽고 .next를 덮어쓴다.
import { execFileSync, spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { assertLoopback } from './loopback.mjs';

assertLoopback('BACKEND_URL');
assertLoopback('UPSTASH_REDIS_REST_URL');
const appUrl = assertLoopback('APP_URL');
const sentry = sentryEnv();
if (!process.env.UPSTASH_REDIS_REST_TOKEN?.startsWith('fake-')) {
    throw new Error('UPSTASH_REDIS_REST_TOKEN: 가짜 값이 아니어서 시작을 거부합니다.');
}

const root = path.resolve(import.meta.dirname, '../../..');
const id = createHash('sha256').update(`${root}:${appUrl.port}`).digest('hex');
const appDir = path.join(os.tmpdir(), `acceptance-app-${id.slice(0, 12)}`);

const isCopied = (file) =>
    !/(^|\/)\.env/.test(file) && !/^(tests|scripts|docs|\.[^/]+)\//.test(file);

fs.rmSync(appDir, { recursive: true, force: true });
const files = execFileSync(
    'git',
    ['ls-files', '-z', '--cached', '--others', '--exclude-standard'],
    { cwd: root, encoding: 'utf8' },
)
    .split('\0')
    .filter((file) => file && isCopied(file));
for (const file of files) {
    const source = path.join(root, file);
    if (!fs.existsSync(source)) continue;
    const target = path.join(appDir, file);
    fs.mkdirSync(path.dirname(target), { recursive: true });
    fs.copyFileSync(source, target);
}
fs.cpSync(path.join(root, 'node_modules'), path.join(appDir, 'node_modules'), {
    recursive: true,
    verbatimSymlinks: true,
    mode: fs.constants.COPYFILE_FICLONE,
});

/**
 * #222: 모니터링 시험용 두 번째 앱만 가짜 DSN을 받는다(monitoring.spec.ts).
 * 셸에 NEXT_PUBLIC_SENTRY_DSN이 있어도 쓰지 않고, ACCEPTANCE_SENTRY_DSN이 127.0.0.1의 http 주소일 때만 넘긴다.
 * 기본 앱(playwright.config.ts)은 DSN 없이 빌드된다(완료 조건 1·12).
 */
function sentryEnv() {
    const value = process.env.ACCEPTANCE_SENTRY_DSN;
    if (value === undefined) return {};
    const url = new URL(value);
    if (url.protocol !== 'http:' || url.hostname !== '127.0.0.1' || !url.port) {
        throw new Error('ACCEPTANCE_SENTRY_DSN: 127.0.0.1이 아니어서 시작을 거부합니다.');
    }
    return { NEXT_PUBLIC_SENTRY_DSN: value };
}

const blocker = new URL('./block-external.mjs', import.meta.url).href;
const env = {
    ...sentry,
    PATH: process.env.PATH,
    HOME: process.env.HOME,
    TMPDIR: process.env.TMPDIR,
    BACKEND_URL: process.env.BACKEND_URL,
    UPSTASH_REDIS_REST_URL: process.env.UPSTASH_REDIS_REST_URL,
    UPSTASH_REDIS_REST_TOKEN: process.env.UPSTASH_REDIS_REST_TOKEN,
    NEXT_TELEMETRY_DISABLED: '1',
    NODE_OPTIONS: `--import=${blocker}`,
};
/**
 * #229: 시작할 때만 require(ESM)을 끈다. 이 기능이 꺼진 실행 환경에서만 서버 렌더링이 500이 되는 문제가 있었고,
 * 브라우저가 화면을 다시 그려 화면만 보는 시험은 통과했다. 켜진 Node보다 좁은 조건이라 모든 인수 시험을 여기서 돌린다.
 * 빌드와 Playwright에는 넣지 않는다(실행 조건만 다르게 본다).
 */
const startEnv = { ...env, NODE_OPTIONS: `${env.NODE_OPTIONS} --no-experimental-require-module` };
const requireModule = execFileSync(process.execPath, ['-p', 'process.features.require_module'], {
    env: startEnv,
    encoding: 'utf8',
}).trim();
if (requireModule !== 'false') {
    throw new Error(`require(ESM)이 꺼지지 않아 시작을 거부합니다(process.features.require_module: ${requireModule}).`);
}
const nextBin = path.join(appDir, 'node_modules/next/dist/bin/next');

// 실행 중 로그는 길어서 파일로 남긴다.
// 두 번째 앱(#222)은 APP_LOG_NAME으로 다른 파일에 남겨 기본 앱 로그(app-log.ts)를 덮지 않는다.
const logName = process.env.APP_LOG_NAME ?? 'app.log';
if (!/^[\w.-]+\.log$/.test(logName)) throw new Error('APP_LOG_NAME: 파일 이름이 올바르지 않습니다.');
const logFile = path.join(root, 'test-results', logName);
fs.mkdirSync(path.dirname(logFile), { recursive: true });

let child;
function cleanUp(code) {
    child?.kill('SIGKILL');
    fs.rmSync(appDir, { recursive: true, force: true, maxRetries: 5 });
    process.exit(code);
}
process.on('SIGTERM', () => cleanUp(0));
process.on('SIGINT', () => cleanUp(0));

function run(args, env, output, onExit) {
    child = spawn(process.execPath, [nextBin, ...args], {
        cwd: appDir,
        env,
        stdio: ['ignore', output, output],
    });
    child.on('exit', onExit);
}

run(['build'], env, 'inherit', (code) => {
    if (code !== 0) return cleanUp(1);
    const args = ['start', '-H', '127.0.0.1', '-p', appUrl.port];
    run(args, startEnv, fs.openSync(logFile, 'w'), (status) => cleanUp(status ?? 1));
});
