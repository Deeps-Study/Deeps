'use client';

import { useEffect, useId, useRef, useState } from 'react';
import Link from 'next/link';
import cn from 'classnames';
import type { AnswerResult, DeepsType } from '@/types/deeps';
import type { AnswerCommentModel } from '@/types/deepsAnswerModel';
import {
    ChevronDownIcon,
    ChevronRightIcon,
    MessageSquareIcon,
    ThumbsUpIcon,
} from '@/components/icons';
import {
    deepsTypeOf,
    resultOf,
    secondaryButtonClass,
} from '@/components/studyParts';
import { triggerSessionExpired } from '@/utils/sessionExpiredStore';
import {
    CommentList,
    parseCommentList,
    smallSecondaryClass,
} from '../[studyId]/quiz/[quizId]/components/AnswerComments';
import { secondaryOffClass } from '../[studyId]/quiz/[quizId]/components/hintParts';
import { skeletonBlock } from '../[studyId]/quiz/[quizId]/components/quizParts';
import { cardClass } from './StudyQuizzes';
import {
    AnswerBadge,
    CardMeta,
    CardSkeletons,
    CardTitle,
    PreviewBox,
    cardLinkClass,
    dashedBoxClass,
    previewOf,
} from './answerCardParts';

/*
 * #183(3-7) 스터디 풀이 탭: 내가 이 스터디에 낸 답변 모아 보기(docs/stage3-7-design.md).
 * - 풀이 탭을 열 때 처음 쪽(20개)을 읽고 "더 보기"로 이어 붙인다. 다른 탭에 갔다 오면 다시 처음 쪽부터.
 * - 결과·추천·댓글은 공개 시점 뒤에만(응답 revealed). 공개 전은 "제출 완료" 배지만.
 * - "댓글 N개 보기"는 3-6 댓글 목록 BFF를 읽어 내 답변 댓글만 읽기 전용으로 펼친다.
 * - 답변 글은 모두 React 글 노드로 넣는다(HTML을 그리지 않음).
 */

const PAGE_SIZE = 20;

const LIST_LOADING = '풀이를 불러오는 중';
// BFF(/api/studies/[studyId]/answers/me)의 기본 문구와 같다: 이 글이면 백엔드 message가 없던 것으로 본다.
const LIST_FAILED = '풀이 기록을 불러오지 못했어요.';
const MORE_FAILED = '풀이를 더 불러오지 못했어요. 잠시 후 다시 시도해 주세요.';
const COMMENTS_LOADING = '댓글을 불러오는 중';
const COMMENTS_FAILED = '댓글을 불러오지 못했어요.';
const BUSY = '불러오는 중…';

interface MyAnswer {
    answerId: string;
    deepsId: string;
    title: string;
    type: DeepsType | null;
    submittedAt: string | null;
    revealed: boolean;
    result: AnswerResult | null;
    recommendCount: number;
    commentCount: number;
    content: string;
    lateSolved: boolean;
}

interface AnswerPage {
    items: MyAnswer[];
    nextCursor: string | null;
}

const count = (value: unknown) =>
    typeof value === 'number' && Number.isFinite(value) && value > 0
        ? Math.floor(value)
        : 0;

/** 응답 { items, nextCursor }. 모양이 틀리면 null(실패로 본다) */
function parsePage(data: unknown): AnswerPage | null {
    const body = data as { items?: unknown; nextCursor?: unknown } | null;
    if (!body || !Array.isArray(body.items)) return null;
    const items: MyAnswer[] = [];
    for (const raw of body.items as unknown[]) {
        if (!raw || typeof raw !== 'object') continue;
        const r = raw as Record<string, unknown>;
        if (typeof r.answerId !== 'string' || typeof r.deepsId !== 'string')
            continue;
        items.push({
            answerId: r.answerId,
            deepsId: r.deepsId,
            title: typeof r.title === 'string' ? r.title : '',
            type: deepsTypeOf(r.type),
            submittedAt: typeof r.submittedAt === 'string' ? r.submittedAt : null,
            revealed: r.revealed === true,
            result: resultOf(r.result),
            recommendCount: count(r.recommendCount),
            commentCount: count(r.commentCount),
            content: typeof r.content === 'string' ? r.content : '',
            lateSolved: r.lateSolved === true,
        });
    }
    const nextCursor =
        typeof body.nextCursor === 'string' && body.nextCursor
            ? body.nextCursor
            : null;
    return { items, nextCursor };
}

type PageResult =
    | { ok: true; page: AnswerPage }
    | { ok: false; message: string | null };

/** 실패면 백엔드 message(없거나 404면 null). 401이면 세션 만료 흐름 */
async function fetchPage(
    studyId: string,
    cursor: string | null,
): Promise<PageResult> {
    const query = new URLSearchParams({ limit: String(PAGE_SIZE) });
    if (cursor) query.set('cursor', cursor);
    try {
        const res = await fetch(
            `/api/studies/${encodeURIComponent(studyId)}/answers/me?${query}`,
        );
        if (res.status === 401) {
            triggerSessionExpired();
            return { ok: false, message: null };
        }
        if (!res.ok) {
            // 404는 그 API가 없는 옛 백엔드일 수 있어 기본 문구로 본다(QA 해석 10)
            if (res.status === 404) return { ok: false, message: null };
            const data = await res.json().catch(() => null);
            const message =
                typeof data?.message === 'string' &&
                data.message &&
                data.message !== LIST_FAILED
                    ? data.message
                    : null;
            return { ok: false, message };
        }
        const page = parsePage(await res.json().catch(() => null));
        return page ? { ok: true, page } : { ok: false, message: null };
    } catch {
        return { ok: false, message: null };
    }
}

/** 내 답변 댓글만(지운 댓글은 남은 답글이 있을 때만 자리로) */
function myComments(items: AnswerCommentModel[], answerId: string) {
    const mine = items.filter((c) => c.answerId === answerId);
    const live = new Set(
        mine.filter((c) => c.parentId !== null && !c.deleted).map((c) => c.parentId),
    );
    return mine.filter(
        (c) => !c.deleted || (c.parentId === null && live.has(c.id)),
    );
}

// ─── 모양 ─────────────────────────────────────────────────────

const goLinkClass =
    'inline-flex min-h-7 items-center gap-1 rounded-md text-xs font-bold text-primary-strong underline-offset-2 hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus';

// ─── 카드 ─────────────────────────────────────────────────────

type CommentsState =
    | { status: 'closed' }
    | { status: 'loading' }
    | { status: 'failed'; retrying: boolean }
    | { status: 'ready'; items: AnswerCommentModel[] };

function SolutionCard({
    studyId,
    item,
    now,
}: {
    studyId: string;
    item: MyAnswer;
    now: number;
}) {
    const prefix = useId();
    const ids = {
        title: `${prefix}-title`,
        badge: `${prefix}-badge`,
        meta: `${prefix}-meta`,
        like: `${prefix}-like`,
        preview: `${prefix}-preview`,
        panel: `${prefix}-panel`,
    };
    const href = `/study/${studyId}/quiz/${item.deepsId}`;
    const preview = previewOf(item);
    const showComments = item.revealed && item.commentCount > 0;

    const [comments, setComments] = useState<CommentsState>({ status: 'closed' });
    const busyRef = useRef(false);
    const mountedRef = useRef(true);
    const toggleRef = useRef<HTMLButtonElement>(null);

    useEffect(() => {
        mountedRef.current = true;
        return () => {
            mountedRef.current = false;
        };
    }, []);

    const load = async (retry: boolean) => {
        if (busyRef.current) return;
        busyRef.current = true;
        setComments(
            retry ? { status: 'failed', retrying: true } : { status: 'loading' },
        );
        let next: CommentsState = { status: 'failed', retrying: false };
        try {
            const res = await fetch(
                `/api/studies/${encodeURIComponent(studyId)}/deeps/${encodeURIComponent(item.deepsId)}/comments`,
            );
            if (res.status === 401) {
                triggerSessionExpired();
            } else if (res.ok) {
                const list = parseCommentList(await res.json().catch(() => null));
                if (list) next = { status: 'ready', items: myComments(list, item.answerId) };
            }
        } catch {
            // 실패 그대로
        }
        busyRef.current = false;
        if (!mountedRef.current) return;
        setComments(next);
        // "다시 시도"가 사라지면 펼침 버튼으로(실패면 "다시 시도"에 그대로)
        if (retry && next.status === 'ready') toggleRef.current?.focus();
    };

    const toggle = () => {
        if (busyRef.current) return;
        if (comments.status === 'closed') void load(false);
        else setComments({ status: 'closed' });
    };

    const open = comments.status !== 'closed';
    const loading =
        comments.status === 'loading' ||
        (comments.status === 'failed' && comments.retrying);

    return (
        <article className={cn(cardClass, 'p-5')}>
            <Link
                href={href}
                aria-labelledby={[
                    ids.title,
                    ids.badge,
                    ids.meta,
                    item.revealed ? ids.like : '',
                ]
                    .filter(Boolean)
                    .join(' ')}
                aria-describedby={preview ? ids.preview : undefined}
                className={cardLinkClass}
            >
                <div className="flex items-center justify-between gap-3">
                    <span id={ids.badge} className="flex min-w-0">
                        <AnswerBadge revealed={item.revealed} result={item.result} />
                    </span>
                    {item.revealed && (
                        <span
                            id={ids.like}
                            className="flex shrink-0 items-center gap-1 text-xs text-foreground-muted tabular-nums"
                        >
                            <ThumbsUpIcon className="size-3.5" />
                            추천 {item.recommendCount}
                        </span>
                    )}
                </div>
                <CardTitle id={ids.title} title={item.title} />
                <CardMeta
                    id={ids.meta}
                    type={item.type}
                    at={item.submittedAt}
                    verb="제출"
                    lateSolved={item.lateSolved}
                    now={now}
                />
                {preview && <PreviewBox id={ids.preview} preview={preview} />}
            </Link>

            {showComments && (
                <>
                    <button
                        ref={toggleRef}
                        type="button"
                        aria-expanded={open}
                        aria-controls={ids.panel}
                        aria-disabled={loading || undefined}
                        onClick={toggle}
                        className="-mx-1.5 mt-3 inline-flex min-h-7 items-center gap-1 rounded-md px-1.5 py-1 text-xs font-bold text-foreground-muted hover:cursor-pointer hover:text-primary-strong aria-disabled:cursor-default aria-disabled:hover:text-foreground-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
                    >
                        <MessageSquareIcon className="size-3.5" />
                        {open ? '댓글 접기' : `댓글 ${item.commentCount}개 보기`}
                        <ChevronDownIcon
                            className={cn('size-3.5', open && 'rotate-180')}
                        />
                    </button>
                    <div
                        id={ids.panel}
                        hidden={!open}
                        className="mt-3 border-t border-surface-muted pt-3"
                    >
                        {comments.status === 'loading' && (
                            <div aria-hidden="true">
                                <div className={cn(skeletonBlock, 'h-14 w-full rounded-xl')} />
                            </div>
                        )}
                        {comments.status === 'failed' && (
                            <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2 rounded-xl border border-dashed border-border px-4 py-3">
                                <p role="alert" className="text-sm font-bold text-foreground-muted">
                                    {COMMENTS_FAILED}
                                </p>
                                <button
                                    type="button"
                                    aria-disabled={comments.retrying || undefined}
                                    onClick={() => void load(true)}
                                    className={smallSecondaryClass}
                                >
                                    {comments.retrying ? BUSY : '다시 시도'}
                                </button>
                            </div>
                        )}
                        {comments.status === 'ready' && (
                            <>
                                {comments.items.some((c) => c.parentId === null) ? (
                                    <CommentList
                                        comments={comments.items}
                                        label="내 답변 댓글"
                                    />
                                ) : (
                                    <p className="text-xs leading-5 text-foreground-muted">
                                        댓글이 없어요.
                                    </p>
                                )}
                                <Link href={href} className={cn(goLinkClass, 'mt-3')}>
                                    문제에서 댓글 남기기
                                    <ChevronRightIcon className="size-3.5" />
                                </Link>
                            </>
                        )}
                    </div>
                </>
            )}
            <p role="status" className="sr-only">
                {loading ? COMMENTS_LOADING : ''}
            </p>
        </article>
    );
}

// ─── 탭 본문 ───────────────────────────────────────────────────

type ListState =
    | { status: 'loading' }
    | { status: 'failed'; message: string; retrying: boolean; attempt: number }
    | { status: 'ready'; items: MyAnswer[]; nextCursor: string | null };

export function StudySolutions({ studyId }: { studyId: string }) {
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
            const result = await fetchPage(studyId, null);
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
    }, [studyId]);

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
        const result = await fetchPage(studyId, null);
        busyRef.current = false;
        if (result.ok) {
            setNow(Date.now());
            setState({ status: 'ready', ...result.page });
            // 상자가 사라지므로 제목으로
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
        const result = await fetchPage(studyId, state.nextCursor);
        busyRef.current = false;
        setLoadingMore(false);
        if (!result.ok) {
            setMoreError(result.message ?? MORE_FAILED);
            return;
        }
        const seen = new Set(state.items.map((item) => item.answerId));
        const added = result.page.items.filter((item) => !seen.has(item.answerId));
        if (added.length > 0) focusIndexRef.current = state.items.length;
        setState({
            status: 'ready',
            items: [...state.items, ...added],
            nextCursor: result.page.nextCursor,
        });
    };

    return (
        <section aria-labelledby={headingId}>
            <h2
                id={headingId}
                ref={headingRef}
                tabIndex={-1}
                className="text-xl font-black text-foreground-body outline-none"
            >
                내가 제출한 풀이
            </h2>
            <p role="status" className="sr-only">
                {state.status === 'loading' ? LIST_LOADING : ''}
            </p>

            {state.status === 'loading' && <CardSkeletons />}

            {state.status === 'failed' && (
                <div className={cn(dashedBoxClass, 'mt-5 p-6 text-center')}>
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
                <div className={cn(dashedBoxClass, 'mt-5 p-8 text-center')}>
                    <p className="text-base font-bold text-foreground-muted">
                        아직 제출한 풀이가 없어요.
                    </p>
                    <p className="mt-2 text-sm leading-6 break-keep text-foreground-muted">
                        <Link
                            href={{
                                pathname: `/study/${studyId}`,
                                query: { tab: '문제' },
                            }}
                            scroll={false}
                            className="font-bold text-primary-strong underline underline-offset-2 hover:text-primary-hover"
                        >
                            문제 탭
                        </Link>
                        에서 진행 중인 문제를 풀어 보세요.
                    </p>
                </div>
            )}

            {state.status === 'ready' && state.items.length > 0 && (
                <>
                    <ul
                        ref={listRef}
                        aria-labelledby={headingId}
                        className="mt-5 space-y-3"
                    >
                        {state.items.map((item) => (
                            <li key={item.answerId}>
                                <SolutionCard studyId={studyId} item={item} now={now} />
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
