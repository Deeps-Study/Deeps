// 이슈 #194 "한동안 쉬었다가 페이지를 열면 잠시 뒤 로그인이 풀리는 문제" 인수 테스트(완료 조건 1~11).
// 밖에서 보이는 것(응답의 Set-Cookie, 화면, 가짜 백엔드·세션 저장소 호출)만 본다.
//
// 상태 만들기(시간을 기다리지 않는다)
// - 갱신 필요: 세션 저장소에 이전 토큰 키가 없고, 백엔드가 이전 토큰을 새 토큰으로 바꿔 준다.
// - 이전 정보가 통하지 않음(expireOld): 이전 토큰이 든 세션 저장소 키를 모두 지우고 백엔드도 이전 토큰을 거부한다.
//   가짜 서버는 만료 시간을 흉내 내지 않으므로 이 단계가 없으면 헛통과한다.
import type { APIRequestContext, APIResponse, BrowserContext, Page, Response } from '@playwright/test';
import { test, expect } from './support/browser';
import { watchAppLog } from './support/app-log';
import { APP_URL, BROWSER_URL } from './support/env';
import { row } from './support/explore';
import { patchFakes, readFakes, resetFakes, type FakeState } from './support/fakes';
import { card, cardArrow, HOME_TITLE } from './support/home';
import { clickUntilUrl } from './support/hydration';
import { learningDetail } from './support/my-learning-shape.mjs';
import { member, studyDetail, studyFakes } from './support/study';

const OLD = 'OLDRT194q7x-head-OLDRT194z9k';
const NEW = 'NEWRT194q7x-head-NEWRT194z9k';
const ACCESS0 = 'ACC0T194q7x';
const ACCESS = 'ACCT194q7x-head-ACCT194z9k';
const REJECTED = 'REJECTED194';

const S = 'study-1';
const Q = 'q-a';
const LD = '00000000-0000-4000-8000-000000000194';
const STUDY = '갱신 확인 스터디 (테스트)';
const QUIZ = '갱신 확인 문제 (테스트)';
const ITEM = '갱신 확인 학습 문제 (테스트)';
const EXPLORE_ROW = '갱신 확인 탐색 스터디 (테스트)';

const STUDY_PATH = `/study/${S}`;
const QUIZ_PATH = `${STUDY_PATH}/quiz/${Q}`;
const CREATE_PATH = `${STUDY_PATH}/create-quiz`;
const ITEM_PATH = `/my-learning/${LD}`;

const h1 = (page: Page, name: string) => page.getByRole('heading', { level: 1, name, exact: true });
const h3 = (page: Page, name: string) => page.getByRole('heading', { level: 3, name, exact: true });

/** 7개 화면과 "정상으로 나옴"의 기준(데이터가 화면에 보임) */
const SCREENS: { name: string; path: string; ready: (page: Page) => Promise<void> }[] = [
    {
        name: '홈',
        path: '/',
        ready: async (page) => {
            await expect(h1(page, HOME_TITLE)).toBeVisible();
            await expect(card(page, STUDY)).toBeVisible();
        },
    },
    { name: '스터디 개요', path: STUDY_PATH, ready: async (page) => expect(h1(page, STUDY)).toBeVisible() },
    { name: '문제 풀기', path: QUIZ_PATH, ready: async (page) => expect(h1(page, QUIZ)).toBeVisible() },
    { name: '문제 만들기', path: CREATE_PATH, ready: async (page) => expect(h1(page, '문제 출제하기')).toBeVisible() },
    { name: '내 학습 목록', path: '/my-learning', ready: async (page) => expect(h3(page, ITEM)).toBeVisible() },
    { name: '내 학습 문제 하나', path: ITEM_PATH, ready: async (page) => expect(h1(page, ITEM)).toBeVisible() },
    { name: '탐색', path: '/explore', ready: async (page) => expect(h3(page, EXPLORE_ROW)).toBeVisible() },
];

function world(extra: Partial<FakeState> = {}): Partial<FakeState> {
    const quiz = { id: Q, title: QUIZ, creator: '출제자 (테스트)', expiredAt: '2099-01-01T00:00:00.000Z', isSubmitted: false, isCreator: false };
    const base = studyFakes({
        quizzes: [quiz],
        memberList: [{ id: 'user-1', nickname: 'tester', isHost: false, likes: 1 }],
    });
    const detail = { ...studyDetail({ memberCount: 1 }), title: STUDY, startDate: '2020-01-01', endDate: '2099-12-31' };
    const at = '2030-01-02T00:00:00.000Z';
    const item = {
        // 참여 중인 진행 스터디의 문제는 문제 화면으로 넘어가므로, 읽기 전용으로 열리는 끝난 스터디의 문제다.
        deepsId: LD, studyId: S, studyTitle: STUDY, studyStatus: 'ENDED' as const, isMember: false,
        title: ITEM, type: 'OX' as const, at, expiredAt: at, revealed: true, content: null, lateSolved: false,
    };
    return {
        ...base,
        studies: [detail],
        responses: {
            ...base.responses,
            [`/studies/${S}`]: detail,
            [`/studies/${S}/preview`]: detail,
            [`/studies/${S}/members`]: [member({ id: 'user-1', nickname: 'tester', isHost: false, likes: 1 })],
        },
        myLearning: true,
        learning: { answered: [{ ...item, result: 'CORRECT' }], created: [] },
        learningDeeps: {
            [LD]: learningDetail({ ...item, description: '<p>본문 (테스트)</p>', ox: true, createdAt: at }),
        },
        explore: true,
        exploreStudies: [row(1, { title: EXPLORE_ROW })],
        ...extra,
    };
}

/** 갱신이 필요 없는 상태 */
const fresh = (extra: Partial<FakeState> = {}) =>
    world({ redis: { [`token:${OLD}`]: ACCESS0 }, accessTokens: [ACCESS0, ACCESS], refreshTokens: {}, ...extra });
/** 갱신이 필요한 상태 */
const stale = (extra: Partial<FakeState> = {}) =>
    world({
        redis: {},
        accessTokens: [ACCESS0, ACCESS],
        refreshTokens: { [OLD]: { accessToken: ACCESS, refreshToken: NEW } },
        ...extra,
    });
/** 열려 있는 화면은 그대로 두고 갱신이 필요한 상태로 바꾼다. */
const makeStale = () =>
    patchFakes({ redis: { [`token:${OLD}`]: null }, refreshTokens: { [OLD]: { accessToken: ACCESS, refreshToken: NEW } } });

async function expireOld() {
    const { redis } = await readFakes();
    await patchFakes({
        redis: Object.fromEntries(Object.keys(redis).filter((k) => k.includes(OLD)).map((k) => [k, null])),
        refreshTokens: { [OLD]: null },
    });
}

const signIn = (context: BrowserContext, value = OLD) =>
    context.addCookies([{ name: 'refresh_token', value, url: BROWSER_URL }]);
const cookieValue = async (context: BrowserContext) =>
    (await context.cookies()).find((c) => c.name === 'refresh_token')?.value;

const tokenCalls = async () => (await readFakes()).calls.filter((c) => c.path === '/auth/token');

/** 응답의 refresh_token Set-Cookie 줄 */
const apiCookies = (res: APIResponse) =>
    res.headersArray().filter((h) => h.name.toLowerCase() === 'set-cookie' && h.value.startsWith('refresh_token=')).map((h) => h.value);
const pageCookies = async (res: Response | null) =>
    (await res!.headerValues('set-cookie')).flatMap((v) => v.split('\n')).filter((v) => v.startsWith('refresh_token='));
function expectNewCookie(lines: string[], value = NEW) {
    expect(lines.map((l) => l.split(';')[0]), '응답이 저장하는 로그인 쿠키').toEqual([`refresh_token=${value}`]);
}

/** /api 요청을 붙잡는다. 화면 응답 말고 다른 요청이 새 쿠키를 저장해 통과하는 것을 막는다. */
async function holdApi(page: Page) {
    let release = () => {};
    const gate = new Promise<void>((resolve) => (release = resolve));
    await page.route(
        (url) => url.origin === BROWSER_URL && url.pathname.startsWith('/api/'),
        async (route) => {
            await gate;
            await route.continue().catch(() => undefined);
        },
    );
    return () => release();
}

async function expectSignedIn(page: Page) {
    await expect(page).not.toHaveURL(/\/login/);
    await expect(page.getByRole('alertdialog', { name: '로그인 세션이 만료되었어요' })).toHaveCount(0);
}

/** 화면에서 저장 요청을 보낸다(브라우저 쿠키 사용). */
async function save(page: Page) {
    const status = await page.evaluate(
        async (url) =>
            (await fetch(url, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: '{"rule":"저장 확인 (테스트)"}' })).status,
        `/api/studies/${S}`,
    );
    expect(status, '저장 요청').toBe(200);
}

const get = (request: APIRequestContext, path: string, token?: string, headers: Record<string, string> = {}) =>
    request.get(APP_URL + path, {
        headers: { ...(token ? { Cookie: `refresh_token=${token}` } : {}), ...headers },
        maxRedirects: 0,
    });

const menu = (page: Page, name: string) => page.getByRole('link', { name, exact: true }).filter({ visible: true }).first();

test.describe('조건 1: 갱신이 필요한 상태로 열면 화면이 정상이고 그 응답으로 새 쿠키가 저장된다', () => {
    for (const { name, path, ready } of SCREENS) {
        test(name, async ({ page, context }) => {
            await resetFakes(stale());
            await signIn(context);
            const release = await holdApi(page);
            const res = await page.goto(path);
            expect(res?.status()).toBe(200);
            expectNewCookie(await pageCookies(res));
            expect(await cookieValue(context)).toBe(NEW);
            release();
            await ready(page);
            await expectSignedIn(page);
        });
    }
});

test.describe('조건 2: 그 뒤 이전 로그인 정보가 통하지 않아도 새로고침·이동·저장이 정상', () => {
    for (const { name, path, ready } of SCREENS) {
        test(name, async ({ page, context }) => {
            await resetFakes(stale());
            await signIn(context);
            const release = await holdApi(page);
            await page.goto(path);
            await expireOld();
            release();
            await ready(page);
            await expectSignedIn(page);

            await page.reload();
            await ready(page);
            await expectSignedIn(page);

            await page.goto(path === '/' ? '/my-learning' : '/');
            await expect(path === '/' ? h3(page, ITEM) : h1(page, HOME_TITLE)).toBeVisible();
            await expectSignedIn(page);

            await save(page);
        });
    }
});

/** 화면 안의 링크·버튼 이동. from은 갱신이 필요 없는 상태에서 연다. */
const MOVES: { name: string; from: string; to: string; go: (page: Page) => Promise<void> }[] = [
    { name: '홈(메뉴)', from: '/my-learning', to: '/', go: (p) => clickUntilUrl(p, menu(p, '홈'), `${BROWSER_URL}/`) },
    { name: '내 학습 목록(메뉴)', from: '/', to: '/my-learning', go: (p) => clickUntilUrl(p, menu(p, '내 학습'), `${BROWSER_URL}/my-learning`) },
    { name: '탐색(메뉴)', from: '/', to: '/explore', go: (p) => clickUntilUrl(p, menu(p, '탐색'), `${BROWSER_URL}/explore`) },
    { name: '스터디 개요(홈 카드)', from: '/', to: STUDY_PATH, go: (p) => clickUntilUrl(p, cardArrow(p, STUDY).first(), BROWSER_URL + STUDY_PATH) },
    { name: '문제 풀기(문제 행)', from: STUDY_PATH, to: QUIZ_PATH, go: (p) => clickUntilUrl(p, p.getByText(QUIZ).first(), BROWSER_URL + QUIZ_PATH) },
    {
        name: '문제 만들기(출제 버튼)',
        from: STUDY_PATH,
        to: CREATE_PATH,
        go: (p) =>
            clickUntilUrl(
                p,
                p.getByRole('button', { name: '문제 출제하기' }).or(p.getByRole('link', { name: '문제 출제하기' })).filter({ visible: true }).first(),
                BROWSER_URL + CREATE_PATH,
            ),
    },
    {
        name: '내 학습 문제 하나(카드 링크)',
        from: '/my-learning',
        to: ITEM_PATH,
        go: (p) => clickUntilUrl(p, p.locator(`a[href="${ITEM_PATH}"]`).first(), BROWSER_URL + ITEM_PATH),
    },
];

test.describe('조건 3: 화면 안의 링크로 이동해도 새 쿠키가 저장되고 로그인이 유지된다', () => {
    for (const { name, from, to, go } of MOVES) {
        test(name, async ({ page, context }) => {
            const screen = (path: string) => SCREENS.find((s) => s.path === path)!;
            await resetFakes(fresh());
            await signIn(context);
            await page.goto(from);
            await screen(from).ready(page);
            await page.waitForLoadState('networkidle');

            const release = await holdApi(page);
            await makeStale();
            await go(page);
            await expect.poll(() => cookieValue(context), { message: '이동 응답으로 저장된 쿠키' }).toBe(NEW);
            await expireOld();
            release();
            await screen(to).ready(page);
            await expectSignedIn(page);

            const next = to === '/' ? '/my-learning' : '/';
            await goByMenu(page, next);
            await screen(next).ready(page);
            await expectSignedIn(page);
            await save(page);
        });
    }
});

/** 메뉴 링크로 홈 또는 내 학습에 간다(문제 화면처럼 메뉴가 없으면 주소로 간다). */
async function goByMenu(page: Page, path: '/' | '/my-learning') {
    const link = menu(page, path === '/' ? '홈' : '내 학습');
    if (await link.count()) await clickUntilUrl(page, link, BROWSER_URL + path);
    else await page.goto(path);
}

test.describe('조건 4: 페이지와 /api 요청이 동시에 와도 모두 성공하고 로그인이 유지된다', () => {
    test('동시 요청', async ({ request }) => {
        await resetFakes(stale());
        const paths = [
            '/', STUDY_PATH, QUIZ_PATH, '/my-learning',
            '/api/studies/me', `/api/studies/${S}`, '/api/users/me', `/api/studies/${S}/deeps`,
        ];
        // 모두 같은 이전 쿠키를 들고 동시에 도착한다.
        const results = await Promise.all(paths.map((p) => get(request, p, OLD)));
        expect(results.map((r, i) => `${paths[i]} ${r.status()}`)).toEqual(paths.map((p) => `${p} 200`));
        const written = results.flatMap(apiCookies);
        expect(written.length, '저장된 새 쿠키').toBeGreaterThan(0);
        for (const line of written) expect(line.split(';')[0]).toBe(`refresh_token=${NEW}`);
        await expireOld();
        for (const path of ['/', '/api/studies/me']) {
            expect((await get(request, path, NEW)).status(), path).toBe(200);
        }
    });

    for (const { name, path, ready } of SCREENS) {
        test(`브라우저에서 화면과 화면의 요청이 함께: ${name}`, async ({ page, context }) => {
            await resetFakes(stale());
            await signIn(context);
            const failed: string[] = [];
            page.on('response', (r) => {
                if (r.status() === 401) failed.push(r.url());
            });
            await page.goto(path);
            await ready(page);
            await page.waitForLoadState('networkidle');
            expect(failed, '401 응답').toEqual([]);
            expect(await cookieValue(context)).toBe(NEW);
            await expireOld();
            await page.reload();
            await ready(page);
            await expectSignedIn(page);
        });
    }
});

test.describe('조건 5: 첫 응답의 새 쿠키를 못 받아도 바로 이어진 요청의 응답으로 저장된다', () => {
    for (const first of ['/', STUDY_PATH, '/api/studies/me']) {
        for (const second of ['/', STUDY_PATH, QUIZ_PATH, '/explore', '/api/studies/me', '/api/users/me']) {
            test(`${first} 응답 유실 → ${second}`, async ({ request, playwright }) => {
                await resetFakes(stale());
                // 응답 쿠키를 버리도록 쿠키 저장소가 없는 새 요청 맥락을 쓴다.
                const lost = await playwright.request.newContext();
                expect((await get(lost, first, OLD)).status()).toBe(200);
                await lost.dispose();

                const res = await get(request, second, OLD);
                expect(res.status()).toBe(200);
                expectNewCookie(apiCookies(res));

                await expireOld();
                for (const path of ['/', '/api/studies/me']) {
                    expect((await get(request, path, NEW)).status(), `새 쿠키로 ${path}`).toBe(200);
                }
            });
        }
    }
});

test.describe('조건 6: 세션 저장소의 읽기나 쓰기가 실패해도 페이지가 열리고 새 쿠키가 저장된다', () => {
    // 저장소를 못 쓰면 요청마다 갱신할 수 있으므로 다음 토큰들도 준비한다.
    const chain = [OLD, NEW, ...Array.from({ length: 30 }, (_, i) => `${NEW}-${i + 1}`)];
    const refreshTokens = Object.fromEntries(
        chain.slice(0, -1).map((t, i) => [t, { accessToken: ACCESS, refreshToken: chain[i + 1] }]),
    );
    for (const command of ['get', 'set']) {
        for (const { name, path, ready } of SCREENS) {
            test(`${command} 실패: ${name}`, async ({ page, context }) => {
                await resetFakes(stale({ refreshTokens, redisFailure: { commands: [command], mode: 'command' } }));
                await signIn(context);
                const release = await holdApi(page);
                const res = await page.goto(path);
                expect(res?.status()).toBe(200);
                expectNewCookie(await pageCookies(res));
                await expireOld();
                release();
                await ready(page);
                await expectSignedIn(page);
                await page.waitForLoadState('networkidle');

                const next = path === '/' ? '/my-learning' : '/';
                await page.goto(next);
                await expect(next === '/' ? h1(page, HOME_TITLE) : h3(page, ITEM)).toBeVisible();
                await expectSignedIn(page);
                await save(page);
            });
        }
    }
});

test.describe('조건 7: 갱신이 필요 없으면 갱신 요청을 하지 않고 로그인 쿠키를 다시 쓰지 않는다', () => {
    for (const { name, path, ready } of SCREENS) {
        test(name, async ({ page, context }) => {
            await resetFakes(fresh());
            await signIn(context);
            const written: string[] = [];
            const pending: Promise<void>[] = [];
            page.on('response', (r) => {
                pending.push(pageCookies(r).then((lines) => void written.push(...lines)).catch(() => undefined));
            });
            await page.goto(path);
            await ready(page);
            await page.waitForLoadState('networkidle');
            await page.reload();
            await ready(page);
            await page.waitForLoadState('networkidle');
            await Promise.all(pending);
            expect(written).toEqual([]);
            expect(await tokenCalls()).toEqual([]);
        });
    }
    test('/api 요청', async ({ request }) => {
        await resetFakes(fresh());
        for (const path of ['/api/studies/me', `/api/studies/${S}`, '/api/users/me']) {
            const res = await get(request, path, OLD);
            expect(res.status(), path).toBe(200);
            expect(apiCookies(res), path).toEqual([]);
        }
        expect(await tokenCalls()).toEqual([]);
    });
});

test.describe('조건 8: 만료·거부된 세션은 로그인 화면으로, 갱신 요청은 한 번, 복귀 주소 유지', () => {
    const targets = [...SCREENS.map((s) => s.path), `/?joinStudy=${S}`, `/explore?q=${encodeURIComponent('갱신')}`];
    for (const status of [401, 403]) {
        for (const path of targets) {
            test(`${status}: ${path}`, async ({ page, context }) => {
                await resetFakes(stale({ rejectStatus: status }));
                await signIn(context, REJECTED);
                await page.goto(path);
                await expect(page).toHaveURL((u) => u.pathname === '/login');
                await page.waitForLoadState('networkidle');
                expect((await tokenCalls()).map((c) => c.body)).toEqual([{ refreshToken: REJECTED }]);
            });
        }
    }
    for (const path of [`/?joinStudy=${S}`, `/explore?q=${encodeURIComponent('갱신')}`]) {
        test(`로그인하면 돌아온다: ${path}`, async ({ page, context }) => {
            await resetFakes(stale({ codes: { 'code-existing': { accessToken: ACCESS, refreshToken: NEW, nickname: 'tester', isNewUser: false } } }));
            await signIn(context, REJECTED);
            await page.goto(path);
            await expect(page).toHaveURL((u) => u.pathname === '/login');
            await page.getByRole('button', { name: 'Google로 계속하기', exact: true }).click();
            await expect(page.getByRole('heading', { name: 'fake oauth start' })).toBeVisible();
            await page.goto('/auth/callback?code=code-existing');
            await expect(page).toHaveURL(BROWSER_URL + path);
        });
    }
});

test.describe('조건 9: 비로그인 이동·로그인 콜백·온보딩·404는 지금과 같다', () => {
    for (const { name, path } of SCREENS) {
        test(`비로그인: ${name}`, async ({ page, context }) => {
            await resetFakes(stale());
            await page.goto(path);
            await expect(page).toHaveURL((u) => u.pathname === '/login');
            expect(await cookieValue(context)).toBeUndefined();
            expect(await tokenCalls()).toEqual([]);
        });
    }
    test('비로그인: /login은 200이고 갱신하지 않는다', async ({ request }) => {
        await resetFakes(stale());
        const res = await get(request, '/login');
        expect(res.status()).toBe(200);
        expect(apiCookies(res)).toEqual([]);
        expect(await tokenCalls()).toEqual([]);
    });
    for (const path of ['/none', '/study/study-1/none', '/api/none']) {
        for (const token of [undefined, OLD, REJECTED]) {
            test(`404: ${path} (${token === OLD ? '갱신 필요' : token ? '거부된 세션' : '비로그인'})`, async ({ request }) => {
                await resetFakes(stale());
                expect((await get(request, path, token)).status()).toBe(404);
            });
        }
    }
    for (const [name, token] of [['갱신이 필요한', OLD], ['거부된', REJECTED]] as const) {
        test(`${name} 이전 쿠키가 있어도 로그인 콜백의 쿠키가 저장된다`, async ({ request }) => {
            const login = 'LOGIN194-new';
            await resetFakes(stale({ codes: { c194: { accessToken: ACCESS, refreshToken: login, nickname: 'tester', isNewUser: false } } }));
            const res = await get(request, '/auth/callback?code=c194', token);
            expect(res.status()).toBe(307);
            const lines = apiCookies(res);
            expect(lines.at(-1)?.split(';')[0]).toBe(`refresh_token=${login}`);
        });
    }
    test('갱신이 필요한 상태의 온보딩은 열리고 로그인이 유지된다', async ({ page, context }) => {
        await resetFakes(stale());
        await signIn(context);
        await page.goto('/onboarding');
        await expect(page).toHaveURL(`${BROWSER_URL}/onboarding`);
        await expect(page.getByRole('textbox').first()).toBeVisible();
        await page.waitForLoadState('networkidle');
        await expectSignedIn(page);
    });
});

test.describe('조건 10: 갱신 직후 로그아웃·탈퇴하면 쿠키가 지워지고 이전·새 쿠키 모두 쓸 수 없다', () => {
    const actions = {
        로그아웃: (r: APIRequestContext, token: string) =>
            r.post(`${APP_URL}/api/auth/logout`, { headers: { Cookie: `refresh_token=${token}` } }),
        탈퇴: (r: APIRequestContext, token: string) =>
            r.delete(`${APP_URL}/api/users/me`, { headers: { Cookie: `refresh_token=${token}` } }),
    };
    for (const [name, act] of Object.entries(actions)) {
        for (const via of ['/', '/api/studies/me']) {
            for (const [held, token] of [['새 쿠키', NEW], ['이전 쿠키(새 쿠키를 못 받음)', OLD]] as const) {
                test(`${name}: ${via}에서 갱신 직후 ${held}로`, async ({ request }) => {
                    await resetFakes(stale({ authRevokes: true }));
                    expect((await get(request, via, OLD)).status()).toBe(200);

                    const res = await act(request, token);
                    expect(res.status()).toBe(200);
                    const cleared = apiCookies(res);
                    expect(cleared.length, '로그인 쿠키 삭제').toBeGreaterThan(0);
                    expect(cleared.at(-1)).toMatch(/^refresh_token=;.*(Max-Age=0|Expires=Thu, 01 Jan 1970)/i);

                    // 이전 토큰의 유예(백엔드 5초)는 끝나지 않은 상태 그대로 확인한다.
                    for (const used of [OLD, NEW]) {
                        const label = used === OLD ? '이전 쿠키' : '새 쿠키';
                        expect((await get(request, '/api/studies/me', used)).status(), `${label} /api`).toBe(401);
                        const page = await get(request, STUDY_PATH, used);
                        const body = await page.text();
                        expect(body.includes(STUDY), `${label} 페이지에 스터디 내용`).toBe(false);
                        expect(apiCookies(page).filter((l) => !/^refresh_token=;/.test(l)), `${label} 새 로그인 쿠키`).toEqual([]);
                        if (page.status() !== 200) expect(page.headers().location).toMatch(/\/login/);
                    }
                });
            }
        }
    }
});

/** Set-Cookie의 속성만(값과 만료 시각 제외) */
const attributes = (line: string) =>
    line.split(';').slice(1).map((a) => a.trim().toLowerCase()).filter((a) => !a.startsWith('expires=')).sort();

test.describe('조건 11: 쿠키 속성은 로그인과 같고 세션 정보가 새지 않는다', () => {
    for (const path of ['/', STUDY_PATH, '/explore', '/api/studies/me']) {
        test(`쿠키 속성: ${path}`, async ({ request }) => {
            await resetFakes(stale({ codes: { c194: { accessToken: ACCESS, refreshToken: 'LOGIN194', nickname: 'tester', isNewUser: false } } }));
            const login = apiCookies(await get(request, '/auth/callback?code=c194'));
            expect(login).toHaveLength(1);
            const renewed = apiCookies(await get(request, path, OLD));
            expectNewCookie(renewed);
            expect(attributes(renewed[0])).toEqual(attributes(login[0]));
            expect(attributes(renewed[0])).toContain('httponly');
        });
    }

    const variants: [string, Partial<FakeState>][] = [
        ['정상', {}],
        ['저장소 읽기 실패', { redisFailure: { commands: ['get'], mode: 'command' } }],
        ['저장소 쓰기 실패', { redisFailure: { commands: ['set'], mode: 'command' } }],
    ];
    for (const [name, extra] of variants) {
        test(`본문·다른 헤더·서버 로그에 세션 정보가 없다: ${name}`, async ({ request }) => {
            await resetFakes(stale(extra));
            const log = watchAppLog();
            const secrets = [...OLD.split('-head-'), ...NEW.split('-head-'), ...ACCESS.split('-head-'), ACCESS0];
            const targets: [string, Record<string, string>][] = [
                ...SCREENS.map((s) => [s.path, {}] as [string, Record<string, string>]),
                ['/', { RSC: '1' }],
                [STUDY_PATH, { RSC: '1' }],
                ['/api/studies/me', {}],
            ];
            for (const [path, headers] of targets) {
                await patchFakes({ redis: { [`token:${OLD}`]: null } });
                let res = await get(request, path, OLD, headers);
                // RSC 요청은 캐시 구분용 주소로 한 번 옮겨질 수 있다.
                if (res.status() === 307 && res.headers().location?.includes('_rsc')) {
                    const to = new URL(res.headers().location, APP_URL);
                    res = await get(request, to.pathname + to.search, OLD, headers);
                }
                expect(res.status(), path).toBe(200);
                const others = res.headersArray().filter((h) => h.name.toLowerCase() !== 'set-cookie');
                const exposed = JSON.stringify(others) + (await res.text());
                for (const secret of secrets) {
                    expect(exposed.includes(secret), `${path} 응답에 ${secret}`).toBe(false);
                }
            }
            await new Promise((r) => setTimeout(r, 1_000));
            const text = await log.waitFor([]);
            for (const secret of secrets) expect(text.includes(secret), `서버 로그에 ${secret}`).toBe(false);
        });
    }
});

// ─── 구현 뒤에 더한 검사 ────────────────────────────────────────

/** proxy가 페이지에 access token을 넘기는 내부 헤더. 밖에서는 넣을 수도 받을 수도 없어야 한다. */
const INTERNAL = 'x-deeps-access-token';
const DATA = [STUDY, QUIZ, ITEM];

/** 화면 주소(점·끝 슬래시가 든 주소 포함) */
const PAGE_PATHS = [
    ...SCREENS.map((s) => s.path),
    '/study/study-1.rsc', '/study/study.1', '/study/study-1.json', '/study/study-1/quiz/q.a', '/my-learning/x.json', '/onboarding',
];
const REQUEST_KINDS: [string, Record<string, string>][] = [
    ['문서', {}],
    ['RSC', { RSC: '1' }],
    ['prefetch', { RSC: '1', 'Next-Router-Prefetch': '1', 'Next-Router-Segment-Prefetch': '/_tree' }],
    ['subrequest 위장', { 'x-middleware-subrequest': 'src/proxy:src/proxy:src/proxy:src/proxy:src/proxy' }],
    ['override 위장', { 'x-middleware-override-headers': INTERNAL, [`x-middleware-request-${INTERNAL}`]: ACCESS0 }],
];

/** 같은 사이트 안의 307·308(끝 슬래시, RSC 캐시 주소)만 따라간다. 로그인 화면 이동은 그대로 둔다. */
async function follow(request: APIRequestContext, path: string, token: string | undefined, headers: Record<string, string>) {
    let res = await get(request, path, token, headers);
    for (let i = 0; i < 3 && [307, 308].includes(res.status()); i++) {
        const to = new URL(res.headers().location, APP_URL);
        if (to.pathname === '/login') break;
        res = await get(request, to.pathname + to.search, token, headers);
    }
    return res;
}

function expectNoInternalHeaders(res: APIResponse, label: string) {
    const names = res.headersArray().map((h) => h.name.toLowerCase());
    expect(names.filter((n) => n.startsWith('x-deeps') || n.startsWith('x-middleware')), `${label} 응답의 내부 헤더`).toEqual([]);
}

const authorizations = async () => (await readFakes()).calls.map((c) => c.authorization);

test.describe('조건 11: 밖에서 넣은 내부 헤더는 무시되고 응답으로 나가지 않는다', () => {
    for (const [kind, extra] of REQUEST_KINDS) {
        for (const [who, token] of [['거부된 세션', REJECTED], ['쿠키 없음', undefined]] as const) {
            test(`${who}에 유효한 access token을 헤더로 넣어도 내용이 열리지 않는다: ${kind}`, async ({ request }) => {
                await resetFakes(fresh());
                for (const path of PAGE_PATHS) {
                    const res = await follow(request, path, token, { [INTERNAL]: ACCESS0, ...extra });
                    const body = await res.text();
                    for (const text of DATA) expect(body.includes(text), `${path}에 ${text}`).toBe(false);
                    expectNoInternalHeaders(res, path);
                }
                expect((await authorizations()).filter((a) => a === `Bearer ${ACCESS0}`), '넣은 토큰으로 한 백엔드 호출').toEqual([]);
            });
        }
        test(`유효한 세션에서는 넣은 값 대신 세션의 토큰을 쓴다: ${kind}`, async ({ request }) => {
            await resetFakes(fresh());
            for (const path of PAGE_PATHS) {
                const res = await follow(request, path, OLD, { [INTERNAL]: 'SPOOF194', ...extra });
                expect(res.status(), path).toBeLessThan(500);
                expectNoInternalHeaders(res, path);
            }
            const used = await authorizations();
            // prefetch 응답은 데이터를 읽지 않아 백엔드 호출이 없다.
            if (!kind.startsWith('prefetch')) expect(used).toContain(`Bearer ${ACCESS0}`);
            expect(used.filter((a) => a?.includes('SPOOF194'))).toEqual([]);
        });
    }
    test('POST로 화면 주소를 불러도 넣은 값을 쓰지 않는다', async ({ request }) => {
        await resetFakes(fresh());
        for (const path of PAGE_PATHS) {
            const res = await request.post(APP_URL + path, {
                headers: { Cookie: `refresh_token=${REJECTED}`, [INTERNAL]: ACCESS0 },
                maxRedirects: 0,
            });
            const body = await res.text();
            for (const text of DATA) expect(body.includes(text), `${path}에 ${text}`).toBe(false);
        }
        expect((await authorizations()).filter((a) => a === `Bearer ${ACCESS0}`)).toEqual([]);
    });
    test('/api도 넣은 값을 쓰지 않는다', async ({ request }) => {
        await resetFakes(fresh());
        for (const path of ['/api/studies/me', `/api/studies/${S}`, '/api/users/me']) {
            const none = await get(request, path, undefined, { [INTERNAL]: ACCESS0 });
            expect(none.status(), path).toBe(401);
            const rejected = await get(request, path, REJECTED, { [INTERNAL]: ACCESS0 });
            expect(rejected.status(), path).toBe(401);
            expectNoInternalHeaders(rejected, path);
        }
        expect((await authorizations()).filter((a) => a === `Bearer ${ACCESS0}`)).toEqual([]);
        for (const path of ['/api/studies/me', '/api/users/me']) {
            const ok = await get(request, path, OLD, { [INTERNAL]: 'SPOOF194' });
            expect(ok.status(), path).toBe(200);
            expectNoInternalHeaders(ok, path);
        }
        expect((await authorizations()).filter((a) => a?.includes('SPOOF194'))).toEqual([]);
    });
});

test.describe('주소 모양이 달라도 화면 주소는 갱신한 쿠키를 저장한다', () => {
    for (const path of ['/study/study.1', '/study/study-1.json', '/study/study-1/quiz/q.a', '/my-learning/x.json', '/?q=a.b', '/explore?q=%2Fapi']) {
        test(path, async ({ request }) => {
            await resetFakes(stale());
            const res = await get(request, path, OLD);
            expectNewCookie(apiCookies(res));
            expectNoInternalHeaders(res, path);
        });
    }
    for (const path of ['/study/study-1/', '/explore/', '/my-learning/']) {
        test(`끝 슬래시: ${path}`, async ({ request }) => {
            await resetFakes(stale());
            const res = await follow(request, path, OLD, {});
            expect(res.status()).toBe(200);
            expectNewCookie(apiCookies(res));
        });
    }
});

test.describe('조건 4: 갱신마다 다른 토큰을 받아도 저장된 어느 쿠키로든 로그인이 유지된다', () => {
    test('동시 요청', async ({ request }) => {
        await resetFakes(stale({ uniqueRotation: true }));
        const paths = ['/', STUDY_PATH, QUIZ_PATH, '/explore', '/api/studies/me', `/api/studies/${S}`, '/api/users/me'];
        const results = await Promise.all(paths.map((p) => get(request, p, OLD)));
        expect(results.map((r) => r.status())).toEqual(paths.map(() => 200));
        const tokens = [...new Set(results.flatMap(apiCookies).map((l) => l.split(';')[0].split('=')[1]))];
        expect(tokens.length).toBeGreaterThan(0);
        await expireOld();
        for (const token of tokens) {
            expect((await get(request, '/api/studies/me', token)).status(), token).toBe(200);
            expect((await get(request, STUDY_PATH, token)).status(), token).toBe(200);
        }
    });
});

test.describe('조건 10: 갱신이 필요한 상태에서 바로 로그아웃·탈퇴', () => {
    for (const [name, method, path] of [['로그아웃', 'POST', '/api/auth/logout'], ['탈퇴', 'DELETE', '/api/users/me']] as const) {
        test(`${name}: 삭제 쿠키만 남고 두 토큰 모두 쓸 수 없다`, async ({ request }) => {
            await resetFakes(stale({ authRevokes: true }));
            const res = await request.fetch(APP_URL + path, { method, headers: { Cookie: `refresh_token=${OLD}` } });
            expect(res.status()).toBe(200);
            const lines = apiCookies(res);
            expect(lines).toHaveLength(1);
            expect(lines[0]).toMatch(/^refresh_token=;.*(Max-Age=0|Expires=Thu, 01 Jan 1970)/i);
            for (const token of [OLD, NEW]) {
                expect((await get(request, '/api/studies/me', token)).status()).toBe(401);
            }
            expect(Object.keys((await readFakes()).redis)).toEqual([]);
        });
    }
    test('탈퇴가 실패하면 갱신한 쿠키가 저장되고 로그인이 유지된다', async ({ request }) => {
        await resetFakes(stale({ errors: { 'DELETE /users/me': { status: 500, body: {} } } }));
        const res = await request.delete(`${APP_URL}/api/users/me`, { headers: { Cookie: `refresh_token=${OLD}` } });
        expect(res.status()).toBe(500);
        expectNewCookie(apiCookies(res));
        await expireOld();
        expect((await get(request, '/api/studies/me', NEW)).status()).toBe(200);
    });
});

test.describe('조건 11: 갱신 실패·로그아웃의 서버 로그에 토큰이 없다', () => {
    const secrets = [...OLD.split('-head-'), ...NEW.split('-head-'), ...ACCESS.split('-head-'), ACCESS0];
    const check = async (log: ReturnType<typeof watchAppLog>, phrases: string[]) => {
        const text = await log.waitFor(phrases);
        await new Promise((r) => setTimeout(r, 500));
        const all = await log.waitFor([]);
        for (const secret of secrets) expect((text + all).includes(secret), `로그에 ${secret}`).toBe(false);
    };
    for (const [name, failure] of [['거부', 403], ['연결 끊김', 'drop']] as const) {
        test(`화면을 열 때 갱신 ${name}`, async ({ request }) => {
            await resetFakes(stale({ failures: { '/auth/token': failure } }));
            const log = watchAppLog();
            await get(request, STUDY_PATH, OLD);
            await check(log, ['토큰 회전(/auth/token) 실패']);
        });
    }
    for (const mode of ['http', 'command', 'invalid'] as const) {
        for (const command of ['get', 'del']) {
            test(`갱신 직후 로그아웃, 저장소 ${command} 실패(${mode})`, async ({ request }) => {
                await resetFakes(stale({ authRevokes: true }));
                await get(request, '/', OLD);
                await patchFakes({ redisFailure: { commands: [command], mode } });
                const log = watchAppLog();
                const res = await request.post(`${APP_URL}/api/auth/logout`, { headers: { Cookie: `refresh_token=${NEW}` } });
                expect(res.status()).toBe(200);
                expect(apiCookies(res).at(-1)).toMatch(/^refresh_token=;/);
                await check(log, [command === 'get' ? 'Redis 캐시 조회 실패' : 'Redis 세션 삭제 실패']);
            });
        }
    }
    test('갱신 직후 로그아웃, 백엔드 로그아웃 실패', async ({ request }) => {
        await resetFakes(stale());
        await get(request, '/', OLD);
        await patchFakes({ failures: { '/auth/logout': 500 } });
        const log = watchAppLog();
        const res = await request.post(`${APP_URL}/api/auth/logout`, { headers: { Cookie: `refresh_token=${NEW}` } });
        expect(res.status()).toBe(200);
        await check(log, []);
    });
});

test.describe('조건 10: 갱신 중인 요청과 겹쳐도 로그아웃·탈퇴 상태가 유지된다', () => {
    const actions = [['로그아웃', 'POST', '/api/auth/logout'], ['탈퇴', 'DELETE', '/api/users/me']] as const;
    for (const [name, method, path] of actions) {
        for (const [kind, slowPath] of [['화면 요청', STUDY_PATH], ['/api 요청', '/api/studies/me']] as const) {
            test(`${name}: 늦게 끝나는 ${kind}`, async ({ page, context, request }) => {
                await resetFakes(
                    stale({
                        authRevokes: true,
                        // 새 토큰도 백엔드에서 폐기되지 않았다면 다시 갱신할 수 있다.
                        refreshTokens: {
                            [OLD]: { accessToken: ACCESS, refreshToken: NEW },
                            [NEW]: { accessToken: ACCESS, refreshToken: `${NEW}-next` },
                        },
                        delays: { 'POST /auth/token': 2_500 },
                    }),
                );
                // 앱의 다른 요청이 없는 화면에서, 브라우저 쿠키 저장소를 그대로 쓴다.
                await page.goto('/login');
                await signIn(context);
                const send = (url: string, verb = 'GET') =>
                    page.evaluate(async ([u, m]) => (await fetch(u, { method: m })).status, [url, verb]);

                const slow = send(slowPath);
                await expect.poll(async () => (await tokenCalls()).length).toBeGreaterThan(0);
                await patchFakes({ delays: { 'POST /auth/token': null } });
                expect(await send(path, method), name).toBe(200);
                await slow;

                const left = await cookieValue(context);
                for (const [label, token] of [['이전 쿠키', OLD], ['브라우저에 남은 쿠키', left]] as const) {
                    if (!token) continue;
                    expect.soft((await get(request, '/api/studies/me', token)).status(), `${label}로 /api`).toBe(401);
                    const screen = await follow(request, STUDY_PATH, token, {});
                    expect.soft((await screen.text()).includes(STUDY), `${label}로 연 화면에 스터디 내용`).toBe(false);
                }
            });
        }
    }
});

/** 가짜 저장소가 받은 명령을 '명령 키 옵션' 꼴로(저장하는 값은 뺀다) */
const storeCommands = async () =>
    (await readFakes()).redisCommands.map(([name, key, , ...options]) =>
        [name, key, ...options].map((v) => String(v).toLowerCase()).join(' '),
    );
const markKeys = async () => Object.keys((await readFakes()).redis).filter((k) => /^(rotating|ended):/.test(k));
const key = (prefix: string, token: string) => `${prefix}:${token}`.toLowerCase();

test.describe('갱신 중·종료 표시가 평소 요청에 주는 영향', () => {
    for (const path of ['/', STUDY_PATH, '/api/studies/me']) {
        test(`갱신이 필요 없으면 저장소 명령은 읽기 2개: ${path}`, async ({ request }) => {
            await resetFakes(fresh());
            expect((await get(request, path, OLD)).status()).toBe(200);
            expect((await storeCommands()).sort()).toEqual([`get ${key('next', OLD)}`, `get ${key('token', OLD)}`]);
        });
    }
    for (const path of [STUDY_PATH, '/api/studies/me']) {
        test(`갱신할 때만 표시를 쓰고 끝나면 남지 않는다: ${path}`, async ({ request }) => {
            await resetFakes(stale());
            expect((await get(request, path, OLD)).status()).toBe(200);
            const commands = await storeCommands();
            const marks = commands.filter((c) => / (rotating|ended):/.test(c));
            expect(marks.map((c) => c.split(' ').slice(0, 2).join(' '))).toEqual([
                `set ${key('rotating', OLD)}`, `get ${key('ended', OLD)}`, `del ${key('rotating', OLD)}`,
            ]);
            expect(marks[0]).toContain('nx');
            expect(marks[0]).toContain('ex 300');
            expect(await markKeys()).toEqual([]);
        });
    }
    test('갱신이 거부돼도 갱신 중 표시가 남지 않는다', async ({ request }) => {
        await resetFakes(stale());
        await get(request, STUDY_PATH, REJECTED);
        await get(request, '/api/studies/me', REJECTED);
        expect(await markKeys()).toEqual([]);
    });
    test('동시에 갱신해도 모두 성공하고 표시가 남지 않는다', async ({ request }) => {
        await resetFakes(stale({ uniqueRotation: true, delays: { 'POST /auth/token': 500 } }));
        const paths = ['/', STUDY_PATH, '/explore', '/api/studies/me', '/api/users/me'];
        const results = await Promise.all(paths.map((p) => get(request, p, OLD)));
        expect(results.map((r) => r.status())).toEqual(paths.map(() => 200));
        expect(await markKeys()).toEqual([]);
    });

    const login = 'LOGIN194-new';
    const again = { accessToken: ACCESS, refreshToken: `${login}-next` };
    /** 다시 로그인한 직후, 캐시가 만료된 뒤의 갱신까지 확인한다. */
    async function expectLoginAndRenewal(request: APIRequestContext) {
        const callback = await get(request, '/auth/callback?code=c194');
        expect(apiCookies(callback).at(-1)?.split(';')[0]).toBe(`refresh_token=${login}`);
        expect((await get(request, '/api/studies/me', login)).status()).toBe(200);
        await patchFakes({ redis: { [`token:${login}`]: null } });
        const renewed = await get(request, STUDY_PATH, login);
        expect(renewed.status()).toBe(200);
        expectNewCookie(apiCookies(renewed), again.refreshToken);
        expect((await get(request, '/api/studies/me', again.refreshToken)).status()).toBe(200);
    }
    const signInState = (extra: Partial<FakeState> = {}) =>
        stale({
            authRevokes: true,
            codes: { c194: { accessToken: ACCESS, refreshToken: login, nickname: 'tester', isNewUser: false } },
            refreshTokens: { [OLD]: { accessToken: ACCESS, refreshToken: NEW }, [login]: again },
            ...extra,
        });

    test('겹치지 않은 로그아웃은 종료 표시를 남기지 않고, 다시 로그인한 뒤 갱신된다', async ({ request }) => {
        await resetFakes(signInState());
        await get(request, '/', OLD);
        expect((await request.post(`${APP_URL}/api/auth/logout`, { headers: { Cookie: `refresh_token=${NEW}` } })).status()).toBe(200);
        expect(await markKeys()).toEqual([]);
        await expectLoginAndRenewal(request);
    });

    for (const slowPath of [STUDY_PATH, '/api/studies/me']) {
        test(`겹친 로그아웃 직후에도 다시 로그인하고 갱신할 수 있다: ${slowPath}`, async ({ request }) => {
            await resetFakes(signInState({ delays: { 'POST /auth/token': 1_500 } }));
            const slow = get(request, slowPath, OLD);
            await expect.poll(async () => (await tokenCalls()).length).toBeGreaterThan(0);
            await patchFakes({ delays: { 'POST /auth/token': null } });
            expect((await request.post(`${APP_URL}/api/auth/logout`, { headers: { Cookie: `refresh_token=${OLD}` } })).status()).toBe(200);
            await slow;
            // 종료 표시는 이전 로그인의 토큰에만 있다.
            expect((await markKeys()).filter((k) => k.includes('LOGIN194'))).toEqual([]);
            await expectLoginAndRenewal(request);
        });
    }

    test('표시를 읽고 쓰는 저장소 명령이 실패해도 갱신된다', async ({ request }) => {
        for (const command of ['set', 'get', 'del']) {
            await resetFakes(stale({ redisFailure: { commands: [command], mode: 'command' } }));
            const res = await get(request, STUDY_PATH, OLD);
            expect(res.status(), command).toBe(200);
            expectNewCookie(apiCookies(res));
        }
    });
});
