'use client';

import { useId, useState } from 'react';
import Link from 'next/link';
import cn from 'classnames';
import { NicknameText } from '@/components/NicknameText';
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
    SkullIcon,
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

/** #217 목록 행이 현상금 문제인지(옛 백엔드·null이면 아님) */
const isBountyRow = (quiz: DeepsItemResponse) =>
    !!quiz.bounty && typeof quiz.bounty === 'object';

/** 행 아이콘. 현상금 문제(#217)는 칸 색은 그대로 두고 글리프만 Skull */
function RowIcon({ state, bounty }: { state: RowState; bounty: boolean }) {
    return (
        <span
            aria-hidden="true"
            className={cn(
                'grid size-9 place-items-center rounded-xl border',
                // 내가 출제한 문제(#215, 설계 2-2절): 기본 버튼과 같은 primary / on-primary 짝
                state === 'mine'
                    ? 'border-primary bg-primary text-on-primary'
                    : state === 'submitted'
                    ? 'border-primary-border bg-primary-subtle text-primary-hover'
                    : state === 'incorrect'
                      ? 'border-border bg-surface text-foreground-subtle'
                      : 'border-border bg-surface text-border-strong',
            )}
        >
            {bounty ? (
                <SkullIcon className="size-4" />
            ) : (
                <>
                    {state === 'submitted' && <CheckIcon className="size-4" />}
                    {state === 'incorrect' && <XIcon className="size-4" />}
                    {state === 'mine' && <PencilLineIcon className="size-4" />}
                </>
            )}
        </span>
    );
}

/**
 * 행 메타 "출제자 {닉네임}"(내 문제는 "내가 출제한 문제"). 긴 닉네임은 한 줄 말줄임.
 * 현상금 문제(#217)는 끝에 " · 코인 현상금"을 붙이고, 닉네임만 줄어든다.
 */
function QuizMeta({ quiz }: { quiz: DeepsItemResponse }) {
    const bounty = isBountyRow(quiz);
    const lead = quiz.isCreator ? (
        '내가 출제한 문제'
    ) : (
        <>
            출제자{' '}
            {quiz.creator?.nickname ? (
                <NicknameText
                    nickname={quiz.creator.nickname}
                    color={quiz.creator.nicknameColor}
                />
            ) : (
                '탈퇴한 사용자'
            )}
        </>
    );
    const tone = quiz.isCreator
        ? 'font-bold text-primary-strong'
        : 'text-foreground-muted';
    if (!bounty)
        return <p className={cn('mt-1 truncate text-xs', tone)}>{lead}</p>;
    return (
        <p className={cn('mt-1 flex min-w-0 text-xs', tone)}>
            <span className="min-w-0 truncate">{lead}</span>
            <span className="shrink-0 whitespace-pre">{' · 코인 현상금'}</span>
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
    const mine = quiz.isCreator;
    return (
        <li>
            <Link
                href={`/study/${studyId}/quiz/${quiz.id}`}
                className={cn(
                    'group grid grid-cols-[36px_minmax(0,1fr)] gap-x-3 gap-y-2 p-5 transition sm:grid-cols-[36px_minmax(0,1fr)_110px_76px_16px] sm:items-center sm:gap-3',
                    // 내가 출제한 문제(#215): 테마와 무관한 중립 바탕. 왼쪽 세로 테두리는 넣지 않는다(PM)
                    mine
                        ? 'bg-canvas hover:bg-surface-muted'
                        : 'hover:bg-primary-subtle/30',
                )}
            >
                <RowIcon
                    state={rowState(quiz, past)}
                    bounty={isBountyRow(quiz)}
                />
                <div className="min-w-0">
                    <div className="flex min-w-0 items-start gap-2 sm:items-center">
                        <h3 className="line-clamp-2 text-sm font-extrabold text-foreground group-hover:text-primary-strong sm:line-clamp-1">
                            {quiz.title}
                        </h3>
                        {mine && (
                            <span className="shrink-0 rounded-md bg-primary-strong px-1.5 py-0.5 text-[10px] leading-4 font-black text-surface">
                                내가 출제
                            </span>
                        )}
                        <TypeTag
                            type={deepsTypeOf(quiz.type)}
                            className="shrink-0"
                        />
                    </div>
                    <QuizMeta quiz={quiz} />
                </div>
                {/* 640px 미만은 시간·배지를 한 줄로 묶고, 이상은 sm:contents로 풀려 grid 셋째·넷째 열이 된다 */}
                <div className="col-start-2 flex flex-wrap items-center gap-x-3 gap-y-1 sm:contents">
                    {when}
                    {badge}
                </div>
                <ChevronRightIcon
                    className={cn(
                        'hidden size-4 sm:block',
                        mine ? 'text-primary-strong' : 'text-border-strong',
                    )}
                />
            </Link>
        </li>
    );
}

// 넓은 폭에서는 76px 열을 채워 배지 폭이 모두 같다(Figma .status, #158 8단계 C12).
const rowBadgeClass = 'justify-self-start sm:w-full sm:justify-center';

/** 내 문제 상태 칸: "제출 N명"(#215). 옛 응답처럼 제출 수가 숫자가 아니면 "내가 낸 문제" */
function MineBadge({ quiz }: { quiz: DeepsItemResponse }) {
    const count: unknown = quiz.submittedCount;
    return (
        <StatusBadge tone="success" className={rowBadgeClass}>
            {typeof count === 'number' && Number.isFinite(count)
                ? `제출 ${count}명`
                : '내가 낸 문제'}
        </StatusBadge>
    );
}

function OngoingBadge({ quiz }: { quiz: DeepsItemResponse }) {
    if (quiz.isCreator) return <MineBadge quiz={quiz} />;
    if (quiz.isSubmitted)
        return (
            <StatusBadge tone="success" className={rowBadgeClass}>
                제출 완료
            </StatusBadge>
        );
    return <StatusBadge className={rowBadgeClass}>미제출</StatusBadge>;
}

function PastBadge({ quiz }: { quiz: DeepsItemResponse }) {
    if (quiz.isCreator) return <MineBadge quiz={quiz} />;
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
                        'shrink-0 shadow-[0_5px_7px_var(--color-primary-glow)]!',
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
