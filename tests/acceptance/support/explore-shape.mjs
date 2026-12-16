// 이슈 #192(3-10) 스터디 탐색: 탐색 목록과 "탐색에 공개" 값의 백엔드 요청·응답 모양.
// 근거: deeps-server#64 본문(API 표). 백엔드 구현이 달라지면 이 파일만 고친다. 가짜 백엔드(fake-servers.mjs)와 인수 테스트가 함께 쓴다.
//
// GET /explore/studies?q=&cursor=&limit= (로그인 필요)
// → 200 { items: [{ id, title, description(앞 300자|null), tags, startDate, endDate, status: 'BEFORE_START'|'IN_PROGRESS',
//         currentMemberCount, maxMemberCount, isMember }], nextCursor: string|null }
// - 정렬: 만든 시각 내림차순, 같으면 id 내림차순, 시각이 없으면 맨 뒤. 기본 20개, 최대 50개.
// - q: 앞뒤 공백·제어 문자를 빼고 이어진 공백은 하나로, NFC. 남은 글이 없으면 전체. 제목이나 태그 하나에 들어 있으면 맞는다(영문 대소문자 무시).
//   맨 앞 #은 빼고 태그에서만 찾는다(#만 있으면 전체). %·_·\는 글자 그대로. 50자를 넘으면 400.
// - limit·cursor 형식이 틀림, 같은 쿼리를 두 번, 모르는 쿼리는 400.
// POST /studies, PATCH /studies/:id: exploreVisible(boolean). 비밀번호가 있는데 true면 400(아무것도 바뀌지 않음). 비밀번호를 걸면 false가 된다.
// GET /studies/:id와 수정 응답에 exploreVisible, GET /users/me에 exploreSupported: true.
//
// 가짜 상태(fake-servers.mjs)
// - explore: 켜면 위를 모두 흉내 낸다. 끄면(기본) 새 백엔드가 나가기 전과 같다: 목록은 Nest 기본 404, 두 신호 없음,
//   만들기·수정 본문에 exploreVisible이 있으면 400(모르는 필드 거절).
// - exploreStudies: 목록 행. 응답 항목 꼴에 createdAt(정렬용, 응답에는 없음)을 더한 것. 공개 조건 확인은 하지 않으므로 "목록에 나올 스터디"만 넣는다.
//   그 밖의 필드(방장·규칙 등)를 넣으면 응답에 그대로 나간다(조건 4: 있어도 그리지 않음). id는 UUID여야 커서가 맞다.
// - exploreOmit: 켠 채로 일부만 옛 백엔드처럼 뺀다. 'list'(목록 404), 'me'(exploreSupported 없음), 'detail'(상세·수정 응답에 exploreVisible 없음).
// - exploreDelays: { [다듬은 q]: ms } 검색어마다 다른 응답 시간(늦은 응답 시험용). 전체 목록은 ''.
// - exploreOverlap: n이면 커서 뒤가 아니라 n개 앞에서 시작해 앞쪽과 겹치는 쪽을 준다(조건 5: 같은 스터디가 두 번 보이지 않음).

export const EXPLORE_PATH = '/explore/studies';
export const EXPLORE_LIMIT = 20;
const MAX_LIMIT = 50;
export const MAX_QUERY = 50;

export const EXPLORE_MSG = {
    query: `검색어는 ${MAX_QUERY}자까지 입력할 수 있어요.`,
    limit: `limit은 1부터 ${MAX_LIMIT}까지의 정수여야 합니다.`,
    cursor: 'cursor 형식이 올바르지 않습니다.',
    password: '비밀번호가 있는 스터디는 탐색에 공개할 수 없어요.',
};

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const timeOf = (row) => {
    const ms = typeof row.createdAt === 'string' ? Date.parse(row.createdAt) : NaN;
    return Number.isNaN(ms) ? null : ms;
};

export function encodeCursor({ time, id }) {
    return Buffer.from(`${time === null ? 'n' : String(time)}:${id}`, 'utf8').toString('base64url');
}

export function decodeCursor(value) {
    if (!/^[A-Za-z0-9_-]+$/.test(value)) return null;
    const m = /^(\d{1,15}|n):(.+)$/.exec(Buffer.from(value, 'base64url').toString('utf8'));
    if (!m || !UUID.test(m[2])) return null;
    const cursor = { time: m[1] === 'n' ? null : Number(m[1]), id: m[2] };
    return encodeCursor(cursor) === value ? cursor : null;
}

/** 정렬: 만든 시각 내림차순(없으면 뒤), 같으면 id 내림차순 */
export function compareRows(a, b) {
    const ta = timeOf(a);
    const tb = timeOf(b);
    if (ta !== null && tb === null) return -1;
    if (ta === null && tb !== null) return 1;
    if (ta !== null && tb !== null && ta !== tb) return tb - ta;
    return a.id < b.id ? 1 : a.id > b.id ? -1 : 0;
}

/** 검색어 다듬기 */
export const normalizeQuery = (value) =>
    (value ?? '').replace(/[\u0000-\u001f\u007f]/g, '').replace(/\s+/g, ' ').trim().normalize('NFC');

/** 쿼리 확인. 틀리면 { error }, 맞으면 { q, cursor, limit } */
export function parseQuery(search) {
    const params = new URLSearchParams(search ?? '');
    for (const key of new Set(params.keys())) {
        if (!['q', 'cursor', 'limit'].includes(key)) return { error: `property ${key} should not exist` };
        if (params.getAll(key).length > 1) return { error: `${key}는 한 번만 보낼 수 있습니다.` };
    }
    const q = normalizeQuery(params.get('q'));
    if (Array.from(q).length > MAX_QUERY) return { error: EXPLORE_MSG.query };
    let limit = EXPLORE_LIMIT;
    const rawLimit = params.get('limit');
    if (rawLimit !== null && rawLimit !== '') {
        if (!/^\d{1,3}$/.test(rawLimit)) return { error: EXPLORE_MSG.limit };
        limit = Number(rawLimit);
        if (limit < 1 || limit > MAX_LIMIT) return { error: EXPLORE_MSG.limit };
    }
    let cursor = null;
    const rawCursor = params.get('cursor');
    if (rawCursor !== null && rawCursor !== '') {
        cursor = decodeCursor(rawCursor);
        if (!cursor) return { error: EXPLORE_MSG.cursor };
    }
    return { q, cursor, limit };
}

/** 제목·태그 일부 일치. q는 다듬은 값 */
export function matches(row, q) {
    const tagOnly = q.startsWith('#');
    const word = (tagOnly ? q.slice(1) : q).trim().toLowerCase();
    if (!word) return true;
    const has = (text) => String(text).normalize('NFC').toLowerCase().includes(word);
    return (row.tags ?? []).some(has) || (!tagOnly && has(row.title));
}

/** 응답 항목: createdAt은 빼고 설명은 앞 300자 */
function itemOf(row) {
    const item = { ...row };
    delete item.createdAt;
    if (typeof item.description === 'string') item.description = Array.from(item.description).slice(0, 300).join('');
    return item;
}

export function explorePage(rows, { q = '', cursor = null, limit = EXPLORE_LIMIT } = {}, overlap = 0) {
    const sorted = rows.filter((row) => matches(row, q)).sort(compareRows);
    let start = 0;
    if (cursor) {
        const at = { id: cursor.id, createdAt: cursor.time === null ? null : new Date(cursor.time).toISOString() };
        start = sorted.findIndex((row) => compareRows(row, at) > 0);
        if (start < 0) start = sorted.length;
        start = Math.max(0, start - overlap);
    }
    const page = sorted.slice(start, start + limit);
    const last = page[page.length - 1];
    const more = start + limit < sorted.length;
    return { items: page.map(itemOf), nextCursor: more && last ? encodeCursor({ time: timeOf(last), id: last.id }) : null };
}

/** 만들기·수정 본문의 exploreVisible 확인. 틀리면 문구, 맞으면 null. hasPassword는 바뀐 뒤 비밀번호가 있는지 */
export function checkExploreVisible(body, { on, hasPassword }) {
    if (!body || typeof body !== 'object' || !('exploreVisible' in body)) return null;
    if (!on) return 'property exploreVisible should not exist';
    if (typeof body.exploreVisible !== 'boolean') return 'exploreVisible must be a boolean value';
    return body.exploreVisible && hasPassword ? EXPLORE_MSG.password : null;
}
