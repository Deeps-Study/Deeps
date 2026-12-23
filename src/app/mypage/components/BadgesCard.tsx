'use client';

import { useCallback, useEffect, useId, useRef, useState } from 'react';
import cn from 'classnames';
import { cardClass } from '@/app/study/components/StudyQuizzes';
import { PinIcon } from '@/components/icons';
import { secondaryButtonClass } from '@/components/studyParts';
import { BadgeIcon } from '@/components/BadgeIcon';
import { triggerSessionExpired } from '@/utils/sessionExpiredStore';

/*
 * 마이페이지 "내 배지"(#203, docs/stage3-11-designer-answers.md 2·3·5·6·10절).
 * - 10칸은 백엔드가 준 순서 그대로. 획득(연한 초록)·대표(굵은 초록 테두리 + 링 + 핀)·미획득(점선)은 색 말고 글·모양으로도 구분한다.
 * - 떠 있는 툴팁 대신 그리드 아래 정보 칸 하나(aria-live)에 이름·조건·획득일을 보인다(hover·포커스·누름).
 * - 획득한 배지를 누르면 바로 대표가 바뀌고 서버에 저장한다. 대표를 다시 누르면 해제. 실패하면 이전 대표로 돌린다.
 * - 읽기 404는 카드를 그리지 않고, 그 밖의 실패는 카드 안 "배지를 불러오지 못했어요." + 다시 시도.
 */

const BADGE_TOTAL = 10;
const PIN_FAILED = '대표 배지를 바꾸지 못했어요. 잠시 후 다시 시도해 주세요.';
const INFO_DEFAULT = '배지를 누르면 조건과 획득일이 여기에 보여요.';
const KST_OFFSET_MS = 9 * 60 * 60 * 1000;

interface Badge {
    code: string;
    name: string;
    condition: string;
    earned: boolean;
    awardedAt: string | null;
}

type LoadState =
    | { status: 'loading' }
    | { status: 'hidden' }
    | { status: 'error' }
    | { status: 'ready'; badges: Badge[]; pinned: string | null };

/** 응답 { badges, pinnedBadge }. 모양이 틀리면 null(실패로 본다) */
function parseBadges(
    data: unknown,
): { badges: Badge[]; pinned: string | null } | null {
    const body = data as { badges?: unknown; pinnedBadge?: unknown } | null;
    if (!body || !Array.isArray(body.badges)) return null;
    const badges: Badge[] = [];
    for (const b of body.badges) {
        if (
            typeof b?.code !== 'string' ||
            typeof b?.name !== 'string' ||
            typeof b?.condition !== 'string'
        ) {
            return null;
        }
        const earned = b.earned === true;
        badges.push({
            code: b.code,
            name: b.name,
            condition: b.condition,
            earned,
            awardedAt:
                earned &&
                typeof b.awardedAt === 'string' &&
                !Number.isNaN(Date.parse(b.awardedAt))
                    ? b.awardedAt
                    : null,
        });
    }
    if (badges.length === 0) return null;
    const pinned =
        typeof body.pinnedBadge === 'string' &&
        badges.some((b) => b.code === body.pinnedBadge && b.earned)
            ? body.pinnedBadge
            : null;
    return { badges, pinned };
}

/** 획득 시각을 한국 날짜 "YYYY. MM. DD"로 */
function formatDate(iso: string) {
    const d = new Date(Date.parse(iso) + KST_OFFSET_MS).toISOString();
    return `${d.slice(0, 4)}. ${d.slice(5, 7)}. ${d.slice(8, 10)}`;
}

function acquiredText(badge: Badge) {
    if (!badge.earned) return '아직 획득하지 않았어요';
    return badge.awardedAt ? `${formatDate(badge.awardedAt)} 획득` : '획득함';
}

function BadgeCell({
    badge,
    pinned,
    pending,
    onPick,
    onShow,
    onHide,
}: {
    badge: Badge;
    pinned: boolean;
    pending: boolean;
    onPick: () => void;
    onShow: () => void;
    onHide: () => void;
}) {
    const { earned } = badge;
    return (
        <button
            type="button"
            aria-pressed={earned ? pinned : undefined}
            aria-disabled={earned ? pending || undefined : true}
            onClick={onPick}
            onMouseEnter={onShow}
            onMouseLeave={onHide}
            onFocus={onShow}
            onBlur={onHide}
            className={cn(
                'relative flex min-h-[100px] min-w-0 flex-col items-center gap-2 rounded-xl border-2 p-2 text-center hover:cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus',
                !earned && 'border-dashed border-border-strong bg-surface',
                earned && !pinned && 'border-primary-border bg-primary-subtle',
                pinned &&
                    'border-primary-strong bg-primary-subtle ring-2 ring-primary-border',
            )}
        >
            <span
                aria-hidden="true"
                className={cn(
                    'grid size-10 shrink-0 place-items-center rounded-full',
                    earned
                        ? 'bg-surface text-primary-strong'
                        : 'bg-surface-muted text-foreground-muted',
                )}
            >
                <BadgeIcon code={badge.code} className="size-5" />
            </span>
            <span
                className={cn(
                    'flex min-h-8 items-center text-[11px] leading-4 font-black break-keep',
                    earned ? 'text-foreground-body' : 'text-foreground-muted',
                )}
            >
                {badge.name}
            </span>
            {pinned && (
                <PinIcon className="absolute top-1 right-1 size-4 text-primary-strong" />
            )}
            <span className="sr-only">
                {`조건, ${badge.condition}, ${
                    earned
                        ? `${badge.awardedAt ? `획득함 ${formatDate(badge.awardedAt)}` : '획득함'}${pinned ? ', 대표 배지' : ''}`
                        : '아직 획득하지 않았어요'
                }`}
            </span>
        </button>
    );
}

function GridSkeleton() {
    return (
        <div
            aria-busy="true"
            className="mt-4 grid grid-cols-3 gap-2 sm:grid-cols-4 sm:gap-3"
        >
            <span className="sr-only">불러오는 중</span>
            {Array.from({ length: BADGE_TOTAL }, (_, i) => (
                <div
                    key={i}
                    className="h-[100px] animate-pulse rounded-xl bg-surface-muted motion-reduce:animate-none"
                />
            ))}
        </div>
    );
}

export function BadgesCard() {
    const headingId = useId();
    const [state, setState] = useState<LoadState>({ status: 'loading' });
    const [loadKey, setLoadKey] = useState(0);
    // 정보 칸: 마우스·키보드 포커스(hover)와 누름(picked)
    const [hover, setHover] = useState<string | null>(null);
    const [picked, setPicked] = useState<string | null>(null);
    const [pendingCode, setPendingCode] = useState<string | null>(null);
    const [pinError, setPinError] = useState(false);
    const busyRef = useRef(false);

    useEffect(() => {
        let isStale = false;
        (async () => {
            let next: LoadState = { status: 'error' };
            try {
                const res = await fetch('/api/users/me/badges');
                if (res.status === 404) {
                    next = { status: 'hidden' };
                } else if (res.ok) {
                    const parsed = parseBadges(await res.json().catch(() => null));
                    if (parsed) next = { status: 'ready', ...parsed };
                }
            } catch {
                next = { status: 'error' };
            }
            if (!isStale) setState(next);
        })();
        return () => {
            isStale = true;
        };
    }, [loadKey]);

    const retry = () => {
        setState({ status: 'loading' });
        setLoadKey((key) => key + 1);
    };

    const pick = useCallback(
        async (code: string) => {
            if (state.status !== 'ready' || busyRef.current) return;
            const badge = state.badges.find((b) => b.code === code);
            setPicked(code);
            if (!badge?.earned) return;
            busyRef.current = true;
            const before = state.pinned;
            const next = before === code ? null : code;
            setPinError(false);
            setPendingCode(code);
            setState({ ...state, pinned: next });
            let ok = false;
            try {
                const res = await fetch('/api/users/me/badges/pinned', {
                    method: 'PUT',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ code: next }),
                });
                if (res.status === 401) triggerSessionExpired();
                ok = res.ok;
            } catch {
                ok = false;
            }
            busyRef.current = false;
            setPendingCode(null);
            if (!ok) {
                // 이전 대표로 돌리고 안내한다.
                setState((current) =>
                    current.status === 'ready'
                        ? { ...current, pinned: before }
                        : current,
                );
                setPinError(true);
            }
        },
        [state],
    );

    if (state.status === 'hidden') return null;

    const ready = state.status === 'ready' ? state : null;
    const earnedCount = ready ? ready.badges.filter((b) => b.earned).length : 0;
    const shownCode = hover ?? picked;
    const shown = ready?.badges.find((b) => b.code === shownCode) ?? null;

    return (
        <section
            aria-labelledby={headingId}
            className={cn(cardClass, 'p-4 sm:p-6')}
        >
            <div className="flex items-center justify-between gap-2">
                <h2
                    id={headingId}
                    className="text-lg font-black text-foreground-body"
                >
                    내 배지
                </h2>
                {ready && (
                    <span className="text-xs font-bold whitespace-nowrap tabular-nums text-foreground-muted">
                        {`${earnedCount} / ${BADGE_TOTAL} 달성`}
                    </span>
                )}
            </div>

            {state.status === 'loading' && <GridSkeleton />}

            {state.status === 'error' && (
                <div className="mt-4">
                    <p className="text-sm text-foreground-muted">
                        배지를 불러오지 못했어요.
                    </p>
                    <button
                        type="button"
                        onClick={retry}
                        className={cn(secondaryButtonClass, 'mt-3 min-h-11')}
                    >
                        다시 시도
                    </button>
                </div>
            )}

            {ready && (
                <>
                    <p className="mt-1 text-xs text-foreground-muted">
                        획득한 배지를 눌러 프로필에 표시할 대표 배지 하나를 고정하세요. 대표
                        배지를 다시 누르면 해제돼요.
                    </p>
                    <div className="mt-4 grid grid-cols-3 gap-2 sm:grid-cols-4 sm:gap-3">
                        {ready.badges.map((badge) => (
                            <BadgeCell
                                key={badge.code}
                                badge={badge}
                                pinned={ready.pinned === badge.code}
                                pending={pendingCode === badge.code}
                                onPick={() => void pick(badge.code)}
                                onShow={() => setHover(badge.code)}
                                onHide={() => setHover(null)}
                            />
                        ))}
                    </div>
                    <div
                        aria-live="polite"
                        className="mt-4 min-h-24 rounded-xl bg-surface-muted p-3 sm:min-h-16"
                    >
                        {shown ? (
                            <>
                                <p className="text-sm font-black text-foreground-body">
                                    {shown.name}
                                </p>
                                <p className="mt-1 text-xs text-foreground-secondary">
                                    {`${shown.condition} · ${acquiredText(shown)}`}
                                    {ready.pinned === shown.code &&
                                        ' 대표 배지예요. 다시 누르면 해제돼요.'}
                                </p>
                            </>
                        ) : (
                            <p className="text-xs text-foreground-secondary">
                                {INFO_DEFAULT}
                            </p>
                        )}
                    </div>
                    {pinError && (
                        <p role="alert" className="mt-2 text-xs text-error">
                            {PIN_FAILED}
                        </p>
                    )}
                </>
            )}
        </section>
    );
}
