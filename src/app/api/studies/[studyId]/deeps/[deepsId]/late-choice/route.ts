import { NextRequest, NextResponse } from 'next/server';
import { api, backendErrorMessage, backendErrorStatus } from '@/api';
import { requireAccessToken } from '@/api/authSession';

/** #178 마감 후 선택(2코인으로 풀기 / 정답 바로 보기). 본문 { choice }를 그대로 넘긴다. */
export async function POST(
    request: NextRequest,
    {
        params,
    }: {
        params: Promise<{ studyId: string; deepsId: string }>;
    },
) {
    const accessToken = await requireAccessToken();
    if (!accessToken) {
        return NextResponse.json({ message: 'Unauthorized' }, { status: 401 });
    }

    const { studyId, deepsId } = await params;
    const body = await request.json().catch(() => ({}));

    try {
        const { data } = await api.post(
            `/studies/${studyId}/deeps/${deepsId}/late-choice`,
            body,
            { headers: { Authorization: `Bearer ${accessToken}` } },
        );
        return NextResponse.json(data);
    } catch (error) {
        return NextResponse.json(
            { message: backendErrorMessage(error, '선택하지 못했어요. 잠시 후 다시 시도해 주세요.') },
            { status: backendErrorStatus(error) },
        );
    }
}
