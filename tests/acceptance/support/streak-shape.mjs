// 이슈 #203(개편 3차 3-11) 연속 학습·복구·배지의 백엔드 요청·응답 모양(팀장 전달 2026-12-23).
// 가짜 백엔드(fake-servers.mjs)와 인수 테스트가 함께 쓴다. 백엔드 필드 이름·값이 바뀌면 이 파일만 고친다.
//
// - GET /users/me/streak → { state: 'ACTIVE'|'RECOVERABLE'|'NONE', days, recoverableUntil?(RECOVERABLE만, UTC ISO, 오늘 23:59:59 KST), recoveryCost: 10 }
// - POST /users/me/streak/recovery(본문 없음) → 200 { applied, state, days, balance }
//     409 { message: '지금은 복구할 수 없어요.' }(RECOVERABLE이 아님) / 409 { message: '코인이 부족해요.' }(잔액 10 미만)
// - GET /users/me/badges → { badges: [{ code, name, condition, earned, awardedAt?, pinned } × 10(고정 순서)], pinnedBadge: code|null, earnedCount }
// - PUT /users/me/badges/pinned { code: string|null } → 200 같은 모양 / 400 { message: '아직 얻지 않은 배지예요.' }
// - 스터디 멤버 목록 항목의 pinnedBadge: { code, name } | null (테스트가 멤버 응답에 직접 넣는다)
// - 코인 내역 reason 'STREAK_RECOVERY'(연속 학습 복구) −10

export const STREAK_PATHS = {
    streak: '/users/me/streak',
    recovery: '/users/me/streak/recovery',
    badges: '/users/me/badges',
    pinned: '/users/me/badges/pinned',
};
export const COST = 10;
export const MSG = {
    cannot: '지금은 복구할 수 없어요.',
    low: '코인이 부족해요.',
    notEarned: '아직 얻지 않은 배지예요.',
};
export const REASON = 'STREAK_RECOVERY';

/** 고정 순서 10종 */
export const BADGES = [
    { code: 'FIRST_STEP', name: '첫 발걸음', condition: '첫 문제 풀이 완료' },
    { code: 'KNOWLEDGE_SHARER', name: '지식 공유자', condition: '문제 첫 출제' },
    { code: 'PASSION_START', name: '열정의 시작', condition: '3일 연속 학습' },
    { code: 'MASTER_OF_PERSISTENCE', name: '지속의 마스터', condition: '30일 연속 학습' },
    { code: 'QUIZ_MASTER', name: '출제 장인', condition: '문제 10회 출제' },
    { code: 'SHARPSHOOTER', name: '정답 저격수', condition: '첫 시도 정답 10회' },
    { code: 'BEST_TUTOR', name: '베스트 튜터', condition: '추천 20개 받기' },
    { code: 'FEEDBACK_FAIRY', name: '피드백 요정', condition: '댓글 15개 작성' },
    { code: 'IMPREGNABLE', name: '난공불락', condition: '현상금 문제에서 정답자 0명 달성' },
    { code: 'POLYMATH', name: '만물박사', condition: '월간 출제 퀘스트 완료' },
];

const KST = 9 * 60 * 60 * 1000;
/** 오늘 23:59:59 KST를 UTC ISO로 */
export function todayEndIso(now = Date.now()) {
    const day = new Date(now + KST).toISOString().slice(0, 10);
    return new Date(`${day}T23:59:59+09:00`).toISOString();
}

/** GET /users/me/streak 응답. cur = { state, days, recoverableUntil? } */
export function streakBody(cur) {
    const state = cur?.state ?? 'NONE';
    return {
        state,
        days: cur?.days ?? 0,
        ...(state === 'RECOVERABLE' ? { recoverableUntil: cur.recoverableUntil ?? todayEndIso() } : {}),
        recoveryCost: COST,
    };
}

/**
 * 복구 실행. cur = { state, days, recoveredDays? }, balance = 잔액(없으면 0으로 본다).
 * 반환: { status, body, next?(바뀐 streak), balance?(바뀐 잔액) }
 */
export function recover(cur, balance) {
    if (cur?.state !== 'RECOVERABLE') return { status: 409, body: { statusCode: 409, message: MSG.cannot, error: 'Conflict' } };
    if ((balance ?? 0) < COST) return { status: 409, body: { statusCode: 409, message: MSG.low, error: 'Conflict' } };
    const days = cur.recoveredDays ?? cur.days + 1;
    const next = { state: 'ACTIVE', days };
    const left = balance - COST;
    return { status: 200, body: { applied: true, state: 'ACTIVE', days, balance: left }, next, balance: left };
}

/**
 * GET /users/me/badges 응답. cur = { earned: { [code]: awardedAt ISO }, pinned: code|null }
 */
export function badgesBody(cur) {
    const earned = cur?.earned ?? {};
    const pinned = cur?.pinned ?? null;
    const badges = BADGES.map((b) => ({
        code: b.code,
        name: b.name,
        condition: b.condition,
        earned: b.code in earned,
        ...(b.code in earned ? { awardedAt: earned[b.code] } : {}),
        pinned: b.code === pinned,
    }));
    return { badges, pinnedBadge: pinned, earnedCount: badges.filter((b) => b.earned).length };
}

/** PUT /users/me/badges/pinned. 반환: { status, body, pinned? } */
export function pin(cur, body) {
    const code = body && typeof body === 'object' && 'code' in body ? body.code : undefined;
    if (code === null) return { status: 200, pinned: null, body: badgesBody({ ...cur, pinned: null }) };
    if (typeof code !== 'string' || !BADGES.some((b) => b.code === code) || !(code in (cur?.earned ?? {}))) {
        return { status: 400, body: { statusCode: 400, message: MSG.notEarned, error: 'Bad Request' } };
    }
    return { status: 200, pinned: code, body: badgesBody({ ...cur, pinned: code }) };
}
