'use client';

import { useCallback, useId, useMemo, useRef, useState } from 'react';
import cn from 'classnames';
import {
    CheckIcon,
    ChevronDownIcon,
    ThumbsUpIcon,
    XIcon,
} from '@/components/icons';
import { Avatar, ProfileButton } from '@/components/profileParts';
import { NicknameText } from '@/components/NicknameText';
import { ResultBadge, resultOf } from '@/components/studyParts';
import { TiptapViewer } from '@/components/TiptapViewer';
import { cardClass } from '@/app/study/components/StudyQuizzes';
import { htmlPreview } from '@/utils/editor';
import { triggerSessionExpired } from '@/utils/sessionExpiredStore';
import type { AnswerResult } from '@/types/deeps';
import type {
    GradeResult,
    OtherAnswerModel,
    RecommendResult,
} from '@/types/deepsAnswerModel';
import {
    CardEmpty,
    CardError,
    CardSkeleton,
    ExpandableBox,
    failureMessage,
} from './quizParts';
import { LateTag } from './lateParts';
import {
    AnswerComments,
    COMMENTS_LOADING,
    CommentsLoadFailed,
    CommentsSkeleton,
    type CommentsActions,
    type CommentsState,
} from './AnswerComments';
import {
    CodeBox,
    PickedChoices,
    choiceNumber,
    isAuthorGraded,
    oxLetter,
    pickedOf,
    type QuizKind,
} from './quizTypeParts';

/*
 * 마감 후 "멤버 답변" Card와 출제자 "제출 현황" Card(#158 6단계).
 * #170: 결과 배지(정답/오답/채점 대기, 출제자는 "자동 채점 · "), 객관식·O/X는 고른 보기·O/X를 보인다.
 * #173: 주관식·코드 제출 현황 항목에 출제자 채점 버튼(정답/오답, docs/stage3-3-design.md 1~4절)
 * #175: 채점 버튼 아이콘·중립 색, "답안이 수정되었어요", 객관식·O/X 제출 현황은 보기 중심(docs/figma/submissions-v2.txt)
 */

const LIKE_FAILED = '추천하지 못했어요. 잠시 후 다시 시도해 주세요.';
const GRADE_FAILED = '채점하지 못했어요. 잠시 후 다시 시도해 주세요.';
const GRADE_CONFLICT = '답변이 수정되었어요. 다시 확인한 뒤 채점해 주세요.';
const REGRADE_NOTE = '답안이 수정되었어요';
const NO_PICKERS = '아직 선택한 멤버가 없어요.';

type Grade = 'CORRECT' | 'INCORRECT';
export const ANSWERS_LOAD_FAILED = '답변을 불러오지 못했어요.';

/** 답변 목록 상태: items가 null이면 아직 받지 못함 */
export interface AnswerList {
    items: OtherAnswerModel[] | null;
    failed: boolean;
}

/** 멤버 답변 맨 위에 보일 내 답변(풀이자) */
export interface MyAnswerItem {
    nickname: string;
    /** 닉네임 컬러 코드(#206) */
    nicknameColor?: string | null;
    image?: string | null;
    content: string;
    recommendCount?: number;
    choices: number[];
    ox: boolean | null;
    result: AnswerResult | null;
    /** #178 마감 후 풀이 답변 */
    lateSolved?: boolean;
    /** #180 내 답변 id(댓글 자리). 모르면 댓글 영역이 없다 */
    answerId?: string;
    /** #180 댓글·답글 수(읽는 중 자리 수) */
    commentCount?: number;
}

/** #180 멤버 답변 댓글(새 백엔드일 때만). 옛 백엔드면 MembersCard에 null을 준다 */
export interface MembersComments
    extends Omit<CommentsActions, 'announce'> {
    state: CommentsState;
    /** 못 읽은 목록을 다시 읽는다(성공하면 true) */
    onRetry: () => Promise<boolean>;
}

const itemClass = 'rounded-2xl border border-surface-muted p-4';
const viewerClass = 'mt-3 text-sm leading-6 text-foreground-secondary';

/** 멤버 답변 본문: 객관식은 고른 보기, O/X는 머리 줄에, 코드는 코드 상자, 그 밖은 글 */
function MemberAnswerBody({
    quiz,
    answer,
}: {
    quiz: QuizKind;
    answer: { content: string; choices: number[]; ox: boolean | null };
}) {
    if (quiz.kind === 'choice') {
        return (
            <PickedChoices
                kind={quiz}
                picked={{ choices: answer.choices, ox: null, result: null }}
                className="mt-3"
            />
        );
    }
    // O/X는 고른 O/X를 머리 줄(닉네임·결과 배지 옆)에 보인다.
    if (quiz.kind === 'ox') return null;
    if (quiz.kind === 'code')
        return <CodeBox code={answer.content} className="mt-3" />;
    return (
        <ExpandableBox className={viewerClass}>
            <TiptapViewer html={answer.content} />
        </ExpandableBox>
    );
}

/** O/X 답변이면 머리 줄에 놓을 고른 O/X */
function OxPick({ quiz, ox }: { quiz: QuizKind; ox: boolean | null }) {
    if (quiz.kind !== 'ox' || ox === null) return null;
    return (
        <PickedChoices
            kind={quiz}
            picked={{ choices: [], ox, result: null }}
            className="contents"
        />
    );
}

function RecommendButton({
    studyId,
    deepsId,
    answer,
    onChange,
}: {
    studyId: string;
    deepsId: string;
    answer: OtherAnswerModel;
    onChange: (next: RecommendResult) => void;
}) {
    const [pending, setPending] = useState(false);
    const pendingRef = useRef(false);
    const [error, setError] = useState('');
    const errorId = useId();
    const { answerId, recommended, recommendCount } = answer;

    const toggle = async () => {
        if (pendingRef.current) return;
        pendingRef.current = true;
        setPending(true);
        setError('');
        const previous = { answerId, recommended, recommendCount };
        // 누르면 바로 눌림·수를 바꾸고, 응답이 오면 응답으로 맞춘다.
        onChange({
            answerId,
            recommended: !recommended,
            recommendCount: Math.max(0, recommendCount + (recommended ? -1 : 1)),
        });
        try {
            const res = await fetch(
                `/api/studies/${encodeURIComponent(studyId)}/deeps/${encodeURIComponent(deepsId)}/answers/${encodeURIComponent(answerId)}/like`,
                { method: 'POST' },
            );
            if (res.status === 401) {
                onChange(previous);
                triggerSessionExpired();
                return;
            }
            if (!res.ok) {
                onChange(previous);
                setError(await failureMessage(res, LIKE_FAILED));
                return;
            }
            const data: RecommendResult = await res.json();
            onChange({
                answerId,
                recommended: Boolean(data.recommended),
                recommendCount: Number.isFinite(data.recommendCount)
                    ? data.recommendCount
                    : previous.recommendCount,
            });
        } catch {
            onChange(previous);
            setError(LIKE_FAILED);
        } finally {
            pendingRef.current = false;
            setPending(false);
        }
    };

    return (
        <>
            <button
                type="button"
                aria-pressed={recommended}
                aria-describedby={error ? errorId : undefined}
                disabled={pending}
                onClick={toggle}
                className={cn(
                    'ml-auto flex shrink-0 items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-bold transition hover:cursor-pointer disabled:cursor-default',
                    recommended
                        ? 'bg-primary-subtle text-primary-strong'
                        : 'bg-canvas text-foreground-secondary hover:bg-primary-subtle hover:text-primary-strong',
                )}
            >
                <ThumbsUpIcon className="size-3.5" />
                추천 {recommendCount}
            </button>
            {error && (
                <p
                    id={errorId}
                    role="alert"
                    className="mt-2 basis-full text-right text-xs text-error"
                >
                    {error}
                </p>
            )}
        </>
    );
}

/** 마감 후 멤버 답변 Card */
export function MembersCard({
    studyId,
    deepsId,
    quiz,
    list,
    mine,
    onRetry,
    onRecommend,
    comments = null,
}: {
    studyId: string;
    deepsId: string;
    quiz: QuizKind;
    list: AnswerList;
    mine: MyAnswerItem | null;
    onRetry: () => void;
    onRecommend: (next: RecommendResult) => void;
    /** #180 댓글(새 백엔드). null이면 지금 화면 그대로 */
    comments?: MembersComments | null;
}) {
    const headingId = useId();
    const headingRef = useRef<HTMLHeadingElement>(null);
    const { items, failed } = list;
    // #180 화면 읽기 알림 줄: 같은 글도 다시 읽히게 바꿀 때마다 새 노드로 넣는다.
    const [notice, setNotice] = useState({ text: '', seq: 0 });
    const announce = useCallback(
        (text: string) => setNotice((prev) => ({ text, seq: prev.seq + 1 })),
        [],
    );
    const commentsState = comments?.state ?? null;
    const actions: CommentsActions | null = comments
        ? {
              base: comments.base,
              me: comments.me,
              onAdded: comments.onAdded,
              onDeleted: comments.onDeleted,
              reload: comments.reload,
              announce,
          }
        : null;

    const retryComments = async () => {
        if (!comments) return;
        if (await comments.onRetry()) headingRef.current?.focus();
    };

    /** 답변 하나의 댓글 자리 */
    const commentArea = (
        answerId: string | undefined,
        label: string,
        commentCount: number | undefined,
    ) => {
        if (!actions || !commentsState || !answerId) return null;
        if (commentsState.status === 'loading')
            return <CommentsSkeleton hasComments={(commentCount ?? 0) > 0} />;
        if (commentsState.status === 'failed') return null;
        return (
            <AnswerComments
                answerId={answerId}
                label={label}
                comments={commentsState.items.filter(
                    (c) => c.answerId === answerId,
                )}
                actions={actions}
            />
        );
    };
    const mineCount =
        mine && Number.isFinite(mine.recommendCount)
            ? mine.recommendCount
            : undefined;

    let body: React.ReactNode;
    if (failed) {
        body = <CardError message={ANSWERS_LOAD_FAILED} onRetry={onRetry} />;
    } else if (items === null) {
        body = <CardSkeleton />;
    } else if (items.length === 0 && !mine) {
        body = <CardEmpty message="아직 제출된 답변이 없어요." />;
    } else {
        body = (
            <ul className="space-y-4">
                {mine && (
                    <li className={itemClass}>
                        <div className="flex flex-wrap items-center gap-2">
                            <ProfileButton
                                nickname={mine.nickname}
                                nicknameColor={mine.nicknameColor}
                                imageUrl={mine.image}
                            />
                            {mine.lateSolved && <LateTag />}
                            <span className="rounded-full bg-primary-subtle px-2 py-0.5 text-[10px] font-extrabold text-primary-strong">
                                내 답변
                            </span>
                            <OxPick quiz={quiz} ox={mine.ox} />
                            {mine.result && <ResultBadge result={mine.result} />}
                            {mineCount !== undefined && (
                                <span className="ml-auto flex items-center gap-1 rounded-lg bg-canvas px-2.5 py-1.5 text-xs font-bold text-foreground-muted">
                                    <ThumbsUpIcon className="size-3.5" />
                                    추천 {mineCount}
                                </span>
                            )}
                        </div>
                        <MemberAnswerBody quiz={quiz} answer={mine} />
                        {commentArea(
                            mine.answerId,
                            '내 답변에 댓글',
                            mine.commentCount,
                        )}
                    </li>
                )}
                {items.map((answer) => {
                    const picked = pickedOf(answer);
                    return (
                    <li key={answer.answerId} className={itemClass}>
                        <div className="flex flex-wrap items-center gap-2">
                            <ProfileButton
                                nickname={answer.author.nickname}
                                nicknameColor={answer.author.nicknameColor}
                                imageUrl={answer.author.image}
                            />
                            {answer.lateSolved === true && <LateTag />}
                            <OxPick quiz={quiz} ox={picked.ox} />
                            {picked.result && (
                                <ResultBadge result={picked.result} />
                            )}
                            <RecommendButton
                                studyId={studyId}
                                deepsId={deepsId}
                                answer={answer}
                                onChange={onRecommend}
                            />
                        </div>
                        <MemberAnswerBody
                            quiz={quiz}
                            answer={{
                                content: answer.content,
                                choices: picked.choices,
                                ox: picked.ox,
                            }}
                        />
                        {commentArea(
                            answer.answerId,
                            `${answer.author.nickname} 답변에 댓글`,
                            answer.commentCount,
                        )}
                    </li>
                    );
                })}
            </ul>
        );
    }

    return (
        <section
            aria-labelledby={headingId}
            className={cn(cardClass, 'mt-5 p-6')}
        >
            <div className="flex flex-wrap items-center justify-between gap-2">
                <h2
                    id={headingId}
                    ref={headingRef}
                    tabIndex={comments ? -1 : undefined}
                    className="text-lg font-black text-foreground-body outline-none"
                >
                    {comments ? '멤버 답변과 댓글' : '멤버 답변'}
                </h2>
                <p className="text-xs text-foreground-subtle">
                    {comments
                        ? '답변별 추천과 토론을 확인하세요.'
                        : '답변별 추천을 확인하세요.'}
                </p>
            </div>
            {comments && (
                <>
                    <p role="status" className="sr-only">
                        {commentsState?.status === 'loading'
                            ? COMMENTS_LOADING
                            : ''}
                    </p>
                    <p aria-live="polite" className="sr-only">
                        <span key={notice.seq}>{notice.text}</span>
                    </p>
                </>
            )}
            <div className="mt-4">
                {commentsState?.status === 'failed' &&
                    items !== null &&
                    !failed && (
                        <CommentsLoadFailed
                            retrying={commentsState.retrying}
                            onRetry={() => void retryComments()}
                        />
                    )}
                {body}
            </div>
        </section>
    );
}

/**
 * 제출 현황 결과 배지: 자동 채점이면 "자동 채점 · 정답/오답".
 * 주관식·코드는 결과가 없어도(옛 응답) "채점 대기"를 보인다(#173).
 */
function SubmissionBadge({
    answer,
    authorGraded = false,
}: {
    answer: OtherAnswerModel;
    authorGraded?: boolean;
}) {
    const result = pickedOf(answer).result ?? (authorGraded ? 'PENDING' : null);
    if (!result) return null;
    return <ResultBadge result={result} auto={answer.gradedBy === 'AUTO'} />;
}

const gradeButtonClass =
    'inline-flex min-w-18 items-center justify-center gap-1 rounded-lg px-3 py-2 text-xs font-bold transition aria-disabled:opacity-60';

/** 출제자 채점 줄(주관식·코드): "정답"·"오답" 버튼과 오류 문구(디자인 1-1·2·4) */
function GradeControls({
    studyId,
    deepsId,
    answer,
    onGraded,
    onConflict,
}: {
    studyId: string;
    deepsId: string;
    answer: OtherAnswerModel;
    onGraded: (next: GradeResult) => void;
    onConflict: () => void;
}) {
    const [pending, setPending] = useState(false);
    const pendingRef = useRef(false);
    const [error, setError] = useState('');
    const errorId = useId();
    const { answerId } = answer;
    const nickname = answer.author.nickname;
    const result = resultOf(answer.result);

    const grade = async (next: Grade) => {
        // 요청 중이면 무시, 이미 그 결과면 아무것도 하지 않는다(채점 취소 없음).
        if (pendingRef.current || result === next) return;
        // 수정 시각이 없는 옛 응답이면 보내지 않는다(백엔드 400 글을 보이지 않음).
        if (!answer.updatedAt) {
            setError(GRADE_FAILED);
            return;
        }
        pendingRef.current = true;
        setPending(true);
        setError('');
        try {
            const res = await fetch(
                `/api/studies/${encodeURIComponent(studyId)}/deeps/${encodeURIComponent(deepsId)}/answers/${encodeURIComponent(answerId)}/grade`,
                {
                    method: 'PUT',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({
                        result: next,
                        answerUpdatedAt: answer.updatedAt,
                    }),
                },
            );
            if (res.status === 401) {
                triggerSessionExpired();
                return;
            }
            if (res.status === 409) {
                // 풀이자가 그사이 답을 고쳤다: 문구를 보이고 제출 현황을 다시 읽는다.
                setError(GRADE_CONFLICT);
                onConflict();
                return;
            }
            if (res.status === 404) {
                // 채점 API가 없을 때의 내부 경로 글을 보이지 않는다.
                setError(GRADE_FAILED);
                return;
            }
            if (!res.ok) {
                setError(await failureMessage(res, GRADE_FAILED));
                return;
            }
            const data: Partial<GradeResult> | null = await res
                .json()
                .catch(() => null);
            const graded = resultOf(data?.result);
            onGraded({
                answerId,
                result:
                    graded === 'CORRECT' || graded === 'INCORRECT'
                        ? graded
                        : next,
                gradedBy:
                    typeof data?.gradedBy === 'string'
                        ? data.gradedBy
                        : 'AUTHOR',
                gradedAt:
                    typeof data?.gradedAt === 'string' ? data.gradedAt : null,
            });
        } catch {
            setError(GRADE_FAILED);
        } finally {
            pendingRef.current = false;
            setPending(false);
        }
    };

    const button = (which: Grade) => {
        const pressed = result === which;
        const correct = which === 'CORRECT';
        // 다른 쪽이 눌렸으면 이 버튼은 색 없는 회색(중립, #175 조건 2)
        const other =
            (result === 'CORRECT' || result === 'INCORRECT') && !pressed;
        const label = correct ? '정답' : '오답';
        const Icon = correct ? CheckIcon : XIcon;
        return (
            <button
                type="button"
                aria-pressed={pressed}
                aria-disabled={pending || undefined}
                aria-describedby={error ? errorId : undefined}
                aria-label={`${nickname ? `${nickname} ` : ''}답변 ${label}`}
                onClick={() => void grade(which)}
                className={cn(
                    gradeButtonClass,
                    // 눌린 버튼은 다시 눌러도 아무 일 없어 손가락 모양을 보이지 않는다.
                    pressed || pending
                        ? 'cursor-default'
                        : 'hover:cursor-pointer',
                    pressed
                        ? correct
                            ? 'bg-primary-strong text-surface'
                            : 'bg-error-hover text-surface'
                        : other
                          ? 'bg-surface-muted text-foreground-secondary hover:bg-border'
                          : correct
                            ? 'bg-primary-subtle text-primary-strong hover:bg-primary-border'
                            : 'bg-error-subtle text-error-hover hover:bg-error-soft',
                )}
            >
                <Icon className="size-3.5" />
                {label}
            </button>
        );
    };

    return (
        <div className="px-3 pb-3">
            <div
                role="group"
                aria-label={`${nickname ? `${nickname} ` : ''}답변 채점`}
                className="flex gap-2"
            >
                {button('CORRECT')}
                {button('INCORRECT')}
            </div>
            {error && (
                <p
                    id={errorId}
                    role="alert"
                    className="mt-2 text-xs leading-5 break-words text-error"
                >
                    {error}
                </p>
            )}
        </div>
    );
}

/** 마감 뒤 정답 카드·보기에 붙는 "정답" 배지(아이콘 없음, #175 조건 1·4) */
function CorrectTag({ className }: { className?: string }) {
    return (
        <span
            className={cn(
                'inline-flex shrink-0 items-center rounded-full bg-primary-strong px-2 py-1 text-[10px] font-black text-surface',
                className,
            )}
        >
            정답
        </span>
    );
}

/** 정답 카드·보기 바탕·테두리: 마감 뒤 정답만 녹색, 그 밖은 중립 */
const pickCardTone = (correct: boolean) =>
    correct
        ? 'border-primary-soft bg-primary-subtle'
        : 'border-border bg-surface';

/** O/X 카드 안 "선택한 멤버" 목록 */
function OxPickers({ members }: { members: OtherAnswerModel[] }) {
    return (
        <div className="border-t border-surface-muted p-3">
            <p className="mb-2 text-[10px] font-black tracking-wide text-foreground-muted">
                선택한 멤버
            </p>
            {members.length === 0 ? (
                <p className="text-xs text-foreground-muted">{NO_PICKERS}</p>
            ) : (
                <ul className="space-y-2">
                    {members.map((answer) => (
                        <li
                            key={answer.answerId}
                            // 좁으면 "마감 후 풀이"가 다음 줄로 간다
                            className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1"
                        >
                            <ProfileButton
                                nickname={answer.author.nickname}
                                nicknameColor={answer.author.nicknameColor}
                                imageUrl={answer.author.image}
                                className="text-foreground-label"
                            />
                            {answer.lateSolved === true && <LateTag />}
                        </li>
                    ))}
                </ul>
            )}
        </div>
    );
}

/** O/X 제출 현황: O·X 두 카드 나란히(#175 조건 4) */
function OxSubmissions({
    quiz,
    items,
    revealed,
}: {
    quiz: QuizKind;
    items: OtherAnswerModel[];
    revealed: boolean;
}) {
    const total = items.length;
    return (
        <ul className="grid grid-cols-2 gap-3">
            {[true, false].map((value) => {
                const members = items.filter(
                    (answer) => pickedOf(answer).ox === value,
                );
                const correct = revealed && quiz.correctOx === value;
                const percent = total
                    ? Math.round((members.length * 100) / total)
                    : 0;
                return (
                    <li
                        key={String(value)}
                        className={cn(
                            'min-w-0 overflow-hidden rounded-2xl border',
                            pickCardTone(correct),
                        )}
                    >
                        <div className="flex min-h-28 flex-col items-center justify-center p-4 text-center">
                            <span
                                className={cn(
                                    'text-4xl font-black',
                                    correct
                                        ? 'text-primary-strong in-data-[theme=midnight-coder]:underline in-data-[theme=midnight-coder]:decoration-2 in-data-[theme=midnight-coder]:underline-offset-4'
                                        : 'text-foreground-body',
                                )}
                            >
                                {oxLetter(value)}
                            </span>
                            <span className="mt-2 text-xs font-extrabold text-foreground-muted">
                                {`${members.length}명 · ${percent}%`}
                            </span>
                            {correct && <CorrectTag className="mt-2" />}
                        </div>
                        <OxPickers members={members} />
                    </li>
                );
            })}
        </ul>
    );
}

/** 객관식 제출 현황: 보기마다 카드와 고른 멤버 칩(#175 조건 4). 복수 선택이면 고른 보기마다 들어간다 */
function ChoiceSubmissions({
    quiz,
    items,
    revealed,
}: {
    quiz: QuizKind;
    items: OtherAnswerModel[];
    revealed: boolean;
}) {
    return (
        <ul className="space-y-3">
            {quiz.choices.map((choice, index) => {
                const members = items.filter((answer) =>
                    pickedOf(answer).choices.includes(index),
                );
                const correct =
                    revealed && (quiz.correctChoices?.includes(index) ?? false);
                return (
                    <li
                        key={index}
                        className={cn(
                            'rounded-2xl border p-4',
                            pickCardTone(correct),
                        )}
                    >
                        <div className="flex items-center gap-3">
                            <span
                                className={cn(
                                    'grid size-9 shrink-0 place-items-center rounded-xl text-xs font-black',
                                    correct
                                        ? 'bg-primary-strong text-surface'
                                        : 'bg-surface-muted text-foreground-secondary',
                                )}
                            >
                                {choiceNumber(index)}
                            </span>
                            <span className="min-w-0 flex-1 text-sm font-extrabold break-words text-foreground-body">
                                {choice}
                            </span>
                            <span className="shrink-0 text-xs font-black text-foreground-muted">
                                {`${members.length}명`}
                            </span>
                            {correct && <CorrectTag />}
                        </div>
                        <div className="mt-3 border-t border-surface-muted pt-3">
                            {members.length === 0 ? (
                                <p className="text-xs text-foreground-muted">
                                    {NO_PICKERS}
                                </p>
                            ) : (
                                <ul className="flex flex-wrap gap-2">
                                    {members.map((answer) => (
                                        <li
                                            key={answer.answerId}
                                            className={cn(
                                                'inline-flex max-w-full min-w-0 items-center rounded-full bg-surface shadow-sm ring-1 ring-surface-muted',
                                                answer.lateSolved === true && 'pr-2.5',
                                            )}
                                        >
                                            <ProfileButton
                                                variant="chip"
                                                nickname={answer.author.nickname}
                                                nicknameColor={answer.author.nicknameColor}
                                                imageUrl={answer.author.image}
                                                className={cn(
                                                    'text-foreground-label',
                                                    answer.lateSolved === true
                                                        ? 'pr-1.5'
                                                        : 'pr-2.5',
                                                )}
                                            />
                                            {answer.lateSolved === true && (
                                                <LateTag />
                                            )}
                                        </li>
                                    ))}
                                </ul>
                            )}
                        </div>
                    </li>
                );
            })}
        </ul>
    );
}

/** 제출 현황 항목: 누르면 답변 전체를 펼치고 다시 누르면 접는다 */
function SubmissionItem({
    studyId,
    deepsId,
    quiz,
    answer,
    onGraded,
    onConflict,
}: {
    studyId: string;
    deepsId: string;
    quiz: QuizKind;
    answer: OtherAnswerModel;
    onGraded: (next: GradeResult) => void;
    onConflict: () => void;
}) {
    const [expanded, setExpanded] = useState(false);
    const authorGraded = isAuthorGraded(quiz);
    const contentId = useId();
    const isCode = quiz.kind === 'code';
    // 글 미리보기(최대 2줄)와 이미지 썸네일은 정리한 HTML에서 꺼낸다. 코드는 글 그대로.
    const preview = useMemo(
        () =>
            isCode
                ? { text: answer.content, images: [] as string[] }
                : htmlPreview(answer.content),
        [answer.content, isCode],
    );
    const imageCount = preview.images.length;
    // 채점된 뒤 풀이자가 답을 고쳐 채점이 지워진 항목(#175 조건 3). 결과가 있으면 보이지 않는다.
    const graded = resultOf(answer.result);
    const regrade =
        authorGraded &&
        answer.regradeNeeded === true &&
        graded !== 'CORRECT' &&
        graded !== 'INCORRECT';

    return (
        <li className="rounded-xl border border-surface-muted">
            <button
                type="button"
                aria-expanded={expanded}
                aria-controls={contentId}
                onClick={() => setExpanded((v) => !v)}
                className="block w-full rounded-xl p-3 text-left transition hover:cursor-pointer hover:bg-canvas focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
            >
                <span className="flex flex-wrap items-center gap-x-2 gap-y-1.5">
                    <Avatar
                        nickname={answer.author.nickname}
                        imageUrl={answer.author.image}
                    />
                    <span className="min-w-0 truncate text-xs font-bold text-foreground-body">
                        <NicknameText
                            nickname={answer.author.nickname}
                            color={answer.author.nicknameColor}
                        />
                    </span>
                    {answer.lateSolved === true && <LateTag />}
                    <SubmissionBadge
                        answer={answer}
                        authorGraded={authorGraded}
                    />
                    {regrade && (
                        <span className="text-[11px] font-bold text-foreground-muted">
                            {REGRADE_NOTE}
                        </span>
                    )}
                    <span className="ml-auto flex shrink-0 items-center gap-1 text-xs text-foreground-muted">
                        {expanded ? '접기' : '펼쳐 보기'}
                        <ChevronDownIcon
                            className={cn(
                                'size-3.5',
                                expanded && 'rotate-180',
                            )}
                        />
                    </span>
                </span>
                {!expanded && preview.text && (
                    <span
                        className={cn(
                            'mt-2 line-clamp-2 text-xs break-words text-foreground-muted',
                            isCode && 'font-mono whitespace-pre-wrap break-all',
                        )}
                    >
                        {preview.text}
                    </span>
                )}
                {!expanded && imageCount > 0 && (
                    <span className="mt-2 flex items-center gap-2 text-xs text-foreground-muted">
                        {/* 답변 이미지는 주소가 정해지지 않은 외부 주소라 next/image 대신 img(장식용, 이름은 옆 글이 준다) */}
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img
                            src={preview.images[0]}
                            alt=""
                            className="size-12 shrink-0 rounded-lg border border-surface-muted object-cover"
                        />
                        이미지 {imageCount}장
                    </span>
                )}
            </button>
            <div id={contentId} hidden={!expanded}>
                {expanded &&
                    (isCode ? (
                        <div className="px-3 pb-3">
                            <CodeBox code={answer.content} />
                        </div>
                    ) : (
                        <TiptapViewer
                            html={answer.content}
                            className="px-3 pb-3 text-sm leading-6 break-words text-foreground-secondary"
                        />
                    ))}
            </div>
            {authorGraded && (
                <GradeControls
                    studyId={studyId}
                    deepsId={deepsId}
                    answer={answer}
                    onGraded={onGraded}
                    onConflict={onConflict}
                />
            )}
        </li>
    );
}

/** 출제자 aside "제출 현황" Card */
export function SubmissionsCard({
    studyId,
    deepsId,
    quiz,
    expired,
    list,
    onRetry,
    onGraded,
    onConflict,
}: {
    studyId: string;
    deepsId: string;
    quiz: QuizKind;
    /** 마감 뒤면 객관식·O/X 정답 카드·보기를 표시한다(#175 조건 4) */
    expired: boolean;
    list: AnswerList;
    onRetry: () => void;
    /** 채점 성공: 그 항목 결과를 바꾼다 */
    onGraded: (next: GradeResult) => void;
    /** 채점이 409로 거절됨: 목록을 비우지 않고 다시 읽는다 */
    onConflict: () => void;
}) {
    const headingId = useId();
    const { items, failed } = list;
    const byChoice = quiz.kind === 'choice' || quiz.kind === 'ox';

    let body: React.ReactNode;
    if (failed) {
        body = <CardError message={ANSWERS_LOAD_FAILED} onRetry={onRetry} />;
    } else if (items === null) {
        body = <CardSkeleton />;
    } else if (items.length === 0) {
        body = <CardEmpty message="아직 제출한 사람이 없어요." />;
    } else if (quiz.kind === 'ox') {
        body = <OxSubmissions quiz={quiz} items={items} revealed={expired} />;
    } else if (quiz.kind === 'choice') {
        body = (
            <ChoiceSubmissions quiz={quiz} items={items} revealed={expired} />
        );
    } else {
        body = (
            <ul className="space-y-3">
                {items.map((answer) => (
                    <SubmissionItem
                        key={answer.answerId}
                        studyId={studyId}
                        deepsId={deepsId}
                        quiz={quiz}
                        answer={answer}
                        onGraded={onGraded}
                        onConflict={onConflict}
                    />
                ))}
            </ul>
        );
    }

    return (
        <section aria-labelledby={headingId} className={cn(cardClass, 'p-5')}>
            {byChoice ? (
                <div className="flex items-end justify-between gap-3">
                    <div className="min-w-0">
                        <h3
                            id={headingId}
                            className="font-black text-foreground-body"
                        >
                            제출 현황
                        </h3>
                        <p className="mt-1 text-xs text-foreground-muted">
                            보기별로 선택한 멤버를 확인할 수 있어요.
                        </p>
                    </div>
                    {items !== null && !failed && (
                        <span className="shrink-0 text-xs font-extrabold text-foreground-muted">
                            {`${items.length}명 제출`}
                        </span>
                    )}
                </div>
            ) : (
                <h3 id={headingId} className="font-black text-foreground-body">
                    제출 현황
                </h3>
            )}
            <div className={byChoice ? 'mt-4' : 'mt-3'}>{body}</div>
        </section>
    );
}
