/* 한국 시간(KST, UTC+9) 날짜 도우미. 브라우저·서버 시간대와 관계없이 같은 값을 낸다. */

const DAY_MS = 24 * 60 * 60 * 1000;
const KST_OFFSET_MS = 9 * 60 * 60 * 1000;

/** 시각(ms)의 한국 시간 날짜 'YYYY-MM-DD' */
export function kstDate(time: number = Date.now()): string {
    return new Date(time + KST_OFFSET_MS).toISOString().slice(0, 10);
}

/** 'YYYY-MM-DD'에 n일을 더한 날짜 */
export function addDays(date: string, days: number): string {
    return new Date(Date.parse(`${date}T00:00:00Z`) + days * DAY_MS)
        .toISOString()
        .slice(0, 10);
}

/** 'YYYY-MM-DD' → "M월 D일" */
export function formatMonthDayKo(date: string): string {
    const [, m, d] = date.split('-');
    return `${Number(m)}월 ${Number(d)}일`;
}

/** 문제 마감 날짜로 고를 수 있는 범위: 한국 시간 오늘 ~ min(오늘+6일, 스터디 종료일) */
export function deadlineRange(
    studyEndDate?: string | null,
    now: number = Date.now(),
): { min: string; max: string } {
    const min = kstDate(now);
    let max = addDays(min, 6);
    const end = studyEndDate?.slice(0, 10);
    if (end && end < max) max = end;
    return { min, max };
}
