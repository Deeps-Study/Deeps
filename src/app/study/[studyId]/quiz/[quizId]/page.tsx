import { Suspense } from 'react';
import { notFound, redirect } from 'next/navigation';
import { api, backendErrorStatus } from '@/api';
import { requirePageAccessToken } from '@/api/authSession';
import { errorSummary } from '@/utils/errorSummary';
import type { DeepsDetailModel } from '@/types/deeps';
import QuizClient, { type QuizBlock } from './components/QuizClient';
import { QuizSkeleton } from './components/quizParts';

export const dynamic = 'force-dynamic';

/*
 * 문제 화면(#158 6단계, docs/stage6-frontend.md).
 * 문제 상세를 서버에서 먼저 읽는다: 404는 notFound, 403은 멤버 안내, 그 밖 실패는 다시 시도.
 *
 * 불러오는 동안의 Skeleton과 HTTP 404를 함께 지키려고 라우트 loading.tsx를 두지 않는다
 * (loading.tsx가 있으면 응답 머리를 먼저 보내 notFound도 200이 된다).
 * 상세가 QUICK_MS 안에 오면 상태 코드를 정해 바로 그리고, 늦으면 Skeleton을 먼저 보낸다.
 */
const QUICK_MS = 1_000;

interface Detail {
    deeps: DeepsDetailModel | null;
    status: number;
    /** 마감 전·후를 서버에서 정할 기준 시각 */
    readAt: number;
}

async function readDetail(
    studyId: string,
    quizId: string,
    accessToken: string,
): Promise<Detail> {
    let deeps: DeepsDetailModel | null = null;
    let status = 200;
    try {
        const { data } = await api.get<DeepsDetailModel>(
            `/studies/${studyId}/deeps/${quizId}`,
            { headers: { Authorization: `Bearer ${accessToken}` } },
        );
        deeps = data;
    } catch (error) {
        status = backendErrorStatus(error);
        console.error('SSR 문제 상세 조회 실패 status:', status);
    }
    return { deeps, status, readAt: Date.now() };
}

/** ms 안에 끝나면 결과, 아니면 null */
function within<T>(promise: Promise<T>, ms: number): Promise<T | null> {
    let timer: ReturnType<typeof setTimeout> | undefined;
    const timeout = new Promise<null>((resolve) => {
        timer = setTimeout(() => resolve(null), ms);
    });
    return Promise.race([promise, timeout]).finally(() => clearTimeout(timer));
}

function QuizScreen({
    studyId,
    quizId,
    detail,
}: {
    studyId: string;
    quizId: string;
    detail: Detail;
}) {
    const { deeps, status, readAt } = detail;
    if (status === 401) redirect('/login');
    if (status === 404) notFound();

    let block: QuizBlock = null;
    if (status === 403) block = 'notMember';
    else if (!deeps) block = 'loadFailed';

    return (
        <QuizClient
            studyId={studyId}
            deepsId={quizId}
            deeps={deeps}
            block={block}
            serverNow={readAt}
        />
    );
}

async function DeferredQuizScreen({
    studyId,
    quizId,
    detail,
}: {
    studyId: string;
    quizId: string;
    detail: Promise<Detail>;
}) {
    return (
        <QuizScreen studyId={studyId} quizId={quizId} detail={await detail} />
    );
}

export default async function QuizPage({
    params,
}: {
    params: Promise<{ studyId: string; quizId: string }>;
}) {
    const { studyId, quizId } = await params;

    let accessToken: string | null = null;
    try {
        accessToken = await requirePageAccessToken();
    } catch (err) {
        console.error('SSR requireAccessToken 에러:', errorSummary(err));
    }
    if (!accessToken) redirect('/login');

    const detail = readDetail(studyId, quizId, accessToken);
    const quick = await within(detail, QUICK_MS);
    if (quick) {
        return <QuizScreen studyId={studyId} quizId={quizId} detail={quick} />;
    }

    return (
        <Suspense fallback={<QuizSkeleton />}>
            <DeferredQuizScreen
                studyId={studyId}
                quizId={quizId}
                detail={detail}
            />
        </Suspense>
    );
}
