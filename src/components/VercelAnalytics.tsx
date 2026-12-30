'use client';

import { Analytics } from '@vercel/analytics/next';
import { scrubAnalyticsEvent } from '@/lib/monitoring/scrub';

/*
 * 방문 통계(Vercel Web Analytics, #222). 루트 레이아웃에서 한 번만 그린다.
 * 서버 컴포넌트인 layout.tsx는 함수(beforeSend)를 넘길 수 없어 이 클라이언트 감싸개에 둔다.
 * 이벤트 주소의 쿼리를 지운다.
 */
export default function VercelAnalytics() {
    return <Analytics beforeSend={scrubAnalyticsEvent} />;
}
