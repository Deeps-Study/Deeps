import { Suspense } from 'react';
import { RedirectType, notFound, redirect } from 'next/navigation';
import { api, backendErrorStatus } from '@/api';
import { requirePageAccessToken } from '@/api/authSession';
import { errorSummary } from '@/utils/errorSummary';
import { parseLearningDetail, type LearningDetail } from '../learningModel';
import {
    ReadOnlyFailed,
    ReadOnlyQuiz,
    ReadOnlySkeleton,
} from './ReadOnlyQuiz';

export const dynamic = 'force-dynamic';

/*
 * #188(3-8) 나간 스터디 문제의 읽기 전용 화면(docs/stage3-8-design.md 6절).
 * 문제 하나를 서버에서 먼저 읽는다: 401은 로그인, 404(남의·없는 문제, 그 API가 없는 옛 백엔드)와 UUID가 아닌 주소는
 * 없는 페이지(HTTP 404), 지금 멤버면 지금 문제 화면으로 옮긴다(replace). 그 밖의 실패는 다시 시도.
 * 문제 화면(quiz/[quizId]/page.tsx)처럼 loading.tsx 없이, 늦을 때만 Skeleton을 먼저 보낸다(404 상태 코드를 지키려고).
 */
const QUICK_MS = 1_000;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

interface Read {
    detail: LearningDetail | null;
    status: number;
    /** 날짜의 "올해"를 정할 기준 시각 */
    readAt: number;
}

async function readDetail(deepsId: string, accessToken: string): Promise<Read> {
    let detail: LearningDetail | null = null;
    let status = 200;
    try {
        const { data } = await api.get(`/users/me/learning/deeps/${deepsId}`, {
            headers: { Authorization: `Bearer ${accessToken}` },
        });
        detail = parseLearningDetail(data);
        if (!detail) status = 502;
    } catch (error) {
        status = backendErrorStatus(error);
        console.error('SSR 내 학습 문제 조회 실패 status:', status);
    }
    return { detail, status, readAt: Date.now() };
}

/** ms 안에 끝나면 결과, 아니면 null */
function within<T>(promise: Promise<T>, ms: number): Promise<T | null> {
    let timer: ReturnType<typeof setTimeout> | undefined;
    const timeout = new Promise<null>((resolve) => {
        timer = setTimeout(() => resolve(null), ms);
    });
    return Promise.race([promise, timeout]).finally(() => clearTimeout(timer));
}

function ReadOnlyScreen({ read }: { read: Read }) {
    const { detail, status, readAt } = read;
    if (status === 401) redirect('/login');
    // 400은 deepsId 형식 오류(UUID 아님)뿐이라 없는 주소로 본다
    if (status === 404 || status === 400) notFound();
    if (!detail) return <ReadOnlyFailed />;
    if (detail.isMember !== false && detail.studyId) {
        redirect(
            `/study/${encodeURIComponent(detail.studyId)}/quiz/${encodeURIComponent(detail.deepsId)}`,
            RedirectType.replace,
        );
    }
    return <ReadOnlyQuiz detail={detail} serverNow={readAt} />;
}

async function DeferredScreen({ read }: { read: Promise<Read> }) {
    return <ReadOnlyScreen read={await read} />;
}

export default async function MyLearningDeepsPage({
    params,
}: {
    params: Promise<{ deepsId: string }>;
}) {
    const { deepsId } = await params;

    let accessToken: string | null = null;
    try {
        accessToken = await requirePageAccessToken();
    } catch (err) {
        console.error('SSR requireAccessToken 에러:', errorSummary(err));
    }
    if (!accessToken) redirect('/login');

    // 팀장 결정(QA 질문 1): UUID가 아닌 주소는 백엔드에 묻지 않고 없는 페이지
    if (!UUID.test(deepsId)) notFound();

    const read = readDetail(deepsId, accessToken);
    const quick = await within(read, QUICK_MS);
    if (quick) return <ReadOnlyScreen read={quick} />;

    return (
        <Suspense fallback={<ReadOnlySkeleton />}>
            <DeferredScreen read={read} />
        </Suspense>
    );
}
