import { useId } from 'react';
import cn from 'classnames';
import {
    CalendarDaysIcon,
    ChevronRightIcon,
    LoaderCircleIcon,
    UsersIcon,
} from '@/components/icons';
import {
    MAX_VISIBLE_TAGS,
    PrivateBadge,
    RestTags,
    StatusBadge,
    formatPeriod,
    tagClass,
} from '@/components/studyParts';
import { cardClass } from '@/app/study/components/StudyQuizzes';
import { skeletonBlock } from '@/app/study/[studyId]/quiz/[quizId]/components/quizParts';
import type { ExploreStudy } from './exploreModel';

/* #192(3-10) 탐색 카드와 Skeleton(docs/stage3-10-design.md 2·3·5-1절). 홈 카드(StudyCard) 모양을 따른다. */

export const listGridClass = 'grid gap-4 xl:grid-cols-2';

interface ExploreCardProps {
    study: ExploreStudy;
    /** 모달에 쓸 미리보기를 읽는 중 */
    opening: boolean;
    /** opener: 누른 요소(제목 버튼 또는 "+N"). 모달이 닫히면 포커스가 돌아갈 곳 */
    onOpen: (opener: HTMLElement) => void;
}

/**
 * 여는 버튼은 제목 하나다. before로 카드 전체를 덮어 어디를 눌러도 이 버튼이 눌리고,
 * 모달이 닫히면 포커스가 이 버튼으로 돌아온다. 이 버튼의 포커스 윤곽선은 카드(article)에 그린다.
 * "+N"만 그 위에 있다(말풍선). 홈 카드처럼 눌러도 카드가 열린다.
 */
export function ExploreCard({ study, opening, onOpen }: ExploreCardProps) {
    const badgeId = useId();
    const metaId = useId();
    const isFull = study.currentMemberCount >= study.maxMemberCount;
    const isBefore = study.status === 'BEFORE_START';
    const hasBadge = study.isMember || isFull || isBefore || study.hasPassword;

    return (
        <article
            aria-busy={opening || undefined}
            className={cn(
                cardClass,
                'relative flex w-full min-w-0 flex-col p-6 transition-colors hover:border-border-strong/80 has-[button:focus-visible]:outline-2 has-[button:focus-visible]:outline-offset-2 has-[button:focus-visible]:outline-focus',
            )}
        >
            <div className="flex items-start justify-between gap-3">
                <div className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1.5">
                    <h3 className="min-w-0 text-lg font-black text-foreground">
                        <button
                            type="button"
                            aria-haspopup="dialog"
                            aria-disabled={opening || undefined}
                            aria-describedby={cn(hasBadge && badgeId, metaId)}
                            onClick={(event) => onOpen(event.currentTarget)}
                            className={cn(
                                'text-left outline-none before:absolute before:inset-0 before:rounded-2xl',
                                !opening && 'hover:cursor-pointer',
                            )}
                        >
                            <span className="line-clamp-2 wrap-anywhere">
                                {study.title}
                            </span>
                        </button>
                    </h3>
                    {hasBadge && (
                        <span id={badgeId} className="flex flex-wrap gap-1.5">
                            {study.isMember ? (
                                <StatusBadge tone="success">참여 중</StatusBadge>
                            ) : (
                                isFull && <StatusBadge>모집 완료</StatusBadge>
                            )}
                            {isBefore && (
                                <StatusBadge tone="success">시작 전</StatusBadge>
                            )}
                            {study.hasPassword && <PrivateBadge />}
                        </span>
                    )}
                </div>
                <span
                    aria-hidden="true"
                    className="mt-1 grid size-5 shrink-0 place-items-center text-foreground-muted"
                >
                    {opening ? (
                        <LoaderCircleIcon className="size-5 animate-spin motion-reduce:animate-none" />
                    ) : (
                        <ChevronRightIcon className="size-5" />
                    )}
                </span>
            </div>

            {study.description && (
                <p className="mt-2 line-clamp-2 text-sm leading-6 wrap-anywhere text-foreground-muted">
                    {study.description}
                </p>
            )}

            {study.tags.length > 0 && (
                <ul className="mt-4 flex flex-wrap gap-2" aria-label="태그">
                    {study.tags.slice(0, MAX_VISIBLE_TAGS).map((tag, index) => (
                        <li
                            key={`${tag}-${index}`}
                            className={cn(tagClass, 'max-w-full min-w-0')}
                        >
                            <span className="truncate">{`# ${tag}`}</span>
                        </li>
                    ))}
                    <RestTags
                        tags={study.tags.slice(MAX_VISIBLE_TAGS)}
                        onClick={(event) => onOpen(event.currentTarget)}
                    />
                </ul>
            )}

            {/* 같은 줄의 두 카드 높이가 달라도 기간·인원 줄은 바닥에 맞춘다 */}
            <div className="mt-auto pt-5">
                <div
                    id={metaId}
                    className="flex flex-wrap items-center justify-between gap-2 border-t border-surface-muted pt-4 text-xs text-foreground-muted"
                >
                    <span className="flex items-center gap-1.5">
                        <CalendarDaysIcon className="size-3.5" />
                        <span className="sr-only">기간 </span>
                        {formatPeriod(study)}
                    </span>
                    <span className="flex items-center gap-1.5 font-bold">
                        <UsersIcon className="size-3.5" />
                        <span className="sr-only">참여 인원 </span>
                        {study.currentMemberCount}/{study.maxMemberCount}명
                    </span>
                </div>
            </div>
        </article>
    );
}

export function ExploreSkeletons() {
    return (
        <ul aria-hidden="true" className={listGridClass}>
            {[0, 1, 2, 3].map((i) => (
                <li key={i} className={cn(cardClass, 'p-6')}>
                    <div className={cn(skeletonBlock, 'h-6 w-1/2')} />
                    <div className={cn(skeletonBlock, 'mt-3 h-4 w-full')} />
                    <div className={cn(skeletonBlock, 'mt-2 h-4 w-2/3')} />
                    <div className="mt-4 flex gap-2">
                        <div className={cn(skeletonBlock, 'h-6 w-14')} />
                        <div className={cn(skeletonBlock, 'h-6 w-14')} />
                    </div>
                    <div className="mt-5 border-t border-surface-muted pt-4">
                        <div className={cn(skeletonBlock, 'h-4 w-40')} />
                    </div>
                </li>
            ))}
        </ul>
    );
}
