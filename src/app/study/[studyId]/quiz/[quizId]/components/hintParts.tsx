'use client';

import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import cn from 'classnames';
import Dialog from '@/components/Dialog';
import { ChevronDownIcon, LightbulbIcon } from '@/components/icons';
import {
    primaryButtonClass,
    secondaryButtonClass,
} from '@/components/studyParts';
import type { DeepsHintModel } from '@/types/deeps';
import {
    applySpentBalance,
    useCoinBalance,
} from '@/utils/coinStore';
import { triggerSessionExpired } from '@/utils/sessionExpiredStore';
import { diffWords, hasWordChanges } from '@/utils/wordDiff';
import { failureMessage } from './quizParts';

/*
 * 힌트 최대 3개(#178, docs/stage3-5-design.md 4·5절).
 * - 마감 전 풀이자: aside 힌트 Card 하나에 힌트마다 줄. 사지 않은 줄은 "1코인으로 보기" → 확인 모달 → 구매.
 * - 마감 뒤 풀이자·출제자: 문제 Card 아래 상자 하나("힌트 · 무료 공개" / "등록한 힌트").
 * - 산 힌트가 고쳐졌으면 "수정됨"과 "바뀐 부분 보기"(단어 단위 차이, src/utils/wordDiff.ts).
 */

export const LOW_COINS = '코인이 부족해요.';
const HINT_FAILED = '힌트를 열지 못했어요. 잠시 후 다시 시도해 주세요.';
const BUSY = '처리하는 중…';

/**
 * 꺼진 주 버튼(aria-disabled) 모양: 대비 보정(디자인 1-5).
 * 잔액을 늦게 알아 꺼질 때 색이 천천히 바뀌는 동안 대비가 낮아지지 않게 전환 효과를 뺀다.
 */
export const primaryOffClass =
    'aria-disabled:transition-none aria-disabled:cursor-default aria-disabled:bg-border aria-disabled:text-foreground-secondary aria-disabled:shadow-none aria-disabled:hover:bg-border';
/** 꺼진 보조 버튼(aria-disabled) 모양 */
export const secondaryOffClass =
    'aria-disabled:transition-none aria-disabled:cursor-default aria-disabled:bg-canvas aria-disabled:text-foreground-muted aria-disabled:hover:border-border aria-disabled:hover:bg-canvas';

/** 잔액 부족 이유 줄. 늘 두고 글만 넣고 뺀다(디자인 0-2). */
export function LowCoinsNote({
    id,
    low,
    className,
}: {
    id: string;
    low: boolean;
    className?: string;
}) {
    return (
        <p
            id={id}
            aria-live="polite"
            className={cn('text-xs font-bold text-hint-strong', low && 'mt-2', className)}
        >
            {low ? LOW_COINS : ''}
        </p>
    );
}

/** "수정됨" 표시 */
function ModifiedBadge() {
    return (
        <span className="inline-flex shrink-0 items-center rounded-full bg-surface px-2.5 py-1 text-[10px] font-extrabold text-foreground-secondary">
            수정됨
        </span>
    );
}

const delClass =
    'text-foreground-muted line-through decoration-foreground-muted';
const insClass =
    'text-primary-strong underline decoration-primary-strong decoration-2 underline-offset-2';

/** "바뀐 부분 보기": 산 시점 글 대비 최신 글의 단어 차이(줄마다 따로 펼친다) */
function HintDiff({ before, after }: { before: string; after: string }) {
    const [open, setOpen] = useState(false);
    const diffId = useId();
    const parts = useMemo(() => diffWords(before, after), [before, after]);
    const changed = hasWordChanges(parts);
    return (
        <>
            <button
                type="button"
                aria-expanded={open}
                aria-controls={diffId}
                onClick={() => setOpen((v) => !v)}
                className="mt-2 inline-flex items-center gap-1 text-xs font-bold text-hint-strong hover:cursor-pointer hover:underline"
            >
                <ChevronDownIcon
                    className={cn('size-3.5', open && 'rotate-180')}
                />
                {open ? '바뀐 부분 닫기' : '바뀐 부분 보기'}
            </button>
            <div
                id={diffId}
                hidden={!open}
                className="mt-2 rounded-xl bg-surface p-3"
            >
                {open && (
                    <>
                        <p className="text-xs text-foreground-muted">
                            구매한 때와 달라진 부분이에요.
                        </p>
                        {changed ? (
                            <>
                                <p
                                    aria-hidden="true"
                                    className="mt-1 text-xs text-foreground-muted"
                                >
                                    <span className={delClass}>지운 말</span>
                                    {' · '}
                                    <span className={insClass}>더한 말</span>
                                </p>
                                <p className="mt-2 text-sm leading-6 whitespace-pre-line break-words text-foreground-body">
                                    {parts.map((part, index) => (
                                        <span key={index}>
                                            {part.lead}
                                            {part.kind === 'same' ? (
                                                part.text
                                            ) : part.kind === 'del' ? (
                                                <del className={delClass}>
                                                    <span className="sr-only">
                                                        삭제:{' '}
                                                    </span>
                                                    {part.text}
                                                </del>
                                            ) : (
                                                <ins className={insClass}>
                                                    <span className="sr-only">
                                                        추가:{' '}
                                                    </span>
                                                    {part.text}
                                                </ins>
                                            )}
                                        </span>
                                    ))}
                                </p>
                            </>
                        ) : (
                            <p className="mt-2 text-sm leading-6 text-foreground-body">
                                띄어쓰기나 줄바꿈만 바뀌었어요.
                            </p>
                        )}
                    </>
                )}
            </div>
        </>
    );
}

/** 산 사람에게만: 고쳐졌으면 차이 펼치기(산 시점 글이 없으면 없음) */
function HintChanges({
    hint,
    showChanges,
}: {
    hint: DeepsHintModel;
    showChanges: boolean;
}) {
    if (
        !showChanges ||
        !hint.purchased ||
        !hint.modified ||
        typeof hint.purchasedContent !== 'string' ||
        typeof hint.content !== 'string'
    ) {
        return null;
    }
    return <HintDiff before={hint.purchasedContent} after={hint.content} />;
}

const isModified = (hint: DeepsHintModel, showChanges: boolean) =>
    showChanges && hint.purchased && hint.modified;

/**
 * 문제 Card 아래 힌트 상자 하나("힌트 · 무료 공개" / 출제자 "등록한 힌트").
 * 1개면 지금 상자 그대로(번호 없음), 여러 개면 "힌트 1·2·3" 목록. 글을 아직 받지 못한 힌트는 그리지 않는다.
 */
export function HintListBox({
    title,
    hints,
    showChanges,
}: {
    title: string;
    hints: DeepsHintModel[];
    /** 산 사람에게 "수정됨"·"바뀐 부분 보기"(출제자는 false) */
    showChanges: boolean;
}) {
    const titleId = useId();
    const shown = hints.filter((h) => typeof h.content === 'string');
    if (shown.length === 0) return null;
    const single = hints.length === 1;
    return (
        <section
            aria-labelledby={titleId}
            className="rounded-xl bg-hint-subtle p-4"
        >
            <h2
                id={titleId}
                className="flex flex-wrap items-center gap-2 text-sm font-black text-hint-ink"
            >
                {title}
                {single && isModified(shown[0], showChanges) && <ModifiedBadge />}
            </h2>
            {single ? (
                <>
                    <p className="mt-2 text-sm leading-6 whitespace-pre-line break-words text-hint-strong">
                        {shown[0].content}
                    </p>
                    <HintChanges hint={shown[0]} showChanges={showChanges} />
                </>
            ) : (
                <ol className="mt-2 space-y-3">
                    {shown.map((hint) => (
                        <li key={hint.id}>
                            <h3 className="flex flex-wrap items-center gap-2 text-xs font-black text-hint-ink">
                                <span>{`힌트 ${hint.number}`}</span>
                                {isModified(hint, showChanges) && (
                                    <ModifiedBadge />
                                )}
                            </h3>
                            <p className="mt-1 text-sm leading-6 whitespace-pre-line break-words text-hint-strong">
                                {hint.content}
                            </p>
                            <HintChanges hint={hint} showChanges={showChanges} />
                        </li>
                    ))}
                </ol>
            )}
        </section>
    );
}

/** 힌트 구매 응답의 hint(모양이 맞을 때만) */
function parseOpenedHint(data: unknown): DeepsHintModel | null {
    const hint = (data as { hint?: Partial<DeepsHintModel> } | null)?.hint;
    if (!hint || typeof hint.id !== 'string' || typeof hint.content !== 'string')
        return null;
    return {
        id: hint.id,
        number: typeof hint.number === 'number' ? hint.number : 0,
        content: hint.content,
        purchased: hint.purchased !== false,
        modified: hint.modified === true,
        purchasedContent:
            typeof hint.purchasedContent === 'string'
                ? hint.purchasedContent
                : null,
    };
}

/** 힌트 확인 모달(디자인 5-3). 처음 포커스는 [취소](Dialog 기본). */
function HintConfirmDialog({
    hint,
    single,
    low,
    url,
    onClose,
    onOpened,
    onLow,
    onGone,
}: {
    hint: DeepsHintModel;
    single: boolean;
    low: boolean;
    url: string;
    onClose: () => void;
    onOpened: (next: DeepsHintModel | null, data: unknown) => void;
    onLow: () => void;
    onGone: () => void;
}) {
    const titleId = useId();
    const descId = useId();
    const errorId = useId();
    const lowId = useId();
    const [busy, setBusy] = useState(false);
    const busyRef = useRef(false);
    const [error, setError] = useState('');

    const buy = async () => {
        if (busyRef.current || low) return;
        busyRef.current = true;
        setBusy(true);
        setError('');
        let done = false;
        try {
            const res = await fetch(url, { method: 'POST' });
            if (res.status === 401) {
                triggerSessionExpired();
                return;
            }
            if (!res.ok) {
                const message = await failureMessage(res, HINT_FAILED);
                if (res.status === 409 && message === LOW_COINS) {
                    onLow();
                    return;
                }
                if (res.status === 404) {
                    // 그 힌트가 지워졌으면 모달을 닫고 상세를 다시 읽는다.
                    done = true;
                    onGone();
                    return;
                }
                setError(message);
                return;
            }
            const data: unknown = await res.json().catch(() => null);
            done = true;
            onOpened(parseOpenedHint(data), data);
        } catch {
            setError(HINT_FAILED);
        } finally {
            if (!done) {
                busyRef.current = false;
                setBusy(false);
            }
        }
    };

    const useDescribedBy =
        [low ? lowId : '', error ? errorId : ''].filter(Boolean).join(' ') ||
        undefined;

    return (
        <Dialog
            labelledBy={titleId}
            describedBy={descId}
            onClose={() => {
                if (!busyRef.current) onClose();
            }}
            className="max-w-sm"
        >
            <h2 id={titleId} className="text-xl font-black text-foreground-body">
                {single ? '힌트를 확인할까요?' : `${hint.number}번 힌트를 확인할까요?`}
            </h2>
            <p id={descId} className="mt-2 text-sm leading-6 text-foreground-muted">
                보유 코인에서 1코인이 차감됩니다.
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
                        if (!busyRef.current) onClose();
                    }}
                    className={cn(secondaryButtonClass, secondaryOffClass, 'min-w-0 flex-1')}
                >
                    취소
                </button>
                <button
                    type="button"
                    aria-disabled={busy || low || undefined}
                    aria-describedby={useDescribedBy}
                    onClick={buy}
                    className={cn(primaryButtonClass, primaryOffClass, 'min-w-0 flex-1')}
                >
                    {busy ? BUSY : '1코인 사용'}
                </button>
            </div>
            <LowCoinsNote id={lowId} low={low} className="text-right" />
        </Dialog>
    );
}

const buyClass =
    'shrink-0 rounded-lg bg-surface px-3 py-2 text-xs font-black text-hint-strong shadow-sm hover:cursor-pointer aria-disabled:cursor-default aria-disabled:bg-transparent aria-disabled:text-foreground-secondary aria-disabled:shadow-none aria-disabled:ring-1 aria-disabled:ring-hint-border';

/**
 * 마감 전 풀이자 aside 힌트 Card(디자인 5절). 힌트가 1개면 원본 모양(번호 없음), 여러 개면 Card 하나에 줄.
 * 산 줄은 글을 펼친 채로, 사지 않은 줄은 "1코인으로 보기".
 */
export function HintPurchaseCard({
    hints,
    openUrl,
    onOpened,
    onGone,
}: {
    hints: DeepsHintModel[];
    /** 힌트 구매 BFF 주소 */
    openUrl: (hintId: string) => string;
    /** 산 힌트로 바꾼다(응답 모양이 틀리면 null → 상세를 다시 읽는다) */
    onOpened: (hintId: string, next: DeepsHintModel | null) => void;
    /** 힌트가 지워졌다(404): 상세를 다시 읽는다 */
    onGone: () => void;
}) {
    const cardTitleId = useId();
    const lowId = useId();
    const rowPrefix = useId();
    const balance = useCoinBalance();
    const [lowFromServer, setLowFromServer] = useState(false);
    const low = lowFromServer || (balance !== null && balance < 1);
    const [confirming, setConfirming] = useState<string | null>(null);
    // 산 뒤 포커스를 옮길 힌트 글(구매 버튼이 사라져 Dialog가 돌려줄 곳이 없다)
    const focusHintRef = useRef<string | null>(null);
    const single = hints.length === 1;
    const anyLocked = hints.some((h) => !h.purchased || h.content === null);

    useEffect(() => {
        const id = focusHintRef.current;
        if (!id) return;
        const el = document.getElementById(`${rowPrefix}-text-${id}`);
        if (!el) return;
        focusHintRef.current = null;
        el.focus();
    }, [hints, confirming, rowPrefix]);

    const target = hints.find((h) => h.id === confirming) ?? null;

    const rowTitle = (hint: DeepsHintModel) => `${rowPrefix}-title-${hint.id}`;
    const locked = (hint: DeepsHintModel) =>
        !hint.purchased || typeof hint.content !== 'string';

    const buyButton = (hint: DeepsHintModel) => {
        const textId = `${rowPrefix}-buy-${hint.id}`;
        return (
            <button
                type="button"
                aria-haspopup="dialog"
                aria-labelledby={single ? undefined : `${rowTitle(hint)} ${textId}`}
                aria-describedby={low ? lowId : undefined}
                aria-disabled={low || undefined}
                onClick={() => {
                    if (!low) setConfirming(hint.id);
                }}
                className={buyClass}
            >
                <span id={textId}>1코인으로 보기</span>
            </button>
        );
    };

    const hintText = (hint: DeepsHintModel, className: string) => (
        <p
            id={`${rowPrefix}-text-${hint.id}`}
            tabIndex={-1}
            className={cn(
                'text-sm leading-6 whitespace-pre-line break-words text-hint-strong outline-none',
                className,
            )}
        >
            {hint.content}
        </p>
    );

    return (
        <section
            aria-labelledby={cardTitleId}
            className="min-w-0 rounded-2xl border border-hint-border bg-hint-subtle p-4 shadow-[0_1px_2px_rgb(15_23_42/0.02)]"
        >
            {single ? (
                <>
                    <div className="flex items-center justify-between gap-3">
                        <h2
                            id={cardTitleId}
                            className="flex flex-wrap items-center gap-2 font-black text-hint-ink"
                        >
                            <LightbulbIcon className="size-4" />
                            <span id={rowTitle(hints[0])}>힌트</span>
                            {!locked(hints[0]) && isModified(hints[0], true) && (
                                <ModifiedBadge />
                            )}
                        </h2>
                        {locked(hints[0]) && buyButton(hints[0])}
                    </div>
                    {!locked(hints[0]) && (
                        <>
                            {hintText(hints[0], 'mt-2')}
                            <HintChanges hint={hints[0]} showChanges />
                        </>
                    )}
                </>
            ) : (
                <>
                    <h2
                        id={cardTitleId}
                        className="flex items-center gap-2 font-black text-hint-ink"
                    >
                        <LightbulbIcon className="size-4" />
                        힌트
                        <span className="text-xs font-bold text-hint-strong">
                            {`${hints.length}개`}
                        </span>
                    </h2>
                    <ol className="mt-3 divide-y divide-hint-border">
                        {hints.map((hint) => (
                            <li key={hint.id} className="py-3 first:pt-0 last:pb-0">
                                <div className="flex items-center justify-between gap-3">
                                    <h3 className="flex min-w-0 flex-wrap items-center gap-2 text-sm font-black text-hint-ink">
                                        <span id={rowTitle(hint)}>
                                            {`힌트 ${hint.number}`}
                                        </span>
                                        {!locked(hint) && isModified(hint, true) && (
                                            <ModifiedBadge />
                                        )}
                                    </h3>
                                    {locked(hint) && buyButton(hint)}
                                </div>
                                {!locked(hint) && (
                                    <>
                                        {hintText(hint, 'mt-2')}
                                        <HintChanges hint={hint} showChanges />
                                    </>
                                )}
                            </li>
                        ))}
                    </ol>
                </>
            )}
            {anyLocked && (
                <LowCoinsNote id={lowId} low={low} className="text-right" />
            )}
            {/* aside(lg에서 sticky)가 쌓임 맥락을 만들어 헤더 아래로 깔리지 않게 body에 그린다 */}
            {target &&
                createPortal(
                <HintConfirmDialog
                    key={target.id}
                    hint={target}
                    single={single}
                    low={low}
                    url={openUrl(target.id)}
                    onClose={() => setConfirming(null)}
                    onLow={() => setLowFromServer(true)}
                    onGone={() => {
                        setConfirming(null);
                        onGone();
                    }}
                    onOpened={(next, data) => {
                        applySpentBalance(data);
                        focusHintRef.current = target.id;
                        setConfirming(null);
                        onOpened(target.id, next);
                    }}
                />,
                    document.body,
                )}
        </section>
    );
}
