import { NextRequest, NextResponse } from 'next/server';
import { api, backendErrorMessage, backendErrorStatus } from '@/api';
import { requireAccessToken } from '@/api/authSession';
import { FEEDBACK_FAILED } from '@/constants/feedback';

/** #224 의견 확인 표시: { checked } → { id, checkedAt, uncheckedCount } */
export async function PATCH(
    request: NextRequest,
    { params }: { params: Promise<{ id: string }> },
) {
    const accessToken = await requireAccessToken();
    if (!accessToken) {
        return NextResponse.json({ message: 'Unauthorized' }, { status: 401 });
    }

    const { id } = await params;
    const body = await request.json().catch(() => ({}));

    try {
        const { data } = await api.patch(
            `/admin/feedback/${encodeURIComponent(id)}`,
            body,
            { headers: { Authorization: `Bearer ${accessToken}` } },
        );
        return NextResponse.json(data);
    } catch (error) {
        return NextResponse.json(
            { message: backendErrorMessage(error, FEEDBACK_FAILED.check) },
            { status: backendErrorStatus(error) },
        );
    }
}
