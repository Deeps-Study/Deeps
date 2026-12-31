import { NextResponse, type NextRequest } from 'next/server';
import {
    PAGE_ACCESS_HEADER,
    REFRESH_COOKIE,
    refreshCookieOptions,
} from '@/api/refreshCookie';
import { getAccessToken } from '@/api/session';

/*
 * 페이지를 그리는 중에는 쿠키를 저장할 수 없어, 그 앞에서 세션을 갱신한다(#194).
 * 로그인 화면 이동은 복귀 주소가 다른 각 페이지가 정한다.
 */
export async function proxy(request: NextRequest) {
    const headers = new Headers(request.headers);
    headers.delete(PAGE_ACCESS_HEADER); // 밖에서 온 값은 쓰지 않는다.

    const sent = request.cookies.get(REFRESH_COOKIE)?.value;
    const session = sent ? await getAccessToken(sent) : null;
    if (session) headers.set(PAGE_ACCESS_HEADER, session.accessToken);

    const response = NextResponse.next({ request: { headers } });
    if (session && session.refreshToken !== sent) {
        response.cookies.set(
            REFRESH_COOKIE,
            session.refreshToken,
            refreshCookieOptions,
        );
    }
    return response;
}

export const config = {
    // /api는 Route Handler가 직접 갱신·저장한다.
    // /_vercel은 방문 통계 스크립트·수집 주소(#222)라 세션을 갱신하지 않는다.
    matcher: ['/((?!(?:api|_next|_vercel|auth/callback|login)(?:/|$)|favicon.ico).*)'],
};
