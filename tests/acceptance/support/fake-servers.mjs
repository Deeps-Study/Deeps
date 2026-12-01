// 가짜 백엔드와 가짜 Upstash REST 서버. 상태는 /__control로만 바꾼다.
import http from 'node:http';
import { assertLoopback } from './loopback.mjs';

const backendUrl = assertLoopback('BACKEND_URL');
const redisUrl = assertLoopback('UPSTASH_REDIS_REST_URL');
const redisToken = process.env.UPSTASH_REDIS_REST_TOKEN;

const initialState = () => ({
    // 백엔드가 받은 요청 기록
    calls: [],
    // Upstash가 받은 명령 기록
    redisCommands: [],
    redis: {},
    // refresh token -> 회전 결과 { accessToken, refreshToken }
    refreshTokens: {},
    // 등록되지 않은 refresh token을 거부할 때의 상태 코드
    rejectStatus: 401,
    // OAuth code -> { accessToken, refreshToken, nickname, isNewUser }
    codes: {},
    accessTokens: [],
    studies: [],
    user: null,
    // 업무 API가 강제로 돌려줄 상태 코드
    forcedStatus: null,
    // GET 업무 경로 -> 응답 본문
    responses: {},
    // 'METHOD 경로'(GET 말고) -> 응답 본문. 없으면 { ok: true }
    mutations: {},
    // 백엔드 경로 -> 상태 코드 또는 'drop'(연결 끊기). 오류 본문에 요청을 되풀이한다.
    failures: {},
    // 'METHOD 경로' -> { status, body }. 세션 확인 뒤 그 응답을 그대로 돌려준다(Nest 오류 본문 흉내).
    errors: {},
    // 켜면 PATCH 본문을 같은 경로의 GET 응답(responses)에 합친다(저장 뒤 다시 읽기 시험용).
    mergePatch: false,
    // Upstash 실패: { commands: ['get'], mode: 'http' | 'command' | 'invalid' | 'drop' }
    redisFailure: null,
});
let state = initialState();

async function readBody(req) {
    const chunks = [];
    for await (const chunk of req) chunks.push(chunk);
    const text = Buffer.concat(chunks).toString('utf8');
    try {
        return JSON.parse(text);
    } catch {
        return text;
    }
}

function sendEmpty(res, status) {
    res.writeHead(status);
    res.end();
}

/** PATCH /studies/:id/host 성공: 같은 스터디의 GET 응답(상세·미리보기·멤버)을 새 방장 기준으로 바꾼다. */
function applyHostChange(studyId, nextHostId) {
    for (const key of [`/studies/${studyId}`, `/studies/${studyId}/preview`]) {
        const detail = state.responses[key];
        if (detail && typeof detail === 'object') {
            state.responses[key] = { ...detail, hostId: nextHostId, isHost: false };
        }
    }
    state.studies = state.studies.map((s) =>
        s && s.id === studyId ? { ...s, hostId: nextHostId, isHost: false } : s,
    );
    const list = state.responses[`/studies/${studyId}/members`];
    if (Array.isArray(list)) {
        state.responses[`/studies/${studyId}/members`] = list.map((m) => ({ ...m, isHost: m.id === nextHostId }));
    }
}

/** DELETE /studies/:id/members/:userId 성공: 멤버 목록에서 빼고 현재 인원을 줄인다. */
function applyKick(studyId, userId) {
    const list = state.responses[`/studies/${studyId}/members`];
    if (!Array.isArray(list)) return;
    const next = list.filter((m) => m.id !== userId);
    state.responses[`/studies/${studyId}/members`] = next;
    for (const key of [`/studies/${studyId}`, `/studies/${studyId}/preview`]) {
        const detail = state.responses[key];
        if (detail && typeof detail === 'object') {
            state.responses[key] = { ...detail, currentMemberCount: next.length };
        }
    }
}

function send(res, status, body) {
    res.writeHead(status, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify(body));
}

function control(url, body, res) {
    if (url.pathname === '/__control/reset') {
        state = { ...initialState(), ...body };
        return send(res, 200, {});
    }
    if (url.pathname === '/__control/state') return send(res, 200, state);
    return send(res, 200, { ok: true });
}

function business(call, res) {
    if (!state.accessTokens.some((t) => call.authorization === `Bearer ${t}`)) {
        return send(res, 401, { message: 'fake unauthorized' });
    }
    if (state.forcedStatus) {
        return send(res, state.forcedStatus, { message: 'fake error' });
    }
    const mutation = `${call.method} ${call.path}`;
    const error = state.errors[mutation];
    if (error) return send(res, error.status, error.body ?? {});
    if (call.method === 'GET' && call.path in state.responses) {
        return send(res, 200, state.responses[call.path]);
    }
    const host = call.path.match(/^\/studies\/([^/]+)\/host$/);
    if (call.method === 'PATCH' && host && !(mutation in state.mutations)) {
        applyHostChange(host[1], call.body?.nextHostId);
        return sendEmpty(res, 204);
    }
    const kick = call.path.match(/^\/studies\/([^/]+)\/members\/([^/]+)$/);
    if (call.method === 'DELETE' && kick && kick[2] !== 'me' && !(mutation in state.mutations)) {
        applyKick(kick[1], kick[2]);
        return sendEmpty(res, 204);
    }
    if (
        state.mergePatch &&
        call.method === 'PATCH' &&
        !(mutation in state.mutations) &&
        call.path in state.responses &&
        call.body &&
        typeof call.body === 'object'
    ) {
        state.responses[call.path] = { ...state.responses[call.path], ...call.body };
        return send(res, 200, state.responses[call.path]);
    }
    if (call.method !== 'GET' && mutation in state.mutations) {
        return send(res, 200, state.mutations[mutation]);
    }
    if (call.method === 'GET' && call.path === '/users/me') {
        return send(res, 200, state.user ?? {});
    }
    if (call.method === 'GET' && call.path === '/users/me/nickname/check') {
        return send(res, 200, { available: true });
    }
    if (call.method === 'GET' && call.path === '/studies/me') {
        return send(res, 200, state.studies);
    }
    if (call.method === 'POST' && call.path === '/studies') {
        const study = {
            ...call.body,
            id: `created-${state.studies.length + 1}`,
            status: 'BEFORE_START',
            currentMemberCount: 1,
            hasPassword: Boolean(call.body.password),
        };
        state.studies.push(study);
        return send(res, 201, study);
    }
    return send(res, 200, { ok: true });
}

const backend = http.createServer(async (req, res) => {
    const url = new URL(req.url, backendUrl);
    const body = await readBody(req);
    if (url.pathname.startsWith('/__control/')) return control(url, body, res);

    const call = {
        method: req.method,
        path: url.pathname,
        search: url.search,
        authorization: req.headers.authorization ?? null,
        body,
    };
    state.calls.push(call);

    const failure = state.failures[call.path];
    if (failure === 'drop') return req.socket.destroy();
    if (failure) {
        const echo = JSON.stringify([call.authorization, call.body]);
        return send(res, failure, { message: `fake error: ${echo}` });
    }

    if (call.method === 'GET' && call.path === '/auth/google') {
        res.writeHead(200, { 'Content-Type': 'text/html' });
        return res.end('<h1>fake oauth start</h1>');
    }
    if (call.method === 'POST' && call.path === '/auth/token') {
        const pair = state.refreshTokens[body?.refreshToken];
        return pair
            ? send(res, 200, pair)
            : send(res, state.rejectStatus, { message: 'fake rejected' });
    }
    if (call.method === 'POST' && call.path === '/auth/exchange') {
        const result = state.codes[body?.code];
        return result
            ? send(res, 200, result)
            : send(res, 401, { message: 'fake rejected' });
    }
    return business(call, res);
});

function execute([name, key, value]) {
    const command = String(name).toLowerCase();
    if (command === 'get') return state.redis[key] ?? null;
    if (command === 'set') {
        state.redis[key] = value;
        return 'OK';
    }
    if (command === 'del') {
        const existed = key in state.redis;
        delete state.redis[key];
        return existed ? 1 : 0;
    }
    throw new Error(`지원하지 않는 명령: ${command}`);
}

const redis = http.createServer(async (req, res) => {
    const body = await readBody(req);
    if (req.headers.authorization !== `Bearer ${redisToken}`) {
        return send(res, 401, { error: 'WRONGPASS' });
    }
    const isBase64 = req.headers['upstash-encoding'] === 'base64';
    const run = (command) => {
        state.redisCommands.push(command);
        try {
            const result = execute(command);
            const encoded =
                isBase64 && typeof result === 'string' && result !== 'OK'
                    ? Buffer.from(result).toString('base64')
                    : result;
            return { result: encoded };
        } catch (error) {
            return { error: String(error) };
        }
    };
    const isPipeline = req.url.startsWith('/pipeline');
    const commands = isPipeline ? body : [body];
    const { redisFailure } = state;
    const isFailing = commands.some(([name]) =>
        redisFailure?.commands.includes(String(name).toLowerCase()),
    );
    if (isFailing) {
        state.redisCommands.push(...commands);
        const error = `ERR fake, command was: ${JSON.stringify(body)}`;
        if (redisFailure.mode === 'drop') return req.socket.destroy();
        if (redisFailure.mode === 'http') return send(res, 400, { error });
        if (redisFailure.mode === 'command') {
            return send(
                res,
                200,
                isPipeline ? commands.map(() => ({ error })) : { error },
            );
        }
        res.writeHead(502, { 'Content-Type': 'text/html' });
        return res.end(`<p>${error}</p>`);
    }
    send(res, 200, isPipeline ? body.map(run) : run(body));
});

backend.listen(Number(backendUrl.port), '127.0.0.1');
redis.listen(Number(redisUrl.port), '127.0.0.1');
