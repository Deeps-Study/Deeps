'use client';

import { useEffect, useId, useRef, useState } from 'react';
import cn from 'classnames';
import MarkdownEditor from '@/components/Editor/MarkdownEditor';
import { TiptapViewer } from '@/components/TiptapViewer';
import {
    primaryButtonClass,
    secondaryButtonClass,
} from '@/components/studyParts';
import { cardClass } from '@/app/study/components/StudyQuizzes';
import { hasEditorContent } from '@/utils/editor';
import { triggerSessionExpired } from '@/utils/sessionExpiredStore';
import { triggerToast } from '@/utils/toastStore';
import {
    CardEmpty,
    CardError,
    ExpandableBox,
    failureMessage,
    skeletonBlock,
} from './quizParts';

/* 풀이자 aside 답변 Card(#158 6단계): 답변 작성·내 답변·수정·마감 순간 자동 제출. */

const SUBMITTED_TOAST = '답변을 제출했어요.';
const UPDATED_TOAST = '답변을 수정했어요.';
const SUBMIT_FAILED = '답변을 제출하지 못했어요. 잠시 후 다시 시도해 주세요.';
const UPDATE_FAILED = '답변을 수정하지 못했어요. 잠시 후 다시 시도해 주세요.';
const MY_LOAD_FAILED = '내 답변을 불러오지 못했어요.';

/** 내 답변 상태: 제출 안 함 / 읽는 중 / 읽지 못함 / 있음 */
export type MyAnswerState =
    | { status: 'none' }
    | { status: 'loading' }
    | { status: 'failed' }
    | { status: 'ready'; content: string; recommendCount?: number };

export function AnswerCard({
    studyId,
    deepsId,
    expired,
    my,
    onRetryMy,
    onSubmitted,
}: {
    studyId: string;
    deepsId: string;
    expired: boolean;
    my: MyAnswerState;
    onRetryMy: () => void;
    /** 제출(isNew)·수정에 성공하면 보낸 내용으로 부른다. */
    onSubmitted: (content: string, isNew: boolean) => void;
}) {
    const headingId = useId();
    const errorId = useId();
    // 제출한 답변을 고치는 중인지(미제출이면 늘 작성 중)
    const [revising, setRevising] = useState(false);
    const [draft, setDraft] = useState('');
    const draftRef = useRef('');
    const [submitting, setSubmitting] = useState(false);
    const submittingRef = useRef(false);
    const [error, setError] = useState('');
    // 마감 순간 자동 제출이 실패했을 때 잃지 않게 보여 줄 쓰던 글
    const [unsent, setUnsent] = useState<string | null>(null);

    const wantsEdit =
        my.status === 'none' || (my.status === 'ready' && revising);
    const editing = wantsEdit && !expired;

    const changeDraft = (html: string) => {
        draftRef.current = html;
        setDraft(html);
    };

    const submit = async (html: string, auto = false) => {
        if (submittingRef.current) return;
        submittingRef.current = true;
        setSubmitting(true);
        setError('');
        const isNew = my.status !== 'ready';
        const fallback = isNew ? SUBMIT_FAILED : UPDATE_FAILED;
        const base = `/api/studies/${encodeURIComponent(studyId)}/deeps/${encodeURIComponent(deepsId)}/answers`;
        try {
            const res = await fetch(isNew ? base : `${base}/me`, {
                method: isNew ? 'POST' : 'PATCH',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ content: html }),
            });
            if (res.status === 401) {
                triggerSessionExpired();
                return;
            }
            if (!res.ok) {
                setError(await failureMessage(res, fallback));
                if (auto) setUnsent(html);
                return;
            }
            onSubmitted(html, isNew);
            setRevising(false);
            triggerToast(isNew ? SUBMITTED_TOAST : UPDATED_TOAST);
        } catch {
            setError(fallback);
            if (auto) setUnsent(html);
        } finally {
            submittingRef.current = false;
            setSubmitting(false);
        }
    };

    // 마감 순간: 쓰던 글이 있으면 한 번 자동 제출(미제출 POST·제출함 PATCH), 비어 있으면 보내지 않는다.
    const autoSubmittedRef = useRef(false);
    useEffect(() => {
        if (!expired || autoSubmittedRef.current) return;
        autoSubmittedRef.current = true;
        if (wantsEdit && hasEditorContent(draftRef.current)) {
            void submit(draftRef.current, true);
        } else {
            setRevising(false);
        }
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [expired]);

    const startRevise = () => {
        if (my.status !== 'ready') return;
        changeDraft(my.content);
        setError('');
        setRevising(true);
    };

    const cancelRevise = () => {
        setError('');
        setRevising(false);
    };

    let body: React.ReactNode;
    if (editing) {
        body = (
            <>
                <h2
                    id={headingId}
                    className="text-xl font-black text-foreground-strong"
                >
                    답변 작성
                </h2>
                <MarkdownEditor
                    studyId={studyId}
                    labelledBy={headingId}
                    required
                    placeholder="답변을 작성하세요."
                    className="mt-5"
                    contentClassName="[&_.tiptap]:min-h-40"
                    initialContent={
                        my.status === 'ready' ? my.content : undefined
                    }
                    onChange={changeDraft}
                />
                {error && (
                    <p
                        id={errorId}
                        role="alert"
                        className="mt-4 text-xs text-error"
                    >
                        {error}
                    </p>
                )}
                <button
                    type="button"
                    disabled={!hasEditorContent(draft) || submitting}
                    aria-describedby={error ? errorId : undefined}
                    onClick={() => submit(draftRef.current)}
                    className={cn(primaryButtonClass, 'mt-5 w-full py-3')}
                >
                    답변 제출하기
                </button>
                {my.status === 'ready' && (
                    <button
                        type="button"
                        disabled={submitting}
                        onClick={cancelRevise}
                        className={cn(secondaryButtonClass, 'mt-2 w-full')}
                    >
                        취소
                    </button>
                )}
            </>
        );
    } else {
        let content: React.ReactNode;
        if (wantsEdit && submitting) {
            // 마감 순간 자동 제출 중
            content = (
                <div aria-busy="true" className="mt-5 space-y-2">
                    <span className="sr-only">제출하는 중</span>
                    <div className={cn(skeletonBlock, 'h-4 w-full')} />
                    <div className={cn(skeletonBlock, 'h-4 w-2/3')} />
                </div>
            );
        } else if (my.status === 'loading') {
            content = (
                <div aria-busy="true" className="mt-5 space-y-2">
                    <span className="sr-only">불러오는 중</span>
                    <div className={cn(skeletonBlock, 'h-4 w-full')} />
                    <div className={cn(skeletonBlock, 'h-4 w-2/3')} />
                </div>
            );
        } else if (my.status === 'failed') {
            content = (
                <div className="mt-5">
                    <CardError message={MY_LOAD_FAILED} onRetry={onRetryMy} />
                </div>
            );
        } else if (my.status === 'none') {
            content = (
                <div className="mt-5">
                    <CardEmpty message="제출한 답변이 없어요." />
                </div>
            );
        } else {
            content = (
                <ExpandableBox
                    collapsedClassName="max-h-96"
                    className="mt-5 text-sm leading-6 text-foreground-secondary"
                >
                    <TiptapViewer html={my.content} />
                </ExpandableBox>
            );
        }
        body = (
            <>
                <h2
                    id={headingId}
                    className="text-xl font-black text-foreground-strong"
                >
                    내 답변
                </h2>
                {content}
                {error && (
                    <p role="alert" className="mt-4 text-xs text-error">
                        {error}
                    </p>
                )}
                {unsent !== null && (
                    <div className="mt-4 rounded-xl border border-dashed border-border p-4">
                        <p className="text-xs font-bold text-foreground-muted">
                            보내지 못한 답변이에요. 필요하면 복사해 두세요.
                        </p>
                        <div className="mt-2 text-sm leading-6 text-foreground-secondary select-text">
                            <TiptapViewer html={unsent} />
                        </div>
                    </div>
                )}
                {my.status === 'ready' && !expired && (
                    <button
                        type="button"
                        onClick={startRevise}
                        className={cn(secondaryButtonClass, 'mt-5 w-full')}
                    >
                        답변 수정하기
                    </button>
                )}
            </>
        );
    }

    return (
        // 편집 영역 이름이 h2 "답변 작성"이라 Card에는 이름을 따로 붙이지 않는다(이름이 겹치지 않게).
        <section className={cn(cardClass, 'p-6 md:p-7')}>
            {body}
        </section>
    );
}
