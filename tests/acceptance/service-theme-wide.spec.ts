// 이슈 #213(개편 3차 3-12e, 2a): 서비스 테마 색 범위 확대 — 헤더 바탕·헤더 아래 선·페이지 바탕의 "그려진 색" 인수 테스트
// (구현 전에 설계 문서 8절 완료 조건과 4절 토큰 표만 보고 씀).
//
// 근거: docs/stage3-12e-theme-wide.md 4-2절 값 표, 4-4절 대비, 8절 완료 조건 1~8, 10절 PM 질문 확정(1 = 2a 범위, 2 = Mint 불변, 3 = muted·페이지 진하기 조정 없음,
// 4 = 헤더 안 muted 글자는 foreground-secondary, 5 = 모바일 메뉴 버튼 hover 그대로, 6 = Cyber·Peach 페이지는 색이 보이는 쪽).
// 토큰 이름(--color-header, --color-header-border, --color-page)과 값은 설계 문서가 정했으므로 그대로 읽는다.
//
// QA가 정한 해석(팀장 확인 필요):
// 1. 헤더 바탕은 <header>(role=banner)의 계산된 background-color가 알파 0.9(헤더 토큰 색), 아래 선은 border-bottom-color가 알파 0.8(header-border 토큰 색)이다
//    (설계 6절 클래스 변경 `border-header-border/80 bg-header/90`, 완료 조건 2의 rgba 값).
//    사람 눈에 보이는 색은 헤더 뒤의 흰 껍데기(bg-surface)와 겹친 값이므로, 대비는 겹친 색으로 잰다(설계 손계산은 겹치지 않은 원색 기준, 겹치면 조금 더 밝아져 안전한 쪽).
// 2. "페이지 바탕"은 본문 영역을 덮는 큰 요소(폭 화면의 절반 이상, 높이 300px 이상)의 배경이다. 홈·스터디·내 학습·마이페이지·404에서 그런 요소 중 하나가 해당 테마의 --color-page 색이어야 한다.
//    테마가 Mint가 아니면 --color-canvas 색(#f8fafc)의 큰 요소는 더 이상 없어야 한다(Mint는 page = canvas라 이 검사를 건너뛴다).
//    카드 안 회색 상자(bg-canvas)는 작은 요소라 이 검사에 안 걸리고, 따로 "그대로 있다"를 본다.
// 3. 404는 AppShell이 없어 서버 값이 아니라 저장소(localStorage)에 남은 테마로 칠해진다. 같은 브라우저에서 해당 테마 화면을 먼저 열고 404를 연다.
// 4. 로그인·온보딩 바탕은 --color-surface(흰색)이고 테마를 따르지 않는다(완료 조건 4).
// 5. 헤더 안 글자 대비: 헤더 안에서 그려진 글(자기 글자 노드가 있는 요소)은 모두 4.5 이상, 아이콘만 있는 버튼은 3 이상. 어느 글자색을 쓰는지는 정하지 않는다(muted면 비-Mint에서 4.3~4.4라 실패, secondary면 통과).
// 6. 카드 경계: 흰 카드(rgb(255,255,255) 배경, 둥근 모서리, 폭 200px 이상)와 그 아래 페이지 바탕의 휘도비 1.04 이상(완료 조건 6).
// 7. 완료 조건 8(page 위에 직접 놓이는 정답·오답·힌트·설명 박스)은 화면 목록 확인이 필요해 여기서는 토큰 쌍(page와 박스 색이 같지 않음)과 값 불변만 본다. 목록은 보고서에 적는다.
//
// 가짜 데이터: 닉네임 "서연 (테스트)". 모든 값은 (테스트) 데이터다.
import type { Locator, Page } from '@playwright/test';
import { test, expect } from './support/browser';
import { BROWSER_URL } from './support/env';
import { resetFakes, type FakeState } from './support/fakes';
import { studyFakes, studyHeading, STUDY_PATH, signIn as studySignIn } from './support/study';
import { homeHeading } from './support/home';
import { questState } from './support/coin-shape.mjs';
import { contrastRatio, hexColor, sameColor as sameRgba, toSrgb } from './support/color';

// ─── 6테마 표(설계 4-2절, 4-3절) ───────────────────────────────
interface Wide {
    code: string;
    name: string;
    header: string;
    line: string;
    page: string;
    /** 같은 테마의 기존 토큰(service-theme.spec.ts 표와 같은 값) */
    strong: string;
    subtle: string;
    border: string;
    coinSubtle: string;
}
const WIDE: Wide[] = [
    { code: 'MINT_TERMINAL', name: 'Mint Terminal', header: '#ffffff', line: '#e2e8f0', page: '#f8fafc', strong: '#047857', subtle: '#ecfdf5', border: '#d1fae5', coinSubtle: '#d1fae5' },
    { code: 'SKY_BREEZE', name: 'Sky Breeze', header: '#f0f7fd', line: '#9cc8f5', page: '#f6fafe', strong: '#20469b', subtle: '#f0f7fd', border: '#e6f2fc', coinSubtle: '#e6f2fc' },
    { code: 'MIDNIGHT_CODER', name: 'Midnight Coder', header: '#eef6f3', line: '#6790a1', page: '#f6fafc', strong: '#354961', subtle: '#eef6f3', border: '#d4e9e0', coinSubtle: '#d4e9e0' },
    { code: 'LAVENDER_STUDY', name: 'Lavender Study', header: '#f8f5fc', line: '#c2a2dc', page: '#fbf9f5', strong: '#624384', subtle: '#f8f5fc', border: '#eee0eb', coinSubtle: '#eee0eb' },
    { code: 'PEACH_BLOSSOM', name: 'Peach Blossom', header: '#fdf4f4', line: '#f0b7c3', page: '#fef9ee', strong: '#9a4034', subtle: '#fdf4e0', border: '#fbe9c8', coinSubtle: '#f9dede' },
    { code: 'CYBER_YELLOW', name: 'Cyber Yellow', header: '#eef8f8', line: '#d2e29f', page: '#fdfcd0', strong: '#3a6871', subtle: '#f2f6e2', border: '#e4eec5', coinSubtle: '#e4eec5' },
];
const MINT = WIDE[0];
const OTHERS = WIDE.slice(1);
/** 닉네임 진한 컬러 10종(support/cosmetics-shape.mjs COLORS의 ink) */
const NICK_INK = ['#9F1239', '#C2410C', '#854D0E', '#3F6212', '#047857', '#0369A1', '#4338CA', '#6D28D9', '#BE185D', '#0F766E'];
const MUTED = '#64748b';
const SECONDARY = '#475569';
const BODY = '#1e293b';
const WHITE = '#ffffff';
/** 테마를 따르지 않고 2a에서도 안 바뀌는 토큰(설계 완료 조건 5, 4-5절) */
const UNCHANGED: [string, string][] = [
    ['canvas', '#f8fafc'],
    ['surface', '#ffffff'],
    ['border', '#e2e8f0'],
    ['hint-subtle', '#f1f5f9'],
    ['hint-border', '#cbd5e1'],
    ['error-subtle', '#fff1f2'],
];

// ─── 계산 도우미(브라우저 없이) ─────────────────────────────────
const lum = (hex: string) => {
    const [r, g, b] = hexColor(hex)
        .slice(0, 3)
        .map((v) => {
            const c = v / 255;
            return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
        });
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
const ratio = (a: string, b: string) => {
    const [hi, lo] = [lum(a), lum(b)].sort((x, y) => y - x);
    return (hi + 0.05) / (lo + 0.05);
};
const rgbOf = (hex: string) => `rgb(${hexColor(hex).slice(0, 3).join(', ')})`;
const is = (value: string | null | undefined, hex: string, alpha = 1) => {
    const [r, g, b] = hexColor(hex);
    return !!value && sameRgba(value, [r, g, b, alpha]);
};
/** 알파 0.9로 흰 바탕 위에 겹친 헤더 색(hex) */
const overWhite = (hex: string, alpha = 0.9) => {
    const [r, g, b] = hexColor(hex);
    const c = [r, g, b].map((v) => Math.round(v * alpha + 255 * (1 - alpha)));
    return `#${c.map((v) => v.toString(16).padStart(2, '0')).join('')}`;
};
const need = (label: string, a: string, b: string, min: number) => {
    const r = ratio(a, b);
    expect(r, `${label} 대비 ${r.toFixed(3)} < ${min}`).toBeGreaterThanOrEqual(min);
};

// ═════════════════════════════════════════════════════════════
// A. 표 자체(브라우저 없이): 휘도 창·대비·구분 (완료 조건 6, 7, 8 일부)
// ═════════════════════════════════════════════════════════════
test.describe('A. 6테마 값 표의 대비·휘도 재계산(설계 손계산 검증)', () => {
    test('page 휘도는 0.944 이상 0.959 이하이고 흰 카드와 1.04 이상, foreground-muted·foreground-body와 4.5 이상이다(완료 조건 6)', () => {
        for (const t of WIDE) {
            const l = lum(t.page);
            expect(l, `${t.name} page 휘도 ${l.toFixed(4)}`).toBeGreaterThanOrEqual(0.944);
            expect(l, `${t.name} page 휘도 ${l.toFixed(4)}`).toBeLessThanOrEqual(0.959);
            need(`${t.name} 흰색/page`, WHITE, t.page, 1.04);
            need(`${t.name} foreground-muted/page`, MUTED, t.page, 4.5);
            need(`${t.name} foreground-body/page`, BODY, t.page, 4.5);
        }
    });

    test('Mint 외 5테마의 흰 카드/page 휘도비는 Mint(현재 값)보다 낮지 않다(설계 3절 "Mint 현재 이상")', () => {
        const mint = ratio(WHITE, MINT.page);
        for (const t of OTHERS) expect(ratio(WHITE, t.page), `${t.name} 흰색/page`).toBeGreaterThanOrEqual(mint - 0.0005);
    });

    test('header 휘도는 0.90 이상(원색·흰 바탕에 0.9로 겹친 색 모두)이고 로고 primary-strong/header 4.5 이상이다', () => {
        for (const t of WIDE) {
            expect(lum(t.header), `${t.name} header 휘도`).toBeGreaterThanOrEqual(0.9);
            const seen = overWhite(t.header);
            expect(lum(seen), `${t.name} 겹친 header 휘도`).toBeGreaterThanOrEqual(0.9);
            need(`${t.name} primary-strong/header`, t.strong, t.header, 4.5);
            need(`${t.name} primary-strong/겹친 header`, t.strong, seen, 4.5);
        }
    });

    test('닉네임 진한 10색이 6테마의 header·겹친 header·page 위에서 모두 4.5 이상이다(Midnight 경계 포함)', () => {
        for (const t of WIDE) {
            for (const c of NICK_INK) {
                for (const [where, bg] of [['header', t.header], ['겹친 header', overWhite(t.header)], ['page', t.page]] as const) {
                    need(`${t.name} ${c}/${where}`, c, bg, 4.5);
                }
            }
        }
    });

    test('흰 사이드바/header 휘도비는 Mint 외 5테마에서 원색·겹친 색 모두 1.05 이상이다(완료 조건 7)', () => {
        for (const t of OTHERS) {
            need(`${t.name} 흰색/header`, WHITE, t.header, 1.05);
            need(`${t.name} 흰색/겹친 header`, WHITE, overWhite(t.header), 1.05);
        }
        expect(ratio(WHITE, MINT.header), 'Mint는 헤더가 흰색이라 1.00').toBeCloseTo(1, 5);
    });

    test('header 안에 foreground-muted 글자가 있으면 5테마에서 4.5 미만이라 foreground-secondary(4.5 이상)로 바꿔야 한다(결정 4의 근거)', () => {
        for (const t of OTHERS) {
            expect(ratio(MUTED, t.header), `${t.name} muted/header`).toBeLessThan(4.5);
            need(`${t.name} secondary/header`, SECONDARY, t.header, 4.5);
            need(`${t.name} secondary/겹친 header`, SECONDARY, overWhite(t.header), 4.5);
        }
    });

    test('헤더 안 코인 칩(coin-subtle) 모양이 header와 1.05 이상으로 구분된다(Sky 경계, 설계 위험 1)', () => {
        for (const t of OTHERS) need(`${t.name} coin-subtle/겹친 header`, t.coinSubtle, overWhite(t.header), 1.05);
    });

    test('Mint는 현재 값 그대로다: header #ffffff, 선 #e2e8f0, page #f8fafc(완료 조건 2의 표 값)', () => {
        expect([MINT.header, MINT.line, MINT.page]).toEqual(['#ffffff', '#e2e8f0', '#f8fafc']);
    });

    test('5테마의 header·선·page는 Mint와 모두 다르고 5테마끼리 header도 서로 모두 다르다(완료 조건 3)', () => {
        for (const key of ['header', 'line', 'page'] as const) {
            for (const t of OTHERS) expect(t[key], `${t.name} ${key}가 Mint와 같음`).not.toBe(MINT[key]);
        }
        expect(new Set(OTHERS.map((t) => t.header)).size, '5테마 header 서로 다름').toBe(5);
    });

    test('page 색이 힌트·오류·테마 연한 면(primary-subtle, primary-border)의 바탕 색과 같지 않다(구분 유지, 완료 조건 8)', () => {
        for (const t of WIDE) {
            for (const other of ['#f1f5f9', '#fff1f2', t.subtle, t.border]) {
                if (t === MINT && other === t.page) continue;
                expect(other.toLowerCase(), `${t.name} page ${t.page}가 박스 색 ${other}와 같음`).not.toBe(t.page);
            }
        }
    });
});

// ─── 가짜 데이터 ───────────────────────────────────────────────
const ME = { id: 'user-1', nickname: '서연 (테스트)', email: 'seoyeon@example.com' };
const DAY = 24 * 60 * 60 * 1000;
const KST = 9 * 60 * 60 * 1000;
const kstDate = (ms = Date.now()) => new Date(ms + KST).toISOString().slice(0, 10);
const addDays = (iso: string, n: number) => new Date(Date.parse(`${iso}T00:00:00Z`) + n * DAY).toISOString().slice(0, 10);
const activity = () => ({ days: Array.from({ length: 84 }, (_, i) => ({ date: addDays(kstDate(), i - 83), count: [0, 1, 2, 3, 0, 4, 10][i % 7] })) });
const week = () => Array.from({ length: 7 }, (_, i) => ({ date: addDays(kstDate(), i - 6), attended: i % 2 === 0 }));
const BALANCE = 24;

function wideFakes(code: string, nicknameColor: string | null = null): Partial<FakeState> {
    const base = studyFakes();
    return {
        ...base,
        responses: { ...(base.responses ?? {}), '/users/me/activity': activity() },
        user: {
            id: ME.id,
            nickname: ME.nickname,
            image: null,
            accounts: [{ provider: 'google', email: ME.email }],
            attendance: week(),
            nicknameColor,
            serviceTheme: code,
            coinBalance: BALANCE,
        },
        usersBackend: true,
        takenNicknames: [ME.nickname],
        coins: true,
        coinTransactions: [],
        quests: questState({ create: 2, solve: 2 }),
        streakApi: true,
        streak: { state: 'ACTIVE', days: 18 },
        cosmeticsApi: true,
        cosmetics: { color: { selected: nicknameColor, owned: nicknameColor ? [nicknameColor] : [] }, theme: { selected: code, owned: Array.from(new Set(['MINT_TERMINAL', code])) } },
        explore: true,
        myLearning: true,
        learning: { answered: [], created: [] },
    };
}

// ─── 화면 도우미 ───────────────────────────────────────────────
const heading = (page: Page, name: string, level = 1) => page.getByRole('heading', { name, exact: true, level }).filter({ visible: true });
const header = (page: Page) => page.getByRole('banner').first();

interface Route {
    label: string;
    path: string;
    ready: (page: Page) => Locator;
}
const ROUTES: Route[] = [
    { label: '홈', path: '/', ready: (p) => homeHeading(p) },
    { label: '스터디 상세', path: STUDY_PATH, ready: (p) => studyHeading(p) },
    { label: '마이페이지', path: '/mypage', ready: (p) => heading(p, '마이페이지') },
    { label: '내 학습', path: '/my-learning', ready: (p) => heading(p, '내 학습') },
];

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

async function waitPrimary(page: Page, hex: string) {
    await expect
        .poll(async () => is(await tok(page, 'primary'), hex), { message: `테마 primary ${hex}`, timeout: 12_000, intervals: [100, 250, 500] })
        .toBe(true);
}
const PRIMARY: Record<string, string> = {
    MINT_TERMINAL: '#10b981',
    SKY_BREEZE: '#4994ec',
    MIDNIGHT_CODER: '#354961',
    LAVENDER_STUDY: '#624384',
    PEACH_BLOSSOM: '#f7d0d8',
    CYBER_YELLOW: '#fbf889',
};

async function open(page: Page, t: Wide, route: Route, { width = 1280, height = 900 } = {}) {
    await page.setViewportSize({ width, height });
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.goto(route.path);
    await expect(route.ready(page)).toBeVisible({ timeout: 20_000 });
    await waitPrimary(page, PRIMARY[t.code]);
    await expect(header(page)).toBeVisible();
}

/** 본문 영역을 덮는 큰 요소(폭 절반 이상, 높이 300px 이상) 중 불투명한 배경색 목록 */
const bigBackgrounds = (page: Page) =>
    page.evaluate(() => {
        const out: string[] = [];
        for (const el of Array.from(document.querySelectorAll('body *'))) {
            const r = el.getBoundingClientRect();
            if (r.width < innerWidth * 0.5 || r.height < 300) continue;
            const c = getComputedStyle(el).backgroundColor;
            if (c && c !== 'rgba(0, 0, 0, 0)' && c !== 'transparent') out.push(c);
        }
        return out;
    });

/** 요소에서 문서 맨 위까지 겹쳐 있는 배경 층들(바깥 → 안쪽) */
const layersOf = (locator: Locator) =>
    locator.first().evaluate((el) => {
        const layers: string[] = [];
        for (let e: Element | null = el; e; e = e.parentElement) layers.push(getComputedStyle(e).backgroundColor);
        return layers.reverse();
    });

/** 겹쳐 보이는 불투명 색 [r, g, b] */
function compose(layers: string[]): [number, number, number] {
    let [r, g, b] = [255, 255, 255];
    for (const layer of layers) {
        const [lr, lg, lb, la] = toSrgb(layer);
        if (la <= 0) continue;
        [r, g, b] = [lr * la + r * (1 - la), lg * la + g * (1 - la), lb * la + b * (1 - la)];
    }
    return [r, g, b];
}
const css = ([r, g, b]: [number, number, number]) => `rgb(${r}, ${g}, ${b})`;
function withAlpha(fg: string, bg: [number, number, number]) {
    const [r, g, b, a] = toSrgb(fg);
    return css([r * a + bg[0] * (1 - a), g * a + bg[1] * (1 - a), b * a + bg[2] * (1 - a)]);
}

/** 헤더 안에서 자기 글자 노드가 있는 보이는 요소들의 글자색과 겹친 배경 층 */
const headerTexts = (page: Page) =>
    header(page).evaluate((root) => {
        const out: { text: string; color: string; layers: string[] }[] = [];
        for (const el of [root, ...Array.from(root.querySelectorAll('*'))]) {
            if (el instanceof SVGElement) continue;
            const own = Array.from(el.childNodes)
                .filter((n) => n.nodeType === 3)
                .map((n) => (n.textContent ?? '').trim())
                .join('');
            if (!own) continue;
            const r = el.getBoundingClientRect();
            const s = getComputedStyle(el);
            if (r.width === 0 || r.height === 0 || s.visibility !== 'visible') continue;
            const layers: string[] = [];
            for (let e: Element | null = el; e; e = e.parentElement) layers.push(getComputedStyle(e).backgroundColor);
            out.push({ text: own, color: s.color, layers: layers.reverse() });
        }
        return out;
    });

// ═════════════════════════════════════════════════════════════
// B. 6테마 × 4화면: 토큰 18개, 헤더 바탕·선, 페이지 바탕 (완료 조건 1, 2, 3, 4, 5)
// ═════════════════════════════════════════════════════════════
test.describe('B. 6테마의 --color-header·header-border·page 토큰과 4화면의 헤더·선·페이지 바탕', () => {
    for (const t of WIDE) {
        test(`${t.name}: 토큰 3개가 표 값이고 canvas·surface·border·힌트·오류 토큰은 그대로다(완료 조건 1·5)`, async ({ page }) => {
            await resetFakes(wideFakes(t.code));
            await studySignIn(page);
            await open(page, t, ROUTES[0]);
            for (const [name, hex] of [['header', t.header], ['header-border', t.line], ['page', t.page]] as const) {
                const v = await tok(page, name);
                expect.soft(is(v, hex), `${t.name} --color-${name}=${v} 기대 ${hex}`).toBe(true);
            }
            for (const [name, hex] of UNCHANGED) {
                const v = await tok(page, name);
                expect.soft(is(v, hex), `${t.name} --color-${name}=${v} 기대 ${hex}(불변)`).toBe(true);
            }
        });

        test(`${t.name}: 홈·스터디·마이페이지·내 학습에서 헤더 바탕 ${t.header}(알파 0.9)·헤더 아래 선 ${t.line}(알파 0.8)·페이지 바탕 ${t.page}(완료 조건 2·4)`, async ({ page }) => {
            await resetFakes(wideFakes(t.code));
            await studySignIn(page);
            for (const route of ROUTES) {
                await open(page, t, route);
                const h = await header(page).evaluate((el) => {
                    const s = getComputedStyle(el);
                    return { bg: s.backgroundColor, line: s.borderBottomColor, lineWidth: s.borderBottomWidth };
                });
                expect.soft(is(h.bg, t.header, 0.9), `${t.name} ${route.label} 헤더 바탕 ${h.bg} 기대 ${t.header} 알파 0.9`).toBe(true);
                expect.soft(is(h.line, t.line, 0.8), `${t.name} ${route.label} 헤더 선 ${h.line} 기대 ${t.line} 알파 0.8`).toBe(true);
                expect.soft(parseFloat(h.lineWidth), `${t.name} ${route.label} 헤더 선 두께`).toBeGreaterThan(0);
                const bigs = await bigBackgrounds(page);
                expect.soft(bigs.some((c) => is(c, t.page)), `${t.name} ${route.label} 페이지 바탕 ${t.page} 없음, 큰 요소 배경: ${bigs.join(' | ')}`).toBe(true);
                if (t !== MINT) {
                    expect.soft(bigs.some((c) => is(c, MINT.page)), `${t.name} ${route.label}에 옛 canvas(#f8fafc) 큰 면이 남음: ${bigs.join(' | ')}`).toBe(false);
                }
            }
        });

        test(`${t.name}: 404 페이지 바탕이 --color-page(${t.page})이고 로그인·온보딩 바탕은 흰색이다(완료 조건 4)`, async ({ page }) => {
            await resetFakes(wideFakes(t.code));
            await studySignIn(page);
            // 저장소에 테마를 남기려고 해당 테마 화면을 먼저 연다(해석 3)
            await open(page, t, ROUTES[0]);
            await page.goto('/no-such-page-wide');
            await expect(heading(page, '페이지를 찾을 수 없어요')).toBeVisible({ timeout: 15_000 });
            await waitPrimary(page, PRIMARY[t.code]);
            const pageVar = await tok(page, 'page');
            expect.soft(is(pageVar, t.page), `${t.name} 404의 --color-page=${pageVar} 기대 ${t.page}`).toBe(true);
            const bigs = await bigBackgrounds(page);
            expect.soft(bigs.some((c) => is(c, t.page)), `${t.name} 404 페이지 바탕 ${t.page} 없음: ${bigs.join(' | ')}`).toBe(true);
            if (t !== MINT) expect.soft(bigs.some((c) => is(c, MINT.page)), `${t.name} 404에 옛 canvas 큰 면이 남음`).toBe(false);
            await expect(page.getByRole('banner')).toHaveCount(0);
        });
    }

    test('Mint 불변: 헤더 바탕 rgba(255,255,255,0.9)·선 rgba(226,232,240,0.8)·페이지 바탕 rgb(248, 250, 252)가 4화면과 404에서 그대로다(완료 조건 2)', async ({ page }) => {
        await resetFakes(wideFakes(MINT.code));
        await studySignIn(page);
        for (const route of ROUTES) {
            await open(page, MINT, route);
            const h = await header(page).evaluate((el) => {
                const s = getComputedStyle(el);
                return { bg: s.backgroundColor, line: s.borderBottomColor };
            });
            expect.soft(sameRgba(h.bg, [255, 255, 255, 0.9]), `Mint ${route.label} 헤더 바탕 ${h.bg}`).toBe(true);
            expect.soft(sameRgba(h.line, [226, 232, 240, 0.8]), `Mint ${route.label} 헤더 선 ${h.line}`).toBe(true);
            const bigs = await bigBackgrounds(page);
            expect.soft(bigs, `Mint ${route.label} 페이지 바탕 큰 면`).toContain('rgb(248, 250, 252)');
        }
        await page.goto('/no-such-page-wide');
        await expect(heading(page, '페이지를 찾을 수 없어요')).toBeVisible({ timeout: 15_000 });
        expect.soft(await bigBackgrounds(page), 'Mint 404 페이지 바탕').toContain('rgb(248, 250, 252)');
    });

    test('5테마의 헤더 바탕·선·페이지 바탕이 Mint와 모두 다르고 5테마끼리 헤더 바탕도 모두 다르다(완료 조건 3)', async ({ page }) => {
        const seen: Record<string, { bg: string; line: string; page: string }> = {};
        await studySignIn(page);
        for (const t of WIDE) {
            await resetFakes(wideFakes(t.code));
            await open(page, t, ROUTES[0]);
            const h = await header(page).evaluate((el) => {
                const s = getComputedStyle(el);
                return { bg: s.backgroundColor, line: s.borderBottomColor };
            });
            seen[t.code] = { ...h, page: (await tok(page, 'page')) };
        }
        const [mint, ...rest] = WIDE.map((t) => seen[t.code]);
        for (const [i, s] of rest.entries()) {
            for (const key of ['bg', 'line', 'page'] as const) {
                expect.soft(sameRgba(s[key], toSrgb(mint[key])), `${OTHERS[i].name} ${key} ${s[key]}가 Mint ${mint[key]}와 같음`).toBe(false);
            }
        }
        const unique = new Set(rest.map((s) => s.bg.replace(/\s+/g, '')));
        expect.soft(unique.size, `5테마 헤더 바탕 서로 다름: ${rest.map((s) => s.bg).join(' | ')}`).toBe(5);
    });
});

// ═════════════════════════════════════════════════════════════
// C. 로그인·온보딩은 테마를 따르지 않는 흰색(완료 조건 4)
// ═════════════════════════════════════════════════════════════
test.describe('C. 로그인·온보딩 바탕은 흰색 그대로', () => {
    test('로그인: 큰 면이 모두 흰색이고 --color-page 색(Sky)·canvas 색이 없다', async ({ page }) => {
        await resetFakes(wideFakes('SKY_BREEZE'));
        await page.setViewportSize({ width: 1280, height: 900 });
        await page.goto('/login');
        await expect(page.getByRole('button', { name: 'Google로 계속하기', exact: true })).toBeVisible({ timeout: 15_000 });
        const bigs = await bigBackgrounds(page);
        expect(bigs.some((c) => is(c, '#ffffff')), `큰 면 ${bigs.join(' | ')}`).toBe(true);
        for (const c of bigs) expect(is(c, '#f8fafc') || is(c, '#f6fafe'), `흰색이 아닌 큰 면 ${c}`).toBe(false);
        await expect(page.getByRole('banner')).toHaveCount(0);
    });

    for (const t of [WIDE[1], WIDE[5]]) {
        test(`온보딩(저장소에 ${t.name} 남은 뒤): 큰 면이 흰색이다`, async ({ page }) => {
            await resetFakes(wideFakes(t.code));
            await studySignIn(page);
            await open(page, t, ROUTES[0]);
            await resetFakes({
                ...wideFakes(t.code),
                user: { id: ME.id, nickname: null, image: null, accounts: [{ provider: 'google', email: ME.email }], attendance: [] },
            });
            await page.goto('/onboarding');
            await expect(page.getByRole('textbox', { name: '닉네임', exact: true })).toBeVisible({ timeout: 15_000 });
            const bigs = await bigBackgrounds(page);
            expect(bigs.some((c) => is(c, '#ffffff')), `큰 면 ${bigs.join(' | ')}`).toBe(true);
            for (const c of bigs) expect(is(c, t.page) || is(c, '#f8fafc'), `흰색이 아닌 큰 면 ${c}`).toBe(false);
        });
    }
});

// ═════════════════════════════════════════════════════════════
// D. 화면에서 잰 대비·경계 (완료 조건 6·7)
// ═════════════════════════════════════════════════════════════
test.describe('D. 화면에서 잰 헤더 글자 대비·카드 경계·사이드바 경계', () => {
    for (const t of WIDE) {
        test(`${t.name}: 헤더 안 모든 글(로고·닉네임·코인)이 겹친 헤더 위에서 4.5 이상, 로고는 primary-strong이다(완료 조건 6)`, async ({ page }) => {
            await resetFakes(wideFakes(t.code));
            await studySignIn(page);
            await open(page, t, ROUTES[2]);
            await expect(page.getByRole('banner').getByText(ME.nickname, { exact: true }).first()).toBeVisible({ timeout: 15_000 });
            const texts = await headerTexts(page);
            expect(texts.length, '헤더 글 개수(로고·닉네임·코인 등)').toBeGreaterThanOrEqual(3);
            for (const x of texts) {
                const bg = compose(x.layers);
                const fg = withAlpha(x.color, bg);
                const r = contrastRatio(fg, css(bg));
                expect.soft(r, `${t.name} 헤더 글 "${x.text}" 글자 ${x.color} 바탕 ${css(bg)} 대비 ${r.toFixed(2)}`).toBeGreaterThanOrEqual(4.5);
            }
            const logo = texts.find((x) => x.text === 'Deeps');
            expect.soft(logo, '로고 "Deeps"').toBeTruthy();
            if (logo) expect.soft(is(logo.color, t.strong), `${t.name} 로고 색 ${logo.color} 기대 primary-strong ${t.strong}`).toBe(true);
        });

        test(`${t.name}: 가장 밝은 닉네임 컬러(선샤인 옐로 진한 값 등 10색)로도 헤더 닉네임이 겹친 헤더 위에서 4.5 이상이다`, async ({ page }) => {
            const ink = ['#9F1239', '#C2410C', '#854D0E', '#3F6212', '#047857', '#0369A1', '#4338CA', '#6D28D9', '#BE185D', '#0F766E'];
            const codes = ['CRIMSON_PINK', 'TANGERINE_ORANGE', 'SUNSHINE_YELLOW', 'LIME_GREEN', 'BRIGHT_EMERALD', 'CLEAR_SKY', 'SOFT_INDIGO', 'LIGHT_VIOLET', 'CANDY_PINK', 'MINT_CYAN'];
            await studySignIn(page);
            // 대비가 가장 낮은 후보 3개만 화면으로 본다(표 계산은 A에서 10색 모두 봤다)
            const worst = ink
                .map((c, i) => ({ c, code: codes[i], r: ratio(c, overWhite(t.header)) }))
                .sort((a, b) => a.r - b.r)
                .slice(0, 3);
            for (const w of worst) {
                await resetFakes(wideFakes(t.code, w.code));
                await open(page, t, ROUTES[2]);
                const nick = page.getByRole('banner').getByText(ME.nickname, { exact: true }).first();
                await expect(nick).toBeVisible({ timeout: 15_000 });
                const { color, layers } = await nick.evaluate((el) => {
                    const layers: string[] = [];
                    for (let e: Element | null = el; e; e = e.parentElement) layers.push(getComputedStyle(e).backgroundColor);
                    return { color: getComputedStyle(el).color, layers: layers.reverse() };
                });
                const bg = compose(layers);
                const r = contrastRatio(withAlpha(color, bg), css(bg));
                expect.soft(is(color, w.c), `${t.name} 닉네임 색 ${color} 기대 ${w.c}`).toBe(true);
                expect.soft(r, `${t.name} 닉네임 ${w.c} 대비 ${r.toFixed(2)}`).toBeGreaterThanOrEqual(4.5);
            }
        });

        test(`${t.name}: 마이페이지에서 흰 카드/페이지 바탕 휘도비 1.04 이상${t === MINT ? '' : ', 흰 사이드바/겹친 헤더 1.05 이상'}, 카드 안 회색 상자(bg-canvas)는 #f8fafc 그대로(완료 조건 5·6·7)`, async ({ page }) => {
            await resetFakes(wideFakes(t.code));
            await studySignIn(page);
            await open(page, t, ROUTES[2]);
            await expect(heading(page, ME.nickname, 2)).toBeVisible({ timeout: 15_000 });
            const probe = await page.evaluate(() => {
                const cards: string[] = [];
                const smallCanvas: string[] = [];
                for (const el of Array.from(document.querySelectorAll('main *'))) {
                    const r = el.getBoundingClientRect();
                    if (r.width === 0 || r.height === 0) continue;
                    const s = getComputedStyle(el);
                    if (s.backgroundColor === 'rgb(255, 255, 255)' && parseFloat(s.borderTopLeftRadius) > 0 && r.width >= 200) cards.push(s.backgroundColor);
                    if (s.backgroundColor === 'rgb(248, 250, 252)' && r.width < innerWidth * 0.5) smallCanvas.push(el.tagName);
                }
                return { cards: cards.length, smallCanvas: smallCanvas.length };
            });
            expect.soft(probe.cards, '흰 카드 개수').toBeGreaterThan(0);
            expect.soft(probe.smallCanvas, '카드 안 회색 상자(bg-canvas, #f8fafc) 개수').toBeGreaterThan(0);
            const bigs = await bigBackgrounds(page);
            const pageBg = bigs.find((c) => is(c, t.page));
            expect.soft(pageBg, `페이지 바탕 ${t.page}`).toBeTruthy();
            if (pageBg) {
                const r = contrastRatio('rgb(255, 255, 255)', pageBg);
                expect.soft(r, `${t.name} 흰 카드/페이지 ${r.toFixed(3)}`).toBeGreaterThanOrEqual(1.04);
            }
            if (t !== MINT) {
                const eff = css(compose(await layersOf(header(page))));
                const nav = page.getByRole('navigation').filter({ has: page.getByRole('link', { name: '홈', exact: true }) }).filter({ visible: true }).first();
                const side = css(compose(await layersOf(nav)));
                expect.soft(side, '사이드바 바탕은 흰색 그대로').toBe('rgb(255, 255, 255)');
                const r = contrastRatio(side, eff);
                expect.soft(r, `${t.name} 사이드바 ${side}/헤더 ${eff} 휘도비 ${r.toFixed(3)}`).toBeGreaterThanOrEqual(1.05);
            }
        });

        test(`${t.name}: 좁은 폭(390px) 메뉴 버튼 아이콘 대비 3 이상이고 hover 배경은 그대로 canvas(#f8fafc)이다(질문 5)`, async ({ page }) => {
            await resetFakes(wideFakes(t.code));
            await studySignIn(page);
            await open(page, t, ROUTES[0], { width: 390, height: 800 });
            const menu = page.getByRole('button', { name: '메뉴 열기', exact: true });
            await expect(menu).toBeVisible();
            const { color, layers } = await menu.evaluate((el) => {
                const layers: string[] = [];
                for (let e: Element | null = el; e; e = e.parentElement) layers.push(getComputedStyle(e).backgroundColor);
                return { color: getComputedStyle(el).color, layers: layers.reverse() };
            });
            const bg = compose(layers);
            const r = contrastRatio(withAlpha(color, bg), css(bg));
            expect.soft(r, `${t.name} 메뉴 아이콘 ${color}/${css(bg)} 대비 ${r.toFixed(2)}`).toBeGreaterThanOrEqual(3);
            await menu.hover();
            await menu.evaluate((el) => Promise.all(el.getAnimations().map((a) => a.finished.catch(() => undefined))));
            const hover = await menu.evaluate((el) => getComputedStyle(el).backgroundColor);
            expect.soft(is(hover, '#f8fafc'), `${t.name} 메뉴 버튼 hover 배경 ${hover} 기대 canvas #f8fafc`).toBe(true);
            // 좁은 폭에서도 헤더 바탕·선·페이지 바탕이 같은 테마 색
            const h = await header(page).evaluate((el) => {
                const s = getComputedStyle(el);
                return { bg: s.backgroundColor, line: s.borderBottomColor };
            });
            expect.soft(is(h.bg, t.header, 0.9), `${t.name} 390px 헤더 바탕 ${h.bg}`).toBe(true);
            expect.soft(is(h.line, t.line, 0.8), `${t.name} 390px 헤더 선 ${h.line}`).toBe(true);
            expect.soft((await bigBackgrounds(page)).some((c) => is(c, t.page)), `${t.name} 390px 페이지 바탕`).toBe(true);
        });
    }
});
