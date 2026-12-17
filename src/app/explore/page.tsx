import { redirect } from 'next/navigation';
import { requirePageAccessToken } from '@/api/authSession';
import { errorSummary } from '@/utils/errorSummary';
import { DEFAULT_REDIRECT_PATH, resolveRedirectPath } from '@/utils/redirectPath';
import { ExploreClient } from './ExploreClient';
import { exploreHref } from './exploreModel';

export const dynamic = 'force-dynamic';

/** 로그인 뒤 같은 검색어로 돌아오는 로그인 주소. 돌아올 주소 검사에 걸리는 검색어(\ 등)면 검색어를 뺀다. */
function loginPath(q: string): string {
    const back = exploreHref(q);
    const safe = resolveRedirectPath(back) !== DEFAULT_REDIRECT_PATH;
    return `/login?${new URLSearchParams({ redirect: safe ? back : exploreHref('') })}`;
}

/*
 * #192(3-10) 스터디 탐색. 검색어는 주소 ?q=에 있고, 목록은 브라우저가 BFF(/api/explore/studies)로 읽는다.
 */
export default async function ExplorePage({
    searchParams,
}: {
    searchParams: Promise<{ q?: string | string[] }>;
}) {
    let accessToken: string | null = null;
    try {
        accessToken = await requirePageAccessToken();
    } catch (err) {
        console.error('SSR requireAccessToken 에러:', errorSummary(err));
    }
    if (!accessToken) {
        const { q } = await searchParams;
        redirect(loginPath((Array.isArray(q) ? q[0] : q) ?? ''));
    }

    return <ExploreClient />;
}
