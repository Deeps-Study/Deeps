import {
    FEEDBACK_KINDS,
    INBOX_TEXT,
    type FeedbackKind,
} from '@/constants/feedback';
import { kstTime } from '@/app/study/components/answerCardParts';
import { kstDate } from '@/utils/kstDate';

/* #224 의견함 응답 모양. 화면에 쓰는 값만 꺼낸다. */

export type InboxView = 'all' | 'unread';

/** 주소의 view 값 → 보기(모르는 값은 전체) */
export const viewOf = (view: unknown): InboxView =>
    view === 'unread' ? 'unread' : 'all';

export interface Opinion {
    id: string;
    kind: FeedbackKind;
    content: string;
    pagePath: string | null;
    createdAt: string;
    checked: boolean;
    /** 화면에 보일 보낸 사람 */
    author: string;
}

/** 거르기와 관계없는 전체 기준 개수 */
export interface InboxCounts {
    unchecked: number;
    total: number;
}

export interface InboxPage {
    items: Opinion[];
    nextCursor: string | null;
    counts: InboxCounts;
}

function authorOf(author: unknown): string {
    if (!author || typeof author !== 'object') return INBOX_TEXT.goneAuthor;
    const { nickname } = author as { nickname?: unknown };
    return typeof nickname === 'string' && nickname
        ? nickname
        : INBOX_TEXT.noNickname;
}

/** 목록 응답. 모양이 틀리면 null(실패로 본다) */
export function parseInboxPage(data: unknown): InboxPage | null {
    const body = data as Record<string, unknown> | null;
    if (
        !body ||
        !Array.isArray(body.items) ||
        typeof body.uncheckedCount !== 'number' ||
        typeof body.totalCount !== 'number'
    )
        return null;
    const items: Opinion[] = [];
    for (const raw of body.items as unknown[]) {
        if (!raw || typeof raw !== 'object') continue;
        const r = raw as Record<string, unknown>;
        if (typeof r.id !== 'string' || !r.id) continue;
        items.push({
            id: r.id,
            kind:
                FEEDBACK_KINDS.find((k) => k.code === r.kind)?.code ?? 'OTHER',
            content: typeof r.content === 'string' ? r.content : '',
            pagePath:
                typeof r.pagePath === 'string' && r.pagePath
                    ? r.pagePath
                    : null,
            createdAt: typeof r.createdAt === 'string' ? r.createdAt : '',
            checked: Boolean(r.checkedAt),
            author: authorOf(r.author),
        });
    }
    return {
        items,
        nextCursor:
            typeof body.nextCursor === 'string' && body.nextCursor
                ? body.nextCursor
                : null,
        counts: { unchecked: body.uncheckedCount, total: body.totalCount },
    };
}

/** 시각의 KST "2026.12.30 14:05". 날짜가 아니면 null */
export function sentAt(iso: string): string | null {
    const time = kstTime(iso);
    return time && `${kstDate(Date.parse(iso)).replace(/-/g, '.')} ${time}`;
}
