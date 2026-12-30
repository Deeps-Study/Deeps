import { notFound, redirect } from 'next/navigation';
import { api, backendErrorStatus } from '@/api';
import { requirePageAccessToken } from '@/api/authSession';
import type { CurrentUserModel } from '@/types/user';
import { errorSummary } from '@/utils/errorSummary';
import { viewOf } from './inboxModel';
import { InboxClient } from './InboxClient';

export const dynamic = 'force-dynamic';

/*
 * #224 관리자 의견함: 탭 "전체"(기본)·"안 읽음"(?view=unread).
 * 관리자인지는 서버에서 먼저 확인해, 아니면 없는 주소와 같은 404(HTTP 상태도 404)를 보인다.
 * 상태 코드를 지키려고 loading.tsx를 두지 않는다. 목록은 브라우저가 BFF(/api/admin/feedback)로 읽는다.
 */

/** 관리자면 true, 아니면 false, 내 정보를 읽지 못했으면 오류 상태 코드 */
async function readIsAdmin(accessToken: string): Promise<boolean | number> {
    try {
        const { data } = await api.get<CurrentUserModel>('/users/me', {
            headers: { Authorization: `Bearer ${accessToken}` },
        });
        return data?.isAdmin === true;
    } catch (error) {
        const status = backendErrorStatus(error);
        console.error('SSR 내 정보 조회 실패 status:', status);
        return status;
    }
}

export default async function FeedbackInboxPage({
    searchParams,
}: {
    searchParams: Promise<{ view?: string | string[] }>;
}) {
    let accessToken: string | null = null;
    try {
        accessToken = await requirePageAccessToken();
    } catch (err) {
        console.error('SSR requireAccessToken 에러:', errorSummary(err));
    }
    if (!accessToken) redirect('/login');

    const isAdmin = await readIsAdmin(accessToken);
    if (isAdmin === 401) redirect('/login');
    if (isAdmin === false) notFound();

    // 내 정보를 잠시 못 읽은 경우: 목록 API도 관리자만 받으므로 화면이 그 결과(목록·실패)를 따른다.
    const { view } = await searchParams;
    return <InboxClient view={viewOf(view)} />;
}
