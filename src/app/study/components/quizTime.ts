import type { DeepsItemResponse } from '@/types/deeps';

const pad = (n: number) => String(n).padStart(2, '0');

/** 남은 시간: 1일 미만 "02:18:42", 1일 이상 "1일 06:18" */
export function formatRemaining(ms: number): string {
    const total = Math.max(0, Math.floor(ms / 1000));
    const days = Math.floor(total / 86400);
    const hours = Math.floor((total % 86400) / 3600);
    const minutes = Math.floor((total % 3600) / 60);
    const seconds = total % 60;
    if (days >= 1) return `${days}일 ${pad(hours)}:${pad(minutes)}`;
    return `${pad(hours)}:${pad(minutes)}:${pad(seconds)}`;
}

/** 화면 읽기용: "1일 6시간 18분 남음" */
export function remainingLabel(ms: number): string {
    const total = Math.max(0, Math.floor(ms / 1000));
    const days = Math.floor(total / 86400);
    const hours = Math.floor((total % 86400) / 3600);
    const minutes = Math.floor((total % 3600) / 60);
    const parts = [
        days > 0 ? `${days}일` : '',
        hours > 0 ? `${hours}시간` : '',
        `${minutes}분`,
    ].filter(Boolean);
    return `${parts.join(' ')} 남음`;
}

export const expiresAt = (quiz: DeepsItemResponse) =>
    new Date(quiz.expiredAt).getTime();

export const isOngoing = (quiz: DeepsItemResponse, now: number) =>
    expiresAt(quiz) > now;

/** 'YYYY-MM'(브라우저 시간대) */
export function monthKey(time: number): string {
    const d = new Date(time);
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}`;
}

/** 'YYYY-MM' → "2030년 3월" */
export function monthLabel(key: string): string {
    const [y, m] = key.split('-');
    return `${y}년 ${Number(m)}월`;
}

/** "3월 12일" */
export function formatMonthDay(time: number): string {
    const d = new Date(time);
    return `${d.getMonth() + 1}월 ${d.getDate()}일`;
}
