import { NextRequest, NextResponse } from 'next/server';
import { api, backendErrorMessage, backendErrorStatus } from '@/api';
import { requireAccessToken } from '@/api/authSession';

/** 가진 서비스 테마 적용(#207, 코인 없음). 본문 { code: string } */
export async function PUT(request: NextRequest) {
    const accessToken = await requireAccessToken();
    if (!accessToken) {
        return NextResponse.json({ message: 'Unauthorized' }, { status: 401 });
    }
    const body = await request.json().catch(() => null);
    const code = (body as { code?: unknown } | null)?.code;
    if (typeof code !== 'string') {
        return NextResponse.json(
            { message: '서비스 테마를 바꾸지 못했어요. 잠시 후 다시 시도해 주세요.' },
            { status: 400 },
        );
    }
    try {
        const { data } = await api.put(
            '/users/me/cosmetics/theme',
            { code },
            { headers: { Authorization: `Bearer ${accessToken}` } },
        );
        return NextResponse.json(data);
    } catch (error) {
        return NextResponse.json(
            {
                message: backendErrorMessage(
                    error,
                    '서비스 테마를 바꾸지 못했어요. 잠시 후 다시 시도해 주세요.',
                ),
            },
            { status: backendErrorStatus(error) },
        );
    }
}
