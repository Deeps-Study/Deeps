import { NextRequest, NextResponse } from 'next/server';
import { api, backendErrorMessage, backendErrorStatus } from '@/api';
import { requireAccessToken } from '@/api/authSession';

/** #217 코인 현상금 참여(입장료 1코인). 응답 { joined, charged, balance, participantCount }를 그대로 돌려준다. */
export async function POST(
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
        const { data } = await api.post(
            `/studies/${studyId}/deeps/${deepsId}/bounty/join`,
            {},
            { headers: { Authorization: `Bearer ${accessToken}` } },
        );
        return NextResponse.json(data);
    } catch (error) {
        return NextResponse.json(
            { message: backendErrorMessage(error, '참여하지 못했어요. 잠시 후 다시 시도해 주세요.') },
            { status: backendErrorStatus(error) },
        );
    }
}
