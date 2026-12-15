import { NextRequest, NextResponse } from 'next/server';
import { api, backendErrorMessage, backendErrorStatus } from '@/api';
import { requireAccessToken } from '@/api/authSession';

/** #180 내 댓글·답글 삭제 */
export async function DELETE(
    _request: NextRequest,
    {
        params,
    }: {
        params: Promise<{ studyId: string; deepsId: string; commentId: string }>;
    },
) {
    const accessToken = await requireAccessToken();
    if (!accessToken) {
        return NextResponse.json({ message: 'Unauthorized' }, { status: 401 });
    }

    const { studyId, deepsId, commentId } = await params;

    try {
        await api.delete(
            `/studies/${studyId}/deeps/${deepsId}/comments/${commentId}`,
            { headers: { Authorization: `Bearer ${accessToken}` } },
        );
        return new NextResponse(null, { status: 204 });
    } catch (error) {
        return NextResponse.json(
            { message: backendErrorMessage(error, '댓글을 삭제하지 못했어요. 잠시 후 다시 시도해 주세요.') },
            { status: backendErrorStatus(error) },
        );
    }
}
