import { NextResponse } from 'next/server';
import { api, backendErrorMessage, backendErrorStatus } from '@/api';
import { requireAccessToken } from '@/api/authSession';

/** 월간 퀘스트(#176): { month, resetsAt, levels, create: { count, rewardedLevels }, solve } */
export async function GET() {
    const accessToken = await requireAccessToken();
    if (!accessToken) {
        return NextResponse.json({ message: 'Unauthorized' }, { status: 401 });
    }
    try {
        const { data } = await api.get('/users/me/quests', {
            headers: { Authorization: `Bearer ${accessToken}` },
        });
        return NextResponse.json(data);
    } catch (error) {
        return NextResponse.json(
            {
                message: backendErrorMessage(
                    error,
                    '월간 퀘스트를 불러오지 못했어요.',
                ),
            },
            { status: backendErrorStatus(error) },
        );
    }
}
