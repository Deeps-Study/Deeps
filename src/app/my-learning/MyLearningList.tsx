'use client';

import { useEffect, useId, useRef, useState } from 'react';
import Link from 'next/link';
import cn from 'classnames';
import { StatusBadge, secondaryButtonClass } from '@/components/studyParts';
import { triggerSessionExpired } from '@/utils/sessionExpiredStore';
import { cardClass } from '@/app/study/components/StudyQuizzes';
import {
    AnswerBadge,
    CardMeta,
    CardSkeletons,
    CardTitle,
    PreviewBox,
    cardLinkClass,
    dashedBoxClass,
    previewOf,
} from '@/app/study/components/answerCardParts';
import { secondaryOffClass } from '@/app/study/[studyId]/quiz/[quizId]/components/hintParts';
import {
    TAB_ANSWERED,
    TAB_CREATED,
    learningHref,
    parseLearningPage,
    studyLabelOf,
    type LearningItem,
    type LearningKind,
    type LearningPage,
} from './learningModel';
import { StudyStateLabel } from './learningParts';

/*
 * #188(3-8) 내 학습 목록 한 탭(docs/stage3-8-design.md 1~4절).
 * - 탭을 열 때 그 탭의 처음 쪽(20개)을 읽고 "더 보기"로 이어 붙인다. 탭이 바뀌면 부모가 key로 새로 그린다(처음 쪽부터).
 * - 카드는 3-7 풀이 탭 카드 조각(answerCardParts)에 맨 위 스터디 줄(이름 + 상태 라벨)을 더한다. 추천·댓글은 없다.
 */

const PAGE_SIZE = 20;

const LIST_LOADING = '내 학습을 불러오는 중';
// BFF(/api/users/me/learning)의 기본 문구와 같다: 이 글이면 백엔드 message가 없던 것으로 본다.
const LIST_FAILED = '내 학습 기록을 불러오지 못했어요.';
const MORE_FAILED = '목록을 더 불러오지 못했어요. 잠시 후 다시 시도해 주세요.';
const BUSY = '불러오는 중…';

type PageResult =
    | { ok: true; page: LearningPage }
    | { ok: false; message: string | null };

/** 실패면 백엔드 message(없거나 404면 null). 401이면 세션 만료 흐름 */
async function fetchPage(kind: LearningKind, cursor: string | null): Promise<PageResult> {
    const query = new URLSearchParams({ kind, limit: String(PAGE_SIZE) });
    if (cursor) query.set('cursor', cursor);
    try {
        const res = await fetch(`/api/users/me/learning?${query}`);
        if (res.status === 401) {
            triggerSessionExpired();
            return { ok: false, message: null };
        }
        if (!res.ok) {
            // 404는 그 API가 없는 옛 백엔드일 수 있어 기본 문구로 본다(조건 10)
            if (res.status === 404) return { ok: false, message: null };
            const data = await res.json().catch(() => null);
            const message =
                typeof data?.message === 'string' && data.message && data.message !== LIST_FAILED
                    ? data.message
                    : null;
            return { ok: false, message };
        }
        const page = parseLearningPage(await res.json().catch(() => null));
        return page ? { ok: true, page } : { ok: false, message: null };
    } catch {
        return { ok: false, message: null };
    }
}

// ─── 카드 ─────────────────────────────────────────────────────

function LearningCard({ kind, item, now }: { kind: LearningKind; item: LearningItem; now: number }) {
    const prefix = useId();
    const ids = {
        title: `${prefix}-title`,
        study: `${prefix}-study`,
        badge: `${prefix}-badge`,
        meta: `${prefix}-meta`,
        preview: `${prefix}-preview`,
    };
    const answered = kind === 'answered';
    const preview = answered ? previewOf(item) : null;
    const label = studyLabelOf(item.isMember, item.studyStatus);
    const hasStudyRow = Boolean(item.studyTitle || label);

    return (
        <article className={cn(cardClass, 'p-5')}>
            <Link
                href={learningHref(item)}
                aria-labelledby={[ids.title, hasStudyRow ? ids.study : '', ids.badge, ids.meta]
                    .filter(Boolean)
                    .join(' ')}
                aria-describedby={preview ? ids.preview : undefined}
                className={cardLinkClass}
            >
                {hasStudyRow && (
                    <span id={ids.study} className="mb-3 flex min-w-0 items-center gap-2">
                        {item.studyTitle && (
                            <span className="min-w-0 truncate text-xs font-bold text-foreground-secondary">
                                {item.studyTitle}
                            </span>
                        )}
                        {label && (
                            <>
                                {item.studyTitle && <span className="sr-only">, </span>}
                                <StudyStateLabel label={label} />
                            </>
                        )}
                    </span>
                )}
                <div className="flex items-center gap-3">
                    <span id={ids.badge} className="flex min-w-0">
                        {answered ? (
                            <AnswerBadge revealed={item.revealed} result={item.result} />
                        ) : (
                            <StatusBadge tone="success">내가 낸 문제</StatusBadge>
                        )}
                    </span>
                </div>
                <CardTitle id={ids.title} title={item.title} />
                <CardMeta
                    id={ids.meta}
                    type={item.type}
                    at={item.at}
                    verb={answered ? '제출' : '출제'}
                    lateSolved={answered && item.lateSolved}
                    now={now}
                />
                {preview && <PreviewBox id={ids.preview} preview={preview} />}
            </Link>
        </article>
    );
}

// ─── 목록 ─────────────────────────────────────────────────────

type ListState =
    | { status: 'loading' }
    | { status: 'failed'; message: string; retrying: boolean; attempt: number }
    | { status: 'ready'; items: LearningItem[]; nextCursor: string | null };

export function MyLearningList({ kind }: { kind: LearningKind }) {
    const headingId = useId();
    const moreErrorId = useId();
    const headingRef = useRef<HTMLHeadingElement>(null);
    const listRef = useRef<HTMLUListElement>(null);
    const [state, setState] = useState<ListState>({ status: 'loading' });
    const busyRef = useRef(false);
    const [loadingMore, setLoadingMore] = useState(false);
    const [moreError, setMoreError] = useState('');
    // 더 불러온 뒤 포커스를 옮길 카드 번호
    const focusIndexRef = useRef<number | null>(null);
    const [now, setNow] = useState(0);

    useEffect(() => {
        let stale = false;
        busyRef.current = true;
        (async () => {
            const result = await fetchPage(kind, null);
            if (stale) return;
            busyRef.current = false;
            setNow(Date.now());
            setState(
                result.ok
                    ? { status: 'ready', ...result.page }
                    : {
                          status: 'failed',
                          message: result.message ?? LIST_FAILED,
                          retrying: false,
                          attempt: 0,
                      },
            );
        })();
        return () => {
            stale = true;
            busyRef.current = false;
        };
    }, [kind]);

    useEffect(() => {
        const index = focusIndexRef.current;
        if (index === null) return;
        focusIndexRef.current = null;
        const link = listRef.current?.children[index]?.querySelector('a');
        if (link instanceof HTMLElement) link.focus();
    }, [state]);

    const retry = async () => {
        if (state.status !== 'failed' || busyRef.current) return;
        busyRef.current = true;
        const attempt = state.attempt + 1;
        setState({ ...state, retrying: true });
        const result = await fetchPage(kind, null);
        busyRef.current = false;
        if (result.ok) {
            setNow(Date.now());
            setState({ status: 'ready', ...result.page });
            // 상자가 사라지므로 목록 이름(sr-only h2)으로
            headingRef.current?.focus();
            return;
        }
        // attempt가 바뀌면 문구 줄을 새로 그려 실패를 다시 알린다
        setState({
            status: 'failed',
            message: result.message ?? LIST_FAILED,
            retrying: false,
            attempt,
        });
    };

    const loadMore = async () => {
        if (state.status !== 'ready' || !state.nextCursor || busyRef.current) return;
        busyRef.current = true;
        setLoadingMore(true);
        setMoreError('');
        const result = await fetchPage(kind, state.nextCursor);
        busyRef.current = false;
        setLoadingMore(false);
        if (!result.ok) {
            setMoreError(result.message ?? MORE_FAILED);
            return;
        }
        const seen = new Set(state.items.map((item) => item.deepsId));
        const added = result.page.items.filter((item) => !seen.has(item.deepsId));
        if (added.length > 0) focusIndexRef.current = state.items.length;
        setState({
            status: 'ready',
            items: [...state.items, ...added],
            nextCursor: result.page.nextCursor,
        });
    };

    const answered = kind === 'answered';

    return (
        <section aria-labelledby={headingId}>
            <h2 id={headingId} ref={headingRef} tabIndex={-1} className="sr-only">
                {answered ? TAB_ANSWERED : TAB_CREATED}
            </h2>
            <p role="status" className="sr-only">
                {state.status === 'loading' ? LIST_LOADING : ''}
            </p>

            {state.status === 'loading' && (
                <CardSkeletons studyRow preview={answered} className="mt-0" />
            )}

            {state.status === 'failed' && (
                <div className={cn(dashedBoxClass, 'p-6 text-center')}>
                    <p
                        key={state.attempt}
                        role="alert"
                        className="text-base font-bold break-keep text-foreground-muted"
                    >
                        {state.message}
                    </p>
                    <button
                        type="button"
                        aria-disabled={state.retrying || undefined}
                        onClick={() => void retry()}
                        className={cn(secondaryButtonClass, secondaryOffClass, 'mt-3')}
                    >
                        {state.retrying ? BUSY : '다시 시도'}
                    </button>
                </div>
            )}

            {state.status === 'ready' && state.items.length === 0 && (
                <div className={cn(dashedBoxClass, 'p-8 text-center')}>
                    <p className="text-base font-bold break-keep text-foreground-muted">
                        {answered ? '아직 푼 문제가 없어요.' : '아직 낸 문제가 없어요.'}
                    </p>
                    <p className="mt-2 text-sm leading-6 break-keep text-foreground-muted">
                        <Link
                            href="/"
                            className="font-bold text-primary-strong underline underline-offset-2 hover:text-primary-hover"
                        >
                            참여 중인 스터디
                        </Link>
                        에서 문제를 풀거나 내 보세요.
                    </p>
                </div>
            )}

            {state.status === 'ready' && state.items.length > 0 && (
                <>
                    <ul ref={listRef} aria-labelledby={headingId} className="space-y-3">
                        {state.items.map((item) => (
                            <li key={item.deepsId}>
                                <LearningCard kind={kind} item={item} now={now} />
                            </li>
                        ))}
                    </ul>
                    {moreError && (
                        <p
                            id={moreErrorId}
                            role="alert"
                            className="mt-4 text-xs leading-5 break-words text-error-hover"
                        >
                            {moreError}
                        </p>
                    )}
                    {state.nextCursor && (
                        <button
                            type="button"
                            aria-disabled={loadingMore || undefined}
                            aria-describedby={moreError ? moreErrorId : undefined}
                            onClick={() => void loadMore()}
                            className={cn(
                                secondaryButtonClass,
                                secondaryOffClass,
                                'w-full',
                                moreError ? 'mt-2' : 'mt-4',
                            )}
                        >
                            {loadingMore ? BUSY : '더 보기'}
                        </button>
                    )}
                </>
            )}
        </section>
    );
}
