// 이슈 #152 1단계: 공통 디자인 토큰 인수 테스트
//
// 토큰은 아직 화면에서 쓰이지 않을 수 있다. 그래서 테스트 전용 페이지를 만들지 않고,
// 앱의 Tailwind 진입 CSS를 그대로 컴파일해 "이 클래스를 쓰면 무엇이 되는지"를 빈 페이지에서
// 확인한다(support/tailwind.ts). 기존 화면은 실제 빌드를 가짜 백엔드로 띄워 확인한다.
//
// 기준값(fixtures/design-tokens-baseline.json)은 구현 전 코드(develop 기준)에서 이 파일의
// 수집 함수로 만든 것이다. 손으로 고치지 않는다.
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import type { ElementHandle, Page } from '@playwright/test';
import { test, expect } from './support/browser';
import { clickLooks, focusScreens, normalizeRing, tabLooks, uaRingColor, type FocusLook } from './support/focus';
import { activeHandle, describeElement, focusProblems, focusStyle, type FocusStyle } from './support/focus-change';
import { collectColors, editorState, prepare, screens, settle } from './support/screens';
import { buildCss } from './support/tailwind';

/**
 * 토큰 이름 목록(QA 제안, 팀장 확인 2026-11-26). Tailwind 색 이름이며 `bg-이름`, `text-이름`,
 * `border-이름`처럼 쓸 수 있어야 한다. CSS 변수 이름은 묻지 않는다(유틸리티가 참조하는
 * 변수를 테스트가 직접 찾는다).
 * 값이 null이면 아직 값이 정해지지 않아 존재만 확인한다.
 *
 * 값: PM 결정(2026-12-01) "색·테두리 등 디자인 값은 Figma Make 원본 그대로"에 따라 팀장이 정한 값.
 * 11-25 대비 결정("버튼·글자 #047857, #10B981은 장식")과 입력칸 진한 테두리 결정을 대체한다.
 * 2단계 홈에서 생긴 토큰(primary-border 이하, error-hover 제외)은 값이 그대로다.
 */
const TOKENS: Record<string, { label: string; value: string | null }> = {
    primary: { label: '기본 버튼 배경·탭 밑줄·장식', value: '#10B981' },
    'primary-strong': { label: '활성 메뉴·탭 글자, 강조 글자', value: '#047857' },
    'primary-hover': { label: '버튼 hover, 필수 *', value: '#059669' },
    'primary-subtle': { label: '연한 대표색 배경', value: '#ECFDF5' },
    canvas: { label: '배경(canvas)', value: '#F8FAFC' },
    surface: { label: '표면(surface)', value: '#FFFFFF' },
    inverse: { label: '반전 배경(inverse)', value: '#0F172A' },
    foreground: { label: '글자', value: '#0F172A' },
    'foreground-strong': { label: '홈 h1·모달 제목(Figma slate-950)', value: '#020617' },
    'foreground-body': { label: '모달 기본·입력 글자(Figma slate-800)', value: '#1E293B' },
    'foreground-label': { label: '입력 라벨·legend(Figma slate-700)', value: '#334155' },
    'foreground-muted': { label: '보조 글자', value: '#64748B' },
    'foreground-subtle': { label: '메타 글자(Figma slate-400)', value: '#94A3B8' },
    'foreground-placeholder': { label: 'placeholder(Figma slate-300)', value: '#CBD5E1' },
    border: { label: '테두리', value: '#E2E8F0' },
    'border-input': { label: '입력 테두리(Figma slate-200)', value: '#E2E8F0' },
    success: { label: '성공', value: '#047857' },
    error: { label: '오류(Figma rose-600)', value: '#E11D48' },
    'error-hover': { label: '오류 버튼 hover(Figma rose-700)', value: '#BE123C' },
    focus: { label: '포커스', value: '#059669' },
    // 2단계 홈 토큰(값 그대로)
    'primary-border': { label: '연한 대표색 테두리', value: '#D1FAE5' },
    'primary-soft': { label: '연한 장식 글자', value: '#A7F3D0' },
    'foreground-secondary': { label: '본문·보조 버튼 글자', value: '#475569' },
    'border-strong': { label: 'hover 테두리·장식 아이콘', value: '#CBD5E1' },
    'surface-muted': { label: '태그·구분선·옅은 배경', value: '#F1F5F9' },
    // 이슈 #158 8단계(팀장 결정 2026-12-04, docs/stage8-polish.md C6): Figma 원본 rose-50
    'error-subtle': { label: '연한 오류 배경(Figma rose-50)', value: '#FFF1F2' },
    // 이슈 #211 3-12d: 힌트는 주황을 버리고 6테마 공통 중립 슬레이트(질문 4 추천 채택)
    'hint-subtle': { label: '힌트 배경(슬레이트 100)', value: '#F1F5F9' },
    'hint-border': { label: '힌트 테두리(슬레이트 300)', value: '#CBD5E1' },
    'hint-strong': { label: '힌트 글자(슬레이트 600)', value: '#475569' },
    // 이슈 #158 8단계 새 토큰(팀장 결정 2026-12-04, docs/stage8-polish.md Q2·Q3·Q4·ST4)
    'hint-ink': { label: '힌트 제목(슬레이트 800)', value: '#1E293B' },
    'primary-ink': { label: '해설 제목(Figma emerald-900)', value: '#064E3B' },
    'primary-deep': { label: '해설 본문(Figma emerald-800)', value: '#065F46' },
    'error-soft': { label: '오류 버튼 hover 배경(Figma rose-100)', value: '#FFE4E6' },
    // 이슈 #211 3-12d: 코인 칩·연속 참여 배지·학습 잔디 토큰(기본 Mint 값, 테마별 값은 service-theme.spec.ts)
    'coin-subtle': { label: '코인 칩 배경', value: '#D1FAE5' },
    'coin-strong': { label: '코인 칩 글자·월간 퀘스트 안내 제목', value: '#047857' },
    'coin-ink': { label: '월간 퀘스트 안내 본문', value: '#064E3B' },
    'streak-subtle': { label: '연속 참여 배지 배경', value: '#D1FAE5' },
    'streak-border': { label: '연속 참여 배지 테두리', value: '#A7F3D0' },
    'streak-strong': { label: '연속 참여 불꽃·복구 버튼', value: '#047857' },
    'streak-ink': { label: '복구 배너 글자', value: '#064E3B' },
    'grass-0': { label: '학습 잔디 0단계', value: '#F0F0F0' },
    'grass-1': { label: '학습 잔디 1단계', value: '#CCEEDD' },
    'grass-2': { label: '학습 잔디 2단계', value: '#93E7A2' },
    'grass-3': { label: '학습 잔디 3단계', value: '#00D169' },
};

const UTILITIES = [
    ['bg', 'background-color', 'backgroundColor'],
    ['text', 'color', 'color'],
    ['border', 'border-color', 'borderTopColor'],
] as const;

const root = path.resolve(__dirname, '../..');

/**
 * 화면 자체가 새 디자인으로 바뀌는 화면. 4·5단계 로그인·온보딩(팀장 지시 2026-11-26),
 * 3단계 헤더·사이드바가 들어가는 홈·마이페이지(팀장 확정 2026-11-28).
 * 이 화면들은 develop 기준값과 비교하지 않고, 조건 5는 "앱이 새 포커스 표시를 그리지 않는다",
 * 조건 8은 "가로 넘침 없음"으로 본다. 새 화면 기준은 auth-screens.spec.ts(로그인·온보딩)와
 * layout-nav.spec.ts(헤더·사이드바)에서 본다. 스터디 화면은 이 파일의 화면 목록에 없다.
 * 기준값 파일은 고치지 않고 이 화면 항목만 비교에서 뺀다.
 */
// 이슈 #158 5단계: 출제 화면(딥스 생성)은 새 디자인, 문제 화면(딥스 풀이)은 AppShell 안으로 들어가고 편집기 겉모양이 바뀐다
// (docs/stage5-frontend.md 질문 5·6). 두 편집기 화면도 포커스는 "앱이 새 포커스 표시를 그리지 않는다"로 본다.
const REDESIGNED = new Set(['로그인', '로그인 실패', '닉네임', '홈', '마이페이지', '딥스 생성', '딥스 풀이']);
const unchangedScreens = screens.filter((s) => !REDESIGNED.has(s.name));
const baseline = JSON.parse(
    fs.readFileSync(path.join(__dirname, 'fixtures/design-tokens-baseline.json'), 'utf8'),
) as {
    utilities: Record<string, string>;
    screens: Record<string, Record<string, Record<string, string>>>;
    scrollWidth320: Record<string, number>;
    packages: { dependencies: Record<string, string>; devDependencies: Record<string, string> };
};

function hexToRgb(hex: string): string {
    const n = parseInt(hex.slice(1), 16);
    return `rgb(${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255})`;
}

function parseRgb(value: string): [number, number, number, number] {
    const m = value.match(/^rgba?\(([\d.]+), ([\d.]+), ([\d.]+)(?:, ([\d.]+))?\)$/);
    if (!m) throw new Error(`rgb 색이 아님: ${value}`);
    return [Number(m[1]), Number(m[2]), Number(m[3]), m[4] === undefined ? 1 : Number(m[4])];
}

function luminance(value: string): number {
    const [r, g, b] = parseRgb(value)
        .slice(0, 3)
        .map((c) => {
            const s = c / 255;
            return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
        });
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function contrast(a: string, b: string): number {
    const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
    return (hi + 0.05) / (lo + 0.05);
}

/** 컴파일한 CSS를 빈 페이지에 넣고, 클래스마다 요소를 하나씩 만든다. */
async function mountUtilities(page: Page, classes: string[]) {
    const css = await buildCss([...classes, 'border-solid', 'border-2']);
    const body = classes
        .map((c) => `<div data-probe="${c}" class="${c} border-solid border-2">가</div>`)
        .join('');
    await page.setContent(`<!doctype html><html><head><style>${css}</style></head><body>${body}</body></html>`);
}

/** 유틸리티 규칙이 선언한 속성 값(예: var(--x))을 CSSOM에서 찾는다. 없으면 null. */
function declaredValue(page: Page, className: string, property: string) {
    return page.evaluate(
        ([selector, prop]) => {
            const walk = (rules: CSSRuleList): string | null => {
                for (const rule of rules) {
                    if (rule instanceof CSSStyleRule && rule.selectorText === selector) {
                        const v = rule.style.getPropertyValue(prop);
                        if (v) return v.trim();
                    }
                    if ('cssRules' in rule) {
                        const found = walk((rule as CSSGroupingRule).cssRules);
                        if (found) return found;
                    }
                }
                return null;
            };
            for (const sheet of document.styleSheets) {
                const found = walk(sheet.cssRules);
                if (found) return found;
            }
            return null;
        },
        [`.${className}`, property] as const,
    );
}

function computed(page: Page, className: string, prop: string) {
    return page
        .locator(`[data-probe="${className}"]`)
        .evaluate((el, p) => getComputedStyle(el)[p as 'color'], prop);
}

/** 토큰 이름 -> 계산된 색(rgb) */
async function tokenColors(page: Page): Promise<Record<string, string>> {
    await mountUtilities(
        page,
        Object.keys(TOKENS).map((name) => `bg-${name}`),
    );
    const out: Record<string, string> = {};
    for (const name of Object.keys(TOKENS)) {
        out[name] = await computed(page, `bg-${name}`, 'backgroundColor');
    }
    return out;
}

test.describe('1. 의미 토큰이 CSS 변수로 정의되고 Tailwind 유틸리티로 쓸 수 있다', () => {
    for (const [name, { label, value }] of Object.entries(TOKENS)) {
        test(`${label}(${name})`, async ({ page }) => {
            const classes = UTILITIES.map(([prefix]) => `${prefix}-${name}`);
            await mountUtilities(page, classes);
            for (const [prefix, cssProp, jsProp] of UTILITIES) {
                const cls = `${prefix}-${name}`;
                const declared = await declaredValue(page, cls, cssProp);
                expect(declared, `${cls} 유틸리티가 생성되어야 함`).not.toBeNull();
                expect(declared, `${cls}는 CSS 변수를 참조해야 함`).toMatch(/^var\(--[\w-]+\s*(,.*)?\)$/);
                const color = await computed(page, cls, jsProp);
                if (value) {
                    // 2. 값(PM 결정·제안값)
                    expect(color, `${cls}의 계산된 색`).toBe(hexToRgb(value));
                } else {
                    expect(parseRgb(color)[3], `${cls}는 투명하지 않은 색이어야 함`).toBe(1);
                }
            }
        });
    }
});

test.describe('3. 루트의 변수 값 하나를 바꾸면 그 토큰을 쓰는 요소의 색이 바뀐다', () => {
    for (const [name, { label }] of Object.entries(TOKENS)) {
        test(`${label}(${name})`, async ({ page }) => {
            const classes = UTILITIES.map(([prefix]) => `${prefix}-${name}`);
            await mountUtilities(page, classes);
            const declared = await declaredValue(page, `bg-${name}`, 'background-color');
            const variable = declared?.match(/^var\((--[\w-]+)/)?.[1];
            if (!variable) throw new Error(`bg-${name}가 참조하는 변수를 찾지 못함: ${declared}`);

            const probe = 'rgb(1, 2, 3)';
            await page.evaluate(([v, c]) => document.documentElement.style.setProperty(v, c), [variable, probe]);
            for (const [prefix, , jsProp] of UTILITIES) {
                expect(await computed(page, `${prefix}-${name}`, jsProp), `${prefix}-${name}`).toBe(probe);
            }
            // 값이 다른 토큰은 함께 바뀌지 않는다(값이 같은 토큰끼리 변수를 공유하는 것은 허용)
            await mountUtilities(page, Object.keys(TOKENS).map((n) => `bg-${n}`));
            await page.evaluate(([v, c]) => document.documentElement.style.setProperty(v, c), [variable, probe]);
            for (const other of Object.keys(TOKENS)) {
                if (other === name || TOKENS[other].value === TOKENS[name].value) continue;
                expect(await computed(page, `bg-${other}`, 'backgroundColor'), `${other}는 그대로`).not.toBe(probe);
            }
        });
    }
});

test.describe('4. 글자·버튼 조합 대비', () => {
    const pairs: [string, string, string, number][] = [
        // [설명, 앞(글자·선), 뒤(배경), 최소 대비]
        ['강조 글자 / surface', 'primary-strong', 'surface', 4.5],
        ['강조 글자 / canvas', 'primary-strong', 'canvas', 4.5],
        ['강조 글자 / 연한 배경', 'primary-strong', 'primary-subtle', 4.5],
        ['보조 글자 / surface', 'foreground-muted', 'surface', 4.5],
        ['보조 글자 / canvas', 'foreground-muted', 'canvas', 4.5],
        // 포커스 표시 관련 검사는 PM 결정(2026-12-01)의 예외라 그대로 둔다.
        ['포커스 / canvas', 'focus', 'canvas', 3],
        ['포커스 / surface', 'focus', 'surface', 3],
        // 추가 경계: 기본 글자와 오류 문구, 반전 배경 위 글자, 오류 버튼
        ['글자 / surface', 'foreground', 'surface', 4.5],
        ['글자 / canvas', 'foreground', 'canvas', 4.5],
        ['본문 글자 / surface', 'foreground-secondary', 'surface', 4.5],
        ['제목 글자 / surface', 'foreground-strong', 'surface', 4.5],
        ['모달 글자 / surface', 'foreground-body', 'surface', 4.5],
        ['라벨 글자 / surface', 'foreground-label', 'surface', 4.5],
        ['오류 글자 / surface', 'error', 'surface', 4.5],
        ['흰 글자 / 오류 버튼', 'surface', 'error', 4.5],
        ['흰 글자 / 오류 버튼 hover', 'surface', 'error-hover', 4.5],
        ['surface 글자 / inverse', 'surface', 'inverse', 4.5],
        ['힌트 글자 / 힌트 배경', 'hint-strong', 'hint-subtle', 4.5],
        ['코인 글자 / 코인 배경', 'coin-strong', 'coin-subtle', 4.5],
        ['코인 안내 본문 / 코인 배경', 'coin-ink', 'coin-subtle', 4.5],
        ['연속 참여 글자 / 배지 배경', 'streak-strong', 'streak-subtle', 4.5],
        ['복구 배너 글자 / 배지 배경', 'streak-ink', 'streak-subtle', 4.5],
        ['흰 글자 / 복구 버튼', 'surface', 'streak-strong', 4.5],
        // 이슈 #158 8단계: 힌트·해설 상자 제목과 해설 본문(Q2·Q3·Q4, 14px 본문은 4.5 이상이어야 함)
        ['힌트 제목 / 힌트 배경', 'hint-ink', 'hint-subtle', 4.5],
        ['해설 제목 / 연한 배경', 'primary-ink', 'primary-subtle', 4.5],
        ['해설 본문 / 연한 배경', 'primary-deep', 'primary-subtle', 4.5],
        ['성공 글자 / surface', 'success', 'surface', 4.5],
        ['성공 글자 / canvas', 'success', 'canvas', 4.5],
    ];
    /**
     * 기준에서 뺀 조합. PM 결정(2026-12-01): 디자인 값은 Figma Make 원본 그대로이고,
     * 11-25 대비 결정(버튼·글자 #047857)을 대체한다. 원본 값이 4.5(글자)·3(선) 기준을 넘지 못하지만
     * PM이 원본 그대로를 정했으므로 실패로 보지 않는다. 대비 값은 결과의 annotation에 남긴다.
     */
    const excluded: [string, string, string, number, string][] = [
        ['흰 글자 / 기본 버튼', 'surface', 'primary', 4.5, '기본 버튼 배경이 Figma 원본 #10B981'],
        ['흰 글자 / 버튼 hover', 'surface', 'primary-hover', 4.5, 'Figma 원본 hover #059669'],
        ['필수 * / surface', 'primary-hover', 'surface', 4.5, 'Figma 원본 필수 표시 #059669'],
        ['메타 글자 / surface', 'foreground-subtle', 'surface', 4.5, 'Figma 원본 slate-400'],
        ['메타 글자 / canvas', 'foreground-subtle', 'canvas', 4.5, 'Figma 원본 slate-400'],
        ['placeholder / surface', 'foreground-placeholder', 'surface', 4.5, 'Figma 원본 slate-300'],
        ['입력 테두리 / surface', 'border-input', 'surface', 3, 'Figma 원본 입력칸 slate-200(진한 테두리 결정 대체)'],
        ['오류 글자 / canvas', 'error', 'canvas', 4.5, 'Figma 원본 rose-600, canvas 위 4.49'],
        // 이슈 #158 8단계: 내보내기 버튼 글자(error)와 그 배경(원본 rose-50, hover rose-100). PM 결정 4로 글자색은 지금대로.
        ['오류 글자 / 연한 오류 배경', 'error', 'error-subtle', 4.5, 'Figma 원본 rose-50 바탕'],
        ['오류 글자 / 오류 hover 배경', 'error', 'error-soft', 4.5, 'Figma 원본 hover:bg-rose-100'],
    ];
    test('모든 조합이 기준 이상', async ({ page }) => {
        const colors = await tokenColors(page);
        // 유틸리티가 없는 토큰은 투명(검정 0)으로 읽혀 대비가 높게 나온다. 먼저 모두 불투명한 색인지 본다(#158 8단계 추가).
        const missing = Object.entries(colors)
            .filter(([, c]) => parseRgb(c)[3] !== 1)
            .map(([n]) => n);
        expect(missing, '불투명한 색으로 읽히지 않은 토큰').toEqual([]);
        const results = pairs.map(([label, fg, bg, min]) => {
            const ratio = contrast(colors[fg], colors[bg]);
            return { label, ratio: Math.round(ratio * 100) / 100, min, ok: ratio >= min };
        });
        for (const [label, fg, bg, min, reason] of excluded) {
            const ratio = Math.round(contrast(colors[fg], colors[bg]) * 100) / 100;
            test.info().annotations.push({ type: '대비 기준 제외(PM 2026-12-01)', description: `${label}: ${ratio} (기준 ${min}) - ${reason}` });
        }
        expect(results.filter((r) => !r.ok), JSON.stringify(results)).toEqual([]);
    });

    test('흰 글자는 실제로 흰색(#FFFFFF)이다', async ({ page }) => {
        // 위 대비 계산에서 "흰 글자"를 surface로 계산했으므로 surface가 흰색인지 확인한다.
        const colors = await tokenColors(page);
        expect(colors.surface).toBe('rgb(255, 255, 255)');
    });
});

// 5. 포커스 동작은 이번 변경 전(develop)과 같다(PM 결정 2026-11-26: 앱이 새로 그리는 포커스 테두리 없음).
// 기준값(fixtures/focus-baseline.json)은 develop(28474e8) 코드에서 support/focus.ts로 만든 것이다. 손으로 고치지 않는다.
// 브라우저 기본 포커스 링 색은 OS마다 달라서, 같은 실행에서 앱 스타일이 닿지 않는 참조 버튼의 색으로 바꿔 비교한다.
const focusBaseline = JSON.parse(
    fs.readFileSync(path.join(__dirname, 'fixtures/focus-baseline.json'), 'utf8'),
) as Record<string, { tabs: FocusLook[]; clicks: FocusLook[] }>;

test.describe('5. 포커스 동작(Tab 이동·입력칸 클릭)의 표시가 develop과 같다', () => {
    for (const { screen, editor } of focusScreens.filter(({ screen }) => !REDESIGNED.has(screen.name))) {
        test(`${screen.name}`, async ({ page }) => {
            await page.setViewportSize({ width: 1280, height: 800 });
            await prepare(page, editor ? editorState : {});
            await screen.open(page);
            await settle(page);
            const raw = await tabLooks(page);
            const ring = await uaRingColor(page);
            const tabs = normalizeRing(raw, ring);
            const clicks = normalizeRing(await clickLooks(page), ring);
            const expected = focusBaseline[screen.name];
            expect(tabs, 'Tab 이동 때의 포커스 표시').toEqual(expected.tabs);
            expect(clicks, '입력칸 클릭 때의 포커스 표시').toEqual(expected.clicks);
        });
    }
});

test.describe('5. (새 디자인 화면) 앱이 새 포커스 표시를 그리지 않는다', () => {
    // 팀장 결정(2026-11-26): 포커스만으로 outline·box-shadow·테두리가 바뀌지 않는다.
    // 브라우저 기본 링은 허용하고, 그 색은 같은 실행에서 읽는다(uaRingColor). 상태는 같고 포커스 여부만 다르게 비교한다.
    for (const { screen, editor } of focusScreens.filter(({ screen }) => REDESIGNED.has(screen.name))) {
        test(`${screen.name}`, async ({ page }) => {
            await page.setViewportSize({ width: 1280, height: 800 });
            await prepare(page, editor ? editorState : {});
            await screen.open(page);
            await settle(page);
            await page.mouse.move(0, 0);

            const seen: { how: string; handle: ElementHandle<HTMLElement>; focused: FocusStyle }[] = [];
            // Tab 한 바퀴
            for (let i = 0; i < 40; i++) {
                await page.keyboard.press('Tab');
                const handle = await activeHandle(page);
                if (!handle) continue;
                if (seen.length > 0 && (await page.evaluate(([a, b]) => a === b, [seen[0].handle, handle] as const))) break;
                seen.push({ how: 'Tab', handle, focused: await focusStyle(handle) });
            }
            expect(seen.length, 'Tab으로 닿는 요소').toBeGreaterThan(0);
            // 마지막 입력이 키보드일 때 읽어야 기본 링이 나온다.
            const ring = await uaRingColor(page);
            // 입력칸 클릭(편집기 화면은 편집 본문도)
            const inputs = page.locator('input:visible, textarea:visible, [contenteditable="true"]:visible');
            for (let i = 0; i < (await inputs.count()); i++) {
                await inputs.nth(i).click();
                await page.mouse.move(0, 0);
                const handle = await activeHandle(page);
                if (handle) seen.push({ how: '클릭', handle, focused: await focusStyle(handle) });
            }
            await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur());
            await page.mouse.move(0, 0);

            const results = [];
            for (const { how, handle, focused } of seen) {
                const problems = focusProblems(focused, await focusStyle(handle), ring);
                const element = await describeElement(handle);
                // #190(3-9 조건 22): 프로필 버튼은 포커스 윤곽선(3:1 이상)을 그리도록 정했다. profile.spec.ts에서 본다.
                if (/ 프로필 보기$/.test(element)) continue;
                results.push({ how, element, problems });
            }
            expect(results.filter((r) => r.problems.length > 0), JSON.stringify(results, null, 1)).toEqual([]);
        });
    }
});

test.describe('6. 본문의 실제 렌더 글꼴이 저장소의 Pretendard 폰트 파일이다', () => {
    const fontFiles = fs
        .readdirSync(path.join(root, 'src'), { recursive: true, encoding: 'utf8' })
        .filter((f) => /pretendard/i.test(path.basename(f)) && /\.(woff2?|otf|ttf)$/i.test(f))
        .map((f) => createHash('sha256').update(fs.readFileSync(path.join(root, 'src', f))).digest('hex'));

    test('저장소에 Pretendard 폰트 파일이 있다', () => {
        expect(fontFiles.length).toBeGreaterThan(0);
    });

    for (const screen of screens) {
        test(`${screen.name}`, async ({ page }) => {
            const served: string[] = [];
            page.on('response', async (res) => {
                if (res.request().resourceType() !== 'font') return;
                served.push(createHash('sha256').update(await res.body()).digest('hex'));
            });
            await prepare(page);
            await screen.open(page);
            await settle(page);

            // 글자가 직접 들어 있는 보이는 요소(한글·영문)를 표시한다.
            const count = await page.evaluate(() => {
                let n = 0;
                for (const el of document.body.querySelectorAll('*')) {
                    if (el.closest('script,style,noscript,svg,[aria-hidden="true"]')) continue;
                    const own = [...el.childNodes]
                        .filter((c) => c.nodeType === Node.TEXT_NODE)
                        .map((c) => c.textContent ?? '')
                        .join('')
                        .trim();
                    const rect = el.getBoundingClientRect();
                    if (!/[가-힣A-Za-z]/.test(own) || rect.width === 0 || rect.height === 0) continue;
                    el.setAttribute('data-qa-font', String(n++));
                }
                return n;
            });
            expect(count, '글자가 있는 요소').toBeGreaterThan(0);

            const cdp = await page.context().newCDPSession(page);
            await cdp.send('DOM.enable');
            await cdp.send('CSS.enable');
            const { root: doc } = await cdp.send('DOM.getDocument', { depth: -1 });
            const { nodeIds } = await cdp.send('DOM.querySelectorAll', {
                nodeId: doc.nodeId,
                selector: '[data-qa-font]',
            });
            const wrong: string[] = [];
            for (const nodeId of nodeIds) {
                const { fonts } = await cdp.send('CSS.getPlatformFontsForNode', { nodeId });
                const used = fonts.filter((f) => f.glyphCount > 0);
                const bad = used.filter((f) => !f.isCustomFont || !/pretendard/i.test(f.familyName));
                if (used.length === 0 || bad.length > 0) {
                    const { outerHTML } = await cdp.send('DOM.getOuterHTML', { nodeId });
                    wrong.push(
                        `${outerHTML.slice(0, 60)} -> ${used.map((f) => `${f.familyName}${f.isCustomFont ? '(웹폰트)' : '(시스템)'}`).join(', ')}`,
                    );
                }
            }
            expect(wrong, '시스템 글꼴로 그려진 글자').toEqual([]);
            expect(
                served.some((hash) => fontFiles.includes(hash)),
                '저장소의 Pretendard 파일이 그대로 내려와야 함',
            ).toBe(true);
        });
    }
});

test.describe('7. 기존 색 값과 기존 화면의 계산된 색이 그대로다', () => {
    test('main-*, gray-*, red-*, white 유틸리티의 색', async ({ page }) => {
        const classes = Object.keys(baseline.utilities);
        await mountUtilities(page, classes);
        const actual: Record<string, string> = {};
        for (const cls of classes) actual[cls] = await computed(page, cls, 'backgroundColor');
        expect(actual).toEqual(baseline.utilities);
    });

    // 새 디자인 화면(REDESIGNED)은 기준 비교에서 뺀다. 새 기준은 auth-screens.spec.ts·layout-nav.spec.ts.
    for (const screen of unchangedScreens) {
        test(`${screen.name} 화면`, async ({ page }) => {
            await page.setViewportSize({ width: 1280, height: 800 });
            await prepare(page);
            await screen.open(page);
            await settle(page);
            const actual = await collectColors(page);
            const expected = baseline.screens[screen.name];
            const diff = Object.keys({ ...expected, ...actual })
                .filter((key) => JSON.stringify(expected[key]) !== JSON.stringify(actual[key]))
                .map((key) => ({ key, expected: expected[key], actual: actual[key] }));
            expect(diff, JSON.stringify(diff.slice(0, 10), null, 1)).toEqual([]);
        });
    }
});

test.describe('8. 320px 폭에서 새 가로 스크롤이 생기지 않는다', () => {
    for (const screen of screens) {
        test(`${screen.name}`, async ({ page }) => {
            await page.setViewportSize({ width: 320, height: 800 });
            await prepare(page);
            await screen.open(page);
            await settle(page);
            const width = await page.evaluate(() => document.documentElement.scrollWidth);
            if (REDESIGNED.has(screen.name)) {
                // 새 디자인 화면(3·4·5단계)은 develop과 비교하지 않고 가로 넘침이 없어야 한다.
                expect(width).toBeLessThanOrEqual(320);
                return;
            }
            // 같은 실행(같은 OS·브라우저)에서 이번 변경의 글꼴 연결만 되돌린 참조 폭을 잰다.
            // develop은 layout이 만든 --font-pretendard를 쓰지 않았으므로, 그 변수를 없는 글꼴로 바꾸면 develop의 글꼴 스택이 된다.
            // 구현 전부터 넘치던 화면(홈 등)은 참조 폭보다 넓어지지 않아야 하고, 넘치지 않던 화면은 계속 넘치지 않아야 한다.
            const reference = await page.evaluate(async () => {
                document.documentElement.style.setProperty('--font-pretendard', 'qa-not-installed');
                await document.fonts.ready;
                await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
                return {
                    font: getComputedStyle(document.body).fontFamily,
                    width: document.documentElement.scrollWidth,
                };
            });
            expect(reference.font, '참조 렌더는 이번 변경의 글꼴 연결을 되돌린 상태여야 함').toMatch(/^qa-not-installed,/);
            expect(width, `참조 폭 ${reference.width}`).toBeLessThanOrEqual(Math.max(320, reference.width));
        });
    }
});

test('9. 새 의존성이 없다', () => {
    const pkg = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'));
    const lock = JSON.parse(fs.readFileSync(path.join(root, 'package-lock.json'), 'utf8'));
    for (const field of ['dependencies', 'devDependencies'] as const) {
        expect(pkg[field] ?? {}, `package.json ${field}`).toEqual(baseline.packages[field]);
        expect(lock.packages[''][field] ?? {}, `package-lock.json ${field}`).toEqual(baseline.packages[field]);
    }
    for (const field of ['optionalDependencies', 'peerDependencies', 'bundleDependencies']) {
        expect(pkg[field], `package.json ${field}`).toBeUndefined();
    }
});
