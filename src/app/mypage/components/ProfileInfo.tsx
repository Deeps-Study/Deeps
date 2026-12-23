'use client';

import { useEffect, useId, useRef, useState, type ReactNode } from 'react';
import cn from 'classnames';
import { cardClass } from '@/app/study/components/StudyQuizzes';
import { CheckIcon, PencilLineIcon, XIcon } from '@/components/icons';
import { NicknameText } from '@/components/NicknameText';
import { iconButtonClass } from '@/components/studyParts';
import { useDebounce } from '@/hooks/useDebounce';
import { useNicknameCheckButton } from '@/hooks/useNicknameCheckButton';
import { triggerSessionExpired } from '@/utils/sessionExpiredStore';
import { triggerToast } from '@/utils/toastStore';
import {
    getNicknameError,
    NICKNAME_MAX_LENGTH,
} from '@/utils/validateNickname';

const labelClass = 'block text-xs font-bold text-foreground-subtle';
const rowClass = 'mt-2 flex max-w-md items-center gap-2';
const actionClass = cn(
    iconButtonClass,
    'disabled:cursor-default disabled:bg-transparent disabled:text-foreground-placeholder',
);

interface ProfileInfoProps {
    nickname: string;
    /** 닉네임 컬러 코드(#206) */
    nicknameColor?: string | null;
    /** 저장한 닉네임을 화면(프로필 Card·헤더)에 바로 반영한다. */
    onNicknameSaved: (nickname: string) => void;
    /** 닉네임 아래 칸(연속 학습 타일·복구 배너, #203) */
    children?: ReactNode;
}

/** "프로필 정보" Card: 닉네임 보기 ↔ 수정 */
export function ProfileInfo({
    nickname,
    nicknameColor,
    onNicknameSaved,
    children,
}: ProfileInfoProps) {
    const headingId = useId();
    const [isEditing, setIsEditing] = useState(false);
    const editButtonRef = useRef<HTMLButtonElement>(null);
    const returnFocusRef = useRef(false);

    // 수정을 끝내면(저장·취소) "닉네임 수정" 버튼으로 포커스를 돌린다.
    useEffect(() => {
        if (isEditing || !returnFocusRef.current) return;
        returnFocusRef.current = false;
        editButtonRef.current?.focus();
    }, [isEditing]);

    const close = () => {
        returnFocusRef.current = true;
        setIsEditing(false);
    };

    return (
        <section
            aria-labelledby={headingId}
            className={cn(cardClass, 'p-6')}
        >
            <h2 id={headingId} className="text-lg font-black text-foreground-body">
                프로필 정보
            </h2>
            <div className="mt-5">
                {isEditing ? (
                    <NicknameEditForm
                        nickname={nickname}
                        onCancel={close}
                        onSaved={(saved) => {
                            onNicknameSaved(saved);
                            triggerToast('닉네임을 바꿨어요.');
                            close();
                        }}
                    />
                ) : (
                    <>
                        <p className={labelClass}>닉네임</p>
                        <div className={rowClass}>
                            <p className="min-w-0 text-xl font-black break-all text-foreground-body">
                                <NicknameText
                                    nickname={nickname}
                                    color={nicknameColor}
                                />
                            </p>
                            <button
                                ref={editButtonRef}
                                type="button"
                                aria-label="닉네임 수정"
                                onClick={() => setIsEditing(true)}
                                className={iconButtonClass}
                            >
                                <PencilLineIcon />
                            </button>
                        </div>
                    </>
                )}
            </div>
            {children}
        </section>
    );
}

type SaveError = 'conflict' | 'failed' | null;
type Tone = 'muted' | 'error' | 'success';

const toneClass: Record<Tone, string> = {
    muted: 'text-foreground-muted',
    error: 'text-error',
    success: 'text-success',
};

const GUIDE = '한글, 영문, 숫자만 사용할 수 있어요.';

/*
 * 닉네임 수정(#158 7단계 "닉네임 수정 규칙").
 * - 판정·저장 값은 앞뒤 공백을 뺀 값. 지금 닉네임과 같으면 확인하지 않고 저장도 꺼져 있다.
 * - 형식에 맞는 다른 값이면 입력이 300ms 멈춘 뒤 중복 확인. 결과는 확인한 값에만 붙고(useNicknameCheckButton),
 *   값이 바뀌면 진행 중 확인의 늦은 응답은 버린다(11-27 문제).
 * - Enter 저장, Esc 취소. 저장 중에는 입력칸 읽기 전용, 저장·취소 꺼짐.
 */
function NicknameEditForm({
    nickname,
    onCancel,
    onSaved,
}: {
    nickname: string;
    onCancel: () => void;
    onSaved: (nickname: string) => void;
}) {
    const inputId = useId();
    const statusId = useId();
    const inputRef = useRef<HTMLInputElement>(null);
    const [draft, setDraft] = useState(nickname);
    const [saveError, setSaveError] = useState<SaveError>(null);
    const [isSaving, setIsSaving] = useState(false);
    const savingRef = useRef(false);

    const value = draft.trim();
    const error = getNicknameError(value);
    const canCheck = value !== '' && error === null && value !== nickname;
    const { status: checkStatus, check, reset } = useNicknameCheckButton(value);
    const status = canCheck ? checkStatus : 'idle';
    const debounced = useDebounce(value, 300);

    // 열 때 포커스는 입력칸 글 끝
    useEffect(() => {
        const input = inputRef.current;
        if (!input) return;
        input.focus();
        input.setSelectionRange(input.value.length, input.value.length);
    }, []);

    useEffect(() => {
        if (canCheck && debounced === value) void check();
    }, [canCheck, debounced, value, check]);

    const canSave =
        canCheck &&
        status === 'available' &&
        saveError !== 'conflict' &&
        !isSaving;

    const message: { text: string; tone: Tone } = (() => {
        if (saveError === 'conflict')
            return { text: '이미 사용 중인 닉네임입니다.', tone: 'error' };
        if (saveError === 'failed')
            return {
                text: '닉네임을 바꾸지 못했어요. 잠시 후 다시 시도해 주세요.',
                tone: 'error',
            };
        if (error === 'format') return { text: GUIDE, tone: 'error' };
        if (error === 'length')
            return { text: '2~12자로 입력해주세요.', tone: 'error' };
        switch (status) {
            case 'available':
                return { text: '사용할 수 있는 닉네임이에요.', tone: 'success' };
            case 'taken':
                return { text: '이미 존재하는 닉네임 입니다.', tone: 'error' };
            case 'failed':
                return {
                    text: '확인하지 못했어요. 다시 시도해주세요.',
                    tone: 'error',
                };
            default:
                // 빈 값·지금 닉네임과 같음·확인 전·확인 중
                return { text: GUIDE, tone: 'muted' };
        }
    })();
    const isInvalid = message.tone === 'error';

    const handleChange = (event: React.ChangeEvent<HTMLInputElement>) => {
        if (savingRef.current) return;
        setDraft(event.target.value);
        setSaveError(null);
        reset();
    };

    const save = async () => {
        if (!canSave || savingRef.current) return;
        savingRef.current = true;
        setIsSaving(true);
        setSaveError(null);

        let res: Response | null = null;
        try {
            res = await fetch('/api/users/me/nickname', {
                method: 'PATCH',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ nickname: value }),
            });
        } catch {
            res = null;
        }

        if (res?.ok) {
            onSaved(value);
            return;
        }
        savingRef.current = false;
        setIsSaving(false);
        if (res?.status === 401) {
            triggerSessionExpired();
            return;
        }
        setSaveError(res?.status === 409 ? 'conflict' : 'failed');
    };

    const handleKeyDown = (event: React.KeyboardEvent<HTMLInputElement>) => {
        if (event.nativeEvent.isComposing) return;
        if (event.key === 'Enter') {
            event.preventDefault();
            void save();
        } else if (event.key === 'Escape' && !savingRef.current) {
            event.preventDefault();
            onCancel();
        }
    };

    return (
        <>
            <label htmlFor={inputId} className={labelClass}>
                닉네임
            </label>
            <div className={rowClass}>
                <input
                    ref={inputRef}
                    id={inputId}
                    type="text"
                    value={draft}
                    maxLength={NICKNAME_MAX_LENGTH}
                    autoComplete="off"
                    spellCheck={false}
                    readOnly={isSaving}
                    onChange={handleChange}
                    onKeyDown={handleKeyDown}
                    aria-invalid={isInvalid || undefined}
                    aria-describedby={statusId}
                    className={cn(
                        'h-11 w-full max-w-xs min-w-0 flex-1 rounded-xl border bg-surface px-3.5 text-sm text-foreground-body outline-none placeholder:text-foreground-placeholder',
                        isInvalid
                            ? 'border-error'
                            : status === 'available'
                              ? 'border-success'
                              : 'border-border-input',
                    )}
                />
                <button
                    type="button"
                    aria-label="닉네임 저장"
                    onClick={() => void save()}
                    disabled={!canSave}
                    className={actionClass}
                >
                    <CheckIcon />
                </button>
                <button
                    type="button"
                    aria-label="수정 취소"
                    onClick={onCancel}
                    disabled={isSaving}
                    className={actionClass}
                >
                    <XIcon />
                </button>
            </div>
            <p
                id={statusId}
                aria-live="polite"
                className={cn('mt-2 min-h-5 text-xs', toneClass[message.tone])}
            >
                {message.text}
            </p>
        </>
    );
}
