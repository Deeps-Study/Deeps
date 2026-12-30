// 이슈 #224 의견 보내기·관리자 의견함의 가짜 응답 모양. 경로·규칙을 여기 한 곳에만 둔다.
//
// - POST /feedback { kind: 'BUG'|'SUGGESTION'|'OTHER', content, pagePath? } → 201 { id, createdAt }
//   내용은 앞뒤 공백을 빼고 1~2000자(코드 포인트). 모르는 칸·종류는 400. 경로는 쿼리·해시를 자르고, "/"로 시작하지 않으면 null.
//   도배 방지(30초 1건·24시간 20건)는 흉내 내지 않는다. 429는 state.errors['POST /feedback']로 준다.
// - GET /admin/feedback?cursor&limit(1~50, 기본 20)&checked(true|false)
//   → { items: [{ id, kind, content, pagePath, createdAt, checkedAt, author: { nickname } | null }], nextCursor, uncheckedCount, totalCount }
//   최신순(같은 시각은 id 오름차순). 두 개수는 거르기와 관계없는 전체 기준. 이메일·사용자 id는 없다.
// - PATCH /admin/feedback/:id { checked: boolean } → { id, checkedAt, uncheckedCount }. 이미 켠 것을 다시 켜면 처음 시각 그대로. 없는 id는 404.
// - 관리자(state.user.isAdmin === true)가 아니면 관리자 경로 둘은 없는 주소와 같은 404(쿼리·본문 검사보다 먼저).
//
// 상태(fake-servers.mjs initialState)
// - feedbackApi: 켜면 위 세 경로를 흉내 낸다. 끄면(기본) 그 API가 없는 옛 백엔드처럼 셋 다 Nest 기본 404.
// - feedback: 의견 행(응답 항목과 같은 모양, 순서 무관). 새 의견은 여기에 더해진다.
// - isAdmin은 user에 넣은 값이 GET /users/me에 그대로 나간다. 넣지 않은 기존 테스트의 사용자는 칸이 없다(관리자 아님).

export const FEEDBACK_PATH = '/feedback';
export const ADMIN_FEEDBACK_PATH = '/admin/feedback';
export const FEEDBACK_ITEM_RE = /^\/admin\/feedback\/([^/]+)$/;
export const FEEDBACK_KINDS = ['BUG', 'SUGGESTION', 'OTHER'];
export const FEEDBACK_LIMIT = 20;
const MAX_LIMIT = 50;
const MAX_CONTENT = 2000;
const MAX_PATH = 500;

export const FEEDBACK_MSG = {
    empty: '내용을 입력해 주세요.',
    tooLong: `${MAX_CONTENT}자까지 쓸 수 있어요.`,
    tooOften: '의견을 너무 자주 보냈어요. 잠시 후 다시 보내 주세요.',
    notFound: '의견을 찾을 수 없어요.',
    limit: `limit은 1부터 ${MAX_LIMIT}까지의 정수여야 합니다.`,
    cursor: 'cursor 형식이 올바르지 않습니다.',
};

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

export const encodeCursor = (item) => Buffer.from(`${Date.parse(item.createdAt)}:${item.id}`, 'utf8').toString('base64url');
function decodeCursor(value) {
    if (!/^[A-Za-z0-9_-]+$/.test(value)) return null;
    const m = /^(\d{1,15}):(.+)$/.exec(Buffer.from(value, 'base64url').toString('utf8'));
    if (!m || !UUID.test(m[2])) return null;
    const cursor = { createdAt: new Date(Number(m[1])).toISOString(), id: m[2] };
    return encodeCursor(cursor) === value ? cursor : null;
}

/** 최신순, 같은 시각은 id 오름차순 */
export const compareFeedback = (a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt) || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0);

/** 쿼리 확인. 틀리면 { error }, 맞으면 { cursor, limit, checked } */
export function parseQuery(search) {
    const q = new URLSearchParams(search ?? '');
    for (const key of new Set(q.keys())) {
        if (!['cursor', 'limit', 'checked'].includes(key)) return { error: `property ${key} should not exist` };
    }
    const checked = q.get('checked');
    if (checked !== null && checked !== 'true' && checked !== 'false') return { error: 'checked must be one of the following values: true, false' };
    let limit = FEEDBACK_LIMIT;
    if (q.get('limit')) {
        limit = /^\d{1,3}$/.test(q.get('limit')) ? Number(q.get('limit')) : 0;
        if (limit < 1 || limit > MAX_LIMIT) return { error: FEEDBACK_MSG.limit };
    }
    let cursor = null;
    if (q.get('cursor')) {
        cursor = decodeCursor(q.get('cursor'));
        if (!cursor) return { error: FEEDBACK_MSG.cursor };
    }
    return { cursor, limit, checked };
}

export const uncheckedCount = (rows) => rows.filter((r) => !r.checkedAt).length;

export function feedbackPage(rows, { cursor = null, limit = FEEDBACK_LIMIT, checked = null } = {}) {
    const rest = rows
        .filter((r) => checked === null || Boolean(r.checkedAt) === (checked === 'true'))
        .sort(compareFeedback)
        .filter((r) => !cursor || compareFeedback(r, cursor) > 0);
    const items = rest.slice(0, limit);
    return {
        items,
        nextCursor: rest.length > limit ? encodeCursor(items[items.length - 1]) : null,
        uncheckedCount: uncheckedCount(rows),
        totalCount: rows.length,
    };
}

function normalizePath(value) {
    if (typeof value !== 'string') return null;
    const path = value.split(/[?#]/, 1)[0];
    if (!path.startsWith('/') || path.startsWith('//') || path.includes('\\') || Array.from(path).length > MAX_PATH) return null;
    return path;
}

/** 보내기 본문 확인. 틀리면 { error }, 맞으면 { row } */
export function createFeedback(body, { id, now, nickname }) {
    if (!body || typeof body !== 'object') return { error: 'fake: 본문이 없습니다.' };
    const extra = Object.keys(body).find((k) => !['kind', 'content', 'pagePath'].includes(k));
    if (extra) return { error: `property ${extra} should not exist` };
    if (!FEEDBACK_KINDS.includes(body.kind)) return { error: `kind must be one of the following values: ${FEEDBACK_KINDS.join(', ')}` };
    if (typeof body.content !== 'string') return { error: 'content must be a string' };
    if (body.pagePath !== undefined && body.pagePath !== null && typeof body.pagePath !== 'string') return { error: 'pagePath must be a string' };
    const content = body.content.trim();
    if (!content) return { error: FEEDBACK_MSG.empty };
    if (Array.from(content).length > MAX_CONTENT) return { error: FEEDBACK_MSG.tooLong };
    return { row: { id, kind: body.kind, content, pagePath: normalizePath(body.pagePath), createdAt: now, checkedAt: null, author: { nickname } } };
}
