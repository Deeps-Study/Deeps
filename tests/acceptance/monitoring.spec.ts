import fs from 'node:fs';
import path from 'node:path';
import { test as base, type Page } from '@playwright/test';
import { test, expect } from './support/browser';
import { BACKEND_URL } from './support/env';
import { resetFakes, type FakeState } from './support/fakes';
import { expectHomeHeading } from './support/home';
import {
    exceptionValues,
    startCollector,
    startSentryApp,
    type Collector,
} from './support/monitoring';
import { S, STUDY_PATH, signIn, studyDetail, studyFakes } from './support/study';

/*
 * 이슈 #222 운영 오류 수집(Sentry)과 방문 통계(Vercel Web Analytics) 인수 테스트.
 * 단위 검사(완료 조건 10·11)는 scripts/lib/monitoring.test.mjs(vitest)에 있다.
 *
 * 개발자가 맞출 이름·위치(이 테스트가 확인한다):
 * - 루트 오류 경계: src/app/global-error.tsx ('use client', Sentry.captureException)
 *   화면 글: "문제가 생겼어요. 잠시 후 다시 시도해 주세요." + "홈으로"(링크 또는 버튼, 이름 정확히). 누르면 홈(/)으로 간다.
 *   "홈으로"는 404 화면의 "홈으로 돌아가기"와 같은 배경색·글자색·모서리(같은 톤).
 * - 서버·엣지: src/instrumentation.ts (register에서 런타임 'nodejs'·'edge'별 설정을 불러오고 onRequestError를 내보냄)
 * - 브라우저: src/instrumentation-client.ts
 * - 공통 설정: src/lib/monitoring/sentryOptions.ts 의 sentryOptions(dsn). Sentry.init을 부르는 모든 파일이 이것을 쓴다.
 * - 지우기 함수: src/lib/monitoring/scrub.ts (scrubUrl·scrubEvent·scrubAnalyticsEvent)
 * - DSN 환경 변수: NEXT_PUBLIC_SENTRY_DSN 하나
 * - <Analytics />: src/app/layout.tsx에만 한 번, beforeSend로 주소 쿼리를 지운다.
 *
 * 시험 환경:
 * - 기본 앱(playwright.config.ts)은 DSN 없이 빌드된다(조건 1·12).
 * - 가짜 DSN 시험(조건 13)은 127.0.0.1의 가짜 수집 서버로 보내는 두 번째 앱을 이 파일 안에서 빌드한다.
 *   가짜 DSN은 테스트 안에서만 쓴다(CI 워크플로와 운영 코드에 시험용 주소를 더하지 않는다).
 * - Vercel은 배포에서 /_vercel/insights/script.js를 제공하지만 시험용 next start에는 없다.
 *   그 주소만 빈 스크립트로 대신 준다(Vercel 플랫폼 흉내). 다른 요청은 건드리지 않는다.
 */

const ROOT = path.resolve(__dirname, '../..');
const read = (file: string) => fs.readFileSync(path.join(ROOT, file), 'utf8');
const exists = (file: string) => fs.existsSync(path.join(ROOT, file));

const ERROR_TEXT = '문제가 생겼어요. 잠시 후 다시 시도해 주세요.';
const HOME_LABEL = '홈으로';
const STUDY_TITLE_T = '모니터링 스터디 (테스트)';

/** 분석 스크립트(Vercel Web Analytics) 주소. 배포 경로 접두가 달라도 맞도록 끝부분으로 찾는다. */
const INSIGHTS_SCRIPT = /\/insights\/script(\.debug)?\.js(\?|$)/;
/** Sentry로 가는 요청으로 볼 주소 */
const SENTRY_REQUEST = /sentry|\/api\/\d+\/(envelope|store)\b/i;
/** 모니터링 관련 콘솔 오류로 볼 글 */
const MONITORING_TEXT = /sentry|vercel|analytics|insights/i;

/** Vercel이 배포에서 주는 분석 스크립트 자리를 빈 스크립트로 채운다. */
async function fakeVercelInsights(page: Page) {
    await page.route(
        (url) => INSIGHTS_SCRIPT.test(url.pathname),
        (route) => route.fulfill({ status: 200, contentType: 'text/javascript', body: '/* vercel insights (테스트) */' }),
    );
}

/** 페이지 안 분석 스크립트 요소 수(주소 또는 data-sdkn으로 찾는다) */
const insightsScriptCount = (page: Page) =>
    page.evaluate(
        (source) =>
            Array.from(document.querySelectorAll('script')).filter((s) => {
                const src = s.getAttribute('src') ?? '';
                return new RegExp(source).test(src.split('#')[0]) || (s.dataset.sdkn ?? '').startsWith('@vercel/analytics');
            }).length,
        INSIGHTS_SCRIPT.source,
    );

/** 스터디 화면이 쓰는 가짜 상태. 제목만 "(테스트)"로 바꾼다. */
function studyState(responses: Record<string, unknown> = {}, extra: Partial<FakeState> = {}): Partial<FakeState> {
    const base = studyFakes();
    const detail = { ...studyDetail(), title: STUDY_TITLE_T };
    return {
        ...base,
        studies: [detail],
        responses: { ...base.responses, [`/studies/${S}`]: detail, [`/studies/${S}/preview`]: detail, ...responses },
        ...extra,
    };
}

/** 클라이언트 렌더에서만 깨지는 응답(문제 목록이 배열이 아님). 서버 렌더는 성공한다(구현 전 실행으로 확인). */
const CLIENT_CRASH = { [`/studies/${S}/deeps`]: { notAList: '(테스트)' } };
/** 서버 렌더에서 깨지는 응답(멤버 목록이 배열이 아님) */
const SERVER_CRASH = { [`/studies/${S}/members`]: { notAList: '(테스트)' } };

// ─── 1. 파일 구성(조건 3·5·6·8) ──────────────────────────────────

const SOURCE_DIRS = ['src'];
const ROOT_FILES = fs
    .readdirSync(ROOT)
    .filter((f) => /^(sentry\..*\.config|instrumentation(-client)?|next\.config)\.(ts|mts|js|mjs)$/.test(f));

function sourceFiles(): string[] {
    const out: string[] = [...ROOT_FILES];
    const walk = (dir: string) => {
        for (const entry of fs.readdirSync(path.join(ROOT, dir), { withFileTypes: true })) {
            const rel = path.join(dir, entry.name);
            if (entry.isDirectory()) walk(rel);
            else if (/\.(ts|tsx|js|jsx|mjs|mts)$/.test(entry.name)) out.push(rel);
        }
    };
    for (const dir of SOURCE_DIRS) walk(dir);
    return out;
}

test.describe('1. 파일 구성', () => {
    test('조건 5: 루트 오류 경계가 클라이언트 컴포넌트이고 잡은 오류를 Sentry.captureException으로 보낸다', () => {
        expect(exists('src/app/global-error.tsx'), 'src/app/global-error.tsx').toBe(true);
        const text = read('src/app/global-error.tsx');
        expect(text).toMatch(/^\s*['"]use client['"]/);
        expect(text).toMatch(/captureException\s*\(/);
        expect(text).toMatch(/@sentry\/nextjs/);
    });

    test('조건 6: instrumentation.ts가 nodejs·edge 설정을 불러오고 onRequestError를 내보낸다, 클라이언트는 instrumentation-client.ts', () => {
        expect(exists('src/instrumentation.ts'), 'src/instrumentation.ts(src 폴더를 쓰므로 여기여야 Next가 읽는다)').toBe(true);
        const server = read('src/instrumentation.ts');
        expect(server).toMatch(/export\s+(async\s+)?function\s+register\b|export\s+const\s+register\b/);
        expect(server).toMatch(/export\s+(const|async\s+function|function)\s+onRequestError\b|export\s*\{[^}]*\bonRequestError\b/);
        expect(server).toMatch(/['"]nodejs['"]/);
        expect(server).toMatch(/['"]edge['"]/);

        expect(exists('src/instrumentation-client.ts'), 'src/instrumentation-client.ts').toBe(true);
        expect(read('src/instrumentation-client.ts')).toMatch(/\bsentryOptions\s*\(/);
    });

    test('조건 2: Sentry.init을 부르는 모든 파일이 공통 설정 sentryOptions를 쓰고, DSN은 NEXT_PUBLIC_SENTRY_DSN에서 읽는다', () => {
        const files = sourceFiles();
        const initSites = files.filter((f) => /@sentry\/nextjs/.test(read(f)) && /\binit\s*\(/.test(read(f)));
        expect(initSites.length, 'Sentry.init을 부르는 파일').toBeGreaterThanOrEqual(2);
        for (const file of initSites) {
            expect(read(file), `${file}: sentryOptions로 초기화`).toMatch(/\bsentryOptions\s*\(/);
        }
        const dsnReaders = files.filter((f) => read(f).includes('NEXT_PUBLIC_SENTRY_DSN'));
        expect(dsnReaders.length, 'NEXT_PUBLIC_SENTRY_DSN을 읽는 곳').toBeGreaterThan(0);
        const otherDsn = files.filter((f) => /\b(SENTRY_DSN|NEXT_PUBLIC_[A-Z_]*DSN)\b/.test(read(f).replace(/NEXT_PUBLIC_SENTRY_DSN/g, '')));
        expect(otherDsn, 'DSN 변수는 NEXT_PUBLIC_SENTRY_DSN 하나').toEqual([]);
    });

    test('조건 3: 사용자 정보(setUser)와 세션 리플레이를 넣지 않는다', () => {
        for (const file of sourceFiles()) {
            const text = read(file);
            expect(text, `${file}: setUser`).not.toMatch(/\bsetUser\s*\(/);
            expect(text, `${file}: 리플레이 통합`).not.toMatch(/replayIntegration|replayCanvasIntegration|new\s+Replay\b/);
        }
    });

    test('조건 8: <Analytics />는 한 번만 있고 루트 레이아웃(src/app/layout.tsx)에서 그린다, beforeSend가 있다', () => {
        // <Analytics>는 클라이언트 컴포넌트라 서버 컴포넌트인 layout.tsx에서 함수(beforeSend)를 직접 넘길 수 없다.
        // 그래서 layout.tsx에 바로 두거나, layout.tsx가 그리는 클라이언트 감싸개 하나에 두는 것을 모두 받는다(팀장 확인 대기).
        const files = sourceFiles();
        const importers = files.filter((f) => /from\s+['"]@vercel\/analytics(\/(next|react))?['"]/.test(read(f)));
        expect(importers.length, '@vercel/analytics를 불러오는 파일').toBe(1);
        const [owner] = importers;
        const uses = files.flatMap((f) => (read(f).match(/<Analytics\b/g) ?? []).map(() => f));
        expect(uses, '<Analytics 사용 위치').toEqual([owner]);
        // 주석 속 글자로는 통과하지 않도록 JSX 속성(beforeSend={…})으로 넘기는지 본다.
        expect(read(owner), `${owner}: <Analytics beforeSend={…}>로 주소 쿼리를 지운다`).toMatch(/beforeSend=\{/);
        if (owner !== 'src/app/layout.tsx') {
            const layout = read('src/app/layout.tsx');
            const name = path.basename(owner).replace(/\.(tsx|ts|jsx|js)$/, '');
            expect(layout, `layout.tsx가 ${owner}를 불러와 그린다`).toMatch(new RegExp(`from\\s+['"][^'"]*\\b${name}['"]`));
            const others = files.filter((f) => f !== 'src/app/layout.tsx' && new RegExp(`from\\s+['"][^'"]*\\b${name}['"]`).test(read(f)));
            expect(others, `${owner}는 layout.tsx에서만 쓴다`).toEqual([]);
        }
    });
});

// ─── 2. 루트 오류 경계 화면(조건 5) ──────────────────────────────

const homeControl = (page: Page) =>
    page
        .getByRole('link', { name: HOME_LABEL, exact: true })
        .or(page.getByRole('button', { name: HOME_LABEL, exact: true }));

/** 배경색·글자색·모서리(404 화면 버튼과 비교) */
const tone = (page: Page, name: string) =>
    page
        .getByRole('link', { name, exact: true })
        .or(page.getByRole('button', { name, exact: true }))
        .first()
        .evaluate((el) => {
            const s = getComputedStyle(el);
            return { background: s.backgroundColor, color: s.color, radius: s.borderTopLeftRadius };
        });

/**
 * h1과 버튼(링크)의 font-family. applied: 목록의 첫 글꼴이 이 문서에서 불러온(loaded) 글꼴인지.
 * 글꼴 파일을 불러왔어도 font-family 첫 자리가 시스템 글꼴이면 applied는 false다.
 */
const fontsOf = async (page: Page, linkName: string) => {
    const link = page
        .getByRole('link', { name: linkName, exact: true })
        .or(page.getByRole('button', { name: linkName, exact: true }))
        .first();
    await link.waitFor();
    await page.evaluate(() => document.fonts.ready.then(() => undefined));
    const read = (el: Element) => {
        const family = getComputedStyle(el).fontFamily;
        const first = family.split(',')[0].trim().replace(/^["']|["']$/g, '');
        const applied = Array.from(document.fonts).some(
            (f) => f.status === 'loaded' && f.family.replace(/^["']|["']$/g, '') === first,
        );
        return { family, first, applied };
    };
    return {
        heading: await page.locator('h1').first().evaluate(read),
        link: await link.evaluate(read),
    };
};

test.describe('2. 루트 오류 경계 화면', () => {
    for (const [name, responses] of [
        ['클라이언트 렌더 오류', CLIENT_CRASH],
        ['서버 렌더 오류', SERVER_CRASH],
    ] as const) {
        test(`조건 5: ${name}이면 안내 글과 "홈으로"가 보이고, 누르면 홈으로 간다`, async ({ page }) => {
            await resetFakes(studyState(responses));
            await page.mouse.move(0, 0);
            await signIn(page);
            await page.goto(STUDY_PATH);
            await expect(page.getByText(ERROR_TEXT, { exact: true })).toBeVisible();
            await expect(homeControl(page)).toBeVisible();
            // Next 기본 오류 화면이 아니다.
            await expect(page.getByText(/This page couldn.t load|Application error/)).toHaveCount(0);

            await homeControl(page).click();
            await expect(page).toHaveURL((url) => url.pathname === '/');
            await expectHomeHeading(page);
            await expect(page.getByText(ERROR_TEXT, { exact: true })).toHaveCount(0);
        });
    }

    test('조건 5: "홈으로"는 404 화면의 "홈으로 돌아가기"와 같은 톤이다(배경색·글자색·모서리)', async ({ page }) => {
        await resetFakes(studyState(CLIENT_CRASH));
        await signIn(page);
        await page.goto('/qa-monitoring-no-such-page');
        await expect(page.getByText('페이지를 찾을 수 없어요')).toBeVisible();
        await page.mouse.move(0, 0);
        const notFound = await tone(page, '홈으로 돌아가기');

        await page.goto(STUDY_PATH);
        await expect(page.getByText(ERROR_TEXT, { exact: true })).toBeVisible();
        await page.mouse.move(0, 0);
        await expect.poll(() => tone(page, HOME_LABEL)).toEqual(notFound);
    });

    test('조건 5: 안내 글(h1)과 "홈으로"의 글꼴이 404 화면과 같고, 그 글꼴이 실제로 불러와져 쓰인다', async ({ page }) => {
        await resetFakes(studyState(CLIENT_CRASH));
        await signIn(page);
        await page.goto('/qa-monitoring-no-such-page');
        await expect(page.getByText('페이지를 찾을 수 없어요')).toBeVisible();
        const notFound = await fontsOf(page, '홈으로 돌아가기');

        await page.goto(STUDY_PATH);
        await expect(page.getByText(ERROR_TEXT, { exact: true })).toBeVisible();
        const globalError = await fontsOf(page, HOME_LABEL);

        // 404 화면 자체가 저장소 글꼴을 쓰는지(기준이 맞는지) 먼저 본다.
        expect(notFound.heading.applied, `404 h1 글꼴 ${notFound.heading.family}`).toBe(true);
        expect(globalError.heading.family, 'h1 font-family').toBe(notFound.heading.family);
        expect(globalError.link.family, '"홈으로" font-family').toBe(notFound.link.family);
        expect(globalError.heading.applied, `h1 첫 글꼴(${globalError.heading.first})이 불러온 글꼴`).toBe(true);
        expect(globalError.link.applied, `"홈으로" 첫 글꼴(${globalError.link.first})이 불러온 글꼴`).toBe(true);
    });
});

// ─── 3. DSN 없음(조건 1·12) ──────────────────────────────────────

test.describe('3. DSN이 없으면 Sentry로 아무것도 보내지 않는다', () => {
    test('조건 12: 로그인·홈·스터디 화면을 돌아다녀도 Sentry 요청 0건, 페이지 오류·모니터링 콘솔 오류 없음', async ({ page, blockedUrls }) => {
        await resetFakes(studyState());
        await fakeVercelInsights(page);
        const requests: string[] = [];
        const problems: string[] = [];
        page.context().on('request', (r) => requests.push(r.url()));
        const PROBE = 'DSN 없음 확인 오류 (테스트)';
        page.on('pageerror', (e) => {
            if (!e.message.includes(PROBE)) problems.push(`pageerror: ${e.message.slice(0, 200)}`);
        });
        page.on('console', (m) => {
            if (m.type() === 'error' && MONITORING_TEXT.test(m.text())) problems.push(`console: ${m.text().slice(0, 200)}`);
        });
        page.on('response', (r) => {
            if (r.status() >= 400 && (INSIGHTS_SCRIPT.test(new URL(r.url()).pathname) || SENTRY_REQUEST.test(r.url()))) {
                problems.push(`response ${r.status()}: ${r.url()}`);
            }
        });

        await page.goto('/login');
        await expect(page.getByRole('button', { name: /Google/ }).or(page.getByRole('link', { name: /Google/ })).first()).toBeVisible();
        await signIn(page);
        await page.goto('/');
        await expectHomeHeading(page);
        await page.goto(STUDY_PATH);
        await expect(page.getByRole('heading', { name: STUDY_TITLE_T, level: 1 })).toBeVisible();
        // 보낼 거리가 있어야 "0건"이 의미가 있다: 처리되지 않은 오류를 하나 낸다(DSN이 있으면 이 오류가 전송된다).
        await page.evaluate((message) => {
            setTimeout(() => {
                throw new Error(message);
            }, 0);
        }, PROBE);
        // 클라이언트에서 Sentry가 늦게 보내는 요청도 기다린다.
        await page.waitForTimeout(2_000);

        expect(requests.filter((u) => SENTRY_REQUEST.test(u)), 'Sentry로 간 요청').toEqual([]);
        expect(blockedUrls.filter((u) => SENTRY_REQUEST.test(u) || MONITORING_TEXT.test(u)), '막힌 외부 요청').toEqual([]);
        expect(problems).toEqual([]);
    });
});

// ─── 4. 분석 스크립트(조건 8·14) ─────────────────────────────────

const ANALYTICS_PAGES = ['/', STUDY_PATH, `${STUDY_PATH}/create-quiz`, '/explore', '/my-learning', '/mypage', '/qa-monitoring-no-such-page'];

test.describe('4. 분석 스크립트', () => {
    test('조건 14: 로그인 화면과 앱 화면마다 분석 스크립트가 한 번만 실린다', async ({ page }) => {
        await resetFakes(studyState());
        await fakeVercelInsights(page);
        const counts: Record<string, number> = {};

        await page.goto('/login');
        await expect.poll(() => insightsScriptCount(page), { message: '/login' }).toBeGreaterThan(0);
        await page.waitForTimeout(500);
        counts['/login'] = await insightsScriptCount(page);

        await signIn(page);
        for (const target of ANALYTICS_PAGES) {
            await page.goto(target);
            await expect.poll(() => insightsScriptCount(page), { message: target }).toBeGreaterThan(0);
            await page.waitForTimeout(500);
            counts[target] = await insightsScriptCount(page);
        }
        expect(counts).toEqual(Object.fromEntries(['/login', ...ANALYTICS_PAGES].map((p) => [p, 1])));
    });

    test('조건 14: 화면 안에서 옮겨 다녀도(클라이언트 이동) 분석 스크립트가 늘지 않는다', async ({ page }) => {
        await resetFakes(studyState());
        await fakeVercelInsights(page);
        await signIn(page);
        await page.goto(STUDY_PATH);
        await expect(page.getByRole('heading', { name: STUDY_TITLE_T, level: 1 })).toBeVisible();
        await expect.poll(() => insightsScriptCount(page)).toBe(1);

        // 사이드바의 홈 링크(next/link)로 옮긴다. 전체 새로 고침이 아니어야 의미가 있다.
        await page.evaluate(() => ((window as unknown as { __qaSameDocument: boolean }).__qaSameDocument = true));
        await page.locator('a[href="/"]').filter({ visible: true }).first().click();
        await expectHomeHeading(page);
        expect(
            await page.evaluate(() => (window as unknown as { __qaSameDocument?: boolean }).__qaSameDocument),
            '클라이언트 이동',
        ).toBe(true);
        await page.waitForTimeout(500);
        expect(await insightsScriptCount(page)).toBe(1);
    });

    test('조건 8: 분석 이벤트의 beforeSend가 주소 쿼리를 지우고 경로는 남긴다', async ({ page }) => {
        await resetFakes(studyState());
        await fakeVercelInsights(page);
        await page.goto('/login?error=oauth_failed');
        await expect.poll(() => insightsScriptCount(page)).toBe(1);
        // <Analytics beforeSend>는 window.va('beforeSend', fn)으로 대기열(window.vaq)에 들어가고, Vercel 스크립트가 이것을 꺼내 쓴다.
        const result = await page.evaluate(() => {
            const queue = (window as unknown as { vaq?: unknown[][] }).vaq ?? [];
            const entry = queue.find((item) => Array.isArray(item) && item[0] === 'beforeSend');
            if (!entry || typeof entry[1] !== 'function') return { found: false } as const;
            const send = entry[1] as (e: { type: string; url: string }) => { type: string; url: string } | null;
            const origin = location.origin;
            return {
                found: true,
                callback: send({ type: 'pageview', url: `${origin}/auth/callback?code=qa-code-(테스트)` }),
                plain: send({ type: 'pageview', url: `${origin}/study/${'s1'}` }),
                event: send({ type: 'event', url: `${origin}/?joinStudy=s1&token=qa-token` }),
                origin,
            } as const;
        });
        expect(result.found, 'window.vaq의 beforeSend').toBe(true);
        if (!result.found) return;
        expect(result.callback?.url).toBe(`${result.origin}/auth/callback`);
        expect(result.plain?.url).toBe(`${result.origin}/study/s1`);
        expect(result.event?.url).toBe(`${result.origin}/`);
    });
});

// ─── 5. 가짜 DSN → 가짜 수집 서버(조건 2·4·5·6·13) ────────────────

// 일부만 잘라 남겨도 찾도록 앞과 뒤를 따로 확인한다(log-privacy.spec.ts와 같은 방식).
const secret = (name: string) => `${name}HEADq7x-${name}TAILz9k`;
const REFRESH = secret('MONRT');
const ACCESS = secret('MONAT');
const CODE = secret('MONCODE');
const FETCH_CODE = secret('MONFETCH');
const NAV_CODE = secret('MONNAV');
const COOKIE = secret('MONCOOKIE');
const fragments = [REFRESH, ACCESS, CODE, FETCH_CODE, NAV_CODE, COOKIE].flatMap((s) => s.split('-'));

function expectNoSecrets(collector: Collector) {
    for (const r of collector.received) {
        const text = `${r.url}\n${JSON.stringify(r.headers)}\n${r.body}`;
        for (const piece of [...fragments, 'Bearer ']) {
            expect(text.includes(piece), `수집 서버에 도착한 내용에 남으면 안 되는 값: ${piece}`).toBe(false);
        }
        expect(r.body).not.toMatch(/["']authorization["']\s*:/i);
        expect(r.body).not.toMatch(/["']cookie["']\s*:/i);
        expect(r.body).not.toMatch(/x-deeps-access-token/i);
    }
}

/** 세션: 캐시된 access token을 쓰는 refresh token 쿠키. 스터디 화면 상태에 덧씌운다. */
const signedIn = (responses: Record<string, unknown> = {}) =>
    studyState(responses, { redis: { [`token:${REFRESH}`]: ACCESS }, accessTokens: [ACCESS] });

const sentryTest = base;
let shared: { url: string; collector: Collector } | undefined;
/** beforeAll이 띄운 두 번째 앱과 수집 서버 */
function current() {
    if (!shared) throw new Error('가짜 DSN 앱이 준비되지 않았습니다.');
    return shared;
}
let stopApp: (() => Promise<void>) | undefined;

sentryTest.describe('5. 가짜 DSN이면 오류가 가짜 수집 서버에 도착하고 비밀 값은 없다', () => {
    // 직렬로 묶지 않는다: 하나가 실패해도 나머지 결과를 본다(실패 뒤에는 작업자가 바뀌어 앱을 다시 빌드한다).

    sentryTest.beforeAll(async () => {
        sentryTest.setTimeout(420_000); // 앱을 한 번 더 빌드한다.
        const collector = await startCollector();
        const app = await startSentryApp(collector.dsn);
        stopApp = app.stop;
        shared = { url: app.browserUrl, collector };
    });

    sentryTest.afterAll(async () => {
        await stopApp?.();
        await shared?.collector.close();
    });

    sentryTest.beforeEach(async ({ context }) => {
        const allowed = [BACKEND_URL, current().url, current().collector.origin];
        // 외부 요청은 막는다(support/browser.ts와 같음). 분석 스크립트 자리는 빈 스크립트로 채운다.
        await context.route(
            (url) => !allowed.includes(url.origin),
            (route) => route.abort('blockedbyclient'),
        );
        await context.route(
            (url) => INSIGHTS_SCRIPT.test(url.pathname),
            (route) => route.fulfill({ status: 200, contentType: 'text/javascript', body: '/* vercel insights (테스트) */' }),
        );
        current().collector.received.length = 0;
    });

    async function signInAt(page: Page, url: string) {
        await page.context().addCookies([
            { name: 'refresh_token', value: REFRESH, url },
            // 스크립트로 읽을 수 있는 쿠키(브라우저 SDK가 쿠키를 붙이지 않는지)
            { name: 'qa_monitoring_probe', value: COOKIE, url },
        ]);
    }

    sentryTest('조건 2·4·13: 화면의 처리되지 않은 오류(창 오류)가 브라우저에서 도착하고, 주소 쿼리·이동 기록·쿠키·토큰이 없다', async ({ page }) => {
        const app = current();
        await resetFakes(signedIn());
        await signInAt(page, app.url);
        await page.goto(`${app.url}/?code=${CODE}`);
        await expectHomeHeading(page);

        const message = '모니터링 확인 오류 (테스트)';
        await page.evaluate(
            async ({ fetchCode, navCode, message }) => {
                // 쿼리가 든 요청·이동 기록(breadcrumb)을 남긴 뒤 처리되지 않은 오류를 낸다.
                await fetch(`/api/studies/me?code=${fetchCode}`).catch(() => undefined);
                history.pushState(null, '', `/?ref=${navCode}`);
                setTimeout(() => {
                    throw new Error(message);
                }, 0);
            },
            { fetchCode: FETCH_CODE, navCode: NAV_CODE, message },
        );

        await expect
            .poll(() => app.collector.events().filter((e) => exceptionValues(e).some((v) => v.includes(message))).length, {
                message: '가짜 수집 서버에 도착한 오류 이벤트',
                timeout: 20_000,
            })
            .toBeGreaterThanOrEqual(1);
        const event = app.collector.events().find((e) => exceptionValues(e).some((v) => v.includes(message))) ?? {};
        expect(event.platform, '브라우저 SDK').toBe('javascript');
        const request = event.request as { url?: string } | undefined;
        if (request?.url) expect(request.url).toBe(`${app.url}/`);
        await page.waitForTimeout(2_000); // 뒤따르는 봉투(세션 등)도 받는다.
        expectNoSecrets(app.collector);
    });

    sentryTest('조건 5·13: 클라이언트 렌더 오류는 루트 오류 경계가 잡아 보내고, 안내 화면이 보인다', async ({ page }) => {
        const app = current();
        await resetFakes(signedIn(CLIENT_CRASH));
        await signInAt(page, app.url);
        await page.goto(`${app.url}${STUDY_PATH}?code=${CODE}`);
        await expect(page.getByText(ERROR_TEXT, { exact: true })).toBeVisible();

        // 경계가 잡은 오류는 창 오류로 번지지 않으므로, 도착했다면 경계(captureException)가 보낸 것이다.
        await expect
            .poll(
                () =>
                    app.collector
                        .events()
                        .filter((e) => e.platform === 'javascript' && exceptionValues(e).some((v) => /filter is not a function/.test(v)))
                        .length,
                { message: '루트 오류 경계가 보낸 브라우저 오류 이벤트', timeout: 20_000 },
            )
            .toBeGreaterThanOrEqual(1);
        await page.waitForTimeout(2_000);
        expectNoSecrets(app.collector);
    });

    sentryTest('조건 6·13: 서버 렌더 오류는 onRequestError로 서버에서 도착하고, 요청 쿠키·토큰 헤더·쿼리가 없다', async ({ page }) => {
        const app = current();
        await resetFakes(signedIn(SERVER_CRASH));
        await signInAt(page, app.url);
        await page.goto(`${app.url}${STUDY_PATH}?code=${CODE}`);
        await expect(page.getByText(ERROR_TEXT, { exact: true })).toBeVisible();

        await expect
            .poll(
                () =>
                    app.collector
                        .events()
                        .filter((e) => e.platform === 'node' && exceptionValues(e).some((v) => /is not iterable/.test(v)))
                        .length,
                { message: '서버(Node)에서 도착한 오류 이벤트', timeout: 20_000 },
            )
            .toBeGreaterThanOrEqual(1);
        await page.waitForTimeout(2_000);
        expectNoSecrets(app.collector);
    });
});
