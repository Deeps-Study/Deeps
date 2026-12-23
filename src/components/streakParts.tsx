'use client';

import { useEffect, useId } from 'react';
import cn from 'classnames';
import { cardClass } from '@/app/study/components/StudyQuizzes';
import { loadStreak, useStreak } from '@/utils/streakStore';
import { FlameIcon } from './icons';

/*
 * 연속 학습·배지 공용 조각(#203, docs/stage3-11-designer-answers.md).
 * 주황 토큰이 없어 원본 주황 대신 호박색 hint 토큰을 쓴다(불꽃 text-hint-strong).
 */

const skeletonBlock =
    'animate-pulse rounded-lg bg-surface-muted motion-reduce:animate-none';

/** 스터디 aside "연속 참여" 카드. 읽는 중 자리표시, 실패·404면 그리지 않는다(상태만, 버튼 없음) */
export function StreakAsideCard() {
    const streak = useStreak();
    const headingId = useId();

    useEffect(() => {
        void loadStreak();
    }, []);

    if (streak.status === 'loading') {
        return (
            <div aria-busy="true" className={cn(cardClass, 'h-[84px] p-5')}>
                <span className="sr-only">불러오는 중</span>
                <div className={cn(skeletonBlock, 'h-full w-full')} />
            </div>
        );
    }
    if (streak.status !== 'ready') return null;

    const { state, days } = streak.streak;
    const active = state === 'ACTIVE';
    return (
        <section
            aria-labelledby={headingId}
            className={cn(cardClass, 'flex items-center gap-4 p-5')}
        >
            <span
                aria-hidden="true"
                className={cn(
                    'grid size-12 shrink-0 place-items-center rounded-2xl',
                    active
                        ? 'bg-hint-subtle text-hint-strong'
                        : 'bg-surface-muted text-foreground-muted',
                )}
            >
                <FlameIcon className="size-6" />
            </span>
            <div className="min-w-0">
                <h3
                    id={headingId}
                    className="text-xs font-bold text-foreground-muted"
                >
                    연속 참여
                </h3>
                {state === 'ACTIVE' && (
                    <p className="mt-1 text-lg font-black break-keep text-foreground-strong">
                        {`${days}일 연속 참여`}
                    </p>
                )}
                {state === 'RECOVERABLE' && (
                    <p className="mt-1 text-lg font-black break-keep text-foreground-strong">
                        복구 대기 중
                    </p>
                )}
                {state === 'NONE' && (
                    <>
                        <p className="mt-1 text-base font-black break-keep text-foreground-strong">
                            연속 참여가 없어요
                        </p>
                        <p className="mt-1 text-xs text-foreground-muted">
                            문제를 풀거나 내면 시작돼요.
                        </p>
                    </>
                )}
            </div>
        </section>
    );
}
