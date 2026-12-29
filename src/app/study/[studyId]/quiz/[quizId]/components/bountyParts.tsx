'use client';

import { useEffect, useId, useRef, useState } from 'react';
import cn from 'classnames';
import {
    CheckIcon,
    CoinsIcon,
    SkullIcon,
    StarIcon,
    UsersIcon,
} from '@/components/icons';
import { primaryButtonClass, tagClass } from '@/components/studyParts';
import type { DeepsBountyModel } from '@/types/deeps';
import { applySpentBalance, useCoinBalance } from '@/utils/coinStore';
import { triggerSessionExpired } from '@/utils/sessionExpiredStore';
import { LOW_COINS, LowCoinsNote, primaryOffClass } from './hintParts';
import { failureMessage } from './quizParts';

/*
 * 코인 현상금(#217, docs/stage3-13-design.md 2·3절).
 * - 태그 줄: 난이도 별·"상금 N코인"·"참여 N명"(모든 사람)
 * - 정산 결과 한 줄(settled일 때만)
 * - 풀이자·마감 전 배너: "1코인 내고 참여하기" → "참여 완료"
 */

export const BOUNTY_JOIN_FAILED = '참여하지 못했어요. 잠시 후 다시 시도해 주세요.';
const BUSY = '처리하는 중…';
const STAR_COUNT = 5;

const isCount = (value: unknown): value is number =>
    typeof value === 'number' && Number.isInteger(value) && value >= 0;

/** 상세 응답의 bounty. 모양이 틀리거나 없으면 null(현상금 표시 없음) */
export function parseBounty(value: unknown): DeepsBountyModel | null {
    const b = value as Partial<DeepsBountyModel> | null | undefined;
    if (!b || typeof b !== 'object') return null;
    if (
        !isCount(b.difficulty) ||
        b.difficulty < 1 ||
        b.difficulty > STAR_COUNT ||
        !isCount(b.prize) ||
        !isCount(b.participantCount)
    ) {
        return null;
    }
    return {
        difficulty: b.difficulty,
        prize: b.prize,
        participantCount: b.participantCount,
        joined: b.joined === true,
        settled: b.settled === true,
        winnerCount: isCount(b.winnerCount) ? b.winnerCount : null,
        myPrize: isCount(b.myPrize) ? b.myPrize : null,
        refunded: typeof b.refunded === 'boolean' ? b.refunded : null,
    };
}

/** 별 5개(앞 difficulty개 채움). 읽기 도구에는 "난이도 5점 중 N" 한 덩어리 */
export function BountyStars({
    difficulty,
    className,
    starClassName = 'size-3.5',
}: {
    difficulty: number;
    className?: string;
    starClassName?: string;
}) {
    return (
        <span
            role="img"
            aria-label={`난이도 5점 중 ${difficulty}`}
            className={cn('inline-flex items-center gap-0.5', className)}
        >
            {Array.from({ length: STAR_COUNT }, (_, i) => (
                <StarIcon
                    key={i}
                    className={cn(
                        starClassName,
                        'text-coin-strong',
                        i < difficulty && 'fill-current',
                    )}
                />
            ))}
        </span>
    );
}

/** 태그 줄의 현상금 태그 셋(유형 태그 뒤에 이어 붙인다) */
export function BountyTags({ bounty }: { bounty: DeepsBountyModel }) {
    return (
        <>
            <BountyStars
                difficulty={bounty.difficulty}
                className="rounded-lg bg-coin-subtle px-2 py-1"
            />
            <span
                className={cn(
                    tagClass,
                    'bg-coin-subtle whitespace-nowrap text-coin-strong tabular-nums',
                )}
            >
                <CoinsIcon className="size-3" />
                {`상금 ${bounty.prize}코인`}
            </span>
            <span className={cn(tagClass, 'whitespace-nowrap tabular-nums')}>
                <UsersIcon className="size-3" />
                {`참여 ${bounty.participantCount}명`}
            </span>
        </>
    );
}

/** 정산 결과 한 줄. 정산 전이거나 정산 칸이 없으면 그리지 않는다 */
export function BountyResult({
    bounty,
    isCreator,
}: {
    bounty: DeepsBountyModel;
    isCreator: boolean;
}) {
    if (!bounty.settled || bounty.winnerCount === null) return null;
    let text: string;
    let mine = true;
    if (bounty.myPrize !== null && bounty.myPrize > 0) {
        text = `상금 ${bounty.myPrize}코인을 받았어요.`;
    } else if (isCreator && bounty.winnerCount === 0) {
        text = `정답자가 없어 ${bounty.prize}코인을 돌려받았어요.`;
    } else {
        mine = false;
        text =
            bounty.winnerCount > 0
                ? `정답자 ${bounty.winnerCount}명에게 상금이 나뉘었어요.`
                : '정답자가 없었어요.';
    }
    const Icon = mine ? CoinsIcon : UsersIcon;
    return (
        <p
            className={cn(
                '-mt-1 mb-4 flex items-start gap-1.5 text-xs leading-5 font-bold break-keep',
                mine ? 'text-coin-strong' : 'text-foreground-secondary',
            )}
        >
            <Icon className="mt-[3px] size-3.5" />
            <span className="min-w-0">{text}</span>
        </p>
    );
}

/** 참여 응답(모양이 맞을 때만) */
function parseJoined(data: unknown): { participantCount: number | null } {
    const count = (data as { participantCount?: unknown } | null)
        ?.participantCount;
    return { participantCount: isCount(count) ? count : null };
}

/** 풀이자·마감 전 현상금 배너(디자인 2절) */
export function BountyBanner({
    joined,
    url,
    onJoined,
}: {
    joined: boolean;
    /** 참여 BFF 주소 */
    url: string;
    /** 참여 성공: 응답의 참여 수(없으면 null) */
    onJoined: (participantCount: number | null) => void;
}) {
    const titleId = useId();
    const lowId = useId();
    const errorId = useId();
    const balance = useCoinBalance();
    const [busy, setBusy] = useState(false);
    const busyRef = useRef(false);
    const [lowFromServer, setLowFromServer] = useState(false);
    const [error, setError] = useState('');
    const doneRef = useRef<HTMLParagraphElement>(null);
    const focusDone = useRef(false);
    const low = lowFromServer || (balance !== null && balance < 1);

    useEffect(() => {
        if (!joined || !focusDone.current) return;
        focusDone.current = false;
        doneRef.current?.focus();
    }, [joined]);

    const join = async () => {
        if (busyRef.current || low || joined) return;
        busyRef.current = true;
        setBusy(true);
        setError('');
        try {
            const res = await fetch(url, { method: 'POST' });
            if (res.status === 401) {
                triggerSessionExpired();
                return;
            }
            if (!res.ok) {
                const message = await failureMessage(res, BOUNTY_JOIN_FAILED);
                if (res.status === 409 && message === LOW_COINS) {
                    setLowFromServer(true);
                    return;
                }
                setError(message);
                return;
            }
            const data: unknown = await res.json().catch(() => null);
            applySpentBalance(data);
            focusDone.current = true;
            onJoined(parseJoined(data).participantCount);
        } catch {
            setError(BOUNTY_JOIN_FAILED);
        } finally {
            busyRef.current = false;
            setBusy(false);
        }
    };

    const describedBy =
        [low ? lowId : '', error ? errorId : ''].filter(Boolean).join(' ') ||
        undefined;

    return (
        <section
            aria-labelledby={titleId}
            className="mb-5 grid grid-cols-[40px_minmax(0,1fr)] items-start gap-x-3 gap-y-3 rounded-2xl border border-border bg-surface-muted p-4 sm:grid-cols-[40px_minmax(0,1fr)_auto] sm:items-center"
        >
            <span
                aria-hidden="true"
                className={cn(
                    'grid size-10 place-items-center rounded-xl',
                    joined
                        ? 'bg-primary text-on-primary'
                        : 'bg-border-strong text-foreground-secondary',
                )}
            >
                <SkullIcon className="size-5" />
            </span>
            <div className="min-w-0">
                <h2
                    id={titleId}
                    className="text-sm font-black text-foreground-body"
                >
                    코인 현상금 문제
                </h2>
                <p className="mt-0.5 text-xs leading-5 break-keep text-foreground-secondary">
                    참여 시 1코인을 내며 정답자는 상금을 균등 분배받아요.
                </p>
            </div>
            <div className="col-span-2 flex flex-col items-stretch sm:col-span-1 sm:items-end sm:justify-self-end">
                {joined ? (
                    <p
                        ref={doneRef}
                        tabIndex={-1}
                        className="inline-flex items-center gap-1 text-sm font-black text-primary-strong outline-none"
                    >
                        <CheckIcon className="size-4" />
                        참여 완료
                    </p>
                ) : (
                    <>
                        <button
                            type="button"
                            aria-disabled={busy || low || undefined}
                            aria-describedby={describedBy}
                            onClick={join}
                            className={cn(
                                primaryButtonClass,
                                primaryOffClass,
                                'w-full sm:w-auto',
                            )}
                        >
                            {busy ? BUSY : '1코인 내고 참여하기'}
                        </button>
                        <LowCoinsNote
                            id={lowId}
                            low={low}
                            className="sm:text-right"
                        />
                    </>
                )}
            </div>
            {error && !joined && (
                <p
                    id={errorId}
                    role="alert"
                    className="col-span-full text-xs font-bold text-error-hover"
                >
                    {error}
                </p>
            )}
        </section>
    );
}
