'use client';

import { useId, useRef, useState } from 'react';
import cn from 'classnames';
import { ChevronDownIcon, ThumbsUpIcon } from '@/components/icons';
import { Avatar } from '@/components/studyParts';
import { TiptapViewer } from '@/components/TiptapViewer';
import { cardClass } from '@/app/study/components/StudyQuizzes';
import { triggerSessionExpired } from '@/utils/sessionExpiredStore';
import type {
    OtherAnswerModel,
    RecommendResult,
} from '@/types/deepsAnswerModel';
import {
    CardEmpty,
    CardError,
    CardSkeleton,
    ExpandableBox,
    failureMessage,
} from './quizParts';

/* 마감 후 "멤버 답변" Card와 출제자 "제출 현황" Card(#158 6단계). */

const LIKE_FAILED = '추천하지 못했어요. 잠시 후 다시 시도해 주세요.';
export const ANSWERS_LOAD_FAILED = '답변을 불러오지 못했어요.';

/** 답변 목록 상태: items가 null이면 아직 받지 못함 */
export interface AnswerList {
    items: OtherAnswerModel[] | null;
    failed: boolean;
}

/** 멤버 답변 맨 위에 보일 내 답변(풀이자) */
export interface MyAnswerItem {
    nickname: string;
    image?: string | null;
    content: string;
    recommendCount?: number;
}

const itemClass = 'rounded-2xl border border-surface-muted p-4';
const viewerClass = 'mt-3 text-sm leading-6 text-foreground-secondary';

function RecommendButton({
    studyId,
    deepsId,
    answer,
    onChange,
}: {
    studyId: string;
    deepsId: string;
    answer: OtherAnswerModel;
    onChange: (next: RecommendResult) => void;
}) {
    const [pending, setPending] = useState(false);
    const pendingRef = useRef(false);
    const [error, setError] = useState('');
    const errorId = useId();
    const { answerId, recommended, recommendCount } = answer;

    const toggle = async () => {
        if (pendingRef.current) return;
        pendingRef.current = true;
        setPending(true);
        setError('');
        const previous = { answerId, recommended, recommendCount };
        // 누르면 바로 눌림·수를 바꾸고, 응답이 오면 응답으로 맞춘다.
        onChange({
            answerId,
            recommended: !recommended,
            recommendCount: Math.max(0, recommendCount + (recommended ? -1 : 1)),
        });
        try {
            const res = await fetch(
                `/api/studies/${encodeURIComponent(studyId)}/deeps/${encodeURIComponent(deepsId)}/answers/${encodeURIComponent(answerId)}/like`,
                { method: 'POST' },
            );
            if (res.status === 401) {
                onChange(previous);
                triggerSessionExpired();
                return;
            }
            if (!res.ok) {
                onChange(previous);
                setError(await failureMessage(res, LIKE_FAILED));
                return;
            }
            const data: RecommendResult = await res.json();
            onChange({
                answerId,
                recommended: Boolean(data.recommended),
                recommendCount: Number.isFinite(data.recommendCount)
                    ? data.recommendCount
                    : previous.recommendCount,
            });
        } catch {
            onChange(previous);
            setError(LIKE_FAILED);
        } finally {
            pendingRef.current = false;
            setPending(false);
        }
    };

    return (
        <>
            <button
                type="button"
                aria-pressed={recommended}
                aria-describedby={error ? errorId : undefined}
                disabled={pending}
                onClick={toggle}
                className={cn(
                    'ml-auto flex shrink-0 items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-bold transition hover:cursor-pointer disabled:cursor-default',
                    recommended
                        ? 'bg-primary-subtle text-primary-strong'
                        : 'bg-canvas text-foreground-secondary hover:bg-primary-subtle hover:text-primary-strong',
                )}
            >
                <ThumbsUpIcon className="size-3.5" />
                추천 {recommendCount}
            </button>
            {error && (
                <p
                    id={errorId}
                    role="alert"
                    className="mt-2 basis-full text-right text-xs text-error"
                >
                    {error}
                </p>
            )}
        </>
    );
}

/** 마감 후 멤버 답변 Card */
export function MembersCard({
    studyId,
    deepsId,
    list,
    mine,
    onRetry,
    onRecommend,
}: {
    studyId: string;
    deepsId: string;
    list: AnswerList;
    mine: MyAnswerItem | null;
    onRetry: () => void;
    onRecommend: (next: RecommendResult) => void;
}) {
    const headingId = useId();
    const { items, failed } = list;
    const mineCount =
        mine && Number.isFinite(mine.recommendCount)
            ? mine.recommendCount
            : undefined;

    let body: React.ReactNode;
    if (failed) {
        body = <CardError message={ANSWERS_LOAD_FAILED} onRetry={onRetry} />;
    } else if (items === null) {
        body = <CardSkeleton />;
    } else if (items.length === 0 && !mine) {
        body = <CardEmpty message="아직 제출된 답변이 없어요." />;
    } else {
        body = (
            <ul className="space-y-4">
                {mine && (
                    <li className={itemClass}>
                        <div className="flex flex-wrap items-center gap-2">
                            <Avatar
                                nickname={mine.nickname}
                                imageUrl={mine.image}
                            />
                            {mine.nickname && (
                                <span className="text-xs font-bold text-foreground">
                                    {mine.nickname}
                                </span>
                            )}
                            <span className="rounded-full bg-primary-subtle px-2 py-0.5 text-[10px] font-extrabold text-primary-strong">
                                내 답변
                            </span>
                            {mineCount !== undefined && (
                                <span className="ml-auto flex items-center gap-1 rounded-lg bg-canvas px-2.5 py-1.5 text-xs font-bold text-foreground-muted">
                                    <ThumbsUpIcon className="size-3.5" />
                                    추천 {mineCount}
                                </span>
                            )}
                        </div>
                        <ExpandableBox className={viewerClass}>
                            <TiptapViewer html={mine.content} />
                        </ExpandableBox>
                    </li>
                )}
                {items.map((answer) => (
                    <li key={answer.answerId} className={itemClass}>
                        <div className="flex flex-wrap items-center gap-2">
                            <Avatar
                                nickname={answer.author.nickname}
                                imageUrl={answer.author.image}
                            />
                            <span className="min-w-0 truncate text-xs font-bold text-foreground">
                                {answer.author.nickname}
                            </span>
                            <RecommendButton
                                studyId={studyId}
                                deepsId={deepsId}
                                answer={answer}
                                onChange={onRecommend}
                            />
                        </div>
                        <ExpandableBox className={viewerClass}>
                            <TiptapViewer html={answer.content} />
                        </ExpandableBox>
                    </li>
                ))}
            </ul>
        );
    }

    return (
        <section
            aria-labelledby={headingId}
            className={cn(cardClass, 'mt-5 p-6')}
        >
            <div className="flex flex-wrap items-center justify-between gap-2">
                <h2
                    id={headingId}
                    className="text-lg font-black text-foreground-strong"
                >
                    멤버 답변
                </h2>
                <p className="text-xs text-foreground-muted">
                    답변별 추천을 확인하세요.
                </p>
            </div>
            <div className="mt-4">{body}</div>
        </section>
    );
}

const ENTITIES: Record<string, string> = {
    '&nbsp;': ' ',
    '&amp;': '&',
    '&lt;': '<',
    '&gt;': '>',
    '&quot;': '"',
    '&#39;': "'",
};

/** 답안 미리보기: HTML 태그를 뺀 글. 글 없이 이미지만 있으면 "(이미지)" */
export function answerPreview(html: string): string {
    const textOnly = html
        .replace(/<[^>]*>/g, ' ')
        .replace(/&(nbsp|amp|lt|gt|quot|#39);/g, (m) => ENTITIES[m] ?? m)
        .replace(/\s+/g, ' ')
        .trim();
    if (textOnly) return textOnly;
    return /<img\b/i.test(html) ? '(이미지)' : '';
}

/** 제출 현황 항목: 누르면 답변 전체를 펼치고 다시 누르면 접는다 */
function SubmissionItem({ answer }: { answer: OtherAnswerModel }) {
    const [expanded, setExpanded] = useState(false);
    const contentId = useId();

    return (
        <li className="rounded-xl border border-surface-muted">
            <button
                type="button"
                aria-expanded={expanded}
                aria-controls={contentId}
                onClick={() => setExpanded((v) => !v)}
                className="block w-full rounded-xl p-3 text-left transition hover:cursor-pointer hover:bg-canvas focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
            >
                <span className="flex items-center gap-2">
                    <Avatar
                        nickname={answer.author.nickname}
                        imageUrl={answer.author.image}
                    />
                    <span className="min-w-0 truncate text-xs font-bold text-foreground">
                        {answer.author.nickname}
                    </span>
                    <ChevronDownIcon
                        className={cn(
                            'ml-auto size-3.5 shrink-0 text-foreground-muted',
                            expanded && 'rotate-180',
                        )}
                    />
                </span>
                {!expanded && (
                    <span className="mt-2 line-clamp-2 text-xs break-words text-foreground-muted">
                        {answerPreview(answer.content)}
                    </span>
                )}
            </button>
            <div id={contentId} hidden={!expanded}>
                {expanded && (
                    <TiptapViewer
                        html={answer.content}
                        className="px-3 pb-3 text-sm leading-6 break-words text-foreground-secondary"
                    />
                )}
            </div>
        </li>
    );
}

/** 출제자 aside "제출 현황" Card */
export function SubmissionsCard({
    list,
    onRetry,
}: {
    list: AnswerList;
    onRetry: () => void;
}) {
    const headingId = useId();
    const { items, failed } = list;

    return (
        <section aria-labelledby={headingId} className={cn(cardClass, 'p-5')}>
            <h3 id={headingId} className="font-black text-foreground-strong">
                제출 현황
            </h3>
            <div className="mt-3">
                {failed ? (
                    <CardError message={ANSWERS_LOAD_FAILED} onRetry={onRetry} />
                ) : items === null ? (
                    <CardSkeleton />
                ) : items.length === 0 ? (
                    <CardEmpty message="아직 제출한 사람이 없어요." />
                ) : (
                    <ul className="space-y-3">
                        {items.map((answer) => (
                            <SubmissionItem
                                key={answer.answerId}
                                answer={answer}
                            />
                        ))}
                    </ul>
                )}
            </div>
        </section>
    );
}
