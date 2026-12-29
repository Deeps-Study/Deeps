'use client';

import { useId, useState } from 'react';
import cn from 'classnames';
import { cardClass } from '@/app/study/components/StudyQuizzes';
import {
    formatCoins,
    nextLevel,
    useQuests,
    type QuestLevel,
    type QuestProgress,
    type QuestsModel,
} from '@/utils/coinStore';
import { CheckIcon, CircleHelpIcon, CoinsIcon } from './icons';

/*
 * 코인 배지·월간 퀘스트 카드·사이드바 퀘스트 안내(#176, docs/stage3-4-design.md 0·1·3·4·10절).
 * 대비 보정(설명 글·N/5회·남은 점 숫자·도움말 아이콘)은 디자인 안 8절 값이다.
 */

const skeletonBlock =
    'animate-pulse rounded-lg bg-surface-muted motion-reduce:animate-none';

/** 보유 코인 배지(원본 coin-badge). 헤더는 sm, 마이페이지 프로필 카드는 lg */
export function CoinBadge({
    balance,
    size = 'sm',
    guideTarget,
}: {
    balance: number;
    size?: 'sm' | 'lg';
    /** 초기 안내(#223)가 짚는 표시(data-guide-target) */
    guideTarget?: string;
}) {
    return (
        <span
            data-guide-target={guideTarget}
            className={cn(
                'inline-flex shrink-0 items-center gap-1 rounded-full bg-coin-subtle text-xs font-extrabold whitespace-nowrap tabular-nums text-coin-strong',
                size === 'lg' ? 'px-3 py-2' : 'px-2 py-1',
            )}
        >
            <CoinsIcon className={size === 'lg' ? 'size-4' : 'size-3.5'} />
            {`${formatCoins(balance)} 코인`}
        </span>
    );
}

/** 막대 채움(%): 단계 점이 양 끝·사이에 고르게 놓이므로 단계 사이를 나눠 채운다 */
function fillPercent(levels: QuestLevel[], count: number) {
    if (levels.length < 2) return count >= (levels[0]?.count ?? 0) ? 100 : 0;
    if (count <= levels[0].count) return 0;
    const last = levels.length - 1;
    if (count >= levels[last].count) return 100;
    const i = levels.findIndex(
        (l, index) => index < last && count < levels[index + 1].count && count >= l.count,
    );
    const from = levels[i].count;
    const to = levels[i + 1].count;
    return ((i + (count - from) / (to - from)) / last) * 100;
}

/** 단계 점: 마우스·키보드 포커스로 안내가 보이고, Esc로 숨는다 */
function LevelDot({
    level,
    got,
    align,
}: {
    level: QuestLevel;
    got: boolean;
    align: 'start' | 'center' | 'end';
}) {
    const [dismissed, setDismissed] = useState(false);
    const tip = `${level.count}회 달성 · ${level.amount}코인 지급`;
    return (
        <span
            tabIndex={0}
            role="img"
            aria-label={`${tip}, ${got ? '받음' : '아직 받지 않음'}`}
            onKeyDown={(event) => {
                if (event.key === 'Escape') setDismissed(true);
            }}
            onBlur={() => setDismissed(false)}
            onMouseEnter={() => setDismissed(false)}
            className={cn(
                'group relative grid size-5 place-items-center rounded-full border-2 bg-surface text-[10px] font-black focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary-strong',
                got
                    ? 'border-primary-strong text-primary-strong'
                    : 'border-border text-foreground-muted',
            )}
        >
            {got ? <CheckIcon className="size-3" /> : level.count}
            <span
                aria-hidden="true"
                className={cn(
                    'absolute bottom-full z-20 pb-[7px]',
                    align === 'start' && 'left-0',
                    align === 'center' && 'left-1/2 -translate-x-1/2',
                    align === 'end' && 'right-0',
                    dismissed
                        ? 'hidden'
                        : 'hidden group-hover:block group-focus-visible:block',
                )}
            >
                <span className="block rounded-lg bg-inverse px-2.5 py-1.5 text-[10px] font-bold whitespace-nowrap text-surface shadow-lg">
                    {tip}
                </span>
            </span>
        </span>
    );
}

function QuestRow({
    label,
    levels,
    progress,
}: {
    label: string;
    levels: QuestLevel[];
    progress: QuestProgress;
}) {
    const labelId = useId();
    const max = levels[levels.length - 1].count;
    const shown = Math.min(progress.count, max);
    return (
        <div role="group" aria-labelledby={labelId}>
            <div className="mb-2 flex justify-between text-xs">
                <b id={labelId} className="font-bold text-foreground-body">
                    {label}
                </b>
                <span className="font-bold text-primary-strong">
                    <span aria-hidden="true">{`${shown}/${max}회`}</span>
                    <span className="sr-only">{`${max}회 중 ${shown}회`}</span>
                </span>
            </div>
            <div className="relative flex items-center justify-between">
                <div
                    aria-hidden="true"
                    className="absolute inset-x-2.5 h-1 rounded-full bg-surface-muted"
                >
                    <div
                        className="h-full rounded-full bg-primary-strong"
                        style={{ width: `${fillPercent(levels, progress.count)}%` }}
                    />
                </div>
                {levels.map((level, index) => (
                    <LevelDot
                        key={level.count}
                        level={level}
                        got={progress.rewardedLevels.includes(level.count)}
                        align={
                            index === 0
                                ? 'start'
                                : index === levels.length - 1
                                  ? 'end'
                                  : 'center'
                        }
                    />
                ))}
            </div>
        </div>
    );
}

const HELP_TEXT =
    '문제 출제와 문제 풀기를 이번 달에 각각 1·3·5회 채우면 1·3·5코인을 받아요. 출제·답변 보상과 따로 받아요. 답변 수정은 세지 않아요. 매월 1일 00:00(한국 시간)에 다시 시작해요.';

function QuestCard({ quests }: { quests: QuestsModel }) {
    const headingId = useId();
    const helpId = useId();
    const [open, setOpen] = useState(false);
    return (
        <section
            aria-labelledby={headingId}
            className={cn(cardClass, '@container p-5')}
        >
            <div className="flex items-center justify-between gap-2">
                <h3 id={headingId} className="font-black text-foreground-body">
                    월간 퀘스트
                </h3>
                <button
                    type="button"
                    aria-expanded={open}
                    aria-controls={helpId}
                    aria-label="월간 퀘스트 도움말"
                    onClick={() => setOpen((value) => !value)}
                    className="-m-1 grid size-6 shrink-0 place-items-center rounded-full text-foreground-muted transition hover:cursor-pointer hover:text-foreground"
                >
                    <CircleHelpIcon className="size-4" />
                </button>
            </div>
            <p className="mt-1 text-[11px] text-foreground-muted">
                매월 1일 00:00 초기화
            </p>
            <div
                id={helpId}
                hidden={!open}
                className="mt-3 rounded-xl bg-canvas p-3 text-xs leading-5 break-keep text-foreground-secondary"
            >
                {HELP_TEXT}
            </div>
            <div className="mt-5 grid gap-5 @md:grid-cols-2 @md:gap-8">
                <QuestRow
                    label="문제 출제"
                    levels={quests.levels}
                    progress={quests.create}
                />
                <QuestRow
                    label="문제 풀기"
                    levels={quests.levels}
                    progress={quests.solve}
                />
            </div>
        </section>
    );
}

function QuestCardSkeleton() {
    return (
        <div aria-busy="true" className={cn(cardClass, 'p-5')}>
            <span className="sr-only">불러오는 중</span>
            <div className={cn(skeletonBlock, 'h-5 w-24')} />
            <div className={cn(skeletonBlock, 'mt-2 h-3 w-28')} />
            <div className={cn(skeletonBlock, 'mt-5 h-3 w-full')} />
            <div className={cn(skeletonBlock, 'mt-3 h-5 w-full')} />
            <div className={cn(skeletonBlock, 'mt-5 h-3 w-full')} />
            <div className={cn(skeletonBlock, 'mt-3 h-5 w-full')} />
        </div>
    );
}

/** 스터디·마이페이지 aside의 "월간 퀘스트" 카드. 읽는 중 Skeleton, 실패·없음이면 그리지 않는다 */
export function MonthlyQuestCard() {
    const quests = useQuests();
    if (quests.status === 'loading') return <QuestCardSkeleton />;
    if (quests.status === 'error') return null;
    return <QuestCard quests={quests.quests} />;
}

/** 펼친 사이드바 바닥의 퀘스트 안내("문제 풀기" 다음 단계 기준). 읽는 중·실패면 그리지 않는다 */
export function QuestSidebarNote() {
    const titleId = useId();
    const quests = useQuests();
    if (quests.status !== 'ready') return null;
    const { levels, solve } = quests.quests;
    const next = nextLevel(levels, solve.count);
    // 막대(#215, 설계 1-2·1-5절): 목표는 다음 단계 횟수, 모두 채웠으면 마지막 단계 횟수. 채움 = 현재/목표.
    const target = next
        ? next.count
        : Math.max(...levels.map((l) => l.count), 1);
    const now = Math.max(0, Math.min(solve.count, target));
    const pct = (now / target) * 100;
    return (
        <div className="mt-auto rounded-xl bg-coin-subtle p-3">
            <p
                id={titleId}
                className="flex items-center gap-1.5 text-[11px] font-extrabold text-coin-strong"
            >
                <CoinsIcon className="size-3.5" />
                이번 달 퀘스트
            </p>
            <div
                role="progressbar"
                aria-labelledby={titleId}
                aria-valuemin={0}
                aria-valuemax={target}
                aria-valuenow={now}
                aria-valuetext={`문제 풀기 ${target}회 중 ${now}회`}
                className="mt-2 h-1.5 overflow-hidden rounded-full bg-surface"
            >
                <div
                    className="h-full rounded-full bg-primary-strong transition-[width] motion-reduce:transition-none"
                    style={{ width: `${pct}%` }}
                />
            </div>
            <p className="mt-2 text-xs leading-5 font-bold break-keep text-coin-ink">
                {next ? (
                    <>
                        문제 {next.count - solve.count}개만 더 풀면
                        <br />
                        <b className="font-black">{next.amount}코인</b>을 받을
                        수 있어요.
                    </>
                ) : (
                    '이번 달 풀기 퀘스트를 모두 채웠어요.'
                )}
            </p>
        </div>
    );
}
