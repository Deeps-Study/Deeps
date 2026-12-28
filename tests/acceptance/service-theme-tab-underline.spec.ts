// 이슈 #213(3-12e 2a) 후속: 활성 탭 밑줄이 새 페이지 바탕 위에서 보이는가 — QA 소견 (a)(Cyber 노랑 밑줄 on 노랑 페이지)에서 나온 완료 조건.
//
// 조건(팀장 지시, 구현 방법은 정하지 않는다):
//  1. 탭을 쓰는 화면(스터디 상세 "개요·문제·풀이", 내 학습 "푼 문제·낸 문제")의 선택된 탭 밑줄 색이 6테마 중 Mint 외 5테마에서
//     바로 뒤 바탕(탭 줄 조상 중 처음 불투명한 배경) 위 대비 3 이상이다(그래픽 요소 기준).
//  2. Mint는 불변: 밑줄 색이 지금 값 rgb(16, 185, 129)(#10b981) 그대로다.
//
// QA가 정한 해석(팀장 확인 필요):
//  - 지시의 "6테마에서 대비 3 이상"과 "Mint 불변"은 서로 부딪친다: Mint 지금 밑줄 #10b981은 페이지 #f8fafc 위 대비가 약 2.3이다.
//    그래서 대비 3 이상은 Mint 외 5테마에 걸고, Mint는 "불변"만 본다(Mint 대비는 기록용으로 메시지에 남긴다).
//  - "밑줄"은 선택된 탭 요소의 ::after·::before 배경(크기가 있는 것), 아래 테두리(두께 1px 이상), 글자 밑줄(text-decoration underline)의 색 중
//    그려지는 것 모두다. 하나도 없으면 실패, 있으면 전부 3 이상이어야 한다(메커니즘은 정하지 않는다).
//  - 선택된 탭은 aria-current="page" 또는 aria-selected="true"(support/study.ts isTabSelected와 같은 기준).
//
// 가짜 데이터: 닉네임 "서연 (테스트)".
import type { Page } from '@playwright/test';
import { test, expect } from './support/browser';
import { resetFakes, type FakeState } from './support/fakes';
import { studyFakes, STUDY_PATH, signIn as studySignIn } from './support/study';
import { contrastRatio, toSrgb } from './support/color';

const THEMES = [
    { code: 'MINT_TERMINAL', name: 'Mint Terminal', primary: 'rgb(16, 185, 129)' },
    { code: 'SKY_BREEZE', name: 'Sky Breeze', primary: 'rgb(47, 116, 208)' },
    { code: 'MIDNIGHT_CODER', name: 'Midnight Coder', primary: 'rgb(53, 73, 97)' },
    { code: 'LAVENDER_STUDY', name: 'Lavender Study', primary: 'rgb(98, 67, 132)' },
    { code: 'PEACH_BLOSSOM', name: 'Peach Blossom', primary: 'rgb(247, 208, 216)' },
    { code: 'CYBER_YELLOW', name: 'Cyber Yellow', primary: 'rgb(251, 248, 137)' },
] as const;
const MINT_UNDERLINE = 'rgb(16, 185, 129)';
/** --color-tab-indicator 토큰(PM 변경 뒤에도 6테마 모두 지금 값 그대로) */
const INDICATOR: Record<string, string> = {
    MINT_TERMINAL: 'rgb(16, 185, 129)',
    SKY_BREEZE: 'rgb(32, 70, 155)',
    MIDNIGHT_CODER: 'rgb(53, 73, 97)',
    LAVENDER_STUDY: 'rgb(98, 67, 132)',
    PEACH_BLOSSOM: 'rgb(154, 64, 52)',
    CYBER_YELLOW: 'rgb(58, 104, 113)',
};

const ME = { id: 'user-1', nickname: '서연 (테스트)', email: 'seoyeon@example.com' };

function fakes(code: string): Partial<FakeState> {
    const base = studyFakes();
    return {
        ...base,
        user: { id: ME.id, nickname: ME.nickname, image: null, accounts: [{ provider: 'google', email: ME.email }], attendance: [], nicknameColor: null, serviceTheme: code, coinBalance: 24 },
        usersBackend: true,
        takenNicknames: [ME.nickname],
        cosmeticsApi: true,
        cosmetics: { color: { selected: null, owned: [] }, theme: { selected: code, owned: Array.from(new Set(['MINT_TERMINAL', code])) } },
        myLearning: true,
        learning: { answered: [], created: [] },
    };
}

const tokenColor = (page: Page, name: string) =>
    page.evaluate((n) => {
        const p = document.createElement('div');
        p.style.cssText = `position:absolute;width:1px;height:1px;visibility:hidden;background-color:var(--color-${n})`;
        document.body.appendChild(p);
        const c = getComputedStyle(p).backgroundColor;
        p.remove();
        return c;
    }, name);

interface Measured {
    selected: number;
    name: string;
    backdrop: string;
    indicators: { kind: string; color: string }[];
}

/** 선택된 탭의 밑줄 색들과 바로 뒤 바탕 */
const measure = (page: Page, tabName: string): Promise<Measured> =>
    page.evaluate((tabName) => {
        const sel = Array.from(document.querySelectorAll('a, [role="tab"]')).filter((el) => {
            const r = el.getBoundingClientRect();
            return (
                r.width > 0 &&
                r.height > 0 &&
                (el.getAttribute('aria-current') === 'page' || el.getAttribute('aria-selected') === 'true') &&
                (el.textContent ?? '').trim() === tabName &&
                !el.closest('header, aside, [role="dialog"]')
            );
        });
        const el = sel[0];
        if (!el) return { selected: 0, name: '', backdrop: '', indicators: [] };
        const indicators: { kind: string; color: string }[] = [];
        for (const pseudo of ['::after', '::before']) {
            const s = getComputedStyle(el, pseudo);
            if (s.content !== 'none' && s.display !== 'none' && parseFloat(s.height) > 0 && parseFloat(s.width) > 0 && s.backgroundColor !== 'rgba(0, 0, 0, 0)') {
                indicators.push({ kind: `${pseudo} 배경`, color: s.backgroundColor });
            }
        }
        const cs = getComputedStyle(el);
        if (parseFloat(cs.borderBottomWidth) >= 1 && cs.borderBottomStyle !== 'none' && cs.borderBottomColor !== 'rgba(0, 0, 0, 0)') {
            indicators.push({ kind: '아래 테두리', color: cs.borderBottomColor });
        }
        if (cs.textDecorationLine.includes('underline')) indicators.push({ kind: '글자 밑줄', color: cs.textDecorationColor });
        // 바로 뒤 바탕: 조상 중 처음 불투명한 배경(알파가 있으면 흰색 위에 겹친 색은 호출 쪽에서 계산하지 않고 그대로 넘긴다)
        let backdrop = 'rgb(255, 255, 255)';
        for (let e: Element | null = el; e; e = e.parentElement) {
            const bg = getComputedStyle(e).backgroundColor;
            if (bg !== 'rgba(0, 0, 0, 0)' && bg !== 'transparent') {
                backdrop = bg;
                break;
            }
        }
        return { selected: sel.length, name: (el.textContent ?? '').trim(), backdrop, indicators };
    }, tabName);

const opaque = (c: string) => toSrgb(c)[3] >= 0.999;

const SCREENS = [
    { label: '스터디 상세(개요·문제·풀이)', path: STUDY_PATH, ready: (p: Page) => p.getByRole('heading', { level: 1 }).filter({ visible: true }).first(), tab: '개요' },
    { label: '내 학습(푼 문제·낸 문제)', path: '/my-learning', ready: (p: Page) => p.getByRole('heading', { name: '내 학습', level: 1 }).filter({ visible: true }), tab: '푼 문제' },
] as const;

for (const t of THEMES) {
    for (const s of SCREENS) {
        test(`${t.name} ${s.label}: 선택된 탭 밑줄이 있다${t.code === 'MINT_TERMINAL' ? '(Mint: 색은 지금 값 그대로)' : '(바탕 위 대비 3 이상)'}`, async ({ page }) => {
            await resetFakes(fakes(t.code));
            await studySignIn(page);
            await page.setViewportSize({ width: 1280, height: 900 });
            await page.emulateMedia({ reducedMotion: 'reduce' });
            await page.goto(s.path);
            await expect(s.ready(page)).toBeVisible({ timeout: 20_000 });
            await expect.poll(() => tokenColor(page, 'primary'), { timeout: 12_000 }).toBe(t.primary);
            await expect(page.getByRole('link', { name: s.tab, exact: true }).or(page.getByRole('tab', { name: s.tab, exact: true })).filter({ visible: true }).first()).toBeVisible();
            expect(await tokenColor(page, 'tab-indicator'), `${t.name} --color-tab-indicator`).toBe(INDICATOR[t.code]);
            await page.waitForTimeout(400);
            const m = await measure(page, s.tab);
            expect(m.selected, `선택된 탭(${s.tab}) 수`).toBeGreaterThanOrEqual(1);
            expect(m.indicators.length, `${t.name} ${s.label}: 선택된 탭 "${m.name}"에 그려진 밑줄이 없음`).toBeGreaterThan(0);
            expect(opaque(m.backdrop), `탭 줄 바탕이 불투명하지 않음 ${m.backdrop}`).toBe(true);
            for (const ind of m.indicators) {
                const ratio = contrastRatio(ind.color, m.backdrop);
                if (t.code === 'MINT_TERMINAL') {
                    // 불변: 색이 지금 값 그대로(대비는 약 2.3이라 3 미만이어도 이 테마는 요구하지 않는다)
                    expect(ind.color, `Mint ${ind.kind} 색(바탕 ${m.backdrop}, 대비 ${ratio.toFixed(2)})`).toBe(MINT_UNDERLINE);
                } else {
                    expect(ratio, `${t.name} ${s.label} ${ind.kind} ${ind.color} / 바탕 ${m.backdrop} 대비 ${ratio.toFixed(2)}`).toBeGreaterThanOrEqual(3);
                }
            }
        });
    }
}
