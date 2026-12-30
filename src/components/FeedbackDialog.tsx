'use client';

import { useId, useRef, useState } from 'react';
import cn from 'classnames';
import { primaryOffClass } from '@/app/study/[studyId]/quiz/[quizId]/components/hintParts';
import {
    FEEDBACK_FAILED,
    FEEDBACK_KINDS,
    FEEDBACK_MAX,
    FEEDBACK_TEXT,
    type FeedbackKind,
} from '@/constants/feedback';
import { triggerSessionExpired } from '@/utils/sessionExpiredStore';
import { triggerToast } from '@/utils/toastStore';
import Dialog from './Dialog';
import {
    pressClass,
    primaryButtonClass,
    secondaryButtonClass,
} from './studyParts';

/*
 * 의견 보내기 창(#224, docs/onboarding-feedback-design.md 2-2~2-6절).
 * - 바깥 클릭으로 닫히지 않고 Esc·취소로 묻지 않고 닫힌다. 보내는 중에는 취소처럼 Esc도 닫지 않는다.
 * - 쓰던 종류·내용은 이 탭이 열려 있는 동안 메모리에만 둔다(저장소·로그·주소에 남기지 않는다). 보내면 지운다.
 * - 실패 문구: 4xx는 서버 문구 먼저, 5xx·네트워크 오류는 서버 문구가 있어도 기본 문구.
 */

interface Draft {
    kind: FeedbackKind | null;
    content: string;
}
const EMPTY_DRAFT: Draft = { kind: null, content: '' };
let savedDraft = EMPTY_DRAFT;
const readDraft = () => savedDraft;
const writeDraft = (draft: Draft) => {
    savedDraft = draft;
};

const labelClass = 'block text-sm font-extrabold text-foreground-label';
const textareaClass =
    'mt-2 block min-h-40 w-full min-w-0 resize-y rounded-xl border border-border-input bg-surface px-3.5 py-2.5 text-sm leading-6 text-foreground-body outline-none placeholder:text-foreground-placeholder';
const fieldErrorClass = 'text-xs font-medium text-error-hover';

function Required() {
    return (
        <b className="text-primary-hover" aria-hidden="true">
            {' '}
            *
        </b>
    );
}

/** 글자 수(코드 포인트, 이모지 하나 = 1자) */
const countOf = (value: string) => Array.from(value).length;

/**
 * 상한을 넘으면 방금 넣은 글(커서 바로 앞)에서 넘친 만큼만 뺀다.
 * 커서가 끝으로 가지 않게 입력칸을 직접 고친다.
 */
function limitContent(input: HTMLTextAreaElement): string {
    const { value } = input;
    const over = countOf(value) - FEEDBACK_MAX;
    if (over <= 0) return value;
    const caret = input.selectionStart;
    const head = Array.from(value.slice(0, caret));
    const kept = head.slice(0, Math.max(0, head.length - over)).join('');
    const next = Array.from(kept + value.slice(caret))
        .slice(0, FEEDBACK_MAX)
        .join('');
    input.value = next;
    input.setSelectionRange(kept.length, kept.length);
    return next;
}

type SendResult = 'sent' | 'expired' | { message: string };

async function sendFeedback(body: {
    kind: FeedbackKind;
    content: string;
    pagePath: string;
}): Promise<SendResult> {
    try {
        const res = await fetch('/api/feedback', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(body),
        });
        if (res.ok) return 'sent';
        if (res.status === 401) return 'expired';
        if (res.status < 500) {
            const data = await res.json().catch(() => null);
            if (typeof data?.message === 'string' && data.message)
                return { message: data.message };
        }
    } catch {
        // 네트워크 오류: 기본 문구
    }
    return { message: FEEDBACK_FAILED.send };
}

interface FeedbackDialogProps {
    /** 창을 연 순간의 경로(쿼리·해시 없음) */
    pagePath: string;
    onClose: () => void;
}

export default function FeedbackDialog({
    pagePath,
    onClose,
}: FeedbackDialogProps) {
    const baseId = useId();
    const ids = {
        title: `${baseId}-title`,
        description: `${baseId}-description`,
        caution: `${baseId}-caution`,
        kind: `${baseId}-kind`,
        kindError: `${baseId}-kind-error`,
        content: `${baseId}-content`,
        contentMax: `${baseId}-content-max`,
        contentError: `${baseId}-content-error`,
    };
    const [{ kind, content }, setDraft] = useState<Draft>(readDraft);
    const [kindError, setKindError] = useState(false);
    const [contentError, setContentError] = useState(false);
    const [sendError, setSendError] = useState('');
    const [sending, setSending] = useState(false);
    const sendingRef = useRef(false);
    const firstKindRef = useRef<HTMLButtonElement>(null);
    const contentRef = useRef<HTMLTextAreaElement>(null);

    const count = countOf(content);
    const isFull = count >= FEEDBACK_MAX;

    const changeDraft = (change: Partial<Draft>) => {
        writeDraft({ ...readDraft(), ...change });
        setDraft(readDraft());
    };
    const changeContent = (value: string) => {
        changeDraft({ content: value });
        setContentError(false);
    };

    const close = () => {
        if (!sendingRef.current) onClose();
    };

    const handleSubmit = async (event: React.FormEvent) => {
        event.preventDefault();
        if (sendingRef.current) return;
        const trimmed = content.trim();
        setSendError('');
        setKindError(!kind);
        setContentError(!trimmed);
        if (!kind || !trimmed) {
            (kind ? contentRef : firstKindRef).current?.focus();
            return;
        }

        sendingRef.current = true;
        setSending(true);
        const result = await sendFeedback({ kind, content: trimmed, pagePath });
        sendingRef.current = false;
        if (result === 'sent') {
            writeDraft(EMPTY_DRAFT);
            onClose();
            triggerToast(FEEDBACK_TEXT.sent);
            return;
        }
        setSending(false);
        if (result === 'expired') triggerSessionExpired();
        else setSendError(result.message);
    };

    return (
        <Dialog
            labelledBy={ids.title}
            describedBy={`${ids.description} ${ids.caution}`}
            onClose={close}
            closeOnBackdrop={false}
            className="max-w-lg"
        >
            <h2 id={ids.title} className="text-2xl font-black">
                {FEEDBACK_TEXT.title}
            </h2>
            <p
                id={ids.description}
                className="mt-2 text-sm leading-6 break-keep text-foreground-muted"
            >
                {FEEDBACK_TEXT.description}
            </p>
            <p
                id={ids.caution}
                className="mt-1 text-xs leading-5 font-bold break-keep text-foreground-secondary"
            >
                {FEEDBACK_TEXT.caution}
            </p>

            <form onSubmit={handleSubmit} noValidate className="mt-6 grid gap-5">
                <div className="min-w-0">
                    <p id={ids.kind} className={labelClass}>
                        {FEEDBACK_TEXT.kind}
                        <Required />
                    </p>
                    <div
                        role="group"
                        aria-labelledby={ids.kind}
                        aria-describedby={kindError ? ids.kindError : undefined}
                        className="mt-2 grid grid-cols-3 gap-2"
                    >
                        {FEEDBACK_KINDS.map((k, i) => (
                            <button
                                key={k.code}
                                ref={i === 0 ? firstKindRef : undefined}
                                type="button"
                                aria-pressed={kind === k.code}
                                disabled={sending}
                                onClick={() => {
                                    changeDraft({ kind: k.code });
                                    setKindError(false);
                                }}
                                className={cn(
                                    pressClass,
                                    'h-11 min-w-0 text-sm font-extrabold disabled:cursor-default',
                                )}
                            >
                                {k.label}
                            </button>
                        ))}
                    </div>
                    {kindError && (
                        <p
                            id={ids.kindError}
                            className={cn(fieldErrorClass, 'mt-2')}
                        >
                            {FEEDBACK_TEXT.noKind}
                        </p>
                    )}
                </div>

                <div className="min-w-0">
                    <label htmlFor={ids.content} className={labelClass}>
                        {FEEDBACK_TEXT.content}
                        <Required />
                    </label>
                    {/* maxLength는 UTF-16으로 세어 이모지를 두 자로 보므로 쓰지 않고 limitContent로 맞춘다 */}
                    <textarea
                        ref={contentRef}
                        id={ids.content}
                        value={content}
                        onChange={(event) => {
                            // 한글 조합 중에 값을 바꾸면 조합이 깨진다. 조합이 끝난 뒤 자른다.
                            const composing = (event.nativeEvent as InputEvent)
                                .isComposing;
                            changeContent(
                                composing
                                    ? event.target.value
                                    : limitContent(event.target),
                            );
                        }}
                        onCompositionEnd={(event) =>
                            changeContent(limitContent(event.currentTarget))
                        }
                        placeholder={
                            FEEDBACK_KINDS.find((k) => k.code === kind)
                                ?.placeholder ?? FEEDBACK_TEXT.placeholder
                        }
                        required
                        readOnly={sending}
                        aria-invalid={contentError}
                        aria-describedby={cn(
                            ids.contentMax,
                            contentError && ids.contentError,
                        )}
                        className={textareaClass}
                    />
                    <div className="mt-2 flex justify-between gap-2 text-xs font-medium">
                        {contentError && (
                            <p id={ids.contentError} className={fieldErrorClass}>
                                {FEEDBACK_TEXT.noContent}
                            </p>
                        )}
                        <span
                            aria-hidden="true"
                            className={cn(
                                'ml-auto tabular-nums',
                                isFull
                                    ? 'text-error-hover'
                                    : 'text-foreground-muted',
                            )}
                        >
                            {`${count}/${FEEDBACK_MAX}`}
                        </span>
                        <span id={ids.contentMax} className="sr-only">
                            {FEEDBACK_TEXT.maxSr}
                        </span>
                        <span aria-live="polite" className="sr-only">
                            {isFull ? FEEDBACK_TEXT.fullSr : ''}
                        </span>
                    </div>
                </div>

                <p className="min-w-0 text-xs leading-5 break-all text-foreground-muted">
                    {`${FEEDBACK_TEXT.sentFrom} `}
                    <span className="font-bold text-foreground-secondary">
                        {pagePath}
                    </span>
                </p>

                {sendError && (
                    <p
                        role="alert"
                        className={cn(fieldErrorClass, 'min-w-0 wrap-anywhere')}
                    >
                        {sendError}
                    </p>
                )}

                <div className="mt-2 grid grid-cols-2 gap-2">
                    <button
                        type="button"
                        onClick={close}
                        disabled={sending}
                        className={cn(secondaryButtonClass, 'w-full')}
                    >
                        {FEEDBACK_TEXT.cancel}
                    </button>
                    <button
                        type="submit"
                        aria-disabled={sending || undefined}
                        className={cn(
                            primaryButtonClass,
                            primaryOffClass,
                            'w-full',
                        )}
                    >
                        {sending ? FEEDBACK_TEXT.sending : FEEDBACK_TEXT.send}
                    </button>
                </div>
            </form>
        </Dialog>
    );
}
