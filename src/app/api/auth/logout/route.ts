import { NextResponse } from 'next/server';
import { api } from '@/api';
import { prepareSessionEnd, endSession } from '@/api/authSession';

export async function POST() {
    const { accessToken, refreshTokens, rotatingTokens } =
        await prepareSessionEnd();
    if (accessToken) {
        // 갱신 직후에는 이전 토큰도 잠깐 통하므로 둘 다 폐기한다.
        await Promise.allSettled(
            refreshTokens.map((refreshToken) =>
                api.post(
                    '/auth/logout',
                    { refreshToken },
                    { headers: { Authorization: `Bearer ${accessToken}` } },
                ),
            ),
        );
    }
    await endSession(refreshTokens, rotatingTokens);
    return NextResponse.json({ message: '로그아웃 되었습니다.' });
}
