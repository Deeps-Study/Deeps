'use client';

import { useEffect, useId, useRef, useState } from 'react';
import cn from 'classnames';
import { cardClass } from '@/app/study/components/StudyQuizzes';
import { CheckIcon, ChevronDownIcon } from '@/components/icons';
import {
    FEEDBACK_FAILED,
    FEEDBACK_KINDS,
    INBOX_TEXT,
    type FeedbackKind,
} from '@/constants/feedback';
import { triggerSessionExpired } from '@/utils/sessionExpiredStore';
import { triggerToast } from '@/utils/toastStore';
import { sentAt, type Opinion } from './inboxModel';

/*
 * #224 의견 카드(docs/onboarding-feedback-design.md 3-2·3-3절).
 * 본문·보낸 화면은 남이 쓴 글이라 글자로만 그린다(HTML·링크로 만들지 않는다).
 */

const FOLD_LINES = 8;

const kindTone: Record<FeedbackKind, string> = {
    BUG: 'bg-error-subtle text-error-hover',
    SUGGESTION: 'bg-primary-subtle text-primary-strong',
    OTHER: 'bg-surface-muted text-foreground-secondary',
};

/** 확인 표시 저장. 실패면 알리고 null */
async function saveChecked(
    id: string,
    checked: boolean,
): Promise<{ checked: boolean; unchecked: number } | null> {
    try {
        const res = await fetch(`/api/admin/feedback/${encodeURIComponent(id)}`, {
            method: 'PATCH',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ checked }),
        });
        if (res.status === 401) {
            triggerSessionExpired();
            return null;
        }
        if (res.ok) {
            const data = await res.json();
            if (typeof data?.uncheckedCount === 'number')
                return {
                    checked: Boolean(data.checkedAt),
                    unchecked: data.uncheckedCount,
                };
        }
    } catch {
        // 네트워크 오류·잘못된 응답: 정해진 문구
    }
    triggerToast(FEEDBACK_FAILED.check);
    return null;
}

/** 본문이 8줄을 넘는지. 접힘·펼침과 관계없이 전체 높이로 재고, 폭이 바뀌거나 글꼴이 늦게 오면 다시 잰다 */
function useIsLong(ref: React.RefObject<HTMLElement | null>) {
    const [isLong, setIsLong] = useState(false);
    useEffect(() => {
        const el = ref.current;
        if (!el) return;
        const measure = () => {
            const line = parseFloat(getComputedStyle(el).lineHeight);
            setIsLong(el.scrollHeight > line * FOLD_LINES + 1);
        };
        const observer = new ResizeObserver(measure);
        observer.observe(el);
        document.fonts.addEventListener('loadingdone', measure);
        return () => {
            observer.disconnect();
            document.fonts.removeEventListener('loadingdone', measure);
        };
    }, [ref]);
    return isLong;
}

interface OpinionCardProps {
    item: Opinion;
    onSaved: (id: string, checked: boolean, unchecked: number) => void;
}

export function OpinionCard({ item, onSaved }: OpinionCardProps) {
    const headId = useId();
    const bodyId = useId();
    const bodyRef = useRef<HTMLParagraphElement>(null);
    const isLong = useIsLong(bodyRef);
    const [expanded, setExpanded] = useState(false);
    const [saving, setSaving] = useState(false);
    const savingRef = useRef(false);
    const { checked } = item;

    const toggleChecked = async () => {
        if (savingRef.current) return;
        savingRef.current = true;
        setSaving(true);
        const saved = await saveChecked(item.id, !checked);
        savingRef.current = false;
        setSaving(false);
        if (saved) onSaved(item.id, saved.checked, saved.unchecked);
    };

    return (
        <article
            aria-labelledby={headId}
            tabIndex={-1}
            className={cn(
                cardClass,
                // 640px 이상은 확인함 버튼이 머리 줄 오른쪽 칸, 미만은 맨 아래 줄
                'grid grid-cols-[minmax(0,1fr)] p-4 sm:grid-cols-[minmax(0,1fr)_auto] sm:gap-x-4 sm:p-5',
                checked && 'bg-canvas!',
            )}
        >
            <div
                id={headId}
                className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs"
            >
                <span
                    className={cn(
                        'rounded-full px-2.5 py-1 font-extrabold',
                        kindTone[item.kind],
                    )}
                >
                    {FEEDBACK_KINDS.find((k) => k.code === item.kind)?.label}
                </span>
                {!checked && (
                    <span className="rounded-full border border-primary-strong px-2 py-0.5 font-extrabold text-primary-strong">
                        {INBOX_TEXT.fresh}
                    </span>
                )}
                <time
                    dateTime={item.createdAt}
                    className="text-foreground-muted tabular-nums"
                >
                    {sentAt(item.createdAt)}
                </time>
            </div>

            <div className="mt-3 min-w-0 sm:col-span-2">
                <p
                    ref={bodyRef}
                    id={bodyId}
                    className={cn(
                        'text-sm leading-6 whitespace-pre-wrap wrap-anywhere',
                        checked
                            ? 'text-foreground-secondary'
                            : 'text-foreground-body',
                        !expanded && 'line-clamp-8',
                    )}
                >
                    {item.content}
                </p>
                {isLong && (
                    <button
                        type="button"
                        aria-expanded={expanded}
                        aria-controls={bodyId}
                        onClick={() => setExpanded(!expanded)}
                        className="mt-1 inline-flex min-h-10 items-center gap-1 text-xs font-extrabold text-primary-strong hover:cursor-pointer hover:underline"
                    >
                        {expanded ? INBOX_TEXT.fold : INBOX_TEXT.showAll}
                        <ChevronDownIcon
                            className={cn('size-4', expanded && 'rotate-180')}
                        />
                    </button>
                )}
            </div>

            <dl className="mt-3 grid min-w-0 grid-cols-[minmax(0,1fr)] gap-1 text-xs leading-5 text-foreground-muted sm:col-span-2 sm:flex sm:gap-4">
                <div className="flex min-w-0 gap-1.5 sm:shrink-0">
                    <dt className="shrink-0">{INBOX_TEXT.author}</dt>
                    <dd className="min-w-0 font-bold wrap-anywhere text-foreground-secondary">
                        {item.author}
                    </dd>
                </div>
                <div className="flex min-w-0 gap-1.5">
                    <dt className="shrink-0">{INBOX_TEXT.page}</dt>
                    <dd className="min-w-0 font-bold break-all text-foreground-secondary">
                        {item.pagePath ?? '-'}
                    </dd>
                </div>
            </dl>

            <button
                type="button"
                aria-pressed={checked}
                aria-disabled={saving || undefined}
                aria-describedby={headId}
                onClick={() => void toggleChecked()}
                className={cn(
                    'mt-4 inline-flex min-h-10 items-center gap-1.5 justify-self-start rounded-xl border px-3 text-xs font-extrabold transition hover:cursor-pointer aria-disabled:cursor-default sm:col-start-2 sm:row-start-1 sm:mt-0 sm:self-start',
                    checked
                        ? 'border-primary-strong bg-primary-subtle text-primary-strong'
                        : 'border-border bg-surface text-foreground-secondary hover:border-border-strong',
                )}
            >
                {checked ? (
                    <CheckIcon className="size-4" />
                ) : (
                    <span
                        aria-hidden="true"
                        className="size-4 rounded-full border-2 border-border-strong"
                    />
                )}
                {INBOX_TEXT.check}
            </button>
        </article>
    );
}
