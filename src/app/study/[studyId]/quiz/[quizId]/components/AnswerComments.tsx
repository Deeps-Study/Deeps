'use client';

import { useEffect, useId, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import cn from 'classnames';
import Dialog from '@/components/Dialog';
import {
    dangerButtonClass,
    secondaryButtonClass,
} from '@/components/studyParts';
import { Avatar, ProfileButton } from '@/components/profileParts';
import { triggerSessionExpired } from '@/utils/sessionExpiredStore';
import type { AnswerCommentModel } from '@/types/deepsAnswerModel';
import { secondaryOffClass } from './hintParts';
import { failureMessage, skeletonBlock } from './quizParts';

/*
 * #180(3-6) 멤버 답변 댓글·답글(한 단계)·내 댓글 삭제(docs/stage3-6-design.md).
 * - 댓글 목록은 문제 하나에 한 번 읽어(QuizClient) 답변마다 나눠 그린다.
 * - 댓글은 고칠 수 없고 내 댓글만 지운다. 지운 댓글은 답글이 남아 있을 때만 "삭제된 댓글이에요." 자리로 남는다.
 * - 글은 React 글 노드로만 넣는다(HTML을 해석하지 않음).
 */

export const COMMENT_MAX = 1000;

const BUSY = '등록하는 중…';
const POSTED = '댓글을 등록했어요.';
const REPLIED = '답글을 등록했어요.';
const DELETED = '댓글을 삭제했어요.';
const POST_FAILED = '댓글을 등록하지 못했어요. 잠시 후 다시 시도해 주세요.';
const REPLY_FAILED = '답글을 등록하지 못했어요. 잠시 후 다시 시도해 주세요.';
const DELETE_FAILED = '댓글을 삭제하지 못했어요. 잠시 후 다시 시도해 주세요.';
const PARENT_GONE = '삭제된 댓글에는 답글을 달 수 없어요.';
export const COMMENTS_LOADING = '댓글을 불러오는 중';
export const COMMENTS_LOAD_FAILED = '댓글을 불러오지 못했어요.';

/** 댓글 목록 상태(문제 하나) */
export type CommentsState =
    | { status: 'loading' }
    | { status: 'failed'; retrying: boolean }
    | { status: 'ready'; items: AnswerCommentModel[] };

// ─── 응답 읽기 ─────────────────────────────────────────────────

/** 댓글 하나(목록 항목·작성 응답). 모양이 틀리면 null */
export function parseComment(raw: unknown): AnswerCommentModel | null {
    if (!raw || typeof raw !== 'object') return null;
    const r = raw as Record<string, unknown>;
    if (typeof r.id !== 'string' || typeof r.answerId !== 'string') return null;
    const deleted = r.deleted === true;
    const a =
        r.author && typeof r.author === 'object'
            ? (r.author as Record<string, unknown>)
            : null;
    return {
        id: r.id,
        answerId: r.answerId,
        parentId: typeof r.parentId === 'string' ? r.parentId : null,
        author:
            deleted || !a
                ? null
                : {
                      nickname: typeof a.nickname === 'string' ? a.nickname : '',
                      image: typeof a.image === 'string' ? a.image : '',
                      nicknameColor:
                          typeof a.nicknameColor === 'string'
                              ? a.nicknameColor
                              : null,
                  },
        byDeepsCreator: !deleted && r.byDeepsCreator === true,
        isMine: !deleted && r.isMine === true,
        deleted,
        content: deleted ? null : typeof r.content === 'string' ? r.content : '',
        createdAt: typeof r.createdAt === 'string' ? r.createdAt : '',
    };
}

/** GET …/comments 본문 { items }. 모양이 틀리면 null */
export function parseCommentList(raw: unknown): AnswerCommentModel[] | null {
    const items =
        raw && typeof raw === 'object'
            ? (raw as { items?: unknown }).items
            : undefined;
    if (!Array.isArray(items)) return null;
    return items
        .map(parseComment)
        .filter((c): c is AnswerCommentModel => c !== null);
}

/**
 * 지운 뒤 목록(백엔드와 같은 규칙): 지운 댓글은 지우지 않은 답글이 있을 때만 자리로 남고,
 * 지운 답글은 빠진다. 지운 댓글의 마지막 답글이 지워지면 자리도 빠진다.
 */
export function removeComment(
    items: AnswerCommentModel[],
    id: string,
): AnswerCommentModel[] {
    const marked = items.map((c) =>
        c.id === id
            ? {
                  ...c,
                  deleted: true,
                  author: null,
                  content: null,
                  isMine: false,
                  byDeepsCreator: false,
              }
            : c,
    );
    const live = new Set(
        marked
            .filter((c) => c.parentId !== null && !c.deleted)
            .map((c) => c.parentId),
    );
    return marked.filter(
        (c) => !c.deleted || (c.parentId === null && live.has(c.id)),
    );
}

/** KST "2026.12.14 13:05"(24시간, 연도 포함) */
export function commentTime(iso: string): string {
    const ms = Date.parse(iso);
    if (!Number.isFinite(ms)) return '';
    const d = new Date(ms + 9 * 60 * 60 * 1000);
    const p = (n: number) => String(n).padStart(2, '0');
    return `${d.getUTCFullYear()}.${p(d.getUTCMonth() + 1)}.${p(d.getUTCDate())} ${p(d.getUTCHours())}:${p(d.getUTCMinutes())}`;
}

// ─── 모양 ─────────────────────────────────────────────────────

// transition을 두지 않는다: 켜짐·꺼짐이 바뀌는 순간 색이 섞여 대비가 떨어진다.
const submitClass =
    'inline-flex min-h-8 shrink-0 items-center justify-center rounded-lg bg-inverse px-3 py-2 text-xs font-bold text-surface hover:cursor-pointer hover:bg-foreground-body ' +
    'aria-disabled:cursor-default aria-disabled:bg-border aria-disabled:text-foreground-secondary aria-disabled:hover:bg-border';
export const smallSecondaryClass =
    'inline-flex min-h-8 shrink-0 items-center justify-center rounded-lg border border-border bg-surface px-3 py-2 text-xs font-bold text-foreground-secondary hover:cursor-pointer hover:bg-canvas ' +
    'aria-disabled:cursor-default aria-disabled:text-foreground-muted aria-disabled:hover:bg-surface';
const textButtonClass =
    '-mx-1.5 inline-flex min-h-6 items-center rounded-md px-1.5 py-1 text-[11px] font-bold text-foreground-muted hover:cursor-pointer hover:bg-surface-muted hover:text-foreground-body';
const textareaClass =
    'block min-h-11 w-full min-w-0 resize-y rounded-xl border border-border-input bg-surface px-3.5 py-2.5 text-sm leading-6 text-foreground-body placeholder:text-foreground-placeholder ' +
    'focus:outline-2 focus:outline-offset-1 focus:outline-focus read-only:bg-canvas';

// ─── 읽는 중·못 읽음 ───────────────────────────────────────────

/** 답변 하나의 댓글 자리(읽는 중): 댓글이 있으면 두 개, 없으면 입력칸 자리 하나 */
export function CommentsSkeleton({ hasComments }: { hasComments: boolean }) {
    return (
        <div aria-hidden="true" className="mt-3 space-y-2">
            {hasComments && (
                <div className={cn(skeletonBlock, 'h-14 w-full rounded-xl')} />
            )}
            <div className={cn(skeletonBlock, 'h-11 w-full rounded-xl')} />
        </div>
    );
}

/** 답변 목록 위 한 줄: "댓글을 불러오지 못했어요." + 다시 시도 */
export function CommentsLoadFailed({
    retrying,
    onRetry,
}: {
    retrying: boolean;
    onRetry: () => void;
}) {
    return (
        <div
            role="status"
            className="mb-4 flex flex-wrap items-center justify-between gap-x-3 gap-y-2 rounded-xl border border-dashed border-border px-4 py-3"
        >
            <p className="text-sm font-bold text-foreground-muted">
                {COMMENTS_LOAD_FAILED}
            </p>
            <button
                type="button"
                aria-disabled={retrying || undefined}
                onClick={() => {
                    if (!retrying) onRetry();
                }}
                className={smallSecondaryClass}
            >
                {retrying ? '불러오는 중…' : '다시 시도'}
            </button>
        </div>
    );
}

// ─── 댓글 한 줄 ────────────────────────────────────────────────

function CommentBox({
    comment,
    children,
}: {
    comment: AnswerCommentModel;
    /** 글 아래 버튼 줄의 버튼("답글"·"삭제"). 없으면 줄도 없다 */
    children?: React.ReactNode;
}) {
    const nickname = comment.author?.nickname ?? '';
    const creator = comment.byDeepsCreator;
    // Midnight Coder에서는 primary-strong이 본문색과 같아 색으로 구분되지 않는다(5-5절): 그 테마에서만 밑줄을 더한다
    const nameColor = creator
        ? 'text-primary-strong in-data-[theme=midnight-coder]:underline in-data-[theme=midnight-coder]:decoration-2 in-data-[theme=midnight-coder]:underline-offset-2'
        : 'text-foreground-body';
    return (
        <div className="grid grid-cols-[28px_minmax(0,1fr)] items-center gap-x-2 gap-y-1.5 rounded-xl bg-canvas p-3">
            {/* 왼쪽 여백 36px(아바타 28 + 간격 8)을 두고 작성자만 당긴다: 시각이 다음 줄로 꺾여도 닉네임 아래에서 시작한다 */}
            <p className="col-span-2 flex min-w-0 flex-wrap items-center gap-x-2 gap-y-0.5 pl-9 text-xs leading-5">
                {/* 닉네임 덩어리(굵게). b 대신 span: 댓글 글의 HTML이 해석되지 않았는지 b·img 유무로 본다(인수 테스트 8). */}
                <span
                    className={cn(
                        '-ml-9 flex min-w-0 items-center font-bold',
                        nameColor,
                    )}
                >
                    <ProfileButton
                        nickname={nickname}
                        nicknameColor={comment.author?.nicknameColor}
                        imageUrl={comment.author?.image || null}
                        className={nameColor}
                    />
                    {creator && (
                        <span className="shrink-0 whitespace-pre"> · 출제자</span>
                    )}
                </span>
                <time
                    dateTime={comment.createdAt}
                    className="shrink-0 text-[11px] text-foreground-muted tabular-nums"
                >
                    {commentTime(comment.createdAt)}
                </time>
            </p>
            <p className="col-span-2 text-xs leading-5 whitespace-pre-wrap wrap-anywhere text-foreground-secondary sm:col-span-1 sm:col-start-2">
                {comment.content}
            </p>
            {children && (
                <div className="col-span-2 flex gap-3 sm:col-span-1 sm:col-start-2">
                    {children}
                </div>
            )}
        </div>
    );
}

// ─── 댓글 목록(댓글·지운 자리·답글 묶음) ───────────────────────

/**
 * 댓글 목록. 문제 화면 댓글 영역과 풀이 탭 읽기 전용 펼침(#183)이 함께 쓴다(모양을 한곳에서 관리).
 * actions·after가 없으면 읽기 전용이다(누를 것 없음). 댓글이 없으면 아무것도 그리지 않는다.
 */
export function CommentList({
    comments,
    label,
    actions,
    after,
}: {
    /** 답변 하나의 댓글·답글(오래된 순) */
    comments: AnswerCommentModel[];
    /** 목록 이름("댓글" / "내 답변 댓글") */
    label: string;
    /** 댓글 상자 글 아래 버튼 줄("답글"·"삭제"). null이면 줄이 없다 */
    actions?: (comment: AnswerCommentModel, reply: boolean) => React.ReactNode;
    /** 그 댓글의 답글 묶음 끝에 붙일 것(답글 입력칸). 있으면 답글이 없어도 묶음이 생긴다 */
    after?: (comment: AnswerCommentModel) => React.ReactNode;
}) {
    const tops = comments.filter((c) => c.parentId === null);
    if (tops.length === 0) return null;
    const repliesOf = (id: string) => comments.filter((c) => c.parentId === id);
    return (
        <ul aria-label={label} className="space-y-2">
            {tops.map((c) => {
                const replies = repliesOf(c.id);
                const extra = after?.(c) ?? null;
                return (
                    <li key={c.id}>
                        {c.deleted ? (
                            <p className="rounded-xl border border-dashed border-border bg-surface px-3 py-2.5 text-xs leading-5 text-foreground-muted">
                                삭제된 댓글이에요.
                            </p>
                        ) : (
                            <CommentBox comment={c}>
                                {actions?.(c, false) ?? null}
                            </CommentBox>
                        )}
                        {(replies.length > 0 || extra) && (
                            <div className="mt-2 ml-2 space-y-2 border-l-2 border-border pl-3 sm:ml-3.5 sm:pl-4">
                                {replies.length > 0 && (
                                    <ul aria-label="답글" className="space-y-2">
                                        {replies.map((r) => (
                                            <li key={r.id}>
                                                <CommentBox comment={r}>
                                                    {actions?.(r, true) ?? null}
                                                </CommentBox>
                                            </li>
                                        ))}
                                    </ul>
                                )}
                                {extra}
                            </div>
                        )}
                    </li>
                );
            })}
        </ul>
    );
}

// ─── 입력 ─────────────────────────────────────────────────────

function CommentField({
    inputRef,
    label,
    placeholder,
    submitLabel,
    emptyReason,
    value,
    onChange,
    busy,
    error,
    blocked = false,
    onSubmit,
    onCancel,
}: {
    inputRef: React.RefObject<HTMLTextAreaElement | null>;
    label: string;
    placeholder: string;
    submitLabel: string;
    emptyReason: string;
    value: string;
    onChange: (next: string) => void;
    busy: boolean;
    error: string;
    /** 보낼 수 없는 까닭이 오류 문구에 있다(지워진 댓글의 답글) */
    blocked?: boolean;
    onSubmit: () => void;
    /** 있으면 "취소" 버튼과 Esc(답글) */
    onCancel?: () => void;
}) {
    const countId = useId();
    const reasonId = useId();
    const errorId = useId();
    const empty = value.trim() === '';
    const off = busy || empty || blocked;
    const describedBy =
        [
            empty && !busy ? reasonId : '',
            error && !busy ? errorId : '',
        ]
            .filter(Boolean)
            .join(' ') || undefined;

    return (
        <>
            <textarea
                ref={inputRef}
                aria-label={label}
                aria-describedby={countId}
                aria-busy={busy || undefined}
                placeholder={placeholder}
                maxLength={COMMENT_MAX}
                rows={2}
                readOnly={busy}
                value={value}
                onChange={(event) => onChange(event.target.value)}
                onKeyDown={(event) => {
                    if (event.key !== 'Escape' || !onCancel) return;
                    event.preventDefault();
                    if (!busy) onCancel();
                }}
                className={textareaClass}
            />
            <div className="mt-2 flex flex-wrap items-center gap-2">
                <button
                    type="button"
                    aria-disabled={off || undefined}
                    aria-describedby={describedBy}
                    onClick={() => {
                        if (!off) onSubmit();
                    }}
                    className={submitClass}
                >
                    {busy ? BUSY : submitLabel}
                </button>
                {onCancel && (
                    <button
                        type="button"
                        aria-disabled={busy || undefined}
                        onClick={() => {
                            if (!busy) onCancel();
                        }}
                        className={smallSecondaryClass}
                    >
                        취소
                    </button>
                )}
                <small
                    id={countId}
                    className="ml-auto text-[11px] font-medium text-foreground-muted tabular-nums"
                >
                    {`${value.length}/${COMMENT_MAX}`}
                </small>
            </div>
            <span id={reasonId} className="sr-only">
                {emptyReason}
            </span>
            {error && (
                <p
                    id={errorId}
                    role="alert"
                    className="mt-2 text-xs leading-5 break-words text-error"
                >
                    {error}
                </p>
            )}
        </>
    );
}

// ─── 삭제 확인 ─────────────────────────────────────────────────

function DeleteDialog({
    reply,
    url,
    onClose,
    onDeleted,
}: {
    reply: boolean;
    url: string;
    onClose: () => void;
    onDeleted: () => void;
}) {
    const titleId = useId();
    const descId = useId();
    const errorId = useId();
    const [busy, setBusy] = useState(false);
    const busyRef = useRef(false);
    const [error, setError] = useState('');

    const remove = async () => {
        if (busyRef.current) return;
        busyRef.current = true;
        setBusy(true);
        setError('');
        let done = false;
        try {
            const res = await fetch(url, { method: 'DELETE' });
            if (res.status === 401) {
                triggerSessionExpired();
                return;
            }
            if (!res.ok) {
                setError(await failureMessage(res, DELETE_FAILED));
                return;
            }
            done = true;
            onDeleted();
        } catch {
            setError(DELETE_FAILED);
        } finally {
            if (!done) {
                busyRef.current = false;
                setBusy(false);
            }
        }
    };

    const close = () => {
        if (!busyRef.current) onClose();
    };

    return (
        <Dialog
            labelledBy={titleId}
            describedBy={descId}
            onClose={close}
            className="max-w-sm"
        >
            <h2 id={titleId} className="text-xl font-black text-foreground-body">
                {reply ? '답글을 삭제할까요?' : '댓글을 삭제할까요?'}
            </h2>
            <p id={descId} className="mt-2 text-sm leading-6 text-foreground-muted">
                삭제하면 되돌릴 수 없어요.
            </p>
            {error && (
                <p
                    id={errorId}
                    role="alert"
                    className="mt-4 text-xs leading-5 break-words text-error"
                >
                    {error}
                </p>
            )}
            <div className="mt-6 flex gap-2">
                <button
                    type="button"
                    aria-disabled={busy || undefined}
                    onClick={close}
                    className={cn(
                        secondaryButtonClass,
                        secondaryOffClass,
                        'min-w-0 flex-1',
                    )}
                >
                    취소
                </button>
                <button
                    type="button"
                    aria-disabled={busy || undefined}
                    aria-describedby={error ? errorId : undefined}
                    onClick={remove}
                    className={cn(
                        dangerButtonClass,
                        'min-w-0 flex-1 aria-disabled:cursor-default aria-disabled:hover:bg-error',
                    )}
                >
                    {busy ? '삭제하는 중…' : '삭제'}
                </button>
            </div>
        </Dialog>
    );
}

// ─── 답변 하나의 댓글 영역 ─────────────────────────────────────

export interface CommentsActions {
    /** 문제 BFF 주소(/api/studies/…/deeps/…) */
    base: string;
    me: { nickname: string; image?: string | null };
    /** 등록 성공: 목록 맨 끝에 붙인다 */
    onAdded: (comment: AnswerCommentModel) => void;
    /** 삭제 성공: 목록에서 뺀다(조건 10 규칙) */
    onDeleted: (id: string) => void;
    /** 목록을 조용히 다시 읽는다(읽은 목록, 못 읽으면 null) */
    reload: () => Promise<AnswerCommentModel[] | null>;
    /** Card 알림 줄 */
    announce: (text: string) => void;
}

export function AnswerComments({
    answerId,
    label,
    comments,
    actions,
}: {
    answerId: string;
    /** 댓글 입력칸 이름("{닉네임} 답변에 댓글" / "내 답변에 댓글") */
    label: string;
    /** 이 답변의 댓글·답글(오래된 순) */
    comments: AnswerCommentModel[];
    actions: CommentsActions;
}) {
    const { base, me, onAdded, onDeleted, reload, announce } = actions;
    const prefix = useId();
    const inputRef = useRef<HTMLTextAreaElement>(null);
    const replyInputRef = useRef<HTMLTextAreaElement>(null);

    const [draft, setDraft] = useState('');
    const [busy, setBusy] = useState(false);
    const busyRef = useRef(false);
    const [error, setError] = useState('');

    // 열린 답글 입력칸: 그 댓글 id와 작성자 닉네임(지운 자리가 되어도 입력칸 이름을 지킨다)
    const [replyFor, setReplyFor] = useState<{
        id: string;
        nickname: string;
    } | null>(null);
    const replyId = replyFor?.id ?? null;
    const [replyDraft, setReplyDraft] = useState('');
    const [replyBusy, setReplyBusy] = useState(false);
    const replyBusyRef = useRef(false);
    const [replyError, setReplyError] = useState('');

    const [confirm, setConfirm] = useState<AnswerCommentModel | null>(null);
    // 삭제 성공 뒤 댓글 입력칸으로: 모달이 닫힌(Dialog 정리 함수가 돈) 뒤에 옮긴다.
    const [focusInputTick, setFocusInputTick] = useState(0);

    useEffect(() => {
        if (focusInputTick > 0) inputRef.current?.focus();
    }, [focusInputTick]);

    // 답글 입력칸이 열리면 그 칸으로
    useEffect(() => {
        if (replyId) replyInputRef.current?.focus();
    }, [replyId]);

    const url = `${base}/answers/${encodeURIComponent(answerId)}/comments`;
    const toggleId = (id: string) => `${prefix}-reply-${id}`;
    const formId = `${prefix}-reply-form`;

    const post = (body: { content: string; parentId?: string }) =>
        fetch(url, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(body),
        });

    const submitComment = async () => {
        const content = draft.trim();
        if (busyRef.current || !content) return;
        busyRef.current = true;
        setBusy(true);
        setError('');
        try {
            const res = await post({ content });
            if (res.status === 401) {
                triggerSessionExpired();
                return;
            }
            if (!res.ok) {
                setError(await failureMessage(res, POST_FAILED));
                return;
            }
            const added = parseComment(await res.json().catch(() => null));
            if (added) onAdded(added);
            else void reload();
            setDraft('');
            announce(POSTED);
            inputRef.current?.focus();
        } catch {
            setError(POST_FAILED);
        } finally {
            busyRef.current = false;
            setBusy(false);
        }
    };

    const closeReply = (focusToggle: string | null) => {
        setReplyFor(null);
        setReplyDraft('');
        setReplyError('');
        if (focusToggle) document.getElementById(toggleId(focusToggle))?.focus();
    };

    const toggleReply = (c: AnswerCommentModel) => {
        if (replyBusyRef.current) return;
        if (replyId === c.id) {
            closeReply(c.id);
            return;
        }
        setReplyFor({ id: c.id, nickname: c.author?.nickname ?? '' });
        setReplyDraft('');
        setReplyError('');
    };

    const submitReply = async (parentId: string) => {
        const content = replyDraft.trim();
        if (replyBusyRef.current || !content) return;
        replyBusyRef.current = true;
        setReplyBusy(true);
        setReplyError('');
        try {
            const res = await post({ content, parentId });
            if (res.status === 401) {
                triggerSessionExpired();
                return;
            }
            if (res.status === 404) {
                // 그사이 그 댓글이 지워졌다: 글은 남기고 목록을 다시 읽는다.
                setReplyError(PARENT_GONE);
                const next = await reload();
                if (next && !next.some((c) => c.id === parentId)) {
                    // 댓글이 목록에서 사라지면 입력칸도 닫고 이 답변 댓글 입력칸으로
                    setReplyFor(null);
                    setReplyDraft('');
                    setReplyError('');
                    inputRef.current?.focus();
                }
                return;
            }
            if (!res.ok) {
                setReplyError(await failureMessage(res, REPLY_FAILED));
                return;
            }
            const added = parseComment(await res.json().catch(() => null));
            if (added) onAdded(added);
            else void reload();
            announce(REPLIED);
            closeReply(parentId);
        } catch {
            setReplyError(REPLY_FAILED);
        } finally {
            replyBusyRef.current = false;
            setReplyBusy(false);
        }
    };

    const deleteButton = (c: AnswerCommentModel, reply: boolean) => (
        <button
            type="button"
            aria-haspopup="dialog"
            aria-label={reply ? '내 답글 삭제' : '내 댓글 삭제'}
            onClick={() => setConfirm(c)}
            className={cn(
                textButtonClass,
                'hover:bg-error-subtle hover:text-error-hover',
            )}
        >
            삭제
        </button>
    );

    const replyForm = (parent: AnswerCommentModel) => (
        <div id={formId}>
            <CommentField
                inputRef={replyInputRef}
                label={`${replyFor?.nickname ?? ''} 댓글에 답글`}
                placeholder="답글을 남겨보세요."
                submitLabel="답글 등록"
                emptyReason="답글 내용을 입력해 주세요."
                value={replyDraft}
                onChange={(next) => {
                    setReplyDraft(next);
                    setReplyError('');
                }}
                busy={replyBusy}
                error={replyError}
                blocked={parent.deleted}
                onSubmit={() => void submitReply(parent.id)}
                onCancel={() => closeReply(parent.id)}
            />
        </div>
    );

    return (
        <div className="mt-3 space-y-2">
            <CommentList
                comments={comments}
                label="댓글"
                actions={(c, reply) =>
                    reply ? (
                        c.isMine ? (
                            deleteButton(c, true)
                        ) : null
                    ) : (
                        <>
                            <button
                                type="button"
                                id={toggleId(c.id)}
                                aria-label={`${c.author?.nickname ?? ''} 댓글에 답글`}
                                aria-expanded={replyId === c.id}
                                aria-controls={replyId === c.id ? formId : undefined}
                                onClick={() => toggleReply(c)}
                                className={textButtonClass}
                            >
                                답글
                            </button>
                            {c.isMine && deleteButton(c, false)}
                        </>
                    )
                }
                after={(c) => (replyId === c.id ? replyForm(c) : null)}
            />
            <div className="flex items-start gap-2">
                <Avatar nickname={me.nickname} imageUrl={me.image} />
                <div className="min-w-0 flex-1">
                    <CommentField
                        inputRef={inputRef}
                        label={label}
                        placeholder="이 답변에 댓글을 남겨보세요."
                        submitLabel="댓글 등록"
                        emptyReason="댓글 내용을 입력해 주세요."
                        value={draft}
                        onChange={(next) => {
                            setDraft(next);
                            setError('');
                        }}
                        busy={busy}
                        error={error}
                        onSubmit={() => void submitComment()}
                    />
                </div>
            </div>
            {confirm &&
                createPortal(
                    <DeleteDialog
                        key={confirm.id}
                        reply={confirm.parentId !== null}
                        url={`${base}/comments/${encodeURIComponent(confirm.id)}`}
                        onClose={() => setConfirm(null)}
                        onDeleted={() => {
                            onDeleted(confirm.id);
                            setConfirm(null);
                            announce(DELETED);
                            setFocusInputTick((n) => n + 1);
                        }}
                    />,
                    document.body,
                )}
        </div>
    );
}
