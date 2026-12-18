import { notFound, redirect } from 'next/navigation';
import { api, backendErrorStatus } from '@/api';
import { requirePageAccessToken } from '@/api/authSession';
import { errorSummary } from '@/utils/errorSummary';
import type { StudyResponse } from '@/types/study';
import type { CreateBlock } from './components/DeepsForm';
import CreateQuizClient from './components/CreateQuizClient';

export const dynamic = 'force-dynamic';

/*
 * 문제 출제 화면(#158 5단계). 스터디 상세를 먼저 읽어
 * 없는 스터디는 404, 멤버가 아니거나 진행 중이 아니면 폼 대신 안내를 보인다.
 */
export default async function CreateQuizPage({
    params,
}: {
    params: Promise<{ studyId: string }>;
}) {
    const { studyId } = await params;

    let accessToken: string | null = null;
    try {
        accessToken = await requirePageAccessToken();
    } catch (err) {
        console.error('SSR requireAccessToken 에러:', errorSummary(err));
    }
    if (!accessToken) redirect('/login');

    let study: StudyResponse | null = null;
    let status = 200;
    try {
        const { data } = await api.get<StudyResponse>(`/studies/${studyId}`, {
            headers: { Authorization: `Bearer ${accessToken}` },
        });
        study = data;
    } catch (error) {
        status = backendErrorStatus(error);
        console.error('SSR 출제 화면 스터디 조회 실패 status:', status);
    }

    if (status === 401) redirect('/login');
    if (status === 404) notFound();

    let block: CreateBlock = null;
    if (status === 403) block = 'notMember';
    else if (!study) block = 'loadFailed';
    else if (study.status === 'BEFORE_START') block = 'beforeStart';
    else if (study.status === 'ENDED') block = 'ended';

    return (
        <CreateQuizClient
            studyId={studyId}
            block={block}
            studyEndDate={study?.endDate}
        />
    );
}
