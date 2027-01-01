// 이슈 #224: 관리자 의견함 화면 인수 테스트(의견 보내기 창은 feedback.spec.ts, BFF는 auth-matrix.spec.ts).
//
// 근거: 이슈 #224 완료 조건, docs/decisions.md 2026-12-30(관리자 아니면 404, 작성자는 닉네임만, 안 읽은 수는 사이드바에 없음),
// 디자인 문서 onboarding-feedback-design 3절. 문구는 초안이다(PM 화면 확인에서 바뀔 수 있음).
//
// 찾는 방법: h1 "의견함", 카드는 main 안의 article(디자인 3-2), 본문은 의견 글이 든 요소.
//
// QA가 정한 해석(팀장 확인 필요)
// 1. 의견함 주소는 /admin/feedback(팀장 확정 2026-12-30, support/feedback.ts INBOX_PATH 한 곳).
// 2. "404 화면"은 없는 주소(/none)와 HTTP 상태(404)·보이는 글이 같은 것으로 본다.
// 3. 시각은 한국 시간이다(기존 화면과 같음). 브라우저 시간대가 달라도 같다.
// 4. "8줄"은 본문 상자 높이 ÷ 줄 높이다.
// 5. "접기"를 눌러도 스크롤하지 않는다: 화면 코드가 scrollIntoView·scrollTo를 부르지 않는 것으로 본다(브라우저가 줄어든 문서에 맞추는 것은 제외).
// 6. 목록·더 보기·확인함 실패는 서버 문구가 있어도(4xx·5xx) 늘 정해진 문구다(팀장 확정 2026-12-30). 401은 세션 만료 안내,
//    관리자가 아니면 404 화면이다. 화면을 연 뒤 목록·더 보기 요청만 404여도 정해진 문구다(팀장 확정 2026-12-30).
// 7. Skeleton 3개는 aria-busy 영역 안에 움직이는 자리 표시를 품은 형제 셋이 있는 것으로 본다.
// 8. 작성자는 있는데 닉네임이 null이면 "닉네임 없음"(팀장 확정 2026-12-30, 기존 화면과 같음). 작성자가 null이면 "탈퇴한 사용자".
import type { Locator, Page } from '@playwright/test';
import { test, expect } from './support/browser';
import { APP_URL, BROWSER_URL } from './support/env';
import * as X from './support/explore';
import { ADMIN_FEEDBACK_PATH, FEEDBACK_MSG, encodeCursor } from './support/feedback-shape.mjs';
import * as F from './support/feedback';
import { patchFakes, resetFakes, type FakeFeedback, type FakeState } from './support/fakes';
import { HOME_TITLE } from './support/home';

const T = {
    unread: (n: number) => `안 읽은 의견 ${n}개`,
    none: '받은 의견이 없어요.',
    all: '전체',
    unreadTab: '안 읽음',
    fresh: '새 의견',
    check: '확인함',
    gone: '탈퇴한 사용자',
    noNickname: '닉네임 없음',
    showAll: '전체 보기',
    fold: '접기',
    more: '더 보기',
    retry: '다시 시도',
    emptyAll: '아직 받은 의견이 없어요.',
    emptyUnread: '모든 의견을 확인했어요.',
    failed: '의견을 불러오지 못했어요.',
    moreFailed: '더 불러오지 못했어요. 다시 시도해 주세요.',
    checkFailed: '확인 표시를 바꾸지 못했어요. 잠시 후 다시 시도해 주세요.',
};
const UNREAD_PATH = `${F.INBOX_PATH}?view=unread`;
const LIST_KEY = `GET ${ADMIN_FEEDBACK_PATH}`;
const checkKey = (f: FakeFeedback) => `PATCH ${ADMIN_FEEDBACK_PATH}/${f.id}`;
const CHECKED_AT = '2026-12-30T06:00:00.000Z';

const BUG = F.opinion(1, { kind: 'BUG', content: '첫 줄 (테스트)\n둘째 줄 <b>굵게</b>\n셋째 줄', pagePath: '/study/study-1', createdAt: '2026-12-30T05:05:00.000Z' });
/** 한국 시간으로 날짜가 바뀌는 시각: 2026.12.30 00:30 */
const IDEA = F.opinion(2, { kind: 'SUGGESTION', content: '바라는 기능 (테스트)', author: null, pagePath: null, createdAt: '2026-12-29T15:30:00.000Z' });
const ETC = F.opinion(3, { kind: 'OTHER', content: '이미 본 의견 (테스트)', author: { nickname: '하늘 (테스트)' }, checkedAt: CHECKED_AT, createdAt: '2026-12-28T00:09:00.000Z' });
/** 일부러 뒤섞은 순서 */
const BASE = [ETC, BUG, IDEA];

/** 서버 문구가 있는 실패(해석 6) */
const nest = (status: number, message: string) => ({ status, body: { statusCode: status, message, error: 'Error' } });
const SERVER_ERRORS = [
    [400, '요청이 올바르지 않아요. (테스트)'],
    [429, '잠시 쉬었다가 해 주세요. (테스트)'],
    [500, 'Internal server error'],
    [503, '점검 중이에요. (테스트)'],
] as const;
/** 화면을 연 뒤 관리자 권한이 빠지면 목록 요청만 404다 */
const LIST_ERRORS = [...SERVER_ERRORS, [404, `Cannot GET ${ADMIN_FEEDBACK_PATH}`]] as const;
/** 정해진 문구가 보인 뒤에 부른다. 0.5초 뒤에 따로 뜨는 것까지 본다 */
async function expectNoServerText(page: Page, message: string) {
    await expect(page.getByText(message), '서버 문구는 안 보임').toHaveCount(0);
    await page.waitForTimeout(500);
    expect(await page.locator('body').innerText(), '서버 문구는 안 보임(0.5초 뒤)').not.toContain(message);
}

// ─── 찾기 ──────────────────────────────────────────────────────
const main = (page: Page) => page.locator('main').first();
const h1 = (page: Page) => page.getByRole('heading', { level: 1, name: F.INBOX_ITEM, exact: true });
const cards = (page: Page) => main(page).getByRole('article').filter({ visible: true });
const body = (scope: Page | Locator, f: FakeFeedback) => scope.getByText(f.content.slice(0, 200), { exact: false }).filter({ visible: true }).last();
const card = (page: Page, f: FakeFeedback) => cards(page).filter({ hasText: f.content.slice(0, 200) });
const text = (scope: Page | Locator, t: string) => scope.getByText(t, { exact: true }).filter({ visible: true });
const button = (scope: Page | Locator, name: string) => scope.getByRole('button', { name, exact: true }).filter({ visible: true });
const check = (page: Page, f: FakeFeedback) => button(card(page, f), T.check);
const tab = (page: Page, name: string) => main(page).getByRole('link', { name, exact: true });
const sessionExpired = (page: Page) => page.getByRole('alertdialog', { name: '로그인 세션이 만료되었어요', exact: true });
const listCalls = () => X.callsTo('GET', ADMIN_FEEDBACK_PATH);
const params = (search: string) => Object.fromEntries(new URLSearchParams(search));

interface OpenOptions {
    rows?: FakeFeedback[];
    path?: string;
    width?: number;
    height?: number;
    extra?: Partial<FakeState>;
}
async function open(page: Page, { rows = BASE, path = F.INBOX_PATH, width = F.WIDE, height = 900, extra = {} }: OpenOptions = {}) {
    await resetFakes(F.feedbackFakes({ isAdmin: true, extra: { feedback: rows, ...extra } }));
    await page.emulateMedia({ reducedMotion: 'reduce' });
    const res = await F.visit(page, path, width, height);
    expect(res?.status(), '서버 상태 코드').toBe(200);
    await expect(h1(page)).toBeVisible({ timeout: 20_000 });
}
async function openCards(page: Page, o: OpenOptions & { count?: number } = {}) {
    await open(page, o);
    await expect(cards(page)).toHaveCount(o.count ?? (o.rows ?? BASE).length, { timeout: 15_000 });
    await X.waitHydrated(button(cards(page).first(), T.check));
}
async function expectChecked(page: Page, f: FakeFeedback, checked: boolean) {
    await expect(check(page, f)).toHaveAttribute('aria-pressed', String(checked));
    await expect(text(card(page, f), T.fresh), checked ? '"새 의견" 없음' : '"새 의견"').toHaveCount(checked ? 0 : 1);
}
/** 카드 상자(article 또는 그 안팎의 테두리 있는 상자)의 바탕색 */
const cardBackground = (locator: Locator) =>
    locator.evaluate(async (el) => {
        const framed = (e: Element) => parseFloat(getComputedStyle(e).borderTopWidth) > 0 && e.getBoundingClientRect().height >= el.getBoundingClientRect().height - 2;
        const found = framed(el) ? el : el.parentElement && framed(el.parentElement) ? el.parentElement : el;
        await Promise.all(found.getAnimations().map((a) => a.finished.catch(() => undefined)));
        const s = getComputedStyle(found);
        const sides = ['Left', 'Right'].map((side) => `${s.getPropertyValue(`border-${side.toLowerCase()}-width`)} ${s.getPropertyValue(`border-${side.toLowerCase()}-color`)}`);
        return { background: s.backgroundColor, sameSides: sides[0] === sides[1] };
    });
const tokenColor = (page: Page, token: string) =>
    page.evaluate((token) => {
        const el = document.createElement('i');
        el.style.backgroundColor = `var(${token})`;
        document.body.append(el);
        const c = getComputedStyle(el).backgroundColor;
        el.remove();
        return c;
    }, token);

// ═════════════════════════════════════════════════════════════
test.describe('11. 관리자만: 항목과 주소', () => {
    for (const [name, isAdmin] of [['isAdmin 칸 없음', undefined], ['isAdmin false', false], ['true가 아닌 값', 'true']] as const) {
        test(`${name}: 사이드바·서랍에 "의견함"이 없고 주소를 열면 404 화면`, async ({ page }) => {
            await resetFakes(F.feedbackFakes({ isAdmin, extra: { feedback: BASE } }));
            await F.visit(page, '/', F.WIDE);
            await expect(F.sendItem(page)).toBeVisible({ timeout: 20_000 });
            await page.waitForLoadState('networkidle');
            await expect(page.getByText(F.INBOX_ITEM, { exact: true })).toHaveCount(0);
            await page.setViewportSize({ width: F.NARROW, height: 844 });
            const d = await F.openDrawer(page);
            await expect(F.sendItem(d)).toBeVisible();
            await expect(d.getByText(F.INBOX_ITEM, { exact: true })).toHaveCount(0);

            expect((await page.goto('/none'))?.status()).toBe(404);
            const missing = await page.locator('body').innerText();
            for (const path of [F.INBOX_PATH, UNREAD_PATH]) {
                expect((await page.goto(path))?.status(), path).toBe(404);
                await expect(page.getByRole('heading', { name: '페이지를 찾을 수 없어요', exact: true })).toBeVisible();
                expect(await page.locator('body').innerText(), `${path}: 없는 주소와 같은 화면`).toBe(missing);
                expect(await page.content(), '의견이 새지 않음').not.toContain('바라는 기능 (테스트)');
            }
        });
    }

    test('비로그인은 로그인 화면으로', async ({ page, request }) => {
        await resetFakes(F.feedbackFakes({ isAdmin: true, extra: { feedback: BASE } }));
        const res = await request.get(`${APP_URL}${F.INBOX_PATH}`, { maxRedirects: 0 });
        expect(res.status(), '서버 상태 코드').toBe(307);
        expect(new URL(res.headers().location ?? 'missing:', BROWSER_URL).pathname, '이동할 곳').toBe('/login');
        expect(await res.text()).not.toContain('바라는 기능 (테스트)');
        await page.goto(F.INBOX_PATH);
        await expect(page).toHaveURL((url) => url.origin === BROWSER_URL && url.pathname === '/login');
    });

    test('관리자: 펼침·접힘·서랍에 "의견함" 링크(아이콘, 수 표시 없음), 그 화면에서만 aria-current="page"', async ({ page }) => {
        await resetFakes(F.feedbackFakes({ isAdmin: true, extra: { feedback: BASE } }));
        await page.emulateMedia({ reducedMotion: 'reduce' });
        await F.visit(page, '/', F.WIDE);
        await expect(page.locator('h1', { hasText: HOME_TITLE })).toBeVisible({ timeout: 20_000 });
        const item = F.inboxItem(page);
        await expect(item).toHaveCount(1);
        await expect(item).toHaveAttribute('href', F.INBOX_PATH);
        await expect(item).not.toHaveAttribute('aria-current', 'page');
        await expect(item, '안 읽은 수 없음').toHaveText(F.INBOX_ITEM);
        await expect(item.locator('svg'), '아이콘').toHaveCount(1);
        const icons = await F.helpNav(page).locator('svg').evaluateAll((els) => els.map((el) => el.innerHTML));
        expect(new Set(icons).size, '항목마다 다른 아이콘').toBe(3);
        expect((await X.rect(item)).y, '"의견 보내기" 아래').toBeGreaterThan((await X.rect(F.sendItem(page))).y);

        await F.collapseSidebar(page);
        await expect(item).toHaveAccessibleName(F.INBOX_ITEM);
        await item.hover();
        await expect.poll(() => F.bubbleShown(item, F.INBOX_ITEM), '접힘 말풍선').toBe(true);
        await item.click();
        await expect(page).toHaveURL(`${BROWSER_URL}${F.INBOX_PATH}`);
        await expect(h1(page)).toBeVisible();
        await expect(item).toHaveAttribute('aria-current', 'page');
        await expect(X.menuNavs(page).locator('[aria-current="page"]'), '주 메뉴는 현재 아님').toHaveCount(0);
        await tab(page, T.unreadTab).click();
        await expect(page).toHaveURL(`${BROWSER_URL}${UNREAD_PATH}`);
        await expect(item, '안 읽음 탭에서도').toHaveAttribute('aria-current', 'page');

        await page.setViewportSize({ width: F.NARROW, height: 844 });
        const inDrawer = F.inboxItem(await F.openDrawer(page));
        await expect(inDrawer).toHaveCount(1);
        await expect(inDrawer).toHaveAttribute('aria-current', 'page');
    });
});

// ═════════════════════════════════════════════════════════════
test.describe('12. 최신순 카드: 종류·"새 의견"·시각·본문·보낸 사람·보낸 화면', () => {
    for (const timezoneId of ['Asia/Seoul', 'America/Los_Angeles']) {
        test.describe(timezoneId, () => {
            test.use({ timezoneId });
            test('카드 셋의 내용과 순서', async ({ page }) => {
                await openCards(page);
                for (const [i, f, kind, time, author, path] of [
                    [0, BUG, '버그', '2026.12.30 14:05', '민트 (테스트)', '/study/study-1'],
                    [1, IDEA, '제안', '2026.12.30 00:30', T.gone, '-'],
                    [2, ETC, '기타', '2026.12.28 09:09', '하늘 (테스트)', '/explore'],
                ] as const) {
                    const c = cards(page).nth(i);
                    await expect(body(c, f), `${i + 1}번째 본문`).toBeVisible();
                    for (const t of [kind, time, author, path]) await expect(text(c, t), `${i + 1}번째 카드 "${t}"`).toHaveCount(1);
                    await expect(c).toContainText('보낸 사람');
                    await expect(c).toContainText('보낸 화면');
                    await expect(c.getByRole('link'), '보낸 화면은 링크가 아님').toHaveCount(0);
                    for (const other of ['버그', '제안', '기타'].filter((k) => k !== kind)) await expect(text(c, other)).toHaveCount(0);
                    expect(Date.parse((await c.locator('time').getAttribute('datetime')) ?? ''), 'time의 dateTime').toBe(Date.parse(f.createdAt));
                    await expectChecked(page, f, f.checkedAt !== null);
                    for (const t of [kind, time, author]) await X.expectContrast(text(c, t), `"${t}"`);
                }
                await expect(main(page), '이메일 없음').not.toContainText('@');
            });
        });
    }

    test('작성자는 있고 닉네임이 null이면 "닉네임 없음", 작성자가 null이면 "탈퇴한 사용자"', async ({ page }) => {
        const NAMELESS = F.opinion(1, { author: { nickname: null } });
        const GONE = F.opinion(2, { author: null });
        await openCards(page, { rows: [NAMELESS, GONE] });
        for (const [f, shown, hidden] of [
            [NAMELESS, T.noNickname, T.gone],
            [GONE, T.gone, T.noNickname],
        ] as const) {
            await expect(text(card(page, f), shown)).toHaveCount(1);
            await expect(card(page, f).getByText(hidden)).toHaveCount(0);
        }
        await expect(main(page)).not.toContainText('null');
    });

    test('줄바꿈은 유지되고 태그는 글자 그대로, 확인한 카드는 바탕이 canvas이고 왼쪽 세로 테두리를 쓰지 않는다', async ({ page }) => {
        await openCards(page);
        const p = body(cards(page).first(), BUG);
        const lines = await p.evaluate((el) => el.getBoundingClientRect().height / parseFloat(getComputedStyle(el).lineHeight));
        expect(Math.round(lines), '세 줄').toBe(3);
        await expect(p.locator('b')).toHaveCount(0);
        const canvas = await tokenColor(page, '--color-canvas');
        const seen = await cardBackground(card(page, ETC));
        const fresh = await cardBackground(card(page, BUG));
        expect(seen.background).toBe(canvas);
        expect(fresh.background).not.toBe(canvas);
        expect(seen.sameSides && fresh.sameSides, '왼쪽·오른쪽 테두리 같음').toBe(true);
    });
});

// ═════════════════════════════════════════════════════════════
test.describe('13. 8줄을 넘는 의견은 접히고 "전체 보기"·"접기"', () => {
    const LONG = F.opinion(1, { content: `${'긴 의견을 적어요. '.repeat(210)}`.slice(0, 1994).trimEnd() + '(테스트)' });
    const LINES9 = F.opinion(2, { content: Array.from({ length: 9 }, (_, i) => `아홉 줄 가운데 ${i + 1}`).join('\n') });
    const LINES8 = F.opinion(3, { content: Array.from({ length: 8 }, (_, i) => `여덟 줄 가운데 ${i + 1}`).join('\n') });
    const SHORT = F.opinion(4, { content: '짧은 의견 (테스트)' });
    const rows = [LONG, LINES9, LINES8, SHORT];
    const look = (page: Page, f: FakeFeedback) =>
        body(card(page, f), f).evaluate((el) => ({
            lines: Math.round(el.getBoundingClientRect().height / parseFloat(getComputedStyle(el).lineHeight)),
            cut: el.scrollHeight > el.clientHeight + 1,
        }));
    async function expectFolded(page: Page, f: FakeFeedback) {
        const b = button(card(page, f), T.showAll);
        await expect(b).toHaveCount(1);
        await expect(b).toHaveAttribute('aria-expanded', 'false');
        await expect.poll(() => look(page, f), '8줄로 접힘').toEqual({ lines: 8, cut: true });
    }
    async function expectUnfolded(page: Page, f: FakeFeedback) {
        await expect(button(card(page, f), T.fold)).toHaveAttribute('aria-expanded', 'true');
        await expect(button(card(page, f), T.showAll)).toHaveCount(0);
        const now = await look(page, f);
        expect(now.lines, '8줄보다 길다').toBeGreaterThan(8);
        expect(now.cut, '잘리지 않음').toBe(false);
    }

    for (const width of [320, 1440]) {
        test(`${width}px: 2000자·9줄은 접히고 8줄·짧은 의견에는 버튼이 없다. 펼침은 카드마다 따로`, async ({ page }) => {
            await page.addInitScript(() => {
                const w = window as unknown as { __qaScrolls: number };
                w.__qaScrolls = 0;
                const into = Element.prototype.scrollIntoView;
                Element.prototype.scrollIntoView = function (...a) {
                    w.__qaScrolls += 1;
                    return into.apply(this, a);
                };
                const to = window.scrollTo.bind(window) as (...a: unknown[]) => void;
                window.scrollTo = ((...a: unknown[]) => {
                    w.__qaScrolls += 1;
                    to(...a);
                }) as typeof window.scrollTo;
            });
            await openCards(page, { rows, width });
            await expectFolded(page, LONG);
            await expectFolded(page, LINES9);
            for (const f of [LINES8, SHORT]) {
                await expect(button(card(page, f), T.showAll)).toHaveCount(0);
                await expect(button(card(page, f), T.fold)).toHaveCount(0);
                expect((await look(page, f)).cut).toBe(false);
            }
            const b = button(card(page, LONG), T.showAll);
            const p = body(card(page, LONG), LONG);
            expect(await b.getAttribute('aria-controls'), 'aria-controls = 본문').toBe(await p.evaluate((el) => el.closest('[id]')?.id ?? ''));
            const [pb, bb] = [await X.rect(p), await X.rect(b)];
            expect(bb.y, '본문 바로 아래').toBeGreaterThanOrEqual(pb.y + pb.height - 1);
            expect(bb.y - pb.y - pb.height).toBeLessThanOrEqual(16);
            await X.expectContrast(b, '"전체 보기"');

            await b.click();
            await expectUnfolded(page, LONG);
            await expectFolded(page, LINES9);
            const fold = button(card(page, LONG), T.fold);
            await page.evaluate(() => void ((window as unknown as { __qaScrolls: number }).__qaScrolls = 0));
            await fold.click();
            await expectFolded(page, LONG);
            await X.expectFocusStays(button(card(page, LONG), T.showAll), '접은 뒤 그 버튼');
            expect(await page.evaluate(() => (window as unknown as { __qaScrolls: number }).__qaScrolls), '스크롤하지 않음').toBe(0);
        });
    }

    test('같은 의견도 320px에서만 8줄을 넘으면 320px에서만 버튼이 있다', async ({ page }) => {
        const f = F.opinion(1, { content: `${'가나다라마 '.repeat(40)}(테스트)` });
        await openCards(page, { rows: [f], width: 1440 });
        await page.evaluate(() => document.fonts.ready.then(() => undefined));
        await expect(button(card(page, f), T.showAll)).toHaveCount(0);
        await openCards(page, { rows: [f], width: 320 });
        await expectFolded(page, f);
    });

    test('키보드: Enter로 펼치고 Space로 접으며 포커스는 그 버튼에 남는다', async ({ page }) => {
        await openCards(page, { rows });
        await button(card(page, LINES9), T.showAll).focus();
        await page.keyboard.press('Enter');
        await expectUnfolded(page, LINES9);
        await expect(button(card(page, LINES9), T.fold)).toBeFocused();
        await page.keyboard.press('Space');
        await expectFolded(page, LINES9);
        await X.expectFocusStays(button(card(page, LINES9), T.showAll), '접은 뒤');
    });
});

// ═════════════════════════════════════════════════════════════
test.describe('14. "안 읽은 의견 N개"와 확인함', () => {
    test('N은 응답 값(쪽에 없는 것까지), 누르면 저장하고 카드 모양·N이 바로 바뀐다. 다시 누르면 돌아온다', async ({ page }) => {
        const rows = [BUG, IDEA, ETC, ...Array.from({ length: 24 }, (_, i) => F.opinion(5000 + i))];
        await openCards(page, { rows, count: 20 });
        await expect(text(page, T.unread(26))).toBeVisible();
        const canvas = await tokenColor(page, '--color-canvas');
        for (const [checked, n] of [[true, 25], [false, 26]] as const) {
            await check(page, BUG).click();
            await expectChecked(page, BUG, checked);
            await expect(text(page, T.unread(n))).toBeVisible();
            if (checked) await expect.poll(async () => (await cardBackground(card(page, BUG))).background).toBe(canvas);
            else await expect.poll(async () => (await cardBackground(card(page, BUG))).background).not.toBe(canvas);
            const last = (await X.callsTo('PATCH', `${ADMIN_FEEDBACK_PATH}/${BUG.id}`)).at(-1);
            expect(last?.body).toEqual({ checked });
        }
        await expectChecked(page, IDEA, false);
        await expect(cards(page), '목록은 그대로').toHaveCount(20);
        await check(page, BUG).click();
        await expectChecked(page, BUG, true);
        await page.reload();
        await expect(text(page, T.unread(25))).toBeVisible({ timeout: 15_000 });
        await expectChecked(page, BUG, true);
    });

    test('저장 중 aria-disabled, 두 번 눌러도 요청 한 번, 버튼 글은 늘 "확인함", 포커스는 버튼', async ({ page }) => {
        await openCards(page, { extra: { delays: { [checkKey(BUG)]: 1_500 } } });
        const b = check(page, BUG);
        await b.focus();
        await page.keyboard.press('Enter');
        await expect(b).toHaveAttribute('aria-disabled', 'true');
        await b.click({ force: true });
        await page.keyboard.press('Enter');
        await expectChecked(page, BUG, true);
        await expect(b).not.toHaveAttribute('aria-disabled', 'true');
        await expect(b).toHaveText(T.check);
        await X.expectContrast(b, '눌린 확인함');
        await X.expectContrast(check(page, IDEA), '안 눌린 확인함');
        await X.expectFocusStays(b, '저장 뒤');
        expect(await X.callsTo('PATCH', `${ADMIN_FEEDBACK_PATH}/${BUG.id}`)).toHaveLength(1);
    });

    test('"안 읽음" 탭: 눌러도 카드가 그 자리에 남고, 새로 열거나 탭을 다시 누르면 빠진다', async ({ page }) => {
        await openCards(page, { path: UNREAD_PATH, count: 2 });
        await check(page, BUG).click();
        await expectChecked(page, BUG, true);
        await expect(text(page, T.unread(1))).toBeVisible();
        await page.waitForTimeout(1_000);
        await expect(cards(page), '1초 뒤에도 둘').toHaveCount(2);
        await expect(body(cards(page).first(), BUG), '그 자리').toBeVisible();
        await page.reload();
        await expect(cards(page)).toHaveCount(1, { timeout: 15_000 });
        await expect(body(cards(page).first(), IDEA)).toBeVisible();

        await X.waitHydrated(check(page, IDEA));
        await check(page, IDEA).click();
        await expect(text(page, T.unread(0))).toBeVisible();
        await expect(cards(page)).toHaveCount(1);
        await tab(page, T.unreadTab).click();
        await expect(text(main(page), T.emptyUnread), '탭을 다시 누르면 빠짐').toBeVisible({ timeout: 10_000 });
    });

    for (const [width, where] of [[640, '머리 줄 오른쪽 끝'], [639, '카드 맨 아래']] as const) {
        test(`${width}px: 확인함 버튼은 ${where}`, async ({ page }) => {
            await openCards(page, { width });
            const c = await X.rect(card(page, BUG));
            const b = await X.rect(check(page, BUG));
            const p = await X.rect(body(card(page, BUG), BUG));
            if (width >= 640) {
                expect(b.y + b.height, '본문 위').toBeLessThanOrEqual(p.y + 1);
                expect(c.x + c.width - (b.x + b.width), '오른쪽 끝').toBeLessThanOrEqual(28);
            } else {
                const info = await X.rect(text(card(page, BUG), '/study/study-1'));
                expect(b.y, '정보 줄 아래').toBeGreaterThanOrEqual(info.y + info.height - 1);
            }
        });
    }
});

// ═════════════════════════════════════════════════════════════
test.describe('15. 확인함 저장 실패', () => {
    for (const [name, f, extra] of [
        ['켜기 500', BUG, { errors: { [checkKey(BUG)]: { status: 500, body: {} } } }],
        ['끄기 500', ETC, { errors: { [checkKey(ETC)]: { status: 500, body: {} } } }],
        ['연결 끊김', BUG, { failures: { [`${ADMIN_FEEDBACK_PATH}/${BUG.id}`]: 'drop' } }],
    ] as [string, FakeFeedback, Partial<FakeState>][]) {
        test(`${name}: 원래 상태·N 그대로, 토스트, 다시 누를 수 있다`, async ({ page }) => {
            await openCards(page, { extra });
            await check(page, f).click();
            await F.expectToast(page, T.checkFailed);
            await expectChecked(page, f, f.checkedAt !== null);
            await expect(text(page, T.unread(2))).toBeVisible();
            await expect(check(page, f)).not.toHaveAttribute('aria-disabled', 'true');
            await patchFakes({ errors: { [checkKey(f)]: null }, failures: { [`${ADMIN_FEEDBACK_PATH}/${f.id}`]: null } });
            await check(page, f).click();
            await expectChecked(page, f, f.checkedAt === null);
        });
    }

    for (const [status, message] of [...SERVER_ERRORS, [404, FEEDBACK_MSG.notFound]] as const) {
        test(`서버 문구가 있는 ${status}: 토스트는 정해진 문구만`, async ({ page }) => {
            await openCards(page, { extra: { errors: { [checkKey(BUG)]: nest(status, message) } } });
            await check(page, BUG).click();
            await F.expectToast(page, T.checkFailed);
            await expectNoServerText(page, message);
            await expectChecked(page, BUG, false);
            await expect(text(page, T.unread(2))).toBeVisible();
        });
    }

    test('401이면 세션 만료 안내', async ({ page }) => {
        await openCards(page);
        await X.signedOut();
        await check(page, BUG).click();
        await expect(sessionExpired(page)).toBeVisible({ timeout: 10_000 });
    });
});

// ═════════════════════════════════════════════════════════════
test.describe('16. "전체"·"안 읽음" 탭과 빈 상태', () => {
    async function expectTab(page: Page, name: string) {
        await expect(tab(page, name)).toHaveAttribute('aria-current', 'page');
        await expect(tab(page, name === T.all ? T.unreadTab : T.all)).not.toHaveAttribute('aria-current', 'page');
    }

    test('기본은 전체, 누르면 주소·목록·요청이 바뀌고 뒤로 가기도 맞는다', async ({ page }) => {
        await openCards(page);
        await expectTab(page, T.all);
        expect(params((await listCalls())[0].search).checked, '전체는 거르지 않음').toBeUndefined();
        await tab(page, T.unreadTab).click();
        await expect(page).toHaveURL(`${BROWSER_URL}${UNREAD_PATH}`);
        await expectTab(page, T.unreadTab);
        await expect(cards(page)).toHaveCount(2, { timeout: 10_000 });
        await expect(card(page, ETC)).toHaveCount(0);
        expect(params((await listCalls()).at(-1)?.search ?? '').checked).toBe('false');
        await expect(text(page, T.unread(2))).toBeVisible();
        await page.goBack();
        await expectTab(page, T.all);
        await expect(cards(page)).toHaveCount(3, { timeout: 10_000 });
        await tab(page, T.unreadTab).click();
        await expectTab(page, T.unreadTab);
        await tab(page, T.all).click();
        await expect(page).toHaveURL(`${BROWSER_URL}${F.INBOX_PATH}`);
        await expectTab(page, T.all);
    });

    async function expectDashed(page: Page, t: string) {
        await expect(text(main(page), t)).toBeVisible({ timeout: 15_000 });
        const dashed = await text(main(page), t).evaluate((el) => {
            for (let e: Element | null = el; e; e = e.parentElement) if (getComputedStyle(e).borderTopStyle === 'dashed') return true;
            return false;
        });
        expect(dashed, `"${t}" 점선 상자`).toBe(true);
        await expect(cards(page)).toHaveCount(0);
        await expect(button(page, T.more)).toHaveCount(0);
        await X.expectContrast(text(main(page), t), t);
    }

    test('의견이 하나도 없으면 "아직 받은 의견이 없어요."와 설명 "받은 의견이 없어요."', async ({ page }) => {
        await open(page, { rows: [] });
        await expectDashed(page, T.emptyAll);
        await expect(text(main(page), T.none)).toBeVisible();
        await expect(main(page)).not.toContainText('안 읽은 의견');
    });

    test('모두 확인했으면 "안 읽음" 탭은 "모든 의견을 확인했어요.", 설명은 "안 읽은 의견 0개"', async ({ page }) => {
        await open(page, { rows: [ETC], path: UNREAD_PATH });
        await expectTab(page, T.unreadTab);
        await expectDashed(page, T.emptyUnread);
        await expect(text(main(page), T.unread(0))).toBeVisible();
    });
});

// ═════════════════════════════════════════════════════════════
test.describe('17. "더 보기"', () => {
    const many = Array.from({ length: 45 }, (_, i) => F.opinion(i + 1));
    const shownContents = (page: Page) => cards(page).evaluateAll((els) => els.map((el) => /의견 \d+번 \(테스트\)/.exec(el.textContent ?? '')?.[0]));

    test('20 → 40 → 45로 이어 붙고 다 보이면 버튼이 없다. 두 번 눌러도 한 번', async ({ page }) => {
        await openCards(page, { rows: many, count: 20 });
        await patchFakes({ delays: { [LIST_KEY]: 1_000 } });
        await button(page, T.more).dblclick();
        await expect(cards(page)).toHaveCount(40, { timeout: 10_000 });
        await page.waitForTimeout(1_500);
        await expect(cards(page), '한 쪽만 붙는다').toHaveCount(40);
        await patchFakes({ delays: { [LIST_KEY]: null } });
        await button(page, T.more).click();
        await expect(cards(page)).toHaveCount(45, { timeout: 10_000 });
        await expect(button(page, T.more)).toHaveCount(0);
        expect(await shownContents(page), '최신순, 겹침 없음').toEqual(many.map((f) => f.content));
        const cursors = (await listCalls()).map((c) => params(c.search).cursor);
        expect(cursors.filter(Boolean), '응답 커서 그대로').toEqual([encodeCursor(many[19]), encodeCursor(many[39])]);
        await expect(text(page, T.unread(45))).toBeVisible();
    });

    test('다음 쪽에 이미 있는 의견이 섞여 와도 한 번만 보인다', async ({ page }) => {
        await openCards(page, { rows: many.slice(0, 25), count: 20 });
        await page.route(
            (url) => url.pathname === '/api/admin/feedback' && url.searchParams.has('cursor'),
            async (route) => {
                const res = await route.fetch();
                const data = await res.json();
                await route.fulfill({ response: res, json: { ...data, items: [many[18], many[19], ...data.items] } });
            },
        );
        await button(page, T.more).click();
        await expect.poll(async () => (await cards(page).count()) > 20, { timeout: 10_000 }).toBe(true);
        expect(await shownContents(page)).toEqual(many.slice(0, 25).map((f) => f.content));
    });

    test('"안 읽음" 탭의 더 보기도 안 읽은 것만 잇는다', async ({ page }) => {
        const mixed = many.map((f, i) => (i % 9 === 0 ? { ...f, checkedAt: CHECKED_AT } : f));
        const unread = mixed.filter((f) => !f.checkedAt);
        await openCards(page, { rows: mixed, path: UNREAD_PATH, count: 20 });
        await button(page, T.more).click();
        await expect(cards(page)).toHaveCount(40, { timeout: 10_000 });
        expect(await shownContents(page)).toEqual(unread.slice(0, 40).map((f) => f.content));
        await expect(button(page, T.more), '40개가 끝').toHaveCount(0);
    });

    test('실패하면 카드는 그대로, 버튼 위에 role=alert 문구. 다시 누르면 이어진다', async ({ page }) => {
        await openCards(page, { rows: many.slice(0, 25), count: 20 });
        await patchFakes({ errors: { [LIST_KEY]: { status: 500, body: {} } } });
        await button(page, T.more).click();
        const alert = main(page).getByRole('alert').filter({ hasText: T.moreFailed });
        await expect(alert).toBeVisible({ timeout: 10_000 });
        await expect(cards(page)).toHaveCount(20);
        const [a, b] = [await X.rect(alert), await X.rect(button(page, T.more))];
        expect(a.y + a.height, '버튼 위').toBeLessThanOrEqual(b.y + 1);
        await X.expectContrast(text(main(page), T.moreFailed), '더 보기 실패');
        await patchFakes({ errors: { [LIST_KEY]: null } });
        await button(page, T.more).click();
        await expect(cards(page)).toHaveCount(25, { timeout: 10_000 });
        await expect(text(main(page), T.moreFailed)).toHaveCount(0);
    });

    for (const [status, message] of LIST_ERRORS) {
        test(`서버 문구가 있는 ${status}: 더 보기 실패는 정해진 문구만`, async ({ page }) => {
            await openCards(page, { rows: many.slice(0, 25), count: 20 });
            await patchFakes({ errors: { [LIST_KEY]: nest(status, message) } });
            await button(page, T.more).click();
            await expect(main(page).getByRole('alert').filter({ hasText: T.moreFailed })).toHaveText(T.moreFailed, { timeout: 10_000 });
            await expectNoServerText(page, message);
            await expect(cards(page)).toHaveCount(20);
        });
    }

    test('더 보기가 401이면 세션 만료 안내', async ({ page }) => {
        await openCards(page, { rows: many.slice(0, 25), count: 20 });
        await X.signedOut();
        await button(page, T.more).click();
        await expect(sessionExpired(page)).toBeVisible({ timeout: 10_000 });
    });

    test('딱 20개면 "더 보기"가 없다', async ({ page }) => {
        await openCards(page, { rows: many.slice(0, 20) });
        await expect(button(page, T.more)).toHaveCount(0);
    });
});

// ═════════════════════════════════════════════════════════════
test.describe('18. 읽는 중·목록 실패', () => {
    test('목록이 401이면 세션 만료 안내', async ({ page }) => {
        await open(page, { extra: { errors: { [LIST_KEY]: nest(401, 'Unauthorized') } } });
        await expect(sessionExpired(page)).toBeVisible({ timeout: 15_000 });
    });

    test('내 정보 조회가 500이면 관리자가 아닌 사람에게 의견과 "의견함" 항목이 보이지 않는다', async ({ page }) => {
        await resetFakes(F.feedbackFakes({ isAdmin: false, extra: { feedback: BASE, errors: { 'GET /users/me': { status: 500, body: {} } } } }));
        const res = await F.visit(page, F.INBOX_PATH, F.WIDE);
        await page.waitForLoadState('networkidle');
        expect(await res?.text(), '첫 HTML').not.toContain('바라는 기능 (테스트)');
        expect(await page.content()).not.toContain('바라는 기능 (테스트)');
        await expect(cards(page)).toHaveCount(0);
        await expect(F.inboxItem(page)).toHaveCount(0);
    });

    for (const [status, message] of LIST_ERRORS) {
        test(`서버 문구가 있는 ${status}: 목록 실패는 정해진 문구만`, async ({ page }) => {
            await open(page, { extra: { errors: { [LIST_KEY]: nest(status, message) } } });
            await expect(text(main(page), T.failed)).toBeVisible({ timeout: 15_000 });
            await expectNoServerText(page, message);
            await expect(button(main(page), T.retry)).toBeVisible();
        });
    }

    test('읽는 중: aria-busy와 자리 표시 카드 셋, 다 읽으면 사라진다', async ({ page }) => {
        await resetFakes(F.feedbackFakes({ isAdmin: true, extra: { feedback: BASE, delays: { [LIST_KEY]: 3_000 } } }));
        await page.setViewportSize({ width: F.WIDE, height: 900 });
        await X.signIn(page);
        await page.goto(F.INBOX_PATH, { waitUntil: 'commit' });
        const busy = main(page).locator('[aria-busy="true"]');
        await expect(busy).toHaveCount(1, { timeout: 15_000 });
        const three = await busy.evaluate((root) => {
            const moving = (el: Element) => [el, ...el.querySelectorAll('*')].some((e) => getComputedStyle(e).animationName !== 'none');
            return [root, ...root.querySelectorAll('*')].some((el) => el.children.length === 3 && [...el.children].every((c) => moving(c) && c.querySelectorAll('*').length >= 3));
        });
        expect(three, '자리 표시 셋(해석 7)').toBe(true);
        await expect(cards(page).filter({ hasText: '(테스트)' })).toHaveCount(3, { timeout: 15_000 });
        await expect(main(page).locator('[aria-busy="true"]')).toHaveCount(0);
    });

    test('실패: 점선 상자 "의견을 불러오지 못했어요."와 "다시 시도", 누르면 목록이 보인다', async ({ page }) => {
        await open(page, { extra: { errors: { [LIST_KEY]: { status: 500, body: {} } } } });
        await expect(text(main(page), T.failed)).toBeVisible({ timeout: 15_000 });
        await expect(cards(page)).toHaveCount(0);
        for (const t of [T.emptyAll, T.none]) await expect(text(main(page), t), '빈 상태로 보이지 않음').toHaveCount(0);
        await expect(main(page), '읽지 못한 수를 지어내지 않음').not.toContainText(/안 읽은 의견 \d/);
        await X.waitHydrated(button(page, T.retry));
        await patchFakes({ errors: { [LIST_KEY]: null } });
        await button(page, T.retry).click();
        await expect(cards(page)).toHaveCount(3, { timeout: 10_000 });
        await expect(text(main(page), T.failed)).toHaveCount(0);
        await expect(text(page, T.unread(2))).toBeVisible();
    });

    test('다시 시도가 401이면 세션 만료 안내', async ({ page }) => {
        await open(page, { extra: { errors: { [LIST_KEY]: { status: 500, body: {} } } } });
        await expect(text(main(page), T.failed)).toBeVisible({ timeout: 15_000 });
        await X.waitHydrated(button(page, T.retry));
        await X.signedOut();
        await button(page, T.retry).click();
        await expect(sessionExpired(page)).toBeVisible({ timeout: 10_000 });
    });
});

// ═════════════════════════════════════════════════════════════
test.describe('20. 320·768·1280px에서 의견함이 잘리지 않는다', () => {
    const rows = [
        F.opinion(1, { content: 'a'.repeat(1990) + ' (테스트)', pagePath: `/study/${'b'.repeat(400)}`, author: { nickname: '가나다라마바사아자차 (테스트)' } }),
        BUG,
        ...Array.from({ length: 20 }, (_, i) => F.opinion(5000 + i)),
    ];
    for (const width of [320, 768, 1280]) {
        test(`${width}px: 띄어쓰기 없는 긴 글·긴 주소, 탭, 버튼, 빈 상태, 실패 상자`, async ({ page }) => {
            await openCards(page, { rows, width, count: 20 });
            await X.expectFits(main(page), '목록');
            await button(card(page, rows[0]), T.showAll).click();
            await X.expectFits(main(page), '펼친 긴 글');
            await patchFakes({ errors: { [LIST_KEY]: { status: 500, body: {} } } });
            await button(page, T.more).click();
            await expect(text(main(page), T.moreFailed)).toBeVisible({ timeout: 10_000 });
            await X.expectFits(main(page), '더 보기 실패');
            await page.reload();
            await expect(text(main(page), T.failed)).toBeVisible({ timeout: 15_000 });
            await X.expectFits(main(page), '목록 실패');
            expect((await X.rect(main(page))).width).toBeLessThanOrEqual(width);
            await open(page, { rows: [], width });
            await expect(text(main(page), T.emptyAll)).toBeVisible({ timeout: 15_000 });
            await X.expectFits(main(page), '빈 상태');
        });
    }

    test('1440px: 카드 한 단은 최대 920px', async ({ page }) => {
        await openCards(page, { width: 1440 });
        const [a, b] = [await X.rect(cards(page).nth(0)), await X.rect(cards(page).nth(1))];
        expect(a.width).toBeLessThanOrEqual(920);
        expect(b.y, '한 단').toBeGreaterThanOrEqual(a.y + a.height - 1);
    });
});
