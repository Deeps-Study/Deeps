// 이슈 #224: 의견 보내기(여는 곳, 창, 보내기) 인수 테스트. 관리자 의견함은 admin-feedback.spec.ts, BFF는 auth-matrix.spec.ts,
// 초기 안내 6단계는 guide-tour.spec.ts, 새 의존성 없음은 design-tokens.spec.ts 9번이 본다.
//
// 근거: 이슈 #224 완료 조건, docs/decisions.md 2026-12-30, 디자인 문서 onboarding-feedback-design 2절.
// 문구는 초안이다(PM 화면 확인에서 바뀔 수 있음). 아래 T 한 곳에 모았다.
//
// 찾는 방법: <nav aria-label="도움"> 안의 <button> "의견 보내기", role="dialog" 이름 "의견 보내기",
// role="group" 이름 "종류", 이름이 "내용"으로 시작하는 입력칸(필수 표시 *는 있어도 없어도 된다).
//
// QA가 정한 해석(팀장 확인 필요)
// 1. 서랍에서 연 창을 닫으면(Esc·취소·보내기 성공) 서랍은 닫힌 채이고 포커스는 "메뉴 열기"다(팀장 확정 2026-12-30, "사용 안내"와 같음).
// 2. 처음 포커스는 내용 칸 또는 첫 종류 버튼(이슈: developer 판단).
// 3. 5xx는 서버 문구가 있어도 화면에는 기본 문구, 4xx·429는 서버 문구가 먼저다(팀장 확정 2026-12-30). BFF는 5xx 문구도 그대로 전달한다.
// 4. 상한의 "오류 색"은 같은 창의 내용 오류 문구와 같은 글자색이다.
// 5. 기억하는 범위는 새로고침 없이 화면을 옮기는 것까지 본다. 새로고침 뒤는 시험하지 않는다.
// 6. 보내는 중 Esc는 문서에 없어 시험하지 않는다.
import type { Locator, Page } from '@playwright/test';
import { test, expect } from './support/browser';
import * as X from './support/explore';
import { FEEDBACK_MSG } from './support/feedback-shape.mjs';
import * as F from './support/feedback';
import { patchFakes, readFakes, resetFakes, type FakeState } from './support/fakes';
import { HOME_TITLE } from './support/home';
import { expectSessionExpiredOnTop } from './support/session-expired';

const T = {
    desc: '불편한 점이나 바라는 기능을 알려 주세요. 보낸 의견은 운영자만 읽고, 따로 답장은 드리지 못해요.',
    caution: '개인정보(연락처 등)는 적지 말아 주세요.',
    sentFrom: (path: string) => `지금 보고 있는 화면 주소가 함께 전달돼요: ${path}`,
    hint: '하고 싶은 말을 자유롭게 적어 주세요.',
    cancel: '취소',
    send: '보내기',
    sending: '보내는 중…',
    noKind: '종류를 골라 주세요.',
    noContent: '내용을 입력해 주세요.',
    max: '최대 2000자',
    full: '2000자까지 쓸 수 있어요.',
    failed: '의견을 보내지 못했어요. 잠시 후 다시 시도해 주세요.',
    done: '의견을 보냈어요. 고마워요!',
};
const KINDS = [
    { name: '버그', code: 'BUG', hint: '어느 화면에서 무엇을 했을 때 어떻게 됐는지 적어 주세요.' },
    { name: '제안', code: 'SUGGESTION', hint: '있었으면 하는 기능이나 바뀌었으면 하는 점을 적어 주세요.' },
    { name: '기타', code: 'OTHER', hint: T.hint },
];
const SEND_KEY = 'POST /feedback';
const TEXT = '버튼이 눌리지 않아요 (테스트)';

const SCREENS: { name: string; path: string; ready: (page: Page) => Locator }[] = [
    { name: '홈', path: '/', ready: (page) => page.locator('h1', { hasText: HOME_TITLE }) },
    { name: '탐색', path: X.PAGE, ready: X.h1 },
    { name: '내 학습', path: '/my-learning', ready: (page) => page.getByRole('heading', { level: 1, name: '내 학습', exact: true }) },
    { name: '마이페이지', path: '/mypage', ready: (page) => page.getByRole('button', { name: '로그아웃', exact: true }) },
    { name: '스터디', path: F.STUDY_PATH, ready: (page) => page.getByRole('heading', { level: 1, name: F.STUDY.title }) },
];

// ─── 찾기 ──────────────────────────────────────────────────────
const dialog = F.sendDialog;
const kindGroup = (page: Page) => dialog(page).getByRole('group', { name: /^종류/ });
const kindButton = (page: Page, name: string) => kindGroup(page).getByRole('button', { name, exact: true });
const content = (page: Page) => dialog(page).getByRole('textbox', { name: /^내용/ });
const button = (page: Page, name: string) => dialog(page).getByRole('button', { name, exact: true });
const shown = (page: Page, t: string) => dialog(page).getByText(t, { exact: true }).filter({ visible: true });
const counter = (page: Page, n: number) => shown(page, `${n}/2000`);
const colorOf = (locator: Locator) =>
    locator.evaluate(async (el) => {
        await Promise.all(el.getAnimations().map((a) => a.finished.catch(() => undefined)));
        return getComputedStyle(el).color;
    });

async function open(page: Page, { path = '/', width = F.WIDE, height = 900, extra = {} as Partial<FakeState> } = {}) {
    await resetFakes(F.feedbackFakes({ extra }));
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await F.visit(page, path, width, height);
    const screen = SCREENS.find((s) => s.path === path.split(/[?#]/)[0]) ?? SCREENS[0];
    await expect(screen.ready(page).first()).toBeVisible({ timeout: 20_000 });
}
/** 사이드바·서랍의 "의견 보내기"를 눌러 창을 연다 */
async function openDialog(page: Page, item = F.sendItem(page)) {
    await X.waitHydrated(item);
    await item.click();
    await expect(dialog(page)).toBeVisible();
}
async function fillForm(page: Page, kind = '버그', text = TEXT) {
    await kindButton(page, kind).click();
    await content(page).fill(text);
}
const calls = () => X.callsTo('POST', '/feedback');
/** 브라우저가 보낸 의견 요청 */
function watchSends(page: Page) {
    const seen: unknown[] = [];
    page.on('request', (r) => {
        if (new URL(r.url()).pathname === '/api/feedback') seen.push(r.postDataJSON());
    });
    return seen;
}
async function expectPressed(page: Page, name: string | null) {
    for (const k of KINDS) await expect(kindButton(page, k.name), `"${k.name}" 눌림`).toHaveAttribute('aria-pressed', String(k.name === name));
}
async function expectForm(page: Page, kind: string | null, text: string) {
    await expectPressed(page, kind);
    await expect(content(page)).toHaveValue(text);
}

// ═════════════════════════════════════════════════════════════
test.describe('1. "도움" 묶음의 "의견 보내기": 사이드바 펼침·접힘·서랍, 로그인한 다섯 화면에서 창이 열린다', () => {
    for (const s of SCREENS) {
        test(`${s.name}: 펼친 사이드바와 서랍에서 열린다`, async ({ page }) => {
            await open(page, { path: s.path });
            const nav = F.helpNav(page);
            await expect(nav).toHaveCount(1);
            const item = F.sendItem(page);
            await expect(item).toHaveAttribute('type', 'button');
            await expect(item.locator('svg'), '아이콘').toHaveCount(1);
            await expect(page.getByRole('button', { name: F.SEND_ITEM, exact: true }).filter({ visible: true }), '떠 있는 버튼 없음').toHaveCount(1);
            const guide = await X.rect(nav.getByRole('button', { name: F.GUIDE_ITEM, exact: true }));
            expect((await X.rect(item)).y, '"사용 안내" 아래').toBeGreaterThanOrEqual(guide.y + guide.height - 1);
            await openDialog(page);
            await expect(shown(page, T.sentFrom(s.path)), '보낸 화면').toBeVisible();
            await page.keyboard.press('Escape');
            await expect(dialog(page)).toHaveCount(0);

            await page.setViewportSize({ width: F.NARROW, height: 844 });
            await openDialog(page, F.sendItem(await F.openDrawer(page)));
            await expect(shown(page, T.sentFrom(s.path)), '서랍에서 연 창의 보낸 화면').toBeVisible();
        });
    }

    test('접힌 사이드바: 아이콘 칸, 호버하면 이름 말풍선, 누르면 창이 열린다', async ({ page }) => {
        await open(page);
        await F.collapseSidebar(page);
        const item = F.sendItem(page);
        await expect(item).toHaveCount(1);
        expect((await X.rect(item)).width, '접힘 칸 폭').toBeLessThanOrEqual(48);
        await page.mouse.move(F.WIDE - 5, 890);
        await expect.poll(() => F.bubbleShown(item, F.SEND_ITEM), '호버 전').toBe(false);
        await item.hover();
        await expect.poll(() => F.bubbleShown(item, F.SEND_ITEM), '호버: 이름').toBe(true);
        await openDialog(page);
    });

    for (const [name, close] of [
        ['Esc', (page: Page) => page.keyboard.press('Escape')],
        ['"취소"', (page: Page) => button(page, T.cancel).click()],
        [
            '보내기 성공',
            async (page: Page) => {
                await fillForm(page);
                await button(page, T.send).click();
            },
        ],
    ] as [string, (page: Page) => Promise<void>][]) {
        test(`서랍에서 연 창을 닫으면(${name}) 서랍은 닫힌 채, 포커스는 "메뉴 열기"(해석 1)`, async ({ page }) => {
            await open(page, { width: F.NARROW });
            const inDrawer = F.sendItem(await F.openDrawer(page));
            await expect(F.paintedDrawer(page), '전제: 서랍이 열림').toHaveCount(1);
            await openDialog(page, inDrawer);
            // 닫은 뒤에만 보면 Esc 한 번이 창과 서랍을 함께 닫는 화면을 놓친다. 창이 떠 있을 때 이미 닫혀 있어야 한다
            await expect(F.paintedDrawer(page), '창이 뜨면 서랍은 닫힘').toHaveCount(0);
            await close(page);
            await expect(dialog(page)).toHaveCount(0, { timeout: 10_000 });
            await X.expectFocusStays(F.menuButton(page), '닫힌 뒤 포커스');
            await expect(F.paintedDrawer(page), '서랍은 닫힌 채').toHaveCount(0);
        });
    }
});

// ═════════════════════════════════════════════════════════════
test.describe('2. 창의 제목·설명·주의·보낸 화면, 닫는 방법', () => {
    test('제목·설명, 설명 바로 아래 주의 한 줄(작고 굵은 글), 이 셋은 창의 이름·설명으로 읽힌다', async ({ page }) => {
        await open(page);
        await openDialog(page);
        const d = dialog(page);
        await expect(d).toHaveAttribute('aria-modal', 'true');
        await expect(d.getByRole('heading', { name: F.SEND_ITEM, exact: true })).toBeVisible();
        const [desc, caution] = [shown(page, T.desc), shown(page, T.caution)];
        await expect(desc).toBeVisible();
        await expect(caution).toBeVisible();
        const [a, b] = [await X.rect(desc), await X.rect(caution)];
        const gap = b.y - (a.y + a.height);
        expect(gap, '주의는 설명 아래').toBeGreaterThanOrEqual(-1);
        expect(gap, '주의는 설명 바로 아래').toBeLessThanOrEqual(12);
        expect((await X.rect(kindGroup(page))).y, '주의는 종류 위').toBeGreaterThan(b.y + b.height - 1);
        const look = await caution.evaluate((el) => ({ size: parseFloat(getComputedStyle(el).fontSize), weight: Number(getComputedStyle(el).fontWeight) }));
        expect(look.size, '작은 글').toBeLessThan(await desc.evaluate((el) => parseFloat(getComputedStyle(el).fontSize)));
        expect(look.weight, '굵은 글').toBeGreaterThanOrEqual(700);
        await X.expectContrast(desc, '설명');
        await X.expectContrast(caution, '주의');
        for (const t of [T.desc, T.caution]) expect(await d.evaluate((el) => (el.getAttribute('aria-describedby') ?? '').split(/\s+/).map((id) => document.getElementById(id)?.textContent ?? '').join(' ')), '창 설명').toContain(t);
        await expect(button(page, T.cancel)).toBeVisible();
        await expect(button(page, T.send)).toBeEnabled();
        expect((await X.rect(d)).width, 'max-w-lg').toBeLessThanOrEqual(513);
    });

    test('보낸 화면은 창을 연 순간의 경로만(쿼리·해시 없음)', async ({ page }) => {
        await open(page, { path: `${F.STUDY_PATH}?from=mail&q=비밀#top` });
        await openDialog(page);
        await expect(shown(page, T.sentFrom(F.STUDY_PATH))).toBeVisible();
        await expect(dialog(page)).not.toContainText('from=mail');
        await expect(dialog(page)).not.toContainText('#top');
    });

    test('바깥 클릭으로 닫히지 않고, Esc·"취소"는 글이 있어도 묻지 않고 닫는다', async ({ page }) => {
        await open(page);
        for (const how of ['Esc', '취소']) {
            await openDialog(page);
            await fillForm(page);
            for (const [x, y] of [[8, 8], [F.WIDE - 8, 450], [640, 892]]) await page.mouse.click(x, y);
            await page.waitForTimeout(300);
            await expect(dialog(page), '바깥 클릭: 그대로').toBeVisible();
            await expect(content(page)).toHaveValue(TEXT);
            if (how === 'Esc') {
                await content(page).focus();
                await page.keyboard.press('Escape');
            } else await button(page, T.cancel).click();
            await expect(X.anyDialog(page), `${how}: 확인 창 없이 닫힘`).toHaveCount(0);
            await X.expectFocusStays(F.sendItem(page), `${how} 뒤 "의견 보내기"`);
        }
    });
});

// ═════════════════════════════════════════════════════════════
test('3. 종류 버튼 셋: 기본 선택 없음, 하나만 눌리고, 종류마다 내용 자리표시가 바뀐다', async ({ page }) => {
    await open(page);
    await openDialog(page);
    await expect(kindGroup(page).getByRole('button')).toHaveText(KINDS.map((k) => k.name));
    await expectPressed(page, null);
    await expect(content(page)).toHaveAttribute('placeholder', T.hint);
    for (const k of [...KINDS, KINDS[0]]) {
        await kindButton(page, k.name).click();
        await expectPressed(page, k.name);
        await expect(content(page), `${k.name} 자리표시`).toHaveAttribute('placeholder', k.hint);
    }
});

// ═════════════════════════════════════════════════════════════
test.describe('4. 빈 칸으로 보내면 오류 줄과 포커스, 요청은 없다', () => {
    test('종류·내용 둘 다 없음 → 두 줄, 포커스 첫 종류 버튼. 고르거나 쓰면 그 줄이 바로 사라진다', async ({ page }) => {
        const sends = watchSends(page);
        await open(page);
        await openDialog(page);
        await button(page, T.send).click();
        await expect(shown(page, T.noKind)).toBeVisible();
        await expect(shown(page, T.noContent)).toBeVisible();
        await X.expectFocusStays(kindButton(page, '버그'), '첫 종류 버튼');
        await expect(content(page)).toHaveAttribute('aria-invalid', 'true');
        await expect(content(page), '내용 오류가 칸의 설명').toHaveAccessibleDescription(new RegExp(T.noContent));
        await expect(kindGroup(page), '종류 오류가 묶음의 설명').toHaveAccessibleDescription(new RegExp(T.noKind));
        await X.expectContrast(shown(page, T.noKind), '종류 오류');
        await kindButton(page, '제안').click();
        await expect(shown(page, T.noKind)).toHaveCount(0);
        await expect(shown(page, T.noContent), '내용 오류는 남는다').toBeVisible();
        await content(page).fill('글');
        await expect(shown(page, T.noContent)).toHaveCount(0);
        await expect(content(page)).not.toHaveAttribute('aria-invalid', 'true');
        expect(sends).toEqual([]);
        expect(await calls()).toEqual([]);
    });

    test('종류만 없음 → 종류 오류만, 포커스 첫 종류 버튼, 쓴 글 그대로', async ({ page }) => {
        const sends = watchSends(page);
        await open(page);
        await openDialog(page);
        await content(page).fill(TEXT);
        await button(page, T.send).click();
        await expect(shown(page, T.noKind)).toBeVisible();
        await expect(shown(page, T.noContent)).toHaveCount(0);
        await X.expectFocusStays(kindButton(page, '버그'), '첫 종류 버튼');
        await expect(content(page)).toHaveValue(TEXT);
        expect(sends).toEqual([]);
    });

    test('내용이 공백·줄바꿈뿐 → 내용 오류만, 포커스 내용 칸', async ({ page }) => {
        const sends = watchSends(page);
        await open(page);
        await openDialog(page);
        await fillForm(page, '기타', '  \n \t ');
        await button(page, T.send).click();
        await expect(shown(page, T.noContent)).toBeVisible();
        await expect(shown(page, T.noKind)).toHaveCount(0);
        await expect(content(page)).toHaveAttribute('aria-invalid', 'true');
        await X.expectFocusStays(content(page), '내용 칸');
        expect(sends).toEqual([]);
        expect(await calls()).toEqual([]);
    });
});

// ═════════════════════════════════════════════════════════════
test.describe('5. 글자 수 "N/2000"(코드 포인트), 2000자를 넘지 않는다', () => {
    const chars = (page: Page) => content(page).evaluate((el) => Array.from((el as HTMLTextAreaElement).value).length);

    test('한글·이모지를 1자로 세고, 화면 낭독기에는 "최대 2000자"', async ({ page }) => {
        await open(page);
        await openDialog(page);
        await expect(counter(page, 0)).toBeVisible();
        await expect(content(page)).toHaveAccessibleDescription(new RegExp(T.max));
        await expect(content(page), 'maxLength를 쓰지 않는다(이모지를 2로 센다)').not.toHaveAttribute('maxlength', /.*/);
        await content(page).fill('가나🚀🎉a');
        await expect(counter(page, 5)).toBeVisible();
        await X.expectContrast(counter(page, 5), '글자 수');
        await content(page).fill('');
        await expect(counter(page, 0)).toBeVisible();
    });

    test('1999 → 2000에서 오류 색·"2000자까지 쓸 수 있어요." 알림, 더 치거나 붙여 넣어도 2000자', async ({ page }) => {
        await page.addInitScript(X.LIVE_LOG);
        await open(page);
        await openDialog(page);
        await button(page, T.send).click();
        const errorColor = await colorOf(shown(page, T.noContent));
        await content(page).fill('가'.repeat(1999));
        await expect(counter(page, 1999)).toBeVisible();
        expect(await colorOf(counter(page, 1999)), '상한 전 색').not.toBe(errorColor);
        expect((await X.liveLog(page)).filter((t) => t.includes(T.full)), '상한 전 알림 없음').toEqual([]);
        await content(page).press('End');
        await page.keyboard.insertText('🚀');
        await expect(counter(page, 2000)).toBeVisible();
        expect(await colorOf(counter(page, 2000)), '상한 색 = 오류 색').toBe(errorColor);
        await expect.poll(async () => (await X.liveLog(page)).filter((t) => t.includes(T.full)).length, '상한 알림').toBeGreaterThanOrEqual(1);
        const full = `${'가'.repeat(1999)}🚀`;
        for (const more of ['나', '🎉', '다라마']) {
            await page.keyboard.insertText(more);
            await expect(content(page), `"${more}"를 더 넣어도 그대로`).toHaveValue(full);
        }
        await expect(counter(page, 2000)).toBeVisible();
    });

    test('이모지 2005자를 한 번에 넣으면 온전한 이모지 2000자, 그대로 보내진다', async ({ page }) => {
        await open(page);
        await openDialog(page);
        await fillForm(page, '제안', '🚀'.repeat(2005));
        await expect.poll(() => chars(page)).toBe(2000);
        await expect(content(page), '반쪽 글자 없음').toHaveValue('🚀'.repeat(2000));
        await expect(counter(page, 2000)).toBeVisible();
        await button(page, T.send).click();
        await expect(dialog(page)).toHaveCount(0);
        expect((await calls()).map((c) => (c.body as { content: string }).content)).toEqual(['🚀'.repeat(2000)]);
    });
});

// ═════════════════════════════════════════════════════════════
test.describe('6. 요청 본문 { kind, content(앞뒤 공백 제거), pagePath }', () => {
    for (const k of KINDS) {
        test(`${k.name} → ${k.code}`, async ({ page }) => {
            const sends = watchSends(page);
            await open(page, { path: `${F.STUDY_PATH}?from=mail` });
            await openDialog(page);
            await fillForm(page, k.name, '  \n첫 줄 (테스트)\n\n  둘째 줄 <b>&  \n ');
            await button(page, T.send).click();
            await expect(dialog(page)).toHaveCount(0);
            const body = { kind: k.code, content: '첫 줄 (테스트)\n\n  둘째 줄 <b>&', pagePath: F.STUDY_PATH };
            expect(sends, '브라우저 → BFF').toEqual([body]);
            expect((await calls()).map((c) => c.body), 'BFF → 백엔드').toEqual([body]);
        });
    }
});

// ═════════════════════════════════════════════════════════════
test('7. 보내는 중 "보내는 중…"·두 번 눌러도 한 번, 성공하면 닫힘 → 토스트 → 포커스 "의견 보내기", 다시 열면 빈 창', async ({ page }) => {
    const sends = watchSends(page);
    await open(page, { extra: { delays: { [SEND_KEY]: 1_500 } } });
    await openDialog(page);
    await fillForm(page);
    await button(page, T.send).dblclick();
    const busy = button(page, T.sending);
    await expect(busy).toBeVisible();
    await expect(busy).toHaveAttribute('aria-disabled', 'true');
    for (const k of KINDS) await expect(kindButton(page, k.name)).toHaveAttribute('disabled', '');
    await expect(content(page)).toHaveAttribute('readonly', '');
    await expect(button(page, T.cancel)).toHaveAttribute('disabled', '');
    await busy.click({ force: true });
    await busy.press('Enter');
    await expect(dialog(page)).toHaveCount(0, { timeout: 10_000 });
    await F.expectToast(page, T.done);
    await X.expectFocusStays(F.sendItem(page), '성공 뒤 포커스');
    expect(sends, '요청 한 번').toHaveLength(1);
    expect(await calls()).toHaveLength(1);
    await openDialog(page);
    await expectForm(page, null, '');
    await expect(counter(page, 0)).toBeVisible();
    await expect(content(page)).toHaveAttribute('placeholder', T.hint);
});

// ═════════════════════════════════════════════════════════════
test.describe('8. 보내기 실패: 창은 그대로, 오류 줄(role=alert), 입력은 남는다', () => {
    const alert = (page: Page, t: string) => dialog(page).getByRole('alert').filter({ hasText: t });
    const nest = (status: number, message: string) => ({ status, body: { statusCode: status, message, error: 'Error' } });

    for (const [name, extra, message] of [
        ['429(너무 자주)', { errors: { [SEND_KEY]: nest(429, FEEDBACK_MSG.tooOften) } }, FEEDBACK_MSG.tooOften],
        ['400 서버 문구', { errors: { [SEND_KEY]: nest(400, FEEDBACK_MSG.tooLong) } }, FEEDBACK_MSG.tooLong],
        ['500(문구 없음)', { errors: { [SEND_KEY]: { status: 500, body: {} } } }, T.failed],
        ['503(문구 없음)', { errors: { [SEND_KEY]: { status: 503, body: {} } } }, T.failed],
        ['500(서버 문구 있음)', { errors: { [SEND_KEY]: nest(500, 'Internal server error') } }, T.failed],
        ['503(서버 문구 있음)', { errors: { [SEND_KEY]: nest(503, '점검 중이에요. (테스트)') } }, T.failed],
        ['백엔드 연결 끊김', { failures: { '/feedback': 'drop' } }, T.failed],
    ] as [string, Partial<FakeState>, string][]) {
        test(`${name}: "${message}"`, async ({ page }) => {
            await open(page, { extra });
            await openDialog(page);
            await fillForm(page);
            await button(page, T.send).click();
            await expect(alert(page, message)).toBeVisible({ timeout: 10_000 });
            await expect(alert(page, message)).toHaveText(message);
            await expect(dialog(page).getByRole('alert').filter({ hasText: /\S/ }), '오류 줄은 하나').toHaveCount(1);
            for (const server of ['Internal server error', '점검 중이에요. (테스트)']) await expect(page.getByText(server), '5xx 서버 문구는 안 보임').toHaveCount(0);
            await X.expectContrast(alert(page, message), '실패 문구');
            expect((await X.rect(alert(page, message))).y, '보내기 버튼 위').toBeLessThan((await X.rect(button(page, T.send))).y);
            await expectForm(page, '버그', TEXT);
            await expect(kindButton(page, '제안')).toBeEnabled();
            await expect(content(page)).toBeEditable();
            await expect(page.getByText(T.done, { exact: true })).toHaveCount(0);
        });
    }

    test('브라우저 연결 끊김: 기본 문구. 다시 누르면 오류 줄이 지워지고 성공한다', async ({ page }) => {
        await open(page);
        await openDialog(page);
        await fillForm(page);
        await page.route('**/api/feedback', (route) => route.abort('internetdisconnected'));
        await button(page, T.send).click();
        await expect(alert(page, T.failed)).toBeVisible({ timeout: 10_000 });
        await expectForm(page, '버그', TEXT);
        await page.unroute('**/api/feedback');
        await patchFakes({ delays: { [SEND_KEY]: 1_500 } });
        await button(page, T.send).click();
        await expect(button(page, T.sending)).toBeVisible();
        await expect(alert(page, T.failed), '다시 누르면 지워짐(보내는 동안)').toHaveCount(0, { timeout: 500 });
        await expect(dialog(page)).toHaveCount(0, { timeout: 10_000 });
        await F.expectToast(page, T.done);
        expect((await readFakes()).feedback.map((f) => f.content)).toEqual([TEXT]);
    });

    test('401: 세션 만료 안내가 창 위에 뜨고 "확인"하면 로그인 화면', async ({ page }) => {
        await open(page);
        await openDialog(page);
        await fillForm(page);
        await X.signedOut();
        await button(page, T.send).click();
        await expectSessionExpiredOnTop(page, dialog(page));
    });
});

// ═════════════════════════════════════════════════════════════
test.describe('9. 보내지 않고 닫았다 다시 열면 쓰던 종류·내용이 남아 있다', () => {
    test('Esc·취소로 닫아도, 다른 화면으로 옮겨도 남고 보낸 화면은 새로 연 화면이다', async ({ page }) => {
        await open(page);
        await openDialog(page);
        await fillForm(page, '제안', '쓰던 글 (테스트)\n둘째 줄');
        await page.keyboard.press('Escape');
        await openDialog(page);
        await expectForm(page, '제안', '쓰던 글 (테스트)\n둘째 줄');
        await expect(content(page)).toHaveAttribute('placeholder', KINDS[1].hint);
        await content(page).fill('고친 글 (테스트)');
        await button(page, T.cancel).click();
        await expect(dialog(page)).toHaveCount(0);
        await X.menuLink(page, X.MENU).click();
        await expect(X.h1(page)).toBeVisible({ timeout: 15_000 });
        await openDialog(page);
        await expectForm(page, '제안', '고친 글 (테스트)');
        await expect(shown(page, T.sentFrom(X.PAGE))).toBeVisible();
    });

    test('실패한 뒤 닫아도 남는다', async ({ page }) => {
        await open(page, { extra: { errors: { [SEND_KEY]: { status: 500, body: {} } } } });
        await openDialog(page);
        await fillForm(page);
        await button(page, T.send).click();
        await expect(shown(page, T.failed)).toBeVisible({ timeout: 10_000 });
        await button(page, T.cancel).click();
        await expect(dialog(page)).toHaveCount(0);
        await openDialog(page);
        await expectForm(page, '버그', TEXT);
    });
});

// ═════════════════════════════════════════════════════════════
test('10. 키보드만으로 열기·종류 고르기·입력·보내기·Esc 닫기, Tab은 창 안에서 돈다', async ({ page }) => {
    await open(page);
    const item = F.sendItem(page);
    await X.waitHydrated(item);
    const tabTo = async (target: Locator, what: string) => {
        for (let i = 0; i < 40; i++) {
            if (await target.evaluate((el) => el === document.activeElement)) return;
            await page.keyboard.press('Tab');
        }
        throw new Error(`Tab으로 ${what}에 닿지 못함`);
    };
    await tabTo(item, '"의견 보내기"');
    await page.keyboard.press('Enter');
    await expect(dialog(page)).toBeVisible();
    await expect(content(page).or(kindButton(page, '버그')).and(page.locator(':focus')), '처음 포커스(해석 2)').toHaveCount(1);
    const visited = new Set<string>();
    for (const key of ['Tab', 'Shift+Tab']) {
        for (let i = 0; i < 9; i++) {
            await page.keyboard.press(key);
            await expect(dialog(page).locator(':focus'), `${key} ${i + 1}번째: 창 안`).toHaveCount(1);
            visited.add(await page.evaluate(() => (document.activeElement?.tagName === 'TEXTAREA' ? '내용' : (document.activeElement?.textContent ?? '').trim())));
        }
    }
    expect([...visited].sort()).toEqual(['내용', ...KINDS.map((k) => k.name), T.cancel, T.send].sort());

    await page.keyboard.press('Escape');
    await expect(dialog(page)).toHaveCount(0);
    await X.expectFocusStays(item, 'Esc 뒤 포커스');

    await page.keyboard.press('Space');
    await expect(dialog(page)).toBeVisible();
    await tabTo(kindButton(page, '제안'), '"제안"');
    await page.keyboard.press('Space');
    await expectPressed(page, '제안');
    await tabTo(content(page), '내용 칸');
    await page.keyboard.insertText('키보드로 쓴 의견 (테스트)');
    await tabTo(button(page, T.send), '"보내기"');
    await page.keyboard.press('Enter');
    await expect(dialog(page)).toHaveCount(0, { timeout: 10_000 });
    await X.expectFocusStays(item, '보낸 뒤 포커스');
    expect((await calls()).map((c) => c.body)).toEqual([{ kind: 'SUGGESTION', content: '키보드로 쓴 의견 (테스트)', pagePath: '/' }]);
});

// ═════════════════════════════════════════════════════════════
test.describe('20. 320·768·1280px에서 창의 칸·버튼이 잘리지 않는다', () => {
    for (const [width, height] of [[320, 568], [768, 1024], [1280, 800]] as const) {
        test(`${width}x${height}: 오류 줄이 모두 보이고 긴 글·긴 주소여도`, async ({ page }) => {
            const long = { ...F.STUDY, id: `study-${'a'.repeat(120)}` };
            await open(page, { extra: { errors: { [SEND_KEY]: { status: 429, body: { message: FEEDBACK_MSG.tooOften } } } } });
            const { responses } = F.feedbackFakes();
            const base = responses as Record<string, unknown>;
            await patchFakes({
                responses: {
                    [`/studies/${long.id}`]: { ...(base[`/studies/${F.STUDY.id}`] as object), id: long.id },
                    [`/studies/${long.id}/members`]: base[`/studies/${F.STUDY.id}/members`],
                    [`/studies/${long.id}/deeps`]: [],
                },
            });
            await F.visit(page, `/study/${long.id}`, width, height);
            await expect(page.getByRole('heading', { level: 1, name: F.STUDY.title })).toBeVisible({ timeout: 20_000 });
            await openDialog(page, width >= 1024 ? F.sendItem(page) : F.sendItem(await F.openDrawer(page)));
            await button(page, T.send).click();
            await expect(shown(page, T.noContent)).toBeVisible();
            await X.expectFits(dialog(page), '빈 칸 오류');
            await fillForm(page, '버그', 'a'.repeat(2000));
            await button(page, T.send).click();
            await expect(shown(page, FEEDBACK_MSG.tooOften)).toBeVisible({ timeout: 10_000 });
            await expect(shown(page, T.sentFrom(`/study/${long.id}`))).toBeVisible();
            await X.expectFits(dialog(page), '긴 글·긴 주소·실패 오류');
            const box = await X.rect(dialog(page));
            expect(box.y, '위').toBeGreaterThanOrEqual(0);
            expect(box.y + box.height, '아래').toBeLessThanOrEqual(height);
            for (const target of [...KINDS.map((k) => kindButton(page, k.name)), content(page), button(page, T.cancel), button(page, T.send)]) {
                await target.scrollIntoViewIfNeeded();
                const r = await X.rect(target);
                expect(r.y >= 0 && r.y < height && r.x >= 0 && r.x + r.width <= width, `화면 안 ${JSON.stringify(r)}`).toBe(true);
                expect(await target.evaluate((el) => el.scrollWidth <= el.clientWidth + 1), '글이 잘리지 않음').toBe(true);
            }
        });
    }
});
