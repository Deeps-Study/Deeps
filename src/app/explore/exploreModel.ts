import type { StudyResponse } from '@/types/study';

/*
 * #192(3-10) 탐색 목록 응답 모양(deeps-server#64)과 검색어 다듬기.
 * 화면에 쓰는 값만 꺼낸다(방장·멤버·규칙 등은 응답에 있어도 버린다).
 */

export interface ExploreStudy {
    id: string;
    title: string;
    description: string;
    tags: string[];
    startDate: string;
    endDate: string;
    status: StudyResponse['status'];
    currentMemberCount: number;
    maxMemberCount: number;
    isMember: boolean;
    hasPassword: boolean;
}

export interface ExplorePage {
    items: ExploreStudy[];
    nextCursor: string | null;
}

const MAX_QUERY = 50;

/** 맨 앞 #은 빼고 센다 */
const maxLength = (value: string) =>
    value.startsWith('#') ? MAX_QUERY + 1 : MAX_QUERY;

/** 앞 50자까지만 남긴다. 백엔드처럼 코드 포인트로 센다(이모지가 깨지지 않음). */
export function clampQuery(value: string): string {
    return Array.from(value).slice(0, maxLength(value)).join('');
}

/**
 * 입력칸이 50자를 넘었으면 maxLength처럼 방금 넣은 글(커서 바로 앞)에서 넘친 만큼만 뺀다.
 * 커서 뒤의 글은 그대로 두고, 커서 자리도 함께 돌려준다.
 */
export function limitTyped(value: string, caret: number): { value: string; caret: number } {
    const head = Array.from(value.slice(0, caret));
    const tail = value.slice(caret);
    const room = maxLength(value) - Array.from(tail).length;
    if (head.length <= room) return { value, caret };
    const kept = head.slice(0, Math.max(0, room)).join('');
    // 커서 앞이 모두 빠지면 맨 앞 글자가 바뀌어 한도도 달라지므로 다시 맞춘다
    return { value: kept ? kept + tail : clampQuery(tail), caret: kept.length };
}

/** 찾을 검색어: 제어 문자와 앞뒤 공백을 빼고 한글을 완성형으로 맞춘 앞 50자. 빈 글이면 전체 목록이다. */
export function normalizeQuery(value: string | null): string {
    const cleaned = (value ?? '')
        .replace(/\p{Cc}/gu, '')
        .normalize('NFC')
        .trim();
    return clampQuery(cleaned).trim();
}

/** 검색어가 든 탐색 화면 주소 */
export function exploreHref(q: string): string {
    return q ? `/explore?${new URLSearchParams({ q })}` : '/explore';
}

const str = (v: unknown) => (typeof v === 'string' ? v : '');
const count = (v: unknown) => (typeof v === 'number' ? v : 0);

/** 응답 { items, nextCursor }. 모양이 틀리면 null(실패로 본다) */
export function parseExplorePage(data: unknown): ExplorePage | null {
    const body = data as { items?: unknown; nextCursor?: unknown } | null;
    if (!body || !Array.isArray(body.items)) return null;
    const items: ExploreStudy[] = [];
    for (const raw of body.items as unknown[]) {
        if (!raw || typeof raw !== 'object') continue;
        const r = raw as Record<string, unknown>;
        if (typeof r.id !== 'string' || !r.id) continue;
        items.push({
            id: r.id,
            title: str(r.title),
            description: str(r.description),
            tags: Array.isArray(r.tags)
                ? r.tags.filter((t): t is string => typeof t === 'string')
                : [],
            startDate: str(r.startDate),
            endDate: str(r.endDate),
            status: r.status === 'BEFORE_START' ? 'BEFORE_START' : 'IN_PROGRESS',
            currentMemberCount: count(r.currentMemberCount),
            maxMemberCount: count(r.maxMemberCount),
            isMember: r.isMember === true,
            hasPassword: r.hasPassword === true,
        });
    }
    const nextCursor =
        typeof body.nextCursor === 'string' && body.nextCursor ? body.nextCursor : null;
    return { items, nextCursor };
}
