import { scrubBreadcrumb, scrubEvent, scrubSpan } from './scrub';

/*
 * 브라우저·Node 서버·엣지가 함께 쓰는 Sentry 초기화 설정(#222).
 * DSN(NEXT_PUBLIC_SENTRY_DSN)이 없거나 비어 있으면 꺼진다.
 * Next·Sentry 런타임 없이 불러올 수 있어야 한다(인수 테스트가 직접 불러온다).
 *
 * - SDK v11은 sendDefaultPii 대신 dataCollection으로 수집 범위를 정한다. 사용자 정보·쿠키·헤더·본문·쿼리·스택 지역 변수를 끈다.
 * - 세션 리플레이와 사용자 정보(setUser)는 넣지 않는다.
 * - 성능 추적은 v11 기본(traceLifecycle 'stream')에서 span 단위로 보내므로 beforeSendSpan에서 주소를 지운다.
 *   beforeSendTransaction은 stream에서 무시되고, 넣으면 SDK가 초기화 때마다 콘솔 경고를 내므로 두지 않는다.
 * - sendDefaultPii는 v11이 읽지 않지만, 켜지 않았음을 드러내려고 false로 둔다.
 */
export function sentryOptions(dsn: string | undefined) {
    const enabled = typeof dsn === 'string' && dsn.trim() !== '';
    return {
        dsn: enabled ? dsn : undefined,
        enabled,
        sendDefaultPii: false as const,
        tracesSampleRate: 0.05,
        dataCollection: {
            userInfo: false as const,
            cookies: false as const,
            httpHeaders: false as const,
            httpBodies: [] as never[],
            urlQueryParams: false as const,
            stackFrameVariables: false as const,
        },
        beforeSend: <T extends object>(event: T): T => scrubEvent(event),
        beforeSendSpan: <T extends object>(span: T): T => scrubSpan(span),
        beforeBreadcrumb: <T extends object>(crumb: T): T => scrubBreadcrumb(crumb),
    };
}
