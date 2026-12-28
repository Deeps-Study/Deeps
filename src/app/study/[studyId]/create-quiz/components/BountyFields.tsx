'use client';

import { useEffect, useId } from 'react';
import cn from 'classnames';
import { StarIcon } from '@/components/icons';
import type { DeepsType } from '@/types/deeps';
import { useCoinBalance } from '@/utils/coinStore';
import { BountyStars } from '@/app/study/[studyId]/quiz/[quizId]/components/bountyParts';
import { LowCoinsNote } from '@/app/study/[studyId]/quiz/[quizId]/components/hintParts';

/*
 * 출제 화면 "코인 현상금 모드" 카드(#217, docs/stage3-13-design.md 1절).
 * - 객관식·O/X에서만 켤 수 있다. 켠 채 다른 유형을 고르면 꺼진다(DeepsForm이 끈다).
 * - 켜면 난이도 1~5(기본 2), 베팅 = 2 × 난이도. 보유 코인보다 큰 베팅은 고를 수 없다(잔액을 모르면 모두 고를 수 있다).
 * - 수정 화면(현상금 문제)은 같은 카드를 보이기만 한다.
 */

export const BOUNTY_BETS = [2, 4, 6, 8, 10];
const DEFAULT_DIFFICULTY = 2;
const LOCKED_NOTE = '출제한 뒤에는 현상금을 바꿀 수 없어요.';

export const betOf = (difficulty: number) => BOUNTY_BETS[difficulty - 1];

export interface BountyValues {
    on: boolean;
    /** 난이도 1~5 */
    difficulty: number;
}

export const emptyBountyValues = (): BountyValues => ({
    on: false,
    difficulty: DEFAULT_DIFFICULTY,
});

/** 현상금을 걸 수 있는 유형 */
export const isBountyType = (type: DeepsType) =>
    type === 'MULTIPLE_CHOICE' || type === 'OX';

/** 잔액으로 걸 수 있는 가장 높은 난이도(하나도 없으면 0). 잔액을 모르면 5 */
function maxDifficulty(balance: number | null) {
    if (balance === null) return BOUNTY_BETS.length;
    return BOUNTY_BETS.filter((bet) => bet <= balance).length;
}

/** 출제 요청 본문의 bounty(켰고 유형이 맞을 때만) */
export function bountyBody(values: BountyValues, type: DeepsType) {
    return values.on && isBountyType(type)
        ? { bounty: { difficulty: values.difficulty } }
        : {};
}

const switchClass = (checked: boolean, disabled: boolean) =>
    cn(
        // before: 누르는 영역을 64×44px로 넓힌다(탐색 스위치와 같음)
        'relative h-6 w-11 shrink-0 rounded-full before:absolute before:-inset-2.5',
        checked ? 'bg-primary-hover' : 'bg-foreground-muted',
        disabled
            ? 'opacity-60'
            : [
                  'hover:cursor-pointer',
                  checked
                      ? 'hover:bg-primary-strong'
                      : 'hover:bg-foreground-secondary',
              ],
    );

const starButtonClass =
    'grid h-10 min-w-0 flex-1 place-items-center rounded-xl border border-border bg-surface transition hover:cursor-pointer hover:border-border-strong aria-pressed:border-primary-strong aria-pressed:ring-1 aria-pressed:ring-primary-strong aria-disabled:cursor-default aria-disabled:bg-canvas aria-disabled:transition-none aria-disabled:hover:border-border';

/** 베팅 문장과 안내 3줄 사이(별)를 받는 상자 */
function BountyBox({
    bet,
    children,
}: {
    bet: number;
    children: React.ReactNode;
}) {
    return (
        <div className="mt-4 rounded-xl bg-primary-subtle p-4 ring-1 ring-primary-border ring-inset">
            <p className="text-sm font-black break-keep text-primary-ink">
                {`내 코인 ${bet}개를 현상금으로 걸어요`}
            </p>
            {children}
            <div className="mt-3 space-y-1 text-xs leading-5 break-keep text-primary-deep">
                <p>· 풀이자는 참여할 때 입장료 1코인을 냅니다.</p>
                <p>{`· 정답자는 출제자가 건 ${bet}코인을 균등 분배받습니다.`}</p>
                <p>· 출제자는 입장료를 받고, 정답자가 없으면 베팅 코인을 회수합니다.</p>
            </div>
        </div>
    );
}

function CardFrame({
    muted,
    switchId,
    helpId,
    children,
    note,
    toggle,
}: {
    muted: boolean;
    switchId: string;
    helpId: string;
    note: React.ReactNode;
    toggle: React.ReactNode;
    children?: React.ReactNode;
}) {
    return (
        <div
            className={cn(
                'rounded-xl border border-border p-4',
                muted ? 'bg-canvas' : 'bg-surface',
            )}
        >
            <div className="flex items-start justify-between gap-4">
                <div className="min-w-0">
                    <label
                        htmlFor={switchId}
                        className="block text-sm font-extrabold text-foreground-label"
                    >
                        코인 현상금 모드
                    </label>
                    <p
                        id={helpId}
                        className="mt-1 text-xs leading-5 break-keep text-foreground-muted"
                    >
                        객관식과 O/X 문제에서만 사용할 수 있어요.
                    </p>
                    {note}
                </div>
                {toggle}
            </div>
            {children}
        </div>
    );
}

/** 출제 화면 카드 */
export function BountyFields({
    type,
    values,
    onChange,
}: {
    type: DeepsType;
    values: BountyValues;
    onChange: (next: BountyValues) => void;
}) {
    const ids = {
        switch: useId(),
        help: useId(),
        low: useId(),
        starLow: useId(),
    };
    const balance = useCoinBalance();
    const allowedType = isBountyType(type);
    const max = maxDifficulty(balance);
    const cannotAfford = max === 0;
    const disabled = !allowedType || cannotAfford;
    const on = values.on && allowedType;

    // 잔액을 늦게 알게 되면 고른 난이도를 걸 수 있는 범위로 맞춘다.
    useEffect(() => {
        if (!values.on || values.difficulty <= max) return;
        onChange(
            max === 0
                ? { ...values, on: false }
                : { ...values, difficulty: max },
        );
    }, [max, values, onChange]);

    const toggle = () => {
        if (disabled) return;
        onChange(
            values.on
                ? { ...values, on: false }
                : { on: true, difficulty: Math.min(DEFAULT_DIFFICULTY, max) },
        );
    };

    const starsLow = on && max < BOUNTY_BETS.length;

    return (
        <CardFrame
            muted={!allowedType}
            switchId={ids.switch}
            helpId={ids.help}
            note={
                <LowCoinsNote
                    id={ids.low}
                    low={allowedType && cannotAfford}
                />
            }
            toggle={
                <button
                    type="button"
                    role="switch"
                    id={ids.switch}
                    aria-checked={on}
                    aria-describedby={`${ids.help} ${ids.low}`}
                    disabled={disabled}
                    onClick={toggle}
                    className={switchClass(on, disabled)}
                >
                    <span
                        aria-hidden="true"
                        className={cn(
                            'absolute top-1 left-1 size-4 rounded-full bg-surface shadow-sm transition-transform motion-reduce:transition-none',
                            on && 'translate-x-5',
                        )}
                    />
                </button>
            }
        >
            {on && (
                <BountyBox bet={betOf(values.difficulty)}>
                    <div
                        role="group"
                        aria-label="현상금 난이도"
                        className="mt-3 flex gap-1.5 sm:gap-2"
                    >
                        {BOUNTY_BETS.map((bet, i) => {
                            const n = i + 1;
                            const off = n > max;
                            return (
                                <button
                                    key={n}
                                    type="button"
                                    aria-label={`난이도 ${n}, ${bet}코인`}
                                    aria-pressed={n === values.difficulty}
                                    aria-disabled={off || undefined}
                                    aria-describedby={
                                        off ? ids.starLow : undefined
                                    }
                                    onClick={() => {
                                        if (!off)
                                            onChange({ ...values, difficulty: n });
                                    }}
                                    className={starButtonClass}
                                >
                                    <StarIcon
                                        className={cn(
                                            'size-4',
                                            off
                                                ? 'text-foreground-subtle'
                                                : 'text-coin-strong',
                                            n <= values.difficulty &&
                                                'fill-current',
                                        )}
                                    />
                                </button>
                            );
                        })}
                    </div>
                    <LowCoinsNote id={ids.starLow} low={starsLow} />
                </BountyBox>
            )}
        </CardFrame>
    );
}

/** 수정 화면 카드(현상금 문제): 켜짐·비활성, 별은 표시만 */
export function BountyReadOnly({
    difficulty,
    prize,
}: {
    difficulty: number;
    prize: number;
}) {
    const ids = { switch: useId(), help: useId(), locked: useId() };
    return (
        <CardFrame
            muted={false}
            switchId={ids.switch}
            helpId={ids.help}
            note={
                <p
                    id={ids.locked}
                    className="mt-1 text-xs leading-5 font-bold break-keep text-foreground-secondary"
                >
                    {LOCKED_NOTE}
                </p>
            }
            toggle={
                <button
                    type="button"
                    role="switch"
                    id={ids.switch}
                    aria-checked
                    aria-describedby={`${ids.help} ${ids.locked}`}
                    disabled
                    className={switchClass(true, true)}
                >
                    <span
                        aria-hidden="true"
                        className="absolute top-1 left-1 size-4 translate-x-5 rounded-full bg-surface shadow-sm"
                    />
                </button>
            }
        >
            <BountyBox bet={prize}>
                <BountyStars
                    difficulty={difficulty}
                    className="mt-3 gap-1.5"
                    starClassName="size-4"
                />
            </BountyBox>
        </CardFrame>
    );
}
