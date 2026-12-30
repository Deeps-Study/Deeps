import * as Sentry from '@sentry/nextjs';
import { sentryOptions } from '@/lib/monitoring/sentryOptions';

/*
 * 서버(Node)·엣지(proxy) 오류 수집(#222). DSN이 없으면 초기화하지 않는다.
 * 런타임마다 따로 묶이며, @sentry/nextjs가 런타임에 맞는 SDK를 고른다.
 */
export async function register() {
    if (process.env.NEXT_RUNTIME !== 'nodejs' && process.env.NEXT_RUNTIME !== 'edge') return;
    const options = sentryOptions(process.env.NEXT_PUBLIC_SENTRY_DSN);
    if (options.enabled) Sentry.init(options);
}

/** 서버 컴포넌트·Route Handler·proxy의 오류를 보낸다. 초기화하지 않았으면 아무것도 하지 않는다. */
export const onRequestError = Sentry.captureRequestError;
