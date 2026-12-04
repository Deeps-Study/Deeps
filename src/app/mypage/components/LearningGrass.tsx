'use client';

import { useId, useRef, useState } from 'react';
import cn from 'classnames';
import { cardClass } from '@/app/study/components/StudyQuizzes';
import type { ActivityDay } from '@/types/user';

/*
 * 학습 잔디(#158 7단계, 결정 2026-12-03 질문 2 A).
 * - 84칸 = 6줄 × 14칸, 위 줄 왼쪽부터. 첫 칸 83일 전, 마지막 칸 오늘(백엔드가 준 순서·날짜 그대로).
 * - 0회·1회·2회·3회 이상 4단계 색(grass-0~3).
 * - 화면 읽기 도구에는 role="img" 하나("최근 12주 활동 N회")로 읽힌다. 칸은 Tab 대상이 아니고,
 *   마우스를 올리면 그린 툴팁("M월 D일 · 활동 N회")을 보인다.
 */

export const GRASS_DAYS = 84;
const COLUMNS = 14;
const LEVEL_CLASS = ['bg-grass-0', 'bg-grass-1', 'bg-grass-2', 'bg-grass-3'];

/** 'YYYY-MM-DD' → 'M월 D일'(브라우저 시간대와 상관없이 받은 날짜 그대로) */
function formatDay(date: string) {
    const [, m, d] = date.split('-');
    return `${Number(m)}월 ${Number(d)}일`;
}

interface Tip {
    index: number;
    top: number;
    /** 칸이 왼쪽 절반이면 툴팁 왼쪽 끝을 칸 왼쪽에, 아니면 오른쪽 끝을 칸 오른쪽에 맞춘다(Card 밖으로 넘치지 않게). */
    left?: number;
    right?: number;
}

export function LearningGrass({ days }: { days: ActivityDay[] }) {
    const headingId = useId();
    const cardRef = useRef<HTMLElement>(null);
    const [tip, setTip] = useState<Tip | null>(null);
    const total = days.reduce((sum, day) => sum + day.count, 0);

    const rows: ActivityDay[][] = [];
    for (let i = 0; i < days.length; i += COLUMNS) {
        rows.push(days.slice(i, i + COLUMNS));
    }

    const showTip = (index: number, cell: HTMLElement) => {
        const card = cardRef.current?.getBoundingClientRect();
        if (!card) return;
        const r = cell.getBoundingClientRect();
        const top = r.top - card.top - 6;
        setTip(
            r.left + r.width / 2 < card.left + card.width / 2
                ? { index, top, left: r.left - card.left }
                : { index, top, right: card.right - r.right },
        );
    };

    const tipDay = tip ? days[tip.index] : null;

    return (
        <section
            ref={cardRef}
            aria-labelledby={headingId}
            className={cn(cardClass, 'relative p-5')}
        >
            <div className="mb-4 flex items-center justify-between gap-3">
                <div>
                    <h3 id={headingId} className="font-black text-foreground-body">
                        학습 잔디
                    </h3>
                    <p className="mt-1 text-xs text-foreground-subtle">
                        최근 12주 동안의 활동 빈도예요.
                    </p>
                </div>
                <span className="shrink-0 text-xs font-bold text-primary-strong">
                    {total}회
                </span>
            </div>
            <div
                className="overflow-x-auto pb-1"
                onMouseLeave={() => setTip(null)}
            >
                <div
                    role="img"
                    aria-label={`최근 12주 활동 ${total}회`}
                    className="mx-auto w-max space-y-[6px]"
                >
                    {rows.map((row, r) => (
                        <div key={r} className="flex gap-[6px]">
                            {row.map((day, c) => {
                                const index = r * COLUMNS + c;
                                return (
                                    <span
                                        key={day.date}
                                        className={cn(
                                            'size-3 rounded-[4px]',
                                            LEVEL_CLASS[
                                                Math.min(
                                                    Math.max(day.count, 0),
                                                    3,
                                                )
                                            ],
                                        )}
                                        onMouseEnter={(event) =>
                                            showTip(index, event.currentTarget)
                                        }
                                    />
                                );
                            })}
                        </div>
                    ))}
                </div>
            </div>
            {tip && tipDay && (
                <span
                    aria-hidden="true"
                    style={{ top: tip.top, left: tip.left, right: tip.right }}
                    className="pointer-events-none absolute z-10 -translate-y-full rounded-lg bg-inverse px-2.5 shadow-lg py-1.5 text-[10px] font-bold whitespace-nowrap text-surface"
                >
                    {`${formatDay(tipDay.date)} · 활동 ${tipDay.count}회`}
                </span>
            )}
        </section>
    );
}

/** 잔디 Card 자리(활동 기록을 읽는 동안) */
export function LearningGrassSkeleton({ blockClass }: { blockClass: string }) {
    return (
        <div aria-busy="true" className={cn(cardClass, 'p-5')}>
            <span className="sr-only">불러오는 중</span>
            <div className={cn(blockClass, 'h-5 w-20')} />
            <div className={cn(blockClass, 'mt-2 h-3 w-40')} />
            <div className={cn(blockClass, 'mx-auto mt-4 h-[102px] w-[246px] max-w-full')} />
        </div>
    );
}

/** 응답이 { days: [{ date: 'YYYY-MM-DD', count }] }이고 84일 이상이면 마지막 84일, 아니면 null(잔디를 두지 않음). */
export function parseActivity(data: unknown): ActivityDay[] | null {
    const days = (data as { days?: unknown } | null)?.days;
    if (!Array.isArray(days) || days.length < GRASS_DAYS) return null;
    const valid = days.every(
        (day) =>
            typeof day?.date === 'string' &&
            /^\d{4}-\d{2}-\d{2}$/.test(day.date) &&
            typeof day?.count === 'number' &&
            Number.isFinite(day.count),
    );
    return valid ? (days.slice(-GRASS_DAYS) as ActivityDay[]) : null;
}
