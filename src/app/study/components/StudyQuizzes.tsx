'use client';

import { useId, useState } from 'react';
import Link from 'next/link';
import cn from 'classnames';
import type { DeepsItemResponse } from '@/types/deeps';
import type { StudyResponse } from '@/types/study';
import {
    CalendarDaysIcon,
    CheckIcon,
    ChevronDownIcon,
    ChevronRightIcon,
    Clock3Icon,
    PencilLineIcon,
    PlusIcon,
    XIcon,
} from '@/components/icons';
import {
    ResultBadge,
    StatusBadge,
    TypeTag,
    deepsTypeOf,
    primaryButtonClass,
    resultOf,
} from '@/components/studyParts';
import {
    expiresAt,
    formatMonthDay,
    formatRemaining,
    isOngoing,
    monthKey,
    monthLabel,
    remainingLabel,
} from './quizTime';

/* 스터디 개요·문제 탭의 제출 현황 배너와 문제 목록(진행 중·지난 문제). */

export const cardClass =
    'rounded-2xl border border-border/80 bg-surface shadow-[0_1px_2px_rgb(15_23_42/0.02)]';

const emptyClass =
    'rounded-2xl border border-dashed border-border p-8 text-center text-base font-bold text-foreground-muted';

type RowState = 'mine' | 'submitted' | 'unsubmitted' | 'incorrect';

/** 행 아이콘 상태. 지난 문제는 결과(#170)가 오답이면 흐린 엑스 */
const rowState = (quiz: DeepsItemResponse, past: boolean): RowState => {
    if (quiz.isCreator) return 'mine';
    if (past && resultOf(quiz.myResult) === 'INCORRECT') return 'incorrect';
    return quiz.isSubmitted || (past && resultOf(quiz.myResult))
        ? 'submitted'
        : 'unsubmitted';
};

function RowIcon({ state }: { state: RowState }) {
    const strong = state === 'submitted' || state === 'mine';
    return (
        <span
            aria-hidden="true"
            className={cn(
                'grid size-9 place-items-center rounded-xl border',
                strong
                    ? 'border-primary-border bg-primary-subtle text-primary-hover'
                    : state === 'incorrect'
                      ? 'border-border bg-surface text-foreground-subtle'
                      : 'border-border bg-surface text-border-strong',
            )}
        >
            {state === 'submitted' && <CheckIcon className="size-4" />}
            {state === 'incorrect' && <XIcon className="size-4" />}
            {state === 'mine' && <PencilLineIcon className="size-4" />}
        </span>
    );
}

/**
 * 행 메타 "출제자 {닉네임}". 지난 문제 행은 백엔드가 수치를 주면 "· 추천 N · 댓글 N"을 붙인다(#180).
 * 덩어리 사이에서만 줄을 바꾸고 닉네임만 말줄임한다. "·"는 보조기기에서 숨기고 쉼표로 읽힌다.
 */
function QuizMeta({ quiz, past }: { quiz: DeepsItemResponse; past: boolean }) {
    const who = `출제자 ${quiz.creator?.nickname ?? '탈퇴한 사용자'}`;
    const { recommendCount, commentCount } = quiz;
    const counts =
        past &&
        Number.isFinite(recommendCount) &&
        Number.isFinite(commentCount);
    if (!counts) {
        return <p className="mt-1 text-xs text-foreground-muted">{who}</p>;
    }
    const chunk = (text: string) => (
        <span className="whitespace-nowrap">
            <span aria-hidden="true">· </span>
            <span className="sr-only">, </span>
            {text}
        </span>
    );
    return (
        <p className="mt-1 flex min-w-0 flex-wrap gap-x-1 text-xs text-foreground-muted">
            <span className="min-w-0 truncate">{who}</span>
            {chunk(`추천 ${recommendCount}`)}
            {chunk(`댓글 ${commentCount}`)}
        </p>
    );
}

function QuizRow({
    studyId,
    quiz,
    when,
    badge,
    past = false,
}: {
    studyId: string;
    quiz: DeepsItemResponse;
    when: React.ReactNode;
    badge: React.ReactNode;
    /** 지난 문제 행(결과 아이콘) */
    past?: boolean;
}) {
    return (
        <li>
            <Link
                href={`/study/${studyId}/quiz/${quiz.id}`}
                className="group grid gap-3 p-5 transition hover:bg-primary-subtle/30 sm:grid-cols-[36px_minmax(0,1fr)_110px_76px_16px] sm:items-center"
            >
                <RowIcon state={rowState(quiz, past)} />
                <div className="min-w-0">
                    <div className="flex min-w-0 items-center gap-2">
                        <h3 className="truncate text-sm font-extrabold text-foreground group-hover:text-primary-strong">
                            {quiz.title}
                        </h3>
                        <TypeTag
                            type={deepsTypeOf(quiz.type)}
                            className="shrink-0"
                        />
                    </div>
                    <QuizMeta quiz={quiz} past={past} />
                </div>
                {when}
                {badge}
                <ChevronRightIcon className="hidden size-4 text-border-strong sm:block" />
            </Link>
        </li>
    );
}

// 넓은 폭에서는 76px 열을 채워 배지 폭이 모두 같다(Figma .status, #158 8단계 C12).
const rowBadgeClass = 'justify-self-start sm:w-full sm:justify-center';

function OngoingBadge({ quiz }: { quiz: DeepsItemResponse }) {
    if (quiz.isCreator)
        return (
            <StatusBadge tone="success" className={rowBadgeClass}>
                내가 낸 문제
            </StatusBadge>
        );
    if (quiz.isSubmitted)
        return (
            <StatusBadge tone="success" className={rowBadgeClass}>
                제출 완료
            </StatusBadge>
        );
    return <StatusBadge className={rowBadgeClass}>미제출</StatusBadge>;
}

function PastBadge({ quiz }: { quiz: DeepsItemResponse }) {
    if (quiz.isCreator)
        return (
            <StatusBadge tone="success" className={rowBadgeClass}>
                내가 낸 문제
            </StatusBadge>
        );
    // 결과 필드(#170)가 있으면 정답·오답·채점 대기, 없으면 지금처럼 제출함
    const result = resultOf(quiz.myResult);
    if (result) return <ResultBadge result={result} className={rowBadgeClass} />;
    if (quiz.isSubmitted)
        return (
            <StatusBadge tone="success" className={rowBadgeClass}>
                제출함
            </StatusBadge>
        );
    return <StatusBadge className={rowBadgeClass}>미풀이</StatusBadge>;
}

const metaClass =
    'flex items-center gap-1 text-xs font-bold text-foreground-muted';

/** 진행 중 문제(마감 전), 마감이 가까운 순 */
export function ongoingQuizzes(quizzes: DeepsItemResponse[], now: number) {
    return quizzes
        .filter((quiz) => isOngoing(quiz, now))
        .sort((a, b) => expiresAt(a) - expiresAt(b));
}

export function OngoingQuizzes({
    studyId,
    quizzes,
    now,
}: {
    studyId: string;
    quizzes: DeepsItemResponse[];
    now: number | null;
}) {
    const headingId = useId();
    const list = now === null ? [] : ongoingQuizzes(quizzes, now);

    return (
        <section aria-labelledby={headingId} className={cn(cardClass, 'overflow-hidden')}>
            <div className="p-5">
                <h2 id={headingId} className="text-lg font-black text-foreground-body">
                    진행 중인 문제
                </h2>
                <p className="mt-1 text-xs text-foreground-muted">
                    마감 전까지 답변을 제출하거나 수정할 수 있어요.
                </p>
            </div>
            {now === null ? null : list.length === 0 ? (
                <div className="px-5 pb-5">
                    <p className={emptyClass}>진행 중인 문제가 없어요.</p>
                </div>
            ) : (
                <ul className="divide-y divide-surface-muted">
                    {list.map((quiz) => {
                        const left = expiresAt(quiz) - now;
                        return (
                            <QuizRow
                                key={quiz.id}
                                studyId={studyId}
                                quiz={quiz}
                                when={
                                    <span className={metaClass}>
                                        <Clock3Icon className="size-3.5" />
                                        <time
                                            dateTime={quiz.expiredAt}
                                            aria-label={remainingLabel(left)}
                                            className="tabular-nums"
                                        >
                                            {formatRemaining(left)}
                                        </time>
                                    </span>
                                }
                                badge={<OngoingBadge quiz={quiz} />}
                            />
                        );
                    })}
                </ul>
            )}
        </section>
    );
}

/** 월 선택 항목: 이번 달, 스터디 기간의 달, 지난 문제가 있는 달(최근 달이 위) */
function monthOptions(
    study: Pick<StudyResponse, 'startDate' | 'endDate'>,
    past: DeepsItemResponse[],
    now: number,
) {
    const keys = new Set<string>([monthKey(now)]);
    past.forEach((quiz) => keys.add(monthKey(expiresAt(quiz))));
    const nowKey = monthKey(now);
    const endKey = study.endDate.slice(0, 7);
    const last = endKey < nowKey ? endKey : nowKey;
    let [y, m] = study.startDate.slice(0, 7).split('-').map(Number);
    for (let guard = 0; guard < 240 && y > 0; guard++) {
        const key = `${y}-${String(m).padStart(2, '0')}`;
        if (key > last) break;
        keys.add(key);
        m += 1;
        if (m > 12) {
            m = 1;
            y += 1;
        }
    }
    return [...keys].sort().reverse();
}

export function PastQuizzes({
    studyId,
    study,
    quizzes,
    now,
}: {
    studyId: string;
    study: Pick<StudyResponse, 'startDate' | 'endDate'>;
    quizzes: DeepsItemResponse[];
    now: number | null;
}) {
    const headingId = useId();
    const selectId = useId();
    // 고르지 않았으면 이번 달
    const [picked, setPicked] = useState<string | null>(null);

    const past =
        now === null
            ? []
            : quizzes
                  .filter((quiz) => !isOngoing(quiz, now))
                  .sort((a, b) => expiresAt(b) - expiresAt(a));
    const month = picked ?? (now === null ? null : monthKey(now));
    const options = now === null ? [] : monthOptions(study, past, now);
    const list = past.filter((quiz) => monthKey(expiresAt(quiz)) === month);

    return (
        <section aria-labelledby={headingId} className={cn(cardClass, 'overflow-hidden')}>
            <div className="flex items-center justify-between gap-4 border-b border-surface-muted p-5">
                <div className="min-w-0">
                    <h2 id={headingId} className="text-lg font-black text-foreground-body">
                        지난 문제
                    </h2>
                    {month && (
                        <p className="mt-1 text-xs text-foreground-subtle">
                            {`마감된 문제와 풀이 기록을 확인하세요 · ${monthLabel(month)}`}
                        </p>
                    )}
                </div>
                {month && (
                    <div className="relative shrink-0">
                        <select
                            id={selectId}
                            aria-label="월 선택"
                            value={month}
                            onChange={(event) => setPicked(event.target.value)}
                            className="h-9 appearance-none rounded-xl border border-border bg-surface py-1 pr-8 pl-3 text-xs font-bold text-foreground-secondary hover:cursor-pointer hover:border-border-strong"
                        >
                            {options.map((key) => (
                                <option key={key} value={key}>
                                    {monthLabel(key)}
                                </option>
                            ))}
                        </select>
                        <ChevronDownIcon className="pointer-events-none absolute top-1/2 right-2.5 size-4 -translate-y-1/2 text-foreground-subtle" />
                    </div>
                )}
            </div>
            {now === null ? null : list.length === 0 ? (
                <div className="p-5">
                    <p className={emptyClass}>이 달에 마감된 문제가 없어요.</p>
                </div>
            ) : (
                <ul className="divide-y divide-surface-muted">
                    {list.map((quiz) => (
                        <QuizRow
                            key={quiz.id}
                            studyId={studyId}
                            quiz={quiz}
                            when={
                                <span className={metaClass}>
                                    <CalendarDaysIcon className="size-3.5" />
                                    <time dateTime={quiz.expiredAt}>
                                        {formatMonthDay(expiresAt(quiz))}
                                    </time>
                                </span>
                            }
                            badge={<PastBadge quiz={quiz} />}
                            past
                        />
                    ))}
                </ul>
            )}
        </section>
    );
}

const NOT_IN_PROGRESS: Record<'BEFORE_START' | 'ENDED', string> = {
    BEFORE_START: '스터디가 시작되면 문제를 출제할 수 있어요.',
    ENDED: '종료된 스터디에서는 문제를 출제할 수 없어요.',
};

/** 개요 제출 현황 배너. 진행 중·내가 내지 않음·미제출 문제 수를 센다. */
export function SubmissionBanner({
    studyId,
    status,
    quizzes,
    now,
}: {
    studyId: string;
    status: StudyResponse['status'];
    quizzes: DeepsItemResponse[];
    now: number | null;
}) {
    const left =
        now === null
            ? null
            : ongoingQuizzes(quizzes, now).filter(
                  (quiz) => !quiz.isCreator && !quiz.isSubmitted,
              ).length;
    const inProgress = status === 'IN_PROGRESS';
    const reasonId = useId();

    return (
        <div className="flex flex-col items-start justify-between gap-5 rounded-2xl border border-primary-border bg-primary-subtle p-5 sm:flex-row sm:items-center">
            <div className="min-w-0">
                {left !== null && (
                    <h3 className="text-base leading-6 font-black text-foreground-strong">
                        {left > 0
                            ? `아직 제출하지 않은 문제가 ${left}개 있어요`
                            : '모든 문제를 풀었어요.'}
                    </h3>
                )}
                {!inProgress ? (
                    <p id={reasonId} className="pt-1 text-xs leading-4 text-primary-strong">
                        {NOT_IN_PROGRESS[status]}
                    </p>
                ) : (
                    left !== null &&
                    left > 0 && (
                        <p className="pt-1 text-xs leading-4 text-primary-strong">
                            마감 전에 답변을 제출하고 연속 참여를 이어가세요.
                        </p>
                    )
                )}
            </div>
            {inProgress ? (
                <Link
                    href={`/study/${studyId}/create-quiz`}
                    // 배너 버튼만 Figma 원본 그림자(#158 8단계 ST2). 공용 버튼 그림자를 덮는다.
                    className={cn(
                        primaryButtonClass,
                        'shrink-0 shadow-[0_5px_7px_rgb(16_185_129/0.2)]!',
                    )}
                >
                    <PlusIcon className="size-4" />
                    문제 출제하기
                </Link>
            ) : (
                <button
                    type="button"
                    disabled
                    aria-describedby={reasonId}
                    className={cn(primaryButtonClass, 'shrink-0')}
                >
                    <PlusIcon className="size-4" />
                    문제 출제하기
                </button>
            )}
        </div>
    );
}
