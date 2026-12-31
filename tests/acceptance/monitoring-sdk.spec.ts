// #222 조건 3·4·13: 실제 Sentry SDK가 공통 설정(sentryOptions)으로 "보내는 내용"에 쿼리·쿠키·토큰·본문이 없는지 본다.
// 설정 값만 보는 시험(monitoring-unit.spec.ts)은 SDK가 무시하는 옵션(예: v11 stream 모드의 beforeSendTransaction,
// v11이 읽지 않는 sendDefaultPii)도 통과시키므로, 실제 SDK 처리 단계를 거친 결과를 메모리 transport로 받는다.
//
// - SDK: @sentry/node(@sentry/nextjs의 서버 쪽이 쓰는 SDK, @sentry/nextjs 설치 때 함께 설치된다).
// - 전역 init을 하지 않는다: 이 작업자(Playwright worker)의 http 등에 계측이 붙지 않도록 Scope에 클라이언트를 따로 묶는다.
// - 네트워크로 보내지 않는다: transport가 본문을 배열에 담기만 한다. DSN 주소는 쓰이지 않는 예시 주소다.
// - 요청 정보는 @sentry/nextjs의 onRequestError(captureRequestError)가 하는 것처럼 scope의 normalizedRequest와
//   contexts.nextjs.request_path로 넣는다.
import { test, expect } from '@playwright/test';
import { NodeClient, Scope, createTransport, defaultStackParser, requestDataIntegration } from '@sentry/node';
import { sentryOptions } from '../../src/lib/monitoring/sentryOptions';

/* eslint-disable @typescript-eslint/no-explicit-any -- SDK 내부 모양을 가짜로 넣는다 */
type Any = any;

const DSN = 'https://qatestpublickey@o0.ingest.example.test/1';
const SECRETS = {
    code: 'qaSDKCODEsecret',
    refresh: 'qaSDKREFRESHsecret',
    access: 'qaSDKACCESSsecret',
    cookie: 'qaSDKCOOKIEsecret',
    password: 'qaSDKPASSWORDsecret',
    nav: 'qaSDKNAVsecret',
    fetch: 'qaSDKFETCHsecret',
};

function memoryClient() {
    const sent: string[] = [];
    const transport = (options: Any) =>
        createTransport(options, async (request: Any) => {
            const body = request.body;
            sent.push(typeof body === 'string' ? body : Buffer.from(body).toString('utf8'));
            return { statusCode: 200 };
        });
    const options = sentryOptions(DSN) as Any;
    const client = new NodeClient({
        ...options,
        dsn: DSN,
        transport,
        stackParser: defaultStackParser,
        // 요청 정보를 이벤트에 옮기는 SDK 기본 통합. dataCollection이 무엇을 옮길지 정한다.
        integrations: [requestDataIntegration()],
    } as Any);
    const scope = new Scope();
    scope.setClient(client);
    client.init();
    return { client, scope, sent };
}

test.describe('실제 SDK가 보내는 내용(메모리 transport)', () => {
    test('서버 요청 오류: 쿼리·쿠키·인증 헤더·access token 헤더·본문·이동 기록 쿼리가 보내는 내용에 없다', async () => {
        const { client, scope, sent } = memoryClient();
        scope.setSDKProcessingMetadata({
            normalizedRequest: {
                url: `https://www.example.test/auth/callback?code=${SECRETS.code}`,
                method: 'POST',
                query_string: `code=${SECRETS.code}`,
                cookies: { refresh_token: SECRETS.refresh, qa: SECRETS.cookie },
                headers: {
                    authorization: `Bearer ${SECRETS.access}`,
                    cookie: `refresh_token=${SECRETS.refresh}; qa=${SECRETS.cookie}`,
                    'x-deeps-access-token': SECRETS.access,
                    'user-agent': 'qa-agent (테스트)',
                },
                data: JSON.stringify({ password: SECRETS.password }),
            },
        });
        scope.setContext('nextjs', { request_path: `/auth/callback?code=${SECRETS.code}`, route_type: 'render' });
        scope.addBreadcrumb({ category: 'navigation', data: { from: `/?ref=${SECRETS.nav}`, to: `/auth/callback?code=${SECRETS.code}` } });
        scope.addBreadcrumb({ category: 'fetch', type: 'http', data: { method: 'GET', url: `/api/studies/me?code=${SECRETS.fetch}` } });

        scope.captureException(new Error('실제 SDK 확인 오류 (테스트)'));
        await client.flush(5_000);
        await client.close(1_000);

        const all = sent.join('\n');
        expect(all, '오류 이벤트가 transport까지 왔다').toContain('실제 SDK 확인 오류 (테스트)');
        for (const secret of Object.values(SECRETS)) expect(all, secret).not.toContain(secret);
        expect(all).not.toContain('Bearer ');
        expect(all).not.toMatch(/"(authorization|cookie|x-deeps-access-token)"\s*:/i);
        // 경로는 남는다(어디서 났는지 알아야 한다).
        expect(all).toContain('/auth/callback');
    });
});
