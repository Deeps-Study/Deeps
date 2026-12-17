import { NextResponse } from 'next/server';
import { api, backendErrorMessage, backendErrorStatus } from '@/api';
import {
    requireAccessToken,
    prepareSessionEnd,
    endSession,
} from '@/api/authSession';
import type { CurrentUserModel } from '@/types/user';

export async function GET() {
    const accessToken = await requireAccessToken();
    if (!accessToken) {
        return NextResponse.json({ message: 'Unauthorized' }, { status: 401 });
    }
    try {
        const { data } = await api.get<CurrentUserModel>('/users/me', {
            headers: { Authorization: `Bearer ${accessToken}` },
        });
        return NextResponse.json(data);
    } catch (error) {
        return NextResponse.json(
            {
                message: backendErrorMessage(
                    error,
                    '내 정보를 불러오지 못했어요.',
                ),
            },
            { status: backendErrorStatus(error) },
        );
    }
}

export async function DELETE() {
    const { accessToken, refreshTokens, rotatingTokens } =
        await prepareSessionEnd();
    if (!accessToken) {
        return NextResponse.json({ message: 'Unauthorized' }, { status: 401 });
    }
    try {
        await api.delete('/users/me', {
            headers: { Authorization: `Bearer ${accessToken}` },
        });
    } catch (error) {
        return NextResponse.json(
            {
                message: backendErrorMessage(
                    error,
                    '회원 탈퇴를 하지 못했어요. 잠시 후 다시 시도해 주세요.',
                ),
            },
            { status: backendErrorStatus(error) },
        );
    }
    await endSession(refreshTokens, rotatingTokens);
    return NextResponse.json({ message: '회원 탈퇴가 완료되었습니다.' });
}
