// 이슈 #176(3-4) 코인·월간 퀘스트의 백엔드 요청·응답 모양(deeps-server#50 구현, 팀장 전달 2026-12-14).
// 가짜 백엔드(fake-servers.mjs)와 인수 테스트가 함께 쓴다. 백엔드 필드 이름·값이 바뀌면 이 파일만 고친다.
//
// - GET /users/me: 기존 필드 + coinBalance(number). 가짜는 state.user.coinBalance를 그대로 준다(없으면 필드 없음).
// - POST 출제 응답 { id, title, expiredAt, coinReward }, POST 답변 응답 { answerId, content, createdAt, coinReward }.
//   coinReward = { amount, balance, quests: [{ type: 'CREATE'|'SOLVE', level: 1|3|5, amount }] }
//   예: 이번 달 첫 출제 { amount: 2, balance: 2, quests: [{ type: 'CREATE', level: 1, amount: 1 }] }. PATCH 응답은 그대로(보상 없음).
// - GET /users/me/quests: { month: 'YYYY-MM', resetsAt: UTC ISO, levels: [{count,amount}×3], create: {count, rewardedLevels}, solve: {...} }
// - GET /users/me/coin-transactions?cursor=&limit=: { items: [{ id, amount, balanceAfter, reason, createdAt }], nextCursor }
//   reason ∈ DEEPS_CREATED | ANSWER_SUBMITTED | QUEST_CREATE | QUEST_SOLVE, 새것부터, 기본 20개.
// - 퀘스트 진행 수 = 이번 달(KST) 출제·답변 보상 거래 수(PM 결정 2026-12-14 1). 매월 1일 00:00 KST에 0부터.
// - 출제자가 자기 문제에 답변하면 403 "내가 출제한 문제에는 답변할 수 없습니다."(PM 결정 2026-12-14 2).

export const COIN_PATHS = { quests: '/users/me/quests', transactions: '/users/me/coin-transactions' };
export const REASON = {
    DEEPS_CREATED: 'DEEPS_CREATED',
    ANSWER_SUBMITTED: 'ANSWER_SUBMITTED',
    QUEST_CREATE: 'QUEST_CREATE',
    QUEST_SOLVE: 'QUEST_SOLVE',
};
export const LEVELS = [
    { count: 1, amount: 1 },
    { count: 3, amount: 3 },
    { count: 5, amount: 5 },
];
export const OWN_ANSWER_MESSAGE = '내가 출제한 문제에는 답변할 수 없습니다.';
export const TX_DEFAULT_LIMIT = 20;

const KST = 9 * 60 * 60 * 1000;
/** KST 기준 'YYYY-MM' */
export const monthOf = (ms) => new Date(ms + KST).toISOString().slice(0, 7);
/** 다음 달 1일 00:00 KST를 UTC ISO로 */
export function resetsAtOf(ms) {
    const d = new Date(ms + KST);
    const next = Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 1) - KST;
    return new Date(next).toISOString();
}

/**
 * 퀘스트 상태(가짜 state.quests). month가 null이면 지금 달로 본다.
 * @param {{ create?: number, solve?: number, month?: string | null }} [counts]
 */
export function questState({ create = 0, solve = 0, month = null } = {}) {
    const reached = (n) => LEVELS.filter((l) => n >= l.count).map((l) => l.count);
    return {
        month,
        create: { count: create, rewardedLevels: reached(create) },
        solve: { count: solve, rewardedLevels: reached(solve) },
    };
}

/** GET /users/me/quests 응답 */
export function questsBody(q, now = Date.now()) {
    const state = q ?? questState();
    return {
        month: state.month ?? monthOf(now),
        resetsAt: resetsAtOf(now),
        levels: LEVELS,
        create: { count: state.create.count, rewardedLevels: [...state.create.rewardedLevels] },
        solve: { count: state.solve.count, rewardedLevels: [...state.solve.rewardedLevels] },
    };
}

/**
 * 출제·첫 답변 보상(1코인)과 퀘스트 단계 보상을 준다. 바뀐 값을 돌려준다(입력은 바꾸지 않음).
 * @param {{ balance: number, quests: any, transactions: any[] }} cur
 * @param {'CREATE' | 'SOLVE'} kind
 */
export function grant(cur, kind, now = Date.now()) {
    const key = kind === 'CREATE' ? 'create' : 'solve';
    const base = cur.quests ?? questState();
    const sameMonth = !base.month || base.month === monthOf(now);
    const quests = sameMonth ? structuredClone(base) : questState();
    quests.month = monthOf(now);
    const tx = [...cur.transactions];
    let balance = cur.balance;
    const at = new Date(now).toISOString();
    const add = (amount, reason) => {
        balance += amount;
        tx.push({ id: `tx-${tx.length + 1}`, amount, balanceAfter: balance, reason, createdAt: at, seq: tx.length + 1 });
    };
    add(1, kind === 'CREATE' ? REASON.DEEPS_CREATED : REASON.ANSWER_SUBMITTED);
    quests[key].count += 1;
    const hit = LEVELS.find((l) => l.count === quests[key].count && !quests[key].rewardedLevels.includes(l.count));
    const questRewards = [];
    if (hit) {
        add(hit.amount, kind === 'CREATE' ? REASON.QUEST_CREATE : REASON.QUEST_SOLVE);
        quests[key].rewardedLevels.push(hit.count);
        questRewards.push({ type: kind, level: hit.count, amount: hit.amount });
    }
    return {
        balance,
        quests,
        transactions: tx,
        coinReward: { amount: 1 + questRewards.reduce((s, q) => s + q.amount, 0), balance, quests: questRewards },
    };
}

/** 내역 한 쪽: 새것부터(createdAt 내림차순, 같으면 나중에 넣은 것 먼저). cursor는 앞 쪽 마지막 id */
export function transactionsPage(list, cursor, limit = TX_DEFAULT_LIMIT) {
    const sorted = [...list].sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt) || (b.seq ?? 0) - (a.seq ?? 0));
    const start = cursor ? sorted.findIndex((t) => t.id === cursor) + 1 : 0;
    const n = Number.isInteger(limit) && limit > 0 ? limit : TX_DEFAULT_LIMIT;
    // seq는 가짜 안의 순서 값이라 뺀다. 그 밖의 필드(테스트가 일부러 넣은 대상 이름·제목 등, 완료 조건 22)는 그대로 둔다.
    const items = sorted.slice(start, start + n).map((t) => {
        const item = { ...t };
        delete item.seq;
        return item;
    });
    const more = start + n < sorted.length;
    return { items, nextCursor: more && items.length ? items[items.length - 1].id : null };
}
