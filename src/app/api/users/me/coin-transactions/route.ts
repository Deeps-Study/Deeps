import { NextRequest, NextResponse } from 'next/server';
import { api, backendErrorMessage, backendErrorStatus } from '@/api';
import { requireAccessToken } from '@/api/authSession';

/** 코인 내역(#176): ?cursor=&limit= → { items: [{ id, amount, balanceAfter, reason, createdAt }], nextCursor } */
export async function GET(request: NextRequest) {
    const accessToken = await requireAccessToken();
    if (!accessToken) {
        return NextResponse.json({ message: 'Unauthorized' }, { status: 401 });
    }
    const search = request.nextUrl.searchParams;
    const params: Record<string, string> = {};
    for (const key of ['cursor', 'limit']) {
        const value = search.get(key);
        if (value) params[key] = value;
    }
    try {
        const { data } = await api.get('/users/me/coin-transactions', {
            headers: { Authorization: `Bearer ${accessToken}` },
            params,
        });
        return NextResponse.json(data);
    } catch (error) {
        return NextResponse.json(
            {
                message: backendErrorMessage(
                    error,
                    '코인 내역을 불러오지 못했어요.',
                ),
            },
            { status: backendErrorStatus(error) },
        );
    }
}
