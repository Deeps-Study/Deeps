'use client';

import Link from 'next/link';
import cn from 'classnames';
import { StudyResponse, mapServerStatusToUI } from '@/types/study';
import { ArrowRightIcon, CalendarDaysIcon, UsersIcon } from '@/components/icons';
import { PrivateBadge, StatusBadge, formatPeriod, tagClass } from '@/components/studyParts';

const MAX_VISIBLE_TAGS = 3;

interface StudyCardProps {
    study: StudyResponse;
    onOpen: () => void;
}

/*
 * 홈 스터디 카드(Figma 원본 article.card).
 * 카드 어디를 눌러도 상세 모달이 열린다. 키보드는 제목 버튼으로 연다.
 * 우측 상단 화살표는 모달 없이 스터디 페이지로 가는 링크다.
 */
function StudyCard({ study, onOpen }: StudyCardProps) {
    const uiStatus = mapServerStatusToUI(study.status);
    const isEnded = uiStatus === 'end';
    const visibleTags = study.tags.slice(0, MAX_VISIBLE_TAGS);
    const restTags = study.tags.slice(MAX_VISIBLE_TAGS);

    return (
        <article
            onClick={onOpen}
            className={cn(
                'group relative cursor-pointer rounded-2xl border border-border/80 p-6 shadow-[0_1px_2px_rgb(15_23_42/0.02)] transition hover:border-border-strong/80',
                isEnded ? 'bg-canvas/70' : 'bg-surface',
            )}
        >
            <div className="flex items-start justify-between gap-4">
                <div className="min-w-0">
                    <div className="flex min-w-0 items-center gap-2">
                        <h3 className="min-w-0 text-lg font-black wrap-anywhere text-foreground">
                            <button
                                type="button"
                                onClick={(event) => {
                                    event.stopPropagation();
                                    onOpen();
                                }}
                                className="text-left hover:cursor-pointer"
                            >
                                {study.title}
                            </button>
                        </h3>
                        {uiStatus === 'before' && (
                            <StatusBadge tone="success">시작 전</StatusBadge>
                        )}
                        {isEnded && <StatusBadge>종료됨</StatusBadge>}
                        {study.hasPassword && <PrivateBadge />}
                    </div>
                    {study.description && (
                        <p className="mt-2 line-clamp-2 text-sm leading-6 wrap-anywhere text-foreground-muted">
                            {study.description}
                        </p>
                    )}
                </div>
                <Link
                    href={`/study/${study.id}`}
                    aria-label={`${study.title} 바로 입장`}
                    onClick={(event) => event.stopPropagation()}
                    className="relative z-10 grid size-9 shrink-0 place-items-center rounded-xl text-foreground-muted transition hover:bg-surface-muted hover:text-foreground"
                >
                    <ArrowRightIcon />
                </Link>
            </div>

            {study.tags.length > 0 && (
                <ul className="mt-4 flex flex-wrap gap-2" aria-label="태그">
                    {visibleTags.map((tag, index) => (
                        <li
                            key={`${tag}-${index}`}
                            className={cn(tagClass, 'max-w-full wrap-anywhere')}
                        >
                            {`# ${tag}`}
                        </li>
                    ))}
                    {restTags.length > 0 && (
                        <li className="relative">
                            {/* 나머지 태그는 +N에 마우스를 올리거나 포커스를 두면 툴팁으로 보인다 */}
                            <span
                                tabIndex={0}
                                aria-label={`나머지 태그: ${restTags.join(', ')}`}
                                className={cn(tagClass, 'peer relative z-10')}
                            >
                                +{restTags.length}
                            </span>
                            <span
                                aria-hidden="true"
                                className="pointer-events-none invisible absolute bottom-[calc(100%+7px)] left-1/2 z-20 w-max max-w-56 -translate-x-1/2 wrap-anywhere rounded-lg bg-inverse px-2.5 py-1.5 text-[10px] font-bold text-surface opacity-0 shadow-lg transition-opacity peer-hover:visible peer-hover:opacity-100 peer-focus:visible peer-focus:opacity-100"
                            >
                                {restTags.map((tag) => `# ${tag}`).join(' ')}
                            </span>
                        </li>
                    )}
                </ul>
            )}

            <div className="mt-5 flex flex-wrap items-center justify-between gap-2 border-t border-surface-muted pt-4 text-xs text-foreground-muted">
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
        </article>
    );
}

export default StudyCard;
