'use client';

import { useId, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import cn from 'classnames';
import Dialog from '@/components/Dialog';
import ExploreSwitch from '@/components/ExploreSwitch';
import Calendar from './Calendar';
import { CalendarDaysIcon, XIcon } from '@/components/icons';
import {
    primaryButtonClass,
    secondaryButtonClass,
    tagClass,
} from '@/components/studyParts';
import { triggerSessionExpired } from '@/utils/sessionExpiredStore';
import { triggerAlertModal } from '@/utils/alertModalStore';

/*
 * 스터디 만들기 모달(Figma 원본 + 기간은 기획대로 입력 칸 1개 + 캘린더).
 * 바깥 클릭으로 닫히지 않는다(2026-11-30 결정). 설명은 필수다(#168, 공백만이면 만들 수 없음).
 */

const MIN_MEMBERS = 2;
const MAX_MEMBERS = 10;
const DEFAULT_MEMBERS = String(MAX_MEMBERS);
const MIN_PASSWORD = 4;

const labelClass = 'block text-sm font-extrabold text-foreground-label';
const subClass = 'text-xs font-medium text-foreground-subtle';
const inputClass =
    'mt-2 h-11 w-full rounded-xl border border-border-input bg-surface px-3.5 text-sm text-foreground-body outline-none placeholder:text-foreground-placeholder';

const textareaClass =
    'mt-2 block min-h-24 w-full resize-none rounded-xl border border-border-input bg-surface px-3.5 py-2.5 text-sm leading-6 text-foreground-body outline-none placeholder:text-foreground-placeholder';

function Required() {
    return (
        <b className="text-primary-hover" aria-hidden="true">
            {' '}
            *
        </b>
    );
}

/** 'YYYY-MM-DD' → 'YYYY.MM.DD' */
const dotted = (value: string) => value.replace(/-/g, '.');

function clampMembers(value: string): string {
    const n = Number(value);
    if (!value || Number.isNaN(n)) return DEFAULT_MEMBERS;
    return String(Math.min(MAX_MEMBERS, Math.max(MIN_MEMBERS, n)));
}

interface CreateStudyModalProps {
    /** 백엔드가 "탐색에 공개"를 받는지(#192). 아니면 스위치가 없다 */
    exploreSupported: boolean;
    onClose: () => void;
    onCreated?: () => void;
}

export default function CreateStudyModal({
    exploreSupported,
    onClose,
    onCreated,
}: CreateStudyModalProps) {
    const router = useRouter();
    const ids = {
        heading: useId(),
        title: useId(),
        description: useId(),
        members: useId(),
        membersHelp: useId(),
        password: useId(),
        passwordHelp: useId(),
        passwordError: useId(),
        tags: useId(),
        periodHint: useId(),
        error: useId(),
    };

    const [title, setTitle] = useState('');
    const [description, setDescription] = useState('');
    const [startDate, setStartDate] = useState('');
    const [endDate, setEndDate] = useState('');
    const [isCalendarOpen, setIsCalendarOpen] = useState(false);
    const [members, setMembers] = useState(DEFAULT_MEMBERS);
    const [password, setPassword] = useState('');
    const [exploreVisible, setExploreVisible] = useState(false);
    const [tagInput, setTagInput] = useState('');
    const [tags, setTags] = useState<string[]>([]);
    const [isSubmitting, setIsSubmitting] = useState(false);
    const [submitError, setSubmitError] = useState('');
    const [passwordChecked, setPasswordChecked] = useState(false);
    const passwordRef = useRef<HTMLInputElement>(null);

    const memberCount = Number(members);
    const isMembersValid =
        members !== '' &&
        Number.isInteger(memberCount) &&
        memberCount >= MIN_MEMBERS &&
        memberCount <= MAX_MEMBERS;

    // 비어 있으면(공백만 포함) 비밀번호 없는 스터디라 검사하지 않는다.
    const passwordLength = password.trim().length;
    const isPasswordValid = passwordLength === 0 || passwordLength >= MIN_PASSWORD;
    const showPasswordError = passwordChecked && !isPasswordValid;

    const isFormValid = Boolean(
        title.trim() &&
            description.trim() &&
            startDate &&
            endDate &&
            tags.length > 0 &&
            isMembersValid,
    );

    const addTag = () => {
        const trimmed = tagInput.trim().replace(/^#+/, '').trim();
        if (trimmed && !tags.includes(trimmed)) {
            setTags((prev) => [...prev, trimmed]);
        }
        setTagInput('');
    };

    const handleTagKeyDown = (event: React.KeyboardEvent<HTMLInputElement>) => {
        if (event.key !== 'Enter') return;
        // 한글 조합 중 Enter(조합 확정)로는 칩을 만들지 않는다.
        if (event.nativeEvent.isComposing || event.keyCode === 229) return;
        event.preventDefault();
        addTag();
    };

    const handleSubmit = async (event: React.FormEvent) => {
        event.preventDefault();
        if (!isFormValid || isSubmitting) return;
        if (!isPasswordValid) {
            setPasswordChecked(true);
            passwordRef.current?.focus();
            return;
        }

        setIsSubmitting(true);
        setSubmitError('');
        // 이동하는 동안 버튼을 다시 열지 않아 두 번 만들지 않는다.
        let isLeaving = false;
        try {
            const payload: Record<string, unknown> = {
                title: title.trim(),
                description: description.trim(),
                startDate,
                endDate,
                maxMemberCount: memberCount,
                tags,
            };
            if (password.trim()) payload.password = password.trim();
            if (exploreVisible) payload.exploreVisible = true;

            const res = await fetch('/api/studies', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(payload),
            });

            if (res.status === 401) {
                triggerSessionExpired();
                return;
            }

            const data = await res.json().catch(() => null);
            if (!res.ok) {
                setSubmitError(
                    data?.message ||
                        '스터디를 만드는 도중 오류가 발생했습니다. 다시 시도해 주세요.',
                );
                return;
            }

            if (data?.id) {
                isLeaving = true;
                router.push(`/study/${data.id}`);
            } else {
                // 새 스터디 id가 없으면 페이지 이동 대신 목록을 새로 고친다.
                onCreated?.();
                onClose();
            }
        } catch (error) {
            console.error('스터디 생성 중 오류 발생:', error);
            triggerAlertModal({
                title: '네트워크 연결 오류',
                message:
                    '서버와 통신할 수 없습니다. 인터넷 연결 상태를 확인 후 다시 시도해 주세요.',
            });
        } finally {
            if (!isLeaving) setIsSubmitting(false);
        }
    };

    return (
        <Dialog
            labelledBy={ids.heading}
            onClose={onClose}
            closeOnBackdrop={false}
            className="max-w-2xl"
        >
            <h2 id={ids.heading} className="text-2xl font-black">
                스터디 만들기
            </h2>

            <form onSubmit={handleSubmit} noValidate>
                <div className="mt-6 grid gap-5 sm:grid-cols-2">
                    <div className="sm:col-span-2">
                        <label htmlFor={ids.title} className={labelClass}>
                            스터디 제목
                            <Required />
                        </label>
                        <input
                            id={ids.title}
                            value={title}
                            onChange={(event) => setTitle(event.target.value)}
                            placeholder="예: 프론트엔드 딥다이브"
                            maxLength={100}
                            required
                            disabled={isSubmitting}
                            className={inputClass}
                        />
                    </div>

                    <div className="sm:col-span-2">
                        <label htmlFor={ids.description} className={labelClass}>
                            스터디 설명
                            <Required />
                        </label>
                        <textarea
                            id={ids.description}
                            value={description}
                            onChange={(event) =>
                                setDescription(event.target.value)
                            }
                            placeholder="어떤 목표로 함께 공부하는 스터디인지 소개해주세요."
                            required
                            disabled={isSubmitting}
                            className={textareaClass}
                        />
                    </div>

                    <fieldset className="sm:col-span-2">
                        <legend className={labelClass}>
                            스터디 기간
                            <Required />
                        </legend>
                        <button
                            type="button"
                            onClick={() => setIsCalendarOpen((open) => !open)}
                            aria-expanded={isCalendarOpen}
                            aria-describedby={ids.periodHint}
                            disabled={isSubmitting}
                            className={cn(
                                inputClass,
                                'flex items-center justify-between gap-2 text-left hover:cursor-pointer',
                            )}
                        >
                            <span
                                className={
                                    startDate
                                        ? 'text-foreground-body'
                                        : 'text-foreground-placeholder'
                                }
                            >
                                {startDate
                                    ? `${dotted(startDate)} ~ ${endDate ? dotted(endDate) : ''}`
                                    : '시작일 ~ 종료일'}
                            </span>
                            <CalendarDaysIcon className="size-4 text-foreground-muted" />
                        </button>
                        {isCalendarOpen && (
                            <Calendar
                                startDate={startDate}
                                endDate={endDate}
                                onDateSelect={(start, end) => {
                                    setStartDate(start);
                                    setEndDate(end);
                                }}
                                onClose={() => setIsCalendarOpen(false)}
                            />
                        )}
                        <p
                            id={ids.periodHint}
                            className="mt-2 text-xs text-foreground-subtle"
                        >
                            달력에서 시작일과 종료일을 선택해주세요.
                        </p>
                    </fieldset>

                    <div>
                        <label htmlFor={ids.members} className={labelClass}>
                            최대 인원 <span className={subClass}>(최대 10명)</span>
                            <Required />
                        </label>
                        <input
                            id={ids.members}
                            type="text"
                            inputMode="numeric"
                            value={members}
                            onChange={(event) =>
                                setMembers(
                                    event.target.value
                                        .replace(/\D/g, '')
                                        .slice(0, 2),
                                )
                            }
                            onBlur={() => setMembers(clampMembers(members))}
                            aria-invalid={!isMembersValid}
                            aria-describedby={ids.membersHelp}
                            required
                            disabled={isSubmitting}
                            className={cn(
                                inputClass,
                                !isMembersValid && 'border-error',
                            )}
                        />
                        <small
                            id={ids.membersHelp}
                            className={cn(
                                'mt-2 block text-xs font-medium',
                                isMembersValid
                                    ? 'text-foreground-subtle'
                                    : 'text-error',
                            )}
                        >
                            {MIN_MEMBERS}~{MAX_MEMBERS}명까지 설정할 수 있어요.
                        </small>
                    </div>

                    <div>
                        <label htmlFor={ids.password} className={labelClass}>
                            비밀번호 <span className={subClass}>(선택)</span>
                        </label>
                        <input
                            ref={passwordRef}
                            id={ids.password}
                            type="password"
                            value={password}
                            onChange={(event) => setPassword(event.target.value)}
                            placeholder="비공개 스터디"
                            maxLength={255}
                            autoComplete="new-password"
                            aria-invalid={showPasswordError}
                            aria-describedby={cn(
                                ids.passwordHelp,
                                showPasswordError && ids.passwordError,
                            )}
                            disabled={isSubmitting}
                            className={cn(
                                inputClass,
                                showPasswordError && 'border-error',
                            )}
                        />
                        <small
                            id={ids.passwordHelp}
                            className="mt-2 block text-xs font-medium text-foreground-subtle"
                        >
                            {MIN_PASSWORD}자 이상
                        </small>
                        {showPasswordError && (
                            <small
                                id={ids.passwordError}
                                className="mt-1 block text-xs font-medium text-error"
                            >
                                비밀번호는 {MIN_PASSWORD}자 이상이어야 해요.
                            </small>
                        )}
                    </div>

                    <div className="sm:col-span-2">
                        <label htmlFor={ids.tags} className={labelClass}>
                            검색 태그
                            <Required />
                        </label>
                        <div
                            className={cn(
                                inputClass,
                                'flex h-auto min-h-11 flex-wrap items-center gap-2 py-2',
                            )}
                        >
                            {tags.map((tag) => (
                                <span key={tag} className={tagClass}>
                                    {`# ${tag}`}
                                    <button
                                        type="button"
                                        aria-label={`#${tag} 삭제`}
                                        onClick={() =>
                                            setTags((prev) =>
                                                prev.filter((t) => t !== tag),
                                            )
                                        }
                                        disabled={isSubmitting}
                                        className="grid size-4 place-items-center rounded hover:cursor-pointer hover:text-foreground"
                                    >
                                        <XIcon className="size-3" />
                                    </button>
                                </span>
                            ))}
                            <input
                                id={ids.tags}
                                value={tagInput}
                                onChange={(event) =>
                                    setTagInput(event.target.value)
                                }
                                onKeyDown={handleTagKeyDown}
                                placeholder="태그 입력 후 Enter"
                                disabled={isSubmitting}
                                // w-0: 입력칸 고유 폭(글자 20칸, 폰트 평균 글자 폭이라 OS마다 다름)이 모달 최소 폭을 넓히지 않게 한다.
                                className="w-0 min-w-28 flex-1 border-0 bg-transparent p-1 outline-none placeholder:text-foreground-placeholder"
                            />
                        </div>
                    </div>

                    {exploreSupported && (
                        <div className="sm:col-span-2">
                            <ExploreSwitch
                                checked={exploreVisible}
                                onChange={setExploreVisible}
                                hasPassword={Boolean(password.trim())}
                                disabled={isSubmitting}
                            />
                        </div>
                    )}
                </div>

                {submitError && (
                    <p
                        id={ids.error}
                        role="alert"
                        className="mt-5 text-xs text-error"
                    >
                        {submitError}
                    </p>
                )}

                <div className="mt-7 grid grid-cols-2 gap-2">
                    <button
                        type="button"
                        onClick={onClose}
                        disabled={isSubmitting}
                        className={`${secondaryButtonClass} w-full`}
                    >
                        취소
                    </button>
                    <button
                        type="submit"
                        disabled={!isFormValid || isSubmitting}
                        className={`${primaryButtonClass} w-full`}
                    >
                        스터디 만들기
                    </button>
                </div>
            </form>
        </Dialog>
    );
}
