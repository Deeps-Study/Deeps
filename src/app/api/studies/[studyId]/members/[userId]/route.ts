import { NextRequest, NextResponse } from 'next/server';
import { api, backendErrorMessage, backendErrorStatus } from '@/api';
import { requireAccessToken } from '@/api/authSession';

interface RouteParams {
    params: Promise<{ studyId: string; userId: string }>;
}

/** 멤버 내보내기(방장만). 내 나가기는 정적 경로 members/me가 맡는다. */
export async function DELETE(request: NextRequest, { params }: RouteParams) {
    const accessToken = await requireAccessToken();

    if (!accessToken) {
        return NextResponse.json({ message: 'Unauthorized' }, { status: 401 });
    }

    const { studyId, userId } = await params;

    try {
        await api.delete(`/studies/${studyId}/members/${userId}`, {
            headers: { Authorization: `Bearer ${accessToken}` },
        });

        return new NextResponse(null, { status: 204 });
    } catch (error) {
        return NextResponse.json(
            {
                message: backendErrorMessage(
                    error,
                    '멤버를 내보내지 못했어요. 잠시 후 다시 시도해 주세요.',
                ),
            },
            { status: backendErrorStatus(error) },
        );
    }
}
