'use client';

import { useEffect, useId, useRef, useState } from 'react';
import cn from 'classnames';
import {
    ChevronDownIcon,
    Clock3Icon,
    LightbulbIcon,
} from '@/components/icons';
import { StatusBadge, secondaryButtonClass } from '@/components/studyParts';
import { TiptapViewer } from '@/components/TiptapViewer';
import { BackButton } from '@/app/study/[studyId]/create-quiz/components/DeepsForm';
import { formatRemaining, remainingLabel } from '@/app/study/components/quizTime';
import { cardClass } from '@/app/study/components/StudyQuizzes';

/* 문제 화면(#158 6단계)의 작은 조각: 틀, 상단 줄, 힌트·해설 상자, 펼치기, Skeleton. */

export const PAGE_WRAP =
    'mx-auto w-full max-w-[1400px] px-4 py-8 md:px-8 md:py-10';
export const GRID =
    'grid grid-cols-1 items-start gap-5 lg:grid-cols-[minmax(0,1.05fr)_minmax(0,.95fr)]';
// lg에서는 화면 안 높이로 제한하고 aside 안에서 스크롤한다(top-24 + 아래 여백 1rem).
// p-1·-m-1: 스크롤 상자에 Card 그림자·focus outline이 잘리지 않게 하는 안쪽 여백.
export const ASIDE =
    'min-w-0 space-y-4 lg:sticky lg:top-24 lg:-m-1 lg:max-h-[calc(100dvh-7rem)] lg:overflow-y-auto lg:p-1';
export const skeletonBlock =
    'animate-pulse rounded-lg bg-surface-muted motion-reduce:animate-none';

/** 백엔드 message가 있으면 그 글, 없으면 기본 문구 */
export async function failureMessage(res: Response, fallback: string) {
    const data = await res.json().catch(() => null);
    return typeof data?.message === 'string' && data.message
        ? data.message
        : fallback;
}

/** 상단 줄: 이전 화면 + (마감 전) 타이머 / (마감 후) "마감된 문제" */
export function TopBar({
    onBack,
    expiredAt,
    now,
    expired,
}: {
    onBack: () => void;
    expiredAt?: string;
    /** 브라우저 지금 시각. 하이드레이션 전에는 null이라 타이머 글을 그리지 않는다. */
    now?: number | null;
    expired?: boolean;
}) {
    return (
        <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
            <BackButton label="이전 화면" onClick={onBack} />
            {expiredAt &&
                (expired ? (
                    <StatusBadge>마감된 문제</StatusBadge>
                ) : (
                    <span className="flex items-center gap-1 rounded-full bg-surface-muted px-3 py-1.5 text-xs font-extrabold text-foreground-secondary">
                        <Clock3Icon className="size-3.5" />
                        {now == null ? (
                            <span className="invisible tabular-nums">
                                00:00:00
                            </span>
                        ) : (
                            <time
                                dateTime={expiredAt}
                                aria-label={remainingLabel(
                                    new Date(expiredAt).getTime() - now,
                                )}
                                className="tabular-nums"
                            >
                                {formatRemaining(
                                    new Date(expiredAt).getTime() - now,
                                )}
                            </time>
                        )}
                    </span>
                ))}
        </div>
    );
}

/** 문제 Card 아래 힌트 상자(줄바꿈 유지) */
export function HintBox({ title, hint }: { title: string; hint: string }) {
    return (
        <div className="rounded-xl border border-hint-border bg-hint-subtle p-4">
            <p className="text-sm font-black text-hint-ink">{title}</p>
            <p className="mt-2 text-sm leading-6 whitespace-pre-line break-words text-hint-strong">
                {hint}
            </p>
        </div>
    );
}

/** 문제 Card 아래 해설 상자. 해설을 아직 받지 못했으면(마감 순간 공개 중) Skeleton */
export function SolutionBox({
    title,
    html,
}: {
    title: string;
    html: string | null;
}) {
    return (
        <div className="rounded-xl bg-primary-subtle p-4">
            <p className="text-sm font-black text-primary-ink">{title}</p>
            {html === null ? (
                <div aria-busy="true" className="mt-2 space-y-2">
                    <span className="sr-only">불러오는 중</span>
                    <div className={cn(skeletonBlock, 'h-4 w-full bg-surface')} />
                    <div className={cn(skeletonBlock, 'h-4 w-2/3 bg-surface')} />
                </div>
            ) : (
                <div className="mt-2 text-sm leading-6 text-primary-deep">
                    <TiptapViewer html={html} />
                </div>
            )}
        </div>
    );
}

/** 풀이자 마감 전 aside 힌트 Card. 펼치기 전에는 힌트 글을 그리지 않는다. */
export function HintCard({ hint }: { hint: string }) {
    const [open, setOpen] = useState(false);
    const contentId = useId();
    return (
        <div className="rounded-2xl border border-hint-border bg-hint-subtle p-4 shadow-[0_1px_2px_rgb(15_23_42/0.02)]">
            <div className="flex items-center justify-between gap-3">
                <span className="flex items-center gap-2 font-black text-hint-ink">
                    <LightbulbIcon className="size-4" />
                    힌트
                </span>
                <button
                    type="button"
                    aria-expanded={open}
                    aria-controls={open ? contentId : undefined}
                    onClick={() => setOpen((v) => !v)}
                    className="shrink-0 rounded-lg bg-surface px-3 py-2 text-xs font-black text-hint-strong shadow-sm hover:cursor-pointer"
                >
                    {open ? '힌트 닫기' : '힌트 보기'}
                </button>
            </div>
            {open && (
                <p
                    id={contentId}
                    className="mt-3 text-sm leading-6 whitespace-pre-line break-words text-hint-strong"
                >
                    {hint}
                </p>
            )}
        </div>
    );
}

/** 높이를 넘으면 접어 두고 "펼치기"/"접기" 버튼을 보인다. */
export function ExpandableBox({
    children,
    collapsedClassName = 'max-h-72',
    className,
}: {
    children: React.ReactNode;
    collapsedClassName?: string;
    className?: string;
}) {
    const boxRef = useRef<HTMLDivElement>(null);
    const boxId = useId();
    const [expanded, setExpanded] = useState(false);
    const [canExpand, setCanExpand] = useState(false);

    useEffect(() => {
        const box = boxRef.current;
        if (!box) return;
        const measure = () =>
            setCanExpand(box.scrollHeight > box.clientHeight + 1);
        measure();
        const observer = new ResizeObserver(measure);
        observer.observe(box);
        if (box.firstElementChild) observer.observe(box.firstElementChild);
        return () => observer.disconnect();
    }, [children]);

    return (
        <div>
            <div
                id={boxId}
                ref={boxRef}
                className={cn(
                    'overflow-hidden',
                    !expanded && collapsedClassName,
                    className,
                )}
            >
                {children}
            </div>
            {(canExpand || expanded) && (
                <button
                    type="button"
                    aria-expanded={expanded}
                    aria-controls={boxId}
                    onClick={() => setExpanded((v) => !v)}
                    className="mt-2 inline-flex items-center gap-1 text-xs font-bold text-foreground-muted hover:cursor-pointer hover:text-foreground"
                >
                    <ChevronDownIcon
                        className={cn('size-3.5', expanded && 'rotate-180')}
                    />
                    {expanded ? '접기' : '펼치기'}
                </button>
            )}
        </div>
    );
}

/** Card 안 불러오는 중 */
export function CardSkeleton({ rows = 2 }: { rows?: number }) {
    return (
        <div aria-busy="true" className="space-y-3">
            <span className="sr-only">불러오는 중</span>
            {Array.from({ length: rows }, (_, i) => (
                <div key={i} className={cn(skeletonBlock, 'h-16 w-full rounded-xl')} />
            ))}
        </div>
    );
}

/** Card 안 오류 문구 + 다시 시도 */
export function CardError({
    message,
    onRetry,
}: {
    message: string;
    onRetry: () => void;
}) {
    return (
        <div className="rounded-2xl border border-dashed border-border p-6 text-center">
            <p className="text-base font-bold text-foreground-muted">{message}</p>
            <button
                type="button"
                onClick={onRetry}
                className={cn(secondaryButtonClass, 'mt-3')}
            >
                다시 시도
            </button>
        </div>
    );
}

/** Card 안 빈 상태 */
export function CardEmpty({ message }: { message: string }) {
    return (
        <p className="rounded-2xl border border-dashed border-border p-6 text-center text-base font-bold text-foreground-muted">
            {message}
        </p>
    );
}

/** 문제 화면 불러오는 중(라우트 loading과 같은 틀) */
export function QuizSkeleton() {
    return (
        <div aria-busy="true" className={PAGE_WRAP}>
            <span className="sr-only">불러오는 중</span>
            <div className="mb-5 flex items-center justify-between gap-3">
                <div className={cn(skeletonBlock, 'h-4 w-20')} />
                <div className={cn(skeletonBlock, 'h-7 w-24 rounded-full')} />
            </div>
            <div className={GRID}>
                <div className={cn(cardClass, 'min-w-0 p-6 md:p-8')}>
                    <div className={cn(skeletonBlock, 'h-8 w-2/3')} />
                    <div className={cn(skeletonBlock, 'mt-3 h-4 w-28')} />
                    <div className="mt-5 space-y-3">
                        <div className={cn(skeletonBlock, 'h-4 w-full')} />
                        <div className={cn(skeletonBlock, 'h-4 w-5/6')} />
                        <div className={cn(skeletonBlock, 'h-24 w-full rounded-xl')} />
                    </div>
                </div>
                <div className={ASIDE}>
                    <div className={cn(cardClass, 'p-6 md:p-7')}>
                        <div className={cn(skeletonBlock, 'h-6 w-28')} />
                        <div className={cn(skeletonBlock, 'mt-5 h-40 w-full rounded-xl')} />
                        <div className={cn(skeletonBlock, 'mt-5 h-12 w-full rounded-xl')} />
                    </div>
                </div>
            </div>
        </div>
    );
}
