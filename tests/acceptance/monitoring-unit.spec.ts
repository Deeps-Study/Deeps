// #222 조건 3·4·8·10·11: Sentry 공통 설정과 보내기 전 지우기(브라우저 없이 모듈을 직접 불러 확인한다).
// 이슈는 vitest를 제안했지만 QA는 tests/acceptance 밖에 쓸 수 없어(훅 role-qa) Playwright 러너로 같은 검사를 한다.
//
// 개발자가 맞출 이름(이 파일이 직접 불러온다):
// - src/lib/monitoring/sentryOptions.ts
//     export function sentryOptions(dsn: string | undefined): Sentry 초기화 옵션
//     (브라우저·서버·엣지가 모두 sentryOptions(process.env.NEXT_PUBLIC_SENTRY_DSN)으로 초기화한다)
// - src/lib/monitoring/scrub.ts
//     export function scrubUrl(url: string): string                 쿼리(?…)를 뗀 주소
//     export function scrubEvent(event): event                       Sentry 오류·트랜잭션 이벤트
//     export function scrubAnalyticsEvent(event: { url }): event     Vercel Web Analytics beforeSend
// 두 파일은 Next·Sentry 없이 불러올 수 있어야 한다: Sentry 패키지는 `import type`만 쓴다.
//
// Sentry SDK v11(@sentry/core 11.x)은 sendDefaultPii를 읽지 않고 수집 범위를 dataCollection으로 정한다
// (비우면 사용자 정보·쿠키·헤더·본문·쿼리·스택 지역 변수를 기본 수집). 그래서 sentryOptions가 아래를 함께 돌려줘야 한다:
//   dataCollection: {
//       userInfo: false,
//       cookies: false,
//       httpHeaders: false,            // 또는 { request: false, response: … }, 또는 deny에 authorization·cookie·x-deeps-access-token
//       httpBodies: [],                // 적어도 'incomingRequest'·'outgoingRequest'가 없어야 한다
//       urlQueryParams: false,
//       stackFrameVariables: false,    // 서버 페이지의 지역 변수(accessToken 등)가 스택에 실려 가지 않게
//   }
// sendDefaultPii는 v11 타입에 없으면 빼도 된다. 넣는다면 false여야 한다(true 금지).
//
// 성능 추적(tracesSampleRate 0.05)의 주소 지우기는 SDK가 실제로 부르는 단계에 있어야 한다:
//   - traceLifecycle이 없거나 'stream'(v11 기본)이면 beforeSendSpan(스트림 span: name·attributes)에서 지운다.
//     이때 beforeSendTransaction은 SDK가 무시하므로 인정하지 않는다.
//   - traceLifecycle: 'static'으로 두면 beforeSendTransaction에서 지운다.
import { test, expect } from '@playwright/test';
import { sentryOptions } from '../../src/lib/monitoring/sentryOptions';
import { scrubAnalyticsEvent, scrubEvent, scrubUrl } from '../../src/lib/monitoring/scrub';

/* eslint-disable @typescript-eslint/no-explicit-any -- 이벤트 모양은 Sentry 타입과 무관하게 가짜로 만든다 */
type Any = any;
const options = (dsn: string | undefined): Any => sentryOptions(dsn as Any);
const scrub = (event: Any): Any => (scrubEvent as Any)(event);

const DSN = 'https://qatestpublickey@o0.ingest.example.test/1';
const SECRETS = {
    code: 'qaCODEsecret',
    refresh: 'qaREFRESHsecret',
    access: 'qaACCESSsecret',
    cookie: 'qaCOOKIEsecret',
    password: 'qaPASSWORDsecret',
    fetch: 'qaFETCHsecret',
    nav: 'qaNAVsecret',
};

const isOff = (o: Any) => o == null || o.enabled === false || !o.dsn;

/** Sentry가 실제로 채우는 자리에 비밀 값을 넣은 가짜 오류 이벤트 */
function fakeEvent(type?: string): Any {
    return {
        ...(type ? { type } : {}),
        event_id: 'qa-event-(테스트)',
        platform: 'node',
        message: '가짜 오류 (테스트)',
        exception: { values: [{ type: 'TypeError', value: '가짜 오류 (테스트)' }] },
        transaction: '/auth/callback',
        request: {
            url: `https://www.example.test/auth/callback?code=${SECRETS.code}&state=x`,
            method: 'GET',
            query_string: `code=${SECRETS.code}&state=x`,
            cookies: { refresh_token: SECRETS.refresh },
            headers: {
                Authorization: `Bearer ${SECRETS.access}`,
                Cookie: `refresh_token=${SECRETS.refresh}; qa=${SECRETS.cookie}`,
                // 이 앱의 proxy가 페이지 요청에 붙이는 access token 헤더(src/api/refreshCookie.ts).
                // 완료 조건 13: 테스트 토큰이 수집 서버에 도착하면 안 된다.
                'x-deeps-access-token': SECRETS.access,
                'user-agent': 'qa-agent (테스트)',
            },
            data: JSON.stringify({ password: SECRETS.password }),
        },
        // @sentry/nextjs의 onRequestError(captureRequestError)는 요청 경로(쿼리 포함)를 여기에 넣는다.
        contexts: { nextjs: { request_path: `/auth/callback?code=${SECRETS.code}`, route_type: 'render' } },
        breadcrumbs: [
            { category: 'navigation', data: { from: `/?ref=${SECRETS.nav}`, to: `/auth/callback?code=${SECRETS.code}` } },
            { category: 'fetch', type: 'http', data: { method: 'GET', url: `/api/studies/me?code=${SECRETS.fetch}`, status_code: 200 } },
            {
                category: 'xhr',
                type: 'http',
                data: { method: 'GET', url: `https://www.example.test/api/x?token=${SECRETS.fetch}`, status_code: 200 },
            },
            { category: 'console', message: '가짜 로그 (테스트)', level: 'log' },
        ],
    };
}

function expectNoSecrets(value: unknown) {
    const text = JSON.stringify(value);
    for (const secret of Object.values(SECRETS)) expect(text, secret).not.toContain(secret);
    expect(text).not.toContain('Bearer ');
    expect(text).not.toMatch(/"(authorization|cookie)"\s*:/i);
}

const headerNames = (event: Any) => Object.keys(event?.request?.headers ?? {}).map((k) => k.toLowerCase());

test.describe('sentryOptions(조건 1·2·3·10)', () => {
    test('DSN이 없거나 비어 있으면 꺼진다', () => {
        expect(isOff(options(undefined))).toBe(true);
        expect(isOff(options(''))).toBe(true);
    });

    test('DSN이 있으면 켜지고 그 DSN을 쓴다', () => {
        const o = options(DSN);
        expect(o).toBeTruthy();
        expect(o.enabled).not.toBe(false);
        expect(o.dsn).toBe(DSN);
    });

    test('sendDefaultPii는 켜지 않고(false 또는 없음), tracesSampleRate는 0.05(0.1 이하), 표본 함수는 없다', () => {
        const o = options(DSN);
        expect([false, undefined]).toContain(o.sendDefaultPii);
        expect(o.tracesSampleRate).toBe(0.05);
        expect(o.tracesSampleRate).toBeLessThanOrEqual(0.1);
        expect(o.tracesSampler).toBeUndefined();
    });

    test('dataCollection으로 사용자 정보·쿠키·인증 헤더·요청 본문·쿼리·스택 지역 변수 수집을 끈다(SDK v11)', () => {
        const dc = options(DSN).dataCollection;
        expect(dc, 'dataCollection').toBeTruthy();
        expect(dc.userInfo, 'userInfo').toBe(false);
        expect(dc.cookies, 'cookies').toBe(false);
        expect(dc.urlQueryParams, 'urlQueryParams').toBe(false);
        expect(dc.stackFrameVariables, 'stackFrameVariables').toBe(false);
        expect(Array.isArray(dc.httpBodies), 'httpBodies는 배열(비우면 기본 전체 수집)').toBe(true);
        expect(dc.httpBodies).not.toContain('incomingRequest');
        expect(dc.httpBodies).not.toContain('outgoingRequest');

        const headers = dc.httpHeaders;
        const request = headers && typeof headers === 'object' && 'request' in headers ? headers.request : headers;
        if (request !== false) {
            const deny: string[] = (request && typeof request === 'object' && Array.isArray(request.deny) ? request.deny : []).map(
                (h: string) => h.toLowerCase(),
            );
            expect(deny, 'httpHeaders(request)는 false이거나 deny에 인증 헤더가 있어야 한다').toEqual(
                expect.arrayContaining(['authorization', 'cookie', 'x-deeps-access-token']),
            );
        }
    });

    test('세션 리플레이를 켜지 않는다(비율 0 또는 없음, 리플레이 통합 없음)', () => {
        const o = options(DSN);
        expect(o.replaysSessionSampleRate ?? 0).toBe(0);
        expect(o.replaysOnErrorSampleRate ?? 0).toBe(0);
        const integrations: Any[] = typeof o.integrations === 'function' ? o.integrations([]) : (o.integrations ?? []);
        expect(integrations.map((i) => i?.name)).not.toContain('Replay');
    });

    test('오류 이벤트는 beforeSend에서 지운다(있으면 beforeBreadcrumb도)', async () => {
        const o = options(DSN);
        expect(typeof o.beforeSend).toBe('function');
        const sent = await o.beforeSend(fakeEvent(), {});
        expect(sent).toBeTruthy();
        expectNoSecrets(sent);
        if (typeof o.beforeBreadcrumb === 'function') {
            for (const crumb of fakeEvent().breadcrumbs) {
                const kept = o.beforeBreadcrumb(structuredClone(crumb), {});
                if (kept) expectNoSecrets(kept);
            }
        }
    });

    test('성능 추적의 주소는 SDK가 실제로 부르는 단계에서 지운다(stream이면 beforeSendSpan, static이면 beforeSendTransaction)', async () => {
        const o = options(DSN);
        expect([undefined, 'stream', 'static']).toContain(o.traceLifecycle);
        if (o.traceLifecycle === 'static') {
            expect(typeof o.beforeSendTransaction).toBe('function');
            const tx = await o.beforeSendTransaction(fakeEvent('transaction'), {});
            expect(tx).toBeTruthy();
            expectNoSecrets(tx);
            return;
        }
        expect(typeof o.beforeSendSpan, 'stream 모드(기본)에서는 beforeSendSpan').toBe('function');
        // @sentry/core StreamedSpanJSON 모양
        const span = {
            trace_id: '0'.repeat(32),
            span_id: '1'.repeat(16),
            name: `GET /auth/callback?code=${SECRETS.code}`,
            start_timestamp: 1,
            end_timestamp: 2,
            status: 'ok',
            is_segment: true,
            attributes: {
                'url.full': `https://www.example.test/auth/callback?code=${SECRETS.code}`,
                'url.query': `code=${SECRETS.code}`,
                'http.query': `?code=${SECRETS.code}`,
                'http.url': `https://www.example.test/api/x?token=${SECRETS.fetch}`,
                'http.request.header.cookie': `refresh_token=${SECRETS.refresh}`,
                'http.request.header.authorization': `Bearer ${SECRETS.access}`,
                'sentry.op': 'http.server',
            },
        };
        const out = o.beforeSendSpan(structuredClone(span));
        expect(out, 'beforeSendSpan은 span을 돌려줘야 한다').toBeTruthy();
        expectNoSecrets(out);
        expect(out.attributes?.['sentry.op']).toBe('http.server');
    });
});

test.describe('scrubUrl(조건 4)', () => {
    test('쿼리를 떼고 경로는 남긴다', () => {
        expect(scrubUrl('https://www.example.test/auth/callback?code=abc')).toBe('https://www.example.test/auth/callback');
        expect(scrubUrl('/auth/callback?code=abc')).toBe('/auth/callback');
        expect(scrubUrl('/?joinStudy=s1')).toBe('/');
        expect(scrubUrl('http://localhost:3001/study/s1?tab=quiz&code=x')).toBe('http://localhost:3001/study/s1');
    });

    test('쿼리 없는 주소는 그대로다', () => {
        for (const url of ['https://www.example.test/study/s1', '/auth/callback', '/', 'https://www.example.test/']) {
            expect(scrubUrl(url)).toBe(url);
        }
    });
});

test.describe('scrubEvent(조건 4·11)', () => {
    test('쿠키·Authorization·Cookie 헤더·본문·쿼리를 모두 지운다', () => {
        const out = scrub(fakeEvent());
        expectNoSecrets(out);
        expect(out.request?.cookies ?? {}).toEqual({});
        expect(headerNames(out)).not.toContain('authorization');
        expect(headerNames(out)).not.toContain('cookie');
        expect(out.request?.data).toBeUndefined();
        expect(out.request?.query_string || undefined).toBeUndefined();
    });

    test('/auth/callback?code=… 주소는 /auth/callback만 남는다(이벤트 주소·이동 기록)', () => {
        const out = scrub(fakeEvent());
        expect(out.request.url).toBe('https://www.example.test/auth/callback');
        const crumb = (category: string) => (out.breadcrumbs ?? []).find((b: Any) => b.category === category);
        if (crumb('navigation')) {
            expect(crumb('navigation').data.from).toBe('/');
            expect(crumb('navigation').data.to).toBe('/auth/callback');
        }
        if (crumb('fetch')) expect(crumb('fetch').data.url).toBe('/api/studies/me');
        if (crumb('xhr')) expect(crumb('xhr').data.url).toBe('https://www.example.test/api/x');
    });

    test('오류 내용은 남긴다(무엇이 깨졌는지 알아야 한다)', () => {
        const out = scrub(fakeEvent());
        expect(out.exception.values[0]).toMatchObject({ type: 'TypeError', value: '가짜 오류 (테스트)' });
    });

    test('트랜잭션 이벤트도 같은 규칙으로 지운다', () => {
        const out = scrub(fakeEvent('transaction'));
        expectNoSecrets(out);
        expect(out.request.url).toBe('https://www.example.test/auth/callback');
    });

    test('쿼리 없는 주소와 요청 없는 이벤트는 그대로 둔다', () => {
        const plain = {
            exception: { values: [{ type: 'Error', value: 'x (테스트)' }] },
            request: { url: 'https://www.example.test/study/s1', method: 'GET' },
            breadcrumbs: [{ category: 'navigation', data: { from: '/', to: '/study/s1' } }],
        };
        const out = scrub(structuredClone(plain));
        expect(out.request.url).toBe('https://www.example.test/study/s1');
        expect(out.breadcrumbs[0].data).toEqual({ from: '/', to: '/study/s1' });
        expect(scrub({ message: 'm (테스트)' })).toMatchObject({ message: 'm (테스트)' });
    });
});

test.describe('scrubAnalyticsEvent(조건 8)', () => {
    test('분석 이벤트 주소에서 쿼리를 지우고, 이벤트는 버리지 않는다', () => {
        const analytics = scrubAnalyticsEvent as Any;
        expect(analytics({ type: 'pageview', url: `https://www.example.test/auth/callback?code=${SECRETS.code}` })).toEqual({
            type: 'pageview',
            url: 'https://www.example.test/auth/callback',
        });
        expect(analytics({ type: 'pageview', url: 'https://www.example.test/study/s1' })).toEqual({
            type: 'pageview',
            url: 'https://www.example.test/study/s1',
        });
    });
});
