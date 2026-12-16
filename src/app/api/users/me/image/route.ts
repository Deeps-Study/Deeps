import { NextRequest, NextResponse } from 'next/server';
import { api, backendErrorMessage, backendErrorStatus } from '@/api';
import { requireAccessToken } from '@/api/authSession';

/** #190 프로필 이미지 올리기: multipart 칸 image(파일 하나) → { image: 새 이미지 주소 } */
export async function PUT(request: NextRequest) {
    const accessToken = await requireAccessToken();
    if (!accessToken) {
        return NextResponse.json({ message: 'Unauthorized' }, { status: 401 });
    }

    const form = await request.formData().catch(() => null);
    const image = form?.get('image');
    if (!(image instanceof File)) {
        return NextResponse.json(
            { message: '이미지 파일을 보내 주세요.' },
            { status: 400 },
        );
    }
    // 받은 본문을 그대로 넘기지 않고 image 파일만 새로 담는다.
    const body = new FormData();
    body.append('image', image, image.name);

    try {
        const { data } = await api.put('/users/me/image', body, {
            headers: {
                Authorization: `Bearer ${accessToken}`,
                'Content-Type': 'multipart/form-data',
            },
        });
        return NextResponse.json(data);
    } catch (error) {
        return imageError(error);
    }
}

/** #190 기본 이미지로 바꾸기 → { image: null } */
export async function DELETE() {
    const accessToken = await requireAccessToken();
    if (!accessToken) {
        return NextResponse.json({ message: 'Unauthorized' }, { status: 401 });
    }
    try {
        const { data } = await api.delete('/users/me/image', {
            headers: { Authorization: `Bearer ${accessToken}` },
        });
        return NextResponse.json(data);
    } catch (error) {
        return imageError(error);
    }
}

function imageError(error: unknown) {
    return NextResponse.json(
        {
            message: backendErrorMessage(
                error,
                '이미지를 바꾸지 못했어요. 잠시 후 다시 시도해 주세요.',
            ),
        },
        { status: backendErrorStatus(error) },
    );
}
