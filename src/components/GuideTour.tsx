'use client';

import {
    useCallback,
    useEffect,
    useId,
    useLayoutEffect,
    useRef,
    useState,
    useSyncExternalStore,
} from 'react';
import {
    GUIDE_SEEN_KEY,
    GUIDE_SEEN_VALUE,
    GUIDE_STEPS,
    GUIDE_TEXT,
    type GuidePlacement,
} from '@/constants/guideTour';
import { primaryButtonClass, secondaryButtonClass } from './studyParts';

/*
 * 초기 안내(둘러보기, #223). 홈의 실제 버튼을 하나씩 밝게 짚고 말풍선으로 설명한다(디자인 1-3~1-7절).
 * - 막(data-guide-overlay, z 45)이 뒤 화면 클릭을 모두 막는다. 구멍(data-guide-hole)은 대상 + 사방 6px이고
 *   큰 그림자로 구멍 밖을 어둡게 칠한다. 대상이 없으면 구멍 없이 막만 칠하고 말풍선을 가운데에 둔다.
 * - 말풍선(z 46)은 role="dialog" aria-modal. 단계가 바뀔 때마다 포커스를 상자로 옮겨 새 제목·본문을 읽게 한다.
 * - 매 화면 갱신마다 대상을 다시 재서(창 크기·폭 경계·배지 늦게 뜸·스크롤) 구멍과 말풍선을 맞춘다.
 * - 본 기록은 "건너뛰기"·Esc·"시작하기"에서만 남긴다. 저장소가 막힌 브라우저에서는 조용히 넘어간다.
 */

const WIDE_QUERY = '(min-width: 1024px)';
const HOLE_PAD = 6;
const GAP = 12;
const EDGE = 16;

export type GuideCloseReason = 'skip' | 'finish';

interface GuideTourProps {
    onClose: (reason: GuideCloseReason) => void;
}

function subscribeWide(listener: () => void) {
    const query = window.matchMedia(WIDE_QUERY);
    query.addEventListener('change', listener);
    return () => query.removeEventListener('change', listener);
}
const getWide = () => window.matchMedia(WIDE_QUERY).matches;
const getWideServer = () => true;

/** 본 기록을 남긴다. 저장소를 못 쓰면 남기지 않는다(오류 없이). */
export function markGuideSeen() {
    try {
        window.localStorage.setItem(GUIDE_SEEN_KEY, GUIDE_SEEN_VALUE);
    } catch {
        // 저장소가 막힌 브라우저: 기록 없이 닫는다.
    }
}

/** 이 기기에서 안내를 봤는지. 저장소를 못 읽으면 null(자동 시작하지 않는다). */
export function readGuideSeen(): boolean | null {
    try {
        return window.localStorage.getItem(GUIDE_SEEN_KEY) === GUIDE_SEEN_VALUE;
    } catch {
        return null;
    }
}

const FOCUSABLE = 'button:not([disabled])';

interface Rect {
    left: number;
    top: number;
    width: number;
    height: number;
}

interface Layout {
    hole: Rect | null;
    left: number;
    top: number;
}

function targetRect(key: string): DOMRect | null {
    const el = document.querySelector(`[data-guide-target="${key}"]`);
    if (!el) return null;
    const r = el.getBoundingClientRect();
    return r.width > 0 && r.height > 0 ? r : null;
}

function clamp(value: number, min: number, max: number) {
    return Math.max(min, Math.min(value, max));
}

/** 표의 방향에 대상과 12px 띄우고, 자리가 모자라면 뒤집고, 화면 가장자리 16px 안으로 밀어 넣는다(1-4절) */
function placeBubble(
    t: DOMRect | null,
    placement: GuidePlacement,
    w: number,
    h: number,
    vw: number,
    vh: number,
) {
    if (!t) return { left: (vw - w) / 2, top: (vh - h) / 2 };
    let left: number;
    let top: number;
    if (placement === 'right') {
        left = t.right + GAP;
        if (left + w > vw - EDGE && t.left - GAP - w >= EDGE) left = t.left - GAP - w;
        top = t.top;
    } else {
        top = t.bottom + GAP;
        if (top + h > vh - EDGE && t.top - GAP - h >= EDGE) top = t.top - GAP - h;
        left = placement === 'bottom-start' ? t.left : t.right - w;
    }
    return {
        left: clamp(left, EDGE, Math.max(EDGE, vw - EDGE - w)),
        top: clamp(top, EDGE, Math.max(EDGE, vh - EDGE - h)),
    };
}

export default function GuideTour({ onClose }: GuideTourProps) {
    const [step, setStep] = useState(0);
    const wide = useSyncExternalStore(subscribeWide, getWide, getWideServer);
    const [layout, setLayout] = useState<Layout | null>(null);
    const bubbleRef = useRef<HTMLDivElement>(null);
    const stepRef = useRef(step);
    const onCloseRef = useRef(onClose);
    const baseId = useId();
    const titleId = `${baseId}-title`;
    const bodyId = `${baseId}-body`;
    const whereId = `${baseId}-where`;

    const total = GUIDE_STEPS.length;
    const current = GUIDE_STEPS[step];
    const target = wide ? current.wide : current.narrow;
    const body =
        !wide && current.narrowExtra
            ? `${current.body} ${current.narrowExtra}`
            : current.body;
    const isLast = step === total - 1;

    useEffect(() => {
        stepRef.current = step;
        onCloseRef.current = onClose;
    });

    const close = useCallback((reason: GuideCloseReason) => {
        markGuideSeen();
        onCloseRef.current(reason);
    }, []);

    const goNext = useCallback(() => {
        if (stepRef.current >= GUIDE_STEPS.length - 1) {
            close('finish');
            return;
        }
        stepRef.current += 1;
        setStep(stepRef.current);
    }, [close]);

    const goPrev = useCallback(() => {
        if (stepRef.current <= 0) return;
        stepRef.current -= 1;
        setStep(stepRef.current);
    }, []);

    // 처음 열릴 때와 단계가 바뀔 때 포커스는 말풍선 상자
    useEffect(() => {
        bubbleRef.current?.focus({ preventScroll: true });
    }, [step]);

    // 대상이 보이는 칸(헤더 아래) 밖이면 가운데로 옮긴다. 움직임 줄이기면 바로.
    useEffect(() => {
        const el = document.querySelector(`[data-guide-target="${target.target}"]`);
        if (!el) return;
        const r = el.getBoundingClientRect();
        const headerBottom = document.querySelector('header')?.getBoundingClientRect().bottom ?? 0;
        if (r.top >= headerBottom && r.bottom <= window.innerHeight) return;
        const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
        el.scrollIntoView({ block: 'center', behavior: reduce ? 'auto' : 'smooth' });
    }, [target.target]);

    // 매 화면 갱신마다 대상과 말풍선 크기를 재서, 바뀐 때만 다시 그린다.
    useLayoutEffect(() => {
        let frame = 0;
        let last = '';
        const measure = () => {
            const bubble = bubbleRef.current;
            if (bubble) {
                const t = targetRect(target.target);
                const vw = document.documentElement.clientWidth;
                const vh = window.innerHeight;
                let placement = target.placement;
                if (target.target === 'create' && vw < 640) placement = 'bottom-start';
                const pos = placeBubble(t, placement, bubble.offsetWidth, bubble.offsetHeight, vw, vh);
                const next: Layout = {
                    hole: t
                        ? {
                              left: t.left - HOLE_PAD,
                              top: t.top - HOLE_PAD,
                              width: t.width + HOLE_PAD * 2,
                              height: t.height + HOLE_PAD * 2,
                          }
                        : null,
                    left: Math.round(pos.left),
                    top: Math.round(pos.top),
                };
                const key = JSON.stringify(next);
                if (key !== last) {
                    last = key;
                    setLayout(next);
                }
            }
            frame = requestAnimationFrame(measure);
        };
        measure();
        return () => cancelAnimationFrame(frame);
    }, [target.target, target.placement]);

    // 안내 중 뒤 본문 스크롤을 막는다(서랍과 같은 방식). 닫히면 원래 값으로 돌린다.
    useEffect(() => {
        const root = document.documentElement;
        const previousOverflow = root.style.overflow;
        const previousPaddingRight = root.style.paddingRight;
        const gutter = Math.max(0, window.innerWidth - root.clientWidth);
        root.style.overflow = 'hidden';
        if (gutter > 0) {
            const base = parseFloat(getComputedStyle(root).paddingRight) || 0;
            root.style.paddingRight = `${base + gutter}px`;
        }
        return () => {
            root.style.overflow = previousOverflow;
            root.style.paddingRight = previousPaddingRight;
        };
    }, []);

    // 키보드: → 다음(마지막은 시작하기), ← 이전, Esc 건너뛰기, Tab은 말풍선 버튼만 돈다.
    // 안내 위에 알림창 같은 다른 창이 뜨면 그 창의 키 처리에 맡긴다.
    useEffect(() => {
        const onKeyDown = (e: KeyboardEvent) => {
            const bubble = bubbleRef.current;
            if (!bubble) return;
            const others = Array.from(
                document.querySelectorAll('[role="dialog"], [role="alertdialog"]'),
            ).some((el) => el !== bubble);
            if (others) return;
            if (e.key === 'Escape') {
                e.preventDefault();
                close('skip');
                return;
            }
            if (e.key === 'ArrowRight') {
                e.preventDefault();
                goNext();
                return;
            }
            if (e.key === 'ArrowLeft') {
                e.preventDefault();
                goPrev();
                return;
            }
            if (e.key !== 'Tab') return;
            const items = Array.from(bubble.querySelectorAll<HTMLElement>(FOCUSABLE));
            if (items.length === 0) {
                e.preventDefault();
                return;
            }
            const first = items[0];
            const lastItem = items[items.length - 1];
            const active = document.activeElement;
            const onItem = active instanceof HTMLElement && items.includes(active);
            if (e.shiftKey && (!onItem || active === first)) {
                e.preventDefault();
                lastItem.focus();
            } else if (!e.shiftKey && (!onItem || active === lastItem)) {
                e.preventDefault();
                first.focus();
            }
        };
        document.addEventListener('keydown', onKeyDown);
        return () => document.removeEventListener('keydown', onKeyDown);
    }, [close, goNext, goPrev]);

    const hole = layout?.hole ?? null;

    return (
        <>
            <div data-guide-overlay="" aria-hidden="true" className={`fixed inset-0 z-[45] ${hole ? '' : 'bg-inverse/45'}`}>
                {hole && (
                    <div
                        data-guide-hole=""
                        className="absolute rounded-2xl shadow-[0_0_0_200vmax_color-mix(in_oklab,var(--color-inverse)_45%,transparent)] ring-2 ring-surface transition-[top,left,width,height] duration-200 motion-reduce:transition-none"
                        style={hole}
                    />
                )}
            </div>
            <div
                ref={bubbleRef}
                role="dialog"
                aria-modal="true"
                aria-labelledby={titleId}
                aria-describedby={`${bodyId} ${whereId}`}
                tabIndex={-1}
                style={{ left: layout?.left ?? 0, top: layout?.top ?? 0 }}
                className="fixed z-[46] w-[min(20rem,calc(100vw-2rem))] rounded-2xl bg-surface p-5 text-foreground-body shadow-2xl outline-none"
            >
                <div className="flex items-center justify-between gap-3">
                    <p aria-hidden="true" className="text-xs font-extrabold tabular-nums text-primary-strong">
                        {GUIDE_TEXT.progress(step + 1, total)}
                    </p>
                    <span className="sr-only">{GUIDE_TEXT.progressSr(step + 1, total)}</span>
                    <div aria-hidden="true" className="flex gap-1">
                        {GUIDE_STEPS.map((s, i) => (
                            <span
                                key={s.title}
                                className={`h-1 w-4 rounded-full ${i <= step ? 'bg-primary-strong' : 'bg-surface-muted'}`}
                            />
                        ))}
                    </div>
                </div>
                <h2 id={titleId} className="mt-3 text-lg font-black break-keep text-foreground-strong">
                    {current.title}
                </h2>
                <p id={bodyId} className="mt-2 text-sm leading-6 break-keep text-foreground-secondary">
                    {body}
                </p>
                <p id={whereId} className="sr-only">
                    {`${GUIDE_TEXT.wherePrefix} ${target.where}`}
                </p>
                <div className="mt-5 flex flex-wrap items-center justify-end gap-2">
                    {!isLast && (
                        <button
                            type="button"
                            onClick={() => close('skip')}
                            className="mr-auto min-h-10 rounded-xl px-2 text-sm font-bold whitespace-nowrap text-foreground-muted hover:cursor-pointer hover:text-foreground"
                        >
                            {GUIDE_TEXT.skip}
                        </button>
                    )}
                    {step > 0 && (
                        <button type="button" onClick={goPrev} className={`${secondaryButtonClass} whitespace-nowrap`}>
                            {GUIDE_TEXT.prev}
                        </button>
                    )}
                    <button type="button" onClick={goNext} className={`${primaryButtonClass} whitespace-nowrap`}>
                        {isLast ? GUIDE_TEXT.start : GUIDE_TEXT.next}
                    </button>
                </div>
            </div>
        </>
    );
}
