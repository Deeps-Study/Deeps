import { NextRequest, NextResponse } from 'next/server';
import { api, backendErrorMessage, backendErrorStatus } from '@/api';
import { requireAccessToken } from '@/api/authSession';
import { FEEDBACK_FAILED } from '@/constants/feedback';

/** #224 의견 보내기: { kind, content, pagePath } → { id, createdAt }. 의견 내용은 로그에 남기지 않는다. */
export async function POST(request: NextRequest) {
    const accessToken = await requireAccessToken();
    if (!accessToken) {
        return NextResponse.json({ message: 'Unauthorized' }, { status: 401 });
    }

    // JSON 해석 오류에는 본문 일부가 들어 있어 서버 로그로 나가지 않게 여기서 거른다(백엔드가 400을 준다).
    const body = await request.json().catch(() => ({}));

    try {
        const { data, status } = await api.post('/feedback', body, {
            headers: { Authorization: `Bearer ${accessToken}` },
        });
        return NextResponse.json(data, { status });
    } catch (error) {
        return NextResponse.json(
            { message: backendErrorMessage(error, FEEDBACK_FAILED.send) },
            { status: backendErrorStatus(error) },
        );
    }
}
