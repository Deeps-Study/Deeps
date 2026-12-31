/*
 * 오류 보고(Sentry)와 방문 통계(Vercel Web Analytics)로 보내기 직전에 개인정보·비밀 값을 지운다(#222).
 * 주소 쿼리, 요청 쿠키·본문, 인증 헤더를 뺀다. 오류 내용(무엇이 깨졌는지)은 남긴다.
 * Next·Sentry 런타임 없이 불러올 수 있어야 한다(인수 테스트가 직접 불러온다). 그래서 Sentry 패키지를 불러오지 않는다.
 */

type Loose = Record<string, unknown>;

const SENSITIVE_HEADERS = new Set(['authorization', 'cookie', 'set-cookie', 'x-deeps-access-token']);

const isRecord = (value: unknown): value is Loose => typeof value === 'object' && value !== null && !Array.isArray(value);

/** 주소에서 쿼리(?…)와 그 뒤(#…)를 뗀다. 쿼리가 없는 주소는 그대로 둔다. */
export function scrubUrl(url: string): string {
    if (typeof url !== 'string') return url;
    const cut = url.search(/[?#]/);
    return cut === -1 ? url : url.slice(0, cut);
}

function scrubUrlField(target: Loose, key: string) {
    if (typeof target[key] === 'string') target[key] = scrubUrl(target[key] as string);
}

function scrubHeaders(headers: unknown): unknown {
    if (!isRecord(headers)) return headers;
    const kept: Loose = {};
    for (const [name, value] of Object.entries(headers)) {
        if (!SENSITIVE_HEADERS.has(name.toLowerCase())) kept[name] = value;
    }
    return kept;
}

/** 이동 기록(breadcrumb)의 주소에서 쿼리를 지운다. */
export function scrubBreadcrumb<T extends object>(crumb: T): T {
    const data = (crumb as Loose).data;
    if (isRecord(data)) {
        for (const key of ['url', 'from', 'to']) scrubUrlField(data, key);
    }
    return crumb;
}

/** span 속성: 쿼리 속성과 민감한 헤더를 빼고, 주소 속성은 쿼리를 지운다. */
function scrubAttributes(attributes: unknown) {
    if (!isRecord(attributes)) return;
    for (const key of Object.keys(attributes)) {
        const lower = key.toLowerCase();
        const header = /^http\.(request|response)\.header\.(.+)$/.exec(lower);
        if (/query/.test(lower) || (header && SENSITIVE_HEADERS.has(header[2]))) {
            delete attributes[key];
            continue;
        }
        if (!/(url|target|path|route)/.test(lower)) continue;
        const value = attributes[key];
        if (typeof value === 'string') attributes[key] = scrubUrl(value);
        else if (isRecord(value) && typeof value.value === 'string') value.value = scrubUrl(value.value);
    }
}

/** 성능 추적 span(이름·속성)의 주소에서 쿼리와 민감한 헤더를 지운다. */
export function scrubSpan<T extends object>(span: T): T {
    const target = span as Loose;
    scrubUrlField(target, 'name');
    scrubUrlField(target, 'description');
    scrubAttributes(target.attributes);
    scrubAttributes(target.data);
    return span;
}

/** Sentry 오류·트랜잭션 이벤트에서 쿠키·인증 헤더·요청 본문·주소 쿼리를 지운다. */
export function scrubEvent<T extends object>(event: T): T {
    const target = event as Loose;
    delete target.user;

    const request = target.request;
    if (isRecord(request)) {
        delete request.cookies;
        delete request.data;
        delete request.query_string;
        if ('headers' in request) request.headers = scrubHeaders(request.headers);
        scrubUrlField(request, 'url');
    }

    scrubUrlField(target, 'transaction');

    const contexts = target.contexts;
    if (isRecord(contexts) && isRecord(contexts.nextjs)) scrubUrlField(contexts.nextjs, 'request_path');

    const tags = target.tags;
    if (isRecord(tags)) scrubUrlField(tags, 'url');

    if (Array.isArray(target.breadcrumbs)) {
        target.breadcrumbs = target.breadcrumbs.map((crumb) => (isRecord(crumb) ? scrubBreadcrumb(crumb) : crumb));
    }
    if (Array.isArray(target.spans)) {
        target.spans = target.spans.map((span) => (isRecord(span) ? scrubSpan(span) : span));
    }
    return event;
}

/** Vercel Web Analytics beforeSend: 이벤트 주소에서 쿼리를 지운다. 이벤트는 버리지 않는다. */
export function scrubAnalyticsEvent<T extends { url: string }>(event: T): T {
    return { ...event, url: scrubUrl(event.url) };
}
