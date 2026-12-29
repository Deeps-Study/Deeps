'use client';

import { useEffect, useId, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import cn from 'classnames';
import { cardClass } from '@/app/study/components/StudyQuizzes';
import { secondaryOffClass } from '@/app/study/[studyId]/quiz/[quizId]/components/hintParts';
import { failureMessage } from '@/app/study/[studyId]/quiz/[quizId]/components/quizParts';
import { CoinBadge } from '@/components/coinParts';
import { NicknameText } from '@/components/NicknameText';
import Dialog from '@/components/Dialog';
import { ImagePlusIcon, LoaderCircleIcon } from '@/components/icons';
import { Avatar } from '@/components/profileParts';
import { dangerButtonClass, secondaryButtonClass } from '@/components/studyParts';
import { IMAGE_MAX_BYTES } from '@/constants/image';
import { triggerSessionExpired } from '@/utils/sessionExpiredStore';
import { triggerToast } from '@/utils/toastStore';

const IMAGE_API = '/api/users/me/image';
const IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp'];
const TYPE_ERROR = 'JPG, PNG, WEBP 이미지만 올릴 수 있어요.';
const SIZE_ERROR = '4MB 이하 이미지만 올릴 수 있어요.';
const CHANGE_FAILED = '이미지를 바꾸지 못했어요. 잠시 후 다시 시도해 주세요.';

// 보이는 원은 28px, before로 누르는 영역을 44px로 넓힌다. 흰 테두리 덕분에 포커스 윤곽선이 어떤 사진 위에서도 보인다.
const imageButtonClass =
    'absolute -right-1 -bottom-1 grid size-7 place-items-center rounded-full border-2 border-surface bg-inverse text-surface ' +
    'before:absolute before:-inset-2.5 before:rounded-full hover:cursor-pointer hover:bg-foreground-body ' +
    'focus-visible:outline-2 focus-visible:outline-offset-0 focus-visible:outline-focus ' +
    'aria-disabled:cursor-default aria-disabled:bg-foreground-secondary aria-disabled:hover:bg-foreground-secondary';
const resetButtonClass =
    'inline-flex min-h-9 items-center rounded-lg px-2.5 py-1.5 text-xs font-bold text-foreground-muted ' +
    'hover:cursor-pointer hover:bg-surface-muted hover:text-foreground-body ' +
    'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus ' +
    'aria-disabled:cursor-default aria-disabled:hover:bg-transparent aria-disabled:hover:text-foreground-muted';

interface ProfileCardProps {
    nickname: string;
    /** 닉네임 컬러 코드(#206) */
    nicknameColor?: string | null;
    imageUrl: string | null;
    /** 이미지를 바꿀 수 있는지(#190). 옛 백엔드면 false이고 이미지 버튼이 없다. */
    imageEditable: boolean;
    /** 바꾼 이미지(기본 이미지면 null)를 화면(프로필 Card·헤더)에 바로 반영한다. */
    onImageChanged: (image: string | null) => void;
    /** 연동 계정 첫 번째의 이메일. 없으면 줄을 두지 않는다. */
    email?: string;
    /** 보유 코인(#176). null이면 배지를 두지 않는다. */
    coinBalance?: number | null;
}

export function ProfileCard({
    nickname,
    nicknameColor,
    imageUrl,
    imageEditable,
    onImageChanged,
    email,
    coinBalance = null,
}: ProfileCardProps) {
    const errorId = useId();
    const inputRef = useRef<HTMLInputElement>(null);
    const changeButtonRef = useRef<HTMLButtonElement>(null);
    const uploadingRef = useRef(false);
    const [uploading, setUploading] = useState(false);
    // seq: 같은 문구가 이어져도 새 요소로 그려 다시 읽히게 한다.
    const [error, setError] = useState({ text: '', seq: 0 });
    const [confirmingReset, setConfirmingReset] = useState(false);
    const [resetCount, setResetCount] = useState(0);

    // 기본 이미지로 바꾸면 연 버튼이 사라지므로, 모달이 닫힌 뒤 이미지 바꾸기 버튼으로 포커스를 옮긴다.
    useEffect(() => {
        if (resetCount > 0) changeButtonRef.current?.focus();
    }, [resetCount]);

    const showError = (text: string) =>
        setError((prev) => ({ text, seq: prev.seq + 1 }));

    const upload = async (file: File) => {
        if (uploadingRef.current) return;
        if (!IMAGE_TYPES.includes(file.type)) return showError(TYPE_ERROR);
        if (file.size > IMAGE_MAX_BYTES) return showError(SIZE_ERROR);

        uploadingRef.current = true;
        setUploading(true);
        showError('');
        try {
            const body = new FormData();
            body.append('image', file);
            const res = await fetch(IMAGE_API, { method: 'PUT', body });
            if (res.ok) {
                const { image } = await res.json();
                if (typeof image !== 'string' || !image) throw new Error();
                onImageChanged(image);
                triggerToast('프로필 이미지를 바꿨어요.');
            } else if (res.status === 401) {
                triggerSessionExpired();
            } else if (res.status === 413) {
                // 배포 환경 앞단이 JSON이 아닌 글로 줄 수 있어 본문을 읽지 않는다.
                showError(SIZE_ERROR);
            } else if (res.status === 400) {
                showError(await failureMessage(res, CHANGE_FAILED));
            } else {
                showError(CHANGE_FAILED);
            }
        } catch {
            showError(CHANGE_FAILED);
        } finally {
            uploadingRef.current = false;
            setUploading(false);
        }
    };

    return (
        <section className={cn(cardClass, 'p-6 text-center')}>
            {/* flex: 이미지일 때 글줄 여백으로 상자가 길어져 버튼이 내려가지 않게 한다 */}
            <div className="relative mx-auto flex w-fit">
                <Avatar nickname={nickname} imageUrl={imageUrl} size="lg" />
                {imageEditable && (
                    <>
                        <button
                            ref={changeButtonRef}
                            type="button"
                            aria-label="프로필 이미지 바꾸기"
                            aria-disabled={uploading || undefined}
                            aria-describedby={error.text ? errorId : undefined}
                            onClick={(event) => {
                                if (uploadingRef.current) return;
                                // Safari는 눌러도 포커스를 주지 않는다.
                                event.currentTarget.focus();
                                inputRef.current?.click();
                            }}
                            className={imageButtonClass}
                        >
                            {uploading ? (
                                <LoaderCircleIcon className="size-3.5 animate-spin motion-reduce:animate-none" />
                            ) : (
                                <ImagePlusIcon className="size-3.5" />
                            )}
                        </button>
                        <input
                            ref={inputRef}
                            type="file"
                            hidden
                            accept={IMAGE_TYPES.join(',')}
                            onChange={(event) => {
                                const file = event.target.files?.[0];
                                // 값이 남아 있으면 같은 파일을 다시 고를 수 없다.
                                event.target.value = '';
                                if (file) void upload(file);
                            }}
                        />
                    </>
                )}
            </div>
            {imageEditable && (
                <p role="status" className="sr-only">
                    {uploading ? '이미지를 올리는 중' : ''}
                </p>
            )}
            {error.text && (
                <p
                    key={error.seq}
                    id={errorId}
                    role="alert"
                    className="mx-auto mt-3 max-w-60 text-xs leading-5 break-keep wrap-anywhere text-error-hover"
                >
                    {error.text}
                </p>
            )}
            <h2 className="mt-4 text-lg font-black break-all text-foreground-body">
                <NicknameText nickname={nickname} color={nicknameColor} />
            </h2>
            {email && (
                // PM 2026-12-16: 이 카드의 이메일만 foreground-muted(대비 4.5 이상)
                <p className="mt-1 text-xs break-all text-foreground-muted">
                    {email}
                </p>
            )}
            {coinBalance !== null && (
                <div className="mt-5">
                    {/* 화면 읽기 도구에는 "보유 N 코인"으로 읽힌다 */}
                    <span className="sr-only">보유 </span>
                    <CoinBadge balance={coinBalance} size="lg" />
                </div>
            )}
            {imageEditable && imageUrl && (
                <div className="mt-4">
                    <button
                        type="button"
                        aria-haspopup="dialog"
                        aria-disabled={uploading || undefined}
                        onClick={(event) => {
                            if (uploadingRef.current) return;
                            event.currentTarget.focus();
                            setConfirmingReset(true);
                        }}
                        className={resetButtonClass}
                    >
                        기본 이미지로 바꾸기
                    </button>
                </div>
            )}
            {confirmingReset &&
                createPortal(
                    <ResetImageDialog
                        onClose={() => setConfirmingReset(false)}
                        onReset={() => {
                            setConfirmingReset(false);
                            showError('');
                            onImageChanged(null);
                            triggerToast('기본 이미지로 바꿨어요.');
                            setResetCount((n) => n + 1);
                        }}
                    />,
                    document.body,
                )}
        </section>
    );
}

/** "기본 이미지로 바꿀까요?" 확인 모달. 요청 중에는 닫히지 않고, 실패하면 모달 안에 이유를 보인다. */
function ResetImageDialog({
    onClose,
    onReset,
}: {
    onClose: () => void;
    onReset: () => void;
}) {
    const titleId = useId();
    const descId = useId();
    const errorId = useId();
    const busyRef = useRef(false);
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState('');

    const close = () => {
        if (!busyRef.current) onClose();
    };

    const reset = async () => {
        if (busyRef.current) return;
        busyRef.current = true;
        setBusy(true);
        setError('');
        const res = await fetch(IMAGE_API, { method: 'DELETE' }).catch(
            () => null,
        );
        if (res?.ok) {
            onReset();
            return;
        }
        busyRef.current = false;
        setBusy(false);
        if (res?.status === 401) triggerSessionExpired();
        else setError(CHANGE_FAILED);
    };

    return (
        <Dialog
            labelledBy={titleId}
            describedBy={descId}
            onClose={close}
            className="max-w-sm"
        >
            <h2 id={titleId} className="text-xl font-black text-foreground-body">
                기본 이미지로 바꿀까요?
            </h2>
            <p
                id={descId}
                className="mt-2 text-sm leading-6 break-keep text-foreground-muted"
            >
                지금 이미지는 지워지고 닉네임 첫 글자가 보여요. 되돌릴 수 없어요.
            </p>
            {error && (
                <p
                    id={errorId}
                    role="alert"
                    className="mt-4 text-xs leading-5 break-words text-error-hover"
                >
                    {error}
                </p>
            )}
            <div className="mt-6 flex gap-2">
                <button
                    type="button"
                    aria-disabled={busy || undefined}
                    onClick={close}
                    className={cn(
                        secondaryButtonClass,
                        secondaryOffClass,
                        'min-w-0 flex-1',
                    )}
                >
                    취소
                </button>
                <button
                    type="button"
                    aria-disabled={busy || undefined}
                    aria-describedby={error ? errorId : undefined}
                    onClick={() => void reset()}
                    className={cn(
                        dangerButtonClass,
                        'min-w-0 flex-1 aria-disabled:cursor-default aria-disabled:transition-none aria-disabled:hover:bg-error',
                    )}
                >
                    {busy ? '바꾸는 중…' : '바꾸기'}
                </button>
            </div>
        </Dialog>
    );
}
