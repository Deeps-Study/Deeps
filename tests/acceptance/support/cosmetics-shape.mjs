// 이슈 #206(개편 3차 3-12a) 닉네임 컬러의 백엔드 요청·응답 모양(백엔드 3-12 구현 완료, 팀장 전달 2026-12-23).
// 가짜 백엔드(fake-servers.mjs)와 인수 테스트가 함께 쓴다. 백엔드 필드 이름·값이 바뀌면 이 파일만 고친다.
//
// - GET /users/me/cosmetics → { nicknameColor: { selected: 코드|null, price: 1, owned: [코드] }, theme: { selected: 코드, price: 5, owned: [코드] } }
//     owned는 보유한 코드(순서는 목록 순서), 테마 owned에는 MINT_TERMINAL이 항상 있다.
// - PUT /users/me/cosmetics/nickname-color { code: 코드|null } → 200 { kind, code }. 안 가진 색 403, 모르는 코드 400. null은 색 없음.
// - PUT /users/me/cosmetics/theme { code } → 200 { kind, code }(3-12b)
// - POST /users/me/cosmetics/purchase { kind: 'NICKNAME_COLOR'|'THEME', code } → 200 { applied, charged, balance, kind, code }
//     이미 가졌으면 charged: false(차감 없이 적용). 잔액 부족 409 { message: '코인이 부족해요.' }. 모르는 kind·code 400.
// - GET /users/me에는 nicknameColor(코드|null)·serviceTheme이 더해진다(가짜는 state.user의 값을 그대로 준다).
// - 다른 사람 닉네임이 나가는 응답(멤버 목록·문제 목록/상세 출제자·멤버 답변 author·댓글 author)의 nicknameColor(코드|null)는
//   테스트가 응답 데이터에 직접 넣는다(가짜는 답변·댓글 author의 값을 그대로 내보낸다).
// - 코인 내역 reason 'NICKNAME_COLOR_PURCHASE'(닉네임 컬러 구매) −1, 'THEME_PURCHASE' −5.

export const COSMETIC_PATHS = {
    list: '/users/me/cosmetics',
    color: '/users/me/cosmetics/nickname-color',
    theme: '/users/me/cosmetics/theme',
    purchase: '/users/me/cosmetics/purchase',
};
export const COLOR_PRICE = 1;
export const THEME_PRICE = 5;
export const MSG = { low: '코인이 부족해요.', notOwned: '보유하지 않은 항목이에요.', badCode: '알 수 없는 코드예요.' };
export const REASON = { COLOR: 'NICKNAME_COLOR_PURCHASE', THEME: 'THEME_PURCHASE' };

/**
 * 닉네임 컬러 10종(docs/redesign3-plan.md 6-1 순서·값). swatch는 모달 견본·이름 그대로의 값,
 * ink는 designer가 정한 글자용 진한 값(docs/stage3-12-designer-answers.md 3절). 흰 바탕 대비 4.5 이상.
 */
export const COLORS = [
    { code: 'CRIMSON_PINK', name: '크림슨 핑크', swatch: '#FB7185', ink: '#9F1239' },
    { code: 'TANGERINE_ORANGE', name: '탠저린 오렌지', swatch: '#FB923C', ink: '#C2410C' },
    { code: 'SUNSHINE_YELLOW', name: '선샤인 옐로', swatch: '#FACC15', ink: '#854D0E' },
    { code: 'LIME_GREEN', name: '라임 그린', swatch: '#84CC16', ink: '#3F6212' },
    { code: 'BRIGHT_EMERALD', name: '브라이트 에메랄드', swatch: '#34D399', ink: '#047857' },
    { code: 'CLEAR_SKY', name: '클리어 스카이', swatch: '#38BDF8', ink: '#0369A1' },
    { code: 'SOFT_INDIGO', name: '소프트 인디고', swatch: '#818CF8', ink: '#4338CA' },
    { code: 'LIGHT_VIOLET', name: '라이트 바이올렛', swatch: '#A78BFA', ink: '#6D28D9' },
    { code: 'CANDY_PINK', name: '캔디 핑크', swatch: '#F472B6', ink: '#BE185D' },
    { code: 'MINT_CYAN', name: '민트 시안', swatch: '#2DD4BF', ink: '#0F766E' },
];
/** 테마 8종(백엔드 THEME_CODES 순서 = 보유 목록 순서). #215(3-12f)에서 ROSE_GARDEN·FOREST_MOCHA 추가(deeps-server#81·#82). 화면의 칸 순서는 이것과 다르다. */
export const THEMES = ['MINT_TERMINAL', 'SKY_BREEZE', 'MIDNIGHT_CODER', 'LAVENDER_STUDY', 'PEACH_BLOSSOM', 'CYBER_YELLOW', 'ROSE_GARDEN', 'FOREST_MOCHA'];
const KINDS = { NICKNAME_COLOR: { codes: COLORS.map((c) => c.code), price: COLOR_PRICE, reason: REASON.COLOR }, THEME: { codes: THEMES, price: THEME_PRICE, reason: REASON.THEME } };

const nest = (status, message) => ({ status, body: { statusCode: status, message, error: 'Error' } });

/** 가짜 state.cosmetics 기본값: 아무것도 안 샀다 */
export const emptyCosmetics = () => ({ color: { selected: null, owned: [] }, theme: { selected: 'MINT_TERMINAL', owned: ['MINT_TERMINAL'] } });

/** 응답에 넣을 보유 목록(목록 순서) */
const ownedOf = (codes, owned) => codes.filter((c) => owned.includes(c));

/** GET /users/me/cosmetics 응답 */
export function cosmeticsBody(cur) {
    const c = cur ?? emptyCosmetics();
    return {
        nicknameColor: { selected: c.color.selected, price: COLOR_PRICE, owned: ownedOf(KINDS.NICKNAME_COLOR.codes, c.color.owned) },
        theme: { selected: c.theme.selected, price: THEME_PRICE, owned: ownedOf(THEMES, c.theme.owned) },
    };
}

/** PUT …/nickname-color, PUT …/theme. 반환: { status, body, next? } */
export function apply(cur, kind, body) {
    const c = cur ?? emptyCosmetics();
    const key = kind === 'NICKNAME_COLOR' ? 'color' : 'theme';
    const code = body && typeof body === 'object' && 'code' in body ? body.code : undefined;
    if (code === null && kind === 'NICKNAME_COLOR') return { status: 200, body: { kind, code: null }, next: { ...c, color: { ...c.color, selected: null } } };
    if (typeof code !== 'string' || !KINDS[kind].codes.includes(code)) return nest(400, MSG.badCode);
    if (!c[key].owned.includes(code)) return nest(403, MSG.notOwned);
    return { status: 200, body: { kind, code }, next: { ...c, [key]: { ...c[key], selected: code } } };
}

/** POST …/purchase. balance는 지금 잔액(없으면 0). 반환: { status, body, next?, balance?, charged? } */
export function purchase(cur, balance, body) {
    const c = cur ?? emptyCosmetics();
    const kind = body && typeof body === 'object' ? body.kind : undefined;
    const code = body && typeof body === 'object' ? body.code : undefined;
    if (!(kind in KINDS) || typeof code !== 'string' || !KINDS[kind].codes.includes(code)) return nest(400, MSG.badCode);
    const key = kind === 'NICKNAME_COLOR' ? 'color' : 'theme';
    const owned = c[key].owned.includes(code);
    const have = balance ?? 0;
    if (!owned && have < KINDS[kind].price) return nest(409, MSG.low);
    const left = owned ? have : have - KINDS[kind].price;
    const next = { ...c, [key]: { selected: code, owned: owned ? c[key].owned : [...c[key].owned, code] } };
    return {
        status: 200,
        body: { applied: true, charged: !owned, balance: left, kind, code },
        next,
        balance: left,
        charged: !owned,
        reason: KINDS[kind].reason,
        price: KINDS[kind].price,
    };
}
