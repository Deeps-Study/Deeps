import { NextRequest, NextResponse } from 'next/server';
import { api, backendErrorMessage, backendErrorStatus } from '@/api';
import { requireAccessToken } from '@/api/authSession';

/**
 * #188(3-8) 내 학습 목록: 내가 답한 문제(kind=answered, 처음 제출 최신순)·낸 문제(kind=created, 출제 최신순).
 * ?kind=&cursor=&limit= → { items: [{ deepsId, studyId, studyTitle, studyStatus, isMember, title, type, at,
 *   expiredAt, revealed, result, content, lateSolved }], nextCursor }
 */
export async function GET(request: NextRequest) {
    const accessToken = await requireAccessToken();
    if (!accessToken) {
        return NextResponse.json({ message: 'Unauthorized' }, { status: 401 });
    }

    const search = request.nextUrl.searchParams;
    const query: Record<string, string> = {};
    for (const key of ['kind', 'cursor', 'limit']) {
        const value = search.get(key);
        if (value) query[key] = value;
    }

    try {
        const { data } = await api.get('/users/me/learning', {
            headers: { Authorization: `Bearer ${accessToken}` },
            params: query,
        });
        return NextResponse.json(data);
    } catch (error) {
        return NextResponse.json(
            // 화면(MyLearningList)은 이 기본 문구를 "백엔드 message 없음"으로 본다.
            {
                message: backendErrorMessage(
                    error,
                    '내 학습 기록을 불러오지 못했어요.',
                ),
            },
            { status: backendErrorStatus(error) },
        );
    }
}
