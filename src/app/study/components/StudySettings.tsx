'use client';

import { useId, useRef, useState } from 'react';
import cn from 'classnames';
import Calendar from '@/app/(home)/components/Calendar';
import ExploreSwitch from '@/components/ExploreSwitch';
import { CalendarDaysIcon } from '@/components/icons';
import { primaryButtonClass } from '@/components/studyParts';
import type { StudyResponse } from '@/types/study';
import { cardClass } from './StudyQuizzes';

/*
 * 설정 탭의 정보 수정 Card(방장만).
 * - 제목·설명(필수, #168)·기간(만들기와 같은 입력 1개 + 캘린더)·참여 인원·탐색에 공개(#192)만 바꾼다. 비밀번호·태그·규칙은 없다.
 * - 상세 응답에 exploreVisible이 없으면(옛 백엔드) "탐색에 공개" 스위치가 없다.
 * - 보내는 본문은 처음 값과 달라진 필드만.
 * - 진행 중이면 누른 날짜가 종료일만 바꾼다. 종료된 스터디는 수정할 수 없다.
 */

const MIN_MEMBERS = 2;
const MAX_MEMBERS = 10;

const labelClass = 'block text-sm font-extrabold text-foreground-label';
const helpClass = 'mt-2 block text-xs font-medium';
const inputClass =
    'mt-2 h-11 w-full rounded-xl border border-border-input bg-surface px-3.5 text-sm text-foreground-body outline-none placeholder:text-foreground-placeholder disabled:bg-canvas disabled:text-foreground-muted';
const textareaClass =
    'mt-2 block min-h-24 w-full rounded-xl border border-border-input bg-surface px-3.5 py-2.5 text-sm leading-6 text-foreground-body outline-none placeholder:text-foreground-placeholder disabled:bg-canvas disabled:text-foreground-muted';

export type StudyInfoChanges = Partial<
    Pick<
        StudyResponse,
        | 'title'
        | 'description'
        | 'startDate'
        | 'endDate'
        | 'maxMemberCount'
        | 'exploreVisible'
    >
>;

/** 'YYYY-MM-DD'(또는 ISO) → 'YYYY-MM-DD' */
const day = (value: string) => value.slice(0, 10);
/** 'YYYY-MM-DD' → 'YYYY.MM.DD' */
const dotted = (value: string) => value.replace(/-/g, '.');

interface StudySettingsProps {
    study: StudyResponse;
    /** 바뀐 필드를 저장한다. 실패하면 화면에 보일 문구를 던진다. */
    onSave: (changes: StudyInfoChanges) => Promise<void>;
}

export default function StudySettings({ study, onSave }: StudySettingsProps) {
    const ids = {
        heading: useId(),
        title: useId(),
        description: useId(),
        period: useId(),
        periodValue: useId(),
        periodHelp: useId(),
        members: useId(),
        membersHelp: useId(),
        error: useId(),
    };

    const isEnded = study.status === 'ENDED';
    const isInProgress = study.status === 'IN_PROGRESS';
    const base = {
        title: study.title,
        // 설명이 없는(null·필드 없음) 기존 스터디는 빈 칸으로 시작한다.
        description: study.description ?? '',
        startDate: day(study.startDate),
        endDate: day(study.endDate),
        maxMemberCount: study.maxMemberCount,
        exploreVisible: study.exploreVisible === true,
    };
    const currentCount = study.currentMemberCount;

    const [title, setTitle] = useState(base.title);
    const [description, setDescription] = useState(base.description);
    const [startDate, setStartDate] = useState(base.startDate);
    const [endDate, setEndDate] = useState(base.endDate);
    const [exploreVisible, setExploreVisible] = useState(base.exploreVisible);
    const [isCalendarOpen, setIsCalendarOpen] = useState(false);
    const [members, setMembers] = useState(String(base.maxMemberCount));
    // 인원 오류는 포커스를 옮긴 뒤에 보인다.
    const [membersChecked, setMembersChecked] = useState(true);
    const [saving, setSaving] = useState(false);
    const savingRef = useRef(false);
    const [error, setError] = useState('');

    const memberCount = Number(members);
    const isMembersNumber =
        members !== '' &&
        Number.isInteger(memberCount) &&
        memberCount >= MIN_MEMBERS &&
        memberCount <= MAX_MEMBERS;
    const isBelowCurrent = isMembersNumber && memberCount < currentCount;
    const showMembersError = membersChecked && isBelowCurrent;

    const changes: StudyInfoChanges = {};
    if (title.trim() !== base.title) changes.title = title.trim();
    if (description.trim() !== base.description)
        changes.description = description.trim();
    if (!isInProgress && startDate !== base.startDate)
        changes.startDate = startDate;
    if (endDate !== base.endDate) changes.endDate = endDate;
    if (isMembersNumber && memberCount !== base.maxMemberCount)
        changes.maxMemberCount = memberCount;
    if (exploreVisible !== base.exploreVisible)
        changes.exploreVisible = exploreVisible;

    const canSave =
        !isEnded &&
        !saving &&
        Object.keys(changes).length > 0 &&
        Boolean(title.trim()) &&
        Boolean(description.trim()) &&
        Boolean(startDate && endDate) &&
        isMembersNumber &&
        !isBelowCurrent;

    const clampMembers = () => {
        const n = Number(members);
        const next =
            !members || Number.isNaN(n)
                ? base.maxMemberCount
                : Math.min(MAX_MEMBERS, Math.max(MIN_MEMBERS, n));
        setMembers(String(next));
        setMembersChecked(true);
    };

    const selectDates = (start: string, end: string) => {
        if (isInProgress) {
            // 시작일은 그대로 두고 누른 날짜를 종료일로 쓴다.
            const picked = end || start;
            if (picked >= startDate) setEndDate(picked);
            setIsCalendarOpen(false);
            return;
        }
        setStartDate(start);
        setEndDate(end);
    };

    const save = async (event: React.FormEvent) => {
        event.preventDefault();
        if (!canSave || savingRef.current) return;
        savingRef.current = true;
        setSaving(true);
        setError('');
        try {
            await onSave(changes);
            if (changes.title !== undefined) setTitle(changes.title);
            if (typeof changes.description === 'string')
                setDescription(changes.description);
        } catch (err) {
            setError(
                err instanceof Error && err.message
                    ? err.message
                    : '스터디 정보를 수정하지 못했어요. 잠시 후 다시 시도해 주세요.',
            );
        } finally {
            savingRef.current = false;
            setSaving(false);
        }
    };

    const locked = isEnded || saving;

    return (
        <section aria-labelledby={ids.heading} className={cn(cardClass, 'p-5')}>
            <h2
                id={ids.heading}
                className="text-lg font-black text-foreground-body"
            >
                설정
            </h2>
            {isEnded && (
                <p className="mt-1 text-xs text-foreground-muted">
                    종료된 스터디는 정보를 수정할 수 없어요.
                </p>
            )}

            <form onSubmit={save} noValidate className="mt-5 grid gap-4">
                <div>
                    <label htmlFor={ids.title} className={labelClass}>
                        스터디 제목
                    </label>
                    <input
                        id={ids.title}
                        value={title}
                        onChange={(event) => setTitle(event.target.value)}
                        maxLength={100}
                        required
                        disabled={locked}
                        className={inputClass}
                    />
                </div>

                <div>
                    <label htmlFor={ids.description} className={labelClass}>
                        스터디 설명
                    </label>
                    <textarea
                        id={ids.description}
                        value={description}
                        onChange={(event) => setDescription(event.target.value)}
                        required
                        disabled={locked}
                        className={textareaClass}
                    />
                </div>

                <fieldset>
                    <legend id={ids.period} className={labelClass}>
                        스터디 기간
                    </legend>
                    <button
                        type="button"
                        onClick={() => setIsCalendarOpen((open) => !open)}
                        aria-expanded={isCalendarOpen}
                        aria-labelledby={`${ids.period} ${ids.periodValue}`}
                        aria-describedby={isInProgress ? ids.periodHelp : undefined}
                        disabled={locked}
                        className={cn(
                            inputClass,
                            'flex items-center justify-between gap-2 text-left enabled:hover:cursor-pointer',
                        )}
                    >
                        <span
                            id={ids.periodValue}
                            className={
                                startDate
                                    ? undefined
                                    : 'text-foreground-placeholder'
                            }
                        >
                            {startDate
                                ? `${dotted(startDate)} ~ ${endDate ? dotted(endDate) : ''}`
                                : '시작일 ~ 종료일'}
                        </span>
                        <CalendarDaysIcon className="size-4 text-foreground-muted" />
                    </button>
                    {isCalendarOpen && !locked && (
                        <Calendar
                            startDate={startDate}
                            endDate={endDate}
                            onDateSelect={selectDates}
                            initialMonth={isInProgress ? endDate : startDate}
                            onClose={() => setIsCalendarOpen(false)}
                        />
                    )}
                    {isInProgress && (
                        <small
                            id={ids.periodHelp}
                            className={cn(helpClass, 'text-foreground-subtle')}
                        >
                            진행 중인 스터디는 종료일만 바꿀 수 있어요.
                        </small>
                    )}
                </fieldset>

                <div>
                    <label htmlFor={ids.members} className={labelClass}>
                        참여 인원
                    </label>
                    <input
                        id={ids.members}
                        type="text"
                        inputMode="numeric"
                        value={members}
                        onChange={(event) => {
                            setMembers(
                                event.target.value.replace(/\D/g, '').slice(0, 2),
                            );
                            setMembersChecked(false);
                        }}
                        onBlur={clampMembers}
                        aria-invalid={showMembersError}
                        aria-describedby={ids.membersHelp}
                        required
                        disabled={locked}
                        className={cn(
                            inputClass,
                            'max-w-32',
                            showMembersError && 'border-error',
                        )}
                    />
                    <small
                        id={ids.membersHelp}
                        className={cn(
                            helpClass,
                            showMembersError
                                ? 'text-error'
                                : 'text-foreground-subtle',
                        )}
                    >
                        {showMembersError
                            ? `현재 참여 인원(${currentCount}명)보다 적게 설정할 수 없어요.`
                            : `최대 ${MAX_MEMBERS}명까지 설정할 수 있어요.`}
                    </small>
                </div>

                {typeof study.exploreVisible === 'boolean' && (
                    <ExploreSwitch
                        checked={exploreVisible}
                        onChange={setExploreVisible}
                        hasPassword={study.hasPassword}
                        disabled={locked}
                    />
                )}

                {error && (
                    <p id={ids.error} role="alert" className="text-xs text-error">
                        {error}
                    </p>
                )}

                <button
                    type="submit"
                    disabled={!canSave}
                    aria-describedby={error ? ids.error : undefined}
                    className={cn(primaryButtonClass, 'w-fit')}
                >
                    변경사항 저장
                </button>
            </form>
        </section>
    );
}
