// 이슈 #207(개편 3차 3-12b): 서비스 테마 타일·모달(6종, 5코인 구매·적용)·미리보기·모든 화면 적용·유지 인수 테스트(구현 전에 완료 조건만 보고 씀).
//
// 근거: 프론트 이슈 #207 완료 조건 B 1~15, docs/stage3-12-designer-answers.md(질문 1, 5~13, 14, 1절 타일 줄, 4절 모달·미리보기, 5절 토큰 표·대비·접근성, 6절),
// docs/stage3-12-design.md 2절·T10(localStorage + 첫 화면 전 스크립트, 허용 목록 밖 값 무시), 백엔드 3-12 계약(support/cosmetics-shape.mjs 한 곳).
//
// 가짜 백엔드: cosmeticsApi를 켜면 보유 읽기·적용·구매를 흉내 낸다(구매는 잔액 −5와 코인 내역 THEME_PURCHASE). 끄면 옛 백엔드(404)다.
// 색은 클래스 이름이 아니라 "그려진 색"으로 본다: 화면 안에 시험용 상자를 두고 background-color: var(--color-토큰)의 계산값을 읽는다(앱 CSS 변수).
// 그래서 테마를 html에 걸든 body에 걸든 body의 조상에만 있으면 통과한다. 모달 견본은 견본 요소 안에 상자를 둬서 그 요소가 받은 값을 본다.
//
// QA가 정한 해석(팀장 확인 필요):
// 1. 타일은 버튼이고 이름이 "서비스 테마"로 시작해 "변경하기"로 끝나고 가운데에 테마 영문 이름이 든다. 견본은 20px 원이고 배경이 대표색(견본 값, 대표색 ≠ 화면 primary)이다.
// 2. 모달은 role=dialog 이름 "서비스 테마", 안에 role=radiogroup "서비스 테마"와 radio 6개(6종 순서). 칸 견본은 32px 원, 상태 글은 "사용 중"·"보유 중"·"5코인 구매"다(Mint는 구매 상태 없음).
// 3. 하단 버튼 글은 "사용 중"(꺼짐)·"이 테마 적용하기"·"5코인으로 구매 및 적용"·"처리하는 중…", 꺼짐은 aria-disabled="true"다(disabled 아님).
//    미보유 칸을 고르면 "보유 코인에서 5코인이 차감되고, 환불되지 않아요." 줄. 성공은 모달 닫힘 + 토스트(role=status) "서비스 테마를 적용했어요." + 포커스는 타일로.
// 4. 미리보기(견본 v2, docs/stage3-12-preview-v2.md)는 모달 안의 aria-hidden="true" + data-theme 요소 하나다. 바깥은 inert가 아니고(탭이 눌려야 함) 두 패널이 각각 inert다.
//    그 앞에 sr-only 문장 "미리보기: {테마 이름} 테마의 문제·답변 화면 색이에요."가 aria-live="polite" 영역에 있다. 견본 아래에 도움말 "탭을 눌러 문제·답변 화면 모양을 볼 수 있어요."가 있다.
//    견본은 "문제"·"답변" 탭을 마우스로 눌러 바꾼다(요청·테마 변경 없음, 키보드로는 안 바뀜). 고른 칸 = 미리보기라 별도 미리보기 버튼은 없다. 채점 줄은 없다(팀장 결정).
//    견본의 새 완료 조건은 아래 "3-2. 미리보기 견본 v2" 묶음에 있다.
// 5. localStorage 키·값 모양은 정해지지 않았다(design T10은 "localStorage"만 정함). 그래서 서버 값 SKY_BREEZE로 한 번 열어 Sky가 든 항목을 찾아 그 키·모양을 쓴다.
//    "서버 값과 일치"는 그 항목의 글자(영문·숫자만 남겨 소문자로)에 테마 이름이 든다는 뜻이다. 첫 화면 전 스크립트는 앱 JS(.js)를 전부 막은 화면에서 테마가 이미 적용돼 있는 것으로 본다.
// 6. 로그인 전 화면: 로그아웃 뒤 /login은 기본 테마이고 저장소에 이전 테마가 남지 않는다(T10 "로그아웃에서 지운다"). 허용 목록 밖 저장값·서버값은 기본 테마로 보이고 html 속성에 그 글이 안 나온다.
// 7. 테마 읽기 실패(완료 조건 11)는 보유 읽기(GET /users/me/cosmetics) 500에 내 정보에 서비스 테마가 없는 사용자로 본다(기본 테마 + 타일 "불러오지 못했어요.").
//    컬러 타일과 테마 타일은 같은 읽기를 쓰므로 읽기 실패는 두 타일에 각각 "불러오지 못했어요."와 [다시 시도]가 나온다.
// 8. 완료 조건 7의 "기존 캡처와 비교"는 기존 인수 테스트(design-tokens 등)가 기본 테마로 계속 본다. 여기서는 기본 테마 사용자 화면의 계산 색이 옛 백엔드(테마 없음)와 같은지(홈)를 본다.
// 9. 닉네임 컬러와 같이 쓸 때(15): 닉네임 진한 값 10종이 6테마의 연한 배경 위에서 4.5:1 이상이고, 화면에서도 6테마 × 가장 밝은 색 하나가 읽힌다.
// [#215(3-12f) 변경] 테마 8종(ROSE_GARDEN 로즈 가든·FOREST_MOCHA 포레스트 모카 추가), 표시 이름은 한글(code·slug 유지),
// 칸 순서는 Mint 맨 앞 + Figma 순서, 대표색 원(타일 20px·모달 32px) 대신 4색 팔레트 띠(docs/stage3-12f-palette-quest.md 3절, 팀장 확정 2026-12-28).
// 위 해석 1·2의 "영문 이름"·"원 견본"·"6개"는 이 변경으로 바뀌었다. 새 요구의 자세한 검사는 stage3-12f.spec.ts.
import type { Locator, Page } from '@playwright/test';
import { test, expect } from './support/browser';
import { BROWSER_URL } from './support/env';
import { patchFakes, readFakes, resetFakes, type FakeCoinTransaction, type FakeState } from './support/fakes';
import { COLORS, THEMES } from './support/cosmetics-shape.mjs';
import { contrastRatio, hexColor, sameColor as sameRgba, toSrgb } from './support/color';
import { editorState, collectColors, study as FAKE_STUDY } from './support/screens';
import { bandOf } from './support/palette';

// ─── 문구 ──────────────────────────────────────────────────────
const TILE_LABEL = '서비스 테마';
const COLOR_TILE_LABEL = '닉네임 컬러';
const IN_USE = '사용 중';
const OWNED = '보유 중';
const BUY_STATE = '5코인 구매';
const APPLY = '이 테마 적용하기';
const BUY = '5코인으로 구매 및 적용';
const BUSY = '처리하는 중…';
const CLOSE = '닫기';
const COST_NOTE = '보유 코인에서 5코인이 차감되고, 환불되지 않아요.';
const DIALOG_DESC = '내 화면의 색을 바꿔요. 다른 멤버에게는 보이지 않아요.';
const LOW = '코인이 부족해요.';
const FAILED = '구매하지 못했어요. 잠시 후 다시 시도해 주세요.';
const TOAST = '서비스 테마를 적용했어요.';
const TILE_FAILED = '불러오지 못했어요.';
const RETRY = '다시 시도';
const HISTORY_TITLE = '코인 내역';
const PURCHASE_REASON = '서비스 테마 구매';
const LOGOUT = '로그아웃';
const previewSentence = (name: string) => `미리보기: ${name} 테마의 문제·답변 화면 색이에요.`;
const PREVIEW_HELP = '탭을 눌러 문제·답변 화면 모양을 볼 수 있어요.';

// ─── 테마 표(designer 5-2절) ───────────────────────────────────
type Def = {
    code: string;
    name: string;
    /** #215: 4색 팔레트 띠(왼→오, 표시용. 실제 토큰과 다를 수 있음) */
    palette: [string, string, string, string];
    primary: string;
    on: string;
    hover: string;
    strong: string;
    subtle: string;
    border: string;
    soft: string;
    ink: string;
    deep: string;
    focus: string;
    glow: [number, number, number, number];
    edge: string | null;
    /** #211 3-12d: [coin-subtle, coin-strong, coin-ink] */
    coin: [string, string, string];
    /** #211 3-12d: [streak-subtle, streak-border, streak-strong, streak-ink] */
    streak: [string, string, string, string];
    /** #211 3-12d: [grass-1, grass-2, grass-3](grass-0은 #f0f0f0 고정) */
    grass: [string, string, string];
};
// #215(3-12f): 칸 순서(Mint 맨 앞 + Figma 순서)·한글 이름·띠 4색(문서 3-1절), 새 테마 2종 토큰(문서 4절). 기존 6종 토큰 값은 그대로다.
const DEFS: Def[] = [
    { code: 'MINT_TERMINAL', name: '민트 테라스', palette: ['#ECFDF5', '#A7F3D0', '#10B981', '#047857'], primary: '#10b981', on: '#ffffff', hover: '#059669', strong: '#047857', subtle: '#ecfdf5', border: '#d1fae5', soft: '#a7f3d0', ink: '#064e3b', deep: '#065f46', focus: '#059669', glow: [16, 185, 129, 0.2], edge: null,
        coin: ['#d1fae5', '#047857', '#064e3b'], streak: ['#d1fae5', '#a7f3d0', '#047857', '#064e3b'], grass: ['#cceedd', '#93e7a2', '#00d169'] },
    { code: 'MIDNIGHT_CODER', name: '미드나이트 오션', palette: ['#141B2B', '#2C485D', '#568D9F', '#CBE7DC'], primary: '#354961', on: '#FFFFFF', hover: '#28384e', strong: '#354961', subtle: '#eef6f3', border: '#d4e9e0', soft: '#6790a1', ink: '#151b2a', deep: '#1f2d42', focus: '#6790a1', glow: [53, 73, 97, 0.2], edge: '#d4e9e0',
        coin: ['#d4e9e0', '#354961', '#151b2a'], streak: ['#d4e9e0', '#6790a1', '#354961', '#151b2a'], grass: ['#d4e9e0', '#6790a1', '#354961'] },
    { code: 'SKY_BREEZE', name: '클리어 스카이', palette: ['#E1F0FA', '#93CAF4', '#2096EE', '#10469C'], primary: '#2f74d0', on: '#FFFFFF', hover: '#2866bc', strong: '#20469b', subtle: '#f0f7fd', border: '#e6f2fc', soft: '#9cc8f5', ink: '#152e65', deep: '#1a387c', focus: '#20469b', glow: [73, 148, 236, 0.3], edge: null,
        coin: ['#e6f2fc', '#20469b', '#152e65'], streak: ['#e6f2fc', '#9cc8f5', '#20469b', '#152e65'], grass: ['#9cc8f5', '#4994ec', '#20469b'] },
    { code: 'LAVENDER_STUDY', name: '라벤더 크림', palette: ['#F7EEE3', '#E1BCD7', '#C69FDD', '#603D82'], primary: '#624384', on: '#FFFFFF', hover: '#523670', strong: '#624384', subtle: '#f8f5fc', border: '#eee0eb', soft: '#c2a2dc', ink: '#3d2a54', deep: '#4e366a', focus: '#624384', glow: [98, 67, 132, 0.2], edge: null,
        coin: ['#eee0eb', '#624384', '#3d2a54'], streak: ['#eee0eb', '#c2a2dc', '#624384', '#3d2a54'], grass: ['#eee0eb', '#c2a2dc', '#624384'] },
    { code: 'ROSE_GARDEN', name: '로즈 가든', palette: ['#D7A3A2', '#FFDBDB', '#FFF8D5', '#92A970'], primary: '#506439', on: '#ffffff', hover: '#435431', strong: '#506439', subtle: '#fdf6f4', border: '#ffdbdb', soft: '#d7a3a2', ink: '#353f2d', deep: '#435431', focus: '#506439', glow: [80, 100, 57, 0.2], edge: null,
        coin: ['#ffdbdb', '#506439', '#353f2d'], streak: ['#ffdbdb', '#d7a3a2', '#506439', '#353f2d'], grass: ['#d5dfc0', '#92a970', '#506439'] },
    { code: 'FOREST_MOCHA', name: '포레스트 모카', palette: ['#6A3310', '#91AC67', '#577627', '#FBECD8'], primary: '#4e6b23', on: '#ffffff', hover: '#42591d', strong: '#4e6b23', subtle: '#fdf8f0', border: '#fbecd8', soft: '#91ac67', ink: '#492910', deep: '#6a3310', focus: '#4e6b23', glow: [78, 107, 35, 0.2], edge: null,
        coin: ['#fbecd8', '#6a3310', '#492910'], streak: ['#fbecd8', '#91ac67', '#4e6b23', '#492910'], grass: ['#d3e0bd', '#91ac67', '#577627'] },
    { code: 'PEACH_BLOSSOM', name: '피치 밀크', palette: ['#FFCCD6', '#FFDBDB', '#FFF3DD', '#FFE8C3'], primary: '#f7d0d8', on: '#0F172A', hover: '#f0b7c3', strong: '#9a4034', subtle: '#fdf4e0', border: '#fbe9c8', soft: '#f9dede', ink: '#5e2218', deep: '#7a3125', focus: '#9a4034', glow: [247, 208, 216, 0.5], edge: null,
        coin: ['#f9dede', '#9a4034', '#5e2218'], streak: ['#f7d0d8', '#f0b7c3', '#9a4034', '#5e2218'], grass: ['#f9dede', '#ee9fb0', '#b84a66'] },
    { code: 'CYBER_YELLOW', name: '시트러스 웨이브', palette: ['#FFF877', '#CBE194', '#8BCDCD', '#35939E'], primary: '#fbf889', on: '#0F172A', hover: '#e9e56a', strong: '#3a6871', subtle: '#f2f6e2', border: '#e4eec5', soft: '#d2e29f', ink: '#1d3439', deep: '#2a4b51', focus: '#3a6871', glow: [251, 248, 137, 0.5], edge: null,
        coin: ['#e4eec5', '#3a6871', '#1d3439'], streak: ['#e4eec5', '#d2e29f', '#3a6871', '#1d3439'], grass: ['#d2e29f', '#5395a2', '#2a4b51'] },
];
const defOf = (code: string) => DEFS.find((d) => d.code === code)!;
const MINT = defOf('MINT_TERMINAL');
const SKY = defOf('SKY_BREEZE');
/** 코드 → 화면 표시 이름(#215 한글) */
const nm = (code: string) => defOf(code).name;
/** 토큰 이름 → Def 필드 */
const FOLLOW: [string, keyof Def][] = [
    ['primary', 'primary'],
    ['on-primary', 'on'],
    ['primary-hover', 'hover'],
    ['primary-strong', 'strong'],
    ['primary-subtle', 'subtle'],
    ['primary-border', 'border'],
    ['primary-soft', 'soft'],
    ['primary-ink', 'ink'],
    ['primary-deep', 'deep'],
    ['focus', 'focus'],
];
/** 테마가 바뀌어도 그대로여야 하는 토큰(designer 5-6절 "고정") */
const FIXED: [string, string][] = [
    ['error', '#e11d48'],
    ['error-hover', '#be123c'],
    ['error-subtle', '#fff1f2'],
    // #211 3-12d: 힌트는 6테마 공통 중립 슬레이트(질문 4 추천 확정). 주황 값은 어느 테마에도 없다
    ['hint-subtle', '#f1f5f9'],
    ['hint-border', '#cbd5e1'],
    ['hint-strong', '#475569'],
    ['hint-ink', '#1e293b'],
    ['success', '#047857'],
    ['grass-0', '#f0f0f0'],
    ['surface', '#ffffff'],
    ['canvas', '#f8fafc'],
    ['surface-muted', '#f1f5f9'],
    ['foreground', '#0f172a'],
    ['foreground-body', '#1e293b'],
    ['border', '#e2e8f0'],
    ['inverse', '#0f172a'],
    ['nick-crimson-pink', '#9f1239'],
];

// ─── 가짜 데이터 ───────────────────────────────────────────────
const ME = { id: 'user-1', nickname: '서연 (테스트)' };
const EMAIL = 'seoyeon@example.com';
const BALANCE = 24;
const nest = (status: number, message?: string) => ({
    status,
    body: message === undefined ? { statusCode: status } : { statusCode: status, message, error: 'Error' },
});
const is = (value: string, hex: string) => sameRgba(value, hexColor(hex));
const rgbOf = (hex: string) => `rgb(${hexColor(hex).slice(0, 3).join(', ')})`;
const txRow = (id: string, amount: number, reason: string, balanceAfter: number, minutesAgo: number): FakeCoinTransaction => ({
    id,
    amount,
    reason,
    balanceAfter,
    createdAt: new Date(Date.now() - minutesAgo * 60_000).toISOString(),
});
const OLD_TX = [txRow('tx-1', 1, 'DEEPS_CREATED', BALANCE, 30)];

interface MyOptions {
    /** 지금 쓰는 테마 코드(기본 MINT_TERMINAL). 서버 값이 이 값이다 */
    theme?: string;
    /** 보유한 테마(MINT_TERMINAL은 항상 보유). 기본은 지금 쓰는 테마만 */
    owned?: string[];
    color?: string | null;
    /** null이면 coinBalance 필드 없음 */
    balance?: number | null;
    /** 끄면 옛 백엔드(404, 내 정보에 필드 없음) */
    api?: boolean;
    tx?: FakeCoinTransaction[];
    extra?: Partial<FakeState>;
    /** 내 정보의 serviceTheme을 이 값으로(허용 목록 밖 값 시험) */
    rawServiceTheme?: unknown;
    /** 내 정보에 serviceTheme 필드를 아예 안 둔다(테마를 읽지 못하는 사용자) */
    noServiceTheme?: boolean;
}

function myFakes({ theme = 'MINT_TERMINAL', owned, color = null, balance = BALANCE, api = true, tx = OLD_TX, extra = {}, rawServiceTheme, noServiceTheme }: MyOptions = {}): Partial<FakeState> {
    const have = Array.from(new Set(['MINT_TERMINAL', theme, ...(owned ?? [])]));
    const user: Record<string, unknown> = {
        id: ME.id,
        nickname: ME.nickname,
        image: null,
        accounts: [{ provider: 'google', email: EMAIL }],
        attendance: [],
        ...(api ? { nicknameColor: color, ...(noServiceTheme ? {} : { serviceTheme: rawServiceTheme !== undefined ? rawServiceTheme : theme }) } : {}),
    };
    if (balance !== null) user.coinBalance = balance;
    return {
        redis: { 'token:refresh-e2e': 'access-e2e' },
        accessTokens: ['access-e2e'],
        studies: [FAKE_STUDY],
        user,
        usersBackend: true,
        takenNicknames: [ME.nickname],
        coins: true,
        coinTransactions: tx,
        streakApi: true,
        streak: { state: 'ACTIVE', days: 18 },
        explore: true,
        cosmeticsApi: api,
        cosmetics: { color: { selected: color, owned: color ? [color] : [] }, theme: { selected: theme, owned: have } },
        ...extra,
    };
}

// ─── 찾기 도우미 ───────────────────────────────────────────────
const signIn = (page: Page) => page.context().addCookies([{ name: 'refresh_token', value: 'refresh-e2e', url: BROWSER_URL }]);
const text = (scope: Page | Locator, t: string) => scope.getByText(t, { exact: true }).filter({ visible: true });
const button = (scope: Page | Locator, name: string) => scope.getByRole('button', { name, exact: true }).filter({ visible: true });
const heading = (page: Page, name: string, level?: number) =>
    page.getByRole('heading', { name, exact: true, ...(level ? { level } : {}) }).filter({ visible: true });
const profileLink = (page: Page) => page.getByRole('banner').locator('a[href="/mypage"]').filter({ visible: true });
const tileOf = (page: Page) => page.getByRole('button', { name: new RegExp(`^${TILE_LABEL}`) }).filter({ visible: true });
const colorTileOf = (page: Page) => page.getByRole('button', { name: new RegExp(`^${COLOR_TILE_LABEL}`) }).filter({ visible: true });
const modalOf = (page: Page) => page.getByRole('dialog', { name: TILE_LABEL, exact: true });
const radios = (d: Locator) => d.getByRole('radio');
const radioOf = (d: Locator, name: string) => radios(d).filter({ hasText: name });
const applyOf = (d: Locator) => d.getByRole('button', { name: new RegExp(`^(${IN_USE}|${APPLY}|${BUY}|${BUSY})$`) });
const previewOf = (d: Locator) => d.locator('[aria-hidden="true"][data-theme]');
const shownText = (locator: Locator) => locator.first().evaluate((el) => (el as HTMLElement).innerText.replace(/\s+/g, ' ').trim());
const isOff = (locator: Locator) => locator.first().evaluate((el) => (el as HTMLButtonElement).disabled || el.getAttribute('aria-disabled') === 'true');
const described = (locator: Locator) =>
    locator.first().evaluate((el) =>
        (el.getAttribute('aria-describedby') ?? '')
            .split(/\s+/)
            .filter(Boolean)
            .map((id) => document.getElementById(id)?.textContent ?? '')
            .join(' ')
            .replace(/\s+/g, ' ')
            .trim(),
    );
const pageOverflow = (page: Page) =>
    page.evaluate(() => Math.max(document.documentElement.scrollWidth, document.body.scrollWidth) - window.innerWidth);
const backendCalls = async (method: string, p: string) => (await readFakes()).calls.filter((c) => c.method === method && c.path === p);
const PURCHASE = '/users/me/cosmetics/purchase';
const APPLY_PATH = '/users/me/cosmetics/theme';

async function waitHydrated(locator: Locator) {
    await expect
        .poll(() => locator.first().evaluate((el) => Object.keys(el).some((k) => k.startsWith('__react'))), { message: '하이드레이션', timeout: 20_000 })
        .toBe(true);
}
async function rect(locator: Locator) {
    const b = await locator.first().boundingBox();
    if (!b) throw new Error('요소 위치를 읽지 못함');
    return b;
}
const statusTexts = (page: Page) =>
    page.getByRole('status').evaluateAll((els) => els.map((el) => (el as HTMLElement).innerText.replace(/\s+/g, ' ').trim()).filter(Boolean));
async function expectToast(page: Page, t: string) {
    await expect.poll(() => statusTexts(page), { message: `토스트 "${t}"`, timeout: 10_000, intervals: [100] }).toContain(t);
}
const headerBalance = (page: Page, n: number) =>
    expect(profileLink(page)).toHaveAccessibleName(new RegExp(`보유 ${n.toLocaleString('ko-KR')} 코인`), { timeout: 10_000 });

let boxSeq = 0;
/** 앵커에서 위로 올라가 처음 만나는, 테두리와 둥근 모서리가 있는 요소 */
async function boxOf(page: Page, anchor: Locator): Promise<Locator> {
    const key = `qa-theme-box-${++boxSeq}`;
    await expect(anchor.first()).toBeVisible({ timeout: 10_000 });
    await anchor.first().evaluate((el, key) => {
        for (let e = el.parentElement; e && e !== document.body; e = e.parentElement) {
            const s = getComputedStyle(e);
            if (parseFloat(s.borderTopWidth) > 0 && parseFloat(s.borderTopLeftRadius) > 0) {
                e.setAttribute('data-qa-box', key);
                return;
            }
        }
        throw new Error('상자를 찾지 못함');
    }, key);
    return page.locator(`[data-qa-box="${key}"]`);
}

/** 글자색과 겹친 배경으로 잰 대비 */
async function contrastOf(locator: Locator): Promise<number> {
    const { color, layers } = await locator.first().evaluate((el) => {
        const layers: string[] = [];
        for (let e: Element | null = el; e; e = e.parentElement) layers.push(getComputedStyle(e).backgroundColor);
        return { color: getComputedStyle(el).color, layers: layers.reverse() };
    });
    let [r, g, b] = [255, 255, 255];
    for (const layer of layers) {
        const [lr, lg, lb, la] = toSrgb(layer);
        if (la <= 0) continue;
        [r, g, b] = [lr * la + r * (1 - la), lg * la + g * (1 - la), lb * la + b * (1 - la)];
    }
    const [cr, cg, cb, ca] = toSrgb(color);
    return contrastRatio(`rgb(${cr * ca + r * (1 - ca)}, ${cg * ca + g * (1 - ca)}, ${cb * ca + b * (1 - ca)})`, `rgb(${r}, ${g}, ${b})`);
}

/** 그려진 원(폭·높이 size px, 둥근 모서리)의 배경색. 없으면 null */
const circleBg = (scope: Locator, size: number) =>
    scope.first().evaluate((root, size) => {
        for (const el of [root, ...Array.from(root.querySelectorAll('*'))]) {
            const r = el.getBoundingClientRect();
            const s = getComputedStyle(el);
            const radius = parseFloat(s.borderTopLeftRadius);
            const round = s.borderTopLeftRadius.endsWith('%') ? radius >= 50 : radius >= size / 2 - 1;
            if (Math.abs(r.width - size) > 2 || Math.abs(r.height - size) > 2 || !round) continue;
            return s.backgroundColor;
        }
        return null;
    }, size);

/** #215: 범위 안 4색 팔레트 띠가 def.palette 순서·색 그대로다 */
async function expectBand(scope: Locator, def: Def, where: string) {
    const band = await bandOf(scope);
    expect(band, `${where} ${def.name} 4색 띠`).not.toBeNull();
    const got = band!.colors;
    expect(
        got.every((c, i) => is(c, def.palette[i])),
        `${where} ${def.name} 띠 ${got.join(' | ')} 기대 ${def.palette.join(' | ')}`,
    ).toBe(true);
}
/** #215: 대표색 원(타일 20px·모달 32px)이 더는 칠해지지 않는다 */
async function expectNoCircle(scope: Locator, size: number, where: string) {
    const bg = await circleBg(scope, size);
    expect(bg === null || toSrgb(bg)[3] === 0, `${where}: ${size}px 대표색 원 ${bg}`).toBe(true);
}

/** 화면(또는 요소) 안에 시험용 상자를 두고 var(--color-이름)의 계산된 배경색을 읽는다 */
async function tok(scope: Page | Locator, name: string): Promise<string> {
    if ('goto' in scope) {
        return scope.evaluate((n) => {
            const p = document.createElement('div');
            p.style.cssText = `position:absolute;width:1px;height:1px;visibility:hidden;background-color:var(--color-${n})`;
            document.body.appendChild(p);
            const c = getComputedStyle(p).backgroundColor;
            p.remove();
            return c;
        }, name);
    }
    return scope.first().evaluate((root, n) => {
        const p = document.createElement('div');
        p.style.cssText = `position:absolute;width:1px;height:1px;visibility:hidden;background-color:var(--color-${n})`;
        root.appendChild(p);
        const c = getComputedStyle(p).backgroundColor;
        p.remove();
        return c;
    }, name);
}

/** 화면의 테마가 def가 될 때까지 기다린 뒤 따르는 토큰 10개·글로우·가장자리를 모두 본다 */
async function expectTheme(scope: Page | Locator, def: Def, where = '') {
    await expect
        .poll(async () => is(await tok(scope, 'primary'), def.primary), { message: `${where} 테마 ${def.name}의 primary ${def.primary}`, timeout: 12_000, intervals: [100, 250, 500] })
        .toBe(true);
    for (const [name, key] of FOLLOW) {
        const v = await tok(scope, name);
        expect(is(v, def[key] as string), `${where} ${def.name} ${name}=${v} 기대 ${def[key]}`).toBe(true);
    }
    const glow = await tok(scope, 'primary-glow');
    expect(sameRgba(glow, def.glow), `${where} ${def.name} primary-glow=${glow} 기대 ${def.glow}`).toBe(true);
    const edge = await tok(scope, 'primary-edge');
    const names = [
        ...(['subtle', 'strong', 'ink'] as const).map((n, i) => [`coin-${n}`, def.coin[i]] as const),
        ...(['subtle', 'border', 'strong', 'ink'] as const).map((n, i) => [`streak-${n}`, def.streak[i]] as const),
        ...([1, 2, 3] as const).map((n, i) => [`grass-${n}`, def.grass[i]] as const),
    ];
    for (const [name, hex] of names) {
        const v = await tok(scope, name);
        expect(is(v, hex), `${where} ${def.name} ${name}=${v} 기대 ${hex}`).toBe(true);
    }
    if (def.edge) expect(is(edge, def.edge), `${where} ${def.name} primary-edge=${edge} 기대 ${def.edge}`).toBe(true);
    else expect(toSrgb(edge)[3], `${where} ${def.name} primary-edge 투명 ${edge}`).toBe(0);
}
/** 테마를 따르지 않는 토큰은 그대로다 */
async function expectFixed(scope: Page | Locator, where = '') {
    for (const [name, hex] of FIXED) {
        const v = await tok(scope, name);
        expect(is(v, hex), `${where} 고정색 ${name}=${v} 기대 ${hex}`).toBe(true);
    }
}

/** 닉네임 글(범위 안에서 글이 닉네임과 정확히 같은 가장 안쪽 요소) */
const nickEls = (scope: Page | Locator, nickname: string) => {
    const t = `*[normalize-space(.)="${nickname}"][not(*[normalize-space(.)="${nickname}"])]`;
    return ('goto' in scope ? scope.locator(`xpath=//${t}`) : scope.locator(`xpath=descendant-or-self::${t}`)).filter({ visible: true });
};

// ═════════════════════════════════════════════════════════════
// 화면 열기
// ═════════════════════════════════════════════════════════════
async function openMypage(page: Page, o: MyOptions = {}, width = 1280, height = 900) {
    await resetFakes(myFakes(o));
    await page.setViewportSize({ width, height });
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await signIn(page);
    await page.goto('/mypage');
    await expect(heading(page, '마이페이지', 1)).toBeVisible();
    await expect(heading(page, ME.nickname, 2)).toBeVisible({ timeout: 15_000 });
    await waitHydrated(button(page, '닉네임 수정'));
}
async function openTile(page: Page, o: MyOptions = {}, width = 1280, height = 900) {
    await openMypage(page, o, width, height);
    const tile = tileOf(page);
    await expect(tile).toHaveCount(1, { timeout: 15_000 });
    await waitHydrated(tile);
    return tile;
}
async function openModal(page: Page, o: MyOptions = {}, width = 1280, height = 900) {
    const tile = await openTile(page, o, width, height);
    await tile.click();
    const d = modalOf(page);
    await expect(d).toBeVisible();
    await expect(radios(d)).toHaveCount(8);
    return { tile, d };
}

test.use({ actionTimeout: 5_000 });

// ═════════════════════════════════════════════════════════════
// 1. 타일(완료 조건 1)
// ═════════════════════════════════════════════════════════════
test.describe('1. 마이페이지 서비스 테마 타일', () => {
    for (const def of DEFS) {
        test(`${def.name}: 라벨·4색 띠(#215, 원 대신)·한글 이름·"변경"·접근성 이름`, async ({ page }) => {
            const tile = await openTile(page, { theme: def.code });
            await expect(tile).toContainText(TILE_LABEL);
            await expect(tile).toContainText(def.name);
            await expect(tile).toHaveAccessibleName(new RegExp(`^${TILE_LABEL}.*${def.name}.*변경하기$`));
            await expect(tile).toHaveAttribute('aria-haspopup', 'dialog');
            await expectBand(tile, def, '타일');
            await expectNoCircle(tile, 20, '타일');
            expect((await rect(tile)).height, '타일 높이 44px 이상').toBeGreaterThanOrEqual(44);
            await expect(text(tile, '변경')).toBeVisible();
        });
    }

    test('1280px: 컬러·테마·연속 학습이 같은 줄 3칸이고 연속 학습 타일이 두 칸 폭이 아니다(col-span 삭제)', async ({ page }) => {
        const tile = await openTile(page, { theme: 'SKY_BREEZE' });
        const color = colorTileOf(page);
        await expect(color).toHaveCount(1);
        const streak = await boxOf(page, text(page, '연속 학습'));
        const [a, b, c] = [await rect(color), await rect(tile), await rect(streak)];
        expect(Math.abs(a.y - b.y), '컬러·테마 같은 줄').toBeLessThan(40);
        expect(Math.abs(b.y - c.y), '테마·연속 학습 같은 줄').toBeLessThan(40);
        expect(a.x, '컬러가 왼쪽').toBeLessThan(b.x);
        expect(b.x, '테마가 가운데').toBeLessThan(c.x);
        expect(Math.abs(c.width - b.width), `연속 학습 폭 ${c.width}이 테마 타일 폭 ${b.width}과 같아야(두 칸이 아님)`).toBeLessThanOrEqual(12);
        expect(Math.abs(a.width - b.width), '컬러·테마 폭').toBeLessThanOrEqual(12);
    });

    test('누르면 모달이 열리고 Esc·[닫기]로 닫히며 포커스가 타일로 돌아온다(0.5초 뒤에도), 요청 없음', async ({ page }) => {
        const tile = await openTile(page, { theme: 'MINT_TERMINAL' });
        for (const close of ['Escape', CLOSE]) {
            await tile.click();
            const d = modalOf(page);
            await expect(d).toBeVisible();
            await expect(d).toHaveAttribute('aria-modal', 'true');
            await expect(d.getByRole('heading', { name: TILE_LABEL, exact: true })).toBeVisible();
            await expect(text(d, DIALOG_DESC)).toBeVisible();
            if (close === 'Escape') await page.keyboard.press('Escape');
            else await button(d, CLOSE).click();
            await expect(d).toHaveCount(0);
            await expect(tile, close).toBeFocused({ timeout: 5_000 });
            await page.waitForTimeout(500);
            await expect(tile, `${close} 0.5초 뒤`).toBeFocused({ timeout: 100 });
        }
        expect(await backendCalls('POST', PURCHASE)).toEqual([]);
        expect(await backendCalls('PUT', APPLY_PATH)).toEqual([]);
    });

    test('키보드: Enter로 열린다', async ({ page }) => {
        const tile = await openTile(page);
        await tile.focus();
        await page.keyboard.press('Enter');
        await expect(modalOf(page)).toBeVisible();
    });
});

// ═════════════════════════════════════════════════════════════
// 2. 모달 8칸(완료 조건 2·4, #215에서 6 → 8칸)
// ═════════════════════════════════════════════════════════════
test.describe('2. 모달의 8칸', () => {
    test('8종이 #215 한글 이름·4색 띠로 순서대로(Mint 맨 앞 + Figma 순서), 대표색 원과 괄호 설명은 없다', async ({ page }) => {
        const { d } = await openModal(page, { theme: 'SKY_BREEZE', owned: ['LAVENDER_STUDY'] });
        await expect(d.getByRole('radiogroup', { name: TILE_LABEL, exact: true })).toHaveCount(1);
        const names = await radios(d).evaluateAll((els) => els.map((el) => (el as HTMLElement).innerText.replace(/\s+/g, ' ').trim()));
        expect(names).toHaveLength(8);
        for (const [i, def] of DEFS.entries()) {
            expect(names[i], `${i + 1}번째 칸`).toContain(def.name);
            await expectBand(radios(d).nth(i), def, `${i + 1}번째 칸`);
            await expectNoCircle(radios(d).nth(i), 32, `${def.name} 칸`);
        }
        for (const note of ['다크', '에메랄드', '스카이 블루', '슬레이트']) expect((await shownText(d)), `칸에 "${note}" 설명 없음`).not.toContain(note);
    });

    test('상태 글: 쓰는 테마 "사용 중"·산 테마 "보유 중"·안 산 테마 "5코인 구매", Mint는 구매 상태가 없다(항상 보유)', async ({ page }) => {
        const { d } = await openModal(page, { theme: 'SKY_BREEZE', owned: ['LAVENDER_STUDY'] });
        for (const def of DEFS) {
            const want = def.code === 'SKY_BREEZE' ? IN_USE : ['MINT_TERMINAL', 'LAVENDER_STUDY'].includes(def.code) ? OWNED : BUY_STATE;
            const t = await shownText(radioOf(d, def.name));
            expect(t, def.name).toContain(want);
            for (const other of [IN_USE, OWNED, BUY_STATE].filter((s) => s !== want)) expect(t, `${def.name}에 ${other} 없음`).not.toContain(other);
        }
        // 색만으로 구분하지 않는다: 사용 중·구매 칸에는 아이콘도 있다
        expect(await radioOf(d, nm('SKY_BREEZE')).locator('svg').count(), '사용 중 아이콘').toBeGreaterThanOrEqual(1);
        expect(await radioOf(d, nm('PEACH_BLOSSOM')).locator('svg').count(), '구매 아이콘').toBeGreaterThanOrEqual(1);
        await expect(radioOf(d, nm('SKY_BREEZE'))).toHaveAttribute('aria-checked', 'true');
        await expect(radios(d).and(d.locator('[aria-checked="true"]'))).toHaveCount(1);
    });

    test('처음부터 민트 테라스(MINT_TERMINAL)가 "사용 중", 나머지 7종은 "5코인 구매"', async ({ page }) => {
        const { d } = await openModal(page);
        expect(await shownText(radioOf(d, nm('MINT_TERMINAL')))).toContain(IN_USE);
        await expect(radioOf(d, nm('MINT_TERMINAL'))).toBeFocused();
        for (const def of DEFS.slice(1)) expect(await shownText(radioOf(d, def.name)), def.name).toContain(BUY_STATE);
    });

    test('모달을 열면 지금 쓰는 칸에 포커스, Tab은 그 칸 → [닫기] → 적용 버튼 → 처음 순서로 돈다(미리보기는 건너뜀)', async ({ page }) => {
        const { d } = await openModal(page, { theme: 'PEACH_BLOSSOM', owned: ['LAVENDER_STUDY'] });
        await expect(radioOf(d, nm('PEACH_BLOSSOM'))).toBeFocused();
        const seen: string[] = [];
        const here = () =>
            page.evaluate(() => {
                const el = document.activeElement as HTMLElement | null;
                return el ? (el.getAttribute('role') === 'radio' ? 'radio' : (el.innerText || el.getAttribute('aria-label') || '').trim()) : '';
            });
        for (let i = 0; i < 4; i++) {
            await page.keyboard.press('Tab');
            seen.push(await here());
        }
        expect(seen).toEqual([CLOSE, IN_USE, 'radio', CLOSE]);
        await page.keyboard.press('Shift+Tab');
        expect(await here()).toBe('radio');
    });

    test('방향키(←↑ 이전, →↓ 다음)·Home·End로 칸이 바뀌고 바로 고른 칸이 된다', async ({ page }) => {
        const { d } = await openModal(page, { theme: 'MIDNIGHT_CODER' });
        const checked = () => d.locator('[role="radio"][aria-checked="true"]').evaluateAll((els) => els.map((e) => (e as HTMLElement).innerText));
        // #215 순서: 민트 테라스, 미드나이트 오션, 클리어 스카이, 라벤더 크림, 로즈 가든, 포레스트 모카, 피치 밀크, 시트러스 웨이브
        await page.keyboard.press('ArrowRight');
        expect(await checked()).toHaveLength(1);
        expect((await checked())[0]).toContain(nm('SKY_BREEZE'));
        await page.keyboard.press('ArrowDown');
        expect((await checked())[0]).toContain(nm('LAVENDER_STUDY'));
        await page.keyboard.press('ArrowLeft');
        expect((await checked())[0]).toContain(nm('SKY_BREEZE'));
        await page.keyboard.press('ArrowUp');
        expect((await checked())[0]).toContain(nm('MIDNIGHT_CODER'));
        await page.keyboard.press('End');
        expect((await checked())[0]).toContain(nm('CYBER_YELLOW'));
        await page.keyboard.press('Home');
        expect((await checked())[0]).toContain(nm('MINT_TERMINAL'));
        await expect(radioOf(d, nm('MINT_TERMINAL'))).toBeFocused();
        expect(await radios(d).evaluateAll((els) => els.filter((e) => (e as HTMLElement).tabIndex >= 0).length)).toBe(1);
    });

    test('하단 버튼: 쓰는 테마 "사용 중"(꺼짐)·산 테마 "이 테마 적용하기"·안 산 테마 "5코인으로 구매 및 적용"(+차감 안내 줄), 칸을 골라도 요청 없음', async ({ page }) => {
        const { d } = await openModal(page, { theme: 'SKY_BREEZE', owned: ['LAVENDER_STUDY'] });
        await expect(applyOf(d)).toHaveCount(1);
        await expect(applyOf(d)).toHaveText(IN_USE);
        expect(await isOff(applyOf(d))).toBe(true);
        expect(await applyOf(d).evaluate((el) => (el as HTMLButtonElement).disabled), 'disabled 속성이 아님').toBe(false);
        await expect(text(d, COST_NOTE)).toHaveCount(0);
        await radioOf(d, nm('LAVENDER_STUDY')).click();
        await expect(applyOf(d)).toHaveText(APPLY);
        expect(await isOff(applyOf(d))).toBe(false);
        await expect(text(d, COST_NOTE)).toHaveCount(0);
        await radioOf(d, nm('CYBER_YELLOW')).click();
        await expect(applyOf(d)).toHaveText(BUY);
        expect(await isOff(applyOf(d))).toBe(false);
        await expect(text(d, COST_NOTE)).toBeVisible();
        await radioOf(d, nm('MINT_TERMINAL')).click();
        await expect(applyOf(d), 'Mint는 항상 보유라 구매가 아니라 적용').toHaveText(APPLY);
        await expect(text(d, COST_NOTE)).toHaveCount(0);
        expect(await backendCalls('POST', PURCHASE)).toEqual([]);
        expect(await backendCalls('PUT', APPLY_PATH)).toEqual([]);
    });
});

// ═════════════════════════════════════════════════════════════
// 3. 미리보기(완료 조건 3)
// ═════════════════════════════════════════════════════════════
test.describe('3. 미리보기', () => {
    test('모달 안 견본은 aria-hidden이고(바깥은 inert 아님, 안의 두 패널이 inert) 고른 칸(안 산 테마 포함) 8종의 토큰을 그대로 쓴다', async ({ page }) => {
        const { d } = await openModal(page);
        const preview = previewOf(d);
        await expect(preview).toHaveCount(1);
        expect(await preview.evaluate((el) => !el.closest('[inert]')), '견본 바깥·조상이 inert면 탭이 안 눌림').toBe(true);
        expect(await preview.locator('[inert]').count(), '두 패널이 각각 inert').toBeGreaterThanOrEqual(2);
        for (const t of ['문제', '답변', '저장하기']) await expect(text(preview, t).first(), `견본 글 "${t}"`).toBeVisible();
        expect(await shownText(preview), '옛 글 "이렇게 보여요"는 없다').not.toContain('이렇게 보여요');
        for (const def of DEFS) {
            await radioOf(d, def.name).click();
            await expectTheme(preview, def, `견본(${def.name})`);
        }
    });

    test('견본 안의 것은 Tab으로 닿지 않고 스크린리더용 문장이 고른 칸마다 aria-live=polite 영역에서 바뀐다', async ({ page }) => {
        const { d } = await openModal(page);
        for (const def of DEFS) {
            await radioOf(d, def.name).click();
            const live = d.locator('[aria-live="polite"]').filter({ hasText: previewSentence(def.name) });
            await expect(live, `${def.name} 문장`).toHaveCount(1);
            expect(await live.evaluate((el) => !el.closest('[aria-hidden="true"]') && !el.closest('[inert]')), '문장은 숨겨진 견본 밖').toBe(true);
        }
        await expect(text(d, PREVIEW_HELP), '견본 아래 도움말(견본 밖)').toHaveCount(1);
        expect(await text(d, PREVIEW_HELP).evaluate((el) => !el.closest('[aria-hidden="true"]')), '도움말은 숨김 영역 밖').toBe(true);
        await radioOf(d, nm('SKY_BREEZE')).focus();
        const inside: boolean[] = [];
        for (let i = 0; i < 6; i++) {
            await page.keyboard.press('Tab');
            inside.push(await page.evaluate(() => !!document.activeElement?.closest('[inert],[aria-hidden="true"]')));
        }
        expect(inside.some(Boolean), 'Tab이 견본 안에 닿음').toBe(false);
    });

    test('미리보기만으로는 요청·코인·보유·적용이 안 바뀐다: 안 산 테마를 다 골라 보고 닫으면 화면은 원래 테마이고 저장소도 그대로', async ({ page }) => {
        const { tile, d } = await openModal(page, { theme: 'LAVENDER_STUDY' });
        await headerBalance(page, BALANCE);
        const before = await page.evaluate(() => JSON.stringify(Object.entries(localStorage).sort()));
        for (const def of DEFS) {
            await radioOf(d, def.name).click();
            await expectTheme(previewOf(d), def, '견본');
            await expectTheme(page, defOf('LAVENDER_STUDY'), `모달이 열린 화면(${def.name} 견본 중)`);
        }
        await button(d, CLOSE).click();
        await expect(d).toHaveCount(0);
        await expectTheme(page, defOf('LAVENDER_STUDY'), '닫은 뒤');
        await expect(tile).toContainText(nm('LAVENDER_STUDY'));
        await headerBalance(page, BALANCE);
        expect(await page.evaluate(() => JSON.stringify(Object.entries(localStorage).sort())), '저장소 그대로').toBe(before);
        expect(await backendCalls('POST', PURCHASE)).toEqual([]);
        expect(await backendCalls('PUT', APPLY_PATH)).toEqual([]);
        // 다시 열면 지금 쓰는 칸이 고른 칸이다
        await tile.click();
        await expect(radioOf(modalOf(page), nm('LAVENDER_STUDY'))).toHaveAttribute('aria-checked', 'true');
        expect(((await readFakes()).user as { coinBalance: number }).coinBalance).toBe(BALANCE);
    });
});

// ═════════════════════════════════════════════════════════════
// 4. 구매·적용(완료 조건 5)
// ═════════════════════════════════════════════════════════════
test.describe('4. 구매·적용', () => {
    test('구매: 두 번 눌러도 요청 한 번, "처리하는 중…", 성공하면 닫힘·토스트·잔액 −5·타일·코인 내역·화면 색, 새로고침 뒤에도 유지', async ({ page }) => {
        const { tile, d } = await openModal(page, { theme: 'MINT_TERMINAL', extra: { delays: { 'POST /users/me/cosmetics/purchase': 1_500 } } });
        await page.evaluate(() => ((window as unknown as { __qaMark: number }).__qaMark = 1));
        await headerBalance(page, BALANCE);
        await radioOf(d, nm('SKY_BREEZE')).click();
        const buy = applyOf(d);
        await expect(buy).toHaveText(BUY);
        await buy.dblclick();
        await expect(applyOf(d)).toHaveText(BUSY, { timeout: 1_000 });
        expect(await isOff(applyOf(d)), '처리 중에는 꺼짐').toBe(true);
        await expect(d).toHaveCount(0, { timeout: 10_000 });
        const calls = await backendCalls('POST', PURCHASE);
        expect(calls, '구매 요청 한 번').toHaveLength(1);
        expect(calls[0].body).toEqual({ kind: 'THEME', code: 'SKY_BREEZE' });
        await expectToast(page, TOAST);
        await expectTheme(page, SKY, '구매 직후(새로고침 없이)');
        await expectTheme(page.getByRole('status').filter({ hasText: TOAST }), SKY, '토스트');
        await headerBalance(page, BALANCE - 5);
        await expect(tile).toContainText(nm('SKY_BREEZE'));
        await expect(tile).toHaveAccessibleName(new RegExp(SKY.name));
        await expectBand(tile, SKY, '구매 뒤 타일');
        await expect(tile, '포커스는 타일로').toBeFocused({ timeout: 5_000 });
        const history = await boxOf(page, heading(page, HISTORY_TITLE));
        const row = history.getByRole('listitem').filter({ hasText: PURCHASE_REASON });
        await expect(row).toHaveCount(1, { timeout: 10_000 });
        await expect(row).toContainText(/[−-]5(?!\d)/);
        await expect(history.getByText('코인 사용')).toHaveCount(0);
        expect(await page.evaluate(() => (window as unknown as { __qaMark?: number }).__qaMark), '새로고침 없음').toBe(1);
        await page.reload();
        await expect(heading(page, ME.nickname, 2)).toBeVisible({ timeout: 15_000 });
        await expect(tileOf(page)).toContainText(nm('SKY_BREEZE'), { timeout: 15_000 });
        await headerBalance(page, BALANCE - 5);
        await expectTheme(page, SKY, '새로고침 뒤');
        const fakes = await readFakes();
        expect((fakes.user as { coinBalance: number }).coinBalance).toBe(BALANCE - 5);
        expect((fakes.user as { serviceTheme: string }).serviceTheme).toBe('SKY_BREEZE');
    });

    test('잔액이 정확히 5이면 구매되고 0이 된다', async ({ page }) => {
        const { d } = await openModal(page, { balance: 5 });
        await radioOf(d, nm('CYBER_YELLOW')).click();
        expect(await isOff(applyOf(d))).toBe(false);
        await applyOf(d).click();
        await expect(d).toHaveCount(0, { timeout: 10_000 });
        await headerBalance(page, 0);
        await expect(tileOf(page)).toContainText(nm('CYBER_YELLOW'));
        await expectTheme(page, defOf('CYBER_YELLOW'), '구매 뒤');
    });

    test('보유한 테마 적용: 잔액 그대로, 구매 요청 없음, 적용 요청 본문 { code }, 토스트, 새로고침 뒤에도 유지', async ({ page }) => {
        const { tile, d } = await openModal(page, { theme: 'MINT_TERMINAL', owned: ['LAVENDER_STUDY'] });
        await radioOf(d, nm('LAVENDER_STUDY')).click();
        await applyOf(d).dblclick();
        await expect(d).toHaveCount(0, { timeout: 10_000 });
        await expectToast(page, TOAST);
        await expect(tile).toContainText(nm('LAVENDER_STUDY'));
        await headerBalance(page, BALANCE);
        expect(await backendCalls('POST', PURCHASE), '구매 요청 없음').toEqual([]);
        const puts = await backendCalls('PUT', APPLY_PATH);
        expect(puts, '적용 요청 한 번').toHaveLength(1);
        expect(puts[0].body).toEqual({ code: 'LAVENDER_STUDY' });
        expect(((await readFakes()).user as { coinBalance: number }).coinBalance).toBe(BALANCE);
        await expectTheme(page, defOf('LAVENDER_STUDY'), '적용 직후');
        await page.reload();
        await expect(tileOf(page)).toContainText(nm('LAVENDER_STUDY'), { timeout: 15_000 });
        await expectTheme(page, defOf('LAVENDER_STUDY'), '새로고침 뒤');
    });

    test('기본 테마로 돌아가기는 코인이 안 든다: 적용 버튼, 요청 본문 { code: "MINT_TERMINAL" }, 화면이 Mint로', async ({ page }) => {
        const { tile, d } = await openModal(page, { theme: 'MIDNIGHT_CODER' });
        await expectTheme(page, defOf('MIDNIGHT_CODER'), '시작');
        await radioOf(d, nm('MINT_TERMINAL')).click();
        await expect(applyOf(d)).toHaveText(APPLY);
        await applyOf(d).click();
        await expect(d).toHaveCount(0, { timeout: 10_000 });
        const puts = await backendCalls('PUT', APPLY_PATH);
        expect(puts).toHaveLength(1);
        expect(puts[0].body).toEqual({ code: 'MINT_TERMINAL' });
        expect(await backendCalls('POST', PURCHASE)).toEqual([]);
        await expect(tile).toContainText(nm('MINT_TERMINAL'));
        await headerBalance(page, BALANCE);
        await expectTheme(page, MINT, '돌아간 뒤');
    });

    test('이미 가진 테마를 산 뒤 되돌려도 추가 차감이 없다(A 구매 → Mint → A)', async ({ page }) => {
        const { d } = await openModal(page);
        await radioOf(d, nm('PEACH_BLOSSOM')).click();
        await applyOf(d).click();
        await expect(d).toHaveCount(0, { timeout: 10_000 });
        await headerBalance(page, BALANCE - 5);
        await tileOf(page).click();
        const d2 = modalOf(page);
        await radioOf(d2, nm('MINT_TERMINAL')).click();
        await applyOf(d2).click();
        await expect(d2).toHaveCount(0, { timeout: 10_000 });
        await tileOf(page).click();
        const d3 = modalOf(page);
        await radioOf(d3, nm('PEACH_BLOSSOM')).click();
        await expect(applyOf(d3), '이미 산 테마는 구매가 아니라 적용').toHaveText(APPLY);
        await applyOf(d3).click();
        await expect(d3).toHaveCount(0, { timeout: 10_000 });
        await headerBalance(page, BALANCE - 5);
        expect(await backendCalls('POST', PURCHASE)).toHaveLength(1);
        await expectTheme(page, defOf('PEACH_BLOSSOM'), '다시 적용');
    });

    test('다른 화면으로 옮겨도 테마가 그대로다(새로고침 없는 이동)', async ({ page }) => {
        const { d } = await openModal(page, { theme: 'MINT_TERMINAL', owned: ['LAVENDER_STUDY'] });
        await radioOf(d, nm('LAVENDER_STUDY')).click();
        await applyOf(d).click();
        await expect(d).toHaveCount(0, { timeout: 10_000 });
        await page.evaluate(() => ((window as unknown as { __qaMark: number }).__qaMark = 1));
        await page.getByRole('navigation').locator('a[href="/my-learning"]').filter({ visible: true }).first().click();
        await expect(page).toHaveURL(/\/my-learning/);
        expect(await page.evaluate(() => (window as unknown as { __qaMark?: number }).__qaMark), '새로고침 없음').toBe(1);
        await expectTheme(page, defOf('LAVENDER_STUDY'), '내 학습(새로고침 없이)');
    });
});

// ═════════════════════════════════════════════════════════════
// 5. 잔액 부족·6. 실패(완료 조건 6)
// ═════════════════════════════════════════════════════════════
test.describe('5. 잔액 부족', () => {
    test('잔액 4: 안 산 테마의 구매 버튼은 aria-disabled·"코인이 부족해요." 설명(빨강 아님), Tab이 닿고 눌러도 요청 없음, 산 테마 적용은 눌린다', async ({ page }) => {
        const { d } = await openModal(page, { theme: 'MINT_TERMINAL', owned: ['LAVENDER_STUDY'], balance: 4 });
        await radioOf(d, nm('CYBER_YELLOW')).click();
        const buy = applyOf(d);
        await expect(buy).toHaveText(BUY);
        await expect.poll(() => isOff(buy)).toBe(true);
        expect(await buy.evaluate((el) => (el as HTMLButtonElement).disabled), 'disabled 속성이 아님').toBe(false);
        await expect(text(d, LOW)).toHaveCount(1);
        expect(await described(buy)).toContain(LOW);
        const [r, g, b] = toSrgb(await text(d, LOW).evaluate((el) => getComputedStyle(el).color));
        expect(r > 150 && g < 100 && b < 100, '빨강이 아닌 색').toBe(false);
        await page.keyboard.press('Tab');
        await page.keyboard.press('Tab');
        await expect(buy, 'Tab으로 구매 버튼에 닿음').toBeFocused();
        await buy.click({ force: true });
        await page.keyboard.press('Enter');
        await page.waitForTimeout(500);
        expect(await backendCalls('POST', PURCHASE)).toEqual([]);
        await expect(d).toBeVisible();
        await radioOf(d, nm('LAVENDER_STUDY')).click();
        await expect(applyOf(d)).toHaveText(APPLY);
        expect(await isOff(applyOf(d))).toBe(false);
        await expect(text(d, LOW)).toHaveCount(0);
        await applyOf(d).click();
        await expect(d).toHaveCount(0, { timeout: 10_000 });
        await expect(tileOf(page)).toContainText(nm('LAVENDER_STUDY'));
    });

    test('잔액을 모를 때(coinBalance 없음): 구매 버튼이 켜져 있고, 409면 "코인이 부족해요." 줄이 한 번 나오며 role=alert가 아니고 잔액을 다시 읽는다', async ({ page }) => {
        const { d } = await openModal(page, { balance: null });
        await radioOf(d, nm('PEACH_BLOSSOM')).click();
        const buy = applyOf(d);
        expect(await isOff(buy)).toBe(false);
        const before = (await backendCalls('GET', '/users/me')).length;
        await buy.click();
        await expect(text(d, LOW)).toHaveCount(1, { timeout: 10_000 });
        await expect(d.getByRole('alert').filter({ hasText: LOW })).toHaveCount(0);
        await expect(d).toBeVisible();
        expect((await backendCalls('POST', PURCHASE)).length).toBe(1);
        await expect.poll(async () => (await backendCalls('GET', '/users/me')).length, { message: '내 정보를 다시 읽음' }).toBeGreaterThan(before);
        await expectTheme(page, MINT, '구매 실패 뒤');
    });

    test('잔액이 충분하다고 알았는데 서버가 409: 같은 줄, 잔액·적용 테마 그대로, 다시 읽음', async ({ page }) => {
        const { d } = await openModal(page, { extra: { errors: { 'POST /users/me/cosmetics/purchase': nest(409, LOW) } } });
        await radioOf(d, nm('SKY_BREEZE')).click();
        const before = (await backendCalls('GET', '/users/me')).length;
        await applyOf(d).click();
        await expect(text(d, LOW)).toHaveCount(1, { timeout: 10_000 });
        await expect(d.getByRole('alert')).toHaveCount(0);
        await expect.poll(async () => (await backendCalls('GET', '/users/me')).length).toBeGreaterThan(before);
        await headerBalance(page, BALANCE);
        await expect(tileOf(page)).toContainText(nm('MINT_TERMINAL'));
        await expectTheme(page, MINT, '409 뒤');
    });
});

test.describe('6. 실패', () => {
    for (const [name, extra] of [
        ['서버 500', { errors: { 'POST /users/me/cosmetics/purchase': nest(500) } }],
        ['네트워크 끊김', { failures: { '/users/me/cosmetics/purchase': 'drop' as const } }],
    ] as [string, Partial<FakeState>][]) {
        test(`구매 ${name}: role=alert 오류 줄, 잔액·적용 테마 그대로, 모달 유지, 다시 누를 수 있다`, async ({ page }) => {
            const { tile, d } = await openModal(page, { extra });
            await radioOf(d, nm('SKY_BREEZE')).click();
            await applyOf(d).click();
            await expect(d.getByRole('alert')).toHaveText(FAILED, { timeout: 10_000 });
            await expect(d).toBeVisible();
            await headerBalance(page, BALANCE);
            await expect(tile).toContainText(nm('MINT_TERMINAL'));
            await expectTheme(page, MINT, '실패 뒤');
            expect(await isOff(applyOf(d)), '다시 누를 수 있음').toBe(false);
            await expect(applyOf(d)).toHaveText(BUY);
            expect(await shownText(radioOf(d, nm('SKY_BREEZE')))).toContain(BUY_STATE);
            expect(await shownText(radioOf(d, nm('MINT_TERMINAL')))).toContain(IN_USE);
            await patchFakes({ errors: { 'POST /users/me/cosmetics/purchase': null }, failures: { '/users/me/cosmetics/purchase': null } });
            await applyOf(d).click();
            await expect(d).toHaveCount(0, { timeout: 10_000 });
            await expect(tile).toContainText(nm('SKY_BREEZE'));
            await headerBalance(page, BALANCE - 5);
            await expectTheme(page, SKY, '재시도 성공 뒤');
        });
    }

    test('보유한 테마 적용 실패(500): 오류 줄, 적용 테마 그대로, 잔액 그대로', async ({ page }) => {
        const { tile, d } = await openModal(page, { owned: ['LAVENDER_STUDY'], extra: { errors: { 'PUT /users/me/cosmetics/theme': nest(500) } } });
        await radioOf(d, nm('LAVENDER_STUDY')).click();
        await applyOf(d).click();
        await expect(d.getByRole('alert')).toBeVisible({ timeout: 10_000 });
        await expect(d).toBeVisible();
        await expect(tile).toContainText(nm('MINT_TERMINAL'));
        await expectTheme(page, MINT, '실패 뒤');
        await headerBalance(page, BALANCE);
        expect(await isOff(applyOf(d))).toBe(false);
    });
});

// ═════════════════════════════════════════════════════════════
// 7~9. 모든 화면 적용·고정색·대비(완료 조건 7·8·9·15)
// ═════════════════════════════════════════════════════════════
test.describe('7. 테마 8종의 토큰·고정색·대비(designer 5-2·5-4 표, #215 새 2종은 3-12f 4절)', () => {
    for (const def of DEFS) {
        test(`${def.name}: 따르는 토큰 10개와 글로우·가장자리가 표 값, 고정색은 그대로, 대비 기준 통과`, async ({ page }) => {
            await openMypage(page, { theme: def.code });
            await expectTheme(page, def, '마이페이지');
            await expectFixed(page, def.name);
            const t = async (n: string) => tok(page, n);
            const [primary, on, hover, strong, subtle, deep, ink, focus, white, muted] = await Promise.all(
                ['primary', 'on-primary', 'primary-hover', 'primary-strong', 'primary-subtle', 'primary-deep', 'primary-ink', 'focus', 'surface', 'surface-muted'].map(t),
            );
            const need = (label: string, a: string, b: string, min: number) => {
                const ratio = contrastRatio(a, b);
                expect(ratio, `${def.name} ${label} 대비 ${ratio.toFixed(2)} < ${min}`).toBeGreaterThanOrEqual(min);
            };
            // Mint의 기본 버튼은 기존 상태(흰 글자 2.5·hover 3.8)라 표에서도 예외다(designer 5-4)
            if (def.code !== 'MINT_TERMINAL') {
                need('버튼 글자/바탕', on, primary, 4.5);
                need('버튼 글자/hover 바탕', on, hover, 4.5);
            }
            need('강조 글자/흰색', strong, white, 4.5);
            need('강조 글자/연한 배경', strong, subtle, 4.5);
            need('강조 글자/surface-muted', strong, muted, 4.5);
            need('해설 본문/연한 배경', deep, subtle, 4.5);
            need('해설 제목/연한 배경', ink, subtle, 4.5);
            need('포커스 링/흰색(글자 아님)', focus, white, 3);
        });
    }

    test('닉네임 컬러 진한 값 10종이 8테마의 연한 배경·흰색·canvas에서 모두 4.5:1 이상이다(15)', async () => {
        for (const def of DEFS) {
            for (const bg of [def.subtle, '#ffffff', '#f8fafc']) {
                for (const c of COLORS) {
                    const ratio = contrastRatio(rgbOf(c.ink), rgbOf(bg));
                    expect(ratio, `${def.name} 배경 ${bg} 위 ${c.name} ${c.ink} 대비 ${ratio.toFixed(2)}`).toBeGreaterThanOrEqual(4.5);
                }
            }
        }
    });

    // #211(stage3-12c 6-1·6-2·7절·완료 조건 1·4): 새 색 조합의 나머지 글자 쌍, 연한 배경 밝기, 오류·힌트·본문색과의 구분
    for (const def of DEFS) {
        test(`${def.name}: #211 추가 글자 쌍(정답 hover·정답 배지·보기 글·코드 상자 글)이 4.5:1 이상이고 연한 배경 휘도는 0.90 이상이다`, async ({ page }) => {
            await openMypage(page, { theme: def.code });
            await expectTheme(page, def, '마이페이지');
            const t = async (n: string) => tok(page, n);
            const [strong, subtle, border, white, body, inverse, primary] = await Promise.all(
                ['primary-strong', 'primary-subtle', 'primary-border', 'surface', 'foreground-body', 'inverse', 'primary'].map(t),
            );
            const need = (label: string, a: string, b: string, min: number) => {
                const ratio = contrastRatio(a, b);
                expect(ratio, `${def.name} ${label} 대비 ${ratio.toFixed(2)} < ${min}`).toBeGreaterThanOrEqual(min);
            };
            need('강조 글자/primary-border(채점 정답 hover)', strong, border, 4.5);
            need('흰 글자/강조 바탕(정답 배지·채점 정답 눌림)', white, strong, 4.5);
            need('본문 글자/연한 배경(고른 칸·정답 줄의 보기 글)', body, subtle, 4.5);
            need('primary-border 글자/inverse 바탕(코드 보기 상자)', border, inverse, 4.5);
            need('포커스 링/canvas(글자 아님)', await t('focus'), await t('canvas'), 3);
            // Midnight 주색은 고정 본문색과 다른 색이어야 한다(이전에는 같았다)
            if (def.code === 'MIDNIGHT_CODER') {
                for (const [label, v] of [['primary', primary], ['primary-strong', strong]] as const) expect(is(v, '#1e293b'), `Midnight ${label}=${v}가 본문색(#1e293b)과 같다`).toBe(false);
            }
            // 닉네임 겹침 기준: 연한 배경 휘도 0.90 이상(stage3-12c 3절 규칙 2)
            const [r, g, b] = toSrgb(subtle).map((v) => {
                const c = v / 255;
                return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
            });
            const lum = 0.2126 * r + 0.7152 * g + 0.0722 * b;
            expect(lum, `${def.name} primary-subtle 휘도 ${lum.toFixed(3)}`).toBeGreaterThanOrEqual(0.9);
        });

        if (def.code === 'MINT_TERMINAL') continue;
        test(`${def.name}: #211 테마색(primary 계열 11개)이 오류·힌트 고정색과 한 값도 같지 않다`, async ({ page }) => {
            await openMypage(page, { theme: def.code });
            await expectTheme(page, def, '마이페이지');
            const fixed = new Map<string, string>();
            for (const n of ['error', 'error-hover', 'error-subtle', 'hint-subtle', 'hint-border', 'hint-strong', 'hint-ink']) fixed.set(n, await tok(page, n));
            for (const [name] of FOLLOW) {
                if (name === 'on-primary') continue;
                const v = await tok(page, name);
                for (const [fn, fv] of fixed) expect(sameRgba(v, toSrgb(fv)),`${def.name} ${name}=${v}이 ${fn}(${fv})과 같다(색만으로 구분 못 함)`).toBe(false);
            }
        });
    }

    test('#215 DEFS 표: 칸 순서·한글 이름이 3-12f 3-1절 표(팀장 확정)와 같고 code는 그대로다', () => {
        expect(DEFS.map((d) => d.name)).toEqual(['민트 테라스', '미드나이트 오션', '클리어 스카이', '라벤더 크림', '로즈 가든', '포레스트 모카', '피치 밀크', '시트러스 웨이브']);
        expect(DEFS.map((d) => d.code)).toEqual(['MINT_TERMINAL', 'MIDNIGHT_CODER', 'SKY_BREEZE', 'LAVENDER_STUDY', 'ROSE_GARDEN', 'FOREST_MOCHA', 'PEACH_BLOSSOM', 'CYBER_YELLOW']);
    });

    test('클리어 스카이(SKY_BREEZE): 흰 글자(on-primary #ffffff)가 primary #2f74d0·primary-hover #2866bc 바탕 위에서 4.5:1 이상이다(PM 변경, 표 계산)', () => {
        expect(SKY.on.toLowerCase()).toBe('#ffffff');
        expect(SKY.primary).toBe('#2f74d0');
        expect(SKY.hover).toBe('#2866bc');
        expect(contrastRatio('rgb(255, 255, 255)', `rgb(${hexColor(SKY.primary).slice(0, 3).join(', ')})`), 'on-primary/primary').toBeGreaterThanOrEqual(4.5);
        expect(contrastRatio('rgb(255, 255, 255)', `rgb(${hexColor(SKY.hover).slice(0, 3).join(', ')})`), 'on-primary/primary-hover').toBeGreaterThanOrEqual(4.5);
    });

    for (const def of DEFS) {
        test(`${def.name}: 화면의 기본 버튼(모달 적용 버튼)이 primary 바탕·on-primary 글자로 그려지고 4.5:1(Mint는 기존 값), "변경"이 읽힌다`, async ({ page }) => {
            const { tile, d } = await openModal(page, { theme: def.code });
            await radioOf(d, def.code === 'SKY_BREEZE' ? nm('PEACH_BLOSSOM') : nm('SKY_BREEZE')).click();
            const apply = applyOf(d);
            await expect(apply).toHaveText(BUY);
            const [bg, fg] = await apply.evaluate((el) => [getComputedStyle(el).backgroundColor, getComputedStyle(el).color]);
            expect(is(bg, def.primary), `${def.name} 버튼 바탕 ${bg} 기대 ${def.primary}`).toBe(true);
            expect(is(fg, def.on), `${def.name} 버튼 글자 ${fg} 기대 ${def.on}`).toBe(true);
            if (def.code !== 'MINT_TERMINAL') expect(await contrastOf(apply)).toBeGreaterThanOrEqual(4.5);
            await expectTheme(d, def, '모달 안(모달·알림창도 같은 테마)');
            await button(d, CLOSE).click();
            await expect(d).toHaveCount(0);
            const ratio = await contrastOf(text(tile, '변경'));
            expect(ratio, `"변경" 대비 ${ratio.toFixed(2)}`).toBeGreaterThanOrEqual(4.5);
        });
    }

    for (const def of DEFS) {
        test(`${def.name}: 닉네임 컬러 선샤인 옐로(가장 밝은 값)를 같이 써도 닉네임이 읽힌다(15)`, async ({ page }) => {
            await openMypage(page, { theme: def.code, color: 'SUNSHINE_YELLOW' });
            await expectTheme(page, def, '마이페이지');
            const els = nickEls(page.locator('main'), ME.nickname);
            await expect(els.first()).toBeVisible();
            const color = await els.first().evaluate((el) => getComputedStyle(el).color);
            expect(is(color, '#854d0e'), `닉네임 글자색 ${color}`).toBe(true);
            const ratio = await contrastOf(els);
            expect(ratio, `대비 ${ratio.toFixed(2)}`).toBeGreaterThanOrEqual(4.5);
        });
    }
});

test.describe('8. 모든 로그인 후 화면에 적용', () => {
    const ROUTES: [string, string][] = [
        ['홈', '/home'],
        ['마이페이지', '/mypage'],
        ['내 학습', '/my-learning'],
        ['탐색', '/explore'],
        ['스터디 상세', '/study/study-1'],
        ['문제 풀이', '/study/study-1/quiz/deeps-1'],
        ['문제 만들기(편집기)', '/study/study-1/create-quiz'],
    ];
    for (const def of DEFS) {
        test(`${def.name}: ${ROUTES.map(([n]) => n).join('·')} 모두 같은 테마, 고정색은 그대로`, async ({ page }) => {
            await resetFakes(myFakes({ theme: def.code, extra: {
                        ...editorState,
                        studies: [FAKE_STUDY],
                        responses: {
                            ...editorState.responses,
                            '/studies/study-1/members': [{ id: 'user-1', nickname: ME.nickname, profileImageUrl: '', isHost: false, totalLikesReceived: 0, activityLogs: [] }],
                            '/studies/study-1/deeps': [],
                        },
                    } }));
            await page.setViewportSize({ width: 1280, height: 900 });
            await signIn(page);
            for (const [name, path] of ROUTES) {
                await page.goto(path);
                await expect(page.getByRole('banner').first(), `${name} 화면`).toBeVisible({ timeout: 15_000 });
                await expectTheme(page, def, name);
                await expectFixed(page, name);
            }
        });
    }
});

// ═════════════════════════════════════════════════════════════
// 9. 유지·로그아웃·첫 화면 전·허용 목록(완료 조건 7·10, T10)
// ═════════════════════════════════════════════════════════════
const normalize = (v: string) => v.toLowerCase().replace(/[^a-z]/g, '');
const dumpStorage = (page: Page) => page.evaluate(() => Object.fromEntries(Object.entries(localStorage)));
const kebab = (code: string) => code.toLowerCase().replace(/_/g, '-');

/** 서버 값 SKY_BREEZE로 열어 Sky가 저장소에 든 항목을 찾고, 그 모양으로 다른 테마 값을 만드는 함수를 돌려준다 */
async function learnStorage(page: Page) {
    await openMypage(page, { theme: 'SKY_BREEZE' });
    await expectTheme(page, SKY, '서버 값으로 맞춤');
    let found: [string, string] | undefined;
    await expect
        .poll(
            async () => {
                found = Object.entries(await dumpStorage(page)).find(([, v]) => normalize(v).includes('skybreeze'));
                return !!found;
            },
            { message: '서버 값(SKY_BREEZE)에 맞춘 값이 localStorage에 있어야 한다(T10)', timeout: 10_000 },
        )
        .toBe(true);
    const [key, observed] = found!;
    const valueFor = (code: string) => {
        if (observed.includes('SKY_BREEZE')) return observed.replace('SKY_BREEZE', code);
        if (observed.includes('sky-breeze')) return observed.replace('sky-breeze', kebab(code));
        throw new Error(`저장 값 모양을 모른다: ${observed}`);
    };
    return { key, valueFor };
}
const setStored = (page: Page, key: string, value: string) => page.evaluate(([k, v]) => localStorage.setItem(k, v), [key, value]);
/** 앱 JS를 전부 막은 화면에서 테마가 이미 적용돼 있는지(= 첫 화면 전 스크립트) */
async function blockAppScripts(page: Page) {
    await page.route('**/*.js', (route) => route.abort());
}

test.describe('9. 유지·첫 화면 전 적용·허용 목록·로그아웃', () => {
    test('적용하면 저장소에 그 테마가 들고(서버 값과 일치), 다른 탭(새 페이지)에서도 같은 테마로 열린다', async ({ page, context }) => {
        const { d } = await openModal(page, { owned: ['LAVENDER_STUDY'] });
        const before = await dumpStorage(page);
        await radioOf(d, nm('LAVENDER_STUDY')).click();
        await applyOf(d).click();
        await expect(d).toHaveCount(0, { timeout: 10_000 });
        await expect
            .poll(async () => Object.entries(await dumpStorage(page)).some(([k, v]) => normalize(v).includes('lavenderstudy') && before[k] !== v), { message: '저장소 값', timeout: 5_000 })
            .toBe(true);
        expect(((await readFakes()).user as { serviceTheme: string }).serviceTheme).toBe('LAVENDER_STUDY');
        const other = await context.newPage();
        await other.goto('/home');
        await expect(other.getByRole('banner').first()).toBeVisible({ timeout: 15_000 });
        await expectTheme(other, defOf('LAVENDER_STUDY'), '다른 탭');
    });

    test('첫 화면 전: 앱 JS 없이도 저장된 테마가 이미 적용돼 있고(서버 응답이 늦어도), 저장소가 없으면 기본 테마', async ({ page }) => {
        const { key, valueFor } = await learnStorage(page);
        await patchFakes({ delays: { 'GET /users/me': 5_000 } });
        await blockAppScripts(page);
        await setStored(page, key, valueFor('PEACH_BLOSSOM'));
        await page.goto('/mypage', { waitUntil: 'load' });
        await expectTheme(page, defOf('PEACH_BLOSSOM'), '저장된 값(앱 JS 없음)');
        await page.evaluate((k) => localStorage.removeItem(k), key);
        await page.reload({ waitUntil: 'load' });
        await expectTheme(page, MINT, '저장소 없음(앱 JS 없음)');
    });

    test('서버 값이 이긴다: 저장소 Sky + 서버 Mint → Mint(남은 값이 다음 사용자에게 안 번짐), 저장소 Mint + 서버 Lavender → Lavender', async ({ page }) => {
        const { key, valueFor } = await learnStorage(page);
        await resetFakes(myFakes({ theme: 'MINT_TERMINAL' }));
        await setStored(page, key, valueFor('SKY_BREEZE'));
        await page.reload();
        await expect(heading(page, ME.nickname, 2)).toBeVisible({ timeout: 15_000 });
        await expectTheme(page, MINT, '서버 Mint');
        await expect
            .poll(async () => Object.values(await dumpStorage(page)).some((v) => normalize(v).includes('skybreeze')), { message: '저장소의 Sky는 서버 값으로 바뀌어야 한다', timeout: 5_000 })
            .toBe(false);
        await resetFakes(myFakes({ theme: 'LAVENDER_STUDY' }));
        await setStored(page, key, valueFor('MINT_TERMINAL'));
        await page.reload();
        await expect(heading(page, ME.nickname, 2)).toBeVisible({ timeout: 15_000 });
        await expectTheme(page, defOf('LAVENDER_STUDY'), '서버 Lavender');
    });

    test('허용 목록 밖: 저장소의 이상한 값은 기본 테마로 보이고 html 속성·저장소에 그대로 퍼지지 않는다', async ({ page }) => {
        const { key } = await learnStorage(page);
        await patchFakes({ delays: { 'GET /users/me': 5_000 } });
        await blockAppScripts(page);
        for (const bad of ['"><img src=x onerror=alert(1)>', 'NOPE_THEME', 'sky-breeze;color:red', '__proto__', '']) {
            await setStored(page, key, bad);
            await page.goto('/mypage', { waitUntil: 'load' });
            await expectTheme(page, MINT, `저장값 ${JSON.stringify(bad)}`);
            if (bad) {
                const attrs = await page.evaluate(() => {
                    const out: string[] = [];
                    for (const el of [document.documentElement, document.body]) for (const a of Array.from(el.attributes)) out.push(`${a.name}=${a.value}`);
                    return out.join(' ');
                });
                expect(attrs, `html·body 속성에 ${bad}가 없다`).not.toContain(bad);
            }
        }
    });

    test('허용 목록 밖: 서버가 이상한 서비스 테마를 줘도 기본 테마이고 속성에 그대로 나오지 않는다', async ({ page }) => {
        const bad = 'EVIL"><img src=x onerror=alert(1)>';
        await openMypage(page, { rawServiceTheme: bad });
        await expectTheme(page, MINT, '서버 값 이상');
        await page.waitForTimeout(500);
        const attrs = await page.evaluate(() => {
            const out: string[] = [];
            for (const el of [document.documentElement, document.body]) for (const a of Array.from(el.attributes)) out.push(`${a.name}=${a.value}`);
            return out.join(' ');
        });
        expect(attrs).not.toContain('EVIL');
        expect(Object.values(await dumpStorage(page)).join(' ')).not.toContain('EVIL');
        await expect(page.getByRole('alert').filter({ hasText: /\S/ })).toHaveCount(0);
    });

    test('로그아웃하면 /login은 기본 테마이고 저장소에서 이전 테마가 지워진다, 다음 사용자(기본 테마)로 로그인하면 이전 테마가 남지 않는다', async ({ page }) => {
        await openMypage(page, { theme: 'LAVENDER_STUDY' });
        await expectTheme(page, defOf('LAVENDER_STUDY'), '로그아웃 전');
        await expect
            .poll(async () => Object.values(await dumpStorage(page)).some((v) => normalize(v).includes('lavenderstudy')), { message: '저장소에 Lavender', timeout: 10_000 })
            .toBe(true);
        const logout = button(page, LOGOUT);
        await waitHydrated(logout);
        await logout.click();
        await expect(page).toHaveURL(`${BROWSER_URL}/login`, { timeout: 10_000 });
        await expectTheme(page, MINT, '/login');
        expect(Object.values(await dumpStorage(page)).some((v) => normalize(v).includes('lavenderstudy')), '저장소에 이전 테마가 남음').toBe(false);
        await page.reload();
        await expectTheme(page, MINT, '/login 새로고침');
        // 다음 사용자: 기본 테마
        await resetFakes(myFakes({ theme: 'MINT_TERMINAL' }));
        await signIn(page);
        await page.goto('/mypage');
        await expect(heading(page, '마이페이지', 1)).toBeVisible();
        await expectTheme(page, MINT, '다음 사용자');
    });

    test('로그인 전 화면(/login)은 기본 테마다', async ({ page }) => {
        await resetFakes(myFakes({ theme: 'MINT_TERMINAL' }));
        await page.goto('/login');
        await expect(page.getByRole('button', { name: /Google/ })).toBeVisible();
        await expectTheme(page, MINT, '/login');
        await expectFixed(page, '/login');
    });
});

// ═════════════════════════════════════════════════════════════
// 10. 기본 테마 보호(완료 조건 7)
// ═════════════════════════════════════════════════════════════
test.describe('10. 기본 테마 보호', () => {
    test('기본 테마(MINT_TERMINAL) 사용자(새 백엔드)의 홈은 테마 기능이 없는 옛 백엔드 화면과 계산된 색이 모두 같다', async ({ page }) => {
        await page.setViewportSize({ width: 1280, height: 900 });
        await page.emulateMedia({ reducedMotion: 'reduce' });
        await signIn(page);
        const shoot = async (o: MyOptions) => {
            await resetFakes(myFakes({ ...o, tx: OLD_TX }));
            await page.goto('/home');
            await expect(page.getByRole('banner').first()).toBeVisible({ timeout: 15_000 });
            await page.waitForLoadState('networkidle');
            await page.evaluate(() => document.fonts.ready.then(() => undefined));
            return collectColors(page);
        };
        const old = await shoot({ api: false });
        await expectTheme(page, MINT, '옛 백엔드');
        const now = await shoot({ theme: 'MINT_TERMINAL' });
        await expectTheme(page, MINT, '새 백엔드 Mint');
        expect(Object.keys(now), '요소 수').toEqual(Object.keys(old));
        const diffs = Object.keys(old).filter((k) => JSON.stringify(old[k]) !== JSON.stringify(now[k]));
        expect(diffs.map((k) => `${k} ${JSON.stringify(old[k])} → ${JSON.stringify(now[k])}`), '색이 다른 요소').toEqual([]);
    });
});

// ═════════════════════════════════════════════════════════════
// 11~12. 읽기 실패·읽는 중·구버전
// ═════════════════════════════════════════════════════════════
test.describe('11. 읽기 실패·읽는 중', () => {
    test('읽는 중에는 테마 타일이 아직 없고 읽히면 그려진다', async ({ page }) => {
        await resetFakes(myFakes({ theme: 'SKY_BREEZE', extra: { delays: { 'GET /users/me/cosmetics': 2_500 } } }));
        await page.setViewportSize({ width: 1280, height: 900 });
        await signIn(page);
        await page.goto('/mypage');
        await expect(heading(page, ME.nickname, 2)).toBeVisible({ timeout: 15_000 });
        await expect(tileOf(page)).toHaveCount(0);
        await expect(text(page, TILE_FAILED)).toHaveCount(0);
        await expect(tileOf(page)).toHaveCount(1, { timeout: 10_000 });
    });

    for (const code of [500, 503]) {
        test(`읽기 ${code}: 두 타일에 "불러오지 못했어요."와 [다시 시도], 앱은 기본 테마, 다른 카드는 그대로, 테마 타일 [다시 시도]로 복구`, async ({ page }) => {
            await openMypage(page, { noServiceTheme: true, extra: { errors: { 'GET /users/me/cosmetics': nest(code) } } });
            await expect(text(page, TILE_FAILED)).toHaveCount(2, { timeout: 15_000 });
            await expect(tileOf(page)).toHaveCount(0);
            await expect(heading(page, ME.nickname, 2)).toBeVisible();
            await expect(heading(page, HISTORY_TITLE)).toBeVisible();
            await expect(text(page, EMAIL)).toBeVisible();
            await expect(text(page, '연속 학습')).toBeVisible();
            await expectTheme(page, MINT, '읽기 실패');
            const box = await boxOf(page, text(page, TILE_LABEL));
            const retry = button(box, RETRY);
            await expect(retry).toHaveCount(1);
            await waitHydrated(retry);
            await patchFakes({ errors: { 'GET /users/me/cosmetics': null } });
            await retry.click();
            await expect(tileOf(page)).toContainText(nm('MINT_TERMINAL'), { timeout: 10_000 });
        });
    }
});

test.describe('12. 구버전 백엔드(새 응답 없음)', () => {
    test('테마 타일이 없고 "서비스 테마"도 없고 오류 글도 없으며 화면은 기본 테마다', async ({ page }) => {
        await openMypage(page, { api: false });
        await page.waitForTimeout(1_000);
        await expect(tileOf(page)).toHaveCount(0);
        await expect(page.getByText(TILE_LABEL)).toHaveCount(0);
        await expect(text(page, TILE_FAILED)).toHaveCount(0);
        await expect(page.getByRole('alert').filter({ hasText: /\S/ })).toHaveCount(0);
        await expect(heading(page, ME.nickname, 2)).toBeVisible();
        await expect(heading(page, HISTORY_TITLE)).toBeVisible();
        await expect(text(page, '연속 학습')).toBeVisible();
        await expectTheme(page, MINT, '옛 백엔드');
    });
});

// ═════════════════════════════════════════════════════════════
// 14. 코인 내역
// ═════════════════════════════════════════════════════════════
test.describe('14. 코인 내역', () => {
    test('이유 THEME_PURCHASE는 "서비스 테마 구매"·"−5"이고 "코인 사용"이 아니다', async ({ page }) => {
        await openMypage(page, { theme: 'SKY_BREEZE', balance: 19, tx: [txRow('tx-2', -5, 'THEME_PURCHASE', 19, 5), ...OLD_TX] });
        const card = await boxOf(page, heading(page, HISTORY_TITLE));
        const row = card.getByRole('listitem').filter({ hasText: PURCHASE_REASON });
        await expect(row).toHaveCount(1, { timeout: 10_000 });
        await expect(row).toContainText(/[−-]5(?!\d)/);
        await expect(card.getByText('코인 사용')).toHaveCount(0);
    });
});

// ═════════════════════════════════════════════════════════════
// 13. 320px
// ═════════════════════════════════════════════════════════════
test.describe('13. 320px', () => {
    test('타일 줄: 가로 스크롤 없음, 한 줄에 하나(컬러 → 테마 → 연속 학습 순), 타일 44px 이상', async ({ page }) => {
        const tile = await openTile(page, { theme: 'MIDNIGHT_CODER' }, 320, 568);
        expect(await pageOverflow(page)).toBeLessThanOrEqual(0);
        const a = await rect(colorTileOf(page));
        const b = await rect(tile);
        const c = await rect(await boxOf(page, text(page, '연속 학습')));
        expect(a.y, '컬러가 위').toBeLessThan(b.y);
        expect(b.y, '테마가 가운데').toBeLessThan(c.y);
        expect(b.x + b.width, '타일이 화면 안').toBeLessThanOrEqual(320 + 0.5);
        expect(b.height).toBeGreaterThanOrEqual(44);
        await expect(tile).toContainText(nm('MIDNIGHT_CODER'));
    });

    test('모달·미리보기: 가로 스크롤 없음, 8칸이 줄바꿈되고 이름이 잘리지 않으며 칸 44px 이상, 견본이 모달 안에 있고, 하단 버튼이 겹치지 않고 화면 안에 보인다', async ({ page }) => {
        const { d } = await openModal(page, { theme: 'MINT_TERMINAL' }, 320, 568);
        expect(await pageOverflow(page)).toBeLessThanOrEqual(0);
        const dr = await rect(d);
        expect(dr.x).toBeGreaterThanOrEqual(-0.5);
        expect(dr.x + dr.width).toBeLessThanOrEqual(320 + 0.5);
        const ys = new Set<number>();
        for (const [i, def] of DEFS.entries()) {
            const radio = radios(d).nth(i);
            await radio.scrollIntoViewIfNeeded();
            const r = await rect(radio);
            ys.add(Math.round(r.y + (await d.evaluate((el) => el.scrollTop))));
            expect(r.width, `${def.name} 폭`).toBeGreaterThanOrEqual(44);
            expect(r.height, `${def.name} 높이`).toBeGreaterThanOrEqual(44);
            expect(r.x, `${def.name} 왼쪽`).toBeGreaterThanOrEqual(dr.x - 0.5);
            expect(r.x + r.width, `${def.name} 오른쪽`).toBeLessThanOrEqual(dr.x + dr.width + 0.5);
            const clipped = await radio.evaluate((el) =>
                Array.from(el.querySelectorAll('*')).filter((e) => {
                    const x = e as HTMLElement;
                    return x.innerText?.trim() && x.scrollWidth > x.clientWidth + 1 && getComputedStyle(x).overflow !== 'visible';
                }).length,
            );
            expect(clipped, `${def.name} 글이 잘림`).toBe(0);
            // #215: 고른 칸 체크 원(aria-hidden 장식)은 설계 3-3절대로 칸 오른쪽 위 모서리에 걸친다. 글(글자가 있는 요소)만 칸 안이어야 하고, 체크 원도 모달 밖으로는 안 나간다
            const over = await radio.evaluate(
                (el, w) => Array.from(el.querySelectorAll('*')).some((e) => (e.textContent ?? '').trim() !== '' && !e.closest('[aria-hidden="true"]') && e.getBoundingClientRect().right > w + 0.5),
                r.x + r.width,
            );
            expect(over, `${def.name} 안 글이 칸 밖으로 넘침`).toBe(false);
            const outOfDialog = await radio.evaluate((el, right) => Array.from(el.querySelectorAll('*')).some((e) => e.getBoundingClientRect().right > right + 0.5), dr.x + dr.width);
            expect(outOfDialog, `${def.name} 칸 안 요소가 모달 밖으로 나감`).toBe(false);
        }
        expect(ys.size, '여러 줄로 줄바꿈').toBeGreaterThanOrEqual(3);
        // 미리보기 견본이 모달 폭 안
        await radioOf(d, nm('CYBER_YELLOW')).click();
        const preview = previewOf(d);
        await preview.scrollIntoViewIfNeeded();
        const pr = await rect(preview);
        expect(pr.x).toBeGreaterThanOrEqual(dr.x - 0.5);
        expect(pr.x + pr.width).toBeLessThanOrEqual(dr.x + dr.width + 0.5);
        expect(await preview.evaluate((el) => el.scrollWidth <= el.clientWidth + 1), '견본 안이 넘치지 않음').toBe(true);
        // 하단 버튼
        const apply = applyOf(d);
        const close = button(d, CLOSE);
        await expect(apply).toBeVisible();
        const ar = await rect(apply);
        const cr = await rect(close);
        expect(ar.height).toBeGreaterThanOrEqual(44);
        expect(cr.height).toBeGreaterThanOrEqual(44);
        const overlap = !(ar.x + ar.width <= cr.x || cr.x + cr.width <= ar.x || ar.y + ar.height <= cr.y || cr.y + cr.height <= ar.y);
        expect(overlap, '버튼이 겹침').toBe(false);
        expect(await apply.evaluate((el) => el.scrollWidth <= el.clientWidth + 1 && el.scrollHeight <= el.clientHeight + 1), '적용 버튼 글이 잘림').toBe(true);
        await d.evaluate((el) => el.scrollTo(0, 0));
        const top = await rect(apply);
        expect(top.y + top.height, '적용 버튼이 화면 안').toBeLessThanOrEqual(568 + 0.5);
        expect(top.y).toBeGreaterThanOrEqual(0);
        expect(await pageOverflow(page)).toBeLessThanOrEqual(0);
    });

    test('다른 테마(Sky)로 바뀐 뒤에도 320px에서 가로 스크롤이 없다', async ({ page }) => {
        await openTile(page, { theme: 'SKY_BREEZE' }, 320, 568);
        expect(await pageOverflow(page)).toBeLessThanOrEqual(0);
    });
});

// ═════════════════════════════════════════════════════════════
// 3-2. 미리보기 견본 v2(docs/stage3-12-preview-v2.md 6절 완료 조건 1~16, 채점 줄은 팀장 결정으로 없음)
// ═════════════════════════════════════════════════════════════
// 견본은 모달 안의 [aria-hidden="true"][data-theme] 요소다. 탭은 글이 "문제"·"답변"인 요소이고 마우스로만 바뀐다.
// 색은 그려진 계산값으로 본다(견본 요소 안에 시험용 상자를 두고 토큰 값을 읽음). 클래스 이름·구조는 보지 않는다(하드코딩 검사 제외).
type PNode = { bg: string; bc: string; bw: number; color: string; shadow: string; underline: boolean };
/** 견본 안에서 글이 정확히 label인 가장 안쪽 "보이는" 요소마다, 자신부터 견본 바로 안쪽까지 올라가는 계산 값 목록 */
const paint = (preview: Locator, label: string) =>
    preview.first().evaluate((root, label) => {
        const norm = (t: string | null) => (t ?? '').replace(/\s+/g, ' ').trim();
        const all = Array.from(root.querySelectorAll('*')).filter((el) => norm(el.textContent) === label && !Array.from(el.children).some((c) => norm(c.textContent) === label));
        const out: PNode[][] = [];
        for (const el of all) {
            const r = el.getBoundingClientRect();
            if (r.width <= 0 || r.height <= 0 || getComputedStyle(el).visibility !== 'visible') continue;
            const chain: PNode[] = [];
            for (let e: Element | null = el; e && e !== root; e = e.parentElement) {
                const s = getComputedStyle(e);
                chain.push({ bg: s.backgroundColor, bc: s.borderTopColor, bw: parseFloat(s.borderTopWidth), color: s.color, shadow: s.boxShadow, underline: s.textDecorationLine.includes('underline') });
            }
            out.push(chain);
        }
        return out;
    }, label);
const clear = (c: string) => toSrgb(c)[3] === 0;
const bgOf = (chain: PNode[]) => chain.find((n) => !clear(n.bg))?.bg ?? 'rgba(0, 0, 0, 0)';
const rowOf = (chain: PNode[]) => chain.find((n) => n.bw > 0) ?? null;
const sameStr = (a: string, b: string) => sameRgba(a, toSrgb(b));
const hasUnderline = (chain: PNode[]) => chain.some((n) => n.underline);
const anyUnderline = (preview: Locator) =>
    preview.first().evaluate((root) => {
        const hit: string[] = [];
        for (const el of Array.from(root.querySelectorAll('*'))) {
            for (let e: Element | null = el; e && e !== root.parentElement; e = e.parentElement) {
                if (getComputedStyle(e).textDecorationLine.includes('underline')) {
                    hit.push((el.textContent ?? '').trim().slice(0, 20));
                    break;
                }
            }
        }
        return hit.filter(Boolean);
    });
/** 탭(글이 label인 가장 안쪽 보이는 요소와, 글이 같은 채로 올라가는 조상들)의 글색·밑줄 막대(::after)·높이 */
const tabInfo = (preview: Locator, label: string) =>
    preview.first().evaluate((root, label) => {
        const norm = (t: string | null) => (t ?? '').replace(/\s+/g, ' ').trim();
        const el = Array.from(root.querySelectorAll('*')).find((e) => norm(e.textContent) === label && !Array.from(e.children).some((c) => norm(c.textContent) === label) && e.getBoundingClientRect().width > 0);
        if (!el) return null;
        const chain: Element[] = [el];
        while (chain[chain.length - 1].parentElement && chain[chain.length - 1].parentElement !== root && norm(chain[chain.length - 1].parentElement!.textContent) === label) chain.push(chain[chain.length - 1].parentElement!);
        let bar: string | null = null;
        for (const e of chain) {
            const a = getComputedStyle(e, '::after');
            if (a.content !== 'none' && a.content !== 'normal' && parseFloat(a.height) > 0 && parseFloat(a.width) > 0 && a.backgroundColor !== 'rgba(0, 0, 0, 0)') bar = a.backgroundColor;
        }
        const top = chain[chain.length - 1];
        return {
            color: getComputedStyle(el).color,
            bar,
            height: top.getBoundingClientRect().height,
            tag: el.tagName,
            focusable: chain.some((e) => e.matches('button, a, input, textarea, select, [tabindex], [role]')),
            inInert: !!el.closest('[inert]'),
        };
    }, label);
async function expectActive(preview: Locator, label: string, def: Def, active: boolean) {
    const strong = await tok(preview, 'primary-strong');
    const primary = await tok(preview, 'primary');
    await expect
        .poll(async () => {
            const t = await tabInfo(preview, label);
            if (!t) return 'missing';
            const isActive = sameStr(t.color, strong) && t.bar !== null && sameStr(t.bar, primary);
            const isInactive = t.bar === null && !sameStr(t.color, strong);
            return active ? (isActive ? 'on' : `off(color ${t.color}, bar ${t.bar})`) : isInactive ? 'off' : `on(color ${t.color}, bar ${t.bar})`;
        }, { message: `${def.name} 탭 "${label}" ${active ? '활성(글색 primary-strong + primary 밑줄 막대)' : '비활성(밑줄 막대 없음, 글색이 primary-strong 아님)'}`, timeout: 5_000 })
        .toBe(active ? 'on' : 'off');
}
const tabClick = (preview: Locator, label: string) => text(preview, label).first().click();
// #219: 견본 예시 글에는 "(테스트)" 표기가 없다(완료 조건 그대로의 문구).
const QUIZ_TITLE = '변수 선언 문제';
const ANSWER_AUTHOR = '하늘';
const QUIZ_TEXTS = ['객관식', QUIZ_TITLE, '내 선택', '정답', '오답', '저장하기'];
const ANSWER_TEXTS = [ANSWER_AUTHOR, '정답', '추천 3', 'O', 'X', '댓글 등록'];
async function expectShowing(preview: Locator, tab: '문제' | '답변') {
    const [mine, other] = tab === '문제' ? [QUIZ_TEXTS, [ANSWER_AUTHOR, '추천 3', '댓글 등록']] : [ANSWER_TEXTS, ['객관식', QUIZ_TITLE, '내 선택', '저장하기']];
    await expect.poll(async () => (await paint(preview, mine[mine.length - 1])).length, { message: `${tab} 패널이 보임`, timeout: 5_000 }).toBeGreaterThan(0);
    for (const t of mine) expect((await paint(preview, t)).length, `${tab} 패널 글 "${t}"이 보임`).toBeGreaterThan(0);
    for (const t of other) expect((await paint(preview, t)).length, `${tab} 탭에서 다른 패널 글 "${t}"은 안 보임`).toBe(0);
}
const overflowOf = (preview: Locator) =>
    preview.first().evaluate((root) => {
        const pr = root.getBoundingClientRect();
        const outside: string[] = [];
        const clipped: string[] = [];
        for (const el of Array.from(root.querySelectorAll('*'))) {
            const r = el.getBoundingClientRect();
            if (r.width <= 0 && r.height <= 0) continue;
            if (r.right > pr.right + 0.5 || r.left < pr.left - 0.5) outside.push(`${(el.textContent ?? '').trim().slice(0, 16)}(${Math.round(r.left - pr.left)}~${Math.round(r.right - pr.left)}/${Math.round(pr.width)})`);
            const s = getComputedStyle(el);
            if (s.textOverflow !== 'ellipsis' && s.overflow !== 'visible' && (el as HTMLElement).scrollWidth > (el as HTMLElement).clientWidth + 1 && (el.textContent ?? '').trim()) clipped.push((el.textContent ?? '').trim().slice(0, 16));
        }
        return { scroll: (root as HTMLElement).scrollWidth - (root as HTMLElement).clientWidth, outside, clipped };
    });

test.describe('3-2. 미리보기 견본 v2', () => {
    test('조건 1·2: 처음엔 "문제" 탭이 활성이고 문제 패널만 보인다. "답변"을 누르면 바뀌고 다시 "문제"를 누르면 돌아온다. 칸을 골라도 탭은 유지되고 모달을 다시 열면 "문제"다', async ({ page }) => {
        const { tile, d } = await openModal(page, { theme: 'SKY_BREEZE', owned: ['LAVENDER_STUDY'] });
        const preview = previewOf(d);
        await expect(preview).toHaveCount(1);
        await expectActive(preview, '문제', SKY, true);
        await expectActive(preview, '답변', SKY, false);
        await expectShowing(preview, '문제');
        await tabClick(preview, '답변');
        await expectActive(preview, '답변', SKY, true);
        await expectActive(preview, '문제', SKY, false);
        await expectShowing(preview, '답변');
        await radioOf(d, nm('LAVENDER_STUDY')).click();
        await expectActive(preview, '답변', defOf('LAVENDER_STUDY'), true);
        await expectShowing(preview, '답변');
        await tabClick(preview, '문제');
        await expectActive(preview, '문제', defOf('LAVENDER_STUDY'), true);
        await expectShowing(preview, '문제');
        await tabClick(preview, '답변');
        await button(d, CLOSE).click();
        await expect(d).toHaveCount(0);
        await tile.click();
        const again = previewOf(modalOf(page));
        await expectActive(again, '문제', defOf('LAVENDER_STUDY'), true);
        await expectShowing(again, '문제');
    });

    test('조건 3: 탭을 눌러도 요청이 없고(화면·백엔드), 화면 테마·저장소·보유·적용·코인이 그대로다', async ({ page }) => {
        const { d } = await openModal(page, { theme: 'LAVENDER_STUDY' });
        await headerBalance(page, BALANCE);
        await page.waitForLoadState('networkidle');
        const requests: string[] = [];
        page.on('request', (r) => requests.push(`${r.method()} ${new URL(r.url()).pathname}`));
        const htmlTheme = () => page.evaluate(() => document.documentElement.getAttribute('data-theme'));
        const before = { html: await htmlTheme(), store: await page.evaluate(() => JSON.stringify(Object.entries(localStorage).sort())), calls: (await readFakes()).calls.length };
        const preview = previewOf(d);
        for (const label of ['답변', '문제', '답변', '답변', '문제']) {
            await tabClick(preview, label);
            await expectActive(preview, label, defOf('LAVENDER_STUDY'), true);
        }
        await page.waitForTimeout(500);
        expect(requests, '탭을 누른 뒤 생긴 요청').toEqual([]);
        expect(await htmlTheme(), 'html data-theme').toBe(before.html);
        expect(await page.evaluate(() => JSON.stringify(Object.entries(localStorage).sort())), '저장소').toBe(before.store);
        expect((await readFakes()).calls.length, '백엔드 호출 수').toBe(before.calls);
        expect(await backendCalls('POST', PURCHASE)).toEqual([]);
        expect(await backendCalls('PUT', APPLY_PATH)).toEqual([]);
        await expectTheme(page, defOf('LAVENDER_STUDY'), '탭을 누른 뒤 화면');
        await headerBalance(page, BALANCE);
        await expect(radioOf(d, nm('LAVENDER_STUDY'))).toHaveAttribute('aria-checked', 'true');
    });

    test('조건 4·15: 견본 안에 포커스 가능 요소가 없고 두 패널이 inert이며, 탭은 키보드(Tab·Enter·Space·방향키)로 바뀌지 않는다', async ({ page }) => {
        const { d } = await openModal(page, { theme: 'MIDNIGHT_CODER' });
        const preview = previewOf(d);
        expect(await preview.locator('button, a, input, textarea, select, [tabindex]').count(), '견본 안 포커스 가능 요소').toBe(0);
        for (const label of ['문제', '답변']) {
            const t = await tabInfo(preview, label);
            expect(t, `탭 ${label}`).not.toBeNull();
            expect(t!.focusable, `탭 ${label}은 button·role·tabindex가 아님`).toBe(false);
            expect(t!.inInert, `탭 ${label}은 inert 안이 아님(눌려야 함)`).toBe(false);
        }
        for (const tab of ['문제', '답변'] as const) {
            await tabClick(preview, tab);
            for (const label of tab === '문제' ? ['저장하기'] : ['댓글 등록']) {
                const chains = await paint(preview, label);
                expect(chains.length, label).toBeGreaterThan(0);
                expect(await text(preview, label).first().evaluate((el) => !!el.closest('[inert]')), `${tab} 패널의 "${label}"은 inert 안`).toBe(true);
            }
        }
        await tabClick(preview, '문제');
        await radioOf(d, nm('MIDNIGHT_CODER')).focus();
        const keys = ['Enter', 'Space', 'ArrowRight', 'ArrowLeft', 'Tab', 'Tab', 'Shift+Tab', 'Home', 'End'];
        for (const k of keys) {
            await page.keyboard.press(k);
            expect(await page.evaluate(() => !!document.activeElement?.closest('[aria-hidden="true"][data-theme]')), `${k} 뒤 포커스가 견본 안`).toBe(false);
        }
        await expectActive(preview, '문제', defOf('MIDNIGHT_CODER'), true);
        await expectActive(preview, '답변', defOf('MIDNIGHT_CODER'), false);
        expect(await radios(d).evaluateAll((els) => els.filter((e) => (e as HTMLElement).tabIndex >= 0).length), '칸 목록은 그대로 하나만 tab 정류장').toBe(1);
    });

    test('조건 6: 견본 바깥의 data-theme는 고른 칸의 slug이고 8종 모두 문제·답변 패널의 색 쓰임이 고른 칸 토큰이다', async ({ page }) => {
        const { d } = await openModal(page);
        const preview = previewOf(d);
        const slugs: Record<string, string> = { MINT_TERMINAL: 'mint-terminal', SKY_BREEZE: 'sky-breeze', MIDNIGHT_CODER: 'midnight-coder', LAVENDER_STUDY: 'lavender-study', PEACH_BLOSSOM: 'peach-blossom', CYBER_YELLOW: 'cyber-yellow', ROSE_GARDEN: 'rose-garden', FOREST_MOCHA: 'forest-mocha' };
        let firstPostBg: string | undefined;
        let firstPostColor: string | undefined;
        for (const def of DEFS) {
            await radioOf(d, def.name).click();
            await expect(preview, `${def.name} data-theme`).toHaveAttribute('data-theme', slugs[def.code]);
            await expectTheme(preview, def, `견본(${def.name})`);
            const t = (n: string) => tok(preview, n);
            const [primary, strong, subtle, soft, on, surface, err, errSubtle, errHover, inverse] = await Promise.all(['primary', 'primary-strong', 'primary-subtle', 'primary-soft', 'on-primary', 'surface', 'error', 'error-subtle', 'error-hover', 'inverse'].map(t));
            const at = `${def.name}`;
            // 문제 패널
            await tabClick(preview, '문제');
            await expectShowing(preview, '문제');
            const save = (await paint(preview, '저장하기'))[0];
            expect(sameStr(bgOf(save), primary), `${at} 저장하기 배경 ${bgOf(save)} 기대 primary ${primary}`).toBe(true);
            expect(sameStr(save[0].color, on), `${at} 저장하기 글 ${save[0].color} 기대 on-primary ${on}`).toBe(true);
            // Tailwind 4 그림자는 앞에 투명한 빈 층이 붙으므로 모든 층의 색을 보고 그중 하나가 primary-glow면 통과한다
            const shadowColors = save.flatMap((n) => n.shadow.match(/(?:rgba?|color|oklab)\([^)]*\)/g) ?? []);
            expect(shadowColors.length, `${at} 저장하기 그림자`).toBeGreaterThan(0);
            expect(shadowColors.some((c) => sameRgba(c, def.glow)), `${at} 저장하기 그림자 층 ${shadowColors.join(' | ')} 중 primary-glow ${def.glow} 없음`).toBe(true);
            const badge = (await paint(preview, '객관식'))[0];
            expect(sameStr(bgOf(badge), subtle) && sameStr(badge[0].color, strong), `${at} 유형 배지 배경 ${bgOf(badge)}·글 ${badge[0].color}`).toBe(true);
            const mine = rowOf((await paint(preview, '내 선택'))[0]);
            expect(mine, `${at} 고른 칸 줄`).not.toBeNull();
            expect(sameStr(mine!.bc, primary) && sameStr(mine!.bg, subtle), `${at} 고른 칸: 테두리 ${mine!.bc} 기대 primary, 배경 ${mine!.bg} 기대 primary-subtle`).toBe(true);
            expect(sameStr((await paint(preview, '내 선택'))[0][0].color, strong), `${at} "내 선택" 글색 primary-strong`).toBe(true);
            const right = (await paint(preview, '정답'))[0];
            expect(sameStr(bgOf(right), strong) && sameStr(right[0].color, surface), `${at} 정답 배지 배경 ${bgOf(right)} 글 ${right[0].color} 기대 primary-strong/surface`).toBe(true);
            expect(sameStr(rowOf(right)!.bc, primary), `${at} 정답 줄 테두리 primary`).toBe(true);
            const wrong = (await paint(preview, '오답'))[0];
            expect(sameStr(rowOf(wrong)!.bc, err) && sameStr(rowOf(wrong)!.bg, errSubtle) && sameStr(wrong[0].color, errHover), `${at} 오답 줄은 테마와 무관한 error 계열`).toBe(true);
            // 답변 패널
            await tabClick(preview, '답변');
            await expectShowing(preview, '답변');
            const rec = (await paint(preview, '추천 3'))[0];
            expect(sameStr(bgOf(rec), subtle) && sameStr(rec[0].color, strong), `${at} 추천 배경 ${bgOf(rec)} 글 ${rec[0].color} 기대 primary-subtle/primary-strong`).toBe(true);
            const tags = await paint(preview, '정답');
            expect(tags.some((c) => sameStr(bgOf(c), strong) && sameStr(c[0].color, surface)), `${at} 정답 배지(배경 primary-strong, 글 surface)`).toBe(true);
            const oChain = (await paint(preview, 'O'))[0];
            const oCell = rowOf(oChain);
            expect(oCell, `${at} O 칸`).not.toBeNull();
            expect(sameStr(oCell!.bc, soft) && sameStr(oCell!.bg, subtle) && sameStr(oChain[0].color, strong), `${at} O 칸: 테두리 ${oCell!.bc} 배경 ${oCell!.bg} 글 ${oChain[0].color}`).toBe(true);
            const post = (await paint(preview, '댓글 등록'))[0];
            // 실제 스터디 화면 AnswerComments의 "댓글 등록"은 테마 primary가 아니라 inverse 배경 + surface 글자라 6테마에서 같은 색이다
            expect(sameStr(bgOf(post), inverse) && sameStr(post[0].color, surface), `${at} 댓글 등록 배경 ${bgOf(post)} 기대 inverse ${inverse}, 글 ${post[0].color} 기대 surface ${surface}(테마와 상관없음)`).toBe(true);
            if (def !== DEFS[0]) expect(sameStr(bgOf(post), firstPostBg!) && sameStr(post[0].color, firstPostColor!), `${at} 댓글 등록은 첫 테마와 같은 색(배경 ${bgOf(post)}, 글 ${post[0].color})`).toBe(true);
            if (def === DEFS[0]) [firstPostBg, firstPostColor] = [bgOf(post), post[0].color];
        }
    });

    test('조건 7: 견본 마크업에 색 하드코딩(# 색, rgb( 직접 값, 팔레트 클래스, 인라인 색)이 없다', async ({ page }) => {
        const { d } = await openModal(page);
        const found = await previewOf(d).evaluate((root) => {
            const bad: string[] = [];
            const palette = /(?:^|[\s:!])-?(?:bg|text|border|ring|divide|outline|decoration|fill|stroke|shadow|from|via|to|accent|caret)-(?:red|orange|amber|yellow|lime|green|emerald|teal|cyan|sky|blue|indigo|violet|purple|fuchsia|pink|rose|slate|gray|zinc|neutral|stone|white|black)(?:-\d+)?(?:\/\d+)?(?=$|\s)/;
            for (const el of [root, ...Array.from(root.querySelectorAll('*'))]) {
                const cls = el.getAttribute('class') ?? '';
                const noVar = cls.replace(/var\([^)]*\)/g, '');
                if (palette.test(` ${cls}`) || /#[0-9a-fA-F]{3,8}\b/.test(noVar) || /\b(?:rgb|rgba|hsl|hsla|oklch|oklab|color)\(/.test(noVar)) bad.push(`class="${cls}"`);
                const style = el.getAttribute('style');
                if (style && /color|background|shadow|border|fill|stroke/i.test(style)) bad.push(`style="${style}"`);
                if (el.hasAttribute('fill') && !/^(none|currentColor)$/i.test(el.getAttribute('fill')!)) bad.push(`fill="${el.getAttribute('fill')}"`);
                if (el.hasAttribute('stroke') && !/^(none|currentColor)$/i.test(el.getAttribute('stroke')!)) bad.push(`stroke="${el.getAttribute('stroke')}"`);
            }
            return bad;
        });
        expect(found, '하드코딩된 색').toEqual([]);
    });

    test('조건 8·9: 문제 패널과 답변 패널에 정해진 글이 보이고, 채점 줄(오답 버튼)은 없으며, 아래 도움말이 있다', async ({ page }) => {
        const { d } = await openModal(page);
        const preview = previewOf(d);
        await tabClick(preview, '문제');
        await expectShowing(preview, '문제');
        await tabClick(preview, '답변');
        await expectShowing(preview, '답변');
        expect((await paint(preview, '오답')).length, '답변 패널에 채점 "오답" 글이 없음(채점 줄 없음)').toBe(0);
        expect(await preview.locator('button, [role="button"]').count(), '채점 줄 버튼 없음').toBe(0);
        await expect(text(d, PREVIEW_HELP)).toHaveCount(1);
        expect(await shownText(preview), '"이렇게 보여요" 글은 없다').not.toContain('이렇게 보여요');
    });

    test('#219: 견본 예시 글은 "변수 선언 문제"·"하늘"이고, 테마·탭 어디에서도 견본·도움말·안내 문장에 "테스트"·"가짜" 글이 없다', async ({ page }) => {
        const { d } = await openModal(page, { owned: DEFS.map((x) => x.code) });
        const preview = previewOf(d);
        for (const def of DEFS) {
            await radioOf(d, def.name).click();
            await expectTheme(preview, def, `견본(${def.name})`);
            for (const tab of ['문제', '답변'] as const) {
                await tabClick(preview, tab);
                await expectShowing(preview, tab);
                const label = tab === '문제' ? QUIZ_TITLE : ANSWER_AUTHOR;
                expect((await paint(preview, label)).length, `${def.name} ${tab} 탭 예시 글이 정확히 "${label}"`).toBeGreaterThan(0);
                const shown = await shownText(preview);
                for (const w of ['테스트', '가짜']) expect(shown, `${def.name} ${tab} 탭 견본에 보이는 글에 "${w}" 없음`).not.toContain(w);
            }
            // 숨은 패널·sr-only 문장·도움말까지(보이든 안 보이든 견본이 가진 글 전체)
            const all = await preview.first().evaluate((el) => el.textContent ?? '');
            const live = await d.locator('[aria-live="polite"]').filter({ hasText: previewSentence(def.name) }).first().evaluate((el) => el.textContent ?? '');
            const help = await text(d, PREVIEW_HELP).first().evaluate((el) => el.textContent ?? '');
            for (const w of ['테스트', '가짜']) {
                expect(all, `${def.name} 견본 전체 글에 "${w}" 없음`).not.toContain(w);
                expect(live, `${def.name} 미리보기 안내 문장에 "${w}" 없음`).not.toContain(w);
                expect(help, `미리보기 도움말에 "${w}" 없음`).not.toContain(w);
            }
        }
    });

    for (const width of [1280, 440, 320]) {
        test(`조건 10·11·14: 폭 ${width}px에서 두 탭 모두 견본이 가로로 넘치지 않고 안 글이 밖으로 안 나가며, 탭을 바꿔도 견본 높이가 같고, 탭은 눌림 높이 44px 이상${width === 440 ? ', 견본 높이는 약 260px 이하' : ''}`, async ({ page }) => {
            const { d } = await openModal(page, { theme: 'MINT_TERMINAL' }, width, 900);
            const preview = previewOf(d);
            await preview.scrollIntoViewIfNeeded();
            const heights: Record<string, number> = {};
            for (const label of ['문제', '답변']) {
                await tabClick(preview, label);
                await expectActive(preview, label, MINT, true);
                const o = await overflowOf(preview);
                expect(o.scroll, `${label} 탭 가로 스크롤`).toBeLessThanOrEqual(0);
                expect(o.outside, `${label} 탭 견본 밖으로 나간 요소`).toEqual([]);
                expect(o.clipped, `${label} 탭 잘린 글`).toEqual([]);
                heights[label] = (await rect(preview)).height;
                const tab = await tabInfo(preview, label);
                expect(tab!.height, `${label} 탭 높이`).toBeGreaterThanOrEqual(44);
            }
            expect(Math.abs(heights['문제'] - heights['답변']), `견본 높이 문제 ${heights['문제']} / 답변 ${heights['답변']}`).toBeLessThanOrEqual(0.5);
            if (width === 440) expect(heights['문제'], '440px 견본 높이(문서 "약 260px 이하", 오차 20px 허용)').toBeLessThanOrEqual(280);
            expect(await pageOverflow(page)).toBeLessThanOrEqual(0);
        });
    }

    test('조건 11: 다른 테마를 골라도 탭을 바꾸면 견본 높이가 같다(폭 320px)', async ({ page }) => {
        const { d } = await openModal(page, { theme: 'MINT_TERMINAL' }, 320, 568);
        const preview = previewOf(d);
        for (const def of [SKY, defOf('CYBER_YELLOW')]) {
            await radioOf(d, def.name).click();
            await tabClick(preview, '문제');
            const a = (await rect(preview)).height;
            await tabClick(preview, '답변');
            const b = (await rect(preview)).height;
            expect(Math.abs(a - b), `${def.name} 문제 ${a} / 답변 ${b}`).toBeLessThanOrEqual(0.5);
        }
    });

    for (const screen of ['MIDNIGHT_CODER', 'MINT_TERMINAL']) {
        test(`조건 12: 실제 화면이 ${screen}일 때 견본 밑줄은 견본 자신이 MIDNIGHT_CODER일 때만 "내 선택"·O 글자에 있다`, async ({ page }) => {
            const { d } = await openModal(page, { theme: screen, owned: ['MINT_TERMINAL', 'MIDNIGHT_CODER'] });
            await expectTheme(page, defOf(screen), '실제 화면');
            if (screen === 'MIDNIGHT_CODER') expect(await page.evaluate(() => document.documentElement.getAttribute('data-theme')), '실제 화면 data-theme(Midnight 밑줄이 켜지는 조건)').toBe('midnight-coder');
            const preview = previewOf(d);
            for (const def of [...DEFS.slice().reverse(), ...DEFS]) {
                await radioOf(d, def.name).click();
                await expectTheme(preview, def, `견본(${def.name})`);
                const midnight = def.code === 'MIDNIGHT_CODER';
                for (const tab of ['문제', '답변']) {
                    await tabClick(preview, tab);
                    const cue = tab === '문제' ? '내 선택' : 'O';
                    const chains = await paint(preview, cue);
                    expect(chains.length, `${def.name} ${tab} 탭 "${cue}"가 보임`).toBeGreaterThan(0);
                    expect(chains.every(hasUnderline), `${def.name}(화면 ${screen}) "${cue}" 밑줄 ${midnight ? '있어야' : '없어야'}`).toBe(midnight);
                    if (midnight) {
                        for (const plain of tab === '문제' ? ['저장하기', '객관식'] : [ANSWER_AUTHOR, '추천 3', 'X']) {
                            for (const c of await paint(preview, plain)) expect(hasUnderline(c), `Midnight 견본 "${plain}"은 밑줄 없음`).toBe(false);
                        }
                    }
                }
                if (!midnight) expect(await anyUnderline(preview), `${def.name}(화면 ${screen}) 견본 어디에도 밑줄 없음`).toEqual([]);
            }
        });
    }

    // 문서는 "7개 테마 모두 4.5 이상"이라 했지만 이 저장소 테마는 6종(#215 뒤 8종)이고, Mint(흰 글자 on #10B981)는 대비가 2.54라 문서의 전제("on-primary가 보장")가 맞지 않는다.
    // Mint는 실제 화면 주 버튼과 같은 토큰 쌍(조건 6에서 확인)이므로 이 검사에서 뺀다. 팀장 확인 필요.
    test('조건 13: Mint를 뺀 7종은 "저장하기" 글자와 배경 대비가 4.5 이상이다("댓글 등록"은 테마와 무관한 inverse/surface라 조건 6에서 본다)', async ({ page }) => {
        const { d } = await openModal(page);
        const preview = previewOf(d);
        for (const def of DEFS.slice(1)) {
            await radioOf(d, def.name).click();
            await expectTheme(preview, def, def.name);
            for (const [tab, label] of [['문제', '저장하기']]) {
                await tabClick(preview, tab);
                await expectShowing(preview, tab as '문제' | '답변');
                const c = await contrastOf(text(preview, label).first());
                expect(c, `${def.name} "${label}" 대비 ${c.toFixed(2)}`).toBeGreaterThanOrEqual(4.5);
            }
        }
    });
});

// 이 파일이 쓰는 코드 목록과 계약 파일의 8종이 같은지(테마가 늘면 표를 고쳐야 함을 알림). #215: 화면 칸 순서는 백엔드 순서와 달라 집합으로 본다
test('테마 코드 8종이 계약(cosmetics-shape)과 같다', () => {
    expect([...DEFS.map((d) => d.code)].sort()).toEqual([...THEMES].sort());
    expect(THEMES).toHaveLength(8);
});
