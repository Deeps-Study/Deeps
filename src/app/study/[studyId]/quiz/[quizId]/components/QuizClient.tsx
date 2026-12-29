'use client';

import { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import cn from 'classnames';
import { PencilLineIcon } from '@/components/icons';
import { ProfileButton } from '@/components/profileParts';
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
import type {
    DeepsDetailModel,
    DeepsHintModel,
    LateChoice,
} from '@/types/deeps';
import type {
    AnswerCommentModel,
    GradeResult,
    MyAnswerModel,
    OtherAnswerModel,
    RecommendResult,
} from '@/types/deepsAnswerModel';
import { applySpentBalance } from '@/utils/coinStore';
import { triggerSessionExpired } from '@/utils/sessionExpiredStore';
import { triggerToast } from '@/utils/toastStore';
import {
    AnswerCard,
    type AnswerValue,
    type MyAnswerState,
} from './AnswerCard';
import { applyGradeMarks, type GradeMarks } from './answerGrades';
import {
    parseCommentList,
    removeComment,
    type CommentsState,
} from './AnswerComments';
import {
    BountyBanner,
    BountyResult,
    BountyTags,
    parseBounty,
} from './bountyParts';
import { HintListBox, HintPurchaseCard } from './hintParts';
import { LateChoiceDialog, ViewOnlyCard } from './lateParts';
import {
    MembersCard,
    SubmissionsCard,
    type AnswerList,
    type MembersComments,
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
    RegisteredAnswer,
    isAuthorGraded,
    isAutoGraded,
    pickedOf,
    quizKindOf,
} from './quizTypeParts';

/*
 * 문제 화면(#158 6단계, docs/stage6-frontend.md).
 * - 서버가 읽은 문제 상세로 그린다. 마감 전·후는 브라우저 시계로 나눈다.
 * - 풀이자: 마감 30초 전에 상세(awaitReveal)와 답변 목록을 같이 읽어 마감 순간 해설·멤버 답변을 채운다.
 * - 출제자: 열 때 답변 목록을 읽고, 공개 시점(마감 + 제출 여유)이 지나면 한 번 더 읽는다.
 *   공개 전 답변 목록에는 결과가 없어서, 마감 30초 전에 상세(awaitReveal)를 보내 공개 시점까지 기다린 뒤 읽는다.
 * - #170: 유형 태그·유형별 풀이 입력·마감 뒤 결과(docs/stage3-2-design.md)
 * - #173: 출제자 주관식·코드 채점(제출 현황), 채점 안내(docs/stage3-3-design.md)
 * - #178: 마감 후 풀기 선택 모달·정답 보기 전용·힌트 최대 3개(docs/stage3-5-design.md).
 *   새 백엔드(상세에 hints·lateChoice)일 때만 쓰고, 옛 백엔드면 지금처럼 hint 한 칸·모달 없음.
 * - #217: 코인 현상금 태그 줄·정산 결과 줄·풀이자 마감 전 참여 배너(docs/stage3-13-design.md).
 *   상세에 bounty가 없거나 null이면 지금 화면 그대로.
 */

export type QuizBlock = 'notMember' | 'loadFailed' | null;

const REVEAL_LEAD_MS = 30_000;
/** 공개 시점 = 마감 + 제출 여유(deeps-server#45). 이 시각 전에는 정답·결과가 응답에 없다. */
const REVEAL_GRACE_MS = 2_000;

/** #178 새 백엔드(힌트 목록·마감 후 선택 필드가 있음)인지 */
const isLateBackend = (d: DeepsDetailModel) =>
    Array.isArray(d.hints) || d.lateChoice !== undefined;

/** 풀이자 선택: 고르기 전(NONE)·2코인 풀이 중(SOLVE)이면 해설·멤버 답변을 볼 수 없다 */
const lateChoiceOf = (d: DeepsDetailModel): LateChoice | null =>
    d.isCreatedByMe ? null : (d.lateChoice ?? null);
const canSeeReveal = (d: DeepsDetailModel) => {
    const choice = lateChoiceOf(d);
    return choice !== 'NONE' && choice !== 'SOLVE';
};

/** 힌트 목록(number 순). 옛 백엔드면 null */
function hintsOf(d: DeepsDetailModel): DeepsHintModel[] | null {
    if (!Array.isArray(d.hints)) return null;
    return [...d.hints].sort((a, b) => a.number - b.number);
}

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
    const [lateBackend] = useState(() => isLateBackend(initial));
    // 마감 후 선택 직후 제목으로 포커스를 옮길 곳(모달이 페이지를 열 때 떠서 돌려줄 여는 요소가 없다)
    const [focusAfterChoice, setFocusAfterChoice] = useState<
        'write' | 'view' | null
    >(null);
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
    // #180 답변 목록을 받은 횟수(받을 때마다 댓글도 다시 읽는다)
    const [answersLoads, setAnswersLoads] = useState(0);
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
        setAnswersLoads((n) => n + 1);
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
    // #178: 마감 후 선택 전·2코인 풀이 중에는 멤버 답변을 볼 수 없어 읽지 않는다.
    useEffect(() => {
        if (isCreator || (initiallyExpired && canSeeReveal(initial)))
            void loadAnswers();
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);

    /** 공개 시점까지 기다리는 상세(awaitReveal). 백엔드가 공개 30초 안이면 공개 시점까지 붙잡는다. */
    const fetchRevealedDetail = useCallback(async () => {
        const res = await fetch(`${base}?awaitReveal=true`);
        if (!res.ok || !aliveRef.current) return null;
        const data: DeepsDetailModel = await res.json();
        if (aliveRef.current) setDeeps(data);
        return data;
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
            // #178 새 백엔드: 공개 상세를 받은 뒤 볼 수 있을 때(제출함·정답 보기)만 멤버 답변을 읽는다.
            // 고르기 전이면 마감 모달이 뜨고 답변 요청은 보내지 않는다.
            if (lateBackend) {
                try {
                    const data = await fetchRevealedDetail();
                    if (data && aliveRef.current && canSeeReveal(data))
                        await loadAnswers();
                } catch {
                    // 다시 읽지 못하면 지금 화면을 그대로 둔다.
                }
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
                const lateSolved = data.lateSolved === true;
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
                    lateSolved,
                    answerId:
                        typeof data.answerId === 'string'
                            ? data.answerId
                            : undefined,
                    commentCount: Number.isFinite(data.commentCount)
                        ? data.commentCount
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

    const submitted = (
        value: AnswerValue,
        isNew: boolean,
        answerId?: string,
    ) => {
        const lateSolved = lateChoiceOf(deeps) === 'SOLVE';
        setMy((prev) => ({
            status: 'ready',
            ...value,
            result: null,
            answerId:
                answerId ??
                (prev.status === 'ready' ? prev.answerId : undefined),
            commentCount: isNew
                ? undefined
                : prev.status === 'ready'
                  ? prev.commentCount
                  : undefined,
            recommendCount: isNew
                ? 0
                : prev.status === 'ready'
                  ? prev.recommendCount
                  : undefined,
            lateSolved:
                lateSolved || (prev.status === 'ready' && prev.lateSolved),
        }));
        // 마감 순간 자동 제출이 공개 상세보다 늦게 닿았을 수 있어 결과를 받으려고 상세를 한 번 더 읽는다.
        // #178 새 백엔드: 제출 뒤에야 멤버 답변을 볼 수 있어(마감 후 풀이·자동 제출보다 먼저 간 목록 거절) 다시 읽는다.
        if (expiredRef.current && !isCreator) {
            fetchRevealedDetail()
                .then(() => {
                    if (lateBackend && aliveRef.current) void loadAnswers();
                })
                .catch(() => {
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
                  nicknameColor: profile?.nicknameColor,
                  image: profile?.profileImageUrl,
                  content: my.content,
                  recommendCount: my.recommendCount,
                  choices: my.choices,
                  ox: my.ox,
                  result: myResult,
                  lateSolved: my.lateSolved,
                  answerId: my.answerId,
                  commentCount: my.commentCount,
              }
            : null;

    // ─── 문제 수정(출제자, 같은 주소) ─────────────────────────────
    const reloadDetail = async (): Promise<DeepsDetailModel | null> => {
        try {
            const res = await fetch(base);
            if (res.status === 401) {
                triggerSessionExpired();
                return null;
            }
            if (!res.ok) return null;
            const data: DeepsDetailModel = await res.json();
            if (aliveRef.current) setDeeps(data);
            return data;
        } catch {
            // 다시 읽지 못하면 지금 내용을 그대로 둔다.
            return null;
        }
    };

    // ─── #178 마감 후 선택·힌트 ─────────────────────────────────
    const hints = hintsOf(deeps);
    const lateChoice = lateChoiceOf(deeps);
    const hasMine = my.status !== 'none';
    // 고르기 전: 모달, 뒤에는 문제 Card와 "힌트 · 무료 공개"만
    const choosing = expired && lateChoice === 'NONE' && !hasMine;
    // 2코인으로 풀기를 고른 뒤 제출 전: 답변 폼, 해설·멤버 답변 없음
    const lateSolving = expired && lateChoice === 'SOLVE' && !hasMine;
    const viewOnly = expired && lateChoice === 'VIEW_ANSWER' && !hasMine;
    const revealAllowed = !choosing && !lateSolving;

    const chosen = (choice: 'SOLVE' | 'VIEW_ANSWER', data: unknown) => {
        if (choice === 'SOLVE') applySpentBalance(data);
        setFocusAfterChoice(choice === 'SOLVE' ? 'write' : 'view');
        setDeeps((prev) => ({ ...prev, lateChoice: choice }));
        if (choice === 'VIEW_ANSWER') {
            // 해설·정답은 상세를, 멤버 답변은 목록을 다시 읽는다.
            void reloadDetail();
            void loadAnswers();
        }
    };

    const choiceConflict = async () => {
        const data = await reloadDetail();
        if (!data) return;
        const next = lateChoiceOf(data);
        if (next === 'SOLVE') setFocusAfterChoice('write');
        else if (next === 'VIEW_ANSWER') setFocusAfterChoice('view');
        if (canSeeReveal(data)) void loadAnswers();
    };

    const hintOpened = (hintId: string, next: DeepsHintModel | null) => {
        if (!next) {
            void reloadDetail();
            return;
        }
        setDeeps((prev) => ({
            ...prev,
            hints: prev.hints?.map((h) =>
                h.id === hintId ? { ...h, ...next, number: h.number } : h,
            ),
        }));
    };

    // ─── #217 코인 현상금 ─────────────────────────────────────────
    const bounty = parseBounty(deeps.bounty);
    // 풀이자·마감 전·현상금 문제: 배너, 참여 전에는 답변을 쓸 수 없다
    const showBanner = !!bounty && !isCreator && !expired;
    const bountyLocked = showBanner && !bounty.joined;
    const bountyJoined = (participantCount: number | null) => {
        setDeeps((prev) => {
            const current = parseBounty(prev.bounty);
            if (!current) return prev;
            return {
                ...prev,
                bounty: {
                    ...current,
                    joined: true,
                    participantCount:
                        participantCount ?? current.participantCount + 1,
                },
            };
        });
    };

    // ─── #180 멤버 답변 댓글 ─────────────────────────────────────
    // 새 백엔드(답변 항목에 commentCount)이고 멤버 답변을 볼 수 있을 때만 읽는다. 문제 하나에 요청 한 번.
    const [comments, setComments] = useState<CommentsState>({
        status: 'loading',
    });
    const commentsSeq = useRef(0);
    const commentsForRef = useRef(0);
    const commentsOn =
        expired &&
        revealAllowed &&
        answers.items !== null &&
        !answers.failed &&
        (answers.items.some((a) => Number.isFinite(a.commentCount)) ||
            (my.status === 'ready' && Number.isFinite(my.commentCount)));

    // 이 화면에서 새로 제출한 답변은 commentCount를 모른다(제출 응답에 없음). 다른 답변이 없어 목록으로도
    // 판단할 수 없으면 공개 뒤 내 답변을 한 번만 다시 읽어 판단한다. 옛 백엔드면 그대로 없어서 지금 화면 그대로.
    const myCountCheckedRef = useRef(false);
    const myCountUnknown =
        !isCreator &&
        expired &&
        revealAllowed &&
        answers.items !== null &&
        answers.items.length === 0 &&
        !answers.failed &&
        my.status === 'ready' &&
        my.commentCount === undefined;
    useEffect(() => {
        if (!myCountUnknown || myCountCheckedRef.current) return;
        myCountCheckedRef.current = true;
        const load = async () => {
            try {
                const res = await fetch(`${base}/answers/me`);
                if (res.status === 401) {
                    triggerSessionExpired();
                    return;
                }
                if (!res.ok || !aliveRef.current) return;
                const data: MyAnswerModel = await res.json();
                const count = data.commentCount;
                if (!aliveRef.current || !Number.isFinite(count)) return;
                setMy((prev) =>
                    prev.status === 'ready' && prev.commentCount === undefined
                        ? { ...prev, commentCount: count }
                        : prev,
                );
            } catch {
                // 읽지 못하면 댓글 영역 없이 둔다.
            }
        };
        void load();
    }, [myCountUnknown, base]);

    /** 댓글 목록 읽기. 'retry'면 못 읽음 줄을 남긴 채 버튼만 "불러오는 중…", 'quiet'면 못 읽어도 지금 목록을 둔다 */
    const loadComments = useCallback(
        async (
            mode: 'auto' | 'retry' | 'quiet',
        ): Promise<AnswerCommentModel[] | null> => {
            const seq = ++commentsSeq.current;
            if (mode === 'retry')
                setComments({ status: 'failed', retrying: true });
            const fail = () => {
                if (seq === commentsSeq.current && mode !== 'quiet')
                    setComments({ status: 'failed', retrying: false });
                return null;
            };
            try {
                const res = await fetch(`${base}/comments`);
                if (seq !== commentsSeq.current) return null;
                if (res.status === 401) {
                    triggerSessionExpired();
                    return fail();
                }
                if (!res.ok) return fail();
                const items = parseCommentList(
                    await res.json().catch(() => null),
                );
                if (seq !== commentsSeq.current) return null;
                if (!items) return fail();
                setComments({ status: 'ready', items });
                return items;
            } catch {
                return fail();
            }
        },
        [base],
    );

    useEffect(() => {
        if (!commentsOn || commentsForRef.current === answersLoads) return;
        commentsForRef.current = answersLoads;
        void loadComments('auto');
    }, [commentsOn, answersLoads, loadComments]);

    const membersComments: MembersComments | null = commentsOn
        ? {
              state: comments,
              base,
              me: {
                  nickname: profile?.nickname ?? '',
                  image: profile?.profileImageUrl,
              },
              onRetry: async () => (await loadComments('retry')) !== null,
              reload: () => loadComments('quiet'),
              onAdded: (comment) =>
                  setComments((prev) =>
                      prev.status === 'ready'
                          ? { ...prev, items: [...prev.items, comment] }
                          : prev,
                  ),
              onDeleted: (id) =>
                  setComments((prev) =>
                      prev.status === 'ready'
                          ? { ...prev, items: removeComment(prev.items, id) }
                          : prev,
                  ),
          }
        : null;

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
    const hasHintText = hints?.some((h) => typeof h.content === 'string');
    if (isCreator) {
        boxes = (
            <>
                <RegisteredAnswer
                    quiz={quiz}
                    guide={deeps.gradingGuide ?? null}
                />
                {hints
                    ? hints.length > 0 && (
                          <HintListBox
                              title="등록한 힌트"
                              hints={hints}
                              showChanges={false}
                          />
                      )
                    : deeps.hint && (
                          <HintBox title="등록한 힌트" hint={deeps.hint} />
                      )}
                <SolutionBox title="등록한 해설" html={deeps.explanation ?? ''} />
            </>
        );
    } else if (expired && (revealAllowed || hasHintText)) {
        boxes = (
            <>
                {hints
                    ? hasHintText && (
                          <HintListBox
                              title="힌트 · 무료 공개"
                              hints={hints}
                              showChanges
                          />
                      )
                    : deeps.hint && <HintBox title="힌트" hint={deeps.hint} />}
                {revealAllowed && (
                    <SolutionBox title="공식 해설" html={deeps.explanation} />
                )}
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
            {showBanner && (
                <BountyBanner
                    joined={bounty.joined}
                    url={`${base}/bounty/join`}
                    onJoined={bountyJoined}
                />
            )}
            <div className={GRID}>
                <div className={cn(cardClass, 'min-w-0 p-6 md:p-8')}>
                    {(quiz.type || bounty) && (
                        <div className="mb-4 flex flex-wrap items-center gap-2">
                            {quiz.type && <TypeTag type={quiz.type} />}
                            {quiz.kind === 'choice' && quiz.multiple && (
                                <span className={multiTagClass}>복수 정답</span>
                            )}
                            {bounty && <BountyTags bounty={bounty} />}
                        </div>
                    )}
                    {bounty && (
                        <BountyResult bounty={bounty} isCreator={isCreator} />
                    )}
                    <h1 className="text-2xl leading-snug font-black break-words text-foreground-strong">
                        {deeps.title}
                    </h1>
                    {deeps.creator?.nickname && (
                        <p className="mt-2 text-xs text-foreground-muted">
                            출제자{' '}
                            <ProfileButton
                                variant="name"
                                nickname={deeps.creator.nickname}
                                nicknameColor={deeps.creator.nicknameColor}
                                imageUrl={deeps.creator.profileImageUrl}
                                className="text-foreground-secondary"
                            />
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
                    ) : choosing ? null : (
                        <>
                            {!expired && hints && hints.length > 0 && (
                                <HintPurchaseCard
                                    hints={hints}
                                    openUrl={(hintId) =>
                                        `${base}/hints/${encodeURIComponent(hintId)}/open`
                                    }
                                    onOpened={hintOpened}
                                    onGone={() => void reloadDetail()}
                                />
                            )}
                            {!expired && !hints && deeps.hint && (
                                <HintCard hint={deeps.hint} />
                            )}
                            {viewOnly ? (
                                <ViewOnlyCard
                                    quiz={quiz}
                                    autoFocus={focusAfterChoice === 'view'}
                                />
                            ) : (
                                <AnswerCard
                                    studyId={studyId}
                                    deepsId={deepsId}
                                    quiz={quiz}
                                    expired={expired}
                                    my={my}
                                    result={myResult}
                                    onRetryMy={retryMy}
                                    onSubmitted={submitted}
                                    lateSolving={lateSolving}
                                    bountyLocked={bountyLocked}
                                    nickname={profile?.nickname}
                                    nicknameColor={profile?.nicknameColor}
                                    autoFocusHeading={focusAfterChoice === 'write'}
                                />
                            )}
                            {!expired && (
                                <p className="text-xs text-foreground-muted">
                                    마감 후 다른 멤버의 답변과 해설이 공개돼요.
                                </p>
                            )}
                        </>
                    )}
                </aside>
            </div>
            {choosing && (
                <LateChoiceDialog
                    title={deeps.title}
                    url={`${base}/late-choice`}
                    onLeave={onBack}
                    onChosen={chosen}
                    onConflict={choiceConflict}
                />
            )}
            {expired && revealAllowed && (
                <MembersCard
                    studyId={studyId}
                    deepsId={deepsId}
                    quiz={quiz}
                    list={answers}
                    mine={mine}
                    onRetry={retryAnswers}
                    onRecommend={recommend}
                    comments={membersComments}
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
