'use client';

import { useCallback, useEffect, useId, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import cn from 'classnames';
import { PencilLineIcon } from '@/components/icons';
import { secondaryButtonClass } from '@/components/studyParts';
import { TiptapViewer } from '@/components/TiptapViewer';
import { cardClass } from '@/app/study/components/StudyQuizzes';
import { useCurrentUserProfile } from '@/app/study/StudyLayoutClient';
import {
    EditQuizForm,
    QUIZ_UPDATED_TOAST,
    QuizEmptyState,
} from '@/app/study/[studyId]/create-quiz/components/DeepsForm';
import { useNow } from '@/hooks/useNow';
import type { DeepsDetailModel } from '@/types/deeps';
import type {
    MyAnswerModel,
    OtherAnswerModel,
    RecommendResult,
} from '@/types/deepsAnswerModel';
import { triggerSessionExpired } from '@/utils/sessionExpiredStore';
import { triggerToast } from '@/utils/toastStore';
import { AnswerCard, type MyAnswerState } from './AnswerCard';
import {
    MembersCard,
    SubmissionsCard,
    type AnswerList,
    type MyAnswerItem,
} from './MemberAnswers';
import {
    ASIDE,
    GRID,
    HintBox,
    HintCard,
    PAGE_WRAP,
    SolutionBox,
    TopBar,
} from './quizParts';

/*
 * 문제 화면(#158 6단계, docs/stage6-frontend.md).
 * - 서버가 읽은 문제 상세로 그린다. 마감 전·후는 브라우저 시계로 나눈다.
 * - 풀이자: 마감 30초 전에 상세(awaitReveal)와 답변 목록을 같이 읽어 마감 순간 해설·멤버 답변을 채운다.
 * - 출제자: 열 때 답변 목록을 읽고, 보는 중에 마감되면 한 번 더 읽는다.
 */

export type QuizBlock = 'notMember' | 'loadFailed' | null;

const REVEAL_LEAD_MS = 30_000;

export default function QuizClient({
    studyId,
    deepsId,
    deeps,
    block,
    serverNow,
}: {
    studyId: string;
    deepsId: string;
    deeps: DeepsDetailModel | null;
    block: QuizBlock;
    serverNow: number;
}) {
    const router = useRouter();
    const studyHref = `/study/${encodeURIComponent(studyId)}`;

    const goBack = () => {
        // 새 탭에서 바로 연 경우처럼 돌아갈 기록이 없으면 그 스터디로 간다.
        if (window.history.length > 1) router.back();
        else router.push(studyHref);
    };

    if (block || !deeps) {
        return (
            <div className={PAGE_WRAP}>
                <TopBar onBack={goBack} />
                {block === 'notMember' ? (
                    <QuizEmptyState message="스터디 멤버만 문제를 볼 수 있어요." />
                ) : (
                    <QuizEmptyState
                        message="문제를 불러오지 못했어요."
                        action={
                            <button
                                type="button"
                                onClick={() => router.refresh()}
                                className={secondaryButtonClass}
                            >
                                다시 시도
                            </button>
                        }
                    />
                )}
            </div>
        );
    }

    return (
        <QuizDetail
            studyId={studyId}
            deepsId={deepsId}
            initial={deeps}
            serverNow={serverNow}
            onBack={goBack}
        />
    );
}

function QuizDetail({
    studyId,
    deepsId,
    initial,
    serverNow,
    onBack,
}: {
    studyId: string;
    deepsId: string;
    initial: DeepsDetailModel;
    serverNow: number;
    onBack: () => void;
}) {
    const [deeps, setDeeps] = useState(initial);
    const [editingQuiz, setEditingQuiz] = useState(false);
    const isCreator = deeps.isCreatedByMe;
    const base = `/api/studies/${encodeURIComponent(studyId)}/deeps/${encodeURIComponent(deepsId)}`;

    // 마감 전·후: 하이드레이션 전에는 서버 시각으로 정해 첫 화면이 서버와 같다.
    const now = useNow();
    const expiredAtMs = new Date(deeps.expiredAt).getTime();
    const expired = (now ?? serverNow) >= expiredAtMs;
    const [initiallyExpired] = useState(expired);

    // ─── 답변 목록(풀이자 멤버 답변·출제자 제출 현황) ─────────────
    const [answers, setAnswers] = useState<AnswerList>({
        items: null,
        failed: false,
    });
    const answersSeq = useRef(0);

    const applyAnswers = useCallback(async (res: Response, seq: number) => {
        if (seq !== answersSeq.current) return;
        if (res.status === 401) {
            triggerSessionExpired();
            return;
        }
        if (!res.ok) {
            setAnswers((prev) => ({ ...prev, failed: true }));
            return;
        }
        const data: OtherAnswerModel[] = await res.json();
        if (seq !== answersSeq.current) return;
        setAnswers({ items: Array.isArray(data) ? data : [], failed: false });
    }, []);

    const loadAnswers = useCallback(async () => {
        const seq = ++answersSeq.current;
        try {
            await applyAnswers(await fetch(`${base}/answers`), seq);
        } catch {
            if (seq === answersSeq.current)
                setAnswers((prev) => ({ ...prev, failed: true }));
        }
    }, [applyAnswers, base]);

    const retryAnswers = () => {
        setAnswers({ items: null, failed: false });
        void loadAnswers();
    };

    // 출제자: 열 때 한 번, 보는 중에 마감되면 한 번 더. 풀이자: 이미 마감된 문제면 열 때 한 번.
    useEffect(() => {
        if (isCreator || initiallyExpired) void loadAnswers();
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);

    useEffect(() => {
        if (isCreator && expired && !initiallyExpired) void loadAnswers();
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [expired]);

    // 풀이자 공개: 마감 30초 전에 상세(awaitReveal)와 답변 목록을 같이 보낸다(백엔드가 마감 순간까지 붙잡음).
    useEffect(() => {
        if (isCreator || initiallyExpired) return;
        let stale = false;
        const delay = Math.max(0, expiredAtMs - REVEAL_LEAD_MS - Date.now());
        const timer = setTimeout(async () => {
            const seq = ++answersSeq.current;
            try {
                const [detailRes, answersRes] = await Promise.all([
                    fetch(`${base}?awaitReveal=true`),
                    fetch(`${base}/answers`),
                ]);
                if (stale) return;
                if (detailRes.ok) {
                    const data: DeepsDetailModel = await detailRes.json();
                    if (!stale) setDeeps(data);
                }
                await applyAnswers(answersRes, seq);
            } catch {
                if (!stale && seq === answersSeq.current)
                    setAnswers((prev) => ({ ...prev, failed: true }));
            }
        }, delay);
        return () => {
            stale = true;
            clearTimeout(timer);
        };
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [expiredAtMs]);

    const recommend = (next: RecommendResult) => {
        setAnswers((prev) => ({
            ...prev,
            items:
                prev.items?.map((a) =>
                    a.answerId === next.answerId
                        ? {
                              ...a,
                              recommended: next.recommended,
                              recommendCount: next.recommendCount,
                          }
                        : a,
                ) ?? null,
        }));
    };

    // ─── 내 답변(풀이자) ─────────────────────────────────────────
    const [my, setMy] = useState<MyAnswerState>(() =>
        !initial.isCreatedByMe && initial.myAnswerStatus === 'SUBMITTED'
            ? { status: 'loading' }
            : { status: 'none' },
    );
    const [myReload, setMyReload] = useState(0);

    useEffect(() => {
        if (isCreator || initial.myAnswerStatus !== 'SUBMITTED') return;
        let stale = false;
        const load = async () => {
            try {
                const res = await fetch(`${base}/answers/me`);
                if (stale) return;
                if (res.status === 401) {
                    triggerSessionExpired();
                    return;
                }
                if (!res.ok) {
                    setMy({ status: 'failed' });
                    return;
                }
                const data: MyAnswerModel = await res.json();
                if (stale) return;
                setMy({
                    status: 'ready',
                    content: data.content,
                    recommendCount: Number.isFinite(data.recommendCount)
                        ? data.recommendCount
                        : undefined,
                });
            } catch {
                if (!stale) setMy({ status: 'failed' });
            }
        };
        void load();
        return () => {
            stale = true;
        };
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [myReload]);

    const retryMy = () => {
        setMy({ status: 'loading' });
        setMyReload((n) => n + 1);
    };

    const submitted = (content: string, isNew: boolean) => {
        setMy((prev) => ({
            status: 'ready',
            content,
            recommendCount: isNew
                ? 0
                : prev.status === 'ready'
                  ? prev.recommendCount
                  : undefined,
        }));
    };

    const profile = useCurrentUserProfile();
    const mine: MyAnswerItem | null =
        !isCreator && my.status === 'ready'
            ? {
                  nickname: profile?.nickname ?? '',
                  image: profile?.profileImageUrl,
                  content: my.content,
                  recommendCount: my.recommendCount,
              }
            : null;

    // ─── 문제 수정(출제자, 같은 주소) ─────────────────────────────
    const reloadDetail = async () => {
        try {
            const res = await fetch(base);
            if (res.status === 401) {
                triggerSessionExpired();
                return;
            }
            if (res.ok) setDeeps(await res.json());
        } catch {
            // 다시 읽지 못하면 지금 내용을 그대로 둔다.
        }
    };

    if (editingQuiz) {
        return (
            <EditQuizForm
                studyId={studyId}
                deepsId={deepsId}
                onSaved={() => {
                    setEditingQuiz(false);
                    triggerToast(QUIZ_UPDATED_TOAST);
                    void reloadDetail();
                }}
                onCancel={() => setEditingQuiz(false)}
            />
        );
    }

    // ─── 문제 Card 아래 상자 ─────────────────────────────────────
    let boxes: React.ReactNode = null;
    if (isCreator) {
        boxes = (
            <>
                {deeps.hint && <HintBox title="등록한 힌트" hint={deeps.hint} />}
                <SolutionBox title="등록한 해설" html={deeps.explanation ?? ''} />
            </>
        );
    } else if (expired) {
        boxes = (
            <>
                {deeps.hint && <HintBox title="힌트" hint={deeps.hint} />}
                <SolutionBox title="공식 해설" html={deeps.explanation} />
            </>
        );
    }

    return (
        <div className={PAGE_WRAP}>
            <TopBar
                onBack={onBack}
                expiredAt={deeps.expiredAt}
                now={now}
                expired={expired}
            />
            <div className={GRID}>
                <div className={cn(cardClass, 'min-w-0 p-6 md:p-8')}>
                    <h1 className="text-2xl leading-snug font-black break-words text-foreground-strong">
                        {deeps.title}
                    </h1>
                    {deeps.creator?.nickname && (
                        <p className="mt-2 text-xs text-foreground-muted">
                            출제자 {deeps.creator.nickname}
                        </p>
                    )}
                    <div className="mt-5 text-sm leading-7 text-foreground-secondary">
                        <TiptapViewer html={deeps.description} />
                    </div>
                    {boxes && (
                        <div className="mt-7 space-y-3 border-t border-surface-muted pt-6">
                            {boxes}
                        </div>
                    )}
                </div>
                <aside className={ASIDE}>
                    {isCreator ? (
                        <>
                            <ManageCard
                                expired={expired}
                                hasAnswers={deeps.hasAnswers}
                                count={answers.failed ? null : answers.items?.length ?? null}
                                onEdit={() => setEditingQuiz(true)}
                            />
                            <SubmissionsCard list={answers} onRetry={retryAnswers} />
                        </>
                    ) : (
                        <>
                            {!expired && deeps.hint && <HintCard hint={deeps.hint} />}
                            <AnswerCard
                                studyId={studyId}
                                deepsId={deepsId}
                                expired={expired}
                                my={my}
                                onRetryMy={retryMy}
                                onSubmitted={submitted}
                            />
                            {!expired && (
                                <p className="text-xs text-foreground-muted">
                                    마감 후 다른 멤버의 답변과 해설이 공개돼요.
                                </p>
                            )}
                        </>
                    )}
                </aside>
            </div>
            {expired && (
                <MembersCard
                    studyId={studyId}
                    deepsId={deepsId}
                    list={answers}
                    mine={mine}
                    onRetry={retryAnswers}
                    onRecommend={recommend}
                />
            )}
        </div>
    );
}

/** 출제자 관리 Card */
function ManageCard({
    expired,
    hasAnswers,
    count,
    onEdit,
}: {
    expired: boolean;
    hasAnswers: boolean;
    /** 제출 현황 항목 수. 목록을 읽기 전·읽지 못했으면 null */
    count: number | null;
    onEdit: () => void;
}) {
    const headingId = useId();
    const lockedId = useId();

    return (
        <section aria-labelledby={headingId} className={cn(cardClass, 'p-5')}>
            <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                    <h2 id={headingId} className="font-black text-foreground-strong">
                        출제자 관리
                    </h2>
                    {!expired && (
                        <p className="mt-1 text-xs font-bold text-primary-strong">
                            {count === null ? '마감 전' : `마감 전 · 풀이자 ${count}명`}
                        </p>
                    )}
                </div>
                {!expired && (
                    <button
                        type="button"
                        disabled={hasAnswers}
                        aria-describedby={hasAnswers ? lockedId : undefined}
                        onClick={hasAnswers ? undefined : onEdit}
                        className={secondaryButtonClass}
                    >
                        <PencilLineIcon className="size-4" />
                        {hasAnswers ? '풀이자가 있어 수정 불가' : '문제 수정하기'}
                    </button>
                )}
            </div>
            {!expired && hasAnswers && (
                <p id={lockedId} className="mt-2 text-xs text-error">
                    한 명이라도 문제를 풀기 시작하면 문제를 수정할 수 없어요.
                </p>
            )}
            {expired && (
                <div className="mt-4 rounded-xl bg-surface-muted p-4">
                    <p className="text-xs font-black text-foreground-secondary">
                        풀이 기간 종료
                    </p>
                </div>
            )}
        </section>
    );
}
