import { cache } from 'react';
import { cookies, headers } from 'next/headers';
import {
    PAGE_ACCESS_HEADER,
    REFRESH_COOKIE,
    refreshCookieOptions,
} from './refreshCookie';
import {
    clearSession,
    getAccessToken,
    getCachedAccessToken,
    linkedRefreshTokens,
    rotatingRefreshTokens,
    markSessionEnded,
    cacheAccessToken,
} from './session';
import { errorSummary } from '@/utils/errorSummary';

export { REFRESH_COOKIE };

// auth/callback 등 다른 파일에서 쓸 수 있도록 재수출
export { cacheAccessToken };

/*
 * 페이지용: proxy가 넘긴 값, 없으면 캐시까지만 본다.
 * 그리는 중에는 쿠키를 저장할 수 없으므로 갱신하지 않는다.
 */
export const requirePageAccessToken = cache(
    async (): Promise<string | null> => {
        const cookieStore = await cookies();
        const refreshToken = cookieStore.get(REFRESH_COOKIE)?.value;
        if (!refreshToken) return null;

        const passed = (await headers()).get(PAGE_ACCESS_HEADER);
        return passed ?? getCachedAccessToken(refreshToken);
    },
);

/* Route Handler용: 필요하면 갱신하고 새 쿠키를 저장한다. */
export const requireAccessToken = cache(async (): Promise<string | null> => {
    const cookieStore = await cookies();
    const refreshToken = cookieStore.get(REFRESH_COOKIE)?.value;
    if (!refreshToken) return null;

    // Redis 기반 getAccessToken 호출
    const result = await getAccessToken(refreshToken);
    if (!result) {
        return null;
    }

    if (result.refreshToken !== refreshToken) {
        cookieStore.set(
            REFRESH_COOKIE,
            result.refreshToken,
            refreshCookieOptions,
        );
    }

    return result.accessToken;
});

/*
 * 로그아웃·탈퇴 준비: 지워야 할 Refresh Token을 모두 모은다.
 * 갱신하면 쿠키 값이 바뀌므로 요청에 온 값을 먼저 읽는다.
 */
export async function prepareSessionEnd(): Promise<{
    accessToken: string | null;
    refreshTokens: string[];
    rotatingTokens: string[];
}> {
    const cookieStore = await cookies();
    const sent = cookieStore.get(REFRESH_COOKIE)?.value;
    // 아래 갱신이 표시를 지울 수 있어, 다른 요청의 갱신 중 표시를 먼저 읽는다.
    const rotatingTokens = sent
        ? await rotatingRefreshTokens(await linkedRefreshTokens([sent]))
        : [];
    const accessToken = await requireAccessToken();
    const current = cookieStore.get(REFRESH_COOKIE)?.value;
    const known = [sent, current].filter((token): token is string => !!token);

    return {
        accessToken,
        refreshTokens: await linkedRefreshTokens([...new Set(known)]),
        rotatingTokens,
    };
}

export async function setSessionCookie(refreshToken: string): Promise<void> {
    const cookieStore = await cookies();
    try {
        cookieStore.set(REFRESH_COOKIE, refreshToken, refreshCookieOptions);
    } catch (e) {
        console.error('쿠키 설정 실패:', errorSummary(e));
    }
}

export async function endSession(
    refreshTokens: string[],
    rotatingTokens: string[],
): Promise<void> {
    // 그 사이에 시작한 갱신까지 모아 종료 표시를 남긴다.
    const ended = new Set([
        ...rotatingTokens,
        ...(await rotatingRefreshTokens(refreshTokens)),
    ]);
    await Promise.all([...ended].map(markSessionEnded));
    // Redis 삭제 함수 비동기 호출
    await Promise.all(refreshTokens.map(clearSession));
    const cookieStore = await cookies();
    try {
        cookieStore.delete(REFRESH_COOKIE);
    } catch (e) {
        console.error('쿠키 삭제 실패:', errorSummary(e));
    }
}
