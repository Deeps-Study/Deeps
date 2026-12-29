'use client';

import { useEffect, useId, useRef, useState } from 'react';
import cn from 'classnames';
import { cardClass } from '@/app/study/components/StudyQuizzes';
import { secondaryButtonClass } from '@/components/studyParts';
import { triggerSessionExpired } from '@/utils/sessionExpiredStore';
import { usePurchaseVersion } from '@/utils/cosmeticsStore';
import { useRecoveryVersion } from '@/utils/streakStore';

/*
 * 마이페이지 "코인 내역"(#176, 디자인 안 5절). 새것부터 날짜·이유·증감만 보인다(PM 결정: 대상 없음).
 * 처음 20개, "더 보기"로 다음 20개를 이어 붙이고 포커스를 새로 붙은 첫 줄로 옮긴다.
 * 실패하면 카드 안에 안내와 "다시 시도"(나머지 마이페이지는 그대로), 401이면 세션 만료 흐름.
 */

const PAGE_SIZE = 20;
const KST_OFFSET_MS = 9 * 60 * 60 * 1000;
const QUEST_LEVELS = [1, 3, 5];

const skeletonBlock =
    'animate-pulse rounded-lg bg-surface-muted motion-reduce:animate-none';

interface CoinTransaction {
    id: string;
    amount: number;
    reason: string;
    createdAt: string;
}

interface TransactionPage {
    items: CoinTransaction[];
    nextCursor: string | null;
}

type LoadState =
    | { status: 'loading' }
    | { status: 'error' }
    | { status: 'ready'; items: CoinTransaction[]; nextCursor: string | null };

/** 응답 { items, nextCursor }. 모양이 틀리면 null(실패로 본다). 필요한 네 칸만 남긴다. */
function parsePage(data: unknown): TransactionPage | null {
    const body = data as { items?: unknown; nextCursor?: unknown } | null;
    if (!body || !Array.isArray(body.items)) return null;
    const items = body.items
        .filter(
            (t) =>
                typeof t?.id === 'string' &&
                typeof t?.amount === 'number' &&
                Number.isFinite(t.amount) &&
                typeof t?.reason === 'string' &&
                typeof t?.createdAt === 'string' &&
                !Number.isNaN(Date.parse(t.createdAt)),
        )
        .map((t) => ({
            id: t.id as string,
            amount: t.amount as number,
            reason: t.reason as string,
            createdAt: t.createdAt as string,
        }));
    const nextCursor =
        typeof body.nextCursor === 'string' && body.nextCursor
            ? body.nextCursor
            : null;
    return { items, nextCursor };
}

/** 받은 시각을 한국 시간 "YYYY.MM.DD HH:mm"으로 */
function formatStamp(iso: string) {
    const d = new Date(Date.parse(iso) + KST_OFFSET_MS).toISOString();
    return `${d.slice(0, 4)}.${d.slice(5, 7)}.${d.slice(8, 10)} ${d.slice(11, 16)}`;
}

/** 이유 글. 퀘스트 줄의 N은 지금 규칙(단계 1·3·5 = 1·3·5코인)대로 amount로 센다. */
function reasonText({ reason, amount }: CoinTransaction) {
    const level = QUEST_LEVELS.includes(amount) ? ` ${amount}회 달성` : '';
    switch (reason) {
        case 'DEEPS_CREATED':
            return '문제 출제';
        case 'ANSWER_SUBMITTED':
            return '답변 작성';
        case 'QUEST_CREATE':
            return `월간 퀘스트 · 문제 출제${level}`;
        case 'QUEST_SOLVE':
            return `월간 퀘스트 · 문제 풀기${level}`;
        // #178: 힌트 구매(힌트 번호 없음)·마감 후 풀기
        case 'HINT_OPEN':
            return '힌트 열람';
        case 'LATE_SOLVE':
            return '마감 후 풀기';
        // #203: 연속 학습 복구(10코인)
        case 'STREAK_RECOVERY':
            return '연속 학습 복구';
        // #206: 닉네임 컬러 구매(1코인)
        case 'NICKNAME_COLOR_PURCHASE':
            return '닉네임 컬러 구매';
        // #207: 서비스 테마 구매(5코인)
        case 'THEME_PURCHASE':
            return '서비스 테마 구매';
        // #217: 코인 현상금
        case 'BOUNTY_BET':
            return '현상금 걸기';
        case 'BOUNTY_ENTRY':
            return '현상금 참여';
        case 'BOUNTY_ENTRY_INCOME':
            return '현상금 입장료';
        case 'BOUNTY_PRIZE':
            return '현상금 상금';
        case 'BOUNTY_REFUND':
            return '현상금 회수';
        default:
            return amount >= 0 ? '코인 받음' : '코인 사용';
    }
}

/** 증감: 얻음 "+1", 씀 "−1"(빼기 기호). 색만으로 구분하지 않는다. */
function deltaText(amount: number) {
    if (amount > 0) return `+${amount}`;
    if (amount < 0) return `−${Math.abs(amount)}`;
    return '0';
}

/** 401이면 'unauthorized', 실패면 null */
async function fetchPage(
    cursor: string | null,
): Promise<TransactionPage | 'unauthorized' | null> {
    const query = new URLSearchParams({ limit: String(PAGE_SIZE) });
    if (cursor) query.set('cursor', cursor);
    try {
        const res = await fetch(`/api/users/me/coin-transactions?${query}`);
        if (res.status === 401) return 'unauthorized';
        if (!res.ok) return null;
        return parsePage(await res.json());
    } catch {
        return null;
    }
}

function ListSkeleton() {
    return (
        <div aria-busy="true" className="mt-4 space-y-4">
            <span className="sr-only">불러오는 중</span>
            {[0, 1, 2].map((i) => (
                <div key={i} className="flex items-center gap-3">
                    <div className="flex-1">
                        <div className={cn(skeletonBlock, 'h-4 w-32')} />
                        <div className={cn(skeletonBlock, 'mt-1.5 h-3 w-24')} />
                    </div>
                    <div className={cn(skeletonBlock, 'h-4 w-8')} />
                </div>
            ))}
        </div>
    );
}

export function CoinHistory() {
    const headingId = useId();
    const [state, setState] = useState<LoadState>({ status: 'loading' });
    const [loadKey, setLoadKey] = useState(0);
    // 연속 학습을 복구하면 새로고침 없이 다시 읽는다(#203)
    const recoveryVersion = useRecoveryVersion();
    // 닉네임 컬러를 사도 같다(#206)
    const purchaseVersion = usePurchaseVersion();
    const [loadingMore, setLoadingMore] = useState(false);
    const loadingMoreRef = useRef(false);
    const [moreFailed, setMoreFailed] = useState(false);
    const listRef = useRef<HTMLUListElement>(null);
    // 더 불러온 뒤 포커스를 옮길 줄 번호
    const [focusIndex, setFocusIndex] = useState<number | null>(null);

    useEffect(() => {
        let isStale = false;
        (async () => {
            const page = await fetchPage(null);
            if (isStale) return;
            if (page === 'unauthorized') {
                setState({ status: 'error' });
                triggerSessionExpired();
                return;
            }
            setState(page ? { status: 'ready', ...page } : { status: 'error' });
        })();
        return () => {
            isStale = true;
        };
    }, [loadKey, recoveryVersion, purchaseVersion]);

    useEffect(() => {
        if (focusIndex === null) return;
        const row = listRef.current?.children[focusIndex];
        if (row instanceof HTMLElement) row.focus();
    }, [focusIndex, state]);

    const retry = () => {
        setState({ status: 'loading' });
        setLoadKey((key) => key + 1);
    };

    const loadMore = async () => {
        if (state.status !== 'ready' || !state.nextCursor) return;
        if (loadingMoreRef.current) return;
        loadingMoreRef.current = true;
        setLoadingMore(true);
        setMoreFailed(false);
        const page = await fetchPage(state.nextCursor);
        loadingMoreRef.current = false;
        setLoadingMore(false);
        if (page === 'unauthorized') {
            triggerSessionExpired();
            return;
        }
        if (!page) {
            setMoreFailed(true);
            return;
        }
        const start = state.items.length;
        const seen = new Set(state.items.map((t) => t.id));
        setState({
            status: 'ready',
            items: [
                ...state.items,
                ...page.items.filter((t) => !seen.has(t.id)),
            ],
            nextCursor: page.nextCursor,
        });
        setFocusIndex(start);
    };

    return (
        <section aria-labelledby={headingId} className={cn(cardClass, 'p-6')}>
            <h3
                id={headingId}
                className="text-base font-black text-foreground-body"
            >
                코인 내역
            </h3>
            <p className="mt-1 text-sm text-foreground-muted">
                받은 코인과 쓴 코인을 최근 순서로 보여 줘요.
            </p>

            {state.status === 'loading' && <ListSkeleton />}

            {state.status === 'error' && (
                <div className="mt-4 rounded-xl border border-dashed border-border p-6 text-center">
                    <p className="text-sm font-bold text-foreground-muted">
                        코인 내역을 불러오지 못했어요.
                    </p>
                    <button
                        type="button"
                        onClick={retry}
                        className={cn(secondaryButtonClass, 'mt-3')}
                    >
                        다시 시도
                    </button>
                </div>
            )}

            {state.status === 'ready' && state.items.length === 0 && (
                <p className="mt-4 rounded-xl bg-canvas p-5 text-center text-sm leading-6 break-keep text-foreground-muted">
                    아직 코인 내역이 없어요. 문제를 내거나 답변을 작성하면
                    코인을 받아요.
                </p>
            )}

            {state.status === 'ready' && state.items.length > 0 && (
                <>
                    <ul
                        ref={listRef}
                        className="mt-4 divide-y divide-surface-muted"
                    >
                        {state.items.map((t) => (
                            <li
                                key={t.id}
                                tabIndex={-1}
                                className="flex items-center gap-3 py-3 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary-strong"
                            >
                                <div className="min-w-0 flex-1">
                                    <p className="text-sm font-bold break-keep text-foreground-body">
                                        {reasonText(t)}
                                    </p>
                                    <p className="mt-0.5 text-xs text-foreground-muted">
                                        <time dateTime={t.createdAt}>
                                            {formatStamp(t.createdAt)}
                                        </time>
                                    </p>
                                </div>
                                <span
                                    className={cn(
                                        'shrink-0 text-sm font-black tabular-nums',
                                        t.amount > 0
                                            ? 'text-primary-strong'
                                            : 'text-foreground-secondary',
                                    )}
                                >
                                    {deltaText(t.amount)}
                                    <span className="sr-only"> 코인</span>
                                </span>
                            </li>
                        ))}
                    </ul>
                    {state.nextCursor && (
                        <button
                            type="button"
                            onClick={() => void loadMore()}
                            aria-disabled={loadingMore || undefined}
                            className={cn(
                                secondaryButtonClass,
                                'mt-4 w-full aria-disabled:cursor-default aria-disabled:opacity-60',
                            )}
                        >
                            {loadingMore ? '불러오는 중…' : '더 보기'}
                        </button>
                    )}
                    {moreFailed && (
                        <p role="alert" className="mt-2 text-xs text-error">
                            코인 내역을 더 불러오지 못했어요.
                        </p>
                    )}
                </>
            )}
        </section>
    );
}
