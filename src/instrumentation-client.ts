import * as Sentry from '@sentry/nextjs';
import { sentryOptions } from '@/lib/monitoring/sentryOptions';

// 브라우저 오류 수집(#222). DSN이 없으면 초기화하지 않는다.
const options = sentryOptions(process.env.NEXT_PUBLIC_SENTRY_DSN);
if (options.enabled) Sentry.init(options);

/** 화면 이동을 성능 추적에 잇는다. 초기화하지 않았으면 아무것도 하지 않는다. */
export const onRouterTransitionStart = Sentry.captureRouterTransitionStart;
