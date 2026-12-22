// 이슈 #201: 전역 안내창을 새 모달(Dialog) 스타일로 바꾼다. 구현 전에 완료 조건만 보고 쓴 인수 테스트.
//
// 안내창은 스터디 참여 모달(비밀번호 스터디)에서 비밀번호 오류(403)·세션 만료(401)를 만들어 띄운다.
// 뒤에 모달이 없는 경우는 탐색에서 미리보기가 실패(404)할 때 뜨는 "조회 실패"로 만든다.
//
// QA가 정한 해석(팀장 확인 필요):
// 1. "새 모달과 같은 스타일"은 같은 화면에서 뒤에 열린 참여 모달(Dialog)과 계산된 값을 비교한다
//    (패널 모서리·배경·그림자, 배경막 색·흐림, 제목 색, 확인 버튼 배경·모서리). 이슈에 적힌 숫자(28px, 24px 여백, 폭 384px 이하,
//    제목 20px, 본문 14px/24px, 버튼 높이 44px 이상, 본문 최대 높이 60vh)는 그대로 쓴다.
// 2. 안내창 제목은 호출부마다 정해져 있어 120자 공백 없는 제목을 실제 호출로 만들 수 없다.
//    제목은 DOM 글자를 120자로 바꿔 넣고 넘침을 본다(본문은 백엔드 문구로 실제 호출).
// 3. Esc: 안내창만 닫히고 뒤의 참여 모달은 열려 있다(Esc 한 번에 둘이 닫히지 않는다).
// 4. 층: 참여 모달(z 50)보다 위, 토스트(z 60)보다 아래. 토스트와 동시에 띄우지 않고 쌓임 순서(z-index) 숫자로 본다.
// 5. onConfirm은 세션 만료 안내(확인하면 /login으로 이동)의 /login 문서 요청 횟수로 센다.
import type { Locator, Page } from '@playwright/test';
import { test, expect } from './support/browser';
import { BROWSER_URL } from './support/env';
import * as X from './support/explore';
import { patchFakes, resetFakes, type FakeState } from './support/fakes';

const { SECRET } = X;
const PASSWORD = 'test-alert-pass-201';
const JOIN_KEY = `POST ${X.joinPath(SECRET)}`;
const failWith = (status: number, message: string): Partial<FakeState> => ({
    errors: { [JOIN_KEY]: { status, body: { statusCode: status, message } } },
});
const joins = () => X.callsTo('POST', X.joinPath(SECRET));

/** 참여 모달을 연다(탐색의 비밀번호 스터디 카드) */
async function openJoin(page: Page, extra: Partial<FakeState>, width = 1280, height = 900) {
    await X.openList(page, { rows: [...X.BASE, SECRET], extra, width });
    if (height !== 900) await page.setViewportSize({ width, height });
    const dialog = X.studyDialog(page, SECRET);
    // 앱이 준비되기 전 클릭은 사라질 수 있어 모달이 뜰 때까지 다시 누른다
    await expect(async () => {
        if (!(await dialog.isVisible())) await X.opener(page, SECRET).click({ timeout: 3_000 });
        await expect(dialog).toBeVisible({ timeout: 3_000 });
    }).toPass({ timeout: 30_000 });
    await expect(X.button(dialog, X.JOIN)).toBeDisabled({ timeout: 10_000 });
    return dialog;
}
const alertOf = (page: Page) => page.getByRole('alertdialog').filter({ visible: true });

/** 비밀번호를 넣고 참여를 눌러 안내창이 뜰 때까지 */
async function openAlert(page: Page, extra: Partial<FakeState>, width = 1280, height = 900) {
    const dialog = await openJoin(page, extra, width, height);
    await dialog.getByLabel('스터디 비밀번호 입력').fill(PASSWORD);
    await expect(X.button(dialog, X.JOIN)).toBeEnabled({ timeout: 10_000 });
    // 눌러서 참여 중이 되기 전의 주 버튼 모양(기준)
    // 색 transition이 끝난 값을 읽는다
    await X.button(dialog, X.JOIN).evaluate((el) => Promise.all(el.getAnimations().map((a) => a.finished)).then(() => undefined));
    const joinStyle = await styleOf(X.button(dialog, X.JOIN), ['backgroundColor', 'borderTopLeftRadius', 'fontSize']);
    await X.button(dialog, X.JOIN).click();
    const alert = alertOf(page);
    await expect(alert).toBeVisible({ timeout: 10_000 });
    await expect(X.button(alert, '확인')).toBeFocused();
    return { dialog, alert, joinStyle };
}

/**
 * 안내창이 닫힌 뒤 포커스가 뒤의 참여 모달 밖(페이지 뒤쪽 요소)으로 새지 않는다. 0.5초 뒤에도 같다.
 * (참여를 누르면 버튼이 잠시 비활성이 되어 안내창이 뜰 때 포커스 자리가 모달 안 또는 문서일 수 있어 정확한 요소는 보지 않는다.
 * 정확한 요소로 돌아가는 것은 뒤 모달이 없는 탐색 조회 실패 안내에서 본다.)
 */
async function expectFocusBehind(page: Page, dialog: Locator) {
    const where = () =>
        dialog.evaluate((el) => {
            const a = document.activeElement;
            return !a || a === document.body || el.contains(a) ? 'ok' : (a.tagName + ' ' + (a.textContent ?? '').slice(0, 20));
        });
    await expect.poll(where, { message: '닫은 뒤 포커스 자리', timeout: 3_000 }).toBe('ok');
    await page.waitForTimeout(500);
    expect(await where(), '0.5초 뒤 포커스 자리').toBe('ok');
}

const styleOf = (el: Locator, props: string[]) =>
    el.evaluate((node, list) => {
        const s = getComputedStyle(node) as unknown as Record<string, string>;
        return Object.fromEntries(list.map((p) => [p, s[p]]));
    }, props);

test.describe('1. 새 모달(참여 모달)과 같은 모양이다', () => {
    test('패널·배경막·제목·본문·확인 버튼이 참여 모달과 같은 값이다', async ({ page }) => {
        const { dialog, alert, joinStyle } = await openAlert(page, failWith(403, '비밀번호가 다릅니다.\n다시 확인해 주세요. (테스트)'));
        // 열려 있는 참여 모달의 값(기준)은 안내창이 덮은 채로 읽는다
        const panelProps = ['borderTopLeftRadius', 'borderBottomRightRadius', 'backgroundColor', 'boxShadow'];
        const dPanel = await styleOf(dialog, panelProps);
        const aPanel = await styleOf(alert, [...panelProps, 'paddingTop', 'paddingLeft', 'paddingRight', 'paddingBottom', 'textAlign']);
        expect(aPanel.borderTopLeftRadius, '패널 모서리').toBe('28px');
        expect(aPanel.borderTopLeftRadius).toBe(dPanel.borderTopLeftRadius);
        expect(aPanel.borderBottomRightRadius).toBe(dPanel.borderBottomRightRadius);
        expect(aPanel.backgroundColor, '패널 배경').toBe(dPanel.backgroundColor);
        expect(aPanel.backgroundColor, '불투명').not.toMatch(/rgba\(.*, 0\)$/);
        expect(aPanel.boxShadow, '패널 그림자').toBe(dPanel.boxShadow);
        for (const side of ['paddingTop', 'paddingLeft', 'paddingRight', 'paddingBottom']) expect(aPanel[side], `패널 여백 ${side}`).toBe('24px');
        expect(['left', 'start'], '왼쪽 정렬').toContain(aPanel.textAlign);

        const backProps = ['backgroundColor', 'backdropFilter', 'position'];
        const dBack = await styleOf(dialog.locator('xpath=..'), backProps);
        const aBack = await styleOf(alert.locator('xpath=..'), backProps);
        expect(aBack.position).toBe('fixed');
        expect(aBack.backgroundColor, '배경막 색').toBe(dBack.backgroundColor);
        expect(aBack.backdropFilter, '배경막 흐림').toBe(dBack.backdropFilter);

        const box = (await alert.boundingBox())!;
        expect(box.width, '폭 max-w-sm(384px) 이하').toBeLessThanOrEqual(384.5);

        const title = alert.getByRole('heading').first();
        const dTitle = await styleOf(dialog.getByRole('heading').first(), ['color']);
        const aTitle = await styleOf(title, ['color', 'fontSize', 'fontWeight', 'textAlign']);
        expect(aTitle.fontSize, '제목 크기').toBe('20px');
        expect(Number(aTitle.fontWeight), '제목 굵기').toBeGreaterThanOrEqual(800);
        expect(aTitle.color, '제목 색').toBe(dTitle.color);
        expect(['left', 'start']).toContain(aTitle.textAlign);

        const body = alert.getByText('다시 확인해 주세요. (테스트)');
        const aBody = await styleOf(body, ['fontSize', 'lineHeight', 'whiteSpace']);
        expect(aBody.fontSize, '본문 크기').toBe('14px');
        expect(aBody.lineHeight, '본문 줄 높이').toBe('24px');
        expect(aBody.whiteSpace, '줄바꿈 유지').toMatch(/^pre/);

        const confirm = X.button(alert, '확인');
        const cBox = (await confirm.boundingBox())!;
        expect(cBox.height, '확인 버튼 높이').toBeGreaterThanOrEqual(44);
        expect(cBox.width, '확인 버튼 가로 가득').toBeGreaterThanOrEqual(box.width - 48 - 1);
        const cStyle = await styleOf(confirm, ['backgroundColor', 'borderTopLeftRadius', 'fontSize']);
        expect(cStyle, '스터디 쪽 주 버튼과 같은 배경·모서리·글자').toEqual(joinStyle);
        await expect(confirm).toHaveText('확인');
    });

    test('줄바꿈(\\n)이 두 줄로 보인다', async ({ page }) => {
        const { alert } = await openAlert(page, failWith(403, '첫째 줄입니다.\n둘째 줄입니다. (테스트)'));
        const tops = await alert.evaluate((root) => {
            const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
            const out: number[] = [];
            for (let n = walker.nextNode(); n; n = walker.nextNode()) {
                const t = n.textContent ?? '';
                if (!t.includes('첫째 줄입니다.')) continue;
                const range = document.createRange();
                range.selectNodeContents(n);
                out.push(...Array.from(range.getClientRects()).map((r) => Math.round(r.top)));
            }
            return out;
        });
        expect(new Set(tops).size, '글이 두 줄 이상').toBeGreaterThanOrEqual(2);
    });
});

test.describe('2. 320px에서 넘치지 않고 확인이 보인다', () => {
    test('320px: 가로 넘침 없음, 확인 버튼이 화면 안', async ({ page }) => {
        const { alert } = await openAlert(page, failWith(403, '비밀번호가 다릅니다. 다시 확인해 주세요. (테스트)'), 320, 640);
        await X.expectFits(alert, '안내창 320px');
        const box = (await alert.boundingBox())!;
        expect(box.x).toBeGreaterThanOrEqual(15);
        expect(box.x + box.width, '좌우 여백 16px(p-4)').toBeLessThanOrEqual(320 - 15);
        const c = (await X.button(alert, '확인').boundingBox())!;
        expect(c.y).toBeGreaterThanOrEqual(0);
        expect(c.y + c.height).toBeLessThanOrEqual(640);
        expect(c.height).toBeGreaterThanOrEqual(44);
    });
});

test.describe('3. 긴 글', () => {
    for (const width of [1280, 320]) {
        test(`${width}px: 공백 없는 120자 본문과 제목이 넘치지 않는다`, async ({ page }) => {
            const long = '가'.repeat(120);
            const { alert } = await openAlert(page, failWith(403, long), width, 800);
            await X.expectFits(alert, `120자 본문 ${width}px`);
            // 제목은 호출부 고정이라 DOM 글자를 바꿔 본다
            await alert.getByRole('heading').first().evaluate((h, t) => void (h.textContent = t), long);
            await X.expectFits(alert, `120자 제목 ${width}px`);
            const c = (await X.button(alert, '확인').boundingBox())!;
            expect(c.y + c.height, '확인 버튼이 화면 안').toBeLessThanOrEqual(800);
        });
    }

    test('줄이 많은 긴 본문은 본문만 스크롤되고 확인 버튼은 항상 보인다', async ({ page }) => {
        const lines = Array.from({ length: 60 }, (_, i) => `${i + 1}번째 안내 줄입니다. (테스트)`).join('\n');
        const height = 700;
        const { alert } = await openAlert(page, failWith(403, lines), 1280, height);
        const info = await alert.evaluate((root) => {
            let scroller: Element | null = null;
            for (const el of Array.from(root.querySelectorAll('*'))) {
                const s = getComputedStyle(el);
                if (/(auto|scroll)/.test(s.overflowY) && el.scrollHeight > el.clientHeight + 1) scroller = el;
            }
            if (!scroller) return null;
            return { client: scroller.clientHeight, scroll: scroller.scrollHeight, hasTitle: scroller.contains(root.querySelector('h2, h1, h3')), hasButton: !!scroller.querySelector('button') };
        });
        expect(info, '스크롤되는 본문 영역이 있다').not.toBeNull();
        expect(info!.client, '본문 최대 높이 60vh').toBeLessThanOrEqual(height * 0.6 + 1);
        expect(info!.scroll).toBeGreaterThan(info!.client);
        expect(info!.hasButton, '확인 버튼은 스크롤 안에 없다').toBe(false);
        expect(info!.hasTitle, '제목은 스크롤 안에 없다').toBe(false);
        const box = (await alert.boundingBox())!;
        expect(box.y).toBeGreaterThanOrEqual(0);
        expect(box.y + box.height, '안내창이 화면 안').toBeLessThanOrEqual(height);
        const c = X.button(alert, '확인');
        await expect(c).toBeInViewport({ ratio: 1 });
        await X.expectFits(alert, '긴 본문');
    });
});

test.describe('4. 뒤에 모달이 열려 있어도 위에 뜨고 포커스가 돌아간다', () => {
    test('참여 모달 위에 뜨고(층 50 < 안내창 < 토스트 60), Tab이 확인에 갇히고, 닫으면 참여 모달 버튼으로 포커스가 돌아간다', async ({ page }) => {
        const { dialog, alert } = await openAlert(page, failWith(403, '비밀번호가 다릅니다. (테스트)'));
        const confirm = X.button(alert, '확인');
        const topOf = (loc: Locator) =>
            loc.evaluate((el) => {
                const r = el.getBoundingClientRect();
                const top = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2);
                return Boolean(top && el.contains(top));
            });
        expect(await topOf(alert), '안내창이 맨 위').toBe(true);
        expect(await topOf(X.button(dialog, X.JOIN)), '참여 모달 버튼은 덮임').toBe(false);
        const z = await alert.evaluate((el) => {
            for (let e: Element | null = el; e; e = e.parentElement) {
                const s = getComputedStyle(e);
                if (s.position === 'fixed' && s.zIndex !== 'auto') return Number(s.zIndex);
            }
            return NaN;
        });
        expect(z, '안내창 층').toBeGreaterThan(50);
        expect(z, '토스트(60)보다 아래').toBeLessThan(60);

        for (const key of ['Tab', 'Shift+Tab', 'Tab']) {
            await page.keyboard.press(key);
            await expect(confirm, `${key} 뒤에도 확인`).toBeFocused({ timeout: 1_000 });
        }
        await confirm.click();
        await expect(alertOf(page)).toHaveCount(0);
        await expect(dialog).toBeVisible();
        await expectFocusBehind(page, dialog);
    });

    test('뒤에 모달이 없어도(탐색 조회 실패) 확인에 포커스, 닫으면 눌렀던 카드로 포커스가 돌아간다', async ({ page }) => {
        await X.openList(page, { rows: X.BASE, extra: { errors: { [`GET ${X.previewPath(X.REACT)}`]: { status: 404, body: { statusCode: 404 } } } } });
        const opener = X.opener(page, X.REACT);
        await opener.click();
        const alert = alertOf(page);
        await expect(alert).toBeVisible({ timeout: 10_000 });
        await expect(alert).toContainText('조회 실패');
        await expect(X.button(alert, '확인')).toBeFocused();
        await page.keyboard.press('Escape');
        await expect(alert).toHaveCount(0);
        await expect(opener).toBeFocused();
        await page.waitForTimeout(500);
        await expect(opener).toBeFocused({ timeout: 100 });
    });
});

test.describe('5. Esc·배경막·확인 모두 onConfirm을 한 번 부르고 닫는다', () => {
    /** 세션 만료 안내(확인하면 /login으로 이동)를 참여 모달 위에 띄운다 */
    async function expired(page: Page) {
        const logins: string[] = [];
        page.on('request', (r) => {
            if (r.isNavigationRequest() && new URL(r.url()).pathname === '/login') logins.push(r.url());
        });
        const dialog = await openJoin(page, {});
        await dialog.getByLabel('스터디 비밀번호 입력').fill(PASSWORD);
        await expect(X.button(dialog, X.JOIN)).toBeEnabled({ timeout: 10_000 });
        await X.signedOut();
        await X.button(dialog, X.JOIN).click();
        const alert = page.getByRole('alertdialog', { name: '로그인 세션이 만료되었어요', exact: true });
        await expect(alert).toBeVisible({ timeout: 10_000 });
        return { alert, logins };
    }
    const closers: [string, (page: Page, alert: Locator) => Promise<void>][] = [
        ['Esc', (page) => page.keyboard.press('Escape')],
        ['배경막 클릭', (_page, alert) => alert.locator('xpath=..').click({ position: { x: 4, y: 4 } })],
        ['확인 클릭', (_page, alert) => X.button(alert, '확인').click()],
    ];
    for (const [name, close] of closers) {
        test(`세션 만료 안내: ${name}으로 /login 이동이 한 번`, async ({ page }) => {
            const { alert, logins } = await expired(page);
            await close(page, alert);
            await expect(page).toHaveURL(/\/login(\?.*)?$/, { timeout: 10_000 });
            await page.waitForTimeout(1_000);
            expect(logins, '/login 문서 요청 횟수').toHaveLength(1);
        });
    }

    for (const [name, close] of closers) {
        test(`일반 안내: ${name}으로 안내창만 닫히고 참여 모달은 남는다`, async ({ page }) => {
            const { dialog, alert } = await openAlert(page, failWith(403, '비밀번호가 다릅니다. (테스트)'));
            await close(page, alert);
            await expect(alertOf(page)).toHaveCount(0);
            await expect(dialog, '참여 모달은 열린 채').toBeVisible();
            await expectFocusBehind(page, dialog);
            await expect(page.getByRole('alertdialog').filter({ visible: true }), '다시 뜨지 않음').toHaveCount(0);
            expect(await joins(), '참여 요청 한 번').toHaveLength(1);
        });
    }
});

test.describe('6. 기존 호출부는 그대로다', () => {
    test('참여 막힘(429) 안내: 역할·제목·문구·확인, 다시 시도하면 다시 뜬다', async ({ page }) => {
        const { dialog, alert } = await openAlert(page, failWith(429, '비밀번호를 여러 번 틀렸습니다. 7분 뒤에 다시 시도해 주세요.'));
        await expect(alert).toHaveAttribute('aria-modal', 'true');
        await expect(alert).toHaveAccessibleName('잠시 후 다시 시도해 주세요');
        await expect(alert).toHaveAccessibleDescription('비밀번호를 여러 번 틀렸습니다. 7분 뒤에 다시 시도해 주세요.');
        await X.button(alert, '확인').click();
        await expect(alertOf(page)).toHaveCount(0);
        await patchFakes({ errors: { [JOIN_KEY]: null } });
        await X.button(dialog, X.JOIN).click();
        await expect(page).toHaveURL(`${BROWSER_URL}/study/${SECRET.id}`, { timeout: 15_000 });
        void resetFakes;
    });
});
