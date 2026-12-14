// 이슈 #178(3-5) 마감 후 풀기(2코인)·힌트(힌트마다 1코인, 최대 3개)의 백엔드 요청·응답 모양.
// 근거: deeps-server#52 "API" 절과 팀장이 전한 최종 모양(2026-12-14, 백엔드 구현 완료). 모양이 바뀌면 이 파일만 고친다.
// 가짜 백엔드(fake-servers.mjs)와 인수 테스트가 함께 쓴다.
//
// 가짜 상태(fake-servers.mjs, lateHints를 켰을 때만 쓴다)
// - hints: { [deepsId]: [{ id, versions: string[] }] }  versions[마지막]이 최신 글, 판 번호 = 1부터의 위치
// - hintPurchases: { [hintId]: { [userId]: 산 판 번호(1부터) } }
// - lateChoices: { [deepsId]: { [userId]: 'SOLVE' | 'VIEW_ANSWER' } }
// - 잔액은 user.coinBalance, 거래는 coinTransactions(3-4 coin-shape와 같은 줄)에 더한다.

export const CHOICE = { NONE: 'NONE', SOLVE: 'SOLVE', VIEW_ANSWER: 'VIEW_ANSWER' };
export const COST = { SOLVE: 2, HINT: 1 };
export const REASON = { LATE_SOLVE: 'LATE_SOLVE', HINT_OPEN: 'HINT_OPEN' };
export const HINT_MAX = 3;
export const HINT_MAX_LENGTH = 1000;

export const MSG = {
    insufficient: '코인이 부족해요.',
    alreadyChosen: '이미 선택한 문제입니다.',
    alreadyAnswered: '이미 답변을 제출한 문제입니다.',
    ownQuiz: '내가 출제한 문제에는 답변할 수 없습니다.',
    beforeReveal: '마감 뒤에 선택할 수 있습니다.',
    noDeeps: '존재하지 않는 딥스입니다.',
    noHint: '존재하지 않는 힌트입니다.',
    listForbidden: '마감된 문제는 풀기 또는 정답 보기를 고른 뒤 볼 수 있습니다.',
    submitNoChoice: '마감된 문제는 2코인으로 문제 풀기를 고른 뒤 제출할 수 있습니다.',
    submitViewed: '정답을 본 문제는 풀 수 없습니다.',
    deleteBought: '풀이자가 구매한 힌트는 삭제할 수 없습니다.',
    emptyBought: '구매한 힌트는 비울 수 없습니다.',
    notMember: '스터디 멤버만 이용할 수 있습니다.',
    tooMany: '힌트는 3개까지 넣을 수 있습니다.',
    empty: '힌트 내용을 입력해야 합니다.',
    tooLong: '힌트는 1000자 이하로 입력해야 합니다.',
    foreign: '이 문제의 힌트가 아닙니다.',
    duplicate: '같은 힌트를 두 번 보낼 수 없습니다.',
    reorder: '기존 힌트의 순서는 바꿀 수 없습니다.',
};

/** 백엔드 경로 */
export const latePaths = {
    choice: (s, q) => `/studies/${s}/deeps/${q}/late-choice`,
    open: (s, q, h) => `/studies/${s}/deeps/${q}/hints/${h}/open`,
};
export const LATE_CHOICE_RE = /^\/studies\/([^/]+)\/deeps\/([^/]+)\/late-choice$/;
export const HINT_OPEN_RE = /^\/studies\/([^/]+)\/deeps\/([^/]+)\/hints\/([^/]+)\/open$/;

/** 테스트용: 힌트 원본. versions가 문자열이면 판 하나 */
export const fakeHint = (id, ...versions) => ({ id, versions });

const latest = (h) => h.versions[h.versions.length - 1];

/**
 * 상세 hints 항목 하나
 * @param {{ id: string, versions: string[] }} h
 * @param {number} index 0부터
 * @param {{ userId: string, isCreator: boolean, revealed: boolean, purchases: Record<string, Record<string, number>> }} who
 */
export function hintItem(h, index, { userId, isCreator, revealed, purchases }) {
    const buyers = purchases[h.id] ?? {};
    const rev = isCreator ? undefined : buyers[userId];
    const purchased = rev !== undefined;
    const modified = purchased && rev < h.versions.length;
    const item = {
        id: h.id,
        number: index + 1,
        content: isCreator || revealed || purchased ? latest(h) : null,
        purchased,
        modified,
        purchasedContent: modified ? h.versions[rev - 1] : null,
    };
    if (isCreator) item.hasBuyers = Object.keys(buyers).length > 0;
    return item;
}

export const hintItems = (list, who) => (list ?? []).map((h, i) => hintItem(h, i, who));

/** 옛 hint 필드: 힌트 1번의 content와 같은 규칙 */
export const legacyHint = (items) => (items.length ? items[0].content : null);

/** 공개 시점 뒤 열람 자격: 출제자, 답변을 낸 사람, 정답 보기를 고른 사람 */
export const entitled = ({ isCreator, answered, choice }) => isCreator || answered || choice === CHOICE.VIEW_ANSWER;

/** 상세 lateChoice */
export function lateChoiceOf({ isCreator, revealed, answered, choice }) {
    if (isCreator || !revealed || answered) return null;
    return choice ?? CHOICE.NONE;
}

/** 출제 본문의 힌트 글 목록(hints가 없으면 hint를 1번으로). 틀리면 { error } */
export function createHints(body) {
    let list;
    if (body.hints !== undefined && body.hints !== null) {
        if (!Array.isArray(body.hints) || body.hints.some((t) => typeof t !== 'string')) return { error: 'fake: hints는 문자열 배열입니다.' };
        list = body.hints.map((t) => t.trim());
    } else if (typeof body.hint === 'string') {
        list = body.hint.trim() ? [body.hint.trim()] : [];
    } else {
        list = [];
    }
    if (list.length > HINT_MAX) return { error: MSG.tooMany };
    if (list.some((t) => t.length < 1)) return { error: MSG.empty };
    if (list.some((t) => t.length > HINT_MAX_LENGTH)) return { error: MSG.tooLong };
    return { list };
}

/**
 * 수정 본문의 힌트를 반영한다. hints가 없으면(옛 요청은 hint를 1번에 대한 요청으로) 그대로, 틀리면 { status, message }.
 * hints: {id?: string|null, content}[]. id 없는 새 힌트는 맨 뒤에 붙는다.
 * @param {{ id: string, versions: string[] }[]} existing
 * @param {Record<string, Record<string, number>>} purchases
 * @param {() => string} newId
 */
export function updateHints(existing, body, purchases, newId) {
    const bought = (h) => Object.keys(purchases[h.id] ?? {}).length > 0;
    let items;
    if (body.hints !== undefined && body.hints !== null) {
        if (!Array.isArray(body.hints)) return { status: 400, message: 'fake: hints는 배열입니다.' };
        items = body.hints.map((i) => ({ id: i?.id ?? null, content: i?.content }));
    } else if (typeof body.hint === 'string') {
        const first = existing[0];
        const rest = existing.slice(1).map((h) => ({ id: h.id, content: latest(h) }));
        items = body.hint.trim() ? [{ id: first ? first.id : null, content: body.hint }, ...rest] : rest;
    } else {
        return { next: existing };
    }
    const bad = (message, status = 400) => ({ status, message });
    if (items.length > HINT_MAX) return bad(MSG.tooMany);
    const known = existing.map((h) => h.id);
    const ids = items.filter((i) => i.id !== null).map((i) => i.id);
    if (ids.some((id) => !known.includes(id))) return bad(MSG.foreign);
    if (new Set(ids).size !== ids.length) return bad(MSG.duplicate);
    if (known.filter((id) => ids.includes(id)).join(',') !== ids.join(',')) return bad(MSG.reorder);
    for (const i of items) {
        const text = typeof i.content === 'string' ? i.content.trim() : '';
        const old = i.id !== null ? existing.find((h) => h.id === i.id) : null;
        if (!text) return bad(old && bought(old) ? MSG.emptyBought : MSG.empty);
        if (text.length > HINT_MAX_LENGTH) return bad(MSG.tooLong);
    }
    for (const h of existing) if (!ids.includes(h.id) && bought(h)) return bad(MSG.deleteBought, 409);
    const kept = items
        .filter((i) => i.id !== null)
        .map((i) => {
            const old = existing.find((h) => h.id === i.id);
            const text = i.content.trim();
            return latest(old) === text ? old : { id: old.id, versions: [...old.versions, text] };
        });
    const added = items.filter((i) => i.id === null).map((i) => ({ id: newId(), versions: [i.content.trim()] }));
    return { next: [...kept, ...added] };
}

/** 차감: 잔액과 거래 줄을 바꾼 값을 돌려준다(입력은 바꾸지 않음). 모자라면 null */
export function charge({ balance, transactions }, amount, reason, now = Date.now()) {
    if (balance < amount) return null;
    const after = balance - amount;
    const tx = [...transactions, { id: `tx-${transactions.length + 1}`, amount: -amount, balanceAfter: after, reason, createdAt: new Date(now).toISOString(), seq: transactions.length + 1 }];
    return { balance: after, transactions: tx };
}
