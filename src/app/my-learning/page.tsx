import { redirect } from 'next/navigation';
import { requirePageAccessToken } from '@/api/authSession';
import { errorSummary } from '@/utils/errorSummary';
import { kindOfTab } from './learningModel';
import { MyLearningClient } from './MyLearningClient';

export const dynamic = 'force-dynamic';

/*
 * #188(3-8) 내 학습: 탭 "푼 문제"(기본, /my-learning)·"낸 문제"(?tab=낸 문제). 모르는 탭 값은 푼 문제.
 * 목록은 브라우저가 BFF(/api/users/me/learning)로 읽는다.
 */
export default async function MyLearningPage({
    searchParams,
}: {
    searchParams: Promise<{ tab?: string | string[] }>;
}) {
    let accessToken: string | null = null;
    try {
        accessToken = await requirePageAccessToken();
    } catch (err) {
        console.error('SSR requireAccessToken 에러:', errorSummary(err));
    }
    if (!accessToken) redirect('/login');

    const { tab } = await searchParams;
    return <MyLearningClient kind={kindOfTab(Array.isArray(tab) ? tab[0] : tab)} />;
}
