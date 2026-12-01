'use client';

import { useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import cn from 'classnames';
import Dialog from '@/components/Dialog';
import { PlusIcon, Trash2Icon, XIcon } from '@/components/icons';
import {
    iconButtonClass,
    primaryButtonClass,
    secondaryButtonClass,
} from '@/components/studyParts';

/* 스터디 참여 규칙 모달. 규칙은 rule 문자열을 줄 단위로 나눈 목록이고, 저장할 때 줄바꿈으로 합친다. */

export function splitRules(rule: string | undefined | null): string[] {
    return (rule ?? '')
        .split('\n')
        .map((line) => line.trim())
        .filter(Boolean);
}

interface Draft {
    key: number;
    text: string;
}

/** 내용에 따라 높이가 늘어나는 입력 칸(안에서 스크롤되지 않는다) */
function AutoTextarea({
    value,
    onChange,
    label,
}: {
    value: string;
    onChange: (value: string) => void;
    label: string;
}) {
    const ref = useRef<HTMLTextAreaElement>(null);

    useLayoutEffect(() => {
        const el = ref.current;
        if (!el) return;
        el.style.height = 'auto';
        // 테두리까지 더해야 내용이 칸 안에 다 들어간다.
        el.style.height = `${el.scrollHeight + el.offsetHeight - el.clientHeight}px`;
    }, [value]);

    return (
        <textarea
            ref={ref}
            rows={1}
            aria-label={label}
            value={value}
            onChange={(event) => onChange(event.target.value)}
            className="block min-h-11 w-full resize-none overflow-hidden rounded-xl border border-border-input bg-surface px-3.5 py-2.5 text-sm leading-6 text-foreground-body outline-none placeholder:text-foreground-placeholder"
            placeholder="규칙을 입력하세요"
        />
    );
}

export default function RulesModal({
    rule,
    isHost,
    onClose,
    onSave,
}: {
    rule: string | undefined;
    isHost: boolean;
    onClose: () => void;
    /** 저장할 rule 문자열을 받아 저장한다. 실패하면 오류 문구를 던진다. */
    onSave: (rule: string) => Promise<void>;
}) {
    const titleId = useId();
    const errorId = useId();
    const rules = splitRules(rule);
    const [drafts, setDrafts] = useState<Draft[] | null>(null);
    const [saving, setSaving] = useState(false);
    const [error, setError] = useState('');
    const nextKey = useRef(0);
    const bodyRef = useRef<HTMLDivElement>(null);
    const editing = drafts !== null;
    const switched = useRef(false);

    // 보기·수정 모드를 바꾸면 누른 버튼이 사라지므로 새 모드의 첫 칸(또는 버튼)으로 포커스를 옮긴다.
    useEffect(() => {
        if (!switched.current) {
            switched.current = true;
            return;
        }
        bodyRef.current
            ?.querySelector<HTMLElement>(editing ? 'textarea, button' : 'button')
            ?.focus();
    }, [editing]);

    const makeDraft = (text: string): Draft => {
        nextKey.current += 1;
        return { key: nextKey.current, text };
    };

    const startEdit = () => {
        setError('');
        setDrafts(rules.map(makeDraft));
    };

    const save = async () => {
        if (!drafts) return;
        // 줄 단위로 저장하므로 규칙 안의 줄바꿈은 공백으로 바꾸고, 빈 규칙은 뺀다.
        const next = drafts
            .map((draft) => draft.text.replace(/\s*\n\s*/g, ' ').trim())
            .filter(Boolean);
        setSaving(true);
        setError('');
        try {
            await onSave(next.join('\n'));
            setDrafts(null);
        } catch (err) {
            setError(
                err instanceof Error && err.message
                    ? err.message
                    : '규칙을 저장하지 못했어요. 잠시 후 다시 시도해 주세요.',
            );
        } finally {
            setSaving(false);
        }
    };

    return (
        <Dialog labelledBy={titleId} onClose={onClose} className="max-w-xl">
            <div className="flex items-center justify-between">
                <h2 id={titleId} className="text-xl font-black text-foreground-strong">
                    스터디 참여 규칙
                </h2>
                <button
                    type="button"
                    aria-label="닫기"
                    onClick={onClose}
                    className={iconButtonClass}
                >
                    <XIcon className="size-5" />
                </button>
            </div>

            <div ref={bodyRef}>
            {drafts ? (
                <>
                    <ol className="mt-5 space-y-2">
                        {drafts.map((draft, index) => (
                            <li key={draft.key} className="flex items-start gap-2">
                                <span className="w-6 shrink-0 pt-3 text-sm font-black text-primary-strong tabular-nums">
                                    {String(index + 1).padStart(2, '0')}
                                </span>
                                <div className="min-w-0 flex-1">
                                    <AutoTextarea
                                        label={`규칙 ${index + 1}`}
                                        value={draft.text}
                                        onChange={(text) =>
                                            setDrafts((prev) =>
                                                (prev ?? []).map((d) =>
                                                    d.key === draft.key ? { ...d, text } : d,
                                                ),
                                            )
                                        }
                                    />
                                </div>
                                <button
                                    type="button"
                                    aria-label={`규칙 ${index + 1} 삭제`}
                                    onClick={() =>
                                        setDrafts((prev) =>
                                            (prev ?? []).filter((d) => d.key !== draft.key),
                                        )
                                    }
                                    className={cn(iconButtonClass, 'mt-1')}
                                >
                                    <Trash2Icon className="size-4" />
                                </button>
                            </li>
                        ))}
                    </ol>
                    <button
                        type="button"
                        onClick={() => setDrafts((prev) => [...(prev ?? []), makeDraft('')])}
                        className={cn(secondaryButtonClass, 'mt-3 w-full')}
                    >
                        <PlusIcon className="size-4" />
                        규칙 추가
                    </button>
                    {error && (
                        <p id={errorId} role="alert" className="mt-4 text-xs text-error">
                            {error}
                        </p>
                    )}
                    <button
                        type="button"
                        onClick={save}
                        disabled={saving}
                        aria-describedby={error ? errorId : undefined}
                        className={cn(primaryButtonClass, 'mt-6 w-full')}
                    >
                        규칙 저장하기
                    </button>
                </>
            ) : (
                <>
                    {rules.length === 0 ? (
                        <div className="mt-5 rounded-2xl border border-dashed border-border p-8 text-center">
                            <p className="font-bold text-foreground-muted">
                                아직 등록된 규칙이 없어요.
                            </p>
                            <p className="mt-1 text-xs text-foreground-subtle">
                                방장만 스터디 규칙을 추가할 수 있습니다.
                            </p>
                        </div>
                    ) : (
                        <ol className="mt-5 space-y-2">
                            {rules.map((text, index) => (
                                <li
                                    key={`${index}-${text}`}
                                    className="flex gap-3 rounded-xl bg-canvas p-4 text-sm leading-6"
                                >
                                    <span className="w-6 shrink-0 font-black text-primary-strong tabular-nums">
                                        {String(index + 1).padStart(2, '0')}
                                    </span>
                                    <span className="min-w-0 break-words">{text}</span>
                                </li>
                            ))}
                        </ol>
                    )}
                    {isHost && (
                        <button
                            type="button"
                            onClick={startEdit}
                            className={cn(primaryButtonClass, 'mt-6 w-full')}
                        >
                            규칙 수정하기
                        </button>
                    )}
                </>
            )}
            </div>
        </Dialog>
    );
}
