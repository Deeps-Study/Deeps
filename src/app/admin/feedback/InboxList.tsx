'use client';

import { useEffect, useId, useRef, useState } from 'react';
import cn from 'classnames';
import { dashedBoxClass } from '@/app/study/components/answerCardParts';
import { cardClass } from '@/app/study/components/StudyQuizzes';
import { secondaryOffClass } from '@/app/study/[studyId]/quiz/[quizId]/components/hintParts';
import { skeletonBlock } from '@/app/study/[studyId]/quiz/[quizId]/components/quizParts';
import { secondaryButtonClass } from '@/components/studyParts';
import { FEEDBACK_FAILED, INBOX_TEXT } from '@/constants/feedback';
import { triggerSessionExpired } from '@/utils/sessionExpiredStore';
import {
    parseInboxPage,
    type InboxCounts,
    type InboxPage,
    type InboxView,
    type Opinion,
} from './inboxModel';
import { OpinionCard } from './OpinionCard';

/*
 * #224 의견함 목록 한 탭(docs/onboarding-feedback-design.md 3-1·3-4절).
 * - 처음 20개를 읽고 "더 보기"로 이어 붙인다. 탭이 바뀌거나 다시 누르면 부모가 key로 새로 그린다.
 * - 실패 문구는 서버 문구와 관계없이 늘 정해진 글이다(여는 도중 관리자 권한이 빠진 404 포함). 401은 세션 만료 안내.
 */

const PAGE_SIZE = 20;

/** 실패는 null */
async function fetchPage(
    view: InboxView,
    cursor: string | null,
): Promise<InboxPage | null> {
    const query = new URLSearchParams({ limit: String(PAGE_SIZE) });
    if (view === 'unread') query.set('checked', 'false');
    if (cursor) query.set('cursor', cursor);
    try {
        const res = await fetch(`/api/admin/feedback?${query}`);
        if (res.ok) return parseInboxPage(await res.json().catch(() => null));
        if (res.status === 401) triggerSessionExpired();
    } catch {
        // 네트워크 오류: 정해진 문구
    }
    return null;
}

function InboxSkeletons() {
    return (
        <ul aria-hidden="true" className="space-y-3">
            {[0, 1, 2].map((i) => (
                <li key={i} className={cn(cardClass, 'p-4 sm:p-5')}>
                    <div className={cn(skeletonBlock, 'h-6 w-40')} />
                    <div className={cn(skeletonBlock, 'mt-4 h-4 w-full')} />
                    <div className={cn(skeletonBlock, 'mt-2 h-4 w-2/3')} />
                    <div className={cn(skeletonBlock, 'mt-4 h-3 w-32')} />
                </li>
            ))}
        </ul>
    );
}

type ListState =
    | { status: 'loading' }
    | { status: 'failed'; retrying: boolean; attempt: number }
    | { status: 'ready'; items: Opinion[]; nextCursor: string | null };

interface InboxListProps {
    view: InboxView;
    /** 처음 쪽을 읽은 결과의 개수(실패면 null) */
    onCounts: (counts: InboxCounts | null) => void;
    /** 확인 표시를 저장한 뒤의 안 읽은 수 */
    onUnchecked: (unchecked: number) => void;
}

export function InboxList({ view, onCounts, onUnchecked }: InboxListProps) {
    const headingId = useId();
    const moreErrorId = useId();
    const headingRef = useRef<HTMLHeadingElement>(null);
    const listRef = useRef<HTMLUListElement>(null);
    const [state, setState] = useState<ListState>({ status: 'loading' });
    const busyRef = useRef(false);
    const [loadingMore, setLoadingMore] = useState(false);
    const [moreFailed, setMoreFailed] = useState(false);
    // 더 불러온 뒤 포커스를 옮길 카드 번호
    const focusIndexRef = useRef<number | null>(null);
    // 탭을 옮긴 뒤 늦게 온 응답은 버린다
    const aliveRef = useRef(false);

    /** 처음 쪽을 화면에 넣는다. 넣었으면 true */
    const showFirst = (page: InboxPage | null, attempt: number) => {
        onCounts(page && page.counts);
        setState(
            page
                ? {
                      status: 'ready',
                      items: page.items,
                      nextCursor: page.nextCursor,
                  }
                : { status: 'failed', retrying: false, attempt },
        );
        return page !== null;
    };
    const showFirstRef = useRef(showFirst);

    useEffect(() => {
        let stale = false;
        aliveRef.current = true;
        (async () => {
            const page = await fetchPage(view, null);
            if (!stale) showFirstRef.current(page, 0);
        })();
        return () => {
            stale = true;
            aliveRef.current = false;
        };
    }, [view]);

    useEffect(() => {
        const index = focusIndexRef.current;
        if (index === null) return;
        focusIndexRef.current = null;
        const card = listRef.current?.children[index]?.querySelector('article');
        if (card instanceof HTMLElement) card.focus();
    }, [state]);

    const retry = async () => {
        if (state.status !== 'failed' || busyRef.current) return;
        busyRef.current = true;
        setState({ ...state, retrying: true });
        const page = await fetchPage(view, null);
        busyRef.current = false;
        if (!aliveRef.current) return;
        // attempt가 바뀌면 문구 줄을 새로 그려 실패를 다시 알린다.
        // 성공하면 상자가 사라지므로 포커스를 목록 이름(sr-only h2)으로 옮긴다.
        if (showFirst(page, state.attempt + 1)) headingRef.current?.focus();
    };

    const loadMore = async () => {
        if (state.status !== 'ready' || !state.nextCursor || busyRef.current)
            return;
        busyRef.current = true;
        setLoadingMore(true);
        setMoreFailed(false);
        const page = await fetchPage(view, state.nextCursor);
        busyRef.current = false;
        if (!aliveRef.current) return;
        setLoadingMore(false);
        if (!page) {
            setMoreFailed(true);
            return;
        }
        const seen = new Set(state.items.map((item) => item.id));
        const added = page.items.filter((item) => !seen.has(item.id));
        if (added.length > 0) focusIndexRef.current = state.items.length;
        // 읽는 동안 바뀐 확인 표시를 덮어쓰지 않게 지금 목록에 잇는다
        setState((prev) =>
            prev.status === 'ready'
                ? {
                      status: 'ready',
                      items: [...prev.items, ...added],
                      nextCursor: page.nextCursor,
                  }
                : prev,
        );
    };

    const markChecked = (id: string, checked: boolean, unchecked: number) => {
        onUnchecked(unchecked);
        setState((prev) =>
            prev.status === 'ready'
                ? {
                      ...prev,
                      items: prev.items.map((item) =>
                          item.id === id ? { ...item, checked } : item,
                      ),
                  }
                : prev,
        );
    };

    return (
        <section
            aria-labelledby={headingId}
            aria-busy={state.status === 'loading' || undefined}
        >
            <h2
                id={headingId}
                ref={headingRef}
                tabIndex={-1}
                className="sr-only"
            >
                {INBOX_TEXT.list}
            </h2>
            <p role="status" className="sr-only">
                {state.status === 'loading' ? INBOX_TEXT.loading : ''}
            </p>

            {state.status === 'loading' && <InboxSkeletons />}

            {state.status === 'failed' && (
                <div className={cn(dashedBoxClass, 'p-8 text-center')}>
                    <p
                        key={state.attempt}
                        role="alert"
                        className="font-bold break-keep text-foreground-muted"
                    >
                        {FEEDBACK_FAILED.list}
                    </p>
                    <button
                        type="button"
                        aria-disabled={state.retrying || undefined}
                        onClick={() => void retry()}
                        className={cn(
                            secondaryButtonClass,
                            secondaryOffClass,
                            'mt-4',
                        )}
                    >
                        {state.retrying ? INBOX_TEXT.busy : INBOX_TEXT.retry}
                    </button>
                </div>
            )}

            {state.status === 'ready' && state.items.length === 0 && (
                <p
                    className={cn(
                        dashedBoxClass,
                        'p-8 text-center font-bold break-keep text-foreground-muted',
                    )}
                >
                    {view === 'unread'
                        ? INBOX_TEXT.emptyUnread
                        : INBOX_TEXT.emptyAll}
                </p>
            )}

            {state.status === 'ready' && state.items.length > 0 && (
                <>
                    <ul
                        ref={listRef}
                        aria-labelledby={headingId}
                        className="space-y-3"
                    >
                        {state.items.map((item) => (
                            <li key={item.id}>
                                <OpinionCard item={item} onSaved={markChecked} />
                            </li>
                        ))}
                    </ul>
                    {moreFailed && (
                        <p
                            id={moreErrorId}
                            role="alert"
                            className="mt-4 text-xs leading-5 text-error-hover"
                        >
                            {FEEDBACK_FAILED.more}
                        </p>
                    )}
                    {state.nextCursor && (
                        <button
                            type="button"
                            aria-disabled={loadingMore || undefined}
                            aria-describedby={
                                moreFailed ? moreErrorId : undefined
                            }
                            onClick={() => void loadMore()}
                            className={cn(
                                secondaryButtonClass,
                                secondaryOffClass,
                                'w-full',
                                moreFailed ? 'mt-2' : 'mt-4',
                            )}
                        >
                            {loadingMore ? INBOX_TEXT.busy : INBOX_TEXT.more}
                        </button>
                    )}
                </>
            )}
        </section>
    );
}
