import { NextResponse } from 'next/server';
import { api, backendErrorMessage, backendErrorStatus } from '@/api';
import { requireAccessToken } from '@/api/authSession';

/** 마이페이지 학습 잔디: 최근 84일(KST) 날짜별 활동 수 { days: [{ date, count }] } */
export async function GET() {
    const accessToken = await requireAccessToken();
    if (!accessToken) {
        return NextResponse.json({ message: 'Unauthorized' }, { status: 401 });
    }
    try {
        const { data } = await api.get('/users/me/activity', {
            headers: { Authorization: `Bearer ${accessToken}` },
        });
        return NextResponse.json(data);
    } catch (error) {
        return NextResponse.json(
            {
                message: backendErrorMessage(
                    error,
                    '활동 기록을 불러오지 못했어요.',
                ),
            },
            { status: backendErrorStatus(error) },
        );
    }
}
