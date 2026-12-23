import { NextRequest, NextResponse } from 'next/server';
import { api, backendErrorMessage, backendErrorStatus } from '@/api';
import { requireAccessToken } from '@/api/authSession';

/** 꾸미기 구매·적용(#206). 본문 { kind, code }, 응답 { applied, charged, balance, kind, code }를 그대로 돌려준다. */
export async function POST(request: NextRequest) {
    const accessToken = await requireAccessToken();
    if (!accessToken) {
        return NextResponse.json({ message: 'Unauthorized' }, { status: 401 });
    }
    const body = (await request.json().catch(() => null)) as {
        kind?: unknown;
        code?: unknown;
    } | null;
    if (typeof body?.kind !== 'string' || typeof body.code !== 'string') {
        return NextResponse.json(
            { message: '구매하지 못했어요. 잠시 후 다시 시도해 주세요.' },
            { status: 400 },
        );
    }
    try {
        const { data } = await api.post(
            '/users/me/cosmetics/purchase',
            { kind: body.kind, code: body.code },
            { headers: { Authorization: `Bearer ${accessToken}` } },
        );
        return NextResponse.json(data);
    } catch (error) {
        return NextResponse.json(
            {
                message: backendErrorMessage(
                    error,
                    '구매하지 못했어요. 잠시 후 다시 시도해 주세요.',
                ),
            },
            { status: backendErrorStatus(error) },
        );
    }
}
