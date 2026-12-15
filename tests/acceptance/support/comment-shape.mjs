// 이슈 #180(3-6) 답변 댓글·답글(한 단계)·내 댓글 삭제, 답변·문제 목록 추천/댓글 수의 백엔드 요청·응답 모양.
// 근거: deeps-server#54(PR #55) src/comments/(comments.controller·comments.service·comment-view.util·dto/create-comment.dto),
// src/answers/answers.service.ts(commentCount), src/study/study.service.ts(recommendCount·commentCount). 모양이 바뀌면 이 파일만 고친다.
// 가짜 백엔드(fake-servers.mjs)와 인수 테스트가 함께 쓴다.
//
// 가짜 상태(fake-servers.mjs, answerComments를 켰을 때만 쓴다)
// - comments: { [deepsId]: [{ id, answerId, authorId, author: { nickname, image }, parentId, content, deletedAt, createdAt }] }
//   id·parentId는 UUID(백엔드 DTO가 parentId를 IsUUID로 검사). deletedAt이 있으면 지운 행(글은 '').
// - deepsCreatorIds: { [deepsId]: userId } 출제자 id(byDeepsCreator 계산). 없으면 상세 isCreatedByMe면 나, 아니면 null.

export const COMMENT_MAX_LENGTH = 1000;

/** 백엔드 오류 문구(comments.service COMMENT_MESSAGES, deeps-access LATE_ACCESS_MESSAGES.answersNeedChoice) */
export const COMMENT_MSG = {
    readBeforeReveal: '마감 뒤에 댓글을 볼 수 있습니다.',
    writeBeforeReveal: '마감 뒤에 댓글을 남길 수 있습니다.',
    answerNotFound: '존재하지 않는 답변입니다.',
    parentNotFound: '삭제되었거나 존재하지 않는 댓글입니다.',
    replyToReply: '답글에는 답글을 달 수 없습니다.',
    commentNotFound: '존재하지 않는 댓글입니다.',
    notMine: '내 댓글만 삭제할 수 있습니다.',
    invalidContent: `댓글은 1자 이상 ${COMMENT_MAX_LENGTH}자 이하로 입력해 주세요.`,
    needChoice: '마감된 문제는 풀기 또는 정답 보기를 고른 뒤 볼 수 있습니다.',
    noDeeps: '존재하지 않는 딥스입니다.',
};

/** 백엔드 경로 */
export const commentPaths = {
    list: (s, q) => `/studies/${s}/deeps/${q}/comments`,
    create: (s, q, a) => `/studies/${s}/deeps/${q}/answers/${a}/comments`,
    remove: (s, q, c) => `/studies/${s}/deeps/${q}/comments/${c}`,
};
export const COMMENT_LIST_RE = /^\/studies\/([^/]+)\/deeps\/([^/]+)\/comments$/;
export const COMMENT_CREATE_RE = /^\/studies\/([^/]+)\/deeps\/([^/]+)\/answers\/([^/]+)\/comments$/;
export const COMMENT_DELETE_RE = /^\/studies\/([^/]+)\/deeps\/([^/]+)\/comments\/([^/]+)$/;

export const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** 테스트용 UUID: n번 */
export const uuid = (n) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;

const byTime = (a, b) => Date.parse(a.createdAt) - Date.parse(b.createdAt) || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0);

/** 목록에 넣을 행(comment-view.util visibleComments): 지운 댓글은 지우지 않은 답글이 있을 때만, 지운 답글은 빼고, 오래된 순 */
export function visibleComments(rows) {
    const sorted = [...rows].sort(byTime);
    const live = new Set(sorted.filter((r) => r.parentId !== null && !r.deletedAt).map((r) => r.parentId));
    return sorted.filter((r) => !r.deletedAt || (r.parentId === null && live.has(r.id)));
}

/** 목록 항목 꼴(toCommentView). 지운 자리는 author·content null, byDeepsCreator·isMine false */
export function commentView(row, creatorId, viewerId) {
    const deleted = Boolean(row.deletedAt);
    return {
        id: row.id,
        answerId: row.answerId,
        parentId: row.parentId,
        author: deleted ? null : { nickname: row.author?.nickname ?? '닉네임 없음', image: row.author?.image ?? '' },
        byDeepsCreator: !deleted && creatorId !== null && row.authorId === creatorId,
        isMine: !deleted && row.authorId === viewerId,
        deleted,
        content: deleted ? null : row.content,
        createdAt: row.createdAt,
    };
}

/** GET …/comments 본문 */
export const listBody = (rows, creatorId, viewerId) => ({
    items: visibleComments(rows).map((r) => commentView(r, creatorId, viewerId)),
});

/** 답변 하나의 지우지 않은 댓글·답글 수(공개 전에는 0) */
export const answerCommentCount = (rows, answerId, revealed) =>
    revealed ? rows.filter((r) => r.answerId === answerId && !r.deletedAt).length : 0;

/** 문제 목록 항목 수치: 모든 답변이 받은 추천 합, 지우지 않은 댓글·답글 합 */
export const listCounts = (answers, rows) => ({
    recommendCount: answers.reduce((n, a) => n + (a.likedBy ?? []).length, 0),
    commentCount: rows.filter((r) => !r.deletedAt).length,
});

/** 작성 본문 검사(DTO). 틀리면 Nest 400 message, 맞으면 null */
export function checkCreateBody(body) {
    if (!body || typeof body !== 'object') return 'fake: 본문이 없습니다.';
    const extra = Object.keys(body).filter((k) => k !== 'content' && k !== 'parentId');
    if (extra.length > 0) return `property ${extra[0]} should not exist`;
    if (typeof body.content !== 'string') return 'content must be a string';
    const text = body.content.trim();
    if (text.length < 1) return 'content should not be empty';
    if (text.length > COMMENT_MAX_LENGTH) return `content must be shorter than or equal to ${COMMENT_MAX_LENGTH} characters`;
    if (body.parentId !== undefined && (typeof body.parentId !== 'string' || !UUID_RE.test(body.parentId))) return 'parentId must be a UUID';
    return null;
}

/**
 * 테스트용 댓글 행
 * @param {{ id: string, answerId: string, author: { id: string, nickname: string, image?: string }, parentId?: string | null, content: string, createdAt: string, deleted?: boolean }} o
 */
export function fakeComment({ id, answerId, author, parentId = null, content, createdAt, deleted = false }) {
    return {
        id,
        answerId,
        authorId: author.id,
        author: { nickname: author.nickname, image: author.image ?? '' },
        parentId,
        content: deleted ? '' : content,
        deletedAt: deleted ? createdAt : null,
        createdAt,
    };
}
