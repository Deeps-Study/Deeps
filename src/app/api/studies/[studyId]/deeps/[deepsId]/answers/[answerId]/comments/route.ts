import { NextRequest, NextResponse } from 'next/server';
import { api, backendErrorMessage, backendErrorStatus } from '@/api';
import { requireAccessToken } from '@/api/authSession';

/** #180 답변에 댓글(본문 { content }) 또는 답글(본문 { content, parentId })을 단다. 본문은 그대로 넘긴다. */
export async function POST(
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
    const body = await request.json().catch(() => ({}));
    const isReply =
        typeof body === 'object' && body !== null && 'parentId' in body;

    try {
        const { data } = await api.post(
            `/studies/${studyId}/deeps/${deepsId}/answers/${answerId}/comments`,
            body,
            { headers: { Authorization: `Bearer ${accessToken}` } },
        );
        return NextResponse.json(data, { status: 201 });
    } catch (error) {
        return NextResponse.json(
            {
                message: backendErrorMessage(
                    error,
                    isReply
                        ? '답글을 등록하지 못했어요. 잠시 후 다시 시도해 주세요.'
                        : '댓글을 등록하지 못했어요. 잠시 후 다시 시도해 주세요.',
                ),
            },
            { status: backendErrorStatus(error) },
        );
    }
}
