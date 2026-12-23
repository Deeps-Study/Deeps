'use client';

import { useId, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import cn from 'classnames';
import { cardClass } from '@/app/study/components/StudyQuizzes';
import Dialog from '@/components/Dialog';
import {
    dangerButtonClass,
    secondaryButtonClass,
} from '@/components/studyParts';
import { triggerSessionExpired } from '@/utils/sessionExpiredStore';
import { resetServiceTheme } from '@/utils/themeStore';

const DELETE_FAILED = '회원 탈퇴를 하지 못했어요. 잠시 후 다시 시도해 주세요.';

const textButtonClass =
    '-m-2 p-2 text-sm font-bold transition hover:cursor-pointer disabled:cursor-default disabled:text-foreground-subtle';

/** 백엔드 message가 있으면 그 글, 없으면 기본 문구 */
async function failureMessage(res: Response, fallback: string) {
    const data = await res.json().catch(() => null);
    return typeof data?.message === 'string' && data.message
        ? data.message
        : fallback;
}

/** "계정 관리" Card: 로그아웃, 회원 탈퇴(확인 모달) */
export function AccountManagement() {
    const router = useRouter();
    const titleId = useId();
    const descId = useId();
    const coinNoteId = useId();
    const [isLoggingOut, setIsLoggingOut] = useState(false);
    const logoutRef = useRef(false);
    const [isDialogOpen, setIsDialogOpen] = useState(false);
    const [isDeleting, setIsDeleting] = useState(false);
    const deletingRef = useRef(false);
    const [deleteError, setDeleteError] = useState('');
    const confirmRef = useRef<HTMLButtonElement>(null);

    // 로그아웃 BFF는 늘 세션을 지우므로 결과와 상관없이 로그인 화면으로 간다.
    const logout = async () => {
        if (logoutRef.current) return;
        logoutRef.current = true;
        setIsLoggingOut(true);
        try {
            await fetch('/api/auth/logout', { method: 'POST' });
        } catch {
            // 세션 쿠키는 BFF가 지운다. 요청이 끊겨도 로그인 화면으로 보낸다.
        } finally {
            // 다음 사용자에게 이 테마가 남지 않게 지운다(#207).
            resetServiceTheme();
            router.replace('/login');
        }
    };

    const closeDialog = () => {
        if (deletingRef.current) return;
        setIsDialogOpen(false);
        setDeleteError('');
    };

    // 성공하면 로그인 화면으로. 실패하면 모달 안에 이유를 보이고 다시 누를 수 있다.
    const deleteAccount = async () => {
        if (deletingRef.current) return;
        deletingRef.current = true;
        setIsDeleting(true);
        setDeleteError('');

        let res: Response | null = null;
        try {
            res = await fetch('/api/users/me', { method: 'DELETE' });
        } catch {
            res = null;
        }

        if (res?.ok) {
            router.replace('/login');
            return;
        }
        if (res?.status === 401) {
            triggerSessionExpired();
        }
        const message = res
            ? await failureMessage(res, DELETE_FAILED)
            : DELETE_FAILED;
        deletingRef.current = false;
        setIsDeleting(false);
        setDeleteError(res?.status === 401 ? DELETE_FAILED : message);
        // 요청 중 꺼졌던 버튼에서 빠진 포커스를 모달 안으로 돌린다.
        requestAnimationFrame(() => confirmRef.current?.focus());
    };

    return (
        <section
            className={cn(
                cardClass,
                'flex flex-col justify-between gap-5 p-6 sm:flex-row sm:items-center',
            )}
        >
            <div>
                <h3 className="text-base font-black text-foreground-body">
                    계정 관리
                </h3>
                <p className="mt-1 text-sm text-foreground-subtle">
                    로그아웃하거나 계정을 삭제할 수 있어요.
                </p>
            </div>
            <div className="flex shrink-0 items-center gap-6 sm:justify-end">
                <button
                    type="button"
                    onClick={() => void logout()}
                    disabled={isLoggingOut}
                    className={cn(
                        textButtonClass,
                        'text-foreground-label hover:text-foreground-strong',
                    )}
                >
                    로그아웃
                </button>
                <button
                    type="button"
                    onClick={() => setIsDialogOpen(true)}
                    disabled={isLoggingOut}
                    className={cn(
                        textButtonClass,
                        'text-error hover:text-error-hover',
                    )}
                >
                    회원 탈퇴
                </button>
            </div>

            {isDialogOpen && (
                <Dialog
                    labelledBy={titleId}
                    describedBy={`${descId} ${coinNoteId}`}
                    onClose={closeDialog}
                    className="max-w-xl"
                >
                    <h2
                        id={titleId}
                        className="text-xl font-black text-foreground-body"
                    >
                        정말 탈퇴하시겠어요?
                    </h2>
                    <p
                        id={descId}
                        className="mt-2 text-sm leading-6 text-foreground-muted"
                    >
                        탈퇴하면 출석 기록과 계정 정보가 모두 삭제되고 복구할
                        수 없습니다.
                    </p>
                    {/* #176: 코인 안내. 설명(aria-describedby)이 두 문단을 함께 가리킨다. */}
                    <p
                        id={coinNoteId}
                        className="mt-2 text-sm leading-6 text-foreground-muted"
                    >
                        남은 코인, 코인 내역, 구매한 컬러·테마는 함께 사라지고 환불되지 않아요.
                    </p>
                    {deleteError && (
                        <p role="alert" className="mt-4 text-xs text-error">
                            {deleteError}
                        </p>
                    )}
                    <div className="mt-6 flex gap-2">
                        <button
                            type="button"
                            onClick={closeDialog}
                            disabled={isDeleting}
                            className={cn(secondaryButtonClass, 'flex-1')}
                        >
                            취소
                        </button>
                        <button
                            ref={confirmRef}
                            type="button"
                            onClick={() => void deleteAccount()}
                            disabled={isDeleting}
                            className={cn(dangerButtonClass, 'flex-1')}
                        >
                            탈퇴하기
                        </button>
                    </div>
                </Dialog>
            )}
        </section>
    );
}
