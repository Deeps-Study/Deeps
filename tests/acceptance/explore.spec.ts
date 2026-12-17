// 이슈 #192(개편 3차 3-10) 스터디 탐색: 메뉴·홈 버튼·탐색 화면 인수 테스트(구현 전에 완료 조건만 보고 씀)
//
// 근거: 이슈 #192 완료 조건 1~29와 결정 댓글(2026-12-16), docs/stage3-10-design.md(10절 문구·배지·포커스 순서 확정),
// docs/decisions.md 2026-12-16, 백엔드 응답 모양 deeps-server#64(support/explore-shape.mjs 한 곳).
// 나눈 곳: 카드에서 여는 모달(조건 13~18)은 explore-join.spec.ts, "탐색에 공개" 스위치(19~23)는 explore-visibility.spec.ts,
// BFF(API 모양)는 auth-matrix.spec.ts, 새 의존성 없음(29)은 design-tokens.spec.ts 9절, 홈에 새 포커스 표시 없음(27 예외)은 같은 파일 5절.
// 공용 데이터와 찾기 도우미는 support/explore.ts다.
//
// QA가 정한 해석(팀장 확인 필요):
// 1. 카드 목록은 main 안의 "바로 아래 li에 h2·h3가 든 ul" 하나다. 카드를 여는 요소는 li 안의 하나뿐인 button 또는 link다.
// 2. 목록을 서버에서 먼저 읽는지 브라우저에서 읽는지는 정하지 않는다. 요청은 가짜 백엔드가 받은 것으로 본다.
// 3. 조건 24: 옛 백엔드의 404 본문("Cannot GET …")은 message지만 화면에는 기본 문구가 보인다(내 학습 #188과 같은 규칙).
// 4. 조건 3의 "돌아올 주소 검사에 걸리는 검색어"는 \만 본다. %는 검사 규칙에 따라 검색어가 있어도 없어도 된다(/explore로 오면 통과).
// 5. 조건 27 검색칸은 만들기 모달의 제목 칸과 테두리·바탕·안내 글 색이 같고, 포커스 전후로 모양이 같은 것이다.
// 6. Skeleton은 aria-hidden 안의 테두리 있는 흰 카드 4장이다(디자인 5-1).
// 7. "+N"과 비밀번호 있는 스터디의 배지는 2026-12-17 PM 화면 확인 뒤 바뀐 조건이다. "+N"은 홈 카드와 같다: 포커스가 멈추지만
//    카드를 여는 요소로 세지 않고(Enter로 여는 것은 정하지 않음), 말풍선은 처음에 보이지 않는다.
import type { Locator, Page } from '@playwright/test';
import { test, expect } from './support/browser';
import { BROWSER_URL } from './support/env';
import { EXPLORE_MSG, decodeCursor, explorePage } from './support/explore-shape.mjs';
import * as X from './support/explore';
import { patchFakes, resetFakes, type FakeState } from './support/fakes';
import { activeHandle, focusStyle } from './support/focus-change';
import { clickUntilVisible, homeHeading, openCreateDialog, titleInput } from './support/home';
import { anyShown, dateRe } from './support/study';

const { BASE, REACT, SOON, MINE, FILLED, MINE_FILLED, SOON_FILLED, SOON_MINE, SECRET, LONG } = X;

/** 말풍선이 여러 줄인 카드. 320px에서 "+N"이 LEFT는 다음 줄 왼쪽 끝에, RIGHT는 화면 오른쪽 절반에 온다 */
const REST = [...Array.from({ length: 5 }, (_, i) => `긴태그이름긴태그이름${i}`), 'longtagname'.repeat(5)];
const LEFT = X.row(-3, { title: '+N이 왼쪽 끝인 모임 (테스트)', tags: ['algorithm', 'typescript', 'nextjs', ...REST] });
const RIGHT = X.row(-2, { title: '+N이 오른쪽인 모임 (테스트)', tags: ['react', 'redux', 'css', ...REST, '끝'] });

async function openHome(page: Page, { width = 1280, extra = {} as Partial<FakeState> } = {}) {
    await resetFakes(X.exploreFakes(BASE, extra));
    await page.setViewportSize({ width, height: 900 });
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await X.signIn(page);
    await page.goto('/');
    await expect(homeHeading(page)).toBeVisible({ timeout: 15_000 });
    await page.waitForLoadState('networkidle');
}
const homeLink = (page: Page) => X.main(page).getByRole('link', { name: '다른 스터디 둘러보기', exact: true });

/** 문서 안에서 실제로 그려지는 글자 text의 개수(layout-nav.spec.ts visibleTextCount와 같은 방법) */
function visibleTextCount(page: Page, wanted: string): Promise<number> {
    return page.evaluate((wanted) => {
        const clips = (s: CSSStyleDeclaration) => [s.overflowX, s.overflowY].some((v) => v !== 'visible') || s.clipPath !== 'none' || (s.clip && s.clip !== 'auto');
        const inside = (p: { x: number; y: number }, r: DOMRect) => p.x >= r.left && p.x <= r.right && p.y >= r.top && p.y <= r.bottom;
        const makesBlock = (s: CSSStyleDeclaration, forFixed: boolean) =>
            s.transform !== 'none' || s.perspective !== 'none' || s.filter !== 'none' || /paint|layout|strict|content/.test(s.contain) || /transform|perspective|filter/.test(s.willChange) || (!forFixed && s.position !== 'static');
        const containingBlock = (el: Element): Element | null => {
            const pos = getComputedStyle(el).position;
            if (pos === 'fixed' || pos === 'absolute') {
                for (let a = el.parentElement; a && a !== document.documentElement; a = a.parentElement) if (makesBlock(getComputedStyle(a), pos === 'fixed')) return a;
                return null;
            }
            return el.parentElement;
        };
        let count = 0;
        const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
        for (let n = walker.nextNode(); n; n = walker.nextNode()) {
            if (n.textContent?.trim() !== wanted) continue;
            const host = n.parentElement;
            if (!host) continue;
            const range = document.createRange();
            range.selectNodeContents(n);
            const r = range.getBoundingClientRect();
            if (r.width < 4 || r.height < 4) continue;
            const mid = { x: r.left + r.width / 2, y: r.top + r.height / 2 };
            if (mid.x < 0 || mid.y < 0 || mid.x > window.innerWidth || mid.y > window.innerHeight) continue;
            const hs = getComputedStyle(host);
            if (hs.visibility !== 'visible' || /rgba\(.*,\s*0\)$/.test(hs.color)) continue;
            let opacity = 1;
            for (let e: Element | null = host; e && e !== document.documentElement; e = e.parentElement) opacity *= Number(getComputedStyle(e).opacity);
            let ok = !(clips(hs) && !inside(mid, host.getBoundingClientRect()));
            for (let cur: Element | null = host; ok && cur && cur !== document.documentElement; ) {
                const cb = containingBlock(cur);
                if (!cb || cb === document.documentElement) break;
                const s = getComputedStyle(cb);
                if (s.display !== 'contents' && clips(s) && !inside(mid, cb.getBoundingClientRect())) ok = false;
                cur = cb;
            }
            if (ok && opacity > 0.5) count += 1;
        }
        return count;
    }, wanted);
}

// ═════════════════════════════════════════════════════════════
// 조건 1. 메뉴
// ═════════════════════════════════════════════════════════════
const menuNames = (page: Page) =>
    X.menuNavs(page).getByRole('link').evaluateAll((as) => as.map((a) => (a.textContent ?? '').trim() || a.getAttribute('aria-label')));
const navLook = async (link: Locator) => {
    await link.page().mouse.move(1270, 895);
    return link.evaluate(async (el) => {
        await Promise.all(el.getAnimations({ subtree: true }).map((a) => a.finished.catch(() => undefined)));
        const s = getComputedStyle(el);
        const r = el.getBoundingClientRect();
        const svg = el.querySelector('svg');
        const i = svg?.getBoundingClientRect();
        return {
            style: [s.color, s.backgroundColor, s.fontSize, s.fontWeight, s.paddingLeft, s.paddingRight, s.borderTopLeftRadius, r.x, r.width, r.height],
            icon: i ? [i.width, i.height, i.x] : null,
            hidden: Boolean(svg?.closest('[aria-hidden="true"]')),
            shape: svg?.innerHTML ?? '',
        };
    });
};
async function setCollapsed(page: Page, collapsed: boolean) {
    const t = X.toggles(page).first();
    if ((await t.getAttribute('aria-expanded')) !== String(!collapsed)) await t.click();
    await expect(t).toHaveAttribute('aria-expanded', String(!collapsed));
    await page.mouse.move(1270, 895);
}

test.describe('1. 메뉴 "탐색"', () => {
    test('넓은 폭: 홈 → 탐색 → 내 학습 차례, 모양·크기가 다른 메뉴와 같고 접으면 이름이 말풍선으로 보인다', async ({ page }) => {
        await openHome(page);
        expect(await menuNames(page)).toEqual(['홈', '탐색', '내 학습']);
        const link = X.menuLink(page, '탐색');
        await expect(link).toHaveAttribute('href', '/explore');
        await expect(link).not.toHaveAttribute('aria-current', 'page');
        const homeActive = await navLook(X.menuLink(page, '홈'));
        const idle = await navLook(link);
        const other = await navLook(X.menuLink(page, '내 학습'));
        expect(idle.style, '현재 아닌 메뉴끼리 같은 모양').toEqual(other.style);
        expect(idle.icon, '아이콘 크기·자리').toEqual(other.icon);
        expect(idle.hidden, '아이콘 aria-hidden').toBe(true);
        expect([homeActive.shape, other.shape], '다른 메뉴와 다른 아이콘').not.toContain(idle.shape);

        await setCollapsed(page, true);
        await expect.poll(() => visibleTextCount(page, '탐색'), { message: '접힘: 이름 숨김' }).toBe(0);
        const idleC = await navLook(link);
        const otherC = await navLook(X.menuLink(page, '내 학습'));
        expect([idleC.style, idleC.icon], '접힘 모양').toEqual([otherC.style, otherC.icon]);
        await link.hover();
        await expect.poll(() => visibleTextCount(page, '탐색'), { message: '접힘 hover: 말풍선' }).toBeGreaterThan(0);
        await setCollapsed(page, false);

        await page.goto('/explore');
        await expect(X.h1(page)).toBeVisible({ timeout: 15_000 });
        await expect(link).toHaveAttribute('aria-current', 'page');
        await expect(X.menuNavs(page).locator('[aria-current="page"]'), '현재 메뉴는 하나').toHaveCount(1);
        expect((await navLook(link)).style.slice(0, 7), '현재 메뉴 모양 = 홈의 현재 모양').toEqual(homeActive.style.slice(0, 7));
        await X.expectContrast(link, '현재 메뉴 "탐색"');
        await X.expectContrast(X.menuLink(page, '홈'), '현재 아닌 메뉴');
    });

    test('검색어가 있는 주소에서도 "탐색"이 현재 메뉴다', async ({ page }) => {
        await X.openExplore(page, { q: 'react' });
        await expect(X.menuLink(page, '탐색')).toHaveAttribute('aria-current', 'page');
    });

    test('좁은 폭: 서랍 차례가 같고, 누르면 /explore로 가며 서랍이 닫힌다', async ({ page }) => {
        await openHome(page, { width: 360 });
        await clickUntilVisible(X.toggles(page).first(), X.menuLink(page, '탐색'));
        expect(await menuNames(page)).toEqual(['홈', '탐색', '내 학습']);
        await X.menuLink(page, '탐색').click();
        await expect(page).toHaveURL(`${BROWSER_URL}/explore`, { timeout: 15_000 });
        await expect(X.h1(page)).toBeVisible({ timeout: 15_000 });
        await expect(X.toggles(page).first()).toHaveAttribute('aria-expanded', 'false');
        await expect(X.menuNavs(page), '서랍 닫힘').toHaveCount(0);
        await clickUntilVisible(X.toggles(page).first(), X.menuLink(page, '탐색'));
        await expect(X.menuLink(page, '탐색')).toHaveAttribute('aria-current', 'page');
    });
});

// ═════════════════════════════════════════════════════════════
// 조건 2. 홈 버튼
// ═════════════════════════════════════════════════════════════
test.describe('2. 홈 "다른 스터디 둘러보기"', () => {
    const home = { id: 'home-1', title: '홈 카드 스터디 (테스트)', status: 'IN_PROGRESS', startDate: '2020-01-01', endDate: '2099-12-31', currentMemberCount: 2, maxMemberCount: 4, tags: ['cs'], hasPassword: false };
    for (const [name, extra] of [
        ['스터디가 있을 때', { studies: [home] }],
        ['진행 중인 스터디가 0개일 때', { studies: [] }],
        ['목록을 못 읽었을 때', { failures: { '/studies/me': 500 } }],
    ] as [string, Partial<FakeState>][]) {
        test(`${name} 링크가 있고 누르면 /explore다`, async ({ page }) => {
            await openHome(page, { extra });
            // 목록을 못 읽으면 지금처럼 알림 창이 먼저 뜬다. 닫고 나서 본다
            if (extra.failures) await X.button(page.getByRole('alertdialog'), '확인').click();
            await expect(homeLink(page)).toHaveCount(1);
            await expect(homeLink(page)).toBeVisible();
            await expect(homeLink(page)).toHaveAttribute('href', '/explore');
            await X.expectContrast(homeLink(page), '홈 버튼 글자');
            await homeLink(page).click();
            await expect(page).toHaveURL(`${BROWSER_URL}/explore`, { timeout: 15_000 });
            await expect(X.h1(page)).toBeVisible({ timeout: 15_000 });
        });
    }

    test('넓은 폭은 "진행 중인 스터디" 제목 줄 오른쪽, 휴대폰 폭은 제목과 첫 카드 사이다', async ({ page }) => {
        await openHome(page, { extra: { studies: [home] } });
        const heading = page.getByRole('heading', { level: 2, name: '진행 중인 스터디' });
        const card = page.getByRole('heading', { level: 3, name: home.title });
        let h = await X.rect(heading);
        let b = await X.rect(homeLink(page));
        expect(b.x, '제목 오른쪽').toBeGreaterThan(h.x + 100);
        expect(b.y, '제목 줄과 같은 높이').toBeLessThan(h.y + h.height + 30);
        expect(b.y + b.height, '카드보다 위').toBeLessThanOrEqual((await X.rect(card)).y);
        await page.setViewportSize({ width: 360, height: 900 });
        h = await X.rect(heading);
        b = await X.rect(homeLink(page));
        expect(b.y, '제목 아래').toBeGreaterThanOrEqual(h.y + h.height);
        expect(b.y + b.height, '카드보다 위').toBeLessThanOrEqual((await X.rect(card)).y);
    });
});

// ═════════════════════════════════════════════════════════════
// 조건 3. 화면 틀과 로그인
// ═════════════════════════════════════════════════════════════
test.describe('3. 탐색 화면 틀과 로그인', () => {
    test('헤더·사이드바 안에 h1 "탐색"과 설명 한 줄이 있다', async ({ page }) => {
        await X.openList(page);
        await expect(page.getByRole('banner').filter({ hasText: 'Deeps' }).first()).toBeVisible();
        await expect(X.menuNavs(page)).toHaveCount(1);
        await expect(page.getByRole('heading', { level: 1 })).toHaveCount(1);
        await expect(X.text(page, X.DESC)).toHaveCount(1);
        await expect(page.getByRole('heading', { name: X.LIST_NAME, exact: true })).toHaveCount(1);
    });

    for (const q of [null, '리액트 & C++ #1 "훅"', '<b>이모지 😀</b>']) {
        test(`로그인하지 않고 열면 로그인으로 가고, 로그인하면 같은 주소로 돌아온다: ${q ?? '검색어 없음'}`, async ({ page }) => {
            await resetFakes(X.exploreFakes());
            await page.goto(q === null ? '/explore' : `/explore?q=${encodeURIComponent(q)}`);
            await X.loginBack(page);
            await expect(X.h1(page)).toBeVisible({ timeout: 15_000 });
            await X.expectQuery(page, q);
            await expect(X.searchInput(page)).toHaveValue(q ?? '');
        });
    }

    test('돌아올 주소 검사에 걸리는 검색어(\\)면 검색어 없이 /explore로 돌아온다', async ({ page }) => {
        await resetFakes(X.exploreFakes());
        await page.goto(`/explore?q=${encodeURIComponent('a\\b')}`);
        await X.loginBack(page);
        await expect(page).toHaveURL(`${BROWSER_URL}/explore`, { timeout: 15_000 });
        await X.expectCards(page, X.titles(BASE));
    });

    test('검색어에 %가 있어도 로그인 뒤 탐색 화면으로 돌아온다', async ({ page }) => {
        await resetFakes(X.exploreFakes());
        await page.goto(`/explore?q=${encodeURIComponent('100%')}`);
        await X.loginBack(page);
        await expect(X.h1(page)).toBeVisible({ timeout: 15_000 });
        expect(['100%', null]).toContain(X.queryOf(page));
    });
});

// ═════════════════════════════════════════════════════════════
// 조건 4. 카드
// ═════════════════════════════════════════════════════════════
test.describe('4. 탐색 카드', () => {
    test('제목·설명·태그 3개와 "+N"·기간·인원이 보이고, 없는 설명은 줄이 없다', async ({ page }) => {
        await X.openList(page);
        const card = X.cardOf(page, REACT);
        await expect(X.text(card, REACT.description ?? '')).toHaveCount(1);
        for (const tag of REACT.tags.slice(0, 3)) await expect(X.text(card, `# ${tag}`)).toHaveCount(1);
        for (const tag of REACT.tags.slice(3)) expect(await anyShown(card.getByText(tag)), `"${tag}"는 처음에 보이지 않음`).toBe(false);
        await expect(X.text(card, '+2')).toHaveCount(1);
        await expect(X.restTags(page, REACT), '"+N"의 읽는 이름').toHaveText('+2');
        const shown = await X.spacedText(card);
        for (const want of [dateRe(REACT.startDate), dateRe(REACT.endDate), /(^|\D)3\s*\/\s*8\s*명/]) expect(shown).toMatch(want);

        const bare = X.cardOf(page, SOON);
        await expect(bare).not.toContainText(/null|undefined|#|\+\d/);
        expect(await bare.locator('p').evaluateAll((ps) => ps.filter((p) => !(p.textContent ?? '').trim()).length), '빈 설명 줄 없음').toBe(0);
        const gap = async (r: typeof REACT) => (await X.rect(X.cardOf(page, r))).height;
        // 한 열이 되는 폭(두 열이면 같은 줄 카드의 높이가 같아진다)
        await page.setViewportSize({ width: 360, height: 900 });
        // 둘 다 배지 줄이 있고 SOON만 설명·태그가 없다
        expect(await gap(SOON), '설명·태그가 없으면 카드가 낮다').toBeLessThan((await gap(SOON_MINE)) - 16);
    });

    test('배지: 시작 전·참여 중·모집 완료, 참여 중이면서 정원이 찼으면 "참여 중"만', async ({ page }) => {
        await X.openList(page);
        for (const [r, badges] of [
            [REACT, []],
            [SOON, [X.BEFORE]],
            [MINE, [X.MEMBER]],
            [FILLED, [X.FULL]],
            [MINE_FILLED, [X.MEMBER]],
            [SOON_FILLED, [X.FULL, X.BEFORE]],
            [SOON_MINE, [X.MEMBER, X.BEFORE]],
        ] as const) {
            const card = X.cardOf(page, r);
            for (const b of [X.BEFORE, X.MEMBER, X.FULL]) {
                await expect(X.text(card, b), `${r.title}: "${b}"`).toHaveCount((badges as readonly string[]).includes(b) ? 1 : 0);
            }
            for (const b of badges) await X.expectContrast(X.text(card, b), `"${b}" 배지`);
            const shown = await card.innerText();
            const order = badges.map((b) => shown.indexOf(b));
            expect(order, '"참여 중"·"모집 완료"가 "시작 전"보다 먼저').toEqual([...order].sort((a, b) => a - b));
        }
    });

    test('"+N"에 마우스를 올리거나 포커스를 두면 나머지 태그가 말풍선으로 보이고, 떠나면 숨는다', async ({ page }) => {
        await X.openList(page);
        const plus = X.restTags(page, REACT);
        const bubble = X.restBubble(page, REACT);
        const shown = (want: boolean, how: string) => expect.poll(() => anyShown(bubble), how).toBe(want);
        await plus.hover();
        await shown(true, '마우스를 올림');
        await X.expectContrast(bubble, '말풍선');
        const [b, p] = [await X.rect(bubble), await X.rect(plus)];
        expect(b.y + b.height, '"+N"을 가리지 않고 그 위에 보임').toBeLessThanOrEqual(p.y + 1);
        await page.mouse.move(2, 890);
        await shown(false, '마우스를 치움');
        await X.opener(page, REACT).focus();
        await page.keyboard.press('Tab');
        await expect(plus, '제목 다음 Tab').toBeFocused();
        await shown(true, '포커스를 둠');
        await page.keyboard.press('Tab');
        await shown(false, '포커스가 떠남');
        await expect(X.restTags(page, MINE), '태그가 3개 이하면 "+N"이 없음').toHaveCount(0);
        await expect(X.cardOf(page, MINE)).not.toContainText(/\+\d/);
    });

    test('"+N"을 눌러도 카드가 열리고, 닫으면 포커스가 그 카드에 있다', async ({ page }) => {
        await X.openList(page);
        await X.restTags(page, REACT).click();
        const dialog = X.studyDialog(page, REACT);
        await expect(dialog).toBeVisible({ timeout: 10_000 });
        expect(await X.callsTo('GET', X.previewPath(REACT)), '한 번만 읽음').toHaveLength(1);
        await page.keyboard.press('Escape');
        await expect(dialog).toHaveCount(0);
        await page.waitForTimeout(500);
        expect(await X.cardOf(page, REACT).evaluate((li) => li.contains(document.activeElement))).toBe(true);
    });

    test('비밀번호가 있으면 홈과 같은 "비공개" 배지가 있고, 값이 false이거나 없으면 배지가 없다', async ({ page }) => {
        const look = (badge: Locator) =>
            badge.evaluate((el) => {
                const s = getComputedStyle(el);
                return [s.color, s.backgroundColor, s.fontSize, s.fontWeight, s.padding, s.borderRadius, el.querySelectorAll('svg').length];
            });
        const home = { ...X.previewOf(SECRET), id: 'home-secret', title: '홈의 비밀번호 있는 스터디 (테스트)' };
        await openHome(page, { extra: { studies: [home] } });
        await expect(X.text(page, X.PRIVATE)).toHaveCount(1);
        const reference = await look(X.text(page, X.PRIVATE));

        const unknown = X.row(9, { title: '값이 없는 모임 (테스트)', hasPassword: undefined });
        const all = X.row(10, { title: '배지가 많은 모임 (테스트)', hasPassword: true, status: 'BEFORE_START', currentMemberCount: 8 });
        await X.openList(page, { rows: [...BASE, SECRET, unknown, all] });
        for (const r of [SECRET, all]) await expect(X.text(X.cardOf(page, r), X.PRIVATE), r.title).toHaveCount(1);
        for (const r of [REACT, unknown]) await expect(X.cardOf(page, r), r.title).not.toContainText(X.PRIVATE);
        for (const b of [X.FULL, X.BEFORE]) await expect(X.text(X.cardOf(page, all), b), `"${b}"도 그대로`).toHaveCount(1);
        const order = await X.cardOf(page, all).innerText().then((t) => [X.FULL, X.BEFORE, X.PRIVATE].map((b) => t.indexOf(b)));
        expect(order, '"비공개"는 맨 뒤').toEqual([...order].sort((x, y) => x - y));
        const badge = X.text(X.cardOf(page, SECRET), X.PRIVATE);
        expect(await look(badge), '홈 배지와 같은 모양').toEqual(reference);
        await X.expectContrast(badge, '"비공개" 배지');
    });

    test('방장·멤버·규칙·문제 정보는 응답에 있어도 그리지 않는다', async ({ page }) => {
        const secret = ['방장이름비밀', '규칙비밀글', '멤버이름비밀', '문제제목비밀'];
        const leaky = {
            ...REACT,
            hostId: 'user-9',
            host: { nickname: secret[0] },
            hostNickname: secret[0],
            rule: secret[1],
            members: [{ id: 'user-8', nickname: secret[2] }],
            deeps: [{ id: 'd1', title: secret[3] }],
        };
        await X.openList(page, { rows: [leaky] });
        const shown = await X.main(page).innerText();
        for (const s of secret) expect(shown).not.toContain(s);
        for (const w of ['방장', '규칙', '멤버']) expect(await X.cardOf(page, REACT).innerText()).not.toContain(w);
    });

    test('긴 제목과 긴 설명은 두 줄에서 말줄임된다', async ({ page }) => {
        await X.openList(page, { rows: [LONG], width: 320 });
        const card = X.cardOf(page, LONG);
        await X.expectClamped(card.getByText(LONG.title, { exact: true }).first(), '제목', 2);
        await X.expectClamped(card.getByText(LONG.description ?? '', { exact: true }).first(), '설명', 2);
    });
});

// ═════════════════════════════════════════════════════════════
// 조건 5. 순서와 더 보기
// ═════════════════════════════════════════════════════════════
test.describe('5. 순서와 "더 보기"', () => {
    test('20 → 40 → 45, 백엔드 순서 그대로, 포커스는 새로 붙은 첫 카드, 끝이면 버튼이 없다', async ({ page }) => {
        const rows = X.fillers(45);
        const all = X.titles(rows);
        await X.openList(page, { rows: [...rows].reverse(), expected: all.slice(0, 20) });
        const more = X.moreButton(page);
        await patchFakes({ delays: { [X.LIST_KEY]: 1_200 } });
        const before = (await X.listCalls()).length;
        await X.pressOn(more);
        await expect(more).toHaveText(X.BUSY);
        await expect(more).toBeDisabled();
        await page.keyboard.press('Enter');
        await X.expectCards(page, all.slice(0, 40));
        const added = (await X.listCalls()).slice(before);
        expect(added, '요청 중 다시 눌러도 한 번').toHaveLength(1);
        expect(X.param(added[0], 'cursor'), '응답의 커서 그대로').toBe(explorePage(rows).nextCursor);
        await X.expectFocusStays(X.openerIn(X.cards(page).nth(20)), '21번째 카드');
        await patchFakes({ delays: { [X.LIST_KEY]: null } });
        await X.pressOn(more);
        await X.expectCards(page, all);
        await X.expectFocusStays(X.openerIn(X.cards(page).nth(40)), '41번째 카드');
        await expect(more).toHaveCount(0);
    });

    test('20개 이하면 "더 보기"가 없다', async ({ page }) => {
        await X.openList(page, { rows: X.fillers(20) });
        await expect(X.moreButton(page)).toHaveCount(0);
    });

    test('다음 쪽이 앞쪽과 겹쳐도 같은 스터디는 한 번만 보이고, 포커스는 정말 새 카드로 간다', async ({ page }) => {
        const rows = X.fillers(30);
        await X.openList(page, { rows, extra: { exploreOverlap: 3 } });
        await X.pressOn(X.moreButton(page));
        await X.expectCards(page, X.titles(rows));
        await X.expectFocusStays(X.openerIn(X.cards(page).nth(20)), '21번째 카드');
    });

    test('그사이 다음 쪽이 비었으면 버튼이 사라지고 포커스를 잃지 않는다', async ({ page }) => {
        const rows = X.fillers(21);
        await X.openList(page, { rows });
        await patchFakes({ exploreStudies: rows.slice(0, 20) });
        await X.pressOn(X.moreButton(page));
        await expect(X.moreButton(page)).toHaveCount(0, { timeout: 10_000 });
        await X.expectCards(page, X.titles(rows).slice(0, 20));
        await X.expectFocusStays(page.getByRole('heading', { name: X.LIST_NAME, exact: true }), '목록 이름');
    });

    test('실패하면 카드는 그대로이고 안내가 보이며 다시 누를 수 있다', async ({ page }) => {
        const rows = X.fillers(25);
        await X.openList(page, { rows });
        await patchFakes({ errors: { [X.LIST_KEY]: { status: 500, body: {} } } });
        await X.pressOn(X.moreButton(page));
        const alert = page.getByRole('alert').filter({ hasText: X.MORE_FAILED });
        await expect(alert).toBeVisible({ timeout: 10_000 });
        await X.expectContrast(alert, '더 보기 오류');
        await X.expectCards(page, X.titles(rows).slice(0, 20));
        await X.expectFocusStays(X.moreButton(page), '"더 보기"');
        await patchFakes({ errors: { [X.LIST_KEY]: null } });
        await X.pressOn(X.moreButton(page));
        await X.expectCards(page, X.titles(rows));
        await expect(alert).toHaveCount(0);
    });
});

// ═════════════════════════════════════════════════════════════
// 조건 6~10. 검색
// ═════════════════════════════════════════════════════════════
test.describe('6. 검색', () => {
    for (const how of ['Enter', 'button'] as const) {
        test(`${how === 'Enter' ? 'Enter' : '"검색" 버튼'}로 찾는다. 치는 동안에는 요청하지 않고, 포커스는 그대로다`, async ({ page }) => {
            await X.openList(page, { rows: [...BASE, ...X.fillers(20)] });
            // 둘째 쪽까지 본 뒤에도 검색은 처음 쪽부터다
            await X.pressOn(X.moreButton(page));
            await expect(X.cards(page)).toHaveCount(27, { timeout: 10_000 });
            const before = (await X.listCalls()).length;
            await X.searchInput(page).focus();
            await page.keyboard.type('React', { delay: 60 });
            await page.waitForTimeout(800);
            expect((await X.listCalls()).length, '치는 동안 요청 없음').toBe(before);
            expect(X.queryOf(page), '치는 동안 주소 그대로').toBeNull();
            if (how === 'Enter') await page.keyboard.press('Enter');
            else await X.searchButton(page).click();
            await X.expectQuery(page, 'React');
            // 제목이 아니라 태그로 맞는 것(대소문자 무시)
            await X.expectCards(page, X.titles([REACT, SOON_FILLED]));
            const sent = (await X.listCalls()).slice(before);
            expect(sent.length).toBeGreaterThan(0);
            for (const c of sent) expect([X.param(c, 'q'), X.param(c, 'cursor') || null]).toEqual(['React', null]);
            await X.expectFocusStays(how === 'Enter' ? X.searchInput(page) : X.searchButton(page), '검색한 뒤');
        });
    }

    test('"더 보기"는 같은 검색어로 이어서 읽는다', async ({ page }) => {
        const rows = X.fillers(25);
        await X.openList(page, { rows: [...BASE, ...rows], q: '채움', expected: X.titles(rows).slice(0, 20) });
        await X.pressOn(X.moreButton(page));
        await X.expectCards(page, X.titles(rows));
        const last = (await X.listCalls()).at(-1);
        expect(last && X.param(last, 'q')).toBe('채움');
        expect(last && decodeCursor(X.param(last, 'cursor') ?? '')).not.toBeNull();
    });

    test('한글 조합 중 Enter로는 찾지 않고, 조합이 끝난 뒤 Enter로 찾는다', async ({ page }) => {
        await X.openList(page);
        const before = (await X.listCalls()).length;
        await X.searchInput(page).focus();
        const cdp = await page.context().newCDPSession(page);
        await cdp.send('Input.imeSetComposition', { text: '훅', selectionStart: 1, selectionEnd: 1 });
        const enter = { key: 'Enter', code: 'Enter', windowsVirtualKeyCode: 229, nativeVirtualKeyCode: 229 };
        await cdp.send('Input.dispatchKeyEvent', { type: 'rawKeyDown', ...enter });
        await cdp.send('Input.dispatchKeyEvent', { type: 'keyUp', ...enter });
        await page.waitForTimeout(500);
        expect((await X.listCalls()).length, '조합 중 Enter').toBe(before);
        expect(X.queryOf(page)).toBeNull();
        await cdp.send('Input.insertText', { text: '훅' });
        await cdp.detach();
        await expect(X.searchInput(page)).toHaveValue('훅');
        await page.keyboard.press('Enter');
        await X.expectQuery(page, '훅');
        await X.expectCards(page, [REACT.title]);
    });
});

test.describe('7. 검색어와 주소', () => {
    test('새로고침·주소 열기·뒤로·앞으로 가기에서 검색칸과 결과가 주소와 같다', async ({ page }) => {
        await X.openList(page);
        const states = [
            [null, X.titles(BASE)],
            ['#react', X.titles([REACT, SOON_FILLED])],
            ['network', [MINE.title]],
        ] as const;
        const expectState = async (i: number, how: string) => {
            const [q, want] = states[i];
            await X.expectQuery(page, q);
            await expect(X.searchInput(page), how).toHaveValue(q ?? '');
            await X.expectCards(page, [...want], how);
        };
        await X.submitSearch(page, '#react');
        await expectState(1, '첫 검색');
        await X.submitSearch(page, 'network');
        await expectState(2, '둘째 검색');
        await page.goBack();
        await expectState(1, '뒤로');
        await page.goBack();
        await expectState(0, '뒤로 두 번');
        await page.goForward();
        await expectState(1, '앞으로');
        await page.reload();
        await expectState(1, '새로고침');
        await page.goto(`/explore?q=${encodeURIComponent('network')}`);
        await expectState(2, '주소로 열기');
    });

    test('앞뒤 공백은 빼고 찾으며, 남은 글이 없으면 q 없는 전체 목록이다', async ({ page }) => {
        await X.openList(page);
        await X.submitSearch(page, '  network  ');
        await X.expectQuery(page, 'network');
        await X.expectCards(page, [MINE.title]);
        await X.submitSearch(page, '   ');
        await X.expectQuery(page, null);
        await X.expectCards(page, X.titles(BASE));
    });

    test('주소의 검색어가 공백뿐이거나 두 번 있어도 화면 오류가 없다', async ({ page }) => {
        const errors = X.watchErrors(page);
        await X.openList(page, { q: '  ', expected: X.titles(BASE) });
        await expect(X.searchInput(page)).toHaveValue('');
        await page.goto('/explore?q=network&q=react');
        await expect(X.h1(page)).toBeVisible({ timeout: 15_000 });
        const value = await X.searchInput(page).inputValue();
        expect(['network', 'react'], '둘 중 하나로 찾는다').toContain(value);
        await X.expectCards(page, value === 'network' ? [MINE.title] : X.titles([REACT, SOON_FILLED]));
        expect(errors).toEqual([]);
    });
});

test.describe('8. 검색어 길이와 특수 문자', () => {
    test('50자까지 들어가고, 주소의 더 긴 값은 앞 50자로 찾는다', async ({ page }) => {
        await X.openList(page);
        const digits = '1234567890'.repeat(6);
        await X.searchInput(page).focus();
        await page.keyboard.type(digits);
        await expect(X.searchInput(page)).toHaveValue(digits.slice(0, 50));
        await page.goto(`/explore?q=${digits}`);
        await expect(X.text(page, X.noMatch(digits.slice(0, 50)))).toBeVisible({ timeout: 15_000 });
        await expect(X.searchInput(page)).toHaveValue(digits.slice(0, 50));
        expect(await X.lastQuery()).toBe(digits.slice(0, 50));
    });

    test('50자 자리에 이모지가 걸려도 글자가 깨지지 않는다', async ({ page }) => {
        await X.openExplore(page, { q: `${'가'.repeat(49)}😀끝` });
        await expect.poll(async () => (await X.listCalls()).length, { timeout: 15_000 }).toBeGreaterThan(0);
        const q = (await X.lastQuery()) ?? '';
        expect(['가'.repeat(49), `${'가'.repeat(49)}😀`], `보낸 검색어 ${JSON.stringify(q)}`).toContain(q);
        await expect(X.searchInput(page)).toHaveValue(q);
    });

    for (const q of ['100%', 'a_b', 'C:\\temp', "it's", '"따옴표"', '<script>window.__qaHit=1</script>', 'R&D', 'C#', 'C++', '🚀 로켓', '%2F', '&amp;']) {
        test(`글자 그대로 전달되고 보인다: ${q}`, async ({ page }) => {
            const errors = X.watchErrors(page);
            await X.openList(page);
            await X.submitSearch(page, q);
            await X.expectQuery(page, q);
            await expect(X.text(page, X.noMatch(q))).toBeVisible({ timeout: 15_000 });
            expect(await X.lastQuery(), '백엔드가 받은 값').toBe(q);
            await page.reload();
            await expect(X.text(page, X.noMatch(q))).toBeVisible({ timeout: 15_000 });
            await expect(X.searchInput(page)).toHaveValue(q);
            expect(await page.evaluate(() => (window as unknown as { __qaHit?: number }).__qaHit), '실행되지 않음').toBeUndefined();
            expect(errors).toEqual([]);
        });
    }
});

/** 검색칸의 글과 커서(또는 고른 범위) */
const caretOf = (page: Page) =>
    X.searchInput(page).evaluate((el) => {
        const i = el as HTMLInputElement;
        return { value: i.value, start: i.selectionStart, end: i.selectionEnd };
    });
/** 검색칸을 채우고 커서를 두거나 범위를 고른다 */
async function fillAt(page: Page, value: string, start: number, end = start) {
    await X.searchInput(page).fill(value);
    await expect(X.searchInput(page)).toHaveValue(value);
    await X.searchInput(page).focus();
    await X.searchInput(page).evaluate((el, [from, to]) => (el as HTMLInputElement).setSelectionRange(from, to), [start, end]);
}

// 검증에서 찾은 결함 ②: 50자가 찬 칸의 중간에 치면 맨 뒤 글자가 밀려나고 커서가 끝으로 갔다.
test.describe('8-1. 50자가 찬 검색칸', () => {
    const FULL = '0123456789'.repeat(5);

    test('중간에 치면 더 들어가지 않고 글과 커서가 그대로다', async ({ page }) => {
        await X.openList(page);
        await fillAt(page, FULL, 5);
        for (const key of ['X', 'Y']) {
            await page.keyboard.type(key);
            expect(await caretOf(page), `"${key}"를 친 뒤`).toEqual({ value: FULL, start: 5, end: 5 });
        }
        // 늦게 되돌리는 것이 있어도 그대로다
        await page.waitForTimeout(300);
        expect(await caretOf(page)).toEqual({ value: FULL, start: 5, end: 5 });
        await page.keyboard.press('Backspace');
        await page.keyboard.type('Z');
        expect(await caretOf(page), '한 글자를 지우면 그 자리에 하나 들어감').toEqual({ value: `0123Z${FULL.slice(5)}`, start: 5, end: 5 });
    });

    test('중간에서 한글을 조합해도 글과 커서가 그대로다', async ({ page }) => {
        await X.openList(page);
        const full = '가'.repeat(50);
        await fillAt(page, full, 5);
        const cdp = await page.context().newCDPSession(page);
        await cdp.send('Input.imeSetComposition', { text: '나', selectionStart: 1, selectionEnd: 1 });
        await cdp.send('Input.insertText', { text: '나' });
        await cdp.detach();
        await expect.poll(() => caretOf(page)).toEqual({ value: full, start: 5, end: 5 });
    });

    test('글을 골라 덮어쓰면 50자까지 들어간다', async ({ page }) => {
        await X.openList(page);
        await fillAt(page, FULL, 5, 8);
        await page.keyboard.type('WXYZ');
        expect(await caretOf(page), '세 글자 자리에 셋만').toEqual({ value: `01234WXY${FULL.slice(8)}`, start: 8, end: 8 });
    });

    test('붙여넣기는 50자까지 들어간다', async ({ page, context }) => {
        await context.grantPermissions(['clipboard-read', 'clipboard-write']);
        await X.openList(page);
        const paste = async (text: string) => {
            await page.evaluate((t) => navigator.clipboard.writeText(t), text);
            await page.keyboard.press('ControlOrMeta+V');
        };
        await fillAt(page, '', 0);
        await paste('1234567890'.repeat(6));
        await expect(X.searchInput(page), '빈 칸에 60자').toHaveValue('1234567890'.repeat(5));
        // 남은 자리만큼만 들어가고 뒤의 글은 밀려나지 않는다(브라우저 maxlength와 같다)
        await fillAt(page, FULL.slice(0, 45), 5);
        await paste('ABCDEFGHIJ');
        await expect(X.searchInput(page), '45자 중간에 10자').toHaveValue(`01234ABCDE${FULL.slice(5, 45)}`);
        await fillAt(page, FULL, 0, 50);
        await paste('network');
        await expect(X.searchInput(page), '모두 골라 붙여넣기').toHaveValue('network');
    });
});

test.describe('9. 늦게 온 응답', () => {
    // 검증에서 찾은 결함 ①: 주소 변경이 화면에 반영되기 전에 친 글이 앞 검색어로 되돌아갔다.
    // 검색과 다음 입력을 한 번의 스크립트 실행 안에서 이어 보내, 늘 "반영 전에 친" 순서가 되게 한다(기다리는 시간에 기대지 않음).
    const burst = (page: Page, steps: ({ type: string } | 'search')[]) =>
        X.searchInput(page).evaluate((el, todo) => {
            const input = el as HTMLInputElement;
            const setValue = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set;
            input.focus();
            for (const step of todo) {
                if (step === 'search') input.form?.requestSubmit();
                else {
                    setValue?.call(input, step.type);
                    input.dispatchEvent(new InputEvent('input', { bubbles: true, inputType: 'insertText' }));
                }
            }
        }, steps);

    test('검색 직후 이어서 친 글이 남고, 그 글로 이어서 찾을 수 있다', async ({ page }) => {
        await X.openList(page);
        await burst(page, [{ type: 'react' }, 'search', { type: 'network' }]);
        await X.expectQuery(page, 'react');
        await X.expectCards(page, X.titles([REACT, SOON_FILLED]));
        await expect(X.searchInput(page), '이어서 친 글').toHaveValue('network');
        await page.waitForTimeout(500);
        await expect(X.searchInput(page), '0.5초 뒤').toHaveValue('network');
        await X.searchInput(page).press('Enter');
        await X.expectQuery(page, 'network');
        await X.expectCards(page, [MINE.title]);
        expect(await X.lastQuery()).toBe('network');
    });

    test('쉬지 않고 이어서 찾으면 마지막 검색어로 찾고, 뒤로 가면 앞 검색어다', async ({ page }) => {
        await X.openList(page, { extra: { exploreDelays: { react: 1_000 } } });
        await burst(page, [{ type: 'react' }, 'search', { type: 'network' }, 'search']);
        await X.expectQuery(page, 'network');
        await X.expectCards(page, [MINE.title]);
        await page.waitForTimeout(1_500);
        await X.expectQuery(page, 'network');
        await X.expectCards(page, [MINE.title], '늦은 응답 뒤에도');
        await expect(X.searchInput(page)).toHaveValue('network');
        expect(await X.lastQuery(), '마지막 요청').toBe('network');
        await page.goBack();
        await X.expectQuery(page, 'react');
        await expect(X.searchInput(page), '뒤로 가면 주소와 같다').toHaveValue('react');
        await X.expectCards(page, X.titles([REACT, SOON_FILLED]));
    });

    test('먼저 보낸 검색이 늦게 와도 마지막 검색어의 결과만 보인다', async ({ page }) => {
        await X.openList(page, { extra: { exploreDelays: { network: 2_500 } } });
        await X.submitSearch(page, 'network');
        await expect.poll(async () => (await X.listCalls()).some((c) => X.param(c, 'q') === 'network'), '첫 검색이 나감').toBe(true);
        await X.submitSearch(page, 'algo');
        await X.expectCards(page, [FILLED.title]);
        await page.waitForTimeout(3_000);
        await X.expectCards(page, [FILLED.title], '늦은 응답이 덮지 않음');
        await X.expectQuery(page, 'algo');
        await expect(X.searchInput(page)).toHaveValue('algo');
    });

    test('"더 보기"를 기다리다 검색하면 앞 목록의 다음 쪽이 섞이지 않는다', async ({ page }) => {
        const rows = [FILLED, ...X.fillers(30)];
        await X.openList(page, { rows });
        await patchFakes({ exploreDelays: { '': 2_000 } });
        const before = (await X.listCalls()).length;
        await X.pressOn(X.moreButton(page));
        await expect.poll(async () => (await X.listCalls()).length).toBe(before + 1);
        await X.submitSearch(page, 'algo');
        await X.expectCards(page, [FILLED.title]);
        await page.waitForTimeout(2_500);
        await X.expectCards(page, [FILLED.title], '다음 쪽이 섞이지 않음');
        await expect(X.moreButton(page)).toHaveCount(0);
    });
});

test.describe('10. 검색 결과 알림', () => {
    test('읽는 중과 결과(있음·없음)가 status로 전달되고, 읽는 동안 앞 결과는 보이지 않는다', async ({ page }) => {
        await page.addInitScript(X.LIVE_LOG);
        await X.openList(page, { extra: { exploreDelays: { network: 1_500, zzz: 800 } } });
        await expect.poll(() => X.liveLog(page)).toContain(X.S_FOUND(BASE.length));
        await X.clearLiveLog(page);
        await X.submitSearch(page, 'network');
        await expect.poll(() => X.liveLog(page), '읽는 중 알림').toContain(X.LOADING);
        await expect(X.cards(page), '앞 검색의 카드가 남지 않음').toHaveCount(0);
        await X.expectFocusStays(X.searchInput(page), '읽는 동안');
        await X.expectCards(page, [MINE.title]);
        await expect.poll(() => X.liveLog(page)).toEqual([X.LOADING, X.S_FOUND(1)]);
        await X.clearLiveLog(page);
        await X.submitSearch(page, 'zzz', 'button');
        await expect.poll(() => X.liveLog(page), { timeout: 10_000 }).toEqual([X.LOADING, X.S_NO_MATCH]);
        await X.expectFocusStays(X.searchButton(page), '결과가 없어도 누른 버튼');
    });

    test('공개된 스터디가 없으면 그렇게 알린다', async ({ page }) => {
        await page.addInitScript(X.LIVE_LOG);
        await X.openExplore(page, { rows: [] });
        await expect.poll(() => X.liveLog(page), { timeout: 10_000 }).toContain(X.S_NONE);
    });
});

// ═════════════════════════════════════════════════════════════
// 조건 11·12·24. 빈 상태·읽는 중·실패
// ═════════════════════════════════════════════════════════════
test.describe('11. 빈 상태와 검색어 지우기', () => {
    test('검색어 없이 0개면 안내 두 줄이고 "전체 보기"는 없다', async ({ page }) => {
        await X.openExplore(page, { rows: [] });
        await expect(X.text(page, X.EMPTY)).toBeVisible({ timeout: 15_000 });
        await expect(X.text(page, X.EMPTY_2)).toBeVisible();
        for (const t of [X.EMPTY, X.EMPTY_2]) await X.expectContrast(X.text(page, t), t);
        await expect(X.button(page, X.SHOW_ALL)).toHaveCount(0);
        await expect(X.cards(page)).toHaveCount(0);
    });

    for (const name of [X.SHOW_ALL, X.CLEAR]) {
        test(`검색 결과가 0개일 때 "${name}"를 누르면 전체 목록이고 포커스는 검색칸이다`, async ({ page }) => {
            await X.openExplore(page, { q: 'zzz' });
            await expect(X.text(page, X.noMatch('zzz'))).toBeVisible({ timeout: 15_000 });
            await X.expectContrast(X.text(page, X.noMatch('zzz')), '결과 없음 문구');
            await expect(X.text(page, X.EMPTY)).toHaveCount(0);
            await X.pressOn(X.button(page, name));
            await X.expectQuery(page, null);
            await X.expectCards(page, X.titles(BASE));
            await expect(X.searchInput(page)).toHaveValue('');
            await X.expectFocusStays(X.searchInput(page), '검색칸');
        });
    }

    test('"검색어 지우기"는 글이 있을 때만 있고, 검색 전이면 글만 비운다', async ({ page }) => {
        await X.openList(page);
        await expect(X.clearButton(page)).toHaveCount(0);
        const before = (await X.listCalls()).length;
        await X.searchInput(page).fill('치다 만 글');
        await X.clearButton(page).click();
        await expect(X.searchInput(page)).toHaveValue('');
        await X.expectFocusStays(X.searchInput(page), '검색칸');
        await expect(X.clearButton(page)).toHaveCount(0);
        await X.expectCards(page, X.titles(BASE));
        expect((await X.listCalls()).length, '요청 없음').toBe(before);
    });
});

/** aria-hidden 안의 테두리 있는 흰 카드(글 없음) */
const skeletons = (page: Page) =>
    X.main(page).evaluate((root) => {
        const found: Element[] = [];
        for (const e of Array.from(root.querySelectorAll('[aria-hidden="true"], [aria-hidden="true"] *'))) {
            const s = getComputedStyle(e);
            const card = parseFloat(s.borderTopWidth) > 0 && s.backgroundColor === 'rgb(255, 255, 255)' && e.getBoundingClientRect().height > 60;
            if (card && !(e.textContent ?? '').trim() && !found.some((f) => f.contains(e))) found.push(e);
        }
        return found.length;
    });

test.describe('12. 처음 읽는 중과 실패', () => {
    test('읽는 중에는 카드 모양 Skeleton과 status가 있고, 다 읽으면 카드로 바뀐다', async ({ page }) => {
        await resetFakes(X.exploreFakes(BASE, { delays: { [X.LIST_KEY]: 4_000 } }));
        await page.setViewportSize({ width: 1280, height: 900 });
        await X.signIn(page);
        await page.goto('/explore', { waitUntil: 'commit' });
        await expect(X.h1(page)).toBeVisible({ timeout: 3_500 });
        await expect(page.getByRole('status').filter({ hasText: X.LOADING })).toHaveCount(1);
        await expect.poll(() => skeletons(page), 'Skeleton 4장').toBe(4);
        await X.expectCards(page, X.titles(BASE));
        expect(await skeletons(page)).toBe(0);
        await expect(page.getByRole('status').filter({ hasText: X.LOADING })).toHaveCount(0);
    });

    test('실패하면 기본 문구와 "다시 시도"가 있고, 성공하면 포커스가 목록 이름으로 간다', async ({ page }) => {
        await X.openExplore(page, { extra: { errors: { [X.LIST_KEY]: { status: 500, body: {} } } } });
        const alert = X.main(page).getByRole('alert').filter({ hasText: X.FAILED });
        await expect(alert).toBeVisible({ timeout: 15_000 });
        await X.expectContrast(X.text(page, X.FAILED), '실패 문구');
        await expect(X.text(page, X.EMPTY)).toHaveCount(0);
        await patchFakes({ delays: { [X.LIST_KEY]: 1_000 } });
        await X.pressOn(X.button(page, X.RETRY));
        await expect(X.button(page, X.BUSY)).toBeDisabled();
        await X.expectFocusStays(X.button(page, X.RETRY), '다시 실패하면 버튼');
        await patchFakes({ errors: { [X.LIST_KEY]: null } });
        await X.pressOn(X.button(page, X.RETRY));
        await X.expectCards(page, X.titles(BASE));
        await X.expectFocusStays(page.getByRole('heading', { name: X.LIST_NAME, exact: true }), '목록 이름');
    });

    test('백엔드 message가 있으면 그것을 보인다', async ({ page }) => {
        const errors = { [X.LIST_KEY]: { status: 400, body: { statusCode: 400, message: EXPLORE_MSG.query, error: 'Bad Request' } } };
        await X.openExplore(page, { extra: { errors } });
        await expect(X.text(page, EXPLORE_MSG.query)).toBeVisible({ timeout: 15_000 });
        await expect(X.text(page, X.FAILED)).toHaveCount(0);
    });

    test('실패한 뒤 다른 검색어로 찾을 수 있다', async ({ page }) => {
        await X.openExplore(page, { extra: { errors: { [X.LIST_KEY]: { status: 500, body: {} } } } });
        await expect(X.text(page, X.FAILED)).toBeVisible({ timeout: 15_000 });
        await patchFakes({ errors: { [X.LIST_KEY]: null } });
        await X.submitSearch(page, 'network');
        await X.expectCards(page, [MINE.title]);
        await expect(X.text(page, X.FAILED)).toHaveCount(0);
    });

    test('목록 요청이 401이면 세션 만료 흐름이다', async ({ page }) => {
        await X.openExplore(page, { extra: { errors: { [X.LIST_KEY]: { status: 500, body: {} } } } });
        await expect(X.text(page, X.FAILED)).toBeVisible({ timeout: 15_000 });
        await X.signedOut();
        await patchFakes({ errors: { [X.LIST_KEY]: null } });
        await X.pressOn(X.button(page, X.RETRY));
        await expect(page.getByRole('alertdialog', { name: '로그인 세션이 만료되었어요', exact: true })).toBeVisible({ timeout: 15_000 });
    });
});

test.describe('24. 새 백엔드가 없을 때', () => {
    test('목록 API가 404면 실패 상자가 보이고 화면 오류가 없으며 메뉴와 홈 버튼은 그대로다', async ({ page }) => {
        const errors = X.watchErrors(page);
        await X.openExplore(page, { extra: { explore: false } });
        await expect(X.text(page, X.FAILED)).toBeVisible({ timeout: 15_000 });
        await expect(X.button(page, X.RETRY)).toBeVisible();
        expect(await X.main(page).innerText()).not.toContain('Cannot GET');
        await expect(X.menuLink(page, '탐색')).toBeVisible();
        await page.goto('/');
        await expect(homeLink(page)).toBeVisible({ timeout: 15_000 });
        await expect(X.menuLink(page, '탐색')).toBeVisible();
        expect(errors).toEqual([]);
    });
});

// ═════════════════════════════════════════════════════════════
// 조건 25~27. 폭·키보드·대비
// ═════════════════════════════════════════════════════════════
test.describe('25. 폭 320px·1024px에서 가로로 넘치지 않는다', () => {
    for (const width of [320, 1024]) {
        test(`${width}px: 홈·카드·더 보기·빈 상태·실패`, async ({ page }) => {
            await openHome(page, { width });
            await X.expectFits(X.main(page), '홈');
            if (width === 320) {
                await clickUntilVisible(X.toggles(page).first(), X.menuLink(page, '탐색'));
                await X.expectFits(X.menuNavs(page), '서랍 메뉴');
            }
            const rows = [LEFT, RIGHT, X.row(-1, { title: `${LONG.title.slice(0, 98)}둘.`, description: LONG.description, tags: LONG.tags, isMember: true, hasPassword: true }), LONG, ...BASE, ...X.fillers(20)];
            await X.openList(page, { rows, width });
            await X.searchInput(page).fill('W'.repeat(50));
            await expect(X.clearButton(page)).toBeVisible();
            await X.expectFits(X.main(page), '탐색');
            for (const r of rows.slice(0, 5)) await X.expectFits(X.cardOf(page, r), `카드 ${r.title.slice(0, 10)}`);
            for (const [r, side] of [[LEFT, '왼쪽'], [RIGHT, '오른쪽']] as const) {
                const plus = X.restTags(page, r);
                const bubble = X.restBubble(page, r);
                const p = await X.rect(plus);
                if (width === 320) expect(p.x + p.width / 2 > width / 2 ? '오른쪽' : '왼쪽', '"+N" 자리(검사 전제)').toBe(side);
                for (const how of ['마우스', '포커스']) {
                    if (how === '마우스') await plus.hover();
                    else await plus.focus();
                    await expect.poll(() => anyShown(bubble), `${side} ${how}: 말풍선`).toBe(true);
                    const b = await X.rect(bubble);
                    expect(b.x, `${side} ${how}: 말풍선 왼쪽 끝`).toBeGreaterThanOrEqual(0);
                    expect(b.x + b.width, `${side} ${how}: 말풍선 오른쪽 끝`).toBeLessThanOrEqual(width);
                    await X.expectFits(X.main(page), `${side} ${how}: 말풍선이 보일 때`);
                    await page.mouse.move(0, 0);
                }
            }
            await patchFakes({ errors: { [X.LIST_KEY]: { status: 500, body: {} } } });
            await X.pressOn(X.moreButton(page));
            await expect(X.text(page, X.MORE_FAILED)).toBeVisible({ timeout: 10_000 });
            await X.expectFits(X.main(page), '더 보기 실패');

            await X.openExplore(page, { q: 'W'.repeat(50), width });
            await expect(X.text(page, X.noMatch('W'.repeat(50)))).toBeVisible({ timeout: 15_000 });
            await X.expectFits(X.main(page), '결과 없음');
            await X.openExplore(page, { rows: [], width });
            await expect(X.text(page, X.EMPTY)).toBeVisible({ timeout: 15_000 });
            await X.expectFits(X.main(page), '빈 상태');
            await X.openExplore(page, { extra: { explore: false }, width });
            await expect(X.text(page, X.FAILED)).toBeVisible({ timeout: 15_000 });
            await X.expectFits(X.main(page), '실패');
        });
    }
});

// #192(2026-12-17): 말풍선이 보이는 채로 폭이 바뀌면(휴대폰을 돌림) 옛 위치에 남아 화면 밖으로 나갔다.
test('25. 말풍선이 보이는 채로 폭을 바꿔도 화면 안에 있거나 숨고, 문서가 넘치지 않는다', async ({ page }) => {
    await X.openList(page, { rows: [LEFT, ...BASE], width: 320 });
    const plus = X.restTags(page, LEFT);
    const bubble = X.restBubble(page, LEFT);
    await plus.focus();
    await expect.poll(() => anyShown(bubble), '처음 포커스').toBe(true);
    for (const width of [1024, 320, 360, 1440, 320]) {
        await page.setViewportSize({ width, height: 900 });
        await page.waitForTimeout(500);
        const view = await page.evaluate(() => [document.documentElement.clientWidth, document.documentElement.scrollWidth]);
        expect(view[1], `폭 ${width}: 문서 폭`).toBeLessThanOrEqual(view[0]);
        if (!(await anyShown(bubble))) continue;
        const b = await X.rect(bubble);
        expect(b.x, `폭 ${width}: 왼쪽 끝`).toBeGreaterThanOrEqual(0);
        expect(b.x + b.width, `폭 ${width}: 오른쪽 끝`).toBeLessThanOrEqual(view[0]);
    }
});

test.describe('26. 키보드와 구조', () => {
    test('검색 랜드마크, ul/li, 카드마다 여는 요소 하나(이름은 제목으로 시작, 배지·기간·인원은 설명)', async ({ page }) => {
        const rows = [...BASE, SECRET];
        await X.openList(page, { rows });
        await expect(X.searchArea(page)).toHaveCount(1);
        await expect(X.searchInput(page)).toHaveAttribute('placeholder', X.SEARCH_HINT);
        await expect(X.list(page)).toHaveCount(1);
        for (const r of rows) {
            const open = X.opener(page, r);
            await expect(open, r.title).toHaveCount(1);
            expect(await open.evaluate((el) => (el.closest('li')?.querySelectorAll('a[href], button, input, [tabindex]:not([tabindex="-1"])') ?? []).length), '포커스가 멈추는 곳: 여는 요소와 "+N"').toBe(r.tags.length > 3 ? 2 : 1);
            await expect(open).toHaveAccessibleName(new RegExp(`^${r.title.replace(/[()]/g, '\\$&')}`));
        }
        const heard = async (r: typeof REACT) =>
            X.opener(page, r).evaluate((el) => {
                const ids = (el.getAttribute('aria-describedby') ?? '').split(/\s+/).filter(Boolean);
                return [el.textContent, ...ids.map((id) => document.getElementById(id)?.textContent)].join(' ');
            });
        expect(await heard(FILLED)).toContain(X.FULL);
        expect(await heard(FILLED)).toMatch(/4\s*\/\s*4\s*명/);
        expect(await heard(MINE)).toContain(X.MEMBER);
        expect(await heard(SECRET)).toContain(X.PRIVATE);
    });

    test('Tab 순서: 검색칸 → 지우기 → 검색 → 카드 차례대로("+N"은 그 카드 다음) → 더 보기', async ({ page }) => {
        const rows = [...BASE, ...X.fillers(20)];
        await X.openList(page, { rows });
        await X.searchInput(page).fill('a');
        await X.searchInput(page).focus();
        const got: string[] = [];
        for (let i = 0; i < 24; i++) {
            await page.keyboard.press('Tab');
            got.push(await page.evaluate(() => {
                const el = document.activeElement;
                return (el?.getAttribute('aria-label') ?? el?.closest('li')?.querySelector('h2, h3')?.textContent ?? el?.textContent ?? '').trim();
            }));
        }
        const stops = rows.slice(0, 20).flatMap((r) => (r.tags.length > 3 ? [r.title, `나머지 태그: ${r.tags.slice(3).join(', ')}`] : [r.title]));
        expect(got).toEqual([X.CLEAR, X.SEARCH, ...stops, X.MORE]);
        await page.keyboard.press('Space');
        await expect(X.cards(page), 'Space로 더 보기').toHaveCount(27, { timeout: 10_000 });
    });
});

test.describe('27. 대비와 포커스', () => {
    test('새 글자의 대비가 4.5 이상이다', async ({ page }) => {
        await X.openList(page, { rows: [...BASE, ...X.fillers(20)] });
        await page.mouse.move(0, 0);
        const card = X.cardOf(page, REACT);
        for (const [loc, name] of [
            [X.h1(page), '제목'],
            [X.text(page, X.DESC), '설명'],
            [X.searchButton(page), '"검색"'],
            [X.titleOf(card).getByText(REACT.title), '카드 제목'],
            [X.text(card, REACT.description ?? ''), '카드 설명'],
            [X.text(card, '# react'), '태그'],
            [X.text(card, '+2'), '"+N"'],
            [card.getByText(dateRe(REACT.endDate)).last(), '기간'],
            [card.getByText(/\/\s*8/).last(), '인원'],
            [X.moreButton(page), '"더 보기"'],
        ] as [Locator, string][]) await X.expectContrast(loc, name);
    });

    test('카드·검색·지우기·더 보기·전체 보기·다시 시도의 포커스 윤곽선이 3:1 이상이고, 카드는 전체를 감싼다', async ({ page }) => {
        await X.openList(page, { rows: [...BASE, ...X.fillers(20)] });
        const ring = await X.expectRing(X.opener(page, REACT), '카드');
        const card = await X.rect(X.cardOf(page, REACT));
        expect(ring.width, '카드 폭').toBeGreaterThanOrEqual(card.width - 4);
        expect(ring.height, '카드 높이').toBeGreaterThanOrEqual(card.height - 4);
        await X.expectRing(X.restTags(page, REACT), '"+N"');
        await X.expectRing(X.searchButton(page), '"검색"');
        await X.expectRing(X.moreButton(page), '"더 보기"');
        await X.searchInput(page).fill('a');
        await X.expectRing(X.clearButton(page), '"검색어 지우기"');
        await X.openExplore(page, { q: 'zzz' });
        await expect(X.button(page, X.SHOW_ALL)).toBeVisible({ timeout: 15_000 });
        await X.expectRing(X.button(page, X.SHOW_ALL), '"전체 보기"');
        await X.openExplore(page, { extra: { explore: false } });
        await expect(X.button(page, X.RETRY)).toBeVisible({ timeout: 15_000 });
        await X.expectRing(X.button(page, X.RETRY), '"다시 시도"');
    });

    test('검색칸은 다른 입력칸과 같은 모양이고 포커스로 바뀌지 않는다', async ({ page }) => {
        const look = (input: Locator) =>
            input.evaluate((el) => {
                const s = getComputedStyle(el);
                return [s.borderTopColor, s.borderTopWidth, s.borderTopStyle, s.backgroundColor, getComputedStyle(el, '::placeholder').color];
            });
        await openHome(page);
        const dialog = await openCreateDialog(page);
        await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur());
        const reference = await look(titleInput(dialog));
        await X.openList(page);
        expect(await look(X.searchInput(page)), '만들기 모달 제목 칸과 같은 테두리·바탕·안내 글 색').toEqual(reference);
        for (const how of ['마우스', '키보드']) {
            await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur());
            await page.mouse.move(0, 0);
            const idle = await focusStyle((await X.searchInput(page).elementHandle()) as Parameters<typeof focusStyle>[0]);
            if (how === '마우스') await X.searchInput(page).click();
            else {
                await page.keyboard.press('Tab');
                await X.searchInput(page).focus();
            }
            await page.mouse.move(0, 0);
            await expect(X.searchInput(page)).toBeFocused();
            const focused = await focusStyle((await activeHandle(page)) as Parameters<typeof focusStyle>[0]);
            expect([focused.outline, focused.boxShadow, focused.border], `${how} 포커스`).toEqual(['none', idle.boxShadow, idle.border]);
        }
    });
});
