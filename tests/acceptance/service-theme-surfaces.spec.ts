// 이슈 #211(개편 3차 3-12d): 서비스 테마 색 v2 — 학습 잔디·코인 칩·월간 퀘스트·연속 참여 배지·복구 배너·힌트의 "그려진 색" 인수 테스트
// (구현 전에 설계 문서 완료 조건 7~10만 보고 씀).
//
// 근거: docs/stage3-12d-theme-v2.md 4-2절 테마별 값 표, 4-3절 클래스 변경 표, 5절, 9절 완료 조건 4·7·8·9·10.
// 토큰 값 자체는 service-theme.spec.ts(expectTheme)와 design-tokens.spec.ts가 본다. 여기서는 "화면의 그 자리가 그 토큰 색으로 그려지는지"를 본다.
//
// QA가 정한 해석(팀장 확인 필요):
// 1. 칩·배지·배너·안내 상자 같은 "상자"의 바탕은 자기 또는 가장 가까운 조상 중 투명하지 않은 첫 배경이다. 글자색은 요소의 계산된 color다.
// 2. 코인 칩(헤더·프로필 카드)은 svg를 품고 그려진 글이 "24 코인"인 가장 안쪽 요소다(coins.spec.ts와 같은 방법).
// 3. 월간 퀘스트 안내(사이드바 바닥)는 안내 문장(풀기 2회 → "문제 1개만 더 풀면 3코인을 받을 수 있어요.")의 글자색을 coin-ink로 본다(설계 4-3절 :251 본문).
//    안내 문장의 바탕은 coin-subtle이다(:246 상자).
// 4. 퀘스트 막대는 퀘스트 한 줄 안에서 높이 12px 이하이고 바탕색이 있는 요소 중 트랙(surface-muted)이 아닌 것이다. primary-strong인 막대가 있고 primary(옛 값)인 막대는 없다.
//    받은 단계 점은 role="img" 이름이 "…, 받음"인 요소이며 테두리 색이 primary-strong이다(Mint의 primary와 primary-strong은 서로 다른 값이다).
// 5. 복구 배너 상자 바탕은 streak-subtle, 테두리는 streak-border, 제목·설명 글자는 streak-ink 또는 streak-strong, 복구 버튼은 바탕 streak-strong·글자 text-white(앱 흰색 토큰 #fcfcfc)이다
//    (설계 4-3절은 :172 제목·:175 본문에 "ink/strong"만 정해서 둘 중 하나를 허용한다. 정확한 짝을 정해야 하면 팀장이 알려 주세요).
// 6. 마이페이지 연속 학습 타일(ACTIVE)의 불꽃은 streak-strong이다(:276). 스터디 aside 연속 참여 "배지"는 카드 안 불꽃 상자(첫 svg의 부모)이며 바탕 streak-subtle, 불꽃 streak-strong이다(streakParts.tsx:48).
// 7. 힌트: 6테마 공통 슬레이트이므로 테마가 달라도 같은 색이다(service-theme.spec.ts expectFixed가 토큰 값을 본다). 여기서는 코인 칩·배지·잔디가 힌트 색(옛 주황 포함)과 다르게 그려지는지 본다.
// 8. 질문으로 남김: Mint 잔디 grass-0→1 이웃 비는 1.1~1.2(기존)이고 설계 문서 4-2절도 "이번에 안 건드린다"고 했으므로 Mint는 이웃 비 검사에서 뺀다.
import type { Locator, Page } from '@playwright/test';
import { test, expect } from './support/browser';
import { BROWSER_URL } from './support/env';
import { resetFakes, type FakeState } from './support/fakes';
import { signIn as studySignIn, studyFakes, STUDY_PATH } from './support/study';
import { questState } from './support/coin-shape.mjs';
import { contrastRatio, hexColor, sameColor as sameRgba, toSrgb } from './support/color';

// ─── 테마 표(docs/stage3-12d-theme-v2.md 2·4-2절) ──────────────
interface ThemeDef {
    code: string;
    name: string;
    strong: string;
    primary: string;
    coin: [string, string, string];
    streak: [string, string, string, string];
    grass: [string, string, string];
}
const THEME_DEFS: ThemeDef[] = [
    { code: 'MINT_TERMINAL', name: 'Mint Terminal', primary: '#10b981', strong: '#047857', coin: ['#d1fae5', '#047857', '#064e3b'], streak: ['#d1fae5', '#a7f3d0', '#047857', '#064e3b'], grass: ['#cceedd', '#93e7a2', '#00d169'] },
    { code: 'SKY_BREEZE', name: 'Sky Breeze', primary: '#2f74d0', strong: '#20469b', coin: ['#e6f2fc', '#20469b', '#152e65'], streak: ['#e6f2fc', '#9cc8f5', '#20469b', '#152e65'], grass: ['#9cc8f5', '#4994ec', '#20469b'] },
    { code: 'MIDNIGHT_CODER', name: 'Midnight Coder', primary: '#354961', strong: '#354961', coin: ['#d4e9e0', '#354961', '#151b2a'], streak: ['#d4e9e0', '#6790a1', '#354961', '#151b2a'], grass: ['#d4e9e0', '#6790a1', '#354961'] },
    { code: 'LAVENDER_STUDY', name: 'Lavender Study', primary: '#624384', strong: '#624384', coin: ['#eee0eb', '#624384', '#3d2a54'], streak: ['#eee0eb', '#c2a2dc', '#624384', '#3d2a54'], grass: ['#eee0eb', '#c2a2dc', '#624384'] },
    { code: 'PEACH_BLOSSOM', name: 'Peach Blossom', primary: '#f7d0d8', strong: '#9a4034', coin: ['#f9dede', '#9a4034', '#5e2218'], streak: ['#f7d0d8', '#f0b7c3', '#9a4034', '#5e2218'], grass: ['#f9dede', '#ee9fb0', '#b84a66'] },
    { code: 'CYBER_YELLOW', name: 'Cyber Yellow', primary: '#fbf889', strong: '#3a6871', coin: ['#e4eec5', '#3a6871', '#1d3439'], streak: ['#e4eec5', '#d2e29f', '#3a6871', '#1d3439'], grass: ['#d2e29f', '#5395a2', '#2a4b51'] },
];
const OLD_ORANGE = ['#fffbeb', '#fde68a', '#92400e', '#78350f'];
const GRASS_0 = '#f0f0f0';
const HINT_SLATE = ['#f1f5f9', '#cbd5e1', '#475569', '#1e293b'];

// ─── 문구 ──────────────────────────────────────────────────────
const TILE_LABEL = '연속 학습';
const ASIDE_LABEL = '연속 참여';
const BANNER_TITLE = '어제 학습을 하루 놓쳤어요';
const BANNER_DESC = '오늘 23:59까지 복구권을 구매하면 기존 연속 학습 기록을 이어갈 수 있어요.';
const RECOVER = '10코인으로 복구하기';
const QUEST_TITLE = '월간 퀘스트';
const SOLVE_ROW = '문제 풀기';
const CREATE_ROW = '문제 출제';
const NOTE_SOLVE_2 = '문제 1개만 더 풀면 3코인을 받을 수 있어요.';
const BALANCE = 24;
const COIN_LABEL = `${BALANCE} 코인`;

// ─── 가짜 데이터 ───────────────────────────────────────────────
const ME = { id: 'user-1', nickname: '서연 (테스트)', email: 'seoyeon@example.com' };
const DAY = 24 * 60 * 60 * 1000;
const KST = 9 * 60 * 60 * 1000;
const kstDate = (ms = Date.now()) => new Date(ms + KST).toISOString().slice(0, 10);
const addDays = (iso: string, n: number) => new Date(Date.parse(`${iso}T00:00:00Z`) + n * DAY).toISOString().slice(0, 10);
/** 칸 i(0 = 83일 전)의 활동 수. 0·1·2·3·0·4·10이 되풀이된다 */
const PATTERN = [0, 1, 2, 3, 0, 4, 10];
const activity = () => ({ days: Array.from({ length: 84 }, (_, i) => ({ date: addDays(kstDate(), i - 83), count: PATTERN[i % PATTERN.length] })) });
const TOTAL = activity().days.reduce((s, d) => s + d.count, 0);
const week = () => Array.from({ length: 7 }, (_, i) => ({ date: addDays(kstDate(), i - 6), attended: i % 2 === 0 }));
const rgbOf = (hex: string) => `rgb(${hexColor(hex).slice(0, 3).join(', ')})`;
const is = (value: string | null | undefined, hex: string) => !!value && sameRgba(value, hexColor(hex));

type Streak = FakeState['streak'];
const ACTIVE: Streak = { state: 'ACTIVE', days: 18 };
const RECOVERABLE: Streak = { state: 'RECOVERABLE', days: 5, recoveredDays: 6 };

function themeUser(code: string, extraUser: Record<string, unknown> = {}) {
    return {
        id: ME.id,
        nickname: ME.nickname,
        image: null,
        accounts: [{ provider: 'google', email: ME.email }],
        attendance: week(),
        nicknameColor: null,
        serviceTheme: code,
        coinBalance: BALANCE,
        ...extraUser,
    };
}
const themeCosmetics = (code: string): Partial<FakeState> => ({
    cosmeticsApi: true,
    cosmetics: { color: { selected: null, owned: [] }, theme: { selected: code, owned: Array.from(new Set(['MINT_TERMINAL', code])) } },
});

function myFakes(code: string, streak: Streak): Partial<FakeState> {
    return {
        redis: { 'token:refresh-e2e': 'access-e2e' },
        accessTokens: ['access-e2e'],
        studies: [],
        user: themeUser(code),
        responses: { '/users/me/activity': activity() },
        usersBackend: true,
        takenNicknames: [ME.nickname],
        coins: true,
        coinTransactions: [],
        quests: questState({ create: 2, solve: 2 }),
        streakApi: true,
        streak,
        ...themeCosmetics(code),
    };
}

// ─── 찾기 도우미 ───────────────────────────────────────────────
const signIn = (page: Page) => page.context().addCookies([{ name: 'refresh_token', value: 'refresh-e2e', url: BROWSER_URL }]);
const text = (scope: Page | Locator, t: string) => scope.getByText(t, { exact: true }).filter({ visible: true });
/** #215(3-12f): 사이드바 안내 문장. 문서 1-3절대로 "…풀면" 뒤에 줄바꿈(<br>)이 들어가 공백이 글에서 빠져도 같은 문장으로 본다 */
const noteText = (scope: Page | Locator, t: string) =>
    scope.getByText(new RegExp(`^\\s*${t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/ /g, '\\s*')}\\s*$`)).filter({ visible: true });
const heading = (page: Page, name: string) => page.getByRole('heading', { name, exact: true }).filter({ visible: true });
const profileLink = (page: Page) => page.getByRole('banner').locator('a[href="/mypage"]').filter({ visible: true });

async function waitHydrated(locator: Locator) {
    await expect
        .poll(() => locator.first().evaluate((el) => Object.keys(el).some((k) => k.startsWith('__react'))), { message: '하이드레이션', timeout: 20_000 })
        .toBe(true);
}

/** 화면 안에 시험용 상자를 두고 var(--color-이름)의 계산된 배경색을 읽는다 */
const tok = (page: Page, name: string) =>
    page.evaluate((n) => {
        const p = document.createElement('div');
        p.style.cssText = `position:absolute;width:1px;height:1px;visibility:hidden;background-color:var(--color-${n})`;
        document.body.appendChild(p);
        const c = getComputedStyle(p).backgroundColor;
        p.remove();
        return c;
    }, name);

async function waitTheme(page: Page, def: ThemeDef) {
    await expect
        .poll(async () => is(await tok(page, 'primary'), def.primary), { message: `${def.name} primary ${def.primary}`, timeout: 12_000, intervals: [100, 250, 500] })
        .toBe(true);
}

let seq = 0;
/** 앵커에서 위로 올라가 처음 만나는, 테두리와 둥근 모서리가 있는 요소 */
async function boxOf(page: Page, anchor: Locator): Promise<Locator> {
    const key = `qa-v2-box-${++seq}`;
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

/** scope 안에서 svg를 품고 그려진 글이 정확히 label인 가장 안쪽 요소(코인 칩)를 찾는다 */
async function findChip(scope: Locator, label: string): Promise<Locator> {
    const key = `qa-v2-chip-${++seq}`;
    await expect
        .poll(
            () =>
                scope.first().evaluate(
                    (root, { label, key }) => {
                        const shown = (el: Element) =>
                            ((el as HTMLElement).innerText ?? '').replace(/\s+/g, ' ').trim();
                        const all = [root, ...root.querySelectorAll('*')].filter(
                            (el) => !(el instanceof SVGElement) && el.querySelector('svg') && shown(el) === label && el.getBoundingClientRect().width > 0,
                        );
                        const inner = all.filter((el) => !all.some((o) => o !== el && el.contains(o)));
                        if (!inner.length) return false;
                        inner[0].setAttribute('data-qa-chip', key);
                        return true;
                    },
                    { label, key },
                ),
            { message: `코인 칩 "${label}"`, timeout: 10_000 },
        )
        .toBe(true);
    return scope.page().locator(`[data-qa-chip="${key}"]`);
}

/** 요소 또는 가장 가까운 조상 중 투명하지 않은 첫 배경색 */
const bgOf = (locator: Locator) =>
    locator.first().evaluate((el) => {
        for (let e: Element | null = el; e; e = e.parentElement) {
            const c = getComputedStyle(e).backgroundColor;
            if (c && c !== 'rgba(0, 0, 0, 0)' && c !== 'transparent') return c;
        }
        return 'rgb(255, 255, 255)';
    });
const colorOf = (locator: Locator) => locator.first().evaluate((el) => getComputedStyle(el).color);
const borderOf = (locator: Locator) => locator.first().evaluate((el) => getComputedStyle(el).borderTopColor);
const flameOf = (scope: Locator) =>
    scope.first().evaluate((root) => {
        const svg = root.querySelector('svg');
        if (!svg) return null;
        const s = getComputedStyle(svg);
        const real = (v: string) => (v && v !== 'none' && !v.startsWith('url') ? v : null);
        return real(s.stroke) ?? real(s.fill) ?? s.color;
    });

const need = (label: string, fg: string, bg: string, min: number) => {
    const ratio = contrastRatio(fg, bg);
    expect(ratio, `${label} 대비 ${ratio.toFixed(2)} < ${min}`).toBeGreaterThanOrEqual(min);
};

test.use({ actionTimeout: 5_000 });

// ═════════════════════════════════════════════════════════════
// A. 표 자체(브라우저 없이): 주황 없음·잔디 단계·테마 간 서로 다름·대비
// ═════════════════════════════════════════════════════════════
const hsv = (hex: string) => {
    const [r, g, b] = hexColor(hex).slice(0, 3).map((v) => v / 255);
    const mx = Math.max(r, g, b);
    const d = mx - Math.min(r, g, b);
    let h = 0;
    if (d) h = mx === r ? 60 * (((g - b) / d + 6) % 6) : mx === g ? 60 * ((b - r) / d + 2) : 60 * ((r - g) / d + 4);
    return { h, s: mx ? d / mx : 0 };
};
const lum = (hex: string) => {
    const [r, g, b] = hexColor(hex)
        .slice(0, 3)
        .map((v) => {
            const c = v / 255;
            return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
        });
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
const lumRatio = (a: string, b: string) => {
    const [hi, lo] = [lum(a), lum(b)].sort((x, y) => y - x);
    return (hi + 0.05) / (lo + 0.05);
};

test.describe('A. 3-12d 색 표(코인·연속·잔디·힌트): 주황 없음, 잔디 단계, 테마 간 서로 다름', () => {
    test('6테마의 코인·연속·잔디·힌트 값에 옛 주황 4값이 없고 색상각 20~50도·채도 0.30 이상인 값이 없다(완료 조건 5·6)', () => {
        for (const d of THEME_DEFS) {
            for (const hex of [d.primary, d.strong, ...d.coin, ...d.streak, ...d.grass, ...HINT_SLATE]) {
                expect(OLD_ORANGE, `${d.name} ${hex}가 옛 주황`).not.toContain(hex.toLowerCase());
                const { h, s } = hsv(hex);
                expect(h >= 20 && h <= 50 && s >= 0.3, `${d.name} ${hex} 색상각 ${h.toFixed(0)}° 채도 ${s.toFixed(2)}가 주황 범위`).toBe(false);
            }
        }
    });

    test('잔디 1→2→3 단계는 단계마다 어두워지고 이웃 휘도비가 1.5 이상이다(Mint 제외, 완료 조건 4)', () => {
        for (const d of THEME_DEFS.slice(1)) {
            const [g1, g2, g3] = d.grass;
            expect(lum(g1), `${d.name} grass-1 > grass-2`).toBeGreaterThan(lum(g2));
            expect(lum(g2), `${d.name} grass-2 > grass-3`).toBeGreaterThan(lum(g3));
            expect(lumRatio(g1, g2), `${d.name} grass 1-2 비`).toBeGreaterThanOrEqual(1.5);
            expect(lumRatio(g2, g3), `${d.name} grass 2-3 비`).toBeGreaterThanOrEqual(1.5);
        }
    });

    test('테마 6개의 코인 배경·배지 배경·잔디 1~3 값이 서로 모두 다르다(완료 조건 4)', () => {
        for (const [label, pick] of [
            ['coin-subtle', (d: ThemeDef) => d.coin[0]],
            ['streak-subtle', (d: ThemeDef) => d.streak[0]],
            ['grass-1', (d: ThemeDef) => d.grass[0]],
            ['grass-2', (d: ThemeDef) => d.grass[1]],
            ['grass-3', (d: ThemeDef) => d.grass[2]],
        ] as const) {
            // 설계 4-2절 표 값 그대로: Sky coin-subtle(#e6f2fc)은 Sky border와 같을 수 있으나 6테마끼리는 달라야 한다
            const values = THEME_DEFS.map((d) => pick(d).toLowerCase());
            expect(new Set(values).size, `${label} 6테마 값 ${values.join(', ')}`).toBe(6);
        }
    });

    test('대비 재계산(손계산 검증): 코인·연속·복구 버튼 글자 쌍이 4.5 이상이고 설계 문서 표 값과 0.05 안으로 같다', () => {
        // 설계 문서 4-2절 코인·배지 대비 손계산 값: coin-strong/subtle, streak-strong/subtle, 복구 버튼 흰 글자/streak-strong
        const doc: Record<string, { coin: number; streak: number; button: number }> = {
            MINT_TERMINAL: { coin: 4.8, streak: 4.8, button: 5.5 },
            SKY_BREEZE: { coin: 7.7, streak: 7.7, button: 8.7 },
            MIDNIGHT_CODER: { coin: 7.3, streak: 7.3, button: 9.2 },
            LAVENDER_STUDY: { coin: 6.2, streak: 6.2, button: 7.9 },
            PEACH_BLOSSOM: { coin: 5.2, streak: 4.7, button: 6.7 },
            CYBER_YELLOW: { coin: 5.1, streak: 5.1, button: 6.2 },
        };
        for (const d of THEME_DEFS) {
            const coin = contrastRatio(rgbOf(d.coin[1]), rgbOf(d.coin[0]));
            const streak = contrastRatio(rgbOf(d.streak[2]), rgbOf(d.streak[0]));
            const button = contrastRatio('rgb(255, 255, 255)', rgbOf(d.streak[2]));
            need(`${d.name} coin-strong/coin-subtle`, rgbOf(d.coin[1]), rgbOf(d.coin[0]), 4.5);
            need(`${d.name} coin-ink/coin-subtle`, rgbOf(d.coin[2]), rgbOf(d.coin[0]), 4.5);
            need(`${d.name} streak-strong/streak-subtle`, rgbOf(d.streak[2]), rgbOf(d.streak[0]), 4.5);
            need(`${d.name} streak-ink/streak-subtle`, rgbOf(d.streak[3]), rgbOf(d.streak[0]), 4.5);
            need(`${d.name} 흰 글자/복구 버튼`, 'rgb(255, 255, 255)', rgbOf(d.streak[2]), 4.5);
            expect(Math.abs(coin - doc[d.code].coin), `${d.name} 코인 대비 ${coin.toFixed(2)} 설계 ${doc[d.code].coin}`).toBeLessThanOrEqual(0.05);
            expect(Math.abs(streak - doc[d.code].streak), `${d.name} 배지 대비 ${streak.toFixed(2)} 설계 ${doc[d.code].streak}`).toBeLessThanOrEqual(0.05);
            expect(Math.abs(button - doc[d.code].button), `${d.name} 버튼 대비 ${button.toFixed(2)} 설계 ${doc[d.code].button}`).toBeLessThanOrEqual(0.05);
        }
        // 힌트 슬레이트 쌍
        need('hint-strong/hint-subtle', rgbOf('#475569'), rgbOf('#f1f5f9'), 4.5);
        need('hint-ink/hint-subtle', rgbOf('#1e293b'), rgbOf('#f1f5f9'), 4.5);
    });
});

// ═════════════════════════════════════════════════════════════
// B. 마이페이지(ACTIVE): 코인 칩·학습 잔디·월간 퀘스트·사이드바 안내·연속 학습 타일 불꽃
// ═════════════════════════════════════════════════════════════
test.describe('B. 마이페이지(ACTIVE)에서 테마 6종 × 코인 칩·잔디·퀘스트·사이드바 안내·불꽃', () => {
    for (const def of THEME_DEFS) {
        test(`${def.name}: 헤더·프로필 코인 칩, 잔디 4단계, 퀘스트 막대·받은 점, 사이드바 안내, 연속 학습 불꽃이 테마 색`, async ({ page }) => {
            await resetFakes(myFakes(def.code, ACTIVE));
            await page.setViewportSize({ width: 1280, height: 900 });
            await page.emulateMedia({ reducedMotion: 'reduce' });
            await signIn(page);
            await page.goto('/mypage');
            await expect(page.getByRole('heading', { level: 2, name: ME.nickname, exact: true }).filter({ visible: true })).toBeVisible({ timeout: 15_000 });
            await waitHydrated(page.getByRole('button', { name: '닉네임 수정', exact: true }).filter({ visible: true }));
            await waitTheme(page, def);

            // 코인 칩(완료 조건 7): 헤더·프로필 카드
            for (const [where, scope] of [
                ['헤더', profileLink(page)],
                ['프로필 카드', page.locator('main')],
            ] as const) {
                const chip = await findChip(scope, COIN_LABEL);
                const [bg, fg] = [await bgOf(chip), await colorOf(chip)];
                expect(is(bg, def.coin[0]), `${def.name} ${where} 코인 칩 바탕 ${bg} 기대 coin-subtle ${def.coin[0]}`).toBe(true);
                expect(is(fg, def.coin[1]), `${def.name} ${where} 코인 칩 글자 ${fg} 기대 coin-strong ${def.coin[1]}`).toBe(true);
                expect(contrastRatio(fg, bg), `${def.name} ${where} 코인 칩 대비`).toBeGreaterThanOrEqual(4.5);
            }

            // 학습 잔디(완료 조건 4): 칸 색이 [grass-0 고정, grass-1~3]
            const img = page.getByRole('img', { name: `최근 12주 활동 ${TOTAL}회`, exact: true });
            await expect(img).toBeVisible({ timeout: 10_000 });
            const cells = await img.evaluate((root) => {
                const isCell = (el: Element) => {
                    const r = el.getBoundingClientRect();
                    const s = getComputedStyle(el);
                    return s.display !== 'none' && s.visibility !== 'hidden' && r.width >= 8 && r.width <= 20 && Math.abs(r.width - r.height) <= 1;
                };
                const all = [...root.querySelectorAll('*')].filter(isCell);
                const inner = all.filter((el) => !all.some((o) => o !== el && el.contains(o)));
                const out = inner.map((el) => {
                    const r = el.getBoundingClientRect();
                    const s = getComputedStyle(el);
                    const bg = s.backgroundColor;
                    return { x: r.x, y: r.y, color: bg && bg !== 'rgba(0, 0, 0, 0)' && bg !== 'transparent' ? bg : s.fill };
                });
                out.sort((a, b) => (Math.abs(a.y - b.y) > 2 ? a.y - b.y : a.x - b.x));
                return out.map((c) => c.color);
            });
            expect(cells, '잔디 84칸').toHaveLength(84);
            const levels = [GRASS_0, ...def.grass];
            cells.forEach((color, i) => {
                const want = levels[Math.min(PATTERN[i % PATTERN.length], 3)];
                expect(is(color, want), `${def.name} 잔디 ${i}번 칸 ${color} 기대 ${want}`).toBe(true);
            });

            // 월간 퀘스트(완료 조건 9)
            const card = await boxOf(page, heading(page, QUEST_TITLE));
            const row = (label: string) =>
                card.getByText(label, { exact: true }).first().locator('xpath=ancestor::*[contains(normalize-space(.), "/5회") and .//*[@role="img"]][1]');
            for (const label of [CREATE_ROW, SOLVE_ROW]) {
                const r = row(label);
                await expect(r).toBeVisible();
                const bars = await r.evaluate((root) => {
                    const out: string[] = [];
                    for (const el of root.querySelectorAll('*')) {
                        const b = el.getBoundingClientRect();
                        const c = getComputedStyle(el).backgroundColor;
                        if (b.height > 0 && b.height <= 12 && b.width > 0 && c !== 'rgba(0, 0, 0, 0)' && c !== 'transparent') out.push(c);
                    }
                    return out;
                });
                const hasFill = bars.some((c) => is(c, def.strong));
                expect(hasFill, `${def.name} ${label} 막대(바탕이 primary-strong ${def.strong}인 얇은 요소) 실제 ${bars.join(' / ')}`).toBe(true);
                if (def.primary.toLowerCase() !== def.strong.toLowerCase()) {
                    expect(bars.some((c) => is(c, def.primary)), `${def.name} ${label} 막대에 옛 primary(${def.primary})가 남음`).toBe(false);
                }
            }
            const got = card.getByRole('img', { name: /, 받음$/ });
            await expect(got.first(), '받은 단계 점').toBeVisible();
            for (const dot of await got.all()) {
                const hasStrongBorder = await dot.evaluate((root, strongRgb) => {
                    for (const el of [root, ...root.querySelectorAll('*')]) {
                        const s = getComputedStyle(el);
                        if (parseFloat(s.borderTopWidth) > 0 && s.borderTopColor === strongRgb) return true;
                    }
                    return false;
                }, rgbOf(def.strong));
                expect(hasStrongBorder, `${def.name} 받은 점 테두리가 primary-strong ${def.strong}`).toBe(true);
            }

            // 사이드바 월간 퀘스트 안내(완료 조건 7)
            const note = noteText(page, NOTE_SOLVE_2);
            await expect(note).toBeVisible();
            const [nb, nf] = [await bgOf(note), await colorOf(note)];
            expect(is(nb, def.coin[0]), `${def.name} 퀘스트 안내 바탕 ${nb} 기대 coin-subtle ${def.coin[0]}`).toBe(true);
            expect(is(nf, def.coin[2]), `${def.name} 퀘스트 안내 본문 ${nf} 기대 coin-ink ${def.coin[2]}`).toBe(true);

            // 연속 학습 타일 불꽃(완료 조건 8)
            const tile = await boxOf(page, text(page, TILE_LABEL));
            await expect(tile).toContainText('18일 연속 학습');
            const flame = await flameOf(tile);
            expect(is(flame, def.streak[2]), `${def.name} 연속 학습 불꽃 ${flame} 기대 streak-strong ${def.streak[2]}`).toBe(true);
        });
    }
});

// ═════════════════════════════════════════════════════════════
// C. 마이페이지(복구 대기): 복구 배너
// ═════════════════════════════════════════════════════════════
test.describe('C. 복구 배너가 테마의 streak 색(완료 조건 8)', () => {
    for (const def of THEME_DEFS) {
        test(`${def.name}: 배너 바탕 streak-subtle·테두리 streak-border·글자 ink/strong, 복구 버튼 바탕 streak-strong·흰 글자(4.5:1 이상)`, async ({ page }) => {
            await resetFakes(myFakes(def.code, RECOVERABLE));
            await page.setViewportSize({ width: 1280, height: 900 });
            await page.emulateMedia({ reducedMotion: 'reduce' });
            await signIn(page);
            await page.goto('/mypage');
            await expect(heading(page, BANNER_TITLE)).toBeVisible({ timeout: 15_000 });
            await waitHydrated(page.getByRole('button', { name: RECOVER, exact: true }));
            await waitTheme(page, def);
            const banner = await boxOf(page, heading(page, BANNER_TITLE));
            const [bg, border] = [await bgOf(banner), await borderOf(banner)];
            expect(is(bg, def.streak[0]), `${def.name} 배너 바탕 ${bg} 기대 streak-subtle ${def.streak[0]}`).toBe(true);
            expect(is(border, def.streak[1]), `${def.name} 배너 테두리 ${border} 기대 streak-border ${def.streak[1]}`).toBe(true);
            for (const [label, el] of [
                ['제목', heading(page, BANNER_TITLE)],
                ['설명', text(banner, BANNER_DESC)],
            ] as const) {
                const c = await colorOf(el);
                expect(is(c, def.streak[2]) || is(c, def.streak[3]), `${def.name} 배너 ${label} 글자 ${c} 기대 streak-strong(${def.streak[2]}) 또는 streak-ink(${def.streak[3]})`).toBe(true);
                expect(contrastRatio(c, bg), `${def.name} 배너 ${label} 대비`).toBeGreaterThanOrEqual(4.5);
            }
            const button = page.getByRole('button', { name: RECOVER, exact: true });
            // 색 전환(transition)이 끝난 뒤의 값으로 본다
            let [bb, bf] = ['', ''];
            await expect
                .poll(
                    async () => {
                        [bb, bf] = await button.evaluate((el) => [getComputedStyle(el).backgroundColor, getComputedStyle(el).color]);
                        return is(bb, def.streak[2]) && is(bf, '#fcfcfc');
                    },
                    { timeout: 3_000 },
                )
                .toBe(true)
                .catch(() => undefined);
            expect(is(bb, def.streak[2]), `${def.name} 복구 버튼 바탕 ${bb} 기대 streak-strong ${def.streak[2]}`).toBe(true);
            expect(is(bf, '#fcfcfc'), `${def.name} 복구 버튼 글자 ${bf} 기대 앱의 흰색 토큰(--color-white #fcfcfc, text-white)`).toBe(true);
            expect(contrastRatio(bf, bb), `${def.name} 복구 버튼 대비`).toBeGreaterThanOrEqual(4.5);
        });
    }
});

// ═════════════════════════════════════════════════════════════
// D. 스터디 aside 연속 참여 배지
// ═════════════════════════════════════════════════════════════
test.describe('D. 스터디 aside 연속 참여 배지가 테마의 streak 색(완료 조건 8)', () => {
    for (const def of THEME_DEFS) {
        test(`${def.name}: 배지 바탕 streak-subtle, 불꽃 streak-strong`, async ({ page }) => {
            await resetFakes(
                studyFakes({
                    extra: {
                        coins: true,
                        coinTransactions: [],
                        quests: questState({ create: 0, solve: 1 }),
                        streakApi: true,
                        streak: ACTIVE,
                        usersBackend: true,
                        user: themeUser(def.code, { nickname: 'tester', accounts: [{ provider: 'google', email: 'tester@example.com' }], attendance: [] }),
                        ...themeCosmetics(def.code),
                    },
                }),
            );
            await page.setViewportSize({ width: 1280, height: 900 });
            await page.emulateMedia({ reducedMotion: 'reduce' });
            await studySignIn(page);
            await page.goto(STUDY_PATH);
            await expect(text(page, ASIDE_LABEL)).toBeVisible({ timeout: 15_000 });
            await waitTheme(page, def);
            const card = await boxOf(page, text(page, ASIDE_LABEL));
            await expect(card).toContainText('18일 연속 참여');
            // 배지 = 불꽃 아이콘을 품은 48px 정사각 상자(streakParts.tsx:48). 일수 글자색은 바꾸지 않는다
            const badge = card.locator('svg').first().locator('xpath=..');
            const [bg, flame] = [await bgOf(badge), await flameOf(badge)];
            expect(is(bg, def.streak[0]), `${def.name} 연속 참여 배지 바탕 ${bg} 기대 streak-subtle ${def.streak[0]}`).toBe(true);
            expect(is(flame, def.streak[2]), `${def.name} 연속 참여 불꽃 ${flame} 기대 streak-strong ${def.streak[2]}`).toBe(true);
            expect(contrastRatio(flame!, bg), `${def.name} 불꽃/배지 바탕 대비(아이콘 3 이상)`).toBeGreaterThanOrEqual(3);
        });
    }
});

// ═════════════════════════════════════════════════════════════
// E. 힌트는 6테마 공통 슬레이트(완료 조건 5·10)
// ═════════════════════════════════════════════════════════════
test.describe('E. 6테마 어디에서도 힌트·코인·배지·잔디 토큰이 주황이 아니고 힌트는 모두 같다(완료 조건 5·6)', () => {
    for (const def of THEME_DEFS) {
        test(`${def.name}: 화면에서 읽은 hint 4개가 슬레이트이고 옛 주황 값·주황 범위 값이 토큰 전체에 없다`, async ({ page }) => {
            await resetFakes(myFakes(def.code, ACTIVE));
            await page.setViewportSize({ width: 1280, height: 900 });
            await signIn(page);
            await page.goto('/mypage');
            await expect(page.getByRole('heading', { level: 2, name: ME.nickname, exact: true }).filter({ visible: true })).toBeVisible({ timeout: 15_000 });
            await waitTheme(page, def);
            const names = [
                'hint-subtle', 'hint-border', 'hint-strong', 'hint-ink',
                'coin-subtle', 'coin-strong', 'coin-ink',
                'streak-subtle', 'streak-border', 'streak-strong', 'streak-ink',
                'grass-1', 'grass-2', 'grass-3',
                'primary', 'primary-hover', 'primary-strong', 'primary-subtle', 'primary-border', 'primary-soft', 'primary-ink', 'primary-deep', 'focus',
            ];
            const hex = (v: string) => {
                const [r, g, b] = toSrgb(v).map((x) => Math.round(x));
                return `#${[r, g, b].map((x) => x.toString(16).padStart(2, '0')).join('')}`;
            };
            for (const n of names) {
                const v = await tok(page, n);
                const h = hex(v);
                expect(OLD_ORANGE, `${def.name} ${n}=${h}가 옛 주황`).not.toContain(h);
                const { h: hue, s } = hsv(h);
                expect(hue >= 20 && hue <= 50 && s >= 0.3, `${def.name} ${n}=${h} 색상각 ${hue.toFixed(0)}° 채도 ${s.toFixed(2)}가 주황 범위`).toBe(false);
            }
            for (const [i, n] of ['hint-subtle', 'hint-border', 'hint-strong', 'hint-ink'].entries()) {
                const v = await tok(page, n);
                expect(is(v, HINT_SLATE[i]), `${def.name} ${n}=${v} 기대 ${HINT_SLATE[i]}`).toBe(true);
            }
        });
    }
});
