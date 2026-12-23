'use client';

import { useId, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import cn from 'classnames';
import {
    LowCoinsNote,
    primaryOffClass,
    secondaryOffClass,
} from '@/app/study/[studyId]/quiz/[quizId]/components/hintParts';
import Dialog from '@/components/Dialog';
import { CheckIcon, CoinsIcon } from '@/components/icons';
import {
    primaryButtonClass,
    secondaryButtonClass,
} from '@/components/studyParts';
import {
    SERVICE_THEMES,
    serviceThemeOf,
    type ServiceThemeOption,
} from '@/constants/serviceThemes';
import {
    applySpentBalance,
    refreshCoinBalance,
    useCoinBalance,
} from '@/utils/coinStore';
import {
    applyTheme,
    loadCosmetics,
    useCosmetics,
    type ThemeModel,
} from '@/utils/cosmeticsStore';
import { triggerSessionExpired } from '@/utils/sessionExpiredStore';
import { triggerToast } from '@/utils/toastStore';

/*
 * 마이페이지 "서비스 테마" 타일과 테마 모달(#207, designer 1·4절). 구조는 닉네임 컬러 타일(#206)과 같다.
 * - 보유 읽기는 컬러 타일이 한다(같은 cosmeticsStore). 테마 타일은 그 값만 본다.
 * - 미리보기는 모달 안 견본 하나다: <div data-theme>가 고른 칸의 실제 토큰을 쓴다(globals.css [data-theme] 블록).
 *   견본은 inert + aria-hidden이고, 바로 앞 sr-only 문장이 aria-live로 고른 칸을 알린다. 미리보기는 요청을 보내지 않는다.
 * - 요청은 ref로 한 번만 보낸다. radio는 div + roving tabindex(Dialog의 Tab 순환 때문, 컬러 모달과 같음).
 */

const THEME_PRICE = 5;
const LABEL = '서비스 테마';
const TOAST = '서비스 테마를 적용했어요.';
const BUY_FAILED = '구매하지 못했어요. 잠시 후 다시 시도해 주세요.';
const APPLY_FAILED = '적용하지 못했어요. 잠시 후 다시 시도해 주세요.';
const BUSY = '처리하는 중…';

const skeletonBlock =
    'animate-pulse rounded-lg bg-surface-muted motion-reduce:animate-none';
const focusRing =
    'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus';

/** 견본이 흰 바탕과 구분이 약한 대표색에는 윤곽을 더한다 */
const PALE = new Set(['SKY_BREEZE', 'CYBER_YELLOW']);

function Swatch({
    theme,
    size,
}: {
    theme: ServiceThemeOption;
    size: 'sm' | 'md';
}) {
    return (
        <span
            aria-hidden="true"
            className={cn(
                size === 'sm' ? 'size-5' : 'size-8',
                'shrink-0 rounded-full',
                theme.swatchClass,
                PALE.has(theme.code) && 'ring-1 ring-foreground/15 ring-inset',
            )}
        />
    );
}

/** 고른 테마의 토큰으로 그린 작은 견본. 눌리지 않는 그림이라 button을 쓰지 않는다. */
function ThemePreview({ theme }: { theme: ServiceThemeOption }) {
    return (
        <div
            data-theme={theme.slug}
            inert
            aria-hidden="true"
            className="rounded-xl border border-border bg-surface p-3"
        >
            <div className="flex gap-4 border-b border-border text-sm font-extrabold">
                <span className="relative pb-2 text-primary-strong after:absolute after:inset-x-0 after:bottom-0 after:h-0.5 after:rounded-full after:bg-primary">
                    문제
                </span>
                <span className="pb-2 text-foreground-muted">답변</span>
            </div>
            <div className="mt-3 flex flex-wrap items-center gap-3">
                <span className="inline-flex min-h-10 items-center justify-center rounded-xl bg-primary px-4 py-2.5 text-sm font-extrabold text-on-primary shadow-[0_5px_14px_var(--color-primary-glow)]">
                    저장하기
                </span>
                <span className="inline-flex items-center rounded-lg border border-primary-border bg-primary-subtle px-2 py-1 text-[11px] font-extrabold text-primary-strong">
                    획득
                </span>
            </div>
            <p className="mt-3 text-sm font-black text-primary-strong">
                이렇게 보여요
            </p>
        </div>
    );
}

function ThemeDialog({
    theme,
    onClose,
    onApplied,
}: {
    theme: ThemeModel;
    onClose: () => void;
    onApplied: (code: string, purchased: boolean) => void;
}) {
    const titleId = useId();
    const descId = useId();
    const lowId = useId();
    const errorId = useId();
    const balance = useCoinBalance();
    const radioRefs = useRef<(HTMLDivElement | null)[]>([]);
    const busyRef = useRef(false);
    const [busy, setBusy] = useState(false);
    const [chosen, setChosen] = useState(theme.selected);
    const [error, setError] = useState('');
    const [lowFromServer, setLowFromServer] = useState(false);

    const chosenTheme = serviceThemeOf(chosen) ?? SERVICE_THEMES[0];
    const current = chosen === theme.selected;
    const mustBuy = !theme.owned.includes(chosen);
    const low =
        mustBuy &&
        (lowFromServer || (balance !== null && balance < THEME_PRICE));
    const off = busy || current || low;

    const choose = (index: number) => {
        if (busyRef.current) return;
        setChosen(SERVICE_THEMES[index].code);
        setError('');
    };

    const handleKeyDown = (event: React.KeyboardEvent<HTMLDivElement>) => {
        if (busyRef.current) return;
        const index = SERVICE_THEMES.findIndex((t) => t.code === chosen);
        const last = SERVICE_THEMES.length - 1;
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
                      body: JSON.stringify({ kind: 'THEME', code: chosen }),
                  })
                : await fetch('/api/users/me/cosmetics/theme', {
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
            ? '5코인으로 구매 및 적용'
            : '이 테마 적용하기';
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
                내 화면의 색을 바꿔요. 다른 멤버에게는 보이지 않아요.
            </p>
            <p className="sr-only" aria-live="polite">
                {`미리보기: ${chosenTheme.name} 테마의 버튼·탭·배지 모양이에요.`}
            </p>
            <div className="mt-4">
                <ThemePreview theme={chosenTheme} />
            </div>
            <div
                role="radiogroup"
                aria-label={LABEL}
                onKeyDown={handleKeyDown}
                className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-3"
            >
                {SERVICE_THEMES.map((option, index) => {
                    const checked = option.code === chosen;
                    const isCurrent = option.code === theme.selected;
                    const has = theme.owned.includes(option.code);
                    return (
                        <div
                            key={option.code}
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
                            <Swatch theme={option} size="md" />
                            <span className="text-xs leading-4 font-black break-words">
                                {option.name}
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
                                      : '5코인 구매'}
                            </span>
                        </div>
                    );
                })}
            </div>
            {mustBuy && (
                <p className="mt-4 text-xs text-foreground-muted">
                    보유 코인에서 5코인이 차감되고, 환불되지 않아요.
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
                            // 칸을 고르면 꺼짐 ↔ 켜짐이 바뀌는데, 색이 섞이는 동안 글자 대비가 떨어지지 않게 전환을 없앤다.
                            'min-h-11 min-w-0 transition-none! sm:flex-1',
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

/**
 * 테마 타일. 읽기 404거나 테마 부분이 없으면 그리지 않고(구버전), 읽는 중·실패는 같은 크기 틀로 보인다.
 * 읽기는 컬러 타일이 시작한다. 다시 시도는 같은 읽기를 다시 한다.
 */
export function ServiceThemeTile() {
    const cosmetics = useCosmetics();
    const [open, setOpen] = useState(false);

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

    const { theme } = cosmetics;
    if (!theme) return null;
    const selected = serviceThemeOf(theme.selected) ?? SERVICE_THEMES[0];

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
                    <Swatch theme={selected} size="sm" />
                    <span className="min-w-0 text-sm font-black text-foreground-body">
                        {selected.name}
                    </span>
                </span>
                <span className="sr-only">변경하기</span>
            </button>
            {open &&
                createPortal(
                    <ThemeDialog
                        theme={theme}
                        onClose={() => setOpen(false)}
                        onApplied={(code, purchased) => {
                            applyTheme(code, purchased);
                            setOpen(false);
                        }}
                    />,
                    document.body,
                )}
        </>
    );
}
