'use client';

import { useState } from 'react';

interface CommonProps {
    onClose?: () => void;
    /** 처음 보일 달('YYYY-MM-DD'). 없으면 이번 달(만들기). 설정에서는 고치는 날짜의 달을 연다. */
    initialMonth?: string;
    /** 고를 수 있는 첫 날('YYYY-MM-DD'). 없으면 브라우저의 오늘 */
    minDate?: string;
    /** 고를 수 있는 끝 날('YYYY-MM-DD'). 없으면 끝 없음 */
    maxDate?: string;
    /** sm: 작은 칸(출제 화면 마감 날짜) */
    size?: 'md' | 'sm';
}

/** 기간 고르기(스터디 만들기·설정): 시작일 → 종료일 */
interface RangeProps extends CommonProps {
    mode?: 'range';
    startDate: string;
    endDate: string;
    onDateSelect: (startDate: string, endDate: string) => void;
}

/** 날짜 하나 고르기(#172 출제·수정 마감 날짜). 고르면 onClose도 부른다. */
interface SingleProps extends CommonProps {
    mode: 'single';
    value: string;
    onSelect: (date: string) => void;
}

type CalendarProps = RangeProps | SingleProps;

/** 'YYYY-MM-DD' → 그 달 1일. 형식이 아니면 이번 달 */
function monthOf(value?: string) {
    const [y, m] = (value ?? '').split('-').map(Number);
    return y && m ? new Date(y, m - 1, 1) : new Date();
}

export default function Calendar(props: CalendarProps) {
    const { onClose, initialMonth, minDate, maxDate, size = 'md' } = props;
    const single = props.mode === 'single';
    // 단일 모드는 고른 날짜를 시작일 자리에 두고 그린다(범위 띠 없음).
    const startDate = single ? props.value : props.startDate;
    const endDate = single ? '' : props.endDate;
    const small = size === 'sm';
    const today = new Date();
    const [calendarMonth, setCalendarMonth] = useState(() =>
        monthOf(initialMonth),
    );
    const weekDays = ['일', '월', '화', '수', '목', '금', '토'];

    // 오늘 날짜 구하기 (과거 날짜 차단용)
    const getTodayStr = () => {
        return `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`;
    };

    // 고를 수 있는 첫 날(없으면 오늘)
    const todayStr = minDate ?? getTodayStr();
    const isOutside = (value: string) =>
        value < todayStr || (maxDate !== undefined && value > maxDate);

    // 보이는 달 'YYYY-MM'
    const shownKey = `${calendarMonth.getFullYear()}-${String(calendarMonth.getMonth() + 1).padStart(2, '0')}`;
    const isPrevMonthDisabled = shownKey <= todayStr.slice(0, 7);
    const isNextMonthDisabled =
        maxDate !== undefined && shownKey >= maxDate.slice(0, 7);

    // 앞뒤 달 칸(0월·13월)도 실제 날짜로 맞춘다(1월의 지난달은 전년도 12월).
    const formatDateValue = (year: number, month: number, day: number) => {
        const date = new Date(year, month - 1, day);
        return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
    };

    // 날짜 버튼 이름: "2030년 3월 16일"
    const dateLabel = (value: string) => {
        const [y, m, d] = value.split('-').map(Number);
        return `${y}년 ${m}월 ${d}일`;
    };

    // 일수 계산 (달력 격자에 숫자 넣기 용)
    const getCalendarDays = (baseDate: Date) => {
        // 이번 달의 1일 정보
        const firstDay = new Date(
            baseDate.getFullYear(),
            baseDate.getMonth(),
            1,
        );
        // 이번 달의 말일 정보
        const lastDay = new Date(
            baseDate.getFullYear(),
            baseDate.getMonth() + 1,
            0,
        );
        const startOffset = firstDay.getDay(); // 월요일 시작이면 => 앞에 빈 곳(일요일) 1칸 필요
        const totalDays = lastDay.getDate(); // 해당 달의 총 일수
        const days: Array<{ date: number; monthOffset: number }> = [];

        // 이전 달의 총 일수 구하기
        const prevMonthLast = new Date(
            baseDate.getFullYear(),
            baseDate.getMonth(),
            0,
        ).getDate();

        // 이전 달 끄트머리 채우기
        for (let index = startOffset - 1; index >= 0; index -= 1) {
            days.push({ date: prevMonthLast - index, monthOffset: -1 });
        }
        // 이번 달 일수 채우기
        for (let index = 1; index <= totalDays; index += 1) {
            days.push({ date: index, monthOffset: 0 });
        }
        // 다음 달 시작 부분으로 남은 빈칸 채우기
        while (days.length % 7 !== 0) {
            const nextDay = days.length - startOffset - totalDays + 1;
            days.push({ date: nextDay, monthOffset: 1 });
        }
        return days;
    };

    const handleDayClick = (dayObj: { date: number; monthOffset: number }) => {
        const targetMonth = calendarMonth.getMonth() + 1 + dayObj.monthOffset;
        const clickedDateStr = formatDateValue(
            calendarMonth.getFullYear(),
            targetMonth,
            dayObj.date,
        );

        if (isOutside(clickedDateStr)) return;

        // 이전 달 미리보기 날짜 누르면 달력 화면을 이전 달로 넘겨줌
        if (dayObj.monthOffset === -1) {
            setCalendarMonth(
                new Date(
                    calendarMonth.getFullYear(),
                    calendarMonth.getMonth() - 1,
                    1,
                ),
            );
        }
        // 다음 달 미리보기 날짜를 누르면 달력 화면을 다음 달로 넘겨줌
        if (dayObj.monthOffset === 1) {
            setCalendarMonth(
                new Date(
                    calendarMonth.getFullYear(),
                    calendarMonth.getMonth() + 1,
                    1,
                ),
            );
        }

        if (props.mode === 'single') {
            props.onSelect(clickedDateStr);
            onClose?.();
            return;
        }

        const { onDateSelect } = props;
        if (!startDate || (startDate && endDate)) {
            // 시작 날짜, 종료 날짜를 모두 선택하지 않은 경우 => 시작 날짜를 선택 날짜로
            onDateSelect(clickedDateStr, '');
        } else if (startDate && !endDate) {
            if (clickedDateStr < startDate) {
                // 시작 날짜를 선택했지만, 그 전 날짜를 다시 선택한 경우 => 시작 날짜를 선택 날짜로
                onDateSelect(clickedDateStr, '');
            } else {
                // 선택한 시작 날짜보다 그 이후 날짜를 선택한 경우 => 종료 날짜를 선택 날짜로)
                onDateSelect(startDate, clickedDateStr);
                onClose?.();
            }
        }
    };

    const calendarDays = getCalendarDays(calendarMonth);

    return (
        <div
            className={
                small
                    ? 'mt-2 w-full max-w-72 rounded-2xl border border-border bg-surface p-2.5 shadow-sm'
                    : 'mt-2 w-full rounded-2xl border border-border bg-surface p-3.5 shadow-sm'
            }
        >
            {/* 헤더 제어 영역 */}
            <div className="flex items-center justify-between pb-2.5 px-1">
                <button
                    type="button"
                    disabled={isPrevMonthDisabled}
                    onClick={() =>
                        setCalendarMonth(
                            new Date(
                                calendarMonth.getFullYear(),
                                calendarMonth.getMonth() - 1,
                                1,
                            ),
                        )
                    }
                    aria-label="이전 달"
                    className="cursor-pointer rounded-lg px-2 text-xl font-bold text-primary-strong hover:bg-surface-muted disabled:pointer-events-none disabled:text-border"
                >
                    ‹
                </button>
                <span className="text-sm font-bold text-foreground" aria-live="polite">
                    {calendarMonth.getFullYear()}년{' '}
                    {calendarMonth.getMonth() + 1}월
                </span>
                <button
                    type="button"
                    disabled={isNextMonthDisabled}
                    onClick={() =>
                        setCalendarMonth(
                            new Date(
                                calendarMonth.getFullYear(),
                                calendarMonth.getMonth() + 1,
                                1,
                            ),
                        )
                    }
                    aria-label="다음 달"
                    className="cursor-pointer rounded-lg px-2 text-xl font-bold text-primary-strong hover:bg-surface-muted disabled:pointer-events-none disabled:text-border"
                >
                    ›
                </button>
            </div>

            {/* 요일 열 */}
            <div className="grid grid-cols-7 gap-y-1.5 pb-1.5 text-center text-xs font-semibold text-foreground-muted">
                {weekDays.map((day) => (
                    <span
                        key={day}
                        className={
                            day === '일'
                                ? 'text-error'
                                : day === '토'
                                  ? 'text-primary-strong'
                                  : ''
                        }
                    >
                        {day}
                    </span>
                ))}
            </div>

            {/* 날짜 그리드 및 피그마 하이라이트 */}
            <div className="grid grid-cols-7 gap-y-1.5 justify-items-center relative">
                {calendarDays.map((dayObj, index) => {
                    const targetMonth =
                        calendarMonth.getMonth() + 1 + dayObj.monthOffset;
                    const currentStr = formatDateValue(
                        calendarMonth.getFullYear(),
                        targetMonth,
                        dayObj.date,
                    );

                    const isStartDate = currentStr === startDate;
                    const isEndDate = currentStr === endDate;
                    // 범위 띠는 종료일까지 고른 뒤에만 그린다(시작일만 고른 상태·hover 미리보기 없음).
                    const hasRange = Boolean(startDate && endDate);
                    const isInRange =
                        hasRange &&
                        currentStr > startDate &&
                        currentStr < endDate;
                    const isPast = isOutside(currentStr);
                    const isCurrentMonth = dayObj.monthOffset === 0;

                    // 달력 한 줄(Row)에서 현재 칸이 가장 왼쪽(일요일)인지 오른쪽(토요일)인지 판별
                    const isRowLeftEnd = index % 7 === 0;
                    const isRowRightEnd = index % 7 === 6;

                    return (
                        <div
                            key={`day-${index}`}
                            className={`relative flex items-center justify-center w-full ${small ? 'h-7' : 'h-8'} ${
                                // 기본적으로 선택 범위 안이면 배경색을 채웁니다.
                                isInRange ? 'bg-primary-subtle' : ''
                            } ${
                                // 시작일이거나, 범위 내에 있으면서 일요일(줄의 시작)이면 왼쪽을 둥글게 깎습니다.
                                (hasRange && isStartDate) ||
                                (isInRange && isRowLeftEnd)
                                    ? 'bg-primary-subtle rounded-l-full'
                                    : ''
                            } ${
                                // 종료일이거나, 범위 내에 있으면서 토요일(줄의 끝)이면 오른쪽을 둥글게 깎습니다.
                                (hasRange && isEndDate) ||
                                (isInRange && isRowRightEnd)
                                    ? 'bg-primary-subtle rounded-r-full'
                                    : ''
                            }`}
                        >
                            <button
                                type="button"
                                disabled={isPast}
                                aria-label={dateLabel(currentStr)}
                                aria-pressed={isStartDate || isEndDate}
                                onClick={() => handleDayClick(dayObj)}
                                className={`${small ? 'h-7 w-7' : 'h-8 w-8'} rounded-full text-xs font-medium transition-all ${
                                    isStartDate || isEndDate
                                        ? 'bg-primary text-on-primary font-bold z-10 shadow-sm'
                                        : isPast
                                          ? 'text-border-strong cursor-not-allowed'
                                          : isCurrentMonth
                                            ? 'text-foreground hover:bg-primary-subtle cursor-pointer'
                                            : 'text-foreground-muted hover:bg-primary-subtle cursor-pointer'
                                }`}
                            >
                                {dayObj.date}
                            </button>
                        </div>
                    );
                })}
            </div>
        </div>
    );
}
