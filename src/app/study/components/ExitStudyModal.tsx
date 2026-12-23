'use client';

import { useId, useState } from 'react';
import cn from 'classnames';
import Dialog from '@/components/Dialog';
import { NicknameText } from '@/components/NicknameText';
import {
    dangerButtonClass,
    secondaryButtonClass,
} from '@/components/studyParts';
import { Avatar } from '@/components/profileParts';
import type { StudyMemberResponse } from '@/types/study';

/*
 * 스터디 나가기 모달. 세 가지 경우가 같은 틀을 쓴다.
 * - 방장, 다른 멤버 있음: 새 방장을 고르고 동의해야 나간다(위임 후 나가기).
 * - 방장 혼자: 나가면 스터디가 종료된다는 확인(백엔드가 마지막 멤버 탈퇴 때 스터디를 지우지 않고
 *   보관 처리한다. 데이터는 남고 다시 들어올 수는 없다).
 * - 일반 멤버: 나가기 확인.
 * 모두 DELETE /studies/:id/members/me 하나만 부른다.
 */

type Mode = 'handover' | 'last' | 'member' | 'unknown';

interface ExitStudyModalProps {
    isHost: boolean;
    /** 나를 뺀 멤버 수를 알 수 있는 전체 인원 */
    memberCount: number;
    /** 위임 대상(나를 뺀 멤버) */
    candidates: StudyMemberResponse[];
    onClose: () => void;
    /** 나간다. 실패하면 오류 문구를 던진다. */
    onConfirm: (nextHostId?: string) => Promise<void>;
}

const TEXT: Record<Mode, { title: string; description: string }> = {
    handover: {
        title: '새 방장을 선택해주세요',
        description: '스터디를 나가려면 다른 멤버에게 방장 권한을 위임해야 합니다.',
    },
    last: {
        title: '스터디를 종료하시겠습니까?',
        description:
            '현재 스터디의 마지막 멤버입니다. 나가면 스터디가 종료되어 다시 들어올 수 없어요. 지금까지 풀거나 낸 문제는 ‘내 학습’에서 볼 수 있지만, 그 밖의 문제는 확인할 수 없어요. 계속하시겠습니까?',
    },
    member: {
        title: '정말 스터디를 나가시겠습니까?',
        description:
            '지금까지 풀거나 낸 문제는 ‘내 학습’에 보관되지만, 그 밖의 문제는 더 이상 볼 수 없어요.',
    },
    unknown: {
        title: '스터디를 나갈 수 없어요',
        description:
            '멤버 목록을 불러오지 못했어요. 새로고침한 뒤 다시 시도해 주세요.',
    },
};

const CONFIRM_LABEL: Record<Exclude<Mode, 'unknown'>, string> = {
    handover: '권한 위임 및 나가기',
    last: '스터디 종료',
    member: '나가기',
};

export default function ExitStudyModal({
    isHost,
    memberCount,
    candidates,
    onClose,
    onConfirm,
}: ExitStudyModalProps) {
    const titleId = useId();
    const descId = useId();
    const errorId = useId();
    const [nextHostId, setNextHostId] = useState<string | null>(null);
    const [agreed, setAgreed] = useState(false);
    const [leaving, setLeaving] = useState(false);
    const [error, setError] = useState('');

    // 멤버 목록을 못 불러와 혼자인지 알 수 없으면 스터디가 종료될 수 있으니 나가지 않는다.
    const mode: Mode = !isHost
        ? 'member'
        : candidates.length > 0
          ? 'handover'
          : memberCount <= 1
            ? 'last'
            : 'unknown';
    const text = TEXT[mode];

    const canConfirm =
        mode !== 'unknown' &&
        !leaving &&
        (mode !== 'handover' || (nextHostId !== null && agreed));

    const confirm = async () => {
        if (!canConfirm) return;
        setLeaving(true);
        setError('');
        try {
            await onConfirm(mode === 'handover' ? (nextHostId ?? undefined) : undefined);
        } catch (err) {
            setError(
                err instanceof Error && err.message
                    ? err.message
                    : '스터디를 나가지 못했어요. 잠시 후 다시 시도해 주세요.',
            );
            setLeaving(false);
        }
    };

    return (
        <Dialog
            labelledBy={titleId}
            describedBy={descId}
            onClose={() => !leaving && onClose()}
            className="max-w-xl"
        >
            <h2 id={titleId} className="text-xl font-black text-foreground-body">
                {text.title}
            </h2>
            <p id={descId} className="mt-2 text-sm leading-6 text-foreground-muted">
                {text.description}
            </p>

            {mode === 'handover' && (
                <>
                    <fieldset className="mt-5 max-h-60 space-y-2 overflow-y-auto">
                        <legend className="sr-only">새 방장</legend>
                        {candidates.map((member) => (
                            <label
                                key={member.id}
                                className="flex cursor-pointer items-center gap-3 rounded-xl border border-border p-3 has-checked:border-primary-strong has-checked:bg-primary-subtle"
                            >
                                <input
                                    type="radio"
                                    name="next-host"
                                    value={member.id}
                                    checked={nextHostId === member.id}
                                    onChange={() => setNextHostId(member.id)}
                                />
                                <Avatar
                                    nickname={member.nickname}
                                    imageUrl={member.profileImageUrl}
                                />
                                <span className="flex-1 text-sm font-bold text-foreground-body">
                                    <NicknameText
                                        nickname={member.nickname}
                                        color={member.nicknameColor}
                                    />
                                </span>
                            </label>
                        ))}
                    </fieldset>
                    <label className="mt-5 flex items-start gap-2 text-xs leading-5 text-foreground-secondary">
                        <input
                            type="checkbox"
                            className="mt-1"
                            checked={agreed}
                            onChange={(event) => setAgreed(event.target.checked)}
                        />
                        새로운 방장에게 권한을 위임하고 스터디를 나가는 것에 동의합니다.
                    </label>
                </>
            )}

            {error && (
                <p id={errorId} role="alert" className="mt-5 text-xs text-error">
                    {error}
                </p>
            )}

            <div className="mt-6 flex gap-2">
                <button
                    type="button"
                    onClick={onClose}
                    disabled={leaving}
                    className={cn(secondaryButtonClass, 'flex-1')}
                >
                    취소
                </button>
                {mode !== 'unknown' && (
                    <button
                        type="button"
                        onClick={confirm}
                        disabled={!canConfirm}
                        aria-describedby={error ? errorId : undefined}
                        className={cn(dangerButtonClass, 'flex-1')}
                    >
                        {CONFIRM_LABEL[mode]}
                    </button>
                )}
            </div>
        </Dialog>
    );
}
