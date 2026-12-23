import { NextResponse } from 'next/server';
import { api, backendErrorMessage, backendErrorStatus } from '@/api';
import { requireAccessToken } from '@/api/authSession';

/** 연속 학습(#203): { state, days, recoverableUntil?, recoveryCost } */
export async function GET() {
    const accessToken = await requireAccessToken();
    if (!accessToken) {
        return NextResponse.json({ message: 'Unauthorized' }, { status: 401 });
    }
    try {
        const { data } = await api.get('/users/me/streak', {
            headers: { Authorization: `Bearer ${accessToken}` },
        });
        return NextResponse.json(data);
    } catch (error) {
        return NextResponse.json(
            {
                message: backendErrorMessage(
                    error,
                    '연속 학습을 불러오지 못했어요.',
                ),
            },
            { status: backendErrorStatus(error) },
        );
    }
}
