'use client';

import { useEffect, useId, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import cn from 'classnames';
import {
    LowCoinsNote,
    primaryOffClass,
    secondaryOffClass,
} from '@/app/study/[studyId]/quiz/[quizId]/components/hintParts';
import { NicknameText } from '@/components/NicknameText';
import Dialog from '@/components/Dialog';
import { CheckIcon, CoinsIcon } from '@/components/icons';
import {
    primaryButtonClass,
    secondaryButtonClass,
} from '@/components/studyParts';
import {
    NICKNAME_COLORS,
    nicknameColorOf,
} from '@/constants/nicknameColors';
import {
    applySpentBalance,
    refreshCoinBalance,
    useCoinBalance,
} from '@/utils/coinStore';
import {
    applyColor,
    loadCosmetics,
    useCosmetics,
    type ColorModel,
} from '@/utils/cosmeticsStore';
import { triggerSessionExpired } from '@/utils/sessionExpiredStore';
import { triggerToast } from '@/utils/toastStore';

/*
 * 마이페이지 "닉네임 컬러" 타일과 컬러 모달(#206, designer 1·2절).
 * 색 코드 → 글자색은 NicknameText 한 곳이 정한다. 모달 견본·이름은 6-1 값 그대로, 닉네임 글자는 진한 값이다.
 * 모달은 타일이 읽은 값으로 열린다(따로 읽지 않는다). 요청은 ref로 한 번만 보낸다.
 * radio는 div + roving tabindex다: Dialog의 FOCUSABLE이 tabindex=-1 버튼도 잡아 Tab 순환이 어긋나기 때문이다.
 */

const COLOR_PRICE = 1;
const LABEL = '닉네임 컬러';
const NONE = '색 없음';
const TOAST = '닉네임 컬러를 적용했어요.';
const BUY_FAILED = '구매하지 못했어요. 잠시 후 다시 시도해 주세요.';
const APPLY_FAILED = '적용하지 못했어요. 잠시 후 다시 시도해 주세요.';
const BUSY = '처리하는 중…';

const skeletonBlock =
    'animate-pulse rounded-lg bg-surface-muted motion-reduce:animate-none';
const focusRing =
    'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus';

/** 모달의 11칸: 색 없음(code null) + 10종 */
const CHOICES: readonly { code: string | null; name: string }[] = [
    { code: null, name: NONE },
    ...NICKNAME_COLORS.map(({ code, name }) => ({ code, name })),
];

function Swatch({
    code,
    size,
}: {
    code: string | null;
    size: 'sm' | 'md';
}) {
    const color = nicknameColorOf(code);
    const box = size === 'sm' ? 'size-5' : 'size-8';
    if (!color) {
        return (
            <span
                aria-hidden="true"
                className={cn(
                    box,
                    'inline-grid shrink-0 place-items-center rounded-full border border-border-strong bg-surface text-[11px] font-black text-foreground-body',
                )}
            >
                {size === 'md' ? '가' : null}
            </span>
        );
    }
    return (
        <span
            aria-hidden="true"
            className={cn(
                box,
                'shrink-0 rounded-full',
                color.swatchClass,
                color.pale && 'ring-1 ring-foreground/15 ring-inset',
            )}
        />
    );
}

function ColorDialog({
    color,
    nickname,
    onClose,
    onApplied,
}: {
    color: ColorModel;
    nickname: string;
    onClose: () => void;
    onApplied: (code: string | null, purchased: boolean) => void;
}) {
    const titleId = useId();
    const descId = useId();
    const lowId = useId();
    const errorId = useId();
    const balance = useCoinBalance();
    const radioRefs = useRef<(HTMLDivElement | null)[]>([]);
    const busyRef = useRef(false);
    const [busy, setBusy] = useState(false);
    const [chosen, setChosen] = useState<string | null>(color.selected);
    const [error, setError] = useState('');
    const [lowFromServer, setLowFromServer] = useState(false);

    const owned = (code: string | null) =>
        code === null || color.owned.includes(code);
    const current = chosen === color.selected;
    const mustBuy = !owned(chosen);
    const low =
        mustBuy &&
        (lowFromServer || (balance !== null && balance < COLOR_PRICE));
    const off = busy || current || low;

    const choose = (index: number) => {
        if (busyRef.current) return;
        setChosen(CHOICES[index].code);
        setError('');
    };

    const handleKeyDown = (event: React.KeyboardEvent<HTMLDivElement>) => {
        if (busyRef.current) return;
        const index = CHOICES.findIndex((c) => c.code === chosen);
        const last = CHOICES.length - 1;
        let next: number;
        switch (event.key) {
            case 'ArrowRight':
            case 'ArrowDown':
                next = index === last ? 0 : index + 1;
                break;
            case 'ArrowLeft':
            case 'ArrowUp':
                next = index === 0 ? last : index - 1;
                break;
            case 'Home':
                next = 0;
                break;
            case 'End':
                next = last;
                break;
            default:
                return;
        }
        event.preventDefault();
        choose(next);
        radioRefs.current[next]?.focus();
    };

    const submit = async () => {
        if (busyRef.current || current || low) return;
        busyRef.current = true;
        setBusy(true);
        setError('');
        const buying = mustBuy;
        let done = false;
        try {
            const res = buying
                ? await fetch('/api/users/me/cosmetics/purchase', {
                      method: 'POST',
                      headers: { 'Content-Type': 'application/json' },
                      body: JSON.stringify({
                          kind: 'NICKNAME_COLOR',
                          code: chosen,
                      }),
                  })
                : await fetch('/api/users/me/cosmetics/nickname-color', {
                      method: 'PUT',
                      headers: { 'Content-Type': 'application/json' },
                      body: JSON.stringify({ code: chosen }),
                  });
            if (res.status === 401) {
                triggerSessionExpired();
                return;
            }
            if (res.status === 409 && buying) {
                setLowFromServer(true);
                void refreshCoinBalance();
                return;
            }
            if (!res.ok) {
                setError(buying ? BUY_FAILED : APPLY_FAILED);
                return;
            }
            const data: unknown = await res.json().catch(() => null);
            done = true;
            if (buying) applySpentBalance(data);
            onApplied(chosen, buying);
            triggerToast(TOAST);
        } catch {
            setError(buying ? BUY_FAILED : APPLY_FAILED);
        } finally {
            if (!done) {
                busyRef.current = false;
                setBusy(false);
            }
        }
    };

    const applyLabel = busy
        ? BUSY
        : current
          ? '사용 중'
          : mustBuy
            ? '1코인으로 구매 및 적용'
            : '선택한 컬러 적용';
    const describedBy =
        [low ? lowId : '', error ? errorId : ''].filter(Boolean).join(' ') ||
        undefined;

    return (
        <Dialog
            labelledBy={titleId}
            describedBy={descId}
            onClose={() => {
                if (!busyRef.current) onClose();
            }}
            className="max-w-lg"
        >
            <h2 id={titleId} className="text-xl font-black text-foreground-body">
                {LABEL}
            </h2>
            <p
                id={descId}
                className="mt-2 text-sm leading-6 text-foreground-muted"
            >
                고른 색은 스터디 멤버에게도 닉네임에 보여요.
            </p>
            {nickname && (
                <div className="mt-4 rounded-xl bg-canvas p-3">
                    <p className="text-xs text-foreground-muted">
                        내 닉네임이 이렇게 보여요
                    </p>
                    <p className="mt-1 text-sm font-black break-all text-foreground-body">
                        <NicknameText nickname={nickname} color={chosen} />
                    </p>
                    <p className="mt-1 text-xs text-foreground-muted">
                        글자가 잘 읽히도록 견본보다 조금 진하게 보여요.
                    </p>
                </div>
            )}
            <div
                role="radiogroup"
                aria-label={LABEL}
                onKeyDown={handleKeyDown}
                className="mt-4 grid grid-cols-3 gap-2 sm:grid-cols-4"
            >
                {CHOICES.map(({ code, name }, index) => {
                    const checked = code === chosen;
                    const isCurrent = code === color.selected;
                    const has = owned(code);
                    return (
                        <div
                            key={code ?? NONE}
                            ref={(el) => {
                                radioRefs.current[index] = el;
                            }}
                            role="radio"
                            aria-checked={checked}
                            tabIndex={checked ? 0 : -1}
                            onClick={() => choose(index)}
                            className={cn(
                                'flex min-h-[96px] min-w-0 flex-col items-center gap-1.5 rounded-xl border-2 bg-surface p-2 text-center hover:cursor-pointer',
                                focusRing,
                                checked
                                    ? 'border-primary-strong bg-primary-subtle ring-2 ring-primary-border'
                                    : has
                                      ? 'border-border'
                                      : 'border-dashed border-border-strong',
                            )}
                        >
                            <Swatch code={code} size="md" />
                            <span className="text-[11px] leading-4 font-black break-keep">
                                {name}
                            </span>
                            <span
                                className={cn(
                                    'text-[10px] leading-4 font-bold break-keep',
                                    isCurrent
                                        ? 'text-primary-strong'
                                        : has
                                          ? 'text-foreground-secondary'
                                          : 'text-hint-strong',
                                )}
                            >
                                {isCurrent ? (
                                    <CheckIcon className="mr-0.5 inline size-3 align-[-2px]" />
                                ) : !has ? (
                                    <CoinsIcon className="mr-0.5 inline size-3 align-[-2px]" />
                                ) : null}
                                {isCurrent
                                    ? '사용 중'
                                    : has
                                      ? '보유 중'
                                      : '1코인 구매'}
                            </span>
                        </div>
                    );
                })}
            </div>
            {mustBuy && (
                <p className="mt-4 text-xs text-foreground-muted">
                    보유 코인에서 1코인이 차감되고, 환불되지 않아요.
                </p>
            )}
            <div className="sticky bottom-0 -mx-6 -mb-6 mt-6 border-t border-border bg-surface px-6 py-4">
                <div className="flex flex-col-reverse gap-2 sm:flex-row">
                    <button
                        type="button"
                        aria-disabled={busy || undefined}
                        onClick={() => {
                            if (!busyRef.current) onClose();
                        }}
                        className={cn(
                            secondaryButtonClass,
                            secondaryOffClass,
                            'min-h-11 min-w-0 sm:flex-1',
                        )}
                    >
                        닫기
                    </button>
                    <button
                        type="button"
                        aria-disabled={off || undefined}
                        aria-describedby={describedBy}
                        onClick={() => void submit()}
                        className={cn(
                            primaryButtonClass,
                            primaryOffClass,
                            'min-h-11 min-w-0 sm:flex-1',
                        )}
                    >
                        {applyLabel}
                    </button>
                </div>
                <LowCoinsNote id={lowId} low={low} className="sm:text-right" />
                {error && (
                    <p
                        id={errorId}
                        role="alert"
                        className="mt-2 text-xs text-error"
                    >
                        {error}
                    </p>
                )}
            </div>
        </Dialog>
    );
}

/** 컬러 타일. 읽기 404면 그리지 않고(구버전), 읽는 중·실패는 같은 크기 틀로 보인다. */
export function NicknameColorTile({
    nickname,
    onApplied,
}: {
    nickname: string;
    /** 적용한 색을 화면(헤더·프로필)에 바로 반영한다 */
    onApplied: (code: string | null) => void;
}) {
    const cosmetics = useCosmetics();
    const [open, setOpen] = useState(false);

    useEffect(() => {
        void loadCosmetics();
    }, []);

    if (cosmetics.status === 'hidden') return null;

    if (cosmetics.status === 'loading') {
        return (
            <div aria-busy="true" className={cn(skeletonBlock, 'h-[76px]')}>
                <span className="sr-only">불러오는 중</span>
            </div>
        );
    }

    if (cosmetics.status === 'error') {
        return (
            <div className="rounded-2xl border border-border bg-canvas p-4">
                <p className="text-[11px] font-bold text-foreground-muted">
                    {LABEL}
                </p>
                <p className="mt-2 text-sm text-foreground-muted">
                    불러오지 못했어요.
                </p>
                <button
                    type="button"
                    onClick={() => void loadCosmetics()}
                    className={cn(secondaryButtonClass, 'mt-2 min-h-11')}
                >
                    다시 시도
                </button>
            </div>
        );
    }

    const { color } = cosmetics;
    const selected = nicknameColorOf(color.selected);

    return (
        <>
            <button
                type="button"
                aria-haspopup="dialog"
                onClick={(event) => {
                    // Safari는 눌러도 포커스를 주지 않아 Dialog가 돌려줄 곳을 잃는다.
                    event.currentTarget.focus();
                    setOpen(true);
                }}
                className={cn(
                    'block min-h-[76px] w-full rounded-2xl border border-border bg-canvas p-4 text-left hover:cursor-pointer hover:border-primary-soft',
                    focusRing,
                )}
            >
                <span className="flex items-center justify-between gap-2">
                    <span className="text-[11px] font-bold text-foreground-muted">
                        {LABEL}
                    </span>
                    <span
                        aria-hidden="true"
                        className="text-[11px] font-bold text-primary-strong"
                    >
                        변경
                    </span>
                </span>
                <span className="mt-2 flex items-center gap-2">
                    <Swatch code={color.selected} size="sm" />
                    <span className="min-w-0 text-sm font-black break-keep text-foreground-body">
                        {selected?.name ?? NONE}
                    </span>
                </span>
                <span className="sr-only">변경하기</span>
            </button>
            {open &&
                createPortal(
                    <ColorDialog
                        color={color}
                        nickname={nickname}
                        onClose={() => setOpen(false)}
                        onApplied={(code, purchased) => {
                            applyColor(code, purchased);
                            onApplied(code);
                            setOpen(false);
                        }}
                    />,
                    document.body,
                )}
        </>
    );
}
