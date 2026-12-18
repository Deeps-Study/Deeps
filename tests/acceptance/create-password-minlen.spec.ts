// 이슈 #198: 스터디 만들기 모달 비밀번호 4자 이상 안내와 입력 검사 인수 테스트(구현 전에 완료 조건만 보고 씀)
//
// 근거: 이슈 #198 완료 조건 1~5. 백엔드(deeps-server#67)가 새 비밀번호를 4자 이상으로 받는다.
//
// QA가 정한 해석(팀장 확인 필요):
// 1. 문구는 초안이다: 안내 "4자 이상", 오류 "비밀번호는 4자 이상이어야 해요." 문구가 바뀌면 아래 상수만 고친다.
// 2. 안내는 비밀번호 칸의 접근 가능한 설명(aria-describedby)에 "4자 이상"이 든 것으로 본다. 보이는 글자도 있어야 한다.
// 3. "칸 아래"는 오류 글의 위쪽이 칸의 아래쪽 이상이고 가로로 칸과 겹치는 것이다. 오류가 칸의 설명으로 읽히는지는 정하지 않는다.
// 4. 글자 수는 앞뒤 공백을 뺀 길이다(공백만이면 비어 있는 것). 가운데·앞뒤 공백이 섞인 경우는 정하지 않아 시험하지 않는다.
// 5. "글자를 고치면 사라진다"는 4자 이상으로 고치거나 지웠을 때 사라지는 것으로 본다. 여전히 1~3자인 수정은 정하지 않는다.
// 6. 다른 입력 오류(최대 인원)는 포커스를 옮기지 않고 칸 아래 글로만 알린다. 이 이슈는 완료 조건대로 칸으로 포커스를 옮긴다.
import type { Locator, Page } from '@playwright/test';
import { test, expect } from './support/browser';
import { BROWSER_URL } from './support/env';
import * as X from './support/explore';
import { resetFakes } from './support/fakes';
import {
    CALENDAR_TODAY,
    DEFAULT_DESCRIPTION,
    descriptionInput,
    fillCreateForm,
    homeHeading,
    membersInput,
    openCreateDialog,
    passwordInput,
    periodField,
    fieldText,
    studyPageResponses,
    submitButton,
    tagInput,
    titleInput,
} from './support/home';

const HINT = '4자 이상';
const ERROR = '비밀번호는 4자 이상이어야 해요.';
const TITLE = '비밀번호 길이 시험 (테스트)';

const CREATED = { ...X.previewOf(X.row(60, { title: TITLE })), id: 'created-1' };

async function openCreate(page: Page, width = 1280) {
    await resetFakes(X.exploreFakes([], { responses: studyPageResponses(CREATED, true) }));
    await page.clock.setFixedTime(CALENDAR_TODAY);
    await page.setViewportSize({ width, height: 900 });
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await X.signIn(page);
    await page.goto('/');
    await expect(homeHeading(page)).toBeVisible({ timeout: 15_000 });
    await page.waitForLoadState('networkidle');
    return openCreateDialog(page);
}

const fill = (page: Page, dialog: Locator, password?: string, members?: string) =>
    fillCreateForm(page, dialog, { title: TITLE, start: 16, end: 22, tags: ['cs'], password, members });

const posts = () => X.callsTo('POST', '/studies');

/** 오류 글이 비밀번호 칸 아래(가로로 겹침)에 있는지 */
async function expectBelow(error: Locator, input: Locator) {
    const [e, i] = await Promise.all([error.boundingBox(), input.boundingBox()]);
    if (!e || !i) throw new Error('위치를 읽지 못함');
    expect(e.y, '오류 글은 칸 아래').toBeGreaterThanOrEqual(i.y + i.height - 1);
    expect(e.x < i.x + i.width && e.x + e.width > i.x, '오류 글은 칸과 가로로 겹침').toBe(true);
}

test.describe('1. 안내', () => {
    test('비밀번호 칸 근처에 "4자 이상"이 보이고 칸 설명으로 읽힌다', async ({ page }) => {
        const dialog = await openCreate(page);
        const input = passwordInput(dialog);
        await expect(input).toHaveCount(1);
        await expect(dialog.getByText(HINT).filter({ visible: true }).first()).toBeVisible();
        await expect(input).toHaveAccessibleDescription(new RegExp(HINT));
        await expect(input, '아직 오류 없음').not.toHaveAttribute('aria-invalid', 'true');
        await expect(X.text(dialog, ERROR), '아직 오류 없음').toHaveCount(0);
    });
});

test.describe('2. 1~3자는 보내지 않고 칸 아래에 알린 뒤 포커스를 옮긴다', () => {
    for (const short of ['a', 'ab', 'abc', '가나다']) {
        test(`${short.length}자("${short}")로 만들기를 누르면 요청이 가지 않고 오류가 칸 아래에 보이며 칸에 포커스가 간다`, async ({ page }) => {
            const dialog = await openCreate(page);
            await fill(page, dialog, short);
            await titleInput(dialog).focus();
            await submitButton(dialog).click();
            const error = X.text(dialog, ERROR);
            await expect(error).toBeVisible();
            await expectBelow(error, passwordInput(dialog));
            await expect(passwordInput(dialog)).toBeFocused();
            await page.waitForTimeout(500);
            expect(await posts(), '요청 없음').toHaveLength(0);
            await expect(dialog, '모달은 그대로').toBeVisible();
            expect(new URL(page.url()).pathname).toBe('/');
        });
    }

    test('입력한 다른 값(제목·설명·기간·인원·태그·비밀번호)은 유지된다', async ({ page }) => {
        const dialog = await openCreate(page);
        await fill(page, dialog, 'abc', '5');
        await submitButton(dialog).click();
        await expect(X.text(dialog, ERROR)).toBeVisible();
        await expect(titleInput(dialog)).toHaveValue(TITLE);
        await expect(descriptionInput(dialog)).toHaveValue(DEFAULT_DESCRIPTION);
        await expect(membersInput(dialog)).toHaveValue('5');
        await expect(passwordInput(dialog)).toHaveValue('abc');
        await expect.poll(() => fieldText(periodField(dialog))).toContain('2030.03.16 ~ 2030.03.22');
        await expect(dialog.getByText('# cs', { exact: true }).first()).toBeVisible();
        await expect(submitButton(dialog), '다시 누를 수 있음').toBeEnabled();
    });

    test('다시 눌러도 요청은 가지 않고 포커스는 칸으로 돌아온다', async ({ page }) => {
        const dialog = await openCreate(page);
        await fill(page, dialog, 'ab');
        await submitButton(dialog).click();
        await expect(passwordInput(dialog)).toBeFocused();
        await tagInput(dialog).focus();
        await submitButton(dialog).click();
        await expect(X.text(dialog, ERROR)).toBeVisible();
        await expect(passwordInput(dialog)).toBeFocused();
        expect(await posts()).toHaveLength(0);
    });
});

test.describe('3. 4자 이상과 비움은 지금처럼 만들어진다', () => {
    for (const ok of ['abcd', 'test-pass-1', '가나다라']) {
        test(`${ok.length}자("${ok}")이면 만들어지고 비밀번호가 그대로 간다, 오류 없음`, async ({ page }) => {
            const dialog = await openCreate(page);
            await fill(page, dialog, ok);
            await submitButton(dialog).click();
            await expect(page).toHaveURL(`${BROWSER_URL}/study/${CREATED.id}`, { timeout: 15_000 });
            const sent = await posts();
            expect(sent).toHaveLength(1);
            expect(sent[0].body).toMatchObject({ title: TITLE, password: ok });
        });
    }

    for (const empty of [undefined, '', '   ']) {
        test(`비워 두면(${empty === undefined ? '건드리지 않음' : `"${empty}"`}) 비밀번호 없이 만들어지고 오류가 없다`, async ({ page }) => {
            const dialog = await openCreate(page);
            await fill(page, dialog, empty);
            await submitButton(dialog).click();
            await expect(page).toHaveURL(`${BROWSER_URL}/study/${CREATED.id}`, { timeout: 15_000 });
            const sent = await posts();
            expect(sent).toHaveLength(1);
            expect(String((sent[0].body as Record<string, unknown>).password ?? '').trim()).toBe('');
        });
    }
});

test.describe('4. 글자를 고치면 오류가 사라진다', () => {
    test('4자 이상으로 고치면 사라지고, 그대로 만들면 만들어진다', async ({ page }) => {
        const dialog = await openCreate(page);
        await fill(page, dialog, 'abc');
        await submitButton(dialog).click();
        await expect(X.text(dialog, ERROR)).toBeVisible();
        await passwordInput(dialog).fill('abcd');
        await expect(X.text(dialog, ERROR)).toHaveCount(0);
        await expect(passwordInput(dialog)).not.toHaveAttribute('aria-invalid', 'true');
        await submitButton(dialog).click();
        await expect(page).toHaveURL(`${BROWSER_URL}/study/${CREATED.id}`, { timeout: 15_000 });
        expect((await posts())[0].body).toMatchObject({ password: 'abcd' });
    });

    test('지워서 비우면 사라지고, 그대로 만들면 비밀번호 없이 만들어진다', async ({ page }) => {
        const dialog = await openCreate(page);
        await fill(page, dialog, 'ab');
        await submitButton(dialog).click();
        await expect(X.text(dialog, ERROR)).toBeVisible();
        await passwordInput(dialog).fill('');
        await expect(X.text(dialog, ERROR)).toHaveCount(0);
        await submitButton(dialog).click();
        await expect(page).toHaveURL(`${BROWSER_URL}/study/${CREATED.id}`, { timeout: 15_000 });
        const body = (await posts())[0].body as Record<string, unknown>;
        expect(String(body.password ?? '').trim()).toBe('');
    });

    test('오류가 사라진 뒤에도 안내 "4자 이상"은 남는다', async ({ page }) => {
        const dialog = await openCreate(page);
        await fill(page, dialog, 'ab');
        await submitButton(dialog).click();
        await expect(X.text(dialog, ERROR)).toBeVisible();
        await passwordInput(dialog).fill('abcd');
        await expect(X.text(dialog, ERROR)).toHaveCount(0);
        await expect(passwordInput(dialog)).toHaveAccessibleDescription(new RegExp(HINT));
    });
});

test.describe('5. 320px', () => {
    test('안내와 오류가 넘치지 않고 화면 안에 보인다', async ({ page }) => {
        const dialog = await openCreate(page, 320);
        await expect(dialog.getByText(HINT).filter({ visible: true }).first()).toBeVisible();
        await X.expectFits(dialog, '안내만 있을 때 만들기 모달');
        await fill(page, dialog, 'ab');
        await submitButton(dialog).click();
        const error = X.text(dialog, ERROR);
        await expect(error).toBeVisible();
        await expect(passwordInput(dialog)).toBeFocused();
        await X.expectFits(dialog, '오류가 있을 때 만들기 모달');
        const box = await error.boundingBox();
        if (!box) throw new Error('오류 글 위치를 읽지 못함');
        expect(box.x, '왼쪽 안').toBeGreaterThanOrEqual(0);
        expect(box.x + box.width, '오른쪽 안').toBeLessThanOrEqual(320);
        const doc = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
        expect(doc, '문서 가로 넘침').toBeLessThanOrEqual(0);
    });
});
