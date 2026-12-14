'use client';

import { useEffect, useId, useRef, useState } from 'react';
import cn from 'classnames';
import { LockIcon, PlusIcon, Trash2Icon } from '@/components/icons';
import {
    iconButtonClass,
    secondaryButtonClass,
} from '@/components/studyParts';
import type { DeepsDetailModel } from '@/types/deeps';

/*
 * 출제·수정 화면 힌트 칸 0~3개(#178, docs/stage3-5-design.md 7절).
 * - 새 출제는 빈 칸 하나로 시작하고 hints(문자열 배열)로 보낸다. 빈 칸은 보내지 않는다.
 * - 수정은 기존 힌트에 id를 붙여 보내고, 새 힌트는 id 없이 뒤에 붙는다. 누가 산 힌트(hasBuyers)는 지울 수 없다.
 * - 옛 백엔드 상세(hints 없음)로 연 수정 화면은 지금처럼 hint 한 칸이다.
 */

export const HINT_MAX_COUNT = 3;
const HINT_MAX_LENGTH = 1000;
export const BOUGHT_EMPTY = '구매한 힌트는 비울 수 없어요.';

export interface HintDraft {
    /** 화면 안 key */
    key: number;
    /** 기존 힌트 id(새 힌트는 null) */
    id: string | null;
    value: string;
    /** 누가 산 힌트(지울 수 없음) */
    bought: boolean;
}

export interface HintValues {
    /** 'list'면 hints, 'legacy'(옛 백엔드 상세)면 hint 한 칸 */
    mode: 'list' | 'legacy';
    drafts: HintDraft[];
}

export const emptyHintValues = (): HintValues => ({
    mode: 'list',
    drafts: [{ key: 0, id: null, value: '', bought: false }],
});

/** 수정 화면: 상세의 힌트로 채운다 */
export function hintValuesOf(deeps: DeepsDetailModel): HintValues {
    if (!Array.isArray(deeps.hints)) {
        return {
            mode: 'legacy',
            drafts: [{ key: 0, id: null, value: deeps.hint ?? '', bought: false }],
        };
    }
    const drafts = [...deeps.hints]
        .sort((a, b) => a.number - b.number)
        .slice(0, HINT_MAX_COUNT)
        .map((h, i) => ({
            key: i,
            id: h.id,
            value: h.content ?? '',
            bought: h.hasBuyers === true,
        }));
    return {
        mode: 'list',
        drafts: drafts.length > 0 ? drafts : emptyHintValues().drafts,
    };
}

const filled = (d: HintDraft) => d.value.trim().length > 0;

/** 비운 산 힌트(저장을 막는다)의 위치. 없으면 -1 */
export const emptyBoughtIndex = (values: HintValues) =>
    values.mode === 'list'
        ? values.drafts.findIndex((d) => d.bought && !filled(d))
        : -1;

/** 요청 본문의 힌트 칸: 새 출제 { hints: string[] }, 수정 { hints: {id?, content}[] }, 옛 상세 { hint } */
export function hintBody(values: HintValues, method: 'POST' | 'PATCH') {
    if (values.mode === 'legacy')
        return { hint: (values.drafts[0]?.value ?? '').trim() };
    const kept = values.drafts.filter(filled);
    if (method === 'POST') return { hints: kept.map((d) => d.value.trim()) };
    return {
        hints: kept.map((d) =>
            d.id
                ? { id: d.id, content: d.value.trim() }
                : { content: d.value.trim() },
        ),
    };
}

const inputClass =
    'h-11 w-full min-w-0 flex-1 rounded-xl border border-border-input bg-surface px-3.5 text-sm text-foreground-body outline-none placeholder:text-foreground-placeholder aria-invalid:border-error';
const labelClass = 'block text-sm font-extrabold text-foreground-label';
const helpClass = 'mt-2 block text-xs font-medium';
const addOffClass =
    'aria-disabled:transition-none aria-disabled:cursor-default aria-disabled:bg-canvas aria-disabled:text-foreground-muted aria-disabled:hover:border-border aria-disabled:hover:bg-canvas';

/** "힌트 N을/를": 숫자 읽기(일·삼 → 을, 이 → 를) */
const withObject = (n: number) => `힌트 ${n}${n === 2 ? '를' : '을'}`;

export function HintFields({
    values,
    onChange,
    invalidIndex,
    inputRefs,
}: {
    values: HintValues;
    onChange: (next: HintValues) => void;
    /** 비워서 저장을 막은 산 힌트 위치(-1이면 없음) */
    invalidIndex: number;
    /** 칸 key → 입력칸(저장 막힘 때 포커스) */
    inputRefs: React.RefObject<Map<number, HTMLInputElement>>;
}) {
    const ids = {
        legend: useId(),
        help: useId(),
        max: useId(),
        prefix: useId(),
    };
    const addRef = useRef<HTMLButtonElement>(null);
    const [announce, setAnnounce] = useState('');
    // 추가·삭제 뒤 포커스를 옮길 칸 key(없으면 "힌트 추가")
    const focusRef = useRef<number | 'add' | null>(null);
    const legacy = values.mode === 'legacy';
    const { drafts } = values;
    const full = legacy || drafts.length >= HINT_MAX_COUNT;

    useEffect(() => {
        const target = focusRef.current;
        if (target === null) return;
        focusRef.current = null;
        if (target === 'add') addRef.current?.focus();
        else inputRefs.current.get(target)?.focus();
    });

    const change = (key: number, value: string) =>
        onChange({
            ...values,
            drafts: drafts.map((d) => (d.key === key ? { ...d, value } : d)),
        });

    const add = () => {
        if (full) return;
        const key = Math.max(-1, ...drafts.map((d) => d.key)) + 1;
        focusRef.current = key;
        setAnnounce(`${withObject(drafts.length + 1)} 추가했어요.`);
        onChange({
            ...values,
            drafts: [...drafts, { key, id: null, value: '', bought: false }],
        });
    };

    const remove = (index: number) => {
        const next = drafts.filter((_, i) => i !== index);
        // 같은 자리의 다음 칸, 없으면 이전 칸, 하나도 없으면 "힌트 추가"
        const neighbor = next[index] ?? next[index - 1];
        focusRef.current = neighbor ? neighbor.key : 'add';
        setAnnounce(`${withObject(index + 1)} 삭제했어요.`);
        onChange({ ...values, drafts: next });
    };

    return (
        <fieldset aria-describedby={legacy ? undefined : ids.help}>
            <legend id={ids.legend} className={labelClass}>
                힌트{' '}
                {!legacy && (
                    <span className="text-xs font-bold text-foreground-muted">
                        (최대 3개)
                    </span>
                )}
            </legend>
            <p aria-live="polite" className="sr-only">
                {announce}
            </p>
            <ol className="mt-2 space-y-2">
                {drafts.map((draft, index) => {
                    const n = index + 1;
                    const noteId = `${ids.prefix}-bought-${draft.key}`;
                    const errorId = `${ids.prefix}-error-${draft.key}`;
                    const invalid = index === invalidIndex;
                    const describedBy =
                        [draft.bought && noteId, invalid && errorId]
                            .filter(Boolean)
                            .join(' ') || undefined;
                    return (
                        <li key={draft.key}>
                            <div className="flex items-center gap-2">
                                <input
                                    ref={(el) => {
                                        if (el) inputRefs.current.set(draft.key, el);
                                        else inputRefs.current.delete(draft.key);
                                    }}
                                    aria-label={`힌트 ${n}`}
                                    aria-describedby={describedBy}
                                    aria-invalid={invalid || undefined}
                                    value={draft.value}
                                    onChange={(event) =>
                                        change(draft.key, event.target.value)
                                    }
                                    maxLength={HINT_MAX_LENGTH}
                                    placeholder="풀이의 방향을 알려주세요."
                                    className={inputClass}
                                />
                                {!legacy && !draft.bought && (
                                    <button
                                        type="button"
                                        aria-label={`힌트 ${n} 삭제`}
                                        onClick={() => remove(index)}
                                        className={iconButtonClass}
                                    >
                                        <Trash2Icon className="size-4" />
                                    </button>
                                )}
                            </div>
                            {draft.bought && (
                                <small
                                    id={noteId}
                                    className="mt-1.5 flex items-start gap-1 text-xs font-bold text-foreground-secondary"
                                >
                                    <LockIcon className="mt-0.5 size-3.5 shrink-0" />
                                    풀이자가 구매한 힌트라 삭제할 수 없어요. 고치면
                                    구매한 풀이자에게 수정됨으로 보여요.
                                </small>
                            )}
                            {invalid && (
                                <small
                                    id={errorId}
                                    className="mt-1 block text-xs font-bold text-error"
                                >
                                    {BOUGHT_EMPTY}
                                </small>
                            )}
                        </li>
                    );
                })}
            </ol>
            {!legacy && (
                <>
                    <button
                        ref={addRef}
                        type="button"
                        aria-disabled={full || undefined}
                        aria-describedby={full ? ids.max : undefined}
                        onClick={add}
                        className={cn(secondaryButtonClass, addOffClass, 'mt-2 w-full')}
                    >
                        <PlusIcon className="size-4" />
                        힌트 추가
                    </button>
                    {full && (
                        <small
                            id={ids.max}
                            className={cn(helpClass, 'text-foreground-muted')}
                        >
                            힌트는 3개까지 넣을 수 있어요.
                        </small>
                    )}
                    <small
                        id={ids.help}
                        className={cn(helpClass, 'text-foreground-muted')}
                    >
                        풀이자가 힌트를 열람하면 1코인이 차감됩니다.
                    </small>
                </>
            )}
        </fieldset>
    );
}
