import { NextRequest, NextResponse } from 'next/server';
import { api, backendErrorMessage, backendErrorStatus } from '@/api';
import { requireAccessToken } from '@/api/authSession';

/**
 * #183 스터디 풀이 탭: 내가 이 스터디에 낸 답변 목록(처음 제출 시각 최신순).
 * ?cursor=&limit= → { items: [{ answerId, deepsId, title, type, submittedAt, revealed, result, recommendCount, commentCount, content, lateSolved }], nextCursor }
 */
export async function GET(
    request: NextRequest,
    { params }: { params: Promise<{ studyId: string }> },
) {
    const accessToken = await requireAccessToken();
    if (!accessToken) {
        return NextResponse.json({ message: 'Unauthorized' }, { status: 401 });
    }

    const { studyId } = await params;
    const search = request.nextUrl.searchParams;
    const query: Record<string, string> = {};
    for (const key of ['cursor', 'limit']) {
        const value = search.get(key);
        if (value) query[key] = value;
    }

    try {
        const { data } = await api.get(`/studies/${studyId}/answers/me`, {
            headers: { Authorization: `Bearer ${accessToken}` },
            params: query,
        });
        return NextResponse.json(data);
    } catch (error) {
        return NextResponse.json(
            // 화면(StudySolutions)은 이 기본 문구를 "백엔드 message 없음"으로 본다.
            {
                message: backendErrorMessage(
                    error,
                    '풀이 기록을 불러오지 못했어요.',
                ),
            },
            { status: backendErrorStatus(error) },
        );
    }
}
