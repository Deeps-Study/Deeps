import { NextRequest, NextResponse } from 'next/server';
import { api, backendErrorMessage, backendErrorStatus } from '@/api';
import { requireAccessToken } from '@/api/authSession';

interface RouteParams {
    params: Promise<{ studyId: string }>;
}

/** 방장 위임하기(방장은 스터디에 남는다). 본문 { nextHostId } */
export async function PATCH(request: NextRequest, { params }: RouteParams) {
    const accessToken = await requireAccessToken();

    if (!accessToken) {
        return NextResponse.json({ message: 'Unauthorized' }, { status: 401 });
    }

    const { studyId } = await params;

    try {
        const body = await request.json().catch(() => null);

        await api.patch(`/studies/${studyId}/host`, body ?? {}, {
            headers: { Authorization: `Bearer ${accessToken}` },
        });

        return new NextResponse(null, { status: 204 });
    } catch (error) {
        return NextResponse.json(
            {
                message: backendErrorMessage(
                    error,
                    '방장 권한을 위임하지 못했어요. 잠시 후 다시 시도해 주세요.',
                ),
            },
            { status: backendErrorStatus(error) },
        );
    }
}
