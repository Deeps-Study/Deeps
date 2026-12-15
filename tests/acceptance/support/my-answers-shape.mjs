// 이슈 #183(3-7) 스터디 풀이 탭: 내가 이 스터디에 낸 답변 목록의 백엔드 요청·응답 모양.
// 근거: deeps-server#57(PR #59) src/answers/study-answers.controller.ts, answers.service.ts listMyStudyAnswers,
// my-answers-query.util.ts. 모양이 바뀌면 이 파일만 고친다. 가짜 백엔드(fake-servers.mjs)와 인수 테스트가 함께 쓴다.
//
// GET /studies/:studyId/answers/me?cursor=&limit=
// → 200 { items: [{ answerId, deepsId, title, type, submittedAt(ISO|null), revealed, result, recommendCount, commentCount,
//         content(원문), lateSolved }], nextCursor: string|null }
// - 기본 20개, 최대 50개. 처음 제출 시각 내림차순, 같으면 answerId 내림차순, 시각이 없으면 맨 뒤.
// - 400 limit·cursor 문구, 404 없는 스터디, 403 멤버 아님, 401.
// - 공개 전 revealed false·result null·commentCount 0. 출제자·"정답 바로 보기"만 고른 사람은 답변이 없어 카드가 없다.
//
// 가짜 상태(fake-servers.mjs)
// - myAnswersList: 켜면 이 경로를 흉내 낸다. 끄면(기본) 그 API가 없는 옛 백엔드처럼 Nest 기본 404.
// - myAnswers: { [studyId]: 항목[] } 응답 항목 꼴 그대로(순서 무관). 테스트가 일부 필드를 빼서 옛 응답을 흉내 낼 수 있다.
//   answerId는 UUID여야 커서가 맞다(백엔드 커서 검사).

export const DEFAULT_LIMIT = 20;
export const MAX_LIMIT = 50;

export const MY_ANSWERS_MSG = {
    limit: `limit은 1부터 ${MAX_LIMIT}까지의 정수여야 합니다.`,
    cursor: 'cursor 형식이 올바르지 않습니다.',
    noStudy: '존재하지 않는 스터디입니다.',
    notMember: '스터디 멤버만 이용할 수 있습니다.',
};

export const myAnswersPath = (studyId) => `/studies/${studyId}/answers/me`;
export const MY_ANSWERS_RE = /^\/studies\/([^/]+)\/answers\/me$/;

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const NO_TIME = 'n';

/** 처음 제출 시각(ms). 없거나 날짜가 아니면 null */
const timeOf = (item) => {
    const ms = typeof item.submittedAt === 'string' ? Date.parse(item.submittedAt) : NaN;
    return Number.isNaN(ms) ? null : ms;
};

/** 백엔드 encodeMyAnswersCursor와 같은 꼴(base64url "ms:id" 또는 "n:id") */
export function encodeCursor({ time, id }) {
    return Buffer.from(`${time === null ? NO_TIME : String(time)}:${id}`, 'utf8').toString('base64url');
}

/** 형식이 틀리면 null(다시 인코딩해 같은 문자열일 때만) */
export function decodeCursor(value) {
    if (!/^[A-Za-z0-9_-]+$/.test(value)) return null;
    const m = /^(\d{1,15}|n):(.+)$/.exec(Buffer.from(value, 'base64url').toString('utf8'));
    if (!m || !UUID.test(m[2])) return null;
    const cursor = { time: m[1] === NO_TIME ? null : Number(m[1]), id: m[2] };
    return encodeCursor(cursor) === value ? cursor : null;
}

/** 정렬: 시각 내림차순(없으면 뒤), 같으면 id 내림차순 */
export function compareItems(a, b) {
    const ta = timeOf(a);
    const tb = timeOf(b);
    if (ta !== null && tb === null) return -1;
    if (ta === null && tb !== null) return 1;
    if (ta !== null && tb !== null && ta !== tb) return tb - ta;
    return a.answerId < b.answerId ? 1 : a.answerId > b.answerId ? -1 : 0;
}

/** 쿼리 확인. 틀리면 { error }, 맞으면 { cursor, limit } (빈 값은 보내지 않은 것) */
export function parseQuery(search) {
    const q = new URLSearchParams(search ?? '');
    let limit = DEFAULT_LIMIT;
    const rawLimit = q.get('limit');
    if (rawLimit !== null && rawLimit !== '') {
        if (!/^\d{1,3}$/.test(rawLimit)) return { error: MY_ANSWERS_MSG.limit };
        limit = Number(rawLimit);
        if (limit < 1 || limit > MAX_LIMIT) return { error: MY_ANSWERS_MSG.limit };
    }
    let cursor = null;
    const rawCursor = q.get('cursor');
    if (rawCursor !== null && rawCursor !== '') {
        cursor = decodeCursor(rawCursor);
        if (!cursor) return { error: MY_ANSWERS_MSG.cursor };
    }
    return { cursor, limit };
}

/** 응답 본문(items 원본 그대로, 정렬·자르기만) */
export function myAnswersPage(items, cursor, limit = DEFAULT_LIMIT) {
    const sorted = [...items].sort(compareItems);
    let start = 0;
    if (cursor) {
        const at = { answerId: cursor.id, submittedAt: cursor.time === null ? null : new Date(cursor.time).toISOString() };
        start = sorted.findIndex((item) => compareItems(item, at) > 0);
        if (start < 0) start = sorted.length;
    }
    const page = sorted.slice(start, start + limit);
    const last = page[page.length - 1];
    const more = start + limit < sorted.length;
    return {
        items: page,
        nextCursor: more && last ? encodeCursor({ time: timeOf(last), id: last.answerId }) : null,
    };
}
