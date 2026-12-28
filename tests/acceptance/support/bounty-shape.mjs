// 이슈 #217(개편 3차 3-13) 코인 현상금의 백엔드 요청·응답 모양(백엔드 deeps-server#83, 팀장 전달 2026-12-28).
// 가짜 백엔드(fake-servers.mjs)와 인수 테스트가 함께 쓴다. 백엔드 필드 이름·값이 바뀌면 이 파일만 고친다.
//
// - 출제 POST /studies/:s/deeps: 선택 칸 bounty: { difficulty: 1~5 }. 객관식·O/X가 아니면 400, difficulty가 1~5 정수가 아니면 400.
//   베팅 = 2 × 난이도. 출제 보상 전 잔액이 베팅보다 적으면 409 "코인이 부족해요."(아무것도 남지 않음).
//   응답에 bounty: { difficulty, prize }, coinReward.balance는 베팅까지 반영한 최종 잔액.
// - 수정 PATCH: 본문의 bounty는 400, 현상금 문제를 주관식·코드로 바꾸면 400(객관식↔O/X는 됨).
// - 참여 POST /studies/:s/deeps/:q/bounty/join(본문 없음) → 200 { joined: true, charged: 1 | 0, balance, participantCount }
//   출제자·마감 뒤 403, 출제자 탈퇴 403 "출제자가 없는 문제라 참여할 수 없어요.", 현상금 아님 404, 잔액 0 409 "코인이 부족해요.".
// - 답변 제출: 현상금 문제에서 마감 전 참여 기록이 없으면 403 "현상금 문제는 참여한 뒤 답변할 수 있어요.".
// - 문제 상세 bounty: { difficulty, prize, participantCount, joined, settled, winnerCount, myPrize, refunded } | null
//   (정산 전 winnerCount·myPrize·refunded는 null). 목록 행 bounty: { difficulty, prize, participantCount } | null.
// - 코인 내역 reason: BOUNTY_BET(−) / BOUNTY_ENTRY(−1) / BOUNTY_ENTRY_INCOME(+1) / BOUNTY_PRIZE(+) / BOUNTY_REFUND(+).
//
// 가짜는 한 사람(state.user) 기준이다. 상세에 저장한 bounty가 곧 "나" 기준 응답이다(테스트가 상세 응답 모양 그대로 넣는다).

export const BOUNTY_JOIN_RE = /^\/studies\/([^/]+)\/deeps\/([^/]+)\/bounty\/join$/;
export const joinPath = (studyId, deepsId) => `/studies/${studyId}/deeps/${deepsId}/bounty/join`;
export const BET = [2, 4, 6, 8, 10];
export const betOf = (difficulty) => BET[difficulty - 1];
export const ENTRY_FEE = 1;
export const MSG = {
    low: '코인이 부족해요.',
    needJoin: '현상금 문제는 참여한 뒤 답변할 수 있어요.',
    noCreator: '출제자가 없는 문제라 참여할 수 없어요.',
    ownQuiz: '출제자는 참여할 수 없어요.',
    closed: '마감된 문제에는 참여할 수 없어요.',
    notBounty: '현상금 문제가 아니에요.',
    typeOnly: 'fake: 현상금은 객관식·O/X 문제에서만 걸 수 있습니다.',
    difficulty: 'fake: difficulty는 1~5 정수여야 합니다.',
    patch: 'fake: property bounty should not exist',
    patchType: 'fake: 현상금 문제는 객관식·O/X로만 바꿀 수 있습니다.',
};
export const REASON = {
    BET: 'BOUNTY_BET',
    ENTRY: 'BOUNTY_ENTRY',
    ENTRY_INCOME: 'BOUNTY_ENTRY_INCOME',
    PRIZE: 'BOUNTY_PRIZE',
    REFUND: 'BOUNTY_REFUND',
};
/** 화면 라벨(이슈 #217) */
export const REASON_LABEL = {
    BOUNTY_BET: '현상금 걸기',
    BOUNTY_ENTRY: '현상금 참여',
    BOUNTY_ENTRY_INCOME: '현상금 입장료',
    BOUNTY_PRIZE: '현상금 상금',
    BOUNTY_REFUND: '현상금 회수',
};
const AUTO_TYPES = ['MULTIPLE_CHOICE', 'OX'];

/**
 * 테스트용: 상세 응답의 bounty(나 기준).
 * @param {{ difficulty?: number, participantCount?: number, joined?: boolean, settled?: boolean, winnerCount?: number | null, myPrize?: number | null, refunded?: boolean | null, prize?: number }} [o]
 */
export function detailBounty({ difficulty = 3, participantCount = 2, joined = false, settled = false, winnerCount = null, myPrize = null, refunded = null, prize } = {}) {
    return {
        difficulty,
        prize: prize ?? betOf(difficulty),
        participantCount,
        joined,
        settled,
        winnerCount: settled ? winnerCount : null,
        myPrize: settled ? myPrize : null,
        refunded: settled ? refunded : null,
    };
}

/** 테스트용: 목록 행의 bounty */
export const listBounty = ({ difficulty = 3, participantCount = 2 } = {}) => ({ difficulty, prize: betOf(difficulty), participantCount });

/** 출제 본문의 bounty 검사. 없으면 { bounty: null }, 틀리면 { error }, 맞으면 { bounty: { difficulty } } */
export function checkCreateBounty(body) {
    if (!body || !Object.prototype.hasOwnProperty.call(body, 'bounty') || body.bounty === undefined) return { bounty: null };
    const b = body.bounty;
    const type = body.type ?? 'SUBJECTIVE';
    if (!AUTO_TYPES.includes(type)) return { error: MSG.typeOnly };
    if (!b || typeof b !== 'object' || Array.isArray(b)) return { error: MSG.difficulty };
    const extra = Object.keys(b).filter((k) => k !== 'difficulty');
    if (extra.length > 0) return { error: `fake: property bounty.${extra[0]} should not exist` };
    if (!Number.isInteger(b.difficulty) || b.difficulty < 1 || b.difficulty > 5) return { error: MSG.difficulty };
    return { bounty: { difficulty: b.difficulty } };
}

/** 수정 본문 검사(현상금 문제면 유형 제한). 틀리면 메시지, 맞으면 null */
export function checkPatchBounty(detail, body) {
    if (body && Object.prototype.hasOwnProperty.call(body, 'bounty')) return MSG.patch;
    if (detail?.bounty && body && body.type !== undefined && !AUTO_TYPES.includes(body.type)) return MSG.patchType;
    return null;
}

/**
 * 참여 처리. cur = { detail(저장된 상세), balance(내 잔액, 없으면 0), now }
 * 반환: { status, body, nextBounty?, balance?, charged? }
 */
export function join(cur) {
    const fail = (status, message) => ({ status, body: { statusCode: status, message, error: status === 409 ? 'Conflict' : status === 404 ? 'Not Found' : 'Forbidden' } });
    const { detail } = cur;
    const b = detail?.bounty;
    if (!b) return fail(404, MSG.notBounty);
    if (detail.isCreatedByMe) return fail(403, MSG.ownQuiz);
    if (Date.parse(detail.expiredAt) + 2_000 <= cur.now) return fail(403, MSG.closed);
    if (b.joined) return { status: 200, body: { joined: true, charged: 0, balance: cur.balance ?? 0, participantCount: b.participantCount }, nextBounty: b, balance: cur.balance ?? 0, charged: 0 };
    if ((cur.balance ?? 0) < ENTRY_FEE) return fail(409, MSG.low);
    const balance = (cur.balance ?? 0) - ENTRY_FEE;
    const nextBounty = { ...b, joined: true, participantCount: b.participantCount + 1 };
    return { status: 200, body: { joined: true, charged: ENTRY_FEE, balance, participantCount: nextBounty.participantCount }, nextBounty, balance, charged: ENTRY_FEE };
}
