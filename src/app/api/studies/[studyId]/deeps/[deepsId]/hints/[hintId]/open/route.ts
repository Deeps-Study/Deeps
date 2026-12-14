import { NextRequest, NextResponse } from 'next/server';
import { api, backendErrorMessage, backendErrorStatus } from '@/api';
import { requireAccessToken } from '@/api/authSession';

/** #178 힌트 구매(마감 전 1코인). 응답 { hint, charged, balance }를 그대로 돌려준다. */
export async function POST(
    _request: NextRequest,
    {
        params,
    }: {
        params: Promise<{ studyId: string; deepsId: string; hintId: string }>;
    },
) {
    const accessToken = await requireAccessToken();
    if (!accessToken) {
        return NextResponse.json({ message: 'Unauthorized' }, { status: 401 });
    }

    const { studyId, deepsId, hintId } = await params;

    try {
        const { data } = await api.post(
            `/studies/${studyId}/deeps/${deepsId}/hints/${hintId}/open`,
            {},
            { headers: { Authorization: `Bearer ${accessToken}` } },
        );
        return NextResponse.json(data);
    } catch (error) {
        return NextResponse.json(
            { message: backendErrorMessage(error, '힌트를 열지 못했어요. 잠시 후 다시 시도해 주세요.') },
            { status: backendErrorStatus(error) },
        );
    }
}
