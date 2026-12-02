import { NextRequest, NextResponse } from 'next/server';
import { api, backendErrorMessage, backendErrorStatus } from '@/api';
import { requireAccessToken } from '@/api/authSession';

interface RouteParams {
    params: Promise<{ studyId: string; deepsId: string }>;
}

export async function GET(_request: NextRequest, { params }: RouteParams) {
    const accessToken = await requireAccessToken();
    if (!accessToken) {
        return NextResponse.json({ message: 'Unauthorized' }, { status: 401 });
    }

    const { studyId, deepsId } = await params;

    try {
        const { data } = await api.get(
            `/studies/${studyId}/deeps/${deepsId}/answers/me`,
            { headers: { Authorization: `Bearer ${accessToken}` } },
        );
        return NextResponse.json(data);
    } catch (error) {
        return NextResponse.json(
            {
                message: backendErrorMessage(
                    error,
                    '내 답변을 불러오지 못했어요.',
                ),
            },
            { status: backendErrorStatus(error) },
        );
    }
}

export async function PATCH(request: NextRequest, { params }: RouteParams) {
    const accessToken = await requireAccessToken();
    if (!accessToken) {
        return NextResponse.json({ message: 'Unauthorized' }, { status: 401 });
    }

    const { studyId, deepsId } = await params;
    const body = await request.json();

    try {
        const { data } = await api.patch(
            `/studies/${studyId}/deeps/${deepsId}/answers/me`,
            body,
            { headers: { Authorization: `Bearer ${accessToken}` } },
        );
        return NextResponse.json(data);
    } catch (error) {
        return NextResponse.json(
            {
                message: backendErrorMessage(
                    error,
                    '답변을 수정하지 못했어요. 잠시 후 다시 시도해 주세요.',
                ),
            },
            { status: backendErrorStatus(error) },
        );
    }
}
