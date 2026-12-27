'use client';

import { useEffect, useId, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import cn from 'classnames';
import {
    LowCoinsNote,
    primaryOffClass,
    secondaryOffClass,
} from '@/app/study/[studyId]/quiz/[quizId]/components/hintParts';
import Dialog from '@/components/Dialog';
import { FlameIcon } from '@/components/icons';
import {
    primaryButtonClass,
    secondaryButtonClass,
} from '@/components/studyParts';
import { applySpentBalance, refreshCoinBalance, useCoinBalance } from '@/utils/coinStore';
import { triggerSessionExpired } from '@/utils/sessionExpiredStore';
import { triggerToast } from '@/utils/toastStore';
import { useCosmetics } from '@/utils/cosmeticsStore';
import { applyRecovered, loadStreak, useStreak } from '@/utils/streakStore';

/*
 * 마이페이지 "연속 학습" 타일과 복구 배너(#203, 프로필 정보 카드 안 닉네임 아래).
 * 복구는 10코인을 쓰고 환불이 없어 확인 모달을 거친다(팀장 결정 T1). 요청은 ref로 한 번만 보낸다.
 * 읽기 404는 칸을 그리지 않고(백엔드에 아직 없음), 그 밖의 실패는 타일 틀에 "불러오지 못했어요."만 둔다.
 */

const RECOVERY_COST = 10;
const LOW = '코인이 부족해요.';
const CANNOT = '지금은 복구할 수 없어요.';
const RECOVER_FAILED = '복구하지 못했어요. 잠시 후 다시 시도해 주세요.';
const BUSY = '처리하는 중…';

const skeletonBlock =
    'animate-pulse rounded-lg bg-surface-muted motion-reduce:animate-none';

function RecoveryDialog({
    low,
    onClose,
    onRecovered,
    onLow,
}: {
    low: boolean;
    /** 409(복구 불가·부족)를 받은 적이 있으면 true: 닫을 때 상태를 다시 읽는다 */
    onClose: (conflicted: boolean) => void;
    onRecovered: (data: unknown) => void;
    onLow: () => void;
}) {
    const titleId = useId();
    const descId = useId();
    const errorId = useId();
    const lowId = useId();
    const [busy, setBusy] = useState(false);
    const busyRef = useRef(false);
    const conflictedRef = useRef(false);
    const [error, setError] = useState('');

    const recover = async () => {
        if (busyRef.current || low) return;
        busyRef.current = true;
        setBusy(true);
        setError('');
        let done = false;
        try {
            const res = await fetch('/api/users/me/streak/recovery', {
                method: 'POST',
            });
            if (res.status === 401) {
                triggerSessionExpired();
                return;
            }
            if (!res.ok) {
                if (res.status === 409) {
                    conflictedRef.current = true;
                    const data = (await res.json().catch(() => null)) as {
                        message?: unknown;
                    } | null;
                    const message =
                        typeof data?.message === 'string' && data.message
                            ? data.message
                            : CANNOT;
                    if (message === LOW) {
                        onLow();
                        void refreshCoinBalance();
                        return;
                    }
                    setError(message);
                    return;
                }
                setError(RECOVER_FAILED);
                return;
            }
            const data: unknown = await res.json().catch(() => null);
            done = true;
            onRecovered(data);
        } catch {
            setError(RECOVER_FAILED);
        } finally {
            if (!done) {
                busyRef.current = false;
                setBusy(false);
            }
        }
    };

    const confirmDescribedBy =
        [low ? lowId : '', error ? errorId : ''].filter(Boolean).join(' ') ||
        undefined;

    return (
        <Dialog
            labelledBy={titleId}
            describedBy={descId}
            closeOnBackdrop={false}
            onClose={() => {
                if (!busyRef.current) onClose(conflictedRef.current);
            }}
            className="max-w-sm"
        >
            <h2 id={titleId} className="text-xl font-black text-foreground-body">
                연속 학습을 복구할까요?
            </h2>
            <p id={descId} className="mt-2 text-sm leading-6 text-foreground-muted">
                보유 코인에서 10코인이 차감됩니다.
            </p>
            {error && (
                <p id={errorId} role="alert" className="mt-4 text-xs text-error">
                    {error}
                </p>
            )}
            <div className="mt-6 flex gap-2">
                <button
                    type="button"
                    aria-disabled={busy || undefined}
                    onClick={() => {
                        if (!busyRef.current) onClose(conflictedRef.current);
                    }}
                    className={cn(secondaryButtonClass, secondaryOffClass, 'min-w-0 flex-1')}
                >
                    취소
                </button>
                <button
                    type="button"
                    aria-disabled={busy || low || undefined}
                    aria-describedby={confirmDescribedBy}
                    onClick={recover}
                    className={cn(primaryButtonClass, primaryOffClass, 'min-w-0 flex-1')}
                >
                    {busy ? BUSY : '10코인 사용'}
                </button>
            </div>
            <LowCoinsNote id={lowId} low={low} className="text-right" />
        </Dialog>
    );
}

function RecoveryBanner({ onRecovered }: { onRecovered: (data: unknown) => void }) {
    const titleId = useId();
    const lowId = useId();
    const balance = useCoinBalance();
    const [lowFromServer, setLowFromServer] = useState(false);
    const low = lowFromServer || (balance !== null && balance < RECOVERY_COST);
    const [confirming, setConfirming] = useState(false);

    return (
        <section
            aria-labelledby={titleId}
            className="mt-4 flex flex-col gap-3 rounded-2xl border border-streak-border bg-streak-subtle p-4 sm:flex-row sm:items-center sm:justify-between"
        >
            <div className="min-w-0">
                <h3 id={titleId} className="text-sm font-black text-streak-ink">
                    어제 학습을 하루 놓쳤어요
                </h3>
                <p className="mt-1 text-xs leading-5 text-streak-strong">
                    오늘 23:59까지 복구권을 구매하면 기존 연속 학습 기록을 이어갈 수 있어요.
                </p>
            </div>
            <div className="flex min-w-0 flex-col sm:shrink-0 sm:items-end">
                <button
                    type="button"
                    aria-haspopup="dialog"
                    aria-disabled={low || undefined}
                    aria-describedby={low && !confirming ? lowId : undefined}
                    onClick={(event) => {
                        // Safari는 눌러도 포커스를 주지 않아 Dialog가 돌려줄 곳을 잃는다.
                        event.currentTarget.focus();
                        if (!low) setConfirming(true);
                    }}
                    className={cn(
                        'min-h-11 w-full rounded-xl bg-streak-strong px-4 text-sm font-black text-white hover:cursor-pointer hover:bg-streak-ink sm:w-auto sm:shrink-0',
                        primaryOffClass,
                    )}
                >
                    10코인으로 복구하기
                </button>
                <LowCoinsNote id={lowId} low={low && !confirming} className="sm:text-right" />
            </div>
            {/* 마이페이지 카드의 쌓임 맥락과 상관없이 body에 그린다 */}
            {confirming &&
                createPortal(
                    <RecoveryDialog
                        low={low}
                        onLow={() => setLowFromServer(true)}
                        onClose={(conflicted) => {
                            setConfirming(false);
                            if (conflicted) void loadStreak();
                        }}
                        onRecovered={onRecovered}
                    />,
                    document.body,
                )}
        </section>
    );
}

/**
 * 타일 줄과 복구 배너. grid는 이 컴포넌트가 그리고, 앞 칸(lead: 닉네임 컬러·서비스 테마 타일, #206·#207)은
 * 연속 학습이 사라져도(읽기 404) 남는다. 앞 칸이 둘이면 연속 학습은 1칸, 하나(테마 부분 없음)면 2칸, 없으면 3칸이다.
 */
export function StreakSection({ lead }: { lead?: ReactNode }) {
    const streak = useStreak();
    const cosmetics = useCosmetics();
    const withLead = cosmetics.status !== 'hidden';
    const valueRef = useRef<HTMLDivElement>(null);
    // 복구하면 배너·버튼이 사라져 Dialog가 포커스를 돌려줄 곳이 없다. 타일 값 줄로 옮긴다.
    const focusValueRef = useRef(false);

    useEffect(() => {
        void loadStreak();
    }, []);

    useEffect(() => {
        if (!focusValueRef.current) return;
        if (streak.status === 'ready' && streak.streak.state === 'ACTIVE') {
            focusValueRef.current = false;
            valueRef.current?.focus();
        }
    });

    if (streak.status === 'hidden' && !withLead) return null;

    const handleRecovered = (data: unknown) => {
        focusValueRef.current = true;
        applySpentBalance(data);
        applyRecovered(data);
        triggerToast('연속 학습을 복구했어요.');
    };

    // 컬러 타일이 있으면 테마 타일도 있다(읽는 중·실패 포함). 구버전 백엔드가 테마만 모르면 한 칸 더 넓다.
    const leadCount =
        !withLead ? 0 : cosmetics.status === 'ready' && !cosmetics.theme ? 1 : 2;
    const span = ['md:col-span-3', 'md:col-span-2', ''][leadCount];

    let value: React.ReactNode;
    if (streak.status === 'loading' || streak.status === 'hidden') {
        value = null;
    } else if (streak.status === 'error') {
        value = (
            <p className="mt-2 text-sm text-foreground-muted">
                불러오지 못했어요.
            </p>
        );
    } else {
        const { state, days } = streak.streak;
        value = (
            <div
                ref={valueRef}
                tabIndex={-1}
                className="mt-2 flex items-center gap-2 outline-none"
            >
                <FlameIcon
                    className={cn(
                        'size-5',
                        state === 'ACTIVE'
                            ? 'text-streak-strong'
                            : 'text-foreground-muted',
                    )}
                />
                <p className="text-sm font-black text-foreground-body">
                    {state === 'ACTIVE'
                        ? `${days}일 연속 학습`
                        : state === 'RECOVERABLE'
                          ? '복구 대기 중'
                          : '아직 없어요'}
                </p>
            </div>
        );
    }

    return (
        <>
            <div className="mt-6 grid gap-3 md:grid-cols-3">
                {lead}
                {streak.status === 'hidden' ? null : streak.status === 'loading' ? (
                    <div
                        aria-busy="true"
                        className={cn(skeletonBlock, 'h-[76px]', span)}
                    >
                        <span className="sr-only">불러오는 중</span>
                    </div>
                ) : (
                    <div
                        className={cn(
                            'rounded-2xl border border-border bg-canvas p-4',
                            span,
                        )}
                    >
                        <p className="text-[11px] font-bold text-foreground-muted">
                            연속 학습
                        </p>
                        {value}
                    </div>
                )}
            </div>
            {streak.status === 'ready' && streak.streak.state === 'RECOVERABLE' && (
                <RecoveryBanner onRecovered={handleRecovered} />
            )}
        </>
    );
}
