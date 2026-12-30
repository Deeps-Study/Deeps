import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { expect, test, type APIRequestContext } from '@playwright/test';
import { businessCalls, readFakes, resetFakes, type FakeExploreStudy, type FakeFeedback, type FakeLearningItem, type FakeMyAnswer } from './support/fakes';
import { EXPLORE_MSG } from './support/explore-shape.mjs';
import { FEEDBACK_MSG, encodeCursor } from './support/feedback-shape.mjs';
import { LEARNING_MSG, learningDetail } from './support/my-learning-shape.mjs';
import { watchAppLog } from './support/app-log';
import { discoverRoutes } from './support/routes';

interface Row {
    route: string;
    /** 실제로 호출할 주소. 생략하면 route를 쓴다. */
    url?: string;
    /** 기대하는 백엔드 호출 */
    backend: string;
    body?: object;
    /** 파일 칸 이름 */
    multipart?: string;
}

const S = '/api/studies/[studyId]';
/** #188 내 학습 문제 하나: 백엔드가 UUID만 받으므로(ParseUUIDPipe) 표의 주소에 UUID를 쓴다 */
const LD = '00000000-0000-4000-8000-000000000188';
/** #224 의견 하나: 백엔드가 UUID가 아니면 404라 표의 주소에 UUID를 쓴다 */
const FB = '00000000-0000-4000-8000-000000000224';
const D = `${S}/deeps/[deepsId]`;

const matrix: Row[] = [
    { route: 'POST /api/studies', backend: 'POST /studies', body: { title: 't' } },
    { route: 'GET /api/studies/me', backend: 'GET /studies/me' },
    { route: `GET ${S}`, backend: 'GET /studies/s1' },
    { route: `PATCH ${S}`, backend: 'PATCH /studies/s1', body: { title: 't' } },
    { route: `DELETE ${S}`, backend: 'DELETE /studies/s1' },
    {
        route: `POST ${S}/join`,
        backend: 'POST /studies/s1/members',
        body: { password: 'fake' },
    },
    { route: `GET ${S}/members`, backend: 'GET /studies/s1/members' },
    { route: `DELETE ${S}/members/me`, backend: 'DELETE /studies/s1/members/me' },
    // 이슈 #158 4단계: 방장 위임하기·내보내기
    {
        route: `PATCH ${S}/host`,
        backend: 'PATCH /studies/s1/host',
        body: { nextHostId: 'u2' },
    },
    {
        route: `DELETE ${S}/members/[userId]`,
        backend: 'DELETE /studies/s1/members/u2',
    },
    { route: `GET ${S}/deeps`, backend: 'GET /studies/s1/deeps' },
    {
        route: `POST ${S}/deeps`,
        backend: 'POST /studies/s1/deeps',
        body: { title: 't' },
    },
    {
        route: `POST ${S}/deeps/images`,
        backend: 'POST /studies/s1/deeps/images',
        multipart: 'file',
    },
    { route: `GET ${D}`, backend: 'GET /studies/s1/deeps/d1' },
    {
        route: `PATCH ${D}`,
        backend: 'PATCH /studies/s1/deeps/d1',
        body: { title: 't' },
    },
    { route: `GET ${D}/answers`, backend: 'GET /studies/s1/deeps/d1/answers' },
    {
        route: `POST ${D}/answers`,
        backend: 'POST /studies/s1/deeps/d1/answers',
        body: { content: 'c' },
    },
    {
        route: `GET ${D}/answers/me`,
        backend: 'GET /studies/s1/deeps/d1/answers/me',
    },
    {
        route: `PATCH ${D}/answers/me`,
        backend: 'PATCH /studies/s1/deeps/d1/answers/me',
        body: { content: 'c' },
    },
    {
        route: `POST ${D}/answers/[answerId]/like`,
        backend: 'POST /studies/s1/deeps/d1/answers/a1/like',
    },
    // 이슈 #173(3-3) 출제자 채점. BFF 경로는 백엔드(deeps-server#48)와 같은 꼴로 본다(다른 답변 BFF와 같은 규칙).
    {
        route: `PUT ${D}/answers/[answerId]/grade`,
        backend: 'PUT /studies/s1/deeps/d1/answers/a1/grade',
        body: { result: 'CORRECT', answerUpdatedAt: '2030-03-15T01:00:00.000Z' },
    },
    // 이슈 #178(3-5) 마감 후 선택·힌트 구매. BFF 경로는 백엔드(deeps-server#52)와 같은 꼴로 본다.
    { route: `POST ${D}/late-choice`, backend: 'POST /studies/s1/deeps/d1/late-choice', body: { choice: 'SOLVE' } },
    { route: `POST ${D}/hints/[hintId]/open`, backend: 'POST /studies/s1/deeps/d1/hints/h1/open' },
    // 이슈 #217(3-13) 코인 현상금 참여(본문 없음). BFF 경로는 백엔드(deeps-server#83)와 같은 꼴.
    { route: `POST ${D}/bounty/join`, backend: 'POST /studies/s1/deeps/d1/bounty/join' },
    // 이슈 #180(3-6) 답변 댓글 목록·작성·삭제. BFF 경로는 이슈 완료 조건 27(백엔드 deeps-server#54와 같은 꼴).
    { route: `GET ${D}/comments`, backend: 'GET /studies/s1/deeps/d1/comments' },
    {
        route: `POST ${D}/answers/[answerId]/comments`,
        backend: 'POST /studies/s1/deeps/d1/answers/a1/comments',
        body: { content: 'c' },
    },
    { route: `DELETE ${D}/comments/[commentId]`, backend: 'DELETE /studies/s1/deeps/d1/comments/c1' },
    // 이슈 #183(3-7) 스터디 풀이 탭: 내가 이 스터디에 낸 답변 목록. BFF 경로는 완료 조건 17(백엔드 deeps-server#57과 같은 꼴).
    { route: `GET ${S}/answers/me`, backend: 'GET /studies/s1/answers/me' },
    // 이슈 #188(3-8) 내 학습 목록·문제 하나. BFF 경로는 완료 조건 18(백엔드 deeps-server#60과 같은 꼴).
    { route: 'GET /api/users/me/learning', backend: 'GET /users/me/learning' },
    {
        route: 'GET /api/users/me/learning/deeps/[deepsId]',
        url: `/api/users/me/learning/deeps/${LD}`,
        backend: `GET /users/me/learning/deeps/${LD}`,
    },
    // 이슈 #192(3-10) 탐색 목록(백엔드 deeps-server#64와 같은 꼴)
    { route: 'GET /api/explore/studies', backend: 'GET /explore/studies' },
    { route: 'GET /api/users/me', backend: 'GET /users/me' },
    // 이슈 #158 7단계: 학습 잔디(최근 12주 활동 수)
    { route: 'GET /api/users/me/activity', backend: 'GET /users/me/activity' },
    // 이슈 #168: 이번 주 학습 리포트
    { route: 'GET /api/users/me/weekly-report', backend: 'GET /users/me/weekly-report' },
    // 이슈 #176(3-4) 퀘스트·코인 내역 읽기. BFF 경로는 백엔드(deeps-server#50)와 같은 꼴로 본다.
    { route: 'GET /api/users/me/quests', backend: 'GET /users/me/quests' },
    { route: 'GET /api/users/me/coin-transactions', backend: 'GET /users/me/coin-transactions' },
    // 이슈 #203(3-11) 연속 학습·복구(10코인)·배지·대표 배지(백엔드 3-11과 같은 꼴)
    { route: 'GET /api/users/me/streak', backend: 'GET /users/me/streak' },
    { route: 'POST /api/users/me/streak/recovery', backend: 'POST /users/me/streak/recovery' },
    { route: 'GET /api/users/me/badges', backend: 'GET /users/me/badges' },
    { route: 'PUT /api/users/me/badges/pinned', backend: 'PUT /users/me/badges/pinned', body: { code: null } },
    // 이슈 #206(3-12a) 닉네임 컬러 보유 읽기·적용·구매(백엔드 3-12와 같은 꼴). 
    { route: 'GET /api/users/me/cosmetics', backend: 'GET /users/me/cosmetics' },
    { route: 'PUT /api/users/me/cosmetics/nickname-color', backend: 'PUT /users/me/cosmetics/nickname-color', body: { code: null } },
    { route: 'POST /api/users/me/cosmetics/purchase', backend: 'POST /users/me/cosmetics/purchase', body: { kind: 'NICKNAME_COLOR', code: 'CRIMSON_PINK' } },
    // 이슈 #207(3-12b) 서비스 테마 적용(보유 읽기·구매는 위와 같은 경로)
    { route: 'PUT /api/users/me/cosmetics/theme', backend: 'PUT /users/me/cosmetics/theme', body: { code: 'MINT_TERMINAL' } },
    { route: 'DELETE /api/users/me', backend: 'DELETE /users/me' },
    // 이슈 #190(3-9) 프로필 이미지 올리기·지우기(완료 조건 19, 백엔드 deeps-server#62와 같은 꼴)
    { route: 'PUT /api/users/me/image', backend: 'PUT /users/me/image', multipart: 'image' },
    { route: 'DELETE /api/users/me/image', backend: 'DELETE /users/me/image' },
    {
        route: 'PATCH /api/users/me/nickname',
        backend: 'PATCH /users/me/nickname',
        body: { nickname: 'tester' },
    },
    {
        route: 'GET /api/users/me/nickname/check',
        url: '/api/users/me/nickname/check?nickname=tester',
        backend: 'GET /users/me/nickname/check',
    },
    // 이슈 #224 의견 보내기·관리자 의견함 목록·확인함(백엔드 deeps-server#89와 같은 꼴)
    { route: 'POST /api/feedback', backend: 'POST /feedback', body: { kind: 'BUG', content: '의견 (테스트)', pagePath: '/' } },
    { route: 'GET /api/admin/feedback', backend: 'GET /admin/feedback' },
    { route: 'PATCH /api/admin/feedback/[id]', url: `/api/admin/feedback/${FB}`, backend: `PATCH /admin/feedback/${FB}`, body: { checked: true } },
];

// 매트릭스에 넣지 않는 라우트. 이유를 함께 적는다.
const excluded = [
    'GET /api/auth/google', // 로그인 시작: e2e에서 확인
    'POST /api/auth/logout', // 로그아웃: 아래 별도 테스트
    'GET /auth/callback', // 로그인 콜백: e2e에서 확인
    'GET /api/studies/[studyId]/preview', // 의도가 문서에 없어 보류
];

const appDir = path.resolve(__dirname, '../../src/app');

function call(request: APIRequestContext, row: Row, refreshToken?: string) {
    const [method, route] = row.route.split(' ');
    const url = (row.url ?? route)
        .replace('[studyId]', 's1')
        .replace('[deepsId]', 'd1')
        .replace('[answerId]', 'a1')
        .replace('[hintId]', 'h1')
        .replace('[commentId]', 'c1')
        .replace('[userId]', 'u2');
    return request.fetch(url, {
        method,
        maxRedirects: 0,
        headers: refreshToken
            ? { Cookie: `refresh_token=${refreshToken}` }
            : undefined,
        data: row.body,
        multipart: row.multipart
            ? {
                  [row.multipart]: {
                      name: 'fake.png',
                      mimeType: 'image/png',
                      // PNG 머리 바이트. 프로필 이미지(#190)는 백엔드가 파일 내용으로 형식을 본다
                      buffer: Buffer.concat([Buffer.from('89504e470d0a1a0a', 'hex'), Buffer.from('fake')]),
                  },
              }
            : undefined,
    });
}

/** #188 표의 문제 하나 응답(내가 낸 문제) */
const LEARNING_DEEPS = {
    [LD]: learningDetail({
        deepsId: LD,
        studyId: 's1',
        studyTitle: 'fake 스터디',
        studyStatus: 'ENDED',
        isMember: false,
        title: 'fake 내 학습 문제',
        description: '<p>fake</p>',
        type: 'OX',
        ox: true,
        createdAt: '2030-03-01T00:00:00.000Z',
        expiredAt: '2030-03-04T00:00:00.000Z',
        revealed: true,
        explanation: '<p>fake 해설</p>',
    }),
};

/** #217 참여 성공 응답(support/bounty-shape.mjs 모양) */
const BOUNTY_JOIN_OK = { 'POST /studies/s1/deeps/d1/bounty/join': { joined: true, charged: 1, balance: 49, participantCount: 1 } };

/** #224 표의 의견 하나 */
const FEEDBACK_ROW: FakeFeedback = {
    id: FB,
    kind: 'BUG',
    content: '의견함 BFF 확인용 의견 (테스트)',
    pagePath: '/study/s1',
    createdAt: '2030-03-01T00:00:00.000Z',
    checkedAt: null,
    author: { nickname: '민트 (테스트)' },
};

const validSession = {
    redis: { 'token:refresh-valid': 'access-valid' },
    accessTokens: ['access-valid'],
    // #188: 내 학습 경로도 켜야 200(끄면 그 API가 없는 옛 백엔드처럼 404)
    myLearning: true,
    learningDeeps: LEARNING_DEEPS,
    // #176: 퀘스트·내역 경로는 코인 흉내를 켜야 200으로 답한다(끄면 그 API가 없는 옛 백엔드처럼 404).
    coins: true,
    // #183: 내 답변 목록도 켜야 200(끄면 그 API가 없는 옛 백엔드처럼 404)
    myAnswersList: true,
    // #190: 프로필 이미지 경로도 켜야 200(끄면 그 API가 없는 옛 백엔드처럼 404)
    imageEditable: true,
    // #192: 탐색 목록도 켜야 200(끄면 그 API가 없는 옛 백엔드처럼 404)
    explore: true,
    // #203: 연속 학습·배지 경로도 켜야 200(복구는 복구 대기 + 잔액 10 이상이어야 200)
    streakApi: true,
    streak: { state: 'RECOVERABLE' as const, days: 1 },
    // #206: 닉네임 컬러 경로도 켜야 200(구매는 잔액 1 이상이어야 200)
    cosmeticsApi: true,
    // #224: 의견 경로도 켜야 2xx이고, 의견함 둘은 관리자여야 200(아니면 404)
    feedbackApi: true,
    feedback: [FEEDBACK_ROW],
    user: { id: 'user-1', nickname: 'tester', coinBalance: 50, isAdmin: true },
    // #217: 참여 경로는 정해 둔 성공 응답으로 답한다(현상금 흉내 bountyApi는 끈 채, 상세 응답을 바꾸지 않으려고)
    mutations: BOUNTY_JOIN_OK,
};

test.describe('라우트 목록', () => {
    test('모든 라우트가 매트릭스나 제외 목록에 정확히 한 번 있다', () => {
        const listed = [...matrix.map((row) => row.route), ...excluded].sort();
        expect(discoverRoutes(appDir)).toEqual(listed);
    });

    test('새 라우트와 새 메서드를 찾아낸다', () => {
        const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'acceptance-routes-'));
        try {
            fs.mkdirSync(path.join(dir, 'api/(group)/[id]'), { recursive: true });
            fs.writeFileSync(
                path.join(dir, 'api/(group)/[id]/route.ts'),
                'export async function GET() {}\nexport const POST = GET;\n' +
                    'const h = GET;\nexport { h as DELETE };\n',
            );
            expect(discoverRoutes(dir)).toEqual([
                'DELETE /api/[id]',
                'GET /api/[id]',
                'POST /api/[id]',
            ]);
        } finally {
            fs.rmSync(dir, { recursive: true });
        }
    });
});

for (const row of matrix) {
    test.describe(row.route, () => {
        test('쿠키 없음: 401, 백엔드 호출 없음', async ({ request }) => {
            await resetFakes(validSession);
            const res = await call(request, row);
            expect(res.status()).toBe(401);
            expect((await readFakes()).calls).toEqual([]);
        });

        for (const rejectStatus of [401, 403]) {
            test(`만료·거부된 세션(${rejectStatus}): 401, 업무 API 호출 없음`, async ({
                request,
            }) => {
                await resetFakes({ ...validSession, rejectStatus });
                const res = await call(request, row, 'refresh-rejected');
                expect(res.status()).toBe(401);
                const state = await readFakes();
                expect(businessCalls(state)).toEqual([]);
                // 세션을 실제로 확인하고 거부했는지 본다(헛통과 방지).
                expect(state.calls.map((c) => [c.path, c.body])).toEqual([
                    ['/auth/token', { refreshToken: 'refresh-rejected' }],
                ]);
            });
        }

        test('유효 세션(캐시): Bearer로 올바른 백엔드 호출', async ({
            request,
        }) => {
            await resetFakes(validSession);
            const res = await call(request, row, 'refresh-valid');
            expect(res.ok()).toBe(true);
            const { calls } = await readFakes();
            expect(
                calls.map((c) => [`${c.method} ${c.path}`, c.authorization]),
            ).toEqual([[row.backend, 'Bearer access-valid']]);
        });

        test('유효 세션(토큰 재발급): 새 Bearer로 올바른 백엔드 호출', async ({
            request,
        }) => {
            await resetFakes({
                refreshTokens: {
                    'refresh-old': {
                        accessToken: 'access-new',
                        refreshToken: 'refresh-new',
                    },
                },
                accessTokens: ['access-new'],
                // #176: 퀘스트·내역 경로는 코인 흉내를 켜야 200(validSession과 같음)
                coins: true,
                myAnswersList: true,
                myLearning: true,
                learningDeeps: LEARNING_DEEPS,
                imageEditable: true,
                explore: true,
                streakApi: true,
                streak: { state: 'RECOVERABLE', days: 1 },
                cosmeticsApi: true,
                feedbackApi: true,
                feedback: [FEEDBACK_ROW],
                user: { id: 'user-1', nickname: 'tester', coinBalance: 50, isAdmin: true },
                mutations: BOUNTY_JOIN_OK,
            });
            const res = await call(request, row, 'refresh-old');
            expect(res.ok()).toBe(true);
            const calls = businessCalls(await readFakes());
            expect(
                calls.map((c) => [`${c.method} ${c.path}`, c.authorization]),
            ).toEqual([[row.backend, 'Bearer access-new']]);
        });

        for (const status of [403, 404]) {
            test(`백엔드 ${status}를 그대로 전달`, async ({ request }) => {
                await resetFakes({ ...validSession, forcedStatus: status });
                const res = await call(request, row, 'refresh-valid');
                expect(res.status()).toBe(status);
                const { calls } = await readFakes();
                expect(calls.map((c) => `${c.method} ${c.path}`)).toEqual([
                    row.backend,
                ]);
            });
        }
    });
}

// 이슈 #182 완료 조건 4(백엔드 deeps-server#56): 문제 목록·멤버 목록 읽기의 공용 멤버 확인.
// 위 표의 "백엔드 403·404를 그대로 전달"(forcedStatus)에 더해, 백엔드 assertStudyMember와 같은 문구·경우로
// 상태가 그대로 오고 목록이 섞여 오지 않는지, 멤버에게는 응답이 그대로인지 본다.
test.describe('#182 스터디 읽기 멤버 확인: 문제 목록·멤버 목록 BFF', () => {
    const LISTS = {
        deeps: [{ id: 'd1', title: 'fake 문제', creator: { nickname: 'fake', profileImageUrl: '' }, isSubmitted: false }],
        members: [{ id: 'u1', nickname: 'fake', profileImageUrl: '', isHost: true, totalLikesReceived: 3, activityLogs: [] }],
    };
    const fakes = (access?: 'nonMember' | 'missing' | 'archived') => ({
        ...validSession,
        studyReadAuth: true,
        studyAccess: (access ? { s1: access } : {}) as Record<string, 'nonMember' | 'missing' | 'archived'>,
        responses: { '/studies/s1/deeps': LISTS.deeps, '/studies/s1/members': LISTS.members },
    });

    for (const list of ['deeps', 'members'] as const) {
        for (const [access, status] of [
            ['nonMember', 403],
            ['missing', 404],
            ['archived', 404],
        ] as const) {
            test(`GET /api/studies/[studyId]/${list}: ${access} → ${status}, 목록 없음`, async ({ request }) => {
                await resetFakes(fakes(access));
                const res = await request.get(`/api/studies/s1/${list}`, {
                    maxRedirects: 0,
                    headers: { Cookie: 'refresh_token=refresh-valid' },
                });
                expect(res.status()).toBe(status);
                expect(await res.text()).not.toContain('fake 문제');
                expect(await res.text()).not.toContain('totalLikesReceived');
                expect(businessCalls(await readFakes()).map((c) => `${c.method} ${c.path}`)).toEqual([
                    `GET /studies/s1/${list}`,
                ]);
            });
        }

        test(`GET /api/studies/[studyId]/${list}: 멤버 → 200, 백엔드 응답 그대로`, async ({ request }) => {
            await resetFakes(fakes());
            const res = await request.get(`/api/studies/s1/${list}`, {
                maxRedirects: 0,
                headers: { Cookie: 'refresh_token=refresh-valid' },
            });
            expect(res.status()).toBe(200);
            expect(await res.json()).toEqual(LISTS[list]);
        });
    }
});

// 이슈 #183 완료 조건 17: 내 답변 목록 BFF는 cursor·limit을 백엔드에 그대로 넘기고, 백엔드 상태·message를 그대로 전달한다.
test.describe('#183 내 답변 목록 BFF: 쿼리·상태·message 전달', () => {
    const fakes = (extra: object = {}) => ({
        ...validSession,
        myAnswersList: true,
        myAnswers: {
            s1: [
                {
                    answerId: '00000000-0000-4000-8000-000000000001',
                    deepsId: 'd1',
                    title: 'fake 문제',
                    type: 'OX',
                    submittedAt: '2030-03-01T00:00:00.000Z',
                    revealed: true,
                    result: 'CORRECT',
                    recommendCount: 2,
                    commentCount: 1,
                    content: 'O',
                    lateSolved: false,
                } satisfies FakeMyAnswer,
            ],
        },
        ...extra,
    });
    const get = (request: APIRequestContext, query: string) =>
        request.get(`/api/studies/s1/answers/me${query}`, {
            maxRedirects: 0,
            headers: { Cookie: 'refresh_token=refresh-valid' },
        });

    test('cursor·limit을 그대로 넘기고 응답 본문을 그대로 돌려준다', async ({ request }) => {
        await resetFakes(fakes());
        const cursor = Buffer.from('1900000000000:00000000-0000-4000-8000-000000000009', 'utf8').toString('base64url');
        const res = await get(request, `?cursor=${cursor}&limit=7`);
        expect(res.status()).toBe(200);
        const calls = businessCalls(await readFakes());
        expect(calls.map((c) => `${c.method} ${c.path}`)).toEqual(['GET /studies/s1/answers/me']);
        const q = new URLSearchParams(calls[0].search);
        expect(q.get('cursor')).toBe(cursor);
        expect(q.get('limit')).toBe('7');
        const body = await res.json();
        expect(body.nextCursor).toBeNull();
        expect(body.items).toHaveLength(1);
        expect(body.items[0]).toMatchObject({ title: 'fake 문제', content: 'O', commentCount: 1 });
    });

    for (const [name, query, extra, status, message] of [
        ['limit 400', '?limit=99', {}, 400, 'limit은 1부터 50까지의 정수여야 합니다.'],
        ['cursor 400', '?cursor=zz', {}, 400, 'cursor 형식이 올바르지 않습니다.'],
        ['멤버 아님 403', '', { studyAccess: { s1: 'nonMember' } }, 403, '스터디 멤버만 이용할 수 있습니다.'],
        ['없는 스터디 404', '', { studyAccess: { s1: 'missing' } }, 404, '존재하지 않는 스터디입니다.'],
    ] as const) {
        test(`${name}: 상태와 message를 그대로 전달`, async ({ request }) => {
            await resetFakes(fakes(extra));
            const res = await get(request, query);
            expect(res.status()).toBe(status);
            expect(await res.text()).toContain(message);
            expect(await res.text()).not.toContain('fake 문제');
        });
    }
});

// 이슈 #188 완료 조건 18: 내 학습 BFF 둘은 kind·cursor·limit을 백엔드에 그대로 넘기고, 백엔드 상태·message를 그대로 전달한다.
// 백엔드에 API가 없으면(옛 백엔드 404) 그 404도 그대로다(조건 19의 화면 처리는 my-learning.spec.ts).
test.describe('#188 내 학습 BFF: 쿼리·상태·message 전달', () => {
    const ITEM: FakeLearningItem = {
        deepsId: '00000000-0000-4000-8000-000000000001',
        studyId: 's1',
        studyTitle: 'fake 스터디',
        studyStatus: 'IN_PROGRESS',
        isMember: true,
        title: 'fake 낸 문제',
        type: 'OX',
        at: '2030-03-01T00:00:00.000Z',
        expiredAt: '2030-03-04T00:00:00.000Z',
        revealed: true,
        result: null,
        content: null,
        lateSolved: false,
    };
    const fakes = (extra: object = {}) => ({
        ...validSession,
        learning: { answered: [], created: [ITEM] },
        ...extra,
    });
    const get = (request: APIRequestContext, url: string) =>
        request.get(url, { maxRedirects: 0, headers: { Cookie: 'refresh_token=refresh-valid' } });

    test('목록: kind·cursor·limit을 그대로 넘기고 응답 본문을 그대로 돌려준다', async ({ request }) => {
        await resetFakes(fakes());
        const cursor = Buffer.from('1900000000000:00000000-0000-4000-8000-000000000009', 'utf8').toString('base64url');
        const res = await get(request, `/api/users/me/learning?kind=created&cursor=${cursor}&limit=7`);
        expect(res.status()).toBe(200);
        const calls = businessCalls(await readFakes());
        expect(calls.map((c) => `${c.method} ${c.path}`)).toEqual(['GET /users/me/learning']);
        const q = new URLSearchParams(calls[0].search);
        expect(q.get('kind')).toBe('created');
        expect(q.get('cursor')).toBe(cursor);
        expect(q.get('limit')).toBe('7');
        expect(await res.json()).toEqual({ items: [ITEM], nextCursor: null });
    });

    test('문제 하나: 응답 본문을 그대로 돌려준다', async ({ request }) => {
        await resetFakes(fakes());
        const res = await get(request, `/api/users/me/learning/deeps/${LD}`);
        expect(res.status()).toBe(200);
        expect(await res.json()).toEqual(LEARNING_DEEPS[LD]);
        expect(businessCalls(await readFakes()).map((c) => `${c.method} ${c.path}`)).toEqual([`GET /users/me/learning/deeps/${LD}`]);
    });

    for (const [name, url, extra, status, message] of [
        ['kind 400', '/api/users/me/learning?kind=nope', {}, 400, LEARNING_MSG.kind],
        ['limit 400', '/api/users/me/learning?limit=99', {}, 400, LEARNING_MSG.limit],
        ['cursor 400', '/api/users/me/learning?cursor=zz', {}, 400, LEARNING_MSG.cursor],
        ['deepsId UUID 아님 400', '/api/users/me/learning/deeps/not-a-uuid', {}, 400, LEARNING_MSG.uuid],
        ['남의·없는 문제 404', '/api/users/me/learning/deeps/00000000-0000-4000-8000-000000000999', {}, 404, LEARNING_MSG.notFound],
        ['목록 API 없음 404', '/api/users/me/learning', { myLearning: false }, 404, 'Cannot GET /users/me/learning'],
        ['문제 하나 API 없음 404', `/api/users/me/learning/deeps/${LD}`, { myLearning: false }, 404, `Cannot GET /users/me/learning/deeps/${LD}`],
    ] as const) {
        test(`${name}: 상태와 message를 그대로 전달`, async ({ request }) => {
            await resetFakes(fakes(extra));
            const res = await get(request, url);
            expect(res.status()).toBe(status);
            expect(await res.text()).toContain(message);
            expect(await res.text()).not.toContain('fake 낸 문제');
        });
    }
});

// 이슈 #192 API 모양: 탐색 목록 BFF는 q·cursor·limit만 글자 그대로 백엔드에 넘기고, 백엔드 상태·message를 그대로 전달한다.
test.describe('#192 탐색 목록 BFF: 쿼리·상태·message 전달', () => {
    const STUDY: FakeExploreStudy = {
        id: '00000000-0000-4000-8000-000000000001',
        title: 'BFF 시험 스터디 (테스트)',
        description: null,
        tags: ['react'],
        startDate: '2030-03-01',
        endDate: '2030-06-30',
        status: 'IN_PROGRESS',
        currentMemberCount: 2,
        maxMemberCount: 4,
        isMember: false,
        hasPassword: true,
        createdAt: '2030-02-01T00:00:00.000Z',
    };
    const get = async (request: APIRequestContext, query: string, extra: object = {}) => {
        await resetFakes({ ...validSession, exploreStudies: [STUDY], ...extra });
        return request.get(`/api/explore/studies${query}`, { maxRedirects: 0, headers: { Cookie: 'refresh_token=refresh-valid' } });
    };
    const sent = async () => {
        const calls = businessCalls(await readFakes());
        expect(calls.map((c) => `${c.method} ${c.path}`)).toEqual(['GET /explore/studies']);
        return Object.fromEntries(new URLSearchParams(calls[0].search));
    };

    test('q·cursor·limit만 넘기고 응답 본문을 그대로 돌려준다', async ({ request }) => {
        const cursor = Buffer.from('1900000000000:00000000-0000-4000-8000-000000000009', 'utf8').toString('base64url');
        const res = await get(request, `?q=react&cursor=${cursor}&limit=7&userId=u2&sort=popular`);
        expect(res.status()).toBe(200);
        expect(await sent()).toEqual({ q: 'react', cursor, limit: '7' });
        const item: Partial<FakeExploreStudy> = { ...STUDY };
        delete item.createdAt;
        expect(await res.json()).toEqual({ items: [item], nextCursor: null });
    });

    for (const q of ['100%', 'a&limit=1', 'C#', 'C++', 'a\\b', `'"<script>`, '%2F', '🚀 로켓']) {
        test(`검색어를 글자 그대로 넘긴다: ${q}`, async ({ request }) => {
            const res = await get(request, `?q=${encodeURIComponent(q)}`);
            expect(res.status()).toBe(200);
            expect(await sent()).toEqual({ q });
        });
    }

    for (const [name, query, extra, status, message] of [
        ['51자 400', `?q=${'a'.repeat(51)}`, {}, 400, EXPLORE_MSG.query],
        ['limit 400', '?limit=51', {}, 400, EXPLORE_MSG.limit],
        ['cursor 400', '?cursor=zz', {}, 400, EXPLORE_MSG.cursor],
        ['목록 API 없음 404', '', { explore: false }, 404, 'Cannot GET /explore/studies'],
        ['message 없는 500', '', { errors: { 'GET /explore/studies': { status: 500, body: {} } } }, 500, '탐색 목록을 불러오지 못했어요.'],
    ] as const) {
        test(`${name}: 상태와 message`, async ({ request }) => {
            const res = await get(request, query, extra);
            expect(res.status()).toBe(status);
            expect((await res.json()).message).toBe(message);
        });
    }
});

// 이슈 #224 BFF: 의견 보내기·의견함 목록·확인함. 토큰 없으면 401 "Unauthorized", 쿼리는 cursor·limit·checked만,
// 백엔드 상태·문구는 그대로, 문구가 없거나 연결이 끊기면 기본 문구.
test.describe('#224 의견 BFF: 본문·쿼리·상태·문구 전달', () => {
    const LIST = '/api/admin/feedback';
    const ITEM = `${LIST}/${FB}`;
    const SEND = '/api/feedback';
    const BODY = { kind: 'SUGGESTION', content: '바라는 기능 (테스트)', pagePath: '/study/s1' };
    const cookie = { Cookie: 'refresh_token=refresh-valid' };
    const nest = (status: number, message: string) => ({ status, body: { statusCode: status, message, error: 'Error' } });
    const ask = (request: APIRequestContext, method: string, url: string, data?: object, headers: Record<string, string> = cookie) =>
        request.fetch(url, { method, maxRedirects: 0, headers, data });
    const sent = async () => businessCalls(await readFakes());
    const other = (n: number, o: Partial<FakeFeedback> = {}): FakeFeedback => ({
        ...FEEDBACK_ROW,
        id: `00000000-0000-4000-8000-0000000224${String(n).padStart(2, '0')}`,
        createdAt: new Date(Date.UTC(2030, 1, 28) - n * 3_600_000).toISOString(),
        ...o,
    });

    test('깨진 JSON을 보내거나 보내기가 실패해도 의견 내용이 서버 로그에 남지 않는다', async ({ request }) => {
        const secret = 'QA의견내용표식';
        const log = watchAppLog();
        await resetFakes({ ...validSession, errors: { 'POST /feedback': nest(500, secret), 'GET /users/me': { status: 503, body: {} } } });
        for (const [method, url] of [['POST', SEND], ['PATCH', ITEM]] as const) {
            for (const raw of [secret, `{"content":"${secret}`]) {
                const res = await request.fetch(url, { method, headers: { ...cookie, 'Content-Type': 'application/json' }, data: Buffer.from(raw) });
                expect(res.status(), `${method} ${raw}`).toBeGreaterThanOrEqual(400);
            }
        }
        expect((await ask(request, 'POST', SEND, { ...BODY, content: secret })).status()).toBe(500);
        // 뒤이어 꼭 남는 기록(내 정보 조회 실패)이 보이면 앞의 기록도 다 쓰인 것이다
        await request.get('/admin/feedback', { headers: cookie, maxRedirects: 0 });
        expect(await log.waitFor(['내 정보 조회 실패'])).not.toContain(secret);
    });

    for (const [method, url, body] of [
        ['POST', SEND, BODY],
        ['GET', LIST, undefined],
        ['PATCH', ITEM, { checked: true }],
    ] as const) {
        test(`${method} ${url}: 토큰이 없으면 401 { message: "Unauthorized" }, 백엔드 호출 없음`, async ({ request }) => {
            await resetFakes(validSession);
            const res = await ask(request, method, url, body, {});
            expect(res.status()).toBe(401);
            expect(await res.json()).toEqual({ message: 'Unauthorized' });
            expect((await readFakes()).calls).toEqual([]);
        });
    }

    test('보내기: 본문을 그대로 넘기고 응답 본문을 그대로 돌려준다', async ({ request }) => {
        await resetFakes({ ...validSession, feedback: [] });
        const res = await ask(request, 'POST', SEND, BODY);
        expect(res.ok()).toBe(true);
        const state = await readFakes();
        expect(businessCalls(state).map((c) => [c.method, c.path, c.body])).toEqual([['POST', '/feedback', BODY]]);
        expect(state.feedback, '전제: 저장됨').toHaveLength(1);
        expect(await res.json()).toEqual({ id: state.feedback[0].id, createdAt: state.feedback[0].createdAt });
    });

    test('목록: cursor·limit·checked만 넘기고 응답 본문을 그대로 돌려준다', async ({ request }) => {
        const rows = [other(1), other(2), other(3, { checkedAt: '2030-03-02T00:00:00.000Z' }), other(4, { author: null, pagePath: null })];
        await resetFakes({ ...validSession, feedback: rows });
        const cursor = encodeCursor(rows[0]);
        const res = await ask(request, 'GET', `${LIST}?cursor=${cursor}&limit=1&checked=false&view=unread&userId=u2&kind=BUG`);
        expect(res.status()).toBe(200);
        const calls = await sent();
        expect(calls.map((c) => `${c.method} ${c.path}`)).toEqual(['GET /admin/feedback']);
        expect(Object.fromEntries(new URLSearchParams(calls[0].search))).toEqual({ cursor, limit: '1', checked: 'false' });
        expect(await res.json()).toEqual({ items: [rows[1]], nextCursor: encodeCursor(rows[1]), uncheckedCount: 3, totalCount: 4 });
    });

    test('확인함: 본문을 그대로 넘기고 응답 본문을 그대로 돌려준다(켜기·끄기)', async ({ request }) => {
        await resetFakes({ ...validSession, feedback: [FEEDBACK_ROW, other(1)] });
        for (const checked of [true, false]) {
            const res = await ask(request, 'PATCH', ITEM, { checked });
            expect(res.status()).toBe(200);
            const state = await readFakes();
            const last = businessCalls(state).at(-1);
            expect([last?.method, last?.path, last?.body]).toEqual(['PATCH', `/admin/feedback/${FB}`, { checked }]);
            const { checkedAt } = state.feedback.find((f) => f.id === FB) as FakeFeedback;
            expect(Boolean(checkedAt), '전제: 저장됨').toBe(checked);
            expect(await res.json()).toEqual({ id: FB, checkedAt, uncheckedCount: checked ? 1 : 2 });
        }
    });

    const MISSING = '00000000-0000-4000-8000-000000000999';
    for (const [name, method, url, body, extra, status, message] of [
        ['보내기 빈 내용 400', 'POST', SEND, { ...BODY, content: '  ' }, {}, 400, FEEDBACK_MSG.empty],
        ['보내기 429', 'POST', SEND, BODY, { errors: { 'POST /feedback': nest(429, FEEDBACK_MSG.tooOften) } }, 429, FEEDBACK_MSG.tooOften],
        ['보내기 문구 있는 500', 'POST', SEND, BODY, { errors: { 'POST /feedback': nest(500, 'Internal server error') } }, 500, 'Internal server error'],
        ['보내기 문구 있는 503', 'POST', SEND, BODY, { errors: { 'POST /feedback': nest(503, '점검 중이에요. (테스트)') } }, 503, '점검 중이에요. (테스트)'],
        ['목록 cursor 400', 'GET', `${LIST}?cursor=zz`, undefined, {}, 400, FEEDBACK_MSG.cursor],
        ['목록 관리자 아님 404', 'GET', LIST, undefined, { user: { id: 'user-1', nickname: 'tester' } }, 404, 'Cannot GET /admin/feedback'],
        ['확인함 관리자 아님 404', 'PATCH', ITEM, { checked: true }, { user: { id: 'user-1', nickname: 'tester', isAdmin: false } }, 404, `Cannot PATCH /admin/feedback/${FB}`],
        ['확인함 없는 의견 404', 'PATCH', `${LIST}/${MISSING}`, { checked: true }, {}, 404, FEEDBACK_MSG.notFound],
    ] as const) {
        test(`${name}: 상태와 문구를 그대로 전달`, async ({ request }) => {
            await resetFakes({ ...validSession, ...extra });
            const res = await ask(request, method, url, body);
            expect(res.status()).toBe(status);
            const out = await res.json();
            expect(out.message).toBe(message);
            expect(JSON.stringify(out), '의견이 섞여 오지 않음').not.toContain(FEEDBACK_ROW.content);
        });
    }

    for (const [name, method, url, body, path, message] of [
        ['보내기', 'POST', SEND, BODY, '/feedback', '의견을 보내지 못했어요. 잠시 후 다시 시도해 주세요.'],
        ['목록', 'GET', LIST, undefined, '/admin/feedback', '의견을 불러오지 못했어요.'],
        ['확인함', 'PATCH', ITEM, { checked: true }, `/admin/feedback/${FB}`, '확인 표시를 바꾸지 못했어요. 잠시 후 다시 시도해 주세요.'],
    ] as const) {
        test(`${name} 기본 문구: 문구 없는 500은 500, 백엔드 연결이 끊기면 5xx`, async ({ request }) => {
            await resetFakes({ ...validSession, errors: { [`${method} ${path}`]: { status: 500, body: {} } } });
            const res = await ask(request, method, url, body);
            expect(res.status()).toBe(500);
            expect((await res.json()).message).toBe(message);

            await resetFakes({ ...validSession, failures: { [path]: 'drop' } });
            const dropped = await ask(request, method, url, body);
            expect(dropped.status()).toBeGreaterThanOrEqual(500);
            expect((await dropped.json()).message).toBe(message);
        });
    }
});

test('로그아웃: 백엔드에 알리고 세션과 쿠키를 지운다', async ({ request }) => {
    await resetFakes(validSession);
    const res = await request.post('/api/auth/logout', {
        headers: { Cookie: 'refresh_token=refresh-valid' },
    });
    expect(res.ok()).toBe(true);
    expect(res.headers()['set-cookie']).toMatch(
        /refresh_token=;.*(Max-Age=0|Expires=Thu, 01 Jan 1970)/i,
    );
    const state = await readFakes();
    expect(state.redis).toEqual({});
    expect(
        state.calls.map((c) => [
            `${c.method} ${c.path}`,
            c.authorization,
            c.body,
        ]),
    ).toEqual([
        [
            'POST /auth/logout',
            'Bearer access-valid',
            { refreshToken: 'refresh-valid' },
        ],
    ]);
});
