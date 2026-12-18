import { NextResponse } from 'next/server';
import { api, backendErrorMessage, backendErrorStatus } from '@/api';
import { requireAccessToken } from '@/api/authSession';

/** 홈 이번 주 학습 리포트(#168): { totalCount, completedCount, nextStudyId } */
export async function GET() {
    const accessToken = await requireAccessToken();
    if (!accessToken) {
        return NextResponse.json({ message: 'Unauthorized' }, { status: 401 });
    }
    try {
        const { data } = await api.get('/users/me/weekly-report', {
            headers: { Authorization: `Bearer ${accessToken}` },
        });
        return NextResponse.json(data);
    } catch (error) {
        return NextResponse.json(
            {
                message: backendErrorMessage(
                    error,
                    '이번 주 학습 리포트를 불러오지 못했어요.',
                ),
            },
            { status: backendErrorStatus(error) },
        );
    }
}
