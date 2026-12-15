// 이슈 #188(3-8) 내 학습: 내가 답한 문제·낸 문제 목록과 문제 하나의 백엔드 요청·응답 모양.
// 근거: deeps-server#60(PR #61) src/learning/learning.controller.ts, learning.service.ts, answers/my-answers-query.util.ts.
// 모양이 바뀌면 이 파일만 고친다. 가짜 백엔드(fake-servers.mjs)와 인수 테스트가 함께 쓴다.
//
// GET /users/me/learning?kind=answered|created&cursor=&limit=
// → 200 { items: [{ deepsId, studyId, studyTitle, studyStatus, isMember, title, type, at(ISO|null), expiredAt(ISO),
//         revealed, result, content, lateSolved }], nextCursor: string|null }
// - kind 빈 값·없음은 answered. 그 밖은 400 "kind는 answered 또는 created여야 합니다." (kind → limit → cursor 순서로 확인)
// - 기본 20개, 최대 50개. 시각(at) 내림차순, 같으면 id 내림차순, 시각이 없으면 맨 뒤. 커서는 3-7과 같은 꼴(base64url "ms:id").
// - created 항목은 늘 result null, content null, lateSolved false.
// GET /users/me/learning/deeps/:deepsId
// → 200 { deepsId, studyId, studyTitle, studyStatus, isMember, role: 'ANSWERED'|'CREATED', title, description, type, choices,
//         isMultipleAnswer, codeTemplate, createdAt, expiredAt, revealed, explanation, correctChoiceIndexes, correctOx,
//         gradingGuide, myAnswer: { content, selectedChoiceIndexes, selectedOx, submittedAt, result, lateSolved } | null }
// - deepsId가 UUID가 아니면 400 "Validation failed (uuid is expected)"(Nest ParseUUIDPipe). 남의 문제·없는 문제·
//   "정답 바로 보기"만 고른 문제는 404 "존재하지 않는 딥스입니다.". 401은 가짜 백엔드 공통(세션 없음).
// - 출제자: role CREATED, myAnswer null, 정답·해설·채점 가이드 늘. 답한 사람: 공개 전 해설·정답·결과 null, 채점 가이드 늘 null.
//
// 가짜 상태(fake-servers.mjs)
// - myLearning: 켜면 두 경로를 흉내 낸다. 끄면(기본) 그 API가 없는 옛 백엔드처럼 Nest 기본 404.
// - learning: { answered: 항목[], created: 항목[] } 응답 항목 꼴 그대로(순서 무관). 테스트가 필드를 빼서 옛 응답을 흉내 낼 수 있다.
//   deepsId는 UUID여야 커서가 맞다. 실제 백엔드의 answered 커서 id는 답변 id지만 가짜는 deepsId를 쓴다(프론트는 커서를 그대로 넘길 뿐이다).
// - learningDeeps: { [deepsId]: 문제 하나 응답 } 응답 그대로. 없으면 404. learningDetail()로 공개 규칙대로 만든다.

export const DEFAULT_LIMIT = 20;
export const MAX_LIMIT = 50;
export const KINDS = ['answered', 'created'];

export const LEARNING_MSG = {
    kind: 'kind는 answered 또는 created여야 합니다.',
    limit: `limit은 1부터 ${MAX_LIMIT}까지의 정수여야 합니다.`,
    cursor: 'cursor 형식이 올바르지 않습니다.',
    uuid: 'Validation failed (uuid is expected)',
    notFound: '존재하지 않는 딥스입니다.',
};

export const LEARNING_PATH = '/users/me/learning';
export const learningDeepsPath = (deepsId) => `/users/me/learning/deeps/${deepsId}`;
export const LEARNING_DEEPS_RE = /^\/users\/me\/learning\/deeps\/([^/]+)$/;

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
/** Nest ParseUUIDPipe 기본(all) 검사 */
export const isNestUuid = (v) => /^[0-9A-F]{8}-[0-9A-F]{4}-[0-9A-F]{4}-[0-9A-F]{4}-[0-9A-F]{12}$/i.test(v);
const NO_TIME = 'n';

const timeOf = (item) => {
    const ms = typeof item.at === 'string' ? Date.parse(item.at) : NaN;
    return Number.isNaN(ms) ? null : ms;
};

export function encodeCursor({ time, id }) {
    return Buffer.from(`${time === null ? NO_TIME : String(time)}:${id}`, 'utf8').toString('base64url');
}

export function decodeCursor(value) {
    if (!/^[A-Za-z0-9_-]+$/.test(value)) return null;
    const m = /^(\d{1,15}|n):(.+)$/.exec(Buffer.from(value, 'base64url').toString('utf8'));
    if (!m || !UUID.test(m[2])) return null;
    const cursor = { time: m[1] === NO_TIME ? null : Number(m[1]), id: m[2] };
    return encodeCursor(cursor) === value ? cursor : null;
}

/** 정렬: 시각 내림차순(없으면 뒤), 같으면 deepsId 내림차순 */
export function compareItems(a, b) {
    const ta = timeOf(a);
    const tb = timeOf(b);
    if (ta !== null && tb === null) return -1;
    if (ta === null && tb !== null) return 1;
    if (ta !== null && tb !== null && ta !== tb) return tb - ta;
    return a.deepsId < b.deepsId ? 1 : a.deepsId > b.deepsId ? -1 : 0;
}

/** 쿼리 확인. 틀리면 { error }, 맞으면 { kind, cursor, limit } */
export function parseQuery(search) {
    const q = new URLSearchParams(search ?? '');
    const rawKind = q.get('kind');
    let kind = 'answered';
    if (rawKind !== null && rawKind !== '') {
        if (!KINDS.includes(rawKind)) return { error: LEARNING_MSG.kind };
        kind = rawKind;
    }
    let limit = DEFAULT_LIMIT;
    const rawLimit = q.get('limit');
    if (rawLimit !== null && rawLimit !== '') {
        if (!/^\d{1,3}$/.test(rawLimit)) return { error: LEARNING_MSG.limit };
        limit = Number(rawLimit);
        if (limit < 1 || limit > MAX_LIMIT) return { error: LEARNING_MSG.limit };
    }
    let cursor = null;
    const rawCursor = q.get('cursor');
    if (rawCursor !== null && rawCursor !== '') {
        cursor = decodeCursor(rawCursor);
        if (!cursor) return { error: LEARNING_MSG.cursor };
    }
    return { kind, cursor, limit };
}

/** 응답 본문(항목은 원본 그대로, 정렬·자르기만) */
export function learningPage(items, cursor, limit = DEFAULT_LIMIT) {
    const sorted = [...items].sort(compareItems);
    let start = 0;
    if (cursor) {
        const at = { deepsId: cursor.id, at: cursor.time === null ? null : new Date(cursor.time).toISOString() };
        start = sorted.findIndex((item) => compareItems(item, at) > 0);
        if (start < 0) start = sorted.length;
    }
    const page = sorted.slice(start, start + limit);
    const last = page[page.length - 1];
    const more = start + limit < sorted.length;
    return {
        items: page,
        nextCursor: more && last ? encodeCursor({ time: timeOf(last), id: last.deepsId }) : null,
    };
}

/**
 * 문제 하나 응답을 백엔드 규칙(getMyLearningDeeps)대로 만든다.
 * raw: { deepsId, studyId, studyTitle, studyStatus, isMember, title, description, type, choices, correct(정답 번호), ox(정답 O/X),
 *        guide, template, createdAt, expiredAt, revealed, explanation, answer?: { content, selectedChoiceIndexes, selectedOx,
 *        submittedAt, result(공개 뒤 결과), lateSolved } }
 * answer가 없으면 출제자다.
 */
export function learningDetail(raw) {
    const creator = !raw.answer;
    const type = raw.type ?? 'SUBJECTIVE';
    const correct = raw.correct ?? [];
    const showCorrect = creator || raw.revealed;
    return {
        deepsId: raw.deepsId,
        studyId: raw.studyId,
        studyTitle: raw.studyTitle,
        studyStatus: raw.studyStatus,
        isMember: raw.isMember,
        role: creator ? 'CREATED' : 'ANSWERED',
        title: raw.title,
        description: raw.description,
        type,
        choices: raw.choices ?? [],
        isMultipleAnswer: type === 'MULTIPLE_CHOICE' && correct.length >= 2,
        codeTemplate: raw.template ?? null,
        createdAt: raw.createdAt ?? null,
        expiredAt: raw.expiredAt,
        revealed: raw.revealed,
        explanation: showCorrect ? raw.explanation : null,
        correctChoiceIndexes: showCorrect && type === 'MULTIPLE_CHOICE' ? correct : null,
        correctOx: showCorrect && type === 'OX' ? (raw.ox ?? null) : null,
        gradingGuide: creator ? (raw.guide ?? null) : null,
        myAnswer: creator
            ? null
            : {
                  content: raw.answer.content ?? '',
                  selectedChoiceIndexes: raw.answer.selectedChoiceIndexes ?? [],
                  selectedOx: raw.answer.selectedOx ?? null,
                  submittedAt: raw.answer.submittedAt ?? null,
                  result: raw.revealed ? (raw.answer.result ?? null) : null,
                  lateSolved: Boolean(raw.answer.lateSolved),
              },
    };
}
