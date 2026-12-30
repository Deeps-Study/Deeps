import { NextRequest, NextResponse } from 'next/server';
import { api, backendErrorMessage, backendErrorStatus } from '@/api';
import { requireAccessToken } from '@/api/authSession';
import { FEEDBACK_FAILED } from '@/constants/feedback';

/**
 * #224 관리자 의견함 목록(최신순). 관리자가 아니면 백엔드가 404를 준다.
 * ?cursor=&limit=&checked= → { items: [{ id, kind, content, pagePath, createdAt, checkedAt,
 *   author: { nickname } | null }], nextCursor, uncheckedCount, totalCount }
 */
export async function GET(request: NextRequest) {
    const accessToken = await requireAccessToken();
    if (!accessToken) {
        return NextResponse.json({ message: 'Unauthorized' }, { status: 401 });
    }

    const search = request.nextUrl.searchParams;
    const query: Record<string, string> = {};
    for (const key of ['cursor', 'limit', 'checked']) {
        const value = search.get(key);
        if (value) query[key] = value;
    }

    try {
        const { data } = await api.get('/admin/feedback', {
            headers: { Authorization: `Bearer ${accessToken}` },
            params: query,
        });
        return NextResponse.json(data);
    } catch (error) {
        return NextResponse.json(
            { message: backendErrorMessage(error, FEEDBACK_FAILED.list) },
            { status: backendErrorStatus(error) },
        );
    }
}
