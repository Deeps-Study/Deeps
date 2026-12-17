/* 로그인 쿠키와 페이지용 내부 헤더. proxy에서도 쓰므로 next/headers를 가져오지 않는다. */

export const REFRESH_COOKIE = 'refresh_token';

export const refreshCookieOptions = {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax' as const,
    maxAge: 60 * 60 * 24 * 30, // 30일
    path: '/',
};

/* proxy가 페이지에 access token을 넘기는 요청 헤더. 브라우저로 나가지 않는다. */
export const PAGE_ACCESS_HEADER = 'x-deeps-access-token';
