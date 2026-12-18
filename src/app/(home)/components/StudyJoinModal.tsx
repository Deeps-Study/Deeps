'use client';

import { useId, useState } from 'react';
import { useRouter } from 'next/navigation';
import Dialog from '@/components/Dialog';
import { useCurrentUser } from '@/hooks/useCurrentUser';
import { triggerAlertModal } from '@/utils/alertModalStore';
import { triggerSessionExpired } from '@/utils/sessionExpiredStore';
import type { StudyResponse } from '@/types/study';
import {
    AllTags,
    PrivateBadge,
    StudyDescription,
    StudyFacts,
    primaryButtonClass,
    secondaryButtonClass,
} from '@/components/studyParts';

interface StudyJoinModalProps {
    study: StudyResponse;
    onClose: () => void;
}

const JOIN_BLOCKED_TITLE = '잠시 후 다시 시도해 주세요';
const JOIN_BLOCKED_MESSAGE =
    '비밀번호를 여러 번 틀려 잠시 참여할 수 없습니다. 잠시 후 다시 시도해 주세요.';

/*
 * 초대 링크(/?joinStudy=…)와 탐색 카드(#192)에서 여는 참여 모달. 상세 모달 틀 + 비공개면 비밀번호 칸.
 * 참여 오류(403·429·400·그 밖·네트워크)는 알림 창으로 보이고, 409는 스터디로 이동, 401은 세션 만료 흐름이다.
 * 내 정보를 읽는 동안에는 "로그인" 대신 누를 수 없는 "스터디 입장하기"를 보인다.
 */
export default function StudyJoinModal({ study, onClose }: StudyJoinModalProps) {
    const router = useRouter();
    const { currentUser, isLoading: isUserLoading } = useCurrentUser();
    const titleId = useId();
    const passwordId = useId();

    const [password, setPassword] = useState('');
    const [isSubmitting, setIsSubmitting] = useState(false);

    const isFull = study.currentMemberCount >= study.maxMemberCount;

    const handleLoginRedirect = () => {
        // 어느 화면에서 열었든 참여 모달을 다시 여는 곳은 홈이다.
        const returnUrl = encodeURIComponent(`/?joinStudy=${study.id}`);
        router.push(`/login?redirect=${returnUrl}`);
    };

    const handleJoinStudy = async () => {
        setIsSubmitting(true);

        try {
            const res = await fetch(`/api/studies/${study.id}/join`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    password: password.trim() ? password.trim() : undefined,
                }),
            });

            if (res.ok) {
                router.push(`/study/${study.id}`);
                return;
            }

            if (res.status === 401) {
                triggerSessionExpired();
                return;
            }

            const errorData = await res.json().catch(() => null);
            const backendMessage = errorData?.message;

            if (res.status === 403) {
                triggerAlertModal({
                    title: '비밀번호 오류',
                    message:
                        backendMessage ||
                        '스터디 비밀번호가 일치하지 않습니다. 다시 확인해 주세요.',
                });
            } else if (res.status === 429) {
                triggerAlertModal({
                    title: JOIN_BLOCKED_TITLE,
                    message: backendMessage || JOIN_BLOCKED_MESSAGE,
                });
            } else if (res.status === 400) {
                triggerAlertModal({
                    title: '참여 불가',
                    message:
                        backendMessage ||
                        '스터디에 참여할 수 없습니다. 참여 조건이나 정원을 확인해 주세요.',
                });
            } else if (res.status === 409) {
                router.push(`/study/${study.id}`);
            } else {
                triggerAlertModal({
                    title: '참여 실패',
                    message:
                        backendMessage ||
                        '스터디 참여 신청 중 오류가 발생했습니다.',
                });
            }
        } catch (error) {
            console.error('스터디 참여 요청 오류:', error);
            triggerAlertModal({
                title: '네트워크 오류',
                message:
                    '서버와의 통신이 원활하지 않습니다. 네트워크 연결을 확인해 주세요.',
            });
        } finally {
            setIsSubmitting(false);
        }
    };

    const showPassword = Boolean(currentUser && study.hasPassword && !isFull);

    return (
        <Dialog labelledBy={titleId} onClose={onClose} className="max-w-xl">
            <div className="flex items-start gap-3">
                <h2
                    id={titleId}
                    className="min-w-0 flex-1 text-2xl font-black wrap-anywhere text-foreground-strong"
                >
                    {study.title}
                </h2>
                {study.hasPassword && (
                    <span className="mt-1.5">
                        <PrivateBadge />
                    </span>
                )}
            </div>

            <StudyDescription description={study.description} />
            <AllTags tags={study.tags} />
            <StudyFacts study={study} />

            {showPassword && (
                <div className="mt-5">
                    <label
                        htmlFor={passwordId}
                        className="block text-sm font-extrabold text-foreground-label"
                    >
                        스터디 비밀번호 입력
                    </label>
                    <input
                        id={passwordId}
                        type="password"
                        value={password}
                        onChange={(event) => setPassword(event.target.value)}
                        onKeyDown={(event) => {
                            if (
                                event.key === 'Enter' &&
                                !event.nativeEvent.isComposing &&
                                password.trim() &&
                                !isSubmitting
                            ) {
                                handleJoinStudy();
                            }
                        }}
                        disabled={isSubmitting}
                        autoComplete="off"
                        className="mt-2 h-11 w-full rounded-xl border border-border-input bg-surface px-3.5 text-sm text-foreground-body outline-none placeholder:text-foreground-placeholder"
                    />
                </div>
            )}

            <div className="mt-6 flex gap-2">
                <button
                    type="button"
                    onClick={onClose}
                    disabled={isSubmitting}
                    className={`${secondaryButtonClass} flex-1`}
                >
                    닫기
                </button>
                {isFull ? (
                    <button
                        type="button"
                        disabled
                        className={`${primaryButtonClass} flex-1`}
                    >
                        모집 완료
                    </button>
                ) : !currentUser && !isUserLoading ? (
                    <button
                        type="button"
                        onClick={handleLoginRedirect}
                        className={`${primaryButtonClass} flex-1`}
                    >
                        로그인
                    </button>
                ) : (
                    <button
                        type="button"
                        onClick={handleJoinStudy}
                        disabled={
                            isSubmitting ||
                            !currentUser ||
                            (study.hasPassword && !password.trim())
                        }
                        className={`${primaryButtonClass} flex-1`}
                    >
                        {isSubmitting ? '입장 중...' : '스터디 입장하기'}
                    </button>
                )}
            </div>
        </Dialog>
    );
}
