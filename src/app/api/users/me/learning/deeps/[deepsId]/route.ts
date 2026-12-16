import { NextResponse } from 'next/server';
import { api, backendErrorMessage, backendErrorStatus } from '@/api';
import { requireAccessToken } from '@/api/authSession';

/**
 * #188(3-8) 내 학습 문제 하나(나간 스터디 문제 읽기 전용 화면과 같은 응답).
 * → { deepsId, studyId, studyTitle, studyStatus, isMember, role, title, description, type, choices, isMultipleAnswer,
 *   codeTemplate, createdAt, expiredAt, revealed, explanation, correctChoiceIndexes, correctOx, gradingGuide, myAnswer }
 */
export async function GET(
    _request: Request,
    { params }: { params: Promise<{ deepsId: string }> },
) {
    const accessToken = await requireAccessToken();
    if (!accessToken) {
        return NextResponse.json({ message: 'Unauthorized' }, { status: 401 });
    }

    const { deepsId } = await params;

    try {
        const { data } = await api.get(
            `/users/me/learning/deeps/${encodeURIComponent(deepsId)}`,
            { headers: { Authorization: `Bearer ${accessToken}` } },
        );
        return NextResponse.json(data);
    } catch (error) {
        return NextResponse.json(
            { message: backendErrorMessage(error, '문제를 불러오지 못했어요.') },
            { status: backendErrorStatus(error) },
        );
    }
}
