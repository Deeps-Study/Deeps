'use client';

import { useId, useRef, useState } from 'react';
import cn from 'classnames';
import Dialog from '@/components/Dialog';
import {
    dangerButtonClass,
    primaryButtonClass,
    secondaryButtonClass,
} from '@/components/studyParts';
import { ProfileButton } from '@/components/profileParts';
import type { StudyMemberResponse } from '@/types/study';
import { cardClass } from './StudyQuizzes';

/*
 * 설정 탭의 멤버 관리 Card(방장만). 다른 멤버에게 방장 위임하기·내보내기.
 * 위임하면 방장은 스터디에 남고 설정 탭이 사라진다(StudyClient가 개요로 보낸다).
 */

type Action = { type: 'delegate' | 'kick'; member: StudyMemberResponse };

const DIALOG = {
    delegate: {
        title: '방장 권한을 위임할까요?',
        description: '위임 후에는 해당 멤버가 스터디 설정 권한을 갖습니다.',
        confirm: '권한 위임하기',
        confirmClass: primaryButtonClass,
        fallback: '방장 권한을 위임하지 못했어요. 잠시 후 다시 시도해 주세요.',
    },
    kick: {
        title: '멤버를 내보낼까요?',
        description: '내보낸 멤버는 스터디에 다시 가입해야 참여할 수 있습니다.',
        confirm: '내보내기',
        confirmClass: dangerButtonClass,
        fallback: '멤버를 내보내지 못했어요. 잠시 후 다시 시도해 주세요.',
    },
} as const;

interface StudyMembersProps {
    members: StudyMemberResponse[];
    hostId?: string;
    /** 멤버 목록을 불러오지 못했는지 */
    loadFailed: boolean;
    /** 실패하면 화면에 보일 문구를 던진다. */
    onDelegate: (member: StudyMemberResponse) => Promise<void>;
    onKick: (member: StudyMemberResponse) => Promise<void>;
}

export default function StudyMembers({
    members,
    hostId,
    loadFailed,
    onDelegate,
    onKick,
}: StudyMembersProps) {
    const headingId = useId();
    const [action, setAction] = useState<Action | null>(null);

    const isHostMember = (m: StudyMemberResponse) =>
        m.isHost || (hostId !== undefined && m.id === hostId);

    return (
        <section aria-labelledby={headingId} className={cn(cardClass, 'p-5')}>
            <h2 id={headingId} className="text-lg font-black text-foreground-body">
                멤버 관리
            </h2>
            {loadFailed ? (
                <p className="mt-4 text-xs text-foreground-muted">
                    멤버 목록을 불러오지 못했어요.
                </p>
            ) : (
                <ul className="mt-4 divide-y divide-surface-muted">
                    {members.map((member) => {
                        const isHost = isHostMember(member);
                        return (
                            <li
                                key={member.id}
                                // 640px 미만은 두 줄(닉네임 / 버튼 둘)
                                className="flex flex-wrap items-center gap-x-3 gap-y-2 py-3 sm:flex-nowrap"
                            >
                                <div className="flex min-w-0 flex-1 basis-full items-center gap-2 sm:basis-0">
                                    <ProfileButton
                                        nickname={member.nickname}
                                        nicknameColor={member.nicknameColor}
                                        imageUrl={member.profileImageUrl}
                                        pinnedBadge={member.pinnedBadge}
                                    />
                                    {isHost && (
                                        <span className="shrink-0 text-[10px] font-bold text-primary-strong">
                                            방장
                                        </span>
                                    )}
                                </div>
                                {!isHost && (
                                    <div className="ml-10 flex shrink-0 gap-2 sm:ml-0 sm:gap-3">
                                        <button
                                            type="button"
                                            aria-label={`${member.nickname}에게 방장 위임하기`}
                                            onClick={() =>
                                                setAction({ type: 'delegate', member })
                                            }
                                            className="shrink-0 rounded-lg px-2.5 py-1.5 text-xs font-bold text-foreground-muted hover:cursor-pointer hover:bg-surface-muted"
                                        >
                                            방장 위임하기
                                        </button>
                                        <button
                                            type="button"
                                            aria-label={`${member.nickname} 내보내기`}
                                            onClick={() =>
                                                setAction({ type: 'kick', member })
                                            }
                                            className="shrink-0 rounded-lg bg-error-subtle px-2.5 py-1.5 text-xs font-bold text-error-hover hover:cursor-pointer hover:bg-error-soft"
                                        >
                                            내보내기
                                        </button>
                                    </div>
                                )}
                            </li>
                        );
                    })}
                </ul>
            )}

            {action && (
                <MemberActionDialog
                    key={`${action.type}-${action.member.id}`}
                    type={action.type}
                    onClose={() => setAction(null)}
                    onConfirm={async () => {
                        if (action.type === 'delegate') {
                            await onDelegate(action.member);
                        } else {
                            await onKick(action.member);
                        }
                        setAction(null);
                    }}
                />
            )}
        </section>
    );
}

function MemberActionDialog({
    type,
    onClose,
    onConfirm,
}: {
    type: Action['type'];
    onClose: () => void;
    onConfirm: () => Promise<void>;
}) {
    const titleId = useId();
    const descId = useId();
    const errorId = useId();
    const text = DIALOG[type];
    const [busy, setBusy] = useState(false);
    const busyRef = useRef(false);
    const [error, setError] = useState('');

    const confirm = async () => {
        if (busyRef.current) return;
        busyRef.current = true;
        setBusy(true);
        setError('');
        try {
            await onConfirm();
        } catch (err) {
            setError(
                err instanceof Error && err.message ? err.message : text.fallback,
            );
        } finally {
            busyRef.current = false;
            setBusy(false);
        }
    };

    return (
        <Dialog
            labelledBy={titleId}
            describedBy={descId}
            onClose={() => !busyRef.current && onClose()}
            className="max-w-xl"
        >
            <h2 id={titleId} className="text-xl font-black text-foreground-body">
                {text.title}
            </h2>
            <p id={descId} className="mt-2 text-sm leading-6 text-foreground-muted">
                {text.description}
            </p>

            {error && (
                <p id={errorId} role="alert" className="mt-5 text-xs text-error">
                    {error}
                </p>
            )}

            <div className="mt-6 flex gap-2">
                <button
                    type="button"
                    onClick={onClose}
                    disabled={busy}
                    className={cn(secondaryButtonClass, 'flex-1')}
                >
                    취소
                </button>
                <button
                    type="button"
                    onClick={confirm}
                    disabled={busy}
                    aria-describedby={error ? errorId : undefined}
                    className={cn(text.confirmClass, 'flex-1')}
                >
                    {text.confirm}
                </button>
            </div>
        </Dialog>
    );
}
