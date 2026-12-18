import { NextRequest, NextResponse } from 'next/server';
import { api, backendErrorMessage, backendErrorStatus } from '@/api';
import { requireAccessToken } from '@/api/authSession';

/** 출제자 채점(#173): 주관식·코드 답변을 정답/오답으로 */
export async function PUT(
    request: NextRequest,
    {
        params,
    }: {
        params: Promise<{ studyId: string; deepsId: string; answerId: string }>;
    },
) {
    const accessToken = await requireAccessToken();
    if (!accessToken) {
        return NextResponse.json({ message: 'Unauthorized' }, { status: 401 });
    }

    const { studyId, deepsId, answerId } = await params;
    const body = await request.json();

    try {
        const { data } = await api.put(
            `/studies/${studyId}/deeps/${deepsId}/answers/${answerId}/grade`,
            body,
            { headers: { Authorization: `Bearer ${accessToken}` } },
        );
        return NextResponse.json(data);
    } catch (error) {
        return NextResponse.json(
            { message: backendErrorMessage(error, '채점하지 못했어요. 잠시 후 다시 시도해 주세요.') },
            { status: backendErrorStatus(error) },
        );
    }
}
