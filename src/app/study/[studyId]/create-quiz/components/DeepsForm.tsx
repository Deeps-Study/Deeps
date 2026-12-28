'use client';

import { useEffect, useId, useRef, useState } from 'react';
import dynamic from 'next/dynamic';
import cn from 'classnames';
import Calendar from '@/app/(home)/components/Calendar';
import { ArrowLeftIcon, CalendarDaysIcon } from '@/components/icons';
import {
    formatDate,
    primaryButtonClass,
    secondaryButtonClass,
} from '@/components/studyParts';
import { cardClass } from '@/app/study/components/StudyQuizzes';
import { parseBounty } from '@/app/study/[studyId]/quiz/[quizId]/components/bountyParts';
import type { DeepsBountyModel, DeepsDetailModel } from '@/types/deeps';
import type { StudyResponse } from '@/types/study';
import { hasEditorContent } from '@/utils/editor';
import { deadlineRange, formatMonthDayKo, kstDate } from '@/utils/kstDate';
import { triggerSessionExpired } from '@/utils/sessionExpiredStore';
import {
    BountyFields,
    BountyReadOnly,
    bountyBody,
    emptyBountyValues,
    isBountyType,
    type BountyValues,
} from './BountyFields';
import {
    HintFields,
    emptyBoughtIndex,
    emptyHintValues,
    hintBody,
    hintValuesOf,
    type HintValues,
} from './HintFields';
import {
    QuizTypeFields,
    emptyTypeValues,
    typeBody,
    typeValuesComplete,
    typeValuesOf,
    type QuizTypeValues,
} from './QuizTypeFields';

/*
 * 문제 출제·수정 화면(#158 5단계, docs/stage5-frontend.md).
 * - AppShell 안 한 열(920px) 카드: 문제 제목·문제 내용·힌트·마감 날짜·해설
 * - 마감은 날짜(한국 시간), 스터디 기간과 같은 달력으로 고른다(#172). 본문 { title, description, deadline, hints, solution } + 유형 필드(#170)
 * - 힌트는 최대 3칸(#178, HintFields.tsx). 옛 백엔드 상세로 연 수정 화면만 hint 한 칸으로 보낸다.
 * - 수정은 문제 화면과 같은 주소에서 열리고, 열 때 최신 문제를 다시 읽어 수정할 수 있는지 본다.
 * - #217 코인 현상금: 출제 화면은 유형 칸 아래 카드(BountyFields.tsx), 수정 화면은 현상금 문제만 보이기만 한다.
 */

const MarkdownEditor = dynamic(
    () => import('@/components/Editor/MarkdownEditor'),
);

const PAGE_WRAP = 'mx-auto w-full max-w-[920px] px-4 py-8 md:px-8 md:py-10';
const labelClass = 'block text-sm font-extrabold text-foreground-label';
const helpClass = 'mt-2 block text-xs font-medium';
const inputClass =
    'mt-2 h-11 w-full min-w-0 rounded-xl border border-border-input bg-surface px-3.5 text-sm text-foreground-body outline-none placeholder:text-foreground-placeholder';
const emptyClass =
    'rounded-2xl border border-dashed border-border p-8 text-center';
const skeletonBlock =
    'animate-pulse rounded-lg bg-surface-muted motion-reduce:animate-none';

const TITLE_MAX = 40;

export const QUIZ_CREATED_TOAST = '문제를 출제했어요.';
export const QUIZ_UPDATED_TOAST = '문제를 수정했어요.';
const CREATE_FAILED = '문제를 출제하지 못했어요. 잠시 후 다시 시도해 주세요.';
const UPDATE_FAILED = '문제를 수정하지 못했어요. 잠시 후 다시 시도해 주세요.';
const BACK_TO_QUIZ = '문제로 돌아가기';

export interface QuizValues {
    title: string;
    description: string;
    /** #178 힌트 칸(0~3) */
    hints: HintValues;
    deadline: string;
    solution: string;
    /** #170 문제 유형과 정답 */
    quiz: QuizTypeValues;
    /** #217 출제 화면 현상금 */
    bounty: BountyValues;
    /** #217 수정 화면: 저장된 현상금(바꿀 수 없음). 현상금 문제가 아니면 null */
    savedBounty: DeepsBountyModel | null;
}

const emptyValues = (): QuizValues => ({
    title: '',
    description: '',
    hints: emptyHintValues(),
    deadline: '',
    solution: '',
    quiz: emptyTypeValues(),
    bounty: emptyBountyValues(),
    savedBounty: null,
});

async function failureMessage(res: Response, fallback: string) {
    const data = await res.json().catch(() => null);
    return typeof data?.message === 'string' && data.message
        ? data.message
        : fallback;
}

function Required() {
    return (
        <b className="text-primary-hover" aria-hidden="true">
            *
        </b>
    );
}

/** 이전 화면·문제로 돌아가기(문제 화면 상단 줄도 같이 쓴다) */
export function BackButton({
    label,
    onClick,
}: {
    label: string;
    onClick: () => void;
}) {
    return (
        <button
            type="button"
            onClick={onClick}
            className="-m-2 inline-flex items-center gap-1 p-2 text-xs font-bold text-foreground-muted hover:cursor-pointer hover:text-foreground"
        >
            <ArrowLeftIcon className="size-4" />
            {label}
        </button>
    );
}

/** 출제·수정 화면 틀: 이전 화면 → h1 → 본문 */
export function QuizPageFrame({
    backLabel,
    onBack,
    heading,
    children,
}: {
    backLabel: string;
    onBack: () => void;
    heading: string;
    children: React.ReactNode;
}) {
    return (
        <div className={PAGE_WRAP}>
            <div className="mb-5">
                <BackButton label={backLabel} onClick={onBack} />
            </div>
            <div className="mb-8 flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
                <h1 className="text-3xl font-black tracking-tight break-words text-foreground-strong md:text-[34px]">
                    {heading}
                </h1>
            </div>
            {children}
        </div>
    );
}

/** 폼 대신 보이는 빈 상태 상자 */
export function QuizEmptyState({
    message,
    action,
}: {
    message: string;
    action?: React.ReactNode;
}) {
    return (
        <div className={emptyClass}>
            <p className="font-bold text-foreground-muted">{message}</p>
            {action && <div className="mt-4">{action}</div>}
        </div>
    );
}

interface QuizFormProps {
    studyId: string;
    initial: QuizValues;
    /** 고를 수 있는 마감 날짜(한국 시간) */
    range: { min: string; max: string };
    /** 수정 화면: 채워져 있던 마감 날짜는 범위 밖이어도 그대로 보낼 수 있다(백엔드가 바꾸지 않음). */
    keepDeadline?: string;
    method: 'POST' | 'PATCH';
    url: string;
    submitLabel: string;
    fallbackError: string;
    /** 성공하면 응답 본문(읽지 못하면 null)과 함께 부른다. 버튼은 화면이 바뀔 때까지 꺼진 채로 둔다. */
    onSuccess: (data: unknown) => void;
}

function QuizForm({
    studyId,
    initial,
    range,
    keepDeadline,
    method,
    url,
    submitLabel,
    fallbackError,
    onSuccess,
}: QuizFormProps) {
    const ids = {
        title: useId(),
        titleCount: useId(),
        description: useId(),
        deadline: useId(),
        deadlineHelp: useId(),
        deadlineLabel: useId(),
        deadlineValue: useId(),
        solution: useId(),
        error: useId(),
    };

    const [title, setTitle] = useState(initial.title);
    const [description, setDescription] = useState(initial.description);
    const [hints, setHints] = useState(initial.hints);
    // 비운 산 힌트로 저장을 막았을 때 그 칸(-1이면 없음)
    const [hintInvalid, setHintInvalid] = useState(-1);
    const hintRefs = useRef(new Map<number, HTMLInputElement>());
    const [deadline, setDeadline] = useState(initial.deadline);
    const [solution, setSolution] = useState(initial.solution);
    const [quizType, setQuizType] = useState(initial.quiz);
    const [bounty, setBounty] = useState(initial.bounty);
    const savedBounty = initial.savedBounty;
    // #217 현상금을 걸 수 없는 유형을 고르면 끈다(다시 돌아와도 켜지지 않는다).
    const changeQuizType = (next: QuizTypeValues) => {
        setQuizType(next);
        if (!isBountyType(next.type))
            setBounty((prev) => (prev.on ? { ...prev, on: false } : prev));
    };
    const [submitting, setSubmitting] = useState(false);
    const submittingRef = useRef(false);
    const [error, setError] = useState('');

    const inRange = deadline >= range.min && deadline <= range.max;
    const deadlineValid =
        deadline !== '' &&
        (inRange || (keepDeadline !== undefined && deadline === keepDeadline));
    // 달력은 범위 밖 칸을 고를 수 없다. 범위 밖 값은 저장된 날짜가 바뀐 범위를 벗어난 경우뿐이다.
    const showDeadlineError = deadline !== '' && !deadlineValid;
    const [calendarOpen, setCalendarOpen] = useState(false);
    const deadlineButtonRef = useRef<HTMLButtonElement>(null);
    const closeCalendar = (refocus: boolean) => {
        setCalendarOpen(false);
        if (refocus) deadlineButtonRef.current?.focus();
    };
    const rangeError = `${formatMonthDayKo(range.min)}부터 ${formatMonthDayKo(range.max)}까지 선택할 수 있어요.`;
    const maxAttr =
        keepDeadline && keepDeadline > range.max ? keepDeadline : range.max;

    const canSubmit =
        title.trim().length > 0 &&
        hasEditorContent(description) &&
        deadlineValid &&
        hasEditorContent(solution) &&
        typeValuesComplete(quizType);

    const focusEditor = (labelId: string) => {
        document
            .querySelector<HTMLElement>(`[aria-labelledby="${labelId}"]`)
            ?.focus();
    };

    const submit = async (event: React.FormEvent) => {
        event.preventDefault();
        if (!canSubmit || submittingRef.current) return;
        // 누가 산 힌트는 비울 수 없다(#178 조건 27): 요청을 보내지 않고 그 칸으로 포커스
        const emptyBought = emptyBoughtIndex(hints);
        setHintInvalid(emptyBought);
        if (emptyBought >= 0) {
            const key = hints.drafts[emptyBought].key;
            hintRefs.current.get(key)?.focus();
            return;
        }
        submittingRef.current = true;
        setSubmitting(true);
        setError('');
        let succeeded = false;
        try {
            const res = await fetch(url, {
                method,
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    title: title.trim(),
                    description,
                    deadline,
                    ...hintBody(hints, method),
                    solution,
                    ...typeBody(quizType),
                    ...(method === 'POST' ? bountyBody(bounty, quizType.type) : {}),
                }),
            });
            if (res.status === 401) {
                triggerSessionExpired();
                return;
            }
            if (!res.ok) {
                setError(await failureMessage(res, fallbackError));
                return;
            }
            const data: unknown = await res.json().catch(() => null);
            succeeded = true;
            onSuccess(data);
        } catch {
            setError(fallbackError);
        } finally {
            if (!succeeded) {
                submittingRef.current = false;
                setSubmitting(false);
            }
        }
    };

    return (
        <form onSubmit={submit} noValidate className="space-y-5">
            <section className={cn(cardClass, 'p-6')}>
                <div className="grid gap-6">
                    <div>
                        <label htmlFor={ids.title} className={labelClass}>
                            문제 제목 <Required />
                        </label>
                        <input
                            id={ids.title}
                            value={title}
                            onChange={(event) =>
                                setTitle(event.target.value.slice(0, TITLE_MAX))
                            }
                            maxLength={TITLE_MAX}
                            required
                            aria-describedby={ids.titleCount}
                            placeholder="핵심이 잘 드러나는 제목을 입력하세요."
                            className={inputClass}
                        />
                        <small
                            id={ids.titleCount}
                            className={cn(
                                helpClass,
                                'text-right text-foreground-subtle',
                            )}
                        >
                            {title.length}/{TITLE_MAX}
                        </small>
                    </div>

                    <div>
                        <span
                            id={ids.description}
                            className={labelClass}
                            onClick={() => focusEditor(ids.description)}
                        >
                            문제 내용 <Required />
                        </span>
                        <MarkdownEditor
                            studyId={studyId}
                            labelledBy={ids.description}
                            required
                            placeholder="마크다운 문법을 사용할 수 있어요."
                            className="mt-2"
                            contentClassName="[&_.tiptap]:min-h-48"
                            initialContent={initial.description || undefined}
                            onChange={setDescription}
                        />
                    </div>

                    <QuizTypeFields
                        values={quizType}
                        onChange={changeQuizType}
                        lockedTypes={savedBounty ? ['SUBJECTIVE', 'CODE'] : undefined}
                    />

                    {method === 'POST' && (
                        <BountyFields
                            type={quizType.type}
                            values={bounty}
                            onChange={setBounty}
                        />
                    )}
                    {method === 'PATCH' && savedBounty && (
                        <BountyReadOnly
                            difficulty={savedBounty.difficulty}
                            prize={savedBounty.prize}
                        />
                    )}

                    <HintFields
                        values={hints}
                        onChange={(next) => {
                            setHints(next);
                            if (hintInvalid >= 0 && emptyBoughtIndex(next) < 0)
                                setHintInvalid(-1);
                        }}
                        invalidIndex={hintInvalid}
                        inputRefs={hintRefs}
                    />

                    <fieldset
                        onKeyDown={(event) => {
                            if (event.key === 'Escape' && calendarOpen) {
                                event.preventDefault();
                                closeCalendar(true);
                            }
                        }}
                    >
                        <legend id={ids.deadlineLabel} className={labelClass}>
                            마감 날짜 <Required />
                        </legend>
                        <button
                            ref={deadlineButtonRef}
                            id={ids.deadline}
                            type="button"
                            onClick={() => setCalendarOpen((open) => !open)}
                            aria-expanded={calendarOpen}
                            aria-labelledby={
                                deadline
                                    ? `${ids.deadlineLabel} ${ids.deadlineValue}`
                                    : ids.deadlineLabel
                            }
                            aria-describedby={ids.deadlineHelp}
                            className={cn(
                                inputClass,
                                'flex items-center justify-between gap-2 text-left hover:cursor-pointer',
                                showDeadlineError && 'border-error',
                            )}
                        >
                            <span
                                id={ids.deadlineValue}
                                className={
                                    deadline
                                        ? 'text-foreground-body'
                                        : 'text-foreground-placeholder'
                                }
                            >
                                {deadline
                                    ? formatDate(deadline)
                                    : '마감 날짜를 선택하세요.'}
                            </span>
                            <CalendarDaysIcon className="size-4 text-foreground-muted" />
                        </button>
                        {calendarOpen && (
                            <Calendar
                                mode="single"
                                size="sm"
                                value={deadline}
                                onSelect={setDeadline}
                                onClose={() => closeCalendar(true)}
                                minDate={
                                    keepDeadline && keepDeadline < range.min
                                        ? keepDeadline
                                        : range.min
                                }
                                maxDate={maxAttr}
                                initialMonth={deadline || range.min}
                            />
                        )}
                        <small
                            id={ids.deadlineHelp}
                            aria-live="polite"
                            className={cn(
                                helpClass,
                                showDeadlineError
                                    ? 'text-error'
                                    : 'text-foreground-muted',
                            )}
                        >
                            {showDeadlineError
                                ? rangeError
                                : '선택한 날짜의 자정(24:00)에 자동으로 마감됩니다.'}
                        </small>
                    </fieldset>

                    <div>
                        <span
                            id={ids.solution}
                            className={labelClass}
                            onClick={() => focusEditor(ids.solution)}
                        >
                            해설 <Required />
                        </span>
                        <MarkdownEditor
                            studyId={studyId}
                            labelledBy={ids.solution}
                            required
                            placeholder="마감 후 공개될 정답 풀이를 작성하세요."
                            className="mt-2"
                            contentClassName="[&_.tiptap]:min-h-28"
                            initialContent={initial.solution || undefined}
                            onChange={setSolution}
                        />
                    </div>
                </div>
            </section>

            {error && (
                <p id={ids.error} role="alert" className="text-xs text-error">
                    {error}
                </p>
            )}

            <button
                type="submit"
                disabled={!canSubmit || submitting}
                aria-describedby={error ? ids.error : undefined}
                className={cn(primaryButtonClass, 'w-full py-3')}
            >
                {submitLabel}
            </button>
        </form>
    );
}

/** 출제 화면에서 폼 대신 보일 이유 */
export type CreateBlock =
    | 'notMember'
    | 'beforeStart'
    | 'ended'
    | 'loadFailed'
    | null;

const CREATE_BLOCK_MESSAGE: Record<Exclude<CreateBlock, null>, string> = {
    notMember: '스터디 멤버만 문제를 출제할 수 있어요.',
    beforeStart: '스터디가 시작되면 문제를 출제할 수 있어요.',
    ended: '종료된 스터디에서는 문제를 출제할 수 없어요.',
    loadFailed: '스터디 정보를 불러오지 못했어요.',
};

/** 출제 화면 본문(서버가 스터디 상세를 먼저 읽어 block·endDate를 넘긴다) */
export function CreateQuizForm({
    studyId,
    block,
    studyEndDate,
    onBack,
    onRetry,
    onCreated,
}: {
    studyId: string;
    block: CreateBlock;
    studyEndDate?: string;
    onBack: () => void;
    onRetry: () => void;
    /** 출제 응답 본문(보상 coinReward가 들 수 있다, #176) */
    onCreated: (data: unknown) => void;
}) {
    const [initial] = useState(emptyValues);
    return (
        <QuizPageFrame backLabel="이전 화면" onBack={onBack} heading="문제 출제하기">
            {block ? (
                <QuizEmptyState
                    message={CREATE_BLOCK_MESSAGE[block]}
                    action={
                        block === 'loadFailed' && (
                            <button
                                type="button"
                                onClick={onRetry}
                                className={secondaryButtonClass}
                            >
                                다시 시도
                            </button>
                        )
                    }
                />
            ) : (
                <QuizForm
                    studyId={studyId}
                    initial={initial}
                    range={deadlineRange(studyEndDate)}
                    method="POST"
                    url={`/api/studies/${encodeURIComponent(studyId)}/deeps`}
                    submitLabel="문제 출제하기"
                    fallbackError={CREATE_FAILED}
                    onSuccess={onCreated}
                />
            )}
        </QuizPageFrame>
    );
}

type EditState =
    | { status: 'loading' }
    | { status: 'failed' }
    | { status: 'blocked'; message: string }
    | { status: 'ready'; values: QuizValues; studyEndDate?: string };

/** 수정할 수 없는 이유(백엔드 확인 순서: 출제자 → 마감 → 답변) */
function editBlockMessage(deeps: DeepsDetailModel): string | null {
    if (!deeps.isCreatedByMe) return '출제자만 문제를 수정할 수 있어요.';
    if (Date.now() >= new Date(deeps.expiredAt).getTime())
        return '마감된 문제는 수정할 수 없어요.';
    if (deeps.hasAnswers)
        return '한 명이라도 문제를 풀기 시작하면 문제를 수정할 수 없어요.';
    return null;
}

function EditSkeleton() {
    return (
        <div aria-busy="true" className={PAGE_WRAP}>
            <span className="sr-only">불러오는 중</span>
            <div className={cn(skeletonBlock, 'mb-5 h-4 w-28')} />
            <div className={cn(skeletonBlock, 'mb-8 h-9 w-52')} />
            <div className={cn(cardClass, 'grid gap-6 p-6')}>
                {['h-11', 'h-48', 'h-24', 'h-11', 'h-11', 'h-28'].map((height, i) => (
                    <div key={i}>
                        <div className={cn(skeletonBlock, 'h-4 w-20')} />
                        <div
                            className={cn(
                                skeletonBlock,
                                'mt-2 w-full rounded-xl',
                                height,
                            )}
                        />
                    </div>
                ))}
            </div>
            <div className={cn(skeletonBlock, 'mt-5 h-12 w-full rounded-xl')} />
        </div>
    );
}

/** 수정 화면: 문제 화면 주소 그대로. 열 때 최신 문제를 읽어 채운다. */
export function EditQuizForm({
    studyId,
    deepsId,
    onSaved,
    onCancel,
}: {
    studyId: string;
    deepsId: string;
    /** 저장에 성공하면 부른다(문제 화면으로 돌아가 다시 읽는다). */
    onSaved: () => void;
    /** "문제로 돌아가기"(저장하지 않음) */
    onCancel: () => void;
}) {
    const [state, setState] = useState<EditState>({ status: 'loading' });
    const [loadCount, setLoadCount] = useState(0);

    useEffect(() => {
        let stale = false;
        const isStale = () => stale;
        async function load() {
            const base = `/api/studies/${encodeURIComponent(studyId)}`;
            try {
                const [deepsRes, studyRes] = await Promise.all([
                    fetch(`${base}/deeps/${encodeURIComponent(deepsId)}`),
                    fetch(base),
                ]);
                if (isStale()) return;
                if (deepsRes.status === 401 || studyRes.status === 401) {
                    triggerSessionExpired();
                    return;
                }
                // 스터디 상세(마감 날짜 범위의 종료일)도 못 읽으면 문제 상세 실패와 같게 본다.
                if (!deepsRes.ok || !studyRes.ok) {
                    setState({ status: 'failed' });
                    return;
                }
                const deeps: DeepsDetailModel = await deepsRes.json();
                const study: StudyResponse = await studyRes.json();
                if (isStale()) return;
                const blocked = editBlockMessage(deeps);
                if (blocked) {
                    setState({ status: 'blocked', message: blocked });
                    return;
                }
                setState({
                    status: 'ready',
                    studyEndDate: study.endDate,
                    values: {
                        title: deeps.title,
                        description: deeps.description,
                        hints: hintValuesOf(deeps),
                        deadline: kstDate(new Date(deeps.expiredAt).getTime()),
                        solution: deeps.explanation ?? '',
                        quiz: typeValuesOf(deeps),
                        bounty: emptyBountyValues(),
                        savedBounty: parseBounty(deeps.bounty),
                    },
                });
            } catch {
                if (!isStale()) setState({ status: 'failed' });
            }
        }
        load();
        return () => {
            stale = true;
        };
    }, [studyId, deepsId, loadCount]);

    if (state.status === 'loading') return <EditSkeleton />;

    return (
        <QuizPageFrame
            backLabel={BACK_TO_QUIZ}
            onBack={onCancel}
            heading="문제 수정하기"
        >
            {state.status === 'failed' && (
                <QuizEmptyState
                    message="문제를 불러오지 못했어요."
                    action={
                        <button
                            type="button"
                            onClick={() => {
                                setState({ status: 'loading' });
                                setLoadCount((n) => n + 1);
                            }}
                            className={secondaryButtonClass}
                        >
                            다시 시도
                        </button>
                    }
                />
            )}
            {state.status === 'blocked' && (
                <QuizEmptyState message={state.message} />
            )}
            {state.status === 'ready' && (
                <QuizForm
                    studyId={studyId}
                    initial={state.values}
                    range={deadlineRange(state.studyEndDate)}
                    keepDeadline={state.values.deadline}
                    method="PATCH"
                    url={`/api/studies/${encodeURIComponent(studyId)}/deeps/${encodeURIComponent(deepsId)}`}
                    submitLabel="수정 내용 저장하기"
                    fallbackError={UPDATE_FAILED}
                    onSuccess={onSaved}
                />
            )}
        </QuizPageFrame>
    );
}
