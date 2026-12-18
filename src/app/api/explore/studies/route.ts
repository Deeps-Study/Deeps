import { NextRequest, NextResponse } from 'next/server';
import { api, backendErrorMessage, backendErrorStatus } from '@/api';
import { requireAccessToken } from '@/api/authSession';

/**
 * #192(3-10) 탐색 목록: 방장이 "탐색에 공개"를 켠 스터디(만든 시각 최신순).
 * ?q=&cursor=&limit= → { items: [{ id, title, description, tags, startDate, endDate, status,
 *   currentMemberCount, maxMemberCount, isMember, hasPassword }], nextCursor }
 */
export async function GET(request: NextRequest) {
    const accessToken = await requireAccessToken();
    if (!accessToken) {
        return NextResponse.json({ message: 'Unauthorized' }, { status: 401 });
    }

    const search = request.nextUrl.searchParams;
    const query: Record<string, string> = {};
    for (const key of ['q', 'cursor', 'limit']) {
        const value = search.get(key);
        if (value) query[key] = value;
    }

    try {
        const { data } = await api.get('/explore/studies', {
            headers: { Authorization: `Bearer ${accessToken}` },
            params: query,
        });
        return NextResponse.json(data);
    } catch (error) {
        return NextResponse.json(
            {
                message: backendErrorMessage(
                    error,
                    '탐색 목록을 불러오지 못했어요.',
                ),
            },
            { status: backendErrorStatus(error) },
        );
    }
}
