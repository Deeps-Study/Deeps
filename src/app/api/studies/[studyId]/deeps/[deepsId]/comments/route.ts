import { NextRequest, NextResponse } from 'next/server';
import { api, backendErrorMessage, backendErrorStatus } from '@/api';
import { requireAccessToken } from '@/api/authSession';

/** #180 문제 하나의 답변 댓글·답글 전부(오래된 순, 페이지 없음) */
export async function GET(
    _request: NextRequest,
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

    try {
        const { data } = await api.get(
            `/studies/${studyId}/deeps/${deepsId}/comments`,
            { headers: { Authorization: `Bearer ${accessToken}` } },
        );
        return NextResponse.json(data);
    } catch (error) {
        return NextResponse.json(
            { message: backendErrorMessage(error, '댓글을 불러오지 못했어요.') },
            { status: backendErrorStatus(error) },
        );
    }
}
