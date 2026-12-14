'use client';

import { useEffect, useId, useRef, useState } from 'react';
import cn from 'classnames';
import Dialog from '@/components/Dialog';
import { CoinsIcon } from '@/components/icons';
import {
    primaryButtonClass,
    secondaryButtonClass,
} from '@/components/studyParts';
import { cardClass } from '@/app/study/components/StudyQuizzes';
import type { LateChoice } from '@/types/deeps';
import { formatCoins, useCoinBalance } from '@/utils/coinStore';
import { triggerSessionExpired } from '@/utils/sessionExpiredStore';
import {
    LOW_COINS,
    LowCoinsNote,
    primaryOffClass,
    secondaryOffClass,
} from './hintParts';
import { failureMessage } from './quizParts';
import { ChoiceResultList, OxResult, type QuizKind } from './quizTypeParts';

/*
 * 마감 후 풀기(#178, docs/stage3-5-design.md 1·3·6절).
 * - "마감된 문제예요" 모달: 2코인으로 문제 풀기 / 정답 바로 보기. 처음 포커스는 패널.
 * - "정답 보기 전용" 답변 영역, "마감 후 풀이" 꼬리표.
 */

const CHOICE_FAILED = '선택하지 못했어요. 잠시 후 다시 시도해 주세요.';
const BUSY = '처리하는 중…';
/** 2코인으로 풀기 값 */
const SOLVE_COST = 2;

type Chosen = Exclude<LateChoice, 'NONE'>;

/** "마감 후 풀이" 꼬리표(대비 보정: foreground-secondary) */
export function LateTag() {
    return (
        <span className="inline-flex shrink-0 items-center rounded-full bg-surface-muted px-2.5 py-1 text-[10px] font-extrabold text-foreground-secondary">
            마감 후 풀이
        </span>
    );
}

/** "마감된 문제예요" 모달 */
export function LateChoiceDialog({
    title,
    url,
    onLeave,
    onChosen,
    onConflict,
}: {
    title: string;
    /** 선택 BFF 주소 */
    url: string;
    /** 바깥 클릭·Esc: 이전 화면 */
    onLeave: () => void;
    /** 선택 성공(응답 본문과 함께) */
    onChosen: (choice: Chosen, data: unknown) => void;
    /** 이미 다른 선택이 기록돼 있음(409): 상세를 다시 읽는다 */
    onConflict: () => Promise<void>;
}) {
    const titleId = useId();
    const descId = useId();
    const lowId = useId();
    const errorId = useId();
    const noteId = useId();
    const balance = useCoinBalance();
    const [lowFromServer, setLowFromServer] = useState(false);
    const low = lowFromServer || (balance !== null && balance < SOLVE_COST);
    const [busy, setBusy] = useState<Chosen | null>(null);
    const busyRef = useRef(false);
    const [error, setError] = useState('');
    const [lastPressed, setLastPressed] = useState<Chosen | null>(null);

    const choose = async (choice: Chosen) => {
        if (busyRef.current) return;
        if (choice === 'SOLVE' && low) return;
        busyRef.current = true;
        setBusy(choice);
        setLastPressed(choice);
        setError('');
        let done = false;
        try {
            const res = await fetch(url, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ choice }),
            });
            if (res.status === 401) {
                triggerSessionExpired();
                return;
            }
            if (!res.ok) {
                const message = await failureMessage(res, CHOICE_FAILED);
                if (res.status === 409 && message === LOW_COINS) {
                    setLowFromServer(true);
                    return;
                }
                if (res.status === 409) {
                    // 이미 다른 선택이 있다: 상세를 다시 읽어 그 선택의 화면으로 바꾼다(읽는 동안 "처리하는 중…").
                    await onConflict();
                    return;
                }
                setError(message);
                return;
            }
            const data: unknown = await res.json().catch(() => null);
            done = true;
            onChosen(choice, data);
        } catch {
            setError(CHOICE_FAILED);
        } finally {
            if (!done) {
                busyRef.current = false;
                setBusy(null);
            }
        }
    };

    const describedBy = (ids: (string | false)[]) =>
        ids.filter(Boolean).join(' ') || undefined;

    return (
        <Dialog
            labelledBy={titleId}
            describedBy={descId}
            initialFocus="panel"
            onClose={() => {
                if (!busyRef.current) onLeave();
            }}
            className="max-w-md"
        >
            <h2 id={titleId} className="text-xl font-black text-foreground-body">
                마감된 문제예요
            </h2>
            <p className="mt-1 truncate text-xs font-bold text-foreground-muted">
                {title}
            </p>
            <p id={descId} className="mt-3 text-sm leading-6 text-foreground-muted">
                직접 풀고 해설을 보거나, 풀이 없이 정답과 멤버 답변을 확인할 수
                있어요.
            </p>
            {balance !== null && (
                <p className="mt-3">
                    <span className="inline-flex items-center gap-1 rounded-full bg-hint-subtle px-2 py-1 text-xs font-extrabold whitespace-nowrap tabular-nums text-hint-strong">
                        <CoinsIcon className="size-3.5" />
                        <span className="sr-only">보유 </span>
                        {`${formatCoins(balance)} 코인`}
                    </span>
                </p>
            )}
            {error && (
                <p id={errorId} role="alert" className="mt-4 text-xs text-error">
                    {error}
                </p>
            )}
            <div className="mt-6">
                <button
                    type="button"
                    aria-disabled={low || busy !== null || undefined}
                    aria-describedby={describedBy([
                        low && lowId,
                        Boolean(error) && lastPressed === 'SOLVE' && errorId,
                    ])}
                    onClick={() => choose('SOLVE')}
                    className={cn(primaryButtonClass, primaryOffClass, 'w-full py-3')}
                >
                    {busy === 'SOLVE' ? BUSY : '2코인으로 문제 풀기'}
                </button>
                <LowCoinsNote id={lowId} low={low} className="text-left" />
                <button
                    type="button"
                    aria-disabled={busy !== null || undefined}
                    aria-describedby={describedBy([
                        noteId,
                        Boolean(error) && lastPressed === 'VIEW_ANSWER' && errorId,
                    ])}
                    onClick={() => choose('VIEW_ANSWER')}
                    className={cn(secondaryButtonClass, secondaryOffClass, 'mt-3 w-full')}
                >
                    {busy === 'VIEW_ANSWER' ? BUSY : '정답 바로 보기'}
                </button>
                <p id={noteId} className="mt-2 text-xs text-foreground-muted">
                    정답을 보면 이 문제는 더 풀 수 없어요.
                </p>
            </div>
        </Dialog>
    );
}

/** "정답 바로 보기"를 고른 멤버의 답변 영역(디자인 3절). 고른 직후(autoFocus)에는 제목으로 포커스 */
export function ViewOnlyCard({
    quiz,
    autoFocus = false,
}: {
    quiz: QuizKind;
    autoFocus?: boolean;
}) {
        const headingId = useId();
        const headingRef = useRef<HTMLHeadingElement>(null);
        useEffect(() => {
            if (autoFocus) headingRef.current?.focus();
            // 처음 그릴 때 한 번만
            // eslint-disable-next-line react-hooks/exhaustive-deps
        }, []);
        return (
            <section
                aria-labelledby={headingId}
                className={cn(cardClass, 'p-6 md:p-7')}
            >
                <h2
                    ref={headingRef}
                    id={headingId}
                    tabIndex={-1}
                    className="text-xl font-black text-foreground-body outline-none"
                >
                    정답 보기 전용
                </h2>
                <p className="mt-2 text-xs font-medium text-foreground-muted">
                    정답을 확인한 문제라 답변을 제출할 수 없어요.
                </p>
                {quiz.kind === 'choice' && (
                    <ChoiceResultList
                        choices={quiz.choices}
                        correct={quiz.correctChoices}
                        picked={null}
                    />
                )}
                {quiz.kind === 'ox' && (
                    <OxResult correct={quiz.correctOx} picked={null} />
                )}
            </section>
        );
}
