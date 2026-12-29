'use client';

import { useEffect, useId, useRef } from 'react';
import cn from 'classnames';
import { PlusIcon, Trash2Icon } from '@/components/icons';
import {
    iconButtonClass,
    multiTagClass,
    secondaryButtonClass,
} from '@/components/studyParts';
import type { DeepsDetailModel, DeepsType } from '@/types/deeps';

/*
 * 출제·수정 화면 "문제 유형 및 정답" 영역(#170, docs/stage3-2-design.md 1절).
 * 유형을 바꿔도 같은 화면 안에서는 유형마다 입력하던 값이 남고, 보낼 때는 고른 유형의 값만 보낸다.
 */

export const CHOICES_MIN = 2;
export const CHOICES_MAX = 5;
const CHOICE_MAX = 200;
const GUIDE_MAX = 1000;
const TEMPLATE_MAX = 10000;

export interface ChoiceDraft {
    /** 화면 안에서만 쓰는 키(지워도 다른 보기의 입력·정답이 따라가도록) */
    key: number;
    text: string;
    correct: boolean;
}

export interface QuizTypeValues {
    type: DeepsType;
    choices: ChoiceDraft[];
    /** O/X 정답(true = O). 고르기 전 null */
    ox: boolean | null;
    guide: string;
    template: string;
}

let nextKey = 1;
const newChoice = (text = '', correct = false): ChoiceDraft => ({
    key: nextKey++,
    text,
    correct,
});

/** 새 문제: 처음 유형은 객관식, 보기 2개 */
export function emptyTypeValues(): QuizTypeValues {
    return {
        type: 'MULTIPLE_CHOICE',
        choices: [newChoice(), newChoice()],
        ox: null,
        guide: '',
        template: '',
    };
}

const TYPES: DeepsType[] = ['MULTIPLE_CHOICE', 'OX', 'SUBJECTIVE', 'CODE'];

/** 수정 화면: 저장된 값. 유형이 없는 기존 문제는 주관식(결정 12-09) */
export function typeValuesOf(deeps: DeepsDetailModel): QuizTypeValues {
    const type =
        deeps.type && TYPES.includes(deeps.type) ? deeps.type : 'SUBJECTIVE';
    const empty = emptyTypeValues();
    const saved = Array.isArray(deeps.choices) ? deeps.choices : [];
    const correct = Array.isArray(deeps.correctChoiceIndexes)
        ? deeps.correctChoiceIndexes
        : [];
    return {
        type,
        choices:
            type === 'MULTIPLE_CHOICE' && saved.length >= CHOICES_MIN
                ? saved.map((text, i) => newChoice(text, correct.includes(i)))
                : empty.choices,
        ox: typeof deeps.correctOx === 'boolean' ? deeps.correctOx : null,
        guide: deeps.gradingGuide ?? '',
        template: deeps.codeTemplate ?? '',
    };
}

/** 고른 유형의 값을 다 채웠는지(객관식: 빈 보기 없음·정답 하나 이상, O/X: 정답 고름) */
export function typeValuesComplete(values: QuizTypeValues) {
    if (values.type === 'MULTIPLE_CHOICE') {
        return (
            values.choices.length >= CHOICES_MIN &&
            values.choices.every((c) => c.text.trim().length > 0) &&
            values.choices.some((c) => c.correct)
        );
    }
    if (values.type === 'OX') return values.ox !== null;
    return true;
}

/** 요청 본문의 유형 필드: 고른 유형의 값만(비운 가이드·템플릿은 보내지 않는다) */
export function typeBody(values: QuizTypeValues): Record<string, unknown> {
    switch (values.type) {
        case 'MULTIPLE_CHOICE':
            return {
                type: values.type,
                choices: values.choices.map((c) => c.text.trim()),
                correctChoiceIndexes: values.choices.flatMap((c, i) =>
                    c.correct ? [i] : [],
                ),
            };
        case 'OX':
            return { type: values.type, correctOx: values.ox };
        case 'SUBJECTIVE':
            return values.guide.trim()
                ? { type: values.type, gradingGuide: values.guide.trim() }
                : { type: values.type };
        case 'CODE':
            return values.template.trim()
                ? { type: values.type, codeTemplate: values.template }
                : { type: values.type };
    }
}

const TYPE_LABEL: Record<DeepsType, string> = {
    MULTIPLE_CHOICE: '객관식',
    OX: 'O/X',
    SUBJECTIVE: '주관식',
    CODE: '코드 입력',
};

const labelClass = 'block text-sm font-extrabold text-foreground-label';
const helpClass = 'mt-2 flex justify-between gap-2 text-xs font-medium';
const inputClass =
    'h-11 w-full min-w-0 rounded-xl border border-border-input bg-surface px-3.5 text-sm text-foreground-body outline-none placeholder:text-foreground-placeholder';
const textareaClass =
    'mt-2 block min-h-24 w-full min-w-0 resize-y rounded-xl border border-border-input bg-surface px-3.5 py-2.5 text-sm leading-6 text-foreground-body outline-none placeholder:text-foreground-placeholder';
const pressClass =
    'rounded-xl border border-border bg-surface px-3 text-foreground-muted transition hover:cursor-pointer hover:border-border-strong hover:text-foreground-body aria-pressed:border-primary aria-pressed:bg-primary-subtle aria-pressed:text-primary-strong aria-pressed:ring-2 aria-pressed:ring-primary-border';

function Optional() {
    return (
        <span className="text-xs font-medium text-foreground-subtle">
            (선택)
        </span>
    );
}

export function QuizTypeFields({
    values,
    onChange,
    lockedTypes,
}: {
    values: QuizTypeValues;
    onChange: (next: QuizTypeValues) => void;
    /** #217 고를 수 없는 유형(수정 화면의 현상금 문제: 주관식·코드) */
    lockedTypes?: DeepsType[];
}) {
    const ids = {
        area: useId(),
        choicesHelp: useId(),
        oxHelp: useId(),
        guide: useId(),
        guideHelp: useId(),
        template: useId(),
        templateHelp: useId(),
    };
    const { type, choices } = values;
    const multiple =
        type === 'MULTIPLE_CHOICE' &&
        choices.filter((c) => c.correct).length >= 2;

    // 보기를 더하거나 지운 뒤 옮길 포커스(보기 키)
    const focusKey = useRef<number | null>(null);
    const inputRefs = useRef(new Map<number, HTMLInputElement>());
    useEffect(() => {
        if (focusKey.current === null) return;
        inputRefs.current.get(focusKey.current)?.focus();
        focusKey.current = null;
    }, [choices]);

    const set = (patch: Partial<QuizTypeValues>) =>
        onChange({ ...values, ...patch });
    const setChoice = (key: number, patch: Partial<ChoiceDraft>) =>
        set({
            choices: choices.map((c) => (c.key === key ? { ...c, ...patch } : c)),
        });
    const addChoice = () => {
        if (choices.length >= CHOICES_MAX) return;
        const added = newChoice();
        focusKey.current = added.key;
        set({ choices: [...choices, added] });
    };
    const removeChoice = (index: number) => {
        if (choices.length <= CHOICES_MIN) return;
        const next = choices.filter((_, i) => i !== index);
        focusKey.current = (next[index] ?? next[index - 1])?.key ?? null;
        set({ choices: next });
    };

    return (
        <div role="group" aria-labelledby={ids.area}>
            <div className="flex flex-wrap items-center justify-between gap-2">
                <p id={ids.area} className={labelClass}>
                    문제 유형 및 정답{' '}
                    <b className="text-primary-hover" aria-hidden="true">
                        *
                    </b>
                </p>
                <span aria-live="polite">
                    {multiple && (
                        <span className={multiTagClass}>복수 정답</span>
                    )}
                </span>
            </div>

            <div
                role="group"
                aria-label="문제 유형"
                className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-4"
            >
                {TYPES.map((t) => (
                    <button
                        key={t}
                        type="button"
                        aria-pressed={type === t}
                        disabled={lockedTypes?.includes(t)}
                        onClick={() => set({ type: t })}
                        className={cn(
                            pressClass,
                            'min-w-0 py-3 text-sm font-extrabold disabled:cursor-default disabled:opacity-60 disabled:hover:border-border disabled:hover:text-foreground-muted',
                        )}
                    >
                        {TYPE_LABEL[t]}
                    </button>
                ))}
            </div>

            {type === 'MULTIPLE_CHOICE' && (
                <>
                    <ul
                        role="list"
                        aria-label="보기와 정답"
                        aria-describedby={ids.choicesHelp}
                        className="mt-4 space-y-2"
                    >
                        {choices.map((choice, index) => {
                            const n = index + 1;
                            return (
                                <li
                                    key={choice.key}
                                    className="flex items-center gap-2"
                                >
                                    <label className="grid size-9 shrink-0 place-items-center rounded-xl hover:cursor-pointer hover:bg-surface-muted">
                                        <input
                                            type="checkbox"
                                            checked={choice.correct}
                                            onChange={(event) =>
                                                setChoice(choice.key, {
                                                    correct:
                                                        event.target.checked,
                                                })
                                            }
                                            aria-label={`${n}번 정답`}
                                            className="size-4.5 accent-primary-strong hover:cursor-pointer"
                                        />
                                    </label>
                                    <input
                                        ref={(el) => {
                                            if (el)
                                                inputRefs.current.set(
                                                    choice.key,
                                                    el,
                                                );
                                            else
                                                inputRefs.current.delete(
                                                    choice.key,
                                                );
                                        }}
                                        value={choice.text}
                                        onChange={(event) =>
                                            setChoice(choice.key, {
                                                text: event.target.value.slice(
                                                    0,
                                                    CHOICE_MAX,
                                                ),
                                            })
                                        }
                                        maxLength={CHOICE_MAX}
                                        aria-label={`${n}번 보기`}
                                        placeholder={`${n}번 보기 입력`}
                                        className={cn(inputClass, 'flex-1')}
                                    />
                                    <button
                                        type="button"
                                        onClick={() => removeChoice(index)}
                                        disabled={choices.length <= CHOICES_MIN}
                                        aria-label={`${n}번 보기 삭제`}
                                        className={cn(
                                            iconButtonClass,
                                            'disabled:cursor-default disabled:text-border-strong disabled:hover:bg-transparent',
                                        )}
                                    >
                                        <Trash2Icon className="size-4" />
                                    </button>
                                </li>
                            );
                        })}
                    </ul>
                    <button
                        type="button"
                        onClick={addChoice}
                        disabled={choices.length >= CHOICES_MAX}
                        className={cn(secondaryButtonClass, 'mt-3 w-full')}
                    >
                        <PlusIcon className="size-4" />
                        보기 추가
                    </button>
                    <p
                        id={ids.choicesHelp}
                        className="mt-2 text-xs text-foreground-subtle"
                    >
                        왼쪽 체크박스로 정답을 지정하세요. 정답은 여러 개 선택할 수
                        있고, 보기는 2~5개까지 추가할 수 있어요.
                    </p>
                </>
            )}

            {type === 'OX' && (
                <>
                    <div
                        role="group"
                        aria-label="O/X 정답"
                        aria-describedby={ids.oxHelp}
                        className="mt-4 grid grid-cols-2 gap-3"
                    >
                        {[true, false].map((value) => (
                            <button
                                key={String(value)}
                                type="button"
                                aria-pressed={values.ox === value}
                                aria-label={`정답 ${value ? 'O' : 'X'}`}
                                onClick={() => set({ ox: value })}
                                className={cn(
                                    pressClass,
                                    'py-4 text-xl font-black',
                                )}
                            >
                                {value ? 'O' : 'X'}
                            </button>
                        ))}
                    </div>
                    <p
                        id={ids.oxHelp}
                        className="mt-2 text-xs text-foreground-subtle"
                    >
                        정답을 하나 고르세요.
                    </p>
                </>
            )}

            {type === 'SUBJECTIVE' && (
                <div className="mt-4">
                    <label htmlFor={ids.guide} className={labelClass}>
                        채점 키워드 가이드 <Optional />
                    </label>
                    <textarea
                        id={ids.guide}
                        value={values.guide}
                        onChange={(event) =>
                            set({
                                guide: event.target.value.slice(0, GUIDE_MAX),
                            })
                        }
                        maxLength={GUIDE_MAX}
                        aria-describedby={ids.guideHelp}
                        placeholder="채점할 때 확인할 핵심 키워드나 기준을 적어 주세요."
                        className={textareaClass}
                    />
                    <p id={ids.guideHelp} className={helpClass}>
                        <span className="text-foreground-muted">
                            출제자에게만 보여요.
                        </span>
                        <span className="text-foreground-subtle tabular-nums">
                            {values.guide.length}/{GUIDE_MAX}
                        </span>
                    </p>
                </div>
            )}

            {type === 'CODE' && (
                <div className="mt-4">
                    <label htmlFor={ids.template} className={labelClass}>
                        기본 템플릿 코드 <Optional />
                    </label>
                    <textarea
                        id={ids.template}
                        value={values.template}
                        onChange={(event) =>
                            set({
                                template: event.target.value.slice(
                                    0,
                                    TEMPLATE_MAX,
                                ),
                            })
                        }
                        maxLength={TEMPLATE_MAX}
                        aria-describedby={ids.templateHelp}
                        wrap="off"
                        spellCheck={false}
                        autoCapitalize="off"
                        autoCorrect="off"
                        placeholder="풀이자 입력칸에 미리 채워 둘 코드를 적어 주세요."
                        className={cn(
                            textareaClass,
                            'min-h-40 overflow-x-auto font-mono text-[13px] whitespace-pre',
                        )}
                    />
                    <p id={ids.templateHelp} className={helpClass}>
                        <span className="text-foreground-muted">
                            풀이자 입력칸에 처음부터 채워져 보여요.
                        </span>
                        <span className="text-foreground-subtle tabular-nums">
                            {values.template.length}/{TEMPLATE_MAX}
                        </span>
                    </p>
                </div>
            )}
        </div>
    );
}
