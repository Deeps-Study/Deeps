import cn from 'classnames';
import { deepsTypeOf, resultOf } from '@/components/studyParts';
import type {
    AnswerResult,
    DeepsDetailModel,
    DeepsType,
} from '@/types/deeps';
import type { AnswerChoiceFields } from '@/types/deepsAnswerModel';

/*
 * 문제 유형(#170, docs/stage3-2-design.md)의 문제 화면 조각:
 * 유형 정보 정리, 보기 글머리, 객관식·O/X 결과 목록, 코드 보기 상자.
 * PM 피드백(2026-12-12): 보기 글머리는 1~5 숫자, 결과 목록의 "정답"·"내 선택"은 칩 없이 색 + 보조기기 글.
 */

/** 풀이 입력 모양: 객관식 / O/X / 글(주관식·기존 문제) / 코드 */
export type AnswerKind = 'choice' | 'ox' | 'text' | 'code';

export interface QuizKind {
    /** 응답의 유형. 옛 응답이면 null(태그·결과 없이 지금처럼) */
    type: DeepsType | null;
    kind: AnswerKind;
    choices: string[];
    multiple: boolean;
    template: string;
    /** 정답(공개 뒤·출제자). 모르면 null */
    correctChoices: number[] | null;
    correctOx: boolean | null;
}

const isIndexList = (value: unknown): value is number[] =>
    Array.isArray(value) && value.every((i) => Number.isInteger(i));

export function quizKindOf(
    deeps: Pick<
        DeepsDetailModel,
        | 'type'
        | 'choices'
        | 'correctChoiceIndexes'
        | 'isMultipleAnswer'
        | 'codeTemplate'
        | 'correctOx'
    >,
): QuizKind {
    const type = deepsTypeOf(deeps.type);
    const choices = Array.isArray(deeps.choices)
        ? deeps.choices.filter((c): c is string => typeof c === 'string')
        : [];
    const correctChoices = isIndexList(deeps.correctChoiceIndexes)
        ? deeps.correctChoiceIndexes
        : null;
    // 보기가 없는 객관식(데이터 이상)은 글 답변으로 받는다(디자인 3).
    let kind: AnswerKind = 'text';
    if (type === 'MULTIPLE_CHOICE' && choices.length > 0) kind = 'choice';
    else if (type === 'OX') kind = 'ox';
    else if (type === 'CODE') kind = 'code';
    return {
        type,
        kind,
        choices,
        multiple:
            deeps.isMultipleAnswer === true ||
            (correctChoices !== null && correctChoices.length >= 2),
        template:
            typeof deeps.codeTemplate === 'string' ? deeps.codeTemplate : '',
        correctChoices,
        correctOx: typeof deeps.correctOx === 'boolean' ? deeps.correctOx : null,
    };
}

/** 객관식·O/X(시스템 자동 채점 유형)인지 */
export const isAutoGraded = (kind: QuizKind) =>
    kind.type === 'MULTIPLE_CHOICE' || kind.type === 'OX';

/** 주관식·코드(출제자가 정답/오답으로 채점하는 유형, #173)인지 */
export const isAuthorGraded = (kind: QuizKind) =>
    kind.type === 'SUBJECTIVE' || kind.type === 'CODE';

/** 답변의 선택·결과 정리 */
export function pickedOf(answer: AnswerChoiceFields | null | undefined) {
    return {
        choices: isIndexList(answer?.selectedChoiceIndexes)
            ? answer.selectedChoiceIndexes
            : [],
        ox: typeof answer?.selectedOx === 'boolean' ? answer.selectedOx : null,
        result: resultOf(answer?.result) as AnswerResult | null,
    };
}

/** 보기 번호 글(1부터) */
export const choiceNumber = (index: number) => String(index + 1);
export const oxLetter = (ox: boolean) => (ox ? 'O' : 'X');

/** 보기 글머리 1~5(디자인 0-3, PM 피드백 A). small은 제출 현황 */
export function ChoiceBullet({
    children,
    small = false,
}: {
    children: React.ReactNode;
    small?: boolean;
}) {
    return (
        <span
            aria-hidden="true"
            className={cn(
                'grid shrink-0 place-items-center bg-surface-muted font-black text-foreground-body',
                small
                    ? 'size-5 rounded-md text-[11px]'
                    : 'size-7 rounded-lg text-xs',
            )}
        >
            {children}
        </span>
    );
}

/** 줄 표시를 보조기기에 알리는 숨김 글(보이는 칩 없음, PM 피드백 B·C) */
function Marks({ correct, picked }: { correct: boolean; picked: boolean }) {
    if (!correct && !picked) return null;
    return (
        <span className="sr-only">
            {[correct && '정답', picked && '내 선택'].filter(Boolean).join(', ')}
        </span>
    );
}

/** 줄 바탕·테두리(디자인 4-2 표). 칩이 없어 고른 줄은 ring을 더해 정답만인 줄과 구분한다. */
function lineTone(correct: boolean, picked: boolean, known: boolean) {
    if (correct && picked)
        return 'border-primary bg-primary-subtle ring-2 ring-primary-border';
    if (correct) return 'border-primary bg-surface';
    if (picked && known)
        return 'border-error bg-error-subtle ring-2 ring-error-soft';
    if (picked) return 'border-primary bg-primary-subtle';
    return 'border-border bg-surface text-foreground-muted';
}

/** 요약 줄 "정답 2, 3 · 내 선택 2" */
function Summary({
    correct,
    picked,
}: {
    correct: string | null;
    picked: string | null;
}) {
    const parts = [
        correct !== null && `정답 ${correct}`,
        picked !== null && `내 선택 ${picked}`,
    ].filter(Boolean);
    if (parts.length === 0) return null;
    return (
        <p className="mt-4 text-xs font-bold text-foreground-secondary">
            {parts.join(' · ')}
        </p>
    );
}

/**
 * 객관식 보기별 결과(디자인 4-2). correct가 null이면 정답 표시 없이 내 선택만(공개 전).
 * picked가 null이면 내 선택 없이 정답만(미제출·출제자 등록한 정답).
 */
export function ChoiceResultList({
    choices,
    correct,
    picked,
    summary = true,
    className,
}: {
    choices: string[];
    correct: number[] | null;
    picked: number[] | null;
    summary?: boolean;
    className?: string;
}) {
    const letters = (list: number[]) =>
        [...list]
            .sort((a, b) => a - b)
            .map(choiceNumber)
            .join(', ');
    return (
        <div className={className}>
            {summary && (
                <Summary
                    correct={correct ? letters(correct) : null}
                    picked={picked && picked.length > 0 ? letters(picked) : null}
                />
            )}
            <ul className="mt-3 space-y-2" aria-label="보기별 결과">
                {choices.map((choice, index) => {
                    const isCorrect = correct?.includes(index) ?? false;
                    const isPicked = picked?.includes(index) ?? false;
                    const known = correct !== null;
                    return (
                        <li
                            key={index}
                            className={cn(
                                'relative grid grid-cols-[28px_minmax(0,1fr)] items-start gap-x-3 rounded-xl border p-4 text-sm',
                                lineTone(isCorrect, isPicked, known),
                            )}
                        >
                            <ChoiceBullet>{choiceNumber(index)}</ChoiceBullet>
                            <span className="self-center font-bold break-words text-foreground-body">
                                {choice}
                                <Marks correct={isCorrect} picked={isPicked} />
                            </span>
                        </li>
                    );
                })}
            </ul>
        </div>
    );
}

/** O/X 결과(디자인 4-3). correct가 null이면 정답 표시 없이 내 선택만 */
export function OxResult({
    correct,
    picked,
    summary = true,
    className,
}: {
    correct: boolean | null;
    picked: boolean | null;
    summary?: boolean;
    className?: string;
}) {
    return (
        <div className={className}>
            {summary && (
                <Summary
                    correct={correct === null ? null : oxLetter(correct)}
                    picked={picked === null ? null : oxLetter(picked)}
                />
            )}
            <div className="mt-3 grid grid-cols-2 gap-3">
                {[true, false].map((value) => {
                    const isCorrect = correct === value;
                    const isPicked = picked === value;
                    const known = correct !== null;
                    return (
                        <div
                            key={String(value)}
                            className={cn(
                                'relative grid place-items-center rounded-xl border px-2 py-4',
                                lineTone(isCorrect, isPicked, known),
                            )}
                        >
                            <span
                                className={cn(
                                    'text-xl font-black',
                                    isCorrect
                                        ? 'text-primary-strong in-data-[theme=midnight-coder]:underline in-data-[theme=midnight-coder]:decoration-2 in-data-[theme=midnight-coder]:underline-offset-4'
                                        : isPicked && known
                                          ? 'text-error-hover'
                                          : isPicked
                                            ? 'text-foreground-body'
                                            : 'text-foreground-muted',
                                )}
                            >
                                {oxLetter(value)}
                            </span>
                            <Marks correct={isCorrect} picked={isPicked} />
                        </div>
                    );
                })}
            </div>
        </div>
    );
}

/** 고른 보기만 보이는 목록(멤버 답변·제출 현황, 디자인 5-1·5-3) */
export function PickedChoices({
    kind,
    picked,
    small = false,
    className,
}: {
    kind: QuizKind;
    picked: ReturnType<typeof pickedOf>;
    small?: boolean;
    className?: string;
}) {
    if (kind.kind === 'ox') {
        if (picked.ox === null) return null;
        return (
            <p className={className}>
                <ChoiceBullet small={small}>{oxLetter(picked.ox)}</ChoiceBullet>
            </p>
        );
    }
    const list = [...picked.choices].sort((a, b) => a - b);
    return (
        <ul
            className={cn(
                small
                    ? 'space-y-1 text-xs'
                    : 'space-y-1.5 text-sm leading-6',
                'text-foreground-secondary',
                className,
            )}
        >
            {list.map((index) => (
                <li
                    key={index}
                    className={cn(
                        'flex items-start',
                        small ? 'gap-1.5' : 'gap-2',
                    )}
                >
                    <ChoiceBullet small={small}>
                        {choiceNumber(index)}
                    </ChoiceBullet>
                    <span
                        className={cn(
                            'min-w-0 break-words',
                            small && 'line-clamp-1 break-all',
                            !small && 'self-center',
                        )}
                    >
                        {kind.choices[index] ?? ''}
                    </span>
                </li>
            ))}
        </ul>
    );
}

/** 코드 답변 보기 전용 상자(디자인 4-4) */
export function CodeBox({
    code,
    label = '코드 답변',
    className,
}: {
    code: string;
    /** 보조기기 이름. 출제자 "기본 템플릿 코드" 상자는 그 이름으로 읽힌다 */
    label?: string;
    className?: string;
}) {
    return (
        <pre
            tabIndex={0}
            aria-label={label}
            className={cn(
                'max-h-96 overflow-auto rounded-2xl bg-inverse p-5 font-mono text-xs leading-6 whitespace-pre text-primary-border',
                className,
            )}
        >
            {code}
        </pre>
    );
}

/** 출제자 문제 Card 아래 "등록한 정답"·"채점 키워드 가이드"·"기본 템플릿 코드"(디자인 5-4, 결정 12-09) */
export function RegisteredAnswer({
    quiz,
    guide,
}: {
    quiz: QuizKind;
    guide: string | null;
}) {
    if (quiz.kind === 'choice' && quiz.correctChoices) {
        return (
            <div className="rounded-xl bg-primary-subtle p-4">
                <p className="text-sm font-black text-primary-ink">등록한 정답</p>
                <ChoiceResultList
                    choices={quiz.choices}
                    correct={quiz.correctChoices}
                    picked={null}
                    summary={false}
                />
            </div>
        );
    }
    if (quiz.kind === 'ox' && quiz.correctOx !== null) {
        return (
            <div className="rounded-xl bg-primary-subtle p-4">
                <p className="text-sm font-black text-primary-ink">등록한 정답</p>
                <OxResult
                    correct={quiz.correctOx}
                    picked={null}
                    summary={false}
                />
            </div>
        );
    }
    if (quiz.type === 'SUBJECTIVE' && guide) {
        return (
            <div className="rounded-xl bg-surface-muted p-4">
                <p className="text-sm font-black text-foreground-body">
                    채점 키워드 가이드
                </p>
                <p className="mt-2 text-sm leading-6 whitespace-pre-line break-words text-foreground-secondary">
                    {guide}
                </p>
            </div>
        );
    }
    if (quiz.kind === 'code' && quiz.template) {
        return (
            <div className="rounded-xl bg-surface-muted p-4">
                <p className="text-sm font-black text-foreground-body">
                    기본 템플릿 코드
                </p>
                <CodeBox
                    code={quiz.template}
                    label="기본 템플릿 코드"
                    className="mt-2"
                />
            </div>
        );
    }
    return null;
}
