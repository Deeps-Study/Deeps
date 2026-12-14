'use client';

import { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import cn from 'classnames';
import { PencilLineIcon } from '@/components/icons';
import {
    TypeTag,
    multiTagClass,
    resultOf,
    secondaryButtonClass,
} from '@/components/studyParts';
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
    GradeResult,
    MyAnswerModel,
    OtherAnswerModel,
    RecommendResult,
} from '@/types/deepsAnswerModel';
import { triggerSessionExpired } from '@/utils/sessionExpiredStore';
import { triggerToast } from '@/utils/toastStore';
import {
    AnswerCard,
    type AnswerValue,
    type MyAnswerState,
} from './AnswerCard';
import { applyGradeMarks, type GradeMarks } from './answerGrades';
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
import {
    ChoiceResultList,
    CodeBox,
    OxResult,
    isAuthorGraded,
    isAutoGraded,
    pickedOf,
    quizKindOf,
    type QuizKind,
} from './quizTypeParts';

/*
 * 문제 화면(#158 6단계, docs/stage6-frontend.md).
 * - 서버가 읽은 문제 상세로 그린다. 마감 전·후는 브라우저 시계로 나눈다.
 * - 풀이자: 마감 30초 전에 상세(awaitReveal)와 답변 목록을 같이 읽어 마감 순간 해설·멤버 답변을 채운다.
 * - 출제자: 열 때 답변 목록을 읽고, 공개 시점(마감 + 제출 여유)이 지나면 한 번 더 읽는다.
 *   공개 전 답변 목록에는 결과가 없어서, 마감 30초 전에 상세(awaitReveal)를 보내 공개 시점까지 기다린 뒤 읽는다.
 * - #170: 유형 태그·유형별 풀이 입력·마감 뒤 결과(docs/stage3-2-design.md)
 * - #173: 출제자 주관식·코드 채점(제출 현황), 채점 안내(docs/stage3-3-design.md)
 */

export type QuizBlock = 'notMember' | 'loadFailed' | null;

const REVEAL_LEAD_MS = 30_000;
/** 공개 시점 = 마감 + 제출 여유(deeps-server#45). 이 시각 전에는 정답·결과가 응답에 없다. */
const REVEAL_GRACE_MS = 2_000;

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
    const quiz = useMemo(() => quizKindOf(deeps), [deeps]);
    const base = `/api/studies/${encodeURIComponent(studyId)}/deeps/${encodeURIComponent(deepsId)}`;

    // 마감 전·후: 하이드레이션 전에는 서버 시각으로 정해 첫 화면이 서버와 같다.
    const now = useNow();
    const expiredAtMs = new Date(deeps.expiredAt).getTime();
    const expired = (now ?? serverNow) >= expiredAtMs;
    const [initiallyExpired] = useState(expired);
    // 서버가 상세를 읽은 때 아직 공개 전이었는지(그러면 공개 시점 뒤에 다시 읽는다)
    const [revealPending] = useState(
        () => serverNow < expiredAtMs + REVEAL_GRACE_MS,
    );
    const revealLead = (now ?? serverNow) >= expiredAtMs - REVEAL_LEAD_MS;
    const aliveRef = useRef(true);
    useEffect(() => {
        aliveRef.current = true;
        return () => {
            aliveRef.current = false;
        };
    }, []);

    // ─── 답변 목록(풀이자 멤버 답변·출제자 제출 현황) ─────────────
    const [answers, setAnswers] = useState<AnswerList>({
        items: null,
        failed: false,
    });
    const answersSeq = useRef(0);
    // 채점 성공 뒤 늦게 온 옛 목록 응답이 결과를 덮지 않게 기억한다(answerGrades.ts).
    const gradeMarks = useRef<GradeMarks>(new Map());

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
        setAnswers({
            items: applyGradeMarks(
                Array.isArray(data) ? data : [],
                gradeMarks.current,
                seq,
            ),
            failed: false,
        });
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

    // 출제자: 열 때 한 번(공개 뒤 아래에서 한 번 더). 풀이자: 이미 마감된 문제면 열 때 한 번.
    useEffect(() => {
        if (isCreator || initiallyExpired) void loadAnswers();
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);

    /** 공개 시점까지 기다리는 상세(awaitReveal). 백엔드가 공개 30초 안이면 공개 시점까지 붙잡는다. */
    const fetchRevealedDetail = useCallback(async () => {
        const res = await fetch(`${base}?awaitReveal=true`);
        if (!res.ok || !aliveRef.current) return;
        const data: DeepsDetailModel = await res.json();
        if (aliveRef.current) setDeeps(data);
    }, [base]);

    // 공개: 마감 30초 전(공개 전에 열었는데 이미 그 안이면 바로) 상세(awaitReveal)를 보낸다.
    // - 풀이자: 답변 목록도 같이 보낸다(백엔드가 공개 시점까지 붙잡음). 해설·정답·결과·멤버 답변이 함께 채워진다.
    // - 출제자: 답변 목록 요청은 붙잡히지 않고 공개 전 결과가 null이라, 상세가 돌아온 뒤(공개 시점 뒤) 다시 읽는다.
    const revealStartedRef = useRef(false);
    useEffect(() => {
        if (!revealPending || !revealLead || revealStartedRef.current) return;
        revealStartedRef.current = true;
        const run = async () => {
            if (isCreator) {
                try {
                    await fetchRevealedDetail();
                } catch {
                    // 상세를 다시 읽지 못해도 답변 목록은 다시 읽는다.
                }
                if (aliveRef.current) await loadAnswers();
                return;
            }
            // 이미 마감된 뒤 열었으면 답변 목록은 열 때 읽었다(백엔드가 공개 시점까지 붙잡음).
            const seq = initiallyExpired ? null : ++answersSeq.current;
            try {
                const [, answersRes] = await Promise.all([
                    fetchRevealedDetail(),
                    seq === null ? null : fetch(`${base}/answers`),
                ]);
                if (answersRes && seq !== null && aliveRef.current)
                    await applyAnswers(answersRes, seq);
            } catch {
                if (aliveRef.current && seq !== null && seq === answersSeq.current)
                    setAnswers((prev) => ({ ...prev, failed: true }));
            }
        };
        void run();
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [revealLead]);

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

    // 출제자 채점 성공: 그 항목의 결과만 바꾼다.
    const graded = (next: GradeResult) => {
        gradeMarks.current.set(next.answerId, {
            result: next.result,
            gradedBy: next.gradedBy,
            gradedAt: next.gradedAt,
            seq: answersSeq.current,
        });
        setAnswers((prev) => ({
            ...prev,
            items:
                prev.items?.map((a) =>
                    a.answerId === next.answerId
                        ? {
                              ...a,
                              result: next.result,
                              gradedBy: next.gradedBy,
                              gradedAt: next.gradedAt,
                              // 다시 채점했으니 "답안이 수정되었어요"를 지운다(#175).
                              regradeNeeded: false,
                          }
                        : a,
                ) ?? null,
        }));
    };

    // 채점이 409(답이 고쳐짐)로 거절되면 목록을 비우지 않고 다시 읽어 바꿔 넣는다(항목 문구·포커스 유지).
    const reloadAnswersQuietly = () => {
        void loadAnswers();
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
                // 선택이 답변 응답에 없으면 상세의 myAnswer로 채운다.
                const fromAnswer = pickedOf(data);
                const fromDetail = pickedOf(initial.myAnswer);
                setMy({
                    status: 'ready',
                    content: data.content,
                    choices:
                        fromAnswer.choices.length > 0
                            ? fromAnswer.choices
                            : fromDetail.choices,
                    ox: fromAnswer.ox ?? fromDetail.ox,
                    result: fromAnswer.result,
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

    const expiredRef = useRef(expired);
    useEffect(() => {
        expiredRef.current = expired;
    }, [expired]);

    const submitted = (value: AnswerValue, isNew: boolean) => {
        setMy((prev) => ({
            status: 'ready',
            ...value,
            result: null,
            recommendCount: isNew
                ? 0
                : prev.status === 'ready'
                  ? prev.recommendCount
                  : undefined,
        }));
        // 마감 순간 자동 제출이 공개 상세보다 늦게 닿았을 수 있어 결과를 받으려고 상세를 한 번 더 읽는다.
        if (expiredRef.current && !isCreator) {
            fetchRevealedDetail().catch(() => {
                // 다시 읽지 못하면 결과 배지 없이 둔다.
            });
        }
    };

    // 내 결과: 답변 응답(answers/me)의 결과, 없으면 상세의 myResult
    const myResult =
        my.status === 'ready' ? (my.result ?? resultOf(deeps.myResult)) : null;

    const profile = useCurrentUserProfile();
    const mine: MyAnswerItem | null =
        !isCreator && my.status === 'ready'
            ? {
                  nickname: profile?.nickname ?? '',
                  image: profile?.profileImageUrl,
                  content: my.content,
                  recommendCount: my.recommendCount,
                  choices: my.choices,
                  ox: my.ox,
                  result: myResult,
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
                <RegisteredAnswer
                    quiz={quiz}
                    guide={deeps.gradingGuide ?? null}
                />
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
                    {quiz.type && (
                        <div className="mb-4 flex flex-wrap items-center gap-2">
                            <TypeTag type={quiz.type} />
                            {quiz.kind === 'choice' && quiz.multiple && (
                                <span className={multiTagClass}>복수 정답</span>
                            )}
                        </div>
                    )}
                    <h1 className="text-2xl leading-snug font-black break-words text-foreground-strong">
                        {deeps.title}
                    </h1>
                    {deeps.creator?.nickname && (
                        <p className="mt-2 text-xs text-foreground-muted">
                            출제자 {deeps.creator.nickname}
                        </p>
                    )}
                    <div className="mt-7 text-sm leading-7 text-foreground-secondary">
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
                                autoGraded={isAutoGraded(quiz)}
                                authorGraded={isAuthorGraded(quiz)}
                                hasAnswers={deeps.hasAnswers}
                                count={answers.failed ? null : answers.items?.length ?? null}
                                onEdit={() => setEditingQuiz(true)}
                            />
                            <SubmissionsCard
                                studyId={studyId}
                                deepsId={deepsId}
                                quiz={quiz}
                                expired={expired}
                                list={answers}
                                onRetry={retryAnswers}
                                onGraded={graded}
                                onConflict={reloadAnswersQuietly}
                            />
                        </>
                    ) : (
                        <>
                            {!expired && deeps.hint && <HintCard hint={deeps.hint} />}
                            <AnswerCard
                                studyId={studyId}
                                deepsId={deepsId}
                                quiz={quiz}
                                expired={expired}
                                my={my}
                                result={myResult}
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
                    quiz={quiz}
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
    autoGraded,
    authorGraded,
    hasAnswers,
    count,
    onEdit,
}: {
    expired: boolean;
    /** 객관식·O/X(시스템 자동 채점) */
    autoGraded: boolean;
    /** 주관식·코드(출제자 채점, #173) */
    authorGraded: boolean;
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
                    <h2 id={headingId} className="font-black text-foreground-body">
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
            {/* 객관식·O/X 마감 전 안내(PM 피드백 D) */}
            {!expired && autoGraded && (
                <p className="mt-3 text-xs leading-5 text-foreground-secondary">
                    마감되면 시스템이 정답 기준으로 자동 채점해요.
                </p>
            )}
            {/* 주관식·코드 마감 전 안내(#173, 객관식 안내와 같은 자리·모양) */}
            {!expired && authorGraded && (
                <p className="mt-3 text-xs leading-5 text-foreground-secondary">
                    채점 결과는 마감 후 풀이자에게 공개돼요.
                </p>
            )}
            {expired && (
                <div className="mt-4 rounded-xl bg-surface-muted p-4">
                    <p className="text-xs font-black text-foreground-body">
                        풀이 기간 종료
                    </p>
                    {autoGraded && (
                        <p className="mt-2 text-xs leading-5 text-foreground-secondary">
                            미채점 답안은 시스템이 정답 기준으로 자동 채점했습니다.
                        </p>
                    )}
                    {authorGraded && (
                        <p className="mt-2 text-xs leading-5 text-foreground-secondary">
                            채점하지 않은 답안은 채점 대기로 남아요. 마감 뒤에도
                            채점할 수 있어요.
                        </p>
                    )}
                </div>
            )}
        </section>
    );
}

/** 출제자 문제 Card 아래 "등록한 정답"·"채점 키워드 가이드"·"기본 템플릿 코드"(디자인 5-4, 결정 12-09) */
function RegisteredAnswer({
    quiz,
    guide,
}: {
    quiz: QuizKind;
    guide: string | null;
}) {
    if (quiz.kind === 'choice' && quiz.correctChoices) {
        return (
            <div className="rounded-xl bg-primary-subtle p-4">
                <p className="text-sm font-black text-primary-ink">등록한 정답</p>
                <ChoiceResultList
                    choices={quiz.choices}
                    correct={quiz.correctChoices}
                    picked={null}
                    summary={false}
                />
            </div>
        );
    }
    if (quiz.kind === 'ox' && quiz.correctOx !== null) {
        return (
            <div className="rounded-xl bg-primary-subtle p-4">
                <p className="text-sm font-black text-primary-ink">등록한 정답</p>
                <OxResult
                    correct={quiz.correctOx}
                    picked={null}
                    summary={false}
                />
            </div>
        );
    }
    if (quiz.type === 'SUBJECTIVE' && guide) {
        return (
            <div className="rounded-xl bg-surface-muted p-4">
                <p className="text-sm font-black text-foreground-body">
                    채점 키워드 가이드
                </p>
                <p className="mt-2 text-sm leading-6 whitespace-pre-line break-words text-foreground-secondary">
                    {guide}
                </p>
            </div>
        );
    }
    if (quiz.kind === 'code' && quiz.template) {
        return (
            <div className="rounded-xl bg-surface-muted p-4">
                <p className="text-sm font-black text-foreground-body">
                    기본 템플릿 코드
                </p>
                <CodeBox code={quiz.template} className="mt-2" />
            </div>
        );
    }
    return null;
}
