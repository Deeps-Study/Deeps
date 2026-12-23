'use client';

import { useState } from 'react';
import cn from 'classnames';
import { ThumbsUpIcon } from '@/components/icons';
import type { ServiceThemeOption } from '@/constants/serviceThemes';

/*
 * 서비스 테마 모달의 미리보기 견본 v2(#207, docs/stage3-12-preview-v2.md 4절).
 * - 스터디 문제·답변 화면의 대표 요소를 고른 테마의 토큰으로 그린다. 실제 컴포넌트는 쓰지 않고 모양만 따라 그린 별도 마크업이다.
 * - 탭은 마우스로만 바뀐다(div, button·role·tabindex 없음). 견본은 aria-hidden이라 키보드·보조기기에는 닿지 않는다.
 *   두 패널은 각각 inert라 안의 것은 포커스되지 않는다. 탭 줄은 눌려야 하므로 inert가 아니다.
 * - 요청·전역 테마·저장소는 건드리지 않는다. 탭 상태는 이 견본 안의 useState뿐이다.
 * - Midnight 밑줄은 견본 자신(group/pv)이 Midnight일 때만 건다. 실제 화면이 Midnight여도 다른 견본에 새지 않게
 *   in-data-[theme=...] 대신 group-data-[theme=...]/pv를 쓴다.
 * - 두 패널을 같은 칸에 겹쳐 놓고 한쪽만 invisible로 숨겨, 탭을 바꿔도 높이가 큰 쪽에 맞춰 고정된다.
 * - 색은 토큰 클래스만 쓴다.
 */

type Tab = 'quiz' | 'answer';

/** Midnight는 primary-strong이 본문색에 가까워 색만으로 약하므로, 견본 자신이 Midnight일 때만 밑줄 단서를 더한다 */
const midnightCue =
    'group-data-[theme=midnight-coder]/pv:underline group-data-[theme=midnight-coder]/pv:decoration-2 group-data-[theme=midnight-coder]/pv:underline-offset-2';

const tabBase =
    'relative min-h-11 px-4 py-3 text-sm font-extrabold select-none hover:cursor-pointer';
const tabOn =
    'text-primary-strong after:absolute after:inset-x-3 after:bottom-0 after:h-0.5 after:rounded-full after:bg-primary';
const tabOff = 'text-foreground-muted hover:text-foreground-label';

const rowBase =
    'grid grid-cols-[24px_minmax(0,1fr)_auto] items-center gap-x-2 rounded-lg border px-2 py-1.5 text-xs';
const numberCell =
    'grid size-6 place-items-center rounded-md bg-surface-muted text-[11px] font-black text-foreground-body';

function QuizPanel({ active }: { active: boolean }) {
    return (
        <div
            inert
            className={cn(
                'col-start-1 row-start-1 space-y-2 p-3',
                !active && 'invisible',
            )}
        >
            <div className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1">
                <span className="inline-flex rounded-full bg-primary-subtle px-2.5 py-1 text-[10px] font-extrabold text-primary-strong">
                    객관식
                </span>
                <span className="min-w-0 text-sm font-black break-words text-foreground-body">
                    변수 선언 문제 (테스트)
                </span>
            </div>
            <ul className="space-y-1.5">
                <li
                    className={cn(
                        rowBase,
                        'border-primary bg-primary-subtle ring-2 ring-primary-border',
                    )}
                >
                    <span className={numberCell}>1</span>
                    <span className="min-w-0 font-bold break-words text-foreground-body">
                        let
                    </span>
                    <span
                        className={cn(
                            'text-[10px] font-black whitespace-nowrap text-primary-strong',
                            midnightCue,
                        )}
                    >
                        내 선택
                    </span>
                </li>
                <li className={cn(rowBase, 'border-primary bg-surface')}>
                    <span className={numberCell}>2</span>
                    <span className="min-w-0 font-bold break-words text-foreground-body">
                        const
                    </span>
                    <span className="rounded-full bg-primary-strong px-2 py-0.5 text-[10px] font-black whitespace-nowrap text-surface">
                        정답
                    </span>
                </li>
                <li
                    className={cn(
                        rowBase,
                        'border-error bg-error-subtle ring-2 ring-error-soft',
                    )}
                >
                    <span className={numberCell}>3</span>
                    <span className="min-w-0 font-bold break-words text-foreground-body">
                        var
                    </span>
                    <span className="text-[10px] font-black whitespace-nowrap text-error-hover">
                        오답
                    </span>
                </li>
            </ul>
            <div className="flex justify-end">
                <span className="inline-flex min-h-10 w-full items-center justify-center rounded-xl bg-primary px-4 py-2.5 text-sm font-extrabold text-on-primary shadow-[0_5px_14px_var(--color-primary-glow)] min-[420px]:w-auto">
                    저장하기
                </span>
            </div>
        </div>
    );
}

function AnswerPanel({ active }: { active: boolean }) {
    return (
        <div
            inert
            className={cn(
                'col-start-1 row-start-1 space-y-2 p-3',
                !active && 'invisible',
            )}
        >
            <div className="rounded-xl border border-border bg-surface p-2.5">
                <div className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1.5">
                    <span className="grid size-6 shrink-0 place-items-center rounded-full bg-primary-subtle text-[10px] font-black text-primary-strong">
                        하
                    </span>
                    <span className="min-w-0 text-xs font-extrabold break-words text-foreground-label">
                        하늘 (테스트)
                    </span>
                    <span className="rounded-full bg-primary-strong px-2 py-0.5 text-[10px] font-black text-surface">
                        정답
                    </span>
                    <span className="ml-auto inline-flex items-center gap-1 rounded-lg bg-primary-subtle px-2 py-1 text-xs font-bold text-primary-strong">
                        <ThumbsUpIcon className="size-3.5" />
                        추천 3
                    </span>
                </div>
                <div className="mt-2 grid grid-cols-2 gap-2">
                    <div className="grid min-h-12 place-items-center rounded-lg border border-primary-soft bg-primary-subtle py-1.5">
                        <span
                            className={cn(
                                'text-base font-black text-primary-strong',
                                midnightCue,
                            )}
                        >
                            O
                        </span>
                        <span className="text-[10px] font-black text-primary-strong">
                            정답
                        </span>
                    </div>
                    <div className="grid min-h-12 place-items-center rounded-lg border border-border bg-surface py-1.5">
                        <span className="text-base font-black text-foreground-body">
                            X
                        </span>
                    </div>
                </div>
            </div>
            <div className="flex min-w-0 items-center gap-2">
                <div className="min-w-0 flex-1 truncate rounded-lg border border-border-input bg-canvas px-2.5 py-2 text-xs text-foreground-muted">
                    댓글을 입력해 주세요
                </div>
                {/* 테마색이 아닌 실제 화면(AnswerComments submitClass)의 inverse 모양 그대로 */}
                <span className="inline-flex min-h-8 shrink-0 items-center justify-center rounded-lg bg-inverse px-3 py-2 text-xs font-bold whitespace-nowrap text-surface">
                    댓글 등록
                </span>
            </div>
        </div>
    );
}

export function ServiceThemePreview({ theme }: { theme: ServiceThemeOption }) {
    const [tab, setTab] = useState<Tab>('quiz');
    return (
        <div
            data-theme={theme.slug}
            aria-hidden="true"
            className="group/pv overflow-hidden rounded-xl border border-border bg-surface"
        >
            <div className="flex border-b border-border px-1">
                <div
                    onClick={() => setTab('quiz')}
                    className={cn(tabBase, tab === 'quiz' ? tabOn : tabOff)}
                >
                    문제
                </div>
                <div
                    onClick={() => setTab('answer')}
                    className={cn(tabBase, tab === 'answer' ? tabOn : tabOff)}
                >
                    답변
                </div>
            </div>
            <div className="grid">
                <QuizPanel active={tab === 'quiz'} />
                <AnswerPanel active={tab === 'answer'} />
            </div>
        </div>
    );
}
