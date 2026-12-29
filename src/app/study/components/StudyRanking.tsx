'use client';

import { useId } from 'react';
import cn from 'classnames';
import type { StudyMemberResponse } from '@/types/study';
import { ThumbsUpIcon } from '@/components/icons';
import { ProfileButton } from '@/components/profileParts';
import { useCurrentUserId } from '../StudyLayoutClient';
import { cardClass } from './StudyQuizzes';

const MAX_RANK_ROWS = 5;

/** 받은 추천 수 내림차순, 같은 수는 같은 순위 */
function rankMembers(members: StudyMemberResponse[]) {
    const sorted = [...members].sort(
        (a, b) => (b.totalLikesReceived ?? 0) - (a.totalLikesReceived ?? 0),
    );
    return sorted.reduce<Array<StudyMemberResponse & { rank: number }>>(
        (acc, member, index) => {
            const likes = member.totalLikesReceived ?? 0;
            const prev = acc[index - 1];
            const rank =
                prev && (prev.totalLikesReceived ?? 0) === likes
                    ? prev.rank
                    : index + 1;
            acc.push({ ...member, rank });
            return acc;
        },
        [],
    );
}

export default function StudyRanking({
    members = [],
}: {
    members: StudyMemberResponse[];
}) {
    const headingId = useId();
    const myId = useCurrentUserId();
    const ranked = rankMembers(members).slice(0, MAX_RANK_ROWS);
    const noLikes = ranked.every((m) => (m.totalLikesReceived ?? 0) === 0);

    return (
        <section aria-labelledby={headingId} className={cn(cardClass, 'p-5')}>
            <div className="mb-1 flex items-center justify-between">
                <h3 id={headingId} className="font-black text-foreground-body">
                    추천 랭킹
                </h3>
                <ThumbsUpIcon className="size-4 text-primary" />
            </div>
            {/* 대비 보정(#176): 위 월간 퀘스트 카드 설명 글과 같은 색 */}
            <p className="mb-4 text-[11px] text-foreground-muted">
                내 답변에 받은 추천 수 기준
            </p>
            {noLikes ? (
                <p className="text-xs text-foreground-muted">
                    아직 받은 추천이 없어요.
                </p>
            ) : (
                <ol className="space-y-3">
                    {ranked.map((member) => {
                        const isMe = myId !== null && member.id === myId;
                        return (
                            <li
                                key={member.id}
                                className={cn(
                                    'flex items-center gap-2 rounded-xl',
                                    isMe && '-mx-2 bg-primary-subtle p-2',
                                )}
                            >
                                <span
                                    className={cn(
                                        'w-4 text-center text-xs font-black',
                                        member.rank <= 3
                                            ? 'text-primary-strong'
                                            : 'text-foreground-subtle',
                                    )}
                                >
                                    {member.rank}
                                </span>
                                <div className="flex min-w-0 flex-1 items-center">
                                    <ProfileButton
                                        nickname={member.nickname}
                                        nicknameColor={member.nicknameColor}
                                        imageUrl={member.profileImageUrl}
                                        pinnedBadge={member.pinnedBadge}
                                    />
                                    {isMe && <span className="sr-only"> (나)</span>}
                                </div>
                                <span className="text-xs font-black text-foreground-muted">
                                    {`${member.totalLikesReceived ?? 0}개`}
                                </span>
                            </li>
                        );
                    })}
                </ol>
            )}
        </section>
    );
}
