// 이슈 #215(개편 3차 3-12f): 사이드바 "이번 달 퀘스트" 진행 막대 · 내가 출제한 문제 행 강조 · 테마 모달 한글 이름과 4색 팔레트 띠 · 새 테마 2종 인수 테스트
// (구현 전에 완료 조건과 설계 문서만 보고 씀).
//
// 근거: 이슈 #215 할 일·완료 조건, docs/stage3-12f-palette-quest.md 1~4절, 팀장 확정(2026-12-28, decisions.md 12-28 첫 줄):
//   1) ROSE_GARDEN(rose-garden, "로즈 가든")·FOREST_MOCHA(forest-mocha, "포레스트 모카") 이번에 추가(백엔드 deeps-server#81·#82, 가짜 백엔드 기준)
//   2) 사이드바 제목 "이번 달 퀘스트"  3) 내가 출제 아이콘 칸 bg-primary + text-on-primary(배지는 primary-strong)
//   4) 모달 칸 순서 Mint 맨 앞 + Figma 순서  5) 마이페이지 타일은 작은 띠  6) Mint 이름 "민트 테라스"  7) code·slug 유지, 표시 이름만 한글
//   기타: 모달 안내 문구는 지금 그대로, 내가 출제한 문제 행에 왼쪽 세로 테두리 없음(PM), 기존 6종 토큰 값 불변, 퀘스트 막대 채움 primary-strong(12-27).
//
// 색은 클래스 이름이 아니라 "그려진 색"(계산된 스타일)으로 본다. 토큰 값은 화면 안에 시험용 상자를 두고 var(--color-이름)을 읽는다.
//
// QA가 정한 해석(팀장 확인 필요):
// 1. 사이드바 안내 상자 = 안내 문장에서 위로 올라가 처음 role=progressbar를 품은 조상. 상자 안에 "이번 달 퀘스트"가 보이고 "월간 퀘스트"는 없다.
//    aside 카드 제목(heading "월간 퀘스트")은 이번 범위가 아니라 그대로다.
// 2. 막대의 목표(aria-valuemax)는 다음 단계 횟수(모두 채웠으면 마지막 단계 횟수), 현재(aria-valuenow)는 min(풀기 횟수, 목표),
//    aria-valuetext는 "문제 풀기 {목표}회 중 {현재}회", 이름은 aria-labelledby로 "이번 달 퀘스트"(설계 1-5절).
//    채움 = 막대 안에서 배경이 칠해진 가장 넓은 요소. 채움 폭 / 막대 안쪽 폭 = 현재 / 목표(±2%), 0이면 채움이 없거나 폭 0.5px 이하.
//    채움 색은 primary-strong이고 트랙과 3:1 이상(비문자). 트랙 색 자체는 묻지 않는다.
// 3. 안내 문장은 "…풀면" 뒤 줄바꿈(<br>)으로 공백이 글에서 빠져도 같은 문장으로 본다(coins.spec.ts noteText와 같은 방법).
// 4. 내 문제 행 = support/study.ts quizRow. 행 묶음 = 행에서 위로 다른 문제 제목을 품기 전까지의 조상들(행·링크·목록 칸).
//    "행 바탕"은 행 묶음에서 처음 만나는 불투명 배경이다(내 문제는 canvas #f8fafc, 다른 행은 없음 = 카드 바탕 그대로).
//    "왼쪽 세로 테두리"는 행 묶음 요소의 border-left(두께>0이고 색이 있음), 왼쪽 inset 그림자, ::before/::after 세로 막대, 행 왼쪽 12px 안의
//    폭 8px 이하·행 높이 60% 이상인 칠해진 자식이다. 하나라도 있으면 실패.
// 5. 아이콘 칸 = 행 안에서 폭 34~38px 정사각형인 첫 요소(answer-comments.spec.ts rowLayout과 같음). 바탕 = primary, 안 svg 글자색 = on-primary.
// 6. "내가 출제" 배지 = 글이 정확히 "내가 출제"인 요소에서 위로 첫 불투명 배경(바탕 primary-strong, 글자 대비 4.5 이상).
//    보조 문구 "내가 출제한 문제" 글자색 = primary-strong(대비 4.5 이상). 상태 칸 "제출 {submittedCount}명". submittedCount가 숫자가 아니면 "내가 낸 문제"(설계 2-4절).
// 7. 4색 띠 = support/palette.ts bandOf. 모달 띠는 높이 16~32px·칸 폭의 60% 이상, 타일 띠는 "작은 띠"로 높이 20px 이하·폭 24~64px.
// 8. 고른 칸 체크 = 고른 radio 안에서 폭·높이 16~24px의 둥근(반지름 ≥ 절반) 칠해진 요소로 svg를 품고, 가운데가 칸 오른쪽 위 모서리에서 14px 안.
//    바탕 primary-strong(지금 화면 테마 기준), 안 svg 글자색과 4.5 이상. 고르지 않은 칸에는 없다.
// 9. 새 테마 적용 = html의 data-theme가 slug이고 토큰 26개가 설계 4절 값이다. 첫 화면 전 스크립트(앱 JS 없음)도 새 slug를 허용한다.
import type { Locator, Page } from '@playwright/test';
import { test, expect } from './support/browser';
import { BROWSER_URL } from './support/env';
import { readFakes, resetFakes, type FakeState } from './support/fakes';
import { questState } from './support/coin-shape.mjs';
import { THEMES } from './support/cosmetics-shape.mjs';
import { contrastRatio, hexColor, sameColor as sameRgba, toSrgb } from './support/color';
import { study as FAKE_STUDY } from './support/screens';
import { bandOf } from './support/palette';
import { ONGOING, PAST, S, openStudy, quizRow, sectionOf, studyFakes, type FakeQuiz } from './support/study';

// ─── 문구 ──────────────────────────────────────────────────────
const SIDEBAR_TITLE = '이번 달 퀘스트';
const OLD_TITLE = '월간 퀘스트';
const CARD_TITLE = '월간 퀘스트';
const DONE = '이번 달 풀기 퀘스트를 모두 채웠어요.';
const nextNote = (left: number, coin: number) => `문제 ${left}개만 더 풀면 ${coin}코인을 받을 수 있어요.`;
const MINE_BADGE = '내가 출제';
const MINE_NOTE = '내가 출제한 문제';
const OLD_MINE = '내가 낸 문제';
const submitted = (n: number) => `제출 ${n}명`;
const TILE_LABEL = '서비스 테마';
const DIALOG_DESC = '내 화면의 색을 바꿔요. 다른 멤버에게는 보이지 않아요.';
const previewSentence = (name: string) => `미리보기: ${name} 테마의 문제·답변 화면 색이에요.`;
const TOAST = '서비스 테마를 적용했어요.';

// ─── 테마 표(설계 3-1절 순서·이름·띠, 4절 새 토큰) ─────────────
interface Theme {
    code: string;
    slug: string;
    name: string;
    palette: [string, string, string, string];
}
const ORDER: Theme[] = [
    { code: 'MINT_TERMINAL', slug: 'mint-terminal', name: '민트 테라스', palette: ['#ECFDF5', '#A7F3D0', '#10B981', '#047857'] },
    { code: 'MIDNIGHT_CODER', slug: 'midnight-coder', name: '미드나이트 오션', palette: ['#141B2B', '#2C485D', '#568D9F', '#CBE7DC'] },
    { code: 'SKY_BREEZE', slug: 'sky-breeze', name: '클리어 스카이', palette: ['#E1F0FA', '#93CAF4', '#2096EE', '#10469C'] },
    { code: 'LAVENDER_STUDY', slug: 'lavender-study', name: '라벤더 크림', palette: ['#F7EEE3', '#E1BCD7', '#C69FDD', '#603D82'] },
    { code: 'ROSE_GARDEN', slug: 'rose-garden', name: '로즈 가든', palette: ['#D7A3A2', '#FFDBDB', '#FFF8D5', '#92A970'] },
    { code: 'FOREST_MOCHA', slug: 'forest-mocha', name: '포레스트 모카', palette: ['#6A3310', '#91AC67', '#577627', '#FBECD8'] },
    { code: 'PEACH_BLOSSOM', slug: 'peach-blossom', name: '피치 밀크', palette: ['#FFCCD6', '#FFDBDB', '#FFF3DD', '#FFE8C3'] },
    { code: 'CYBER_YELLOW', slug: 'cyber-yellow', name: '시트러스 웨이브', palette: ['#FFF877', '#CBE194', '#8BCDCD', '#35939E'] },
];
const themeOf = (code: string) => ORDER.find((t) => t.code === code)!;

/** 설계 4절 토큰 26개(같은 순서). primary-glow는 [r,g,b,a], primary-edge는 투명 */
const NEW_TOKENS: Record<string, Record<string, string | [number, number, number, number]>> = {
    ROSE_GARDEN: {
        primary: '#506439', 'on-primary': '#ffffff', 'primary-hover': '#435431', 'primary-strong': '#506439', 'primary-subtle': '#fdf6f4',
        'primary-border': '#ffdbdb', 'primary-soft': '#d7a3a2', 'primary-ink': '#353f2d', 'primary-deep': '#435431', focus: '#506439',
        'primary-glow': [80, 100, 57, 0.2], 'primary-edge': 'transparent',
        'coin-subtle': '#ffdbdb', 'coin-strong': '#506439', 'coin-ink': '#353f2d',
        'streak-subtle': '#ffdbdb', 'streak-border': '#d7a3a2', 'streak-strong': '#506439', 'streak-ink': '#353f2d',
        'grass-1': '#d5dfc0', 'grass-2': '#92a970', 'grass-3': '#506439',
        header: '#ffffff', 'header-border': '#e2e8f0', page: '#f8fafc', 'tab-indicator': '#506439',
    },
    FOREST_MOCHA: {
        primary: '#4e6b23', 'on-primary': '#ffffff', 'primary-hover': '#42591d', 'primary-strong': '#4e6b23', 'primary-subtle': '#fdf8f0',
        'primary-border': '#fbecd8', 'primary-soft': '#91ac67', 'primary-ink': '#492910', 'primary-deep': '#6a3310', focus: '#4e6b23',
        'primary-glow': [78, 107, 35, 0.2], 'primary-edge': 'transparent',
        'coin-subtle': '#fbecd8', 'coin-strong': '#6a3310', 'coin-ink': '#492910',
        'streak-subtle': '#fbecd8', 'streak-border': '#91ac67', 'streak-strong': '#4e6b23', 'streak-ink': '#492910',
        'grass-1': '#d3e0bd', 'grass-2': '#91ac67', 'grass-3': '#577627',
        header: '#ffffff', 'header-border': '#e2e8f0', page: '#f8fafc', 'tab-indicator': '#4e6b23',
    },
};
/** 테마 전환 대기용 primary(기존 6종은 service-theme.spec.ts DEFS 값) */
const PRIMARY: Record<string, string> = {
    MINT_TERMINAL: '#10b981',
    MIDNIGHT_CODER: '#354961',
    SKY_BREEZE: '#2f74d0',
    LAVENDER_STUDY: '#624384',
    ROSE_GARDEN: '#506439',
    FOREST_MOCHA: '#4e6b23',
    PEACH_BLOSSOM: '#f7d0d8',
    CYBER_YELLOW: '#fbf889',
};

// ─── 가짜 데이터 ───────────────────────────────────────────────
const ME = { id: 'user-1', nickname: '서연 (테스트)', email: 'seoyeon@example.com' };
const BALANCE = 24;
const is = (value: string | null | undefined, hex: string) => !!value && sameRgba(value, hexColor(hex));
const nest = (status: number) => ({ status, body: { statusCode: status } });

function myFakes({ theme = 'MINT_TERMINAL', owned = [] as string[], solve = 2, quests = true, extra = {} as Partial<FakeState> } = {}): Partial<FakeState> {
    return {
        redis: { 'token:refresh-e2e': 'access-e2e' },
        accessTokens: ['access-e2e'],
        studies: [FAKE_STUDY],
        user: {
            id: ME.id,
            nickname: ME.nickname,
            image: null,
            accounts: [{ provider: 'google', email: ME.email }],
            attendance: [],
            nicknameColor: null,
            serviceTheme: theme,
            coinBalance: BALANCE,
        },
        usersBackend: true,
        takenNicknames: [ME.nickname],
        coins: quests,
        coinTransactions: [],
        quests: questState({ create: 0, solve }),
        streakApi: true,
        streak: { state: 'ACTIVE', days: 3 },
        explore: true,
        cosmeticsApi: true,
        cosmetics: { color: { selected: null, owned: [] }, theme: { selected: theme, owned: Array.from(new Set(['MINT_TERMINAL', theme, ...owned])) } },
        ...extra,
    };
}

// ─── 찾기 도우미 ───────────────────────────────────────────────
const signIn = (page: Page) => page.context().addCookies([{ name: 'refresh_token', value: 'refresh-e2e', url: BROWSER_URL }]);
const text = (scope: Page | Locator, t: string) => scope.getByText(t, { exact: true }).filter({ visible: true });
const escapeRe = (t: string) => t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
/** 안내 문장(공백 자리에 줄바꿈이 와서 공백이 빠져도 같은 문장, 해석 3) */
const noteText = (scope: Page | Locator, t: string) =>
    scope.getByText(new RegExp(`^\\s*${escapeRe(t).replace(/ /g, '\\s*')}\\s*$`)).filter({ visible: true });
const heading = (page: Page, name: string, level?: number) =>
    page.getByRole('heading', { name, exact: true, ...(level ? { level } : {}) }).filter({ visible: true });
const tileOf = (page: Page) => page.getByRole('button', { name: new RegExp(`^${TILE_LABEL}`) }).filter({ visible: true });
const modalOf = (page: Page) => page.getByRole('dialog', { name: TILE_LABEL, exact: true });
const radios = (d: Locator) => d.getByRole('radio');
const radioOf = (d: Locator, name: string) => radios(d).filter({ hasText: name });
const previewOf = (d: Locator) => d.locator('[aria-hidden="true"][data-theme]');
const applyOf = (d: Locator) => d.getByRole('button', { name: /^(사용 중|이 테마 적용하기|\d+코인으로 구매 및 적용|무료로 구매 및 적용|구매 및 적용|처리하는 중…)$/ });
/** 사이드바 접기·펼치기(좁은 폭은 메뉴) 버튼: main 밖의 aria-expanded 버튼(coins.spec.ts와 같음) */
const sidebarToggle = (page: Page) => page.locator('xpath=//button[@aria-expanded][not(ancestor::main)]').filter({ visible: true }).first();
const sidebarBar = (page: Page) => page.getByRole('progressbar', { name: SIDEBAR_TITLE }).filter({ visible: true });
const htmlTheme = (page: Page) => page.evaluate(() => document.documentElement.getAttribute('data-theme'));
const backendCalls = async (method: string, p: string) => (await readFakes()).calls.filter((c) => c.method === method && c.path === p);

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

/** 화면(또는 요소) 안에 시험용 상자를 두고 var(--color-이름)의 계산된 배경색을 읽는다 */
async function tok(scope: Page | Locator, name: string): Promise<string> {
    const root = 'goto' in scope ? scope.locator('body') : scope.first();
    return root.evaluate((el, n) => {
        const p = document.createElement('div');
        p.style.cssText = `position:absolute;width:1px;height:1px;visibility:hidden;background-color:var(--color-${n})`;
        el.appendChild(p);
        const c = getComputedStyle(p).backgroundColor;
        p.remove();
        return c;
    }, name);
}
async function waitTheme(scope: Page | Locator, code: string, where: string) {
    await expect
        .poll(async () => is(await tok(scope, 'primary'), PRIMARY[code]), { message: `${where} 테마 ${code} primary ${PRIMARY[code]}`, timeout: 12_000, intervals: [100, 250, 500] })
        .toBe(true);
}
const opaque = (c: string) => toSrgb(c)[3] > 0.5;

/** 글자색과 겹친 배경으로 잰 대비(service-theme.spec.ts와 같은 방법) */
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
/** 요소에서 위로(자신 포함) 처음 만나는 불투명 배경 */
const bgUp = (locator: Locator) =>
    locator.first().evaluate((el) => {
        for (let e: Element | null = el; e; e = e.parentElement) {
            const bg = getComputedStyle(e).backgroundColor;
            const m = bg.match(/^rgba\(([^)]+)\)$/);
            if (bg !== 'transparent' && !(m && Number(m[1].split(',').pop()) <= 0.5)) return bg;
        }
        return 'rgb(255, 255, 255)';
    });
const need = (label: string, a: string, b: string, min: number) => {
    const ratio = contrastRatio(a, b);
    expect(ratio, `${label} 대비 ${ratio.toFixed(2)} < ${min}`).toBeGreaterThanOrEqual(min);
};

// ═════════════════════════════════════════════════════════════
// 화면 열기
// ═════════════════════════════════════════════════════════════
async function openMypage(page: Page, o: Parameters<typeof myFakes>[0] = {}, width = 1280, height = 900) {
    await resetFakes(myFakes(o));
    await page.setViewportSize({ width, height });
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await signIn(page);
    await page.goto('/mypage');
    await expect(heading(page, '마이페이지', 1)).toBeVisible();
    await expect(heading(page, ME.nickname, 2)).toBeVisible({ timeout: 15_000 });
}
async function openModal(page: Page, o: Parameters<typeof myFakes>[0] = {}, width = 1280, height = 900) {
    await openMypage(page, o, width, height);
    const tile = tileOf(page);
    await expect(tile).toHaveCount(1, { timeout: 15_000 });
    await waitHydrated(tile);
    await tile.click();
    const d = modalOf(page);
    await expect(d).toBeVisible();
    return { tile, d };
}

// ═════════════════════════════════════════════════════════════
// 1. 사이드바 "이번 달 퀘스트" 진행 막대
// ═════════════════════════════════════════════════════════════
/** 안내 문장에서 위로 처음 progressbar를 품은 조상(해석 1) */
const noteBox = (sentence: Locator) => sentence.first().locator('xpath=ancestor::*[.//*[@role="progressbar"]][1]');

/** 막대 안쪽 폭·채움(해석 2) */
const barInfo = (bar: Locator) =>
    bar.first().evaluate((el) => {
        const r = el.getBoundingClientRect();
        const s = getComputedStyle(el);
        const inner = r.width - parseFloat(s.borderLeftWidth) - parseFloat(s.borderRightWidth) - parseFloat(s.paddingLeft) - parseFloat(s.paddingRight);
        const solid = (c: string) => {
            if (c === 'transparent') return false;
            const m = c.match(/^rgba\(([^)]+)\)$/);
            return !(m && Number(m[1].split(',').pop()) <= 0.5);
        };
        const fills = Array.from(el.querySelectorAll('*'))
            .map((e) => ({ r: e.getBoundingClientRect(), bg: getComputedStyle(e).backgroundColor }))
            .filter((f) => f.r.height > 0 && f.r.width > 0 && solid(f.bg))
            .sort((a, b) => b.r.width - a.r.width);
        const f = fills[0];
        return {
            track: s.backgroundColor,
            inner,
            height: r.height,
            fill: f ? { width: f.r.width, left: f.r.x - r.x - parseFloat(s.borderLeftWidth) - parseFloat(s.paddingLeft), bg: f.bg } : null,
        };
    });

interface BarCase {
    solve: number;
    target: number;
    now: number;
    note: string;
}
const BAR_CASES: BarCase[] = [
    { solve: 0, target: 1, now: 0, note: nextNote(1, 1) },
    { solve: 1, target: 3, now: 1, note: nextNote(2, 3) },
    { solve: 2, target: 3, now: 2, note: nextNote(1, 3) },
    { solve: 3, target: 5, now: 3, note: nextNote(2, 5) },
    { solve: 4, target: 5, now: 4, note: nextNote(1, 5) },
    { solve: 5, target: 5, now: 5, note: DONE },
    { solve: 8, target: 5, now: 5, note: DONE },
];

async function expectBar(page: Page, c: BarCase, where: string) {
    const sentence = noteText(page, c.note);
    await expect(sentence, `${where} 안내 문장 "${c.note}"`).toBeVisible({ timeout: 15_000 });
    await expect(sentence).toHaveCount(1);
    expect(await sentence.evaluate((el) => !el.closest('main')), `${where} 안내는 사이드바(본문 밖)`).toBe(true);
    const box = noteBox(sentence);
    await expect(box, `${where} 안내 상자 안에 role=progressbar`).toHaveCount(1);
    const bar = box.getByRole('progressbar');
    await expect(bar, `${where} 막대 하나`).toHaveCount(1);
    // 제목
    await expect(text(box, SIDEBAR_TITLE), `${where} 제목 "${SIDEBAR_TITLE}"`).toBeVisible();
    await expect(box, `${where} 옛 제목 "${OLD_TITLE}" 없음`).not.toContainText(OLD_TITLE);
    // 접근성 값
    await expect(bar, `${where} 막대 이름`).toHaveAccessibleName(SIDEBAR_TITLE);
    await expect(bar).toHaveAttribute('aria-valuemin', '0');
    await expect(bar, `${where} aria-valuemax`).toHaveAttribute('aria-valuemax', String(c.target));
    await expect(bar, `${where} aria-valuenow`).toHaveAttribute('aria-valuenow', String(c.now));
    await expect(bar, `${where} aria-valuetext`).toHaveAttribute('aria-valuetext', `문제 풀기 ${c.target}회 중 ${c.now}회`);
    // 순서: 제목 → 막대 → 문장
    const [t, b, s] = [await rect(text(box, SIDEBAR_TITLE)), await rect(bar), await rect(sentence)];
    expect(t.y + t.height, `${where} 제목 아래 막대`).toBeLessThanOrEqual(b.y + 0.5);
    expect(b.y + b.height, `${where} 막대 아래 문장`).toBeLessThanOrEqual(s.y + 0.5);
    // 채움 비율
    const want = c.now / c.target;
    await expect
        .poll(
            async () => {
                const info = await barInfo(bar);
                const w = info.fill?.width ?? 0;
                return Math.abs(w / info.inner - want) <= 0.02 || (want === 0 && w <= 0.5);
            },
            { message: `${where} 채움 비율 ${Math.round(want * 100)}%`, timeout: 5_000 },
        )
        .toBe(true);
    const info = await barInfo(bar);
    expect(info.height, `${where} 막대 높이(얇은 막대)`).toBeLessThanOrEqual(12);
    expect(info.height, `${where} 막대 높이`).toBeGreaterThanOrEqual(2);
    expect(opaque(info.track), `${where} 트랙이 칠해져 있음(${info.track})`).toBe(true);
    if (want > 0) {
        expect(info.fill!.left, `${where} 채움은 왼쪽부터`).toBeLessThanOrEqual(1);
        const strong = await tok(page, 'primary-strong');
        expect(sameRgba(info.fill!.bg, toSrgb(strong)), `${where} 채움 ${info.fill!.bg} 기대 primary-strong ${strong}`).toBe(true);
        need(`${where} 채움/트랙(비문자)`, info.fill!.bg, info.track, 3);
    }
    return { box, bar, sentence };
}

test.use({ actionTimeout: 5_000 });

test.describe('1. 사이드바 "이번 달 퀘스트" 진행 막대(풀기 기준, 채움 = 현재/다음 단계)', () => {
    for (const c of BAR_CASES) {
        test(`풀기 ${c.solve}회: 막대 ${c.now}/${c.target}(${Math.round((c.now / c.target) * 100)}%), aria 값, 제목 "${SIDEBAR_TITLE}", 문장 "${c.note}"`, async ({ page }) => {
            await openMypage(page, { solve: c.solve });
            await expectBar(page, c, `마이페이지 풀기 ${c.solve}`);
        });
    }

    test('aside 카드 제목은 그대로 "월간 퀘스트"이고, 사이드바 막대는 화면에 하나다', async ({ page }) => {
        await openMypage(page, { solve: 3 });
        await expectBar(page, BAR_CASES[3], '마이페이지');
        await expect(heading(page, CARD_TITLE), 'aside 카드 제목').toBeVisible();
        await expect(sidebarBar(page), '이름이 "이번 달 퀘스트"인 막대').toHaveCount(1);
    });

    test('스터디 화면에서도 같은 막대(풀기 4회 → 4/5)', async ({ page }) => {
        await resetFakes(studyFakes({ extra: { coins: true, coinTransactions: [], quests: questState({ create: 0, solve: 4 }), user: { id: 'user-1', nickname: 'tester', image: null, accounts: [{ provider: 'google', email: 'tester@example.com' }], attendance: [], coinBalance: BALANCE } } }));
        await page.setViewportSize({ width: 1280, height: 900 });
        await openStudy(page);
        await expectBar(page, BAR_CASES[4], '스터디');
    });

    test('사이드바를 접으면 막대·제목이 없고 펼치면 다시 보인다', async ({ page }) => {
        await openMypage(page, { solve: 2 });
        await expectBar(page, BAR_CASES[2], '펼침');
        const toggle = sidebarToggle(page);
        await waitHydrated(toggle);
        await expect(toggle).toHaveAttribute('aria-expanded', 'true');
        await toggle.click();
        await expect(toggle).toHaveAttribute('aria-expanded', 'false');
        await expect(sidebarBar(page)).toHaveCount(0);
        await expect(text(page, SIDEBAR_TITLE)).toHaveCount(0);
        await toggle.click();
        await expectBar(page, BAR_CASES[2], '다시 펼침');
    });

    test('좁은 화면(1023px) 서랍에서는 막대가 없다', async ({ page }) => {
        await openMypage(page, { solve: 2 }, 1023);
        const toggle = sidebarToggle(page);
        await waitHydrated(toggle);
        await toggle.click();
        await expect(page.getByRole('dialog').getByRole('link', { name: '홈', exact: true })).toBeVisible({ timeout: 10_000 });
        await expect(sidebarBar(page)).toHaveCount(0);
        await expect(text(page, SIDEBAR_TITLE)).toHaveCount(0);
    });

    const failures: [string, Parameters<typeof myFakes>[0]][] = [
        ['퀘스트 읽기 500', { extra: { errors: { 'GET /users/me/quests': nest(500) } } }],
        ['옛 백엔드(퀘스트 404)', { quests: false }],
    ];
    for (const [name, o] of failures) {
        test(`데이터 없음(${name}): 사이드바에 막대·제목·안내가 없고 화면은 그대로`, async ({ page }) => {
            await openMypage(page, o);
            await page.waitForLoadState('networkidle');
            await page.waitForTimeout(500);
            await expect(sidebarBar(page)).toHaveCount(0);
            await expect(page.getByRole('progressbar').filter({ visible: true }).and(page.locator('xpath=//*[not(ancestor::main)]'))).toHaveCount(0);
            await expect(text(page, SIDEBAR_TITLE)).toHaveCount(0);
            await expect(noteText(page, nextNote(1, 3))).toHaveCount(0);
            await expect(heading(page, ME.nickname, 2)).toBeVisible();
        });
    }

    test('읽는 중에는 막대가 없고 다 읽으면 그려진다', async ({ page }) => {
        await resetFakes(myFakes({ solve: 2, extra: { delays: { 'GET /users/me/quests': 3_000 } } }));
        await page.setViewportSize({ width: 1280, height: 900 });
        await page.emulateMedia({ reducedMotion: 'reduce' });
        await signIn(page);
        await page.goto('/mypage');
        await expect(heading(page, ME.nickname, 2)).toBeVisible({ timeout: 15_000 });
        await expect(sidebarBar(page)).toHaveCount(0);
        await expectBar(page, BAR_CASES[2], '읽은 뒤');
    });
});

// ═════════════════════════════════════════════════════════════
// 2. 스터디 문제 목록: 내가 출제한 문제 행
// ═════════════════════════════════════════════════════════════
const MINE_ONGOING_COUNT = 3;
/** 내 문제 행의 submittedCount를 바꾼 목록(진행 중 내 문제 3명, 지난 내 문제 0명). raw가 있으면 그 값을 그대로 넣는다 */
function listFakes(theme: string, raw?: { [id: string]: unknown }): Partial<FakeState> {
    const base = studyFakes({
        extra: {
            user: { id: 'user-1', nickname: 'tester', image: null, accounts: [{ provider: 'google', email: 'tester@example.com' }], attendance: [], nicknameColor: null, serviceTheme: theme },
            cosmeticsApi: true,
            cosmetics: { color: { selected: null, owned: [] }, theme: { selected: theme, owned: Array.from(new Set(['MINT_TERMINAL', theme])) } },
        },
    });
    const key = `/studies/${S}/deeps`;
    const items = (base.responses?.[key] as Record<string, unknown>[]).map((item) => {
        const id = String(item.id);
        if (raw && id in raw) {
            const next = { ...item };
            if (raw[id] === undefined) delete next.submittedCount;
            else next.submittedCount = raw[id];
            return next;
        }
        if (item.id === ONGOING.d.id) return { ...item, submittedCount: MINE_ONGOING_COUNT };
        if (item.id === PAST.three.id) return { ...item, submittedCount: 0 };
        return item;
    });
    return { ...base, responses: { ...base.responses, [key]: items } };
}
const ONGOING_HEADING = '진행 중인 문제';
const PAST_HEADING = '지난 문제';
const ONGOING_TITLES = Object.values(ONGOING).map((q) => q.title);
const PAST_TITLES = Object.values(PAST).map((q) => q.title);

interface RowLook {
    rowBg: string | null;
    leftBars: string[];
    icon: { bg: string; border: string; svgColor: string | null } | null;
}
/** 행 묶음(해석 4)의 첫 불투명 배경, 왼쪽 세로 테두리 후보, 아이콘 칸(해석 5) */
const rowLook = (row: Locator, titles: string[]): Promise<RowLook> =>
    row.first().evaluate((el, titles) => {
        const solid = (c: string) => {
            if (c === 'transparent') return false;
            const m = c.match(/^rgba\(([^)]+)\)$/);
            return !(m && Number(m[1].split(',').pop()) <= 0.05);
        };
        const many = (e: Element) => titles.filter((t) => (e.textContent ?? '').includes(t)).length > 1;
        const chain: Element[] = [];
        for (let e: Element | null = el; e && e !== document.body && !many(e); e = e.parentElement) chain.push(e);
        const top = chain[chain.length - 1];
        const tr = top.getBoundingClientRect();
        let rowBg: string | null = null;
        for (const e of chain) {
            const bg = getComputedStyle(e).backgroundColor;
            if (solid(bg)) {
                rowBg = bg;
                break;
            }
        }
        const bars: string[] = [];
        const name = (e: Element) => `${e.tagName.toLowerCase()}${e.getAttribute('class') ? `.${(e.getAttribute('class') ?? '').trim().split(/\s+/).slice(0, 3).join('.')}` : ''}`;
        for (const e of chain) {
            const s = getComputedStyle(e);
            if (parseFloat(s.borderLeftWidth) > 0 && s.borderLeftStyle !== 'none' && solid(s.borderLeftColor)) bars.push(`${name(e)} border-left ${s.borderLeftWidth} ${s.borderLeftColor}`);
            for (const part of s.boxShadow.split(/,(?![^(]*\))/)) {
                if (!/inset/.test(part)) continue;
                const nums = part.replace(/(?:rgba?|oklab|color)\([^)]*\)/g, '').match(/-?\d+(?:\.\d+)?px/g) ?? [];
                const shadowColor = part.match(/(?:rgba?|oklab|color)\([^)]*\)/)?.[0] ?? 'transparent';
                if (parseFloat(nums[0] ?? '0') !== 0 && solid(shadowColor)) bars.push(`${name(e)} inset 그림자 ${part.trim()}`);
            }
            for (const pseudo of ['::before', '::after']) {
                const p = getComputedStyle(e, pseudo);
                if (p.content === 'none' || p.content === 'normal') continue;
                const w = parseFloat(p.width) || 0;
                const h = parseFloat(p.height) || 0;
                const er = e.getBoundingClientRect();
                const filled = solid(p.backgroundColor) || (parseFloat(p.borderLeftWidth) > 0 && solid(p.borderLeftColor));
                if (filled && w > 0 && w <= 8 && h >= er.height * 0.6) bars.push(`${name(e)}${pseudo} 세로 막대 ${w}x${h}`);
            }
        }
        for (const d of Array.from(top.querySelectorAll('*'))) {
            const r = d.getBoundingClientRect();
            const s = getComputedStyle(d);
            if (r.width > 0 && r.width <= 8 && r.height >= tr.height * 0.6 && r.x - tr.x <= 12 && solid(s.backgroundColor)) bars.push(`${name(d)} 왼쪽 세로 막대 ${r.width}x${r.height}`);
        }
        const iconEl = [el, ...Array.from(el.querySelectorAll('*'))].find((e) => {
            const r = e.getBoundingClientRect();
            return r.width >= 34 && r.width <= 38 && Math.abs(r.width - r.height) < 1;
        });
        let icon: RowLook['icon'] = null;
        if (iconEl) {
            const s = getComputedStyle(iconEl);
            const svg = iconEl.querySelector('svg');
            icon = { bg: s.backgroundColor, border: s.borderTopColor, svgColor: svg ? getComputedStyle(svg).color : null };
        }
        return { rowBg, leftBars: bars, icon };
    }, titles);

async function expectMineRow(page: Page, scope: Locator, q: FakeQuiz, count: number, titles: string[], where: string) {
    const row = quizRow(scope, q);
    await expect(row, `${where} 행`).toBeVisible({ timeout: 10_000 });
    // 글
    await expect(text(row, MINE_BADGE), `${where} "${MINE_BADGE}" 배지`).toHaveCount(1);
    await expect(text(row, MINE_NOTE), `${where} 보조 문구 "${MINE_NOTE}"`).toHaveCount(1);
    await expect(text(row, submitted(count)), `${where} 상태 "${submitted(count)}"`).toHaveCount(1);
    await expect(row, `${where} 옛 상태 "${OLD_MINE}" 없음`).not.toContainText(OLD_MINE);
    await expect(row, `${where} "출제자 {닉네임}" 없음`).not.toContainText(/출제자\s*tester/);
    // 색
    const [primary, on, strong, canvas] = await Promise.all(['primary', 'on-primary', 'primary-strong', 'canvas'].map((n) => tok(page, n)));
    const look = await rowLook(row, titles);
    expect(look.icon, `${where} 36px 아이콘 칸`).not.toBeNull();
    expect(sameRgba(look.icon!.bg, toSrgb(primary)), `${where} 아이콘 칸 바탕 ${look.icon!.bg} 기대 primary ${primary}`).toBe(true);
    expect(look.icon!.svgColor, `${where} 아이콘 칸 안 svg`).not.toBeNull();
    expect(sameRgba(look.icon!.svgColor!, toSrgb(on)), `${where} 아이콘 글자색 ${look.icon!.svgColor} 기대 on-primary ${on}`).toBe(true);
    expect(look.rowBg, `${where} 행 바탕`).not.toBeNull();
    expect(sameRgba(look.rowBg!, toSrgb(canvas)), `${where} 행 바탕 ${look.rowBg} 기대 canvas ${canvas}`).toBe(true);
    expect(look.leftBars, `${where} 왼쪽 세로 테두리 없음(PM)`).toEqual([]);
    const badge = text(row, MINE_BADGE);
    const badgeBg = await bgUp(badge);
    expect(sameRgba(badgeBg, toSrgb(strong)), `${where} "${MINE_BADGE}" 배지 바탕 ${badgeBg} 기대 primary-strong ${strong}`).toBe(true);
    expect(await contrastOf(badge), `${where} "${MINE_BADGE}" 배지 글자 대비`).toBeGreaterThanOrEqual(4.5);
    const note = text(row, MINE_NOTE);
    const noteColor = await note.evaluate((el) => getComputedStyle(el).color);
    expect(sameRgba(noteColor, toSrgb(strong)), `${where} 보조 문구 색 ${noteColor} 기대 primary-strong ${strong}`).toBe(true);
    expect(await contrastOf(note), `${where} 보조 문구 대비`).toBeGreaterThanOrEqual(4.5);
    expect(await contrastOf(text(row, submitted(count))), `${where} "${submitted(count)}" 대비`).toBeGreaterThanOrEqual(4.5);
    return row;
}

async function expectOtherRow(page: Page, scope: Locator, q: FakeQuiz, titles: string[], where: string) {
    const row = quizRow(scope, q);
    await expect(row, `${where} 행`).toBeVisible({ timeout: 10_000 });
    await expect(row, `${where} 출제자`).toContainText(new RegExp(`출제자\\s*${escapeRe(q.creator)}`));
    await expect(row, `${where} "내가 출제" 없음`).not.toContainText(MINE_BADGE);
    await expect(row, `${where} "제출 N명" 없음`).not.toContainText(/제출\s*\d+\s*명/);
    const primary = await tok(page, 'primary');
    const look = await rowLook(row, titles);
    expect(look.rowBg, `${where} 행 바탕 없음(카드 바탕 그대로) ${look.rowBg}`).toBeNull();
    expect(look.leftBars, `${where} 왼쪽 세로 테두리 없음`).toEqual([]);
    if (look.icon) expect(sameRgba(look.icon.bg, toSrgb(primary)), `${where} 아이콘 칸이 primary로 채워지지 않음`).toBe(false);
}

test.describe('2. 스터디 문제 목록: 내가 출제한 문제 행 강조', () => {
    test('개요 진행 중: 내 문제 행은 아이콘 칸 primary 채움·"내가 출제" 배지·"내가 출제한 문제"·"제출 3명"·canvas 바탕·왼쪽 테두리 없음, 다른 행은 그대로', async ({ page }) => {
        await resetFakes(listFakes('MINT_TERMINAL'));
        await page.setViewportSize({ width: 1280, height: 900 });
        await openStudy(page);
        await waitTheme(page, 'MINT_TERMINAL', '스터디');
        const section = sectionOf(page, ONGOING_HEADING, ONGOING.a.title);
        await expectMineRow(page, section, ONGOING.d, MINE_ONGOING_COUNT, ONGOING_TITLES, '진행 중 내 문제');
        for (const q of [ONGOING.a, ONGOING.b, ONGOING.c]) await expectOtherRow(page, section, q, ONGOING_TITLES, q.title);
    });

    test('문제 탭 지난 문제: 내 문제 행은 "제출 0명"과 같은 강조, 다른 행은 그대로', async ({ page }) => {
        await resetFakes(listFakes('MINT_TERMINAL'));
        await page.setViewportSize({ width: 1280, height: 900 });
        await openStudy(page, `?tab=${encodeURIComponent('문제')}`);
        const past = sectionOf(page, PAST_HEADING, PAST.one.title);
        await expect(past).toBeVisible({ timeout: 15_000 });
        await expectMineRow(page, past, PAST.three, 0, PAST_TITLES, '지난 내 문제');
        for (const q of [PAST.one, PAST.two]) await expectOtherRow(page, past, q, PAST_TITLES, q.title);
        const ongoing = sectionOf(page, ONGOING_HEADING, ONGOING.a.title);
        await expectMineRow(page, ongoing, ONGOING.d, MINE_ONGOING_COUNT, ONGOING_TITLES, '문제 탭 진행 중 내 문제');
    });

    for (const t of ORDER) {
        test(`${t.name}(${t.code}): 내 문제 행의 아이콘 칸·배지·보조 문구가 테마 색이고 글자 대비 4.5 이상`, async ({ page }) => {
            await resetFakes(listFakes(t.code));
            await page.setViewportSize({ width: 1280, height: 900 });
            await openStudy(page);
            await waitTheme(page, t.code, '스터디');
            const section = sectionOf(page, ONGOING_HEADING, ONGOING.a.title);
            await expectMineRow(page, section, ONGOING.d, MINE_ONGOING_COUNT, ONGOING_TITLES, t.name);
        });
    }

    test('submittedCount가 숫자가 아닌 옛 응답이면 상태 칸은 "내가 낸 문제" 그대로(설계 2-4절), 나머지 강조는 그대로', async ({ page }) => {
        await resetFakes(listFakes('MINT_TERMINAL', { [ONGOING.d.id]: undefined }));
        await page.setViewportSize({ width: 1280, height: 900 });
        await openStudy(page);
        const section = sectionOf(page, ONGOING_HEADING, ONGOING.a.title);
        const row = quizRow(section, ONGOING.d);
        await expect(row).toBeVisible({ timeout: 10_000 });
        await expect(text(row, OLD_MINE), '"내가 낸 문제"').toHaveCount(1);
        await expect(row).not.toContainText(/제출\s*\d+\s*명/);
        await expect(text(row, MINE_BADGE)).toHaveCount(1);
        await expect(text(row, MINE_NOTE)).toHaveCount(1);
    });

    test('좁은 화면(375px): 내 문제 행의 배지·보조 문구·"제출 N명"이 행 안에 보이고 가로 넘침이 없다', async ({ page }) => {
        await resetFakes(listFakes('MINT_TERMINAL'));
        await page.setViewportSize({ width: 375, height: 800 });
        await openStudy(page);
        const section = sectionOf(page, ONGOING_HEADING, ONGOING.a.title);
        const row = quizRow(section, ONGOING.d);
        await expect(row).toBeVisible({ timeout: 10_000 });
        const rr = await rect(row);
        for (const t of [MINE_BADGE, MINE_NOTE, submitted(MINE_ONGOING_COUNT)]) {
            const el = text(row, t);
            await expect(el, t).toBeVisible();
            const r = await rect(el);
            expect(r.x + r.width, `${t} 오른쪽이 행 안`).toBeLessThanOrEqual(rr.x + rr.width + 0.5);
            expect(r.x, `${t} 왼쪽이 행 안`).toBeGreaterThanOrEqual(rr.x - 0.5);
        }
        expect(await page.evaluate(() => Math.max(document.documentElement.scrollWidth, document.body.scrollWidth) - window.innerWidth)).toBeLessThanOrEqual(0);
        expect((await rowLook(row, ONGOING_TITLES)).leftBars, '375px 왼쪽 세로 테두리 없음').toEqual([]);
    });
});

// ═════════════════════════════════════════════════════════════
// 3. 서비스 테마 모달·타일: 한글 이름 + 4색 띠, 8칸, 고른 칸 체크
// ═════════════════════════════════════════════════════════════
async function expectBand(scope: Locator, t: Theme, where: string) {
    const band = await bandOf(scope);
    expect(band, `${where} ${t.name} 4색 띠`).not.toBeNull();
    expect(
        band!.colors.every((c, i) => is(c, t.palette[i])),
        `${where} ${t.name} 띠 ${band!.colors.join(' | ')} 기대 ${t.palette.join(' | ')}`,
    ).toBe(true);
    return band!;
}
/** 고른 칸 체크(해석 8). 없으면 null */
const checkMark = (radio: Locator) =>
    radio.first().evaluate((root) => {
        const rr = root.getBoundingClientRect();
        for (const e of Array.from(root.querySelectorAll('*'))) {
            const r = e.getBoundingClientRect();
            if (r.width < 16 || r.width > 24 || Math.abs(r.width - r.height) > 1) continue;
            const s = getComputedStyle(e);
            const radius = parseFloat(s.borderTopLeftRadius);
            const round = s.borderTopLeftRadius.endsWith('%') ? radius >= 50 : radius >= r.width / 2 - 1;
            const bg = s.backgroundColor;
            const m = bg.match(/^rgba\(([^)]+)\)$/);
            if (!round || bg === 'transparent' || (m && Number(m[1].split(',').pop()) <= 0.5)) continue;
            const svg = e.querySelector('svg');
            if (!svg) continue;
            const cx = r.x + r.width / 2;
            const cy = r.y + r.height / 2;
            if (Math.hypot(cx - (rr.x + rr.width), cy - rr.y) > 14) continue;
            return { bg, glyph: getComputedStyle(svg).color };
        }
        return null;
    });
async function expectCheckedOnly(page: Page, d: Locator, code: string, where: string) {
    const strong = await tok(page, 'primary-strong');
    const names = ORDER.map((t) => t.name);
    await expect(radioOf(d, themeOf(code).name), `${where} 고른 칸`).toHaveAttribute('aria-checked', 'true');
    await expect
        .poll(async () => {
            const out: string[] = [];
            for (const [i, n] of names.entries()) if (await checkMark(radios(d).nth(i))) out.push(n);
            return out;
        }, { message: `${where} 체크 표시는 ${themeOf(code).name} 칸에만`, timeout: 5_000 })
        .toEqual([themeOf(code).name]);
    const mark = (await checkMark(radioOf(d, themeOf(code).name)))!;
    expect(sameRgba(mark.bg, toSrgb(strong)), `${where} 체크 원 바탕 ${mark.bg} 기대 primary-strong ${strong}`).toBe(true);
    need(`${where} 체크 표시/원 바탕`, mark.glyph, mark.bg, 4.5);
}

test.describe('3. 서비스 테마 모달·타일: 8칸, 한글 이름, 4색 띠, 고른 칸 체크', () => {
    test('모달: 8칸이 Mint 맨 앞 + Figma 순서로 한글 이름과 띠 4색(왼→오)을 보이고, 안내 문구는 지금 그대로다', async ({ page }) => {
        const { d } = await openModal(page, { theme: 'MINT_TERMINAL' });
        await expect(text(d, DIALOG_DESC), '모달 안내 문구 유지').toBeVisible();
        await expect(radios(d)).toHaveCount(8);
        const shown = await radios(d).evaluateAll((els) => els.map((el) => (el as HTMLElement).innerText.replace(/\s+/g, ' ').trim()));
        for (const [i, t] of ORDER.entries()) {
            expect(shown[i], `${i + 1}번째 칸 이름`).toContain(t.name);
            for (const old of ['Mint Terminal', 'Sky Breeze', 'Midnight Coder', 'Lavender Study', 'Peach Blossom', 'Cyber Yellow']) expect(shown[i], `${i + 1}번째 칸에 영문 이름 ${old} 없음`).not.toContain(old);
            const radio = radios(d).nth(i);
            const band = await expectBand(radio, t, `${i + 1}번째 칸`);
            const rr = await rect(radio);
            expect(band.height, `${t.name} 띠 높이`).toBeGreaterThanOrEqual(16);
            expect(band.height, `${t.name} 띠 높이`).toBeLessThanOrEqual(32);
            expect(band.width, `${t.name} 띠 폭(칸 폭 ${rr.width}의 60% 이상)`).toBeGreaterThanOrEqual(rr.width * 0.6);
            expect(band.x, `${t.name} 띠가 칸 안`).toBeGreaterThanOrEqual(rr.x - 0.5);
            expect(band.x + band.width, `${t.name} 띠가 칸 안`).toBeLessThanOrEqual(rr.x + rr.width + 0.5);
        }
    });

    for (const t of ORDER) {
        test(`타일(${t.code}): 작은 4색 띠 + 한글 이름 "${t.name}", 접근성 이름에 한글 이름`, async ({ page }) => {
            await openMypage(page, { theme: t.code });
            const tile = tileOf(page);
            await expect(tile).toHaveCount(1, { timeout: 15_000 });
            await expect(tile).toContainText(t.name);
            await expect(tile).toHaveAccessibleName(new RegExp(`^${TILE_LABEL}.*${escapeRe(t.name)}.*변경하기$`));
            const band = await expectBand(tile, t, '타일');
            expect(band.height, '타일 띠 높이(작은 띠)').toBeLessThanOrEqual(20);
            expect(band.width, '타일 띠 폭(작은 띠)').toBeGreaterThanOrEqual(24);
            expect(band.width, '타일 띠 폭(작은 띠)').toBeLessThanOrEqual(64);
        });
    }

    test('고른 칸만 오른쪽 위 체크 표시(primary-strong 원, 흰 체크 4.5 이상)가 있고, 마우스·방향키로 고르면 따라 옮겨진다', async ({ page }) => {
        const { d } = await openModal(page, { theme: 'SKY_BREEZE' });
        await waitTheme(page, 'SKY_BREEZE', '마이페이지');
        await expectCheckedOnly(page, d, 'SKY_BREEZE', '처음(사용 중 Sky)');
        await radioOf(d, themeOf('ROSE_GARDEN').name).click();
        await expectCheckedOnly(page, d, 'ROSE_GARDEN', '로즈 가든 클릭');
        await page.keyboard.press('ArrowRight');
        await expectCheckedOnly(page, d, 'FOREST_MOCHA', '방향키 →');
        await page.keyboard.press('End');
        await expectCheckedOnly(page, d, 'CYBER_YELLOW', 'End');
        await page.keyboard.press('Home');
        await expectCheckedOnly(page, d, 'MINT_TERMINAL', 'Home');
    });

    for (const code of ['MINT_TERMINAL', 'PEACH_BLOSSOM', 'CYBER_YELLOW', 'FOREST_MOCHA']) {
        test(`${themeOf(code).name} 화면에서 모달 체크 원이 읽힌다(흰 체크 대 primary-strong 4.5 이상)`, async ({ page }) => {
            const { d } = await openModal(page, { theme: code });
            await waitTheme(page, code, '마이페이지');
            await expectCheckedOnly(page, d, code, themeOf(code).name);
        });
    }

    test('새 테마 칸을 고르면 미리보기 data-theme가 새 slug이고 sr-only 문장에 한글 이름이 든다', async ({ page }) => {
        const { d } = await openModal(page);
        const preview = previewOf(d);
        await expect(preview).toHaveCount(1);
        for (const code of ['ROSE_GARDEN', 'FOREST_MOCHA', 'SKY_BREEZE']) {
            const t = themeOf(code);
            await radioOf(d, t.name).click();
            await expect(preview, `${t.name} 미리보기 data-theme`).toHaveAttribute('data-theme', t.slug);
            await waitTheme(preview, code, `미리보기 ${t.name}`);
            await expect(d.locator('[aria-live="polite"]').filter({ hasText: previewSentence(t.name) }), `${t.name} 문장`).toHaveCount(1);
        }
        expect(await htmlTheme(page), '미리보기만으로 화면 테마는 그대로').not.toBe('rose-garden');
    });
});

// ═════════════════════════════════════════════════════════════
// 4. 새 테마 2종 적용: data-theme·토큰 26개·구매·첫 화면 전
// ═════════════════════════════════════════════════════════════
async function expectTokens(scope: Page | Locator, code: string, where: string) {
    await waitTheme(scope, code, where);
    const bad: string[] = [];
    for (const [name, want] of Object.entries(NEW_TOKENS[code])) {
        const v = await tok(scope, name);
        const ok = Array.isArray(want) ? sameRgba(v, want) : want === 'transparent' ? toSrgb(v)[3] === 0 : is(v, want);
        if (!ok) bad.push(`${name}=${v} 기대 ${Array.isArray(want) ? `rgba(${want.join(', ')})` : want}`);
    }
    expect(bad, `${where} ${code} 토큰 26개(설계 4절)`).toEqual([]);
}

test.describe('4. 새 테마 2종(로즈 가든·포레스트 모카) 적용', () => {
    test('계약: 가짜 백엔드 테마 코드에 ROSE_GARDEN·FOREST_MOCHA가 있다(8종)', () => {
        expect(THEMES).toEqual(expect.arrayContaining(['ROSE_GARDEN', 'FOREST_MOCHA']));
        expect(THEMES).toHaveLength(8);
        expect(Object.keys(NEW_TOKENS.ROSE_GARDEN)).toHaveLength(26);
        expect(Object.keys(NEW_TOKENS.FOREST_MOCHA)).toHaveLength(26);
    });

    for (const code of ['ROSE_GARDEN', 'FOREST_MOCHA']) {
        const t = themeOf(code);
        test(`서버 값이 ${code}이면 html data-theme="${t.slug}"이고 토큰 26개가 설계 값, 타일에 "${t.name}"`, async ({ page }) => {
            await openMypage(page, { theme: code });
            await expect.poll(() => htmlTheme(page), { message: 'html data-theme', timeout: 10_000 }).toBe(t.slug);
            await expectTokens(page, code, '마이페이지');
            await expect(tileOf(page)).toContainText(t.name, { timeout: 15_000 });
        });

        test(`${t.name} 구매: 요청 본문 { kind: "THEME", code: "${code}" }, 닫힘·토스트, data-theme="${t.slug}"·토큰, 새로고침 뒤에도 유지`, async ({ page }) => {
            const { tile, d } = await openModal(page, { theme: 'MINT_TERMINAL' });
            await radioOf(d, t.name).click();
            const buy = applyOf(d);
            await expect(buy).toHaveCount(1);
            await buy.click();
            await expect(d).toHaveCount(0, { timeout: 10_000 });
            const calls = await backendCalls('POST', '/users/me/cosmetics/purchase');
            expect(calls, '구매 요청 한 번').toHaveLength(1);
            expect(calls[0].body).toEqual({ kind: 'THEME', code });
            await expect.poll(async () => (await page.getByRole('status').allInnerTexts()).map((s) => s.trim()), { message: '토스트', timeout: 10_000 }).toContain(TOAST);
            await expect.poll(() => htmlTheme(page), { message: 'html data-theme', timeout: 10_000 }).toBe(t.slug);
            await expectTokens(page, code, '구매 직후');
            await expect(tile).toContainText(t.name);
            await page.reload();
            await expect(heading(page, ME.nickname, 2)).toBeVisible({ timeout: 15_000 });
            await expect.poll(() => htmlTheme(page), { message: '새로고침 뒤 data-theme', timeout: 10_000 }).toBe(t.slug);
            await expectTokens(page, code, '새로고침 뒤');
            expect(((await readFakes()).user as { serviceTheme: string }).serviceTheme).toBe(code);
        });

        test(`첫 화면 전: ${t.name}을 저장한 뒤 앱 JS 없이 열어도 이미 ${t.slug}(허용 목록에 새 slug)`, async ({ page }) => {
            await openMypage(page, { theme: code });
            const key = code.toLowerCase().replace(/_/g, '');
            let stored: [string, string] | undefined;
            await expect
                .poll(async () => {
                    const all = await page.evaluate(() => Object.entries(localStorage));
                    stored = all.find(([, v]) => v.toLowerCase().replace(/[^a-z]/g, '').includes(key));
                    return !!stored;
                }, { message: `저장소에 ${code}`, timeout: 10_000 })
                .toBe(true);
            await page.route('**/*.js', (route) => route.abort());
            await page.goto('/mypage', { waitUntil: 'load' });
            await expectTokens(page, code, '앱 JS 없음');
        });
    }
});

// ═════════════════════════════════════════════════════════════
// 5. 8테마 대비(설계 1-5·2-2·3-3·4-1절)
// ═════════════════════════════════════════════════════════════
test.describe('5. 8테마 대비', () => {
    for (const t of ORDER) {
        test(`${t.name}(${t.code}): 막대 채움/트랙 3 이상, "내가 출제" 배지·보조 문구·체크 원·퀘스트 제목/문장 4.5 이상(토큰 계산)`, async ({ page }) => {
            await openMypage(page, { theme: t.code, solve: 3 });
            await waitTheme(page, t.code, '마이페이지');
            const v = Object.fromEntries(
                await Promise.all(['primary-strong', 'surface', 'canvas', 'coin-subtle', 'coin-strong', 'coin-ink'].map(async (n) => [n, await tok(page, n)] as const)),
            );
            for (const [n, c] of Object.entries(v)) expect(opaque(c), `${t.name} ${n} 불투명(${c})`).toBe(true);
            need(`${t.name} 막대 채움 primary-strong/흰 트랙(비문자)`, v['primary-strong'], v.surface, 3);
            need(`${t.name} "내가 출제" 흰 글자/primary-strong`, v.surface, v['primary-strong'], 4.5);
            need(`${t.name} 체크 원 흰 체크/primary-strong`, v.surface, v['primary-strong'], 4.5);
            need(`${t.name} "내가 출제한 문제" primary-strong/canvas`, v['primary-strong'], v.canvas, 4.5);
            need(`${t.name} 퀘스트 제목 coin-strong/coin-subtle`, v['coin-strong'], v['coin-subtle'], 4.5);
            need(`${t.name} 퀘스트 문장 coin-ink/coin-subtle`, v['coin-ink'], v['coin-subtle'], 4.5);
            // 화면에서도: 사이드바 제목·문장이 읽힌다
            const { box, sentence } = await expectBar(page, BAR_CASES[3], t.name);
            expect(await contrastOf(text(box, SIDEBAR_TITLE)), `${t.name} 사이드바 제목 대비`).toBeGreaterThanOrEqual(4.5);
            expect(await contrastOf(sentence), `${t.name} 사이드바 문장 대비`).toBeGreaterThanOrEqual(4.5);
        });
    }

    for (const code of ['ROSE_GARDEN', 'FOREST_MOCHA']) {
        test(`${themeOf(code).name}: 설계 4-1절 대비 표 15줄을 화면 토큰으로 다시 계산해 기준 이상`, async ({ page }) => {
            await openMypage(page, { theme: code });
            await waitTheme(page, code, '마이페이지');
            const names = ['on-primary', 'primary', 'primary-hover', 'primary-strong', 'primary-ink', 'primary-deep', 'primary-subtle', 'primary-border', 'coin-strong', 'coin-subtle', 'coin-ink', 'streak-strong', 'streak-subtle', 'tab-indicator', 'page', 'focus', 'surface', 'canvas', 'inverse'];
            const v = Object.fromEntries(await Promise.all(names.map(async (n) => [n, await tok(page, n)] as const)));
            for (const [n, c] of Object.entries(v)) expect(opaque(c), `${code} ${n} 불투명(${c})`).toBe(true);
            const white = 'rgb(255, 255, 255)';
            const rows: [string, string, string, number][] = [
                ['on-primary/primary', v['on-primary'], v.primary, 4.5],
                ['on-primary/primary-hover', v['on-primary'], v['primary-hover'], 4.5],
                ['primary-strong/흰 바탕', v['primary-strong'], white, 4.5],
                ['primary-ink/흰 바탕', v['primary-ink'], white, 4.5],
                ['primary-deep/흰 바탕', v['primary-deep'], white, 4.5],
                ['primary-strong/primary-subtle', v['primary-strong'], v['primary-subtle'], 4.5],
                ['primary-ink/primary-subtle', v['primary-ink'], v['primary-subtle'], 4.5],
                ['coin-strong/coin-subtle', v['coin-strong'], v['coin-subtle'], 4.5],
                ['coin-ink/coin-subtle', v['coin-ink'], v['coin-subtle'], 4.5],
                ['streak-strong/streak-subtle', v['streak-strong'], v['streak-subtle'], 4.5],
                ['tab-indicator/page', v['tab-indicator'], v.page, 3],
                ['focus/흰 바탕', v.focus, white, 3],
                ['primary-strong/canvas', v['primary-strong'], v.canvas, 4.5],
                ['primary-border/inverse', v['primary-border'], v.inverse, 4.5],
                ['흰 글자/primary-strong', white, v['primary-strong'], 4.5],
            ];
            for (const [label, a, b, min] of rows) need(`${code} ${label}`, a, b, min);
        });
    }
});
