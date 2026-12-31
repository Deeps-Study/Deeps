import { spawn, type ChildProcess } from 'node:child_process';
import fs from 'node:fs';
import http from 'node:http';
import net from 'node:net';
import path from 'node:path';
import zlib from 'node:zlib';
import { BACKEND_URL, REDIS_TOKEN, REDIS_URL } from './env';

/**
 * 이슈 #222 모니터링 시험 도우미.
 * - 가짜 수집 서버: 127.0.0.1에만 열고, 받은 요청(주소·헤더·본문)을 그대로 모은다. 외부로는 아무것도 보내지 않는다.
 * - 두 번째 앱: support/app-server.mjs를 가짜 DSN(ACCEPTANCE_SENTRY_DSN)으로 한 번 더 빌드·시작한다.
 *   NEXT_PUBLIC_* 값은 빌드 때 박히므로 기본 앱(DSN 없음)과 따로 빌드해야 한다.
 */

export interface Received {
    method: string;
    url: string;
    headers: http.IncomingHttpHeaders;
    body: string;
}

/** Sentry 봉투(envelope)의 항목 하나 */
export interface EnvelopeItem {
    type: string;
    payload: Record<string, unknown>;
}

function decode(raw: Buffer, encoding: string | undefined): string {
    if (encoding === 'gzip') return zlib.gunzipSync(raw).toString('utf8');
    if (encoding === 'deflate') return zlib.inflateSync(raw).toString('utf8');
    if (encoding === 'br') return zlib.brotliDecompressSync(raw).toString('utf8');
    return raw.toString('utf8');
}

/** 봉투 본문(줄마다 JSON: 머리, 항목 머리, 항목 내용 …)에서 항목을 꺼낸다. 못 읽는 줄은 건너뛴다. */
export function envelopeItems(body: string): EnvelopeItem[] {
    const lines = body.split('\n');
    const items: EnvelopeItem[] = [];
    for (let i = 1; i < lines.length; i += 1) {
        let header: unknown;
        try {
            header = JSON.parse(lines[i]);
        } catch {
            continue;
        }
        const type = (header as { type?: unknown })?.type;
        if (typeof type !== 'string') continue;
        let payload: Record<string, unknown> = {};
        try {
            payload = JSON.parse(lines[i + 1] ?? '{}');
        } catch {
            // 첨부 등 JSON이 아닌 항목
        }
        items.push({ type, payload });
        i += 1;
    }
    return items;
}

export async function startCollector() {
    const received: Received[] = [];
    const server = http.createServer((req, res) => {
        const chunks: Buffer[] = [];
        req.on('data', (c: Buffer) => chunks.push(c));
        req.on('end', () => {
            const cors = {
                'Access-Control-Allow-Origin': '*',
                'Access-Control-Allow-Headers': '*',
                'Access-Control-Allow-Methods': 'POST, OPTIONS',
            };
            if (req.method === 'OPTIONS') {
                res.writeHead(204, cors);
                return res.end();
            }
            let body: string;
            try {
                body = decode(Buffer.concat(chunks), req.headers['content-encoding'] as string | undefined);
            } catch {
                body = Buffer.concat(chunks).toString('utf8');
            }
            received.push({ method: req.method ?? '', url: req.url ?? '', headers: req.headers, body });
            res.writeHead(200, { ...cors, 'Content-Type': 'application/json' });
            res.end('{}');
        });
    });
    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
    const { port } = server.address() as net.AddressInfo;
    return {
        port,
        origin: `http://127.0.0.1:${port}`,
        /** 프로젝트 id 1, 공개 키는 시험용 값. 127.0.0.1의 http 주소라 app-server.mjs가 받아 준다. */
        dsn: `http://qatestpublickey@127.0.0.1:${port}/1`,
        received,
        /** 받은 모든 봉투의 항목 */
        items: () => received.flatMap((r) => envelopeItems(r.body)),
        /** 받은 오류 이벤트(type "event") */
        events: () =>
            received.flatMap((r) => envelopeItems(r.body)).filter((item) => item.type === 'event').map((item) => item.payload),
        close: () => new Promise<void>((resolve) => server.close(() => resolve())),
    };
}

export type Collector = Awaited<ReturnType<typeof startCollector>>;

/** 이벤트의 첫 오류 값(문구) */
export function exceptionValues(event: Record<string, unknown>): string[] {
    const values = (event.exception as { values?: { type?: string; value?: string }[] } | undefined)?.values ?? [];
    return values.map((v) => `${v.type ?? ''}: ${v.value ?? ''}`);
}

async function freePort(): Promise<number> {
    const server = net.createServer();
    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
    const { port } = server.address() as net.AddressInfo;
    await new Promise<void>((resolve) => server.close(() => resolve()));
    return port;
}

const resultsDir = path.resolve(__dirname, '../../../test-results');

/** 가짜 DSN을 넣어 앱을 한 번 더 빌드하고 시작한다. 준비되면 브라우저 주소를 돌려준다. */
export async function startSentryApp(dsn: string, timeout = 360_000) {
    const port = await freePort();
    const appUrl = `http://127.0.0.1:${port}`;
    fs.mkdirSync(resultsDir, { recursive: true });
    const buildLog = path.join(resultsDir, 'sentry-app-build.log');
    const out = fs.openSync(buildLog, 'w');
    const child: ChildProcess = spawn(process.execPath, [path.join(__dirname, 'app-server.mjs')], {
        cwd: path.resolve(__dirname, '..'),
        env: {
            // app-server.mjs가 다시 골라 넘기므로 여기서는 필요한 값만 둔다.
            NODE_ENV: process.env.NODE_ENV ?? 'production',
            PATH: process.env.PATH,
            HOME: process.env.HOME,
            TMPDIR: process.env.TMPDIR,
            BACKEND_URL,
            UPSTASH_REDIS_REST_URL: REDIS_URL,
            UPSTASH_REDIS_REST_TOKEN: REDIS_TOKEN,
            APP_URL: appUrl,
            APP_LOG_NAME: 'sentry-app.log',
            ACCEPTANCE_SENTRY_DSN: dsn,
        },
        stdio: ['ignore', out, out],
    });
    let exited: number | null | undefined;
    const exit = new Promise<void>((resolve) =>
        child.on('exit', (code) => {
            exited = code;
            resolve();
        }),
    );

    const stop = async () => {
        if (exited !== undefined) return;
        child.kill('SIGTERM');
        const killer = setTimeout(() => child.kill('SIGKILL'), 15_000);
        await exit;
        clearTimeout(killer);
    };

    const deadline = Date.now() + timeout;
    for (;;) {
        if (exited !== undefined) {
            const tail = fs.readFileSync(buildLog, 'utf8').slice(-3000);
            throw new Error(`가짜 DSN 앱이 끝났습니다(코드 ${exited}). 빌드 로그 끝:\n${tail}`);
        }
        try {
            const res = await fetch(`${appUrl}/login`);
            if (res.ok) break;
        } catch {
            // 아직 준비 전
        }
        if (Date.now() > deadline) {
            await stop();
            throw new Error('가짜 DSN 앱이 제때 준비되지 않았습니다.');
        }
        await new Promise((r) => setTimeout(r, 1_000));
    }
    return {
        /** Next가 리다이렉트에서 127.0.0.1을 localhost로 바꾸므로 브라우저는 localhost로 연다(env.ts와 같음). */
        browserUrl: `http://localhost:${port}`,
        logFile: path.join(resultsDir, 'sentry-app.log'),
        stop,
    };
}
