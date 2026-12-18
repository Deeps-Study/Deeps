// 이슈 #192(개편 3차 3-10) "탐색에 공개" 스위치(만들기 모달·설정 탭, 완료 조건 19~23, 25~27 일부) 인수 테스트(구현 전에 완료 조건만 보고 씀)
//
// 근거: 이슈 #192 완료 조건 19~23·27, 결정 댓글(스위치 색 꺼짐 #64748B·켜짐 #059669), docs/stage3-10-design.md 7절,
// 백엔드 규칙 deeps-server#64(support/explore-shape.mjs). 공용 데이터와 도우미는 support/explore.ts다.
//
// QA가 정한 해석(팀장 확인 필요):
// 1. 스위치는 이름이 정확히 "탐색에 공개"인 role="switch"이고 켜짐은 aria-checked로 본다. "누를 수 없음"은 disabled와 aria-disabled 둘 다 된다.
// 2. 조건 19 "처음에는 꺼져 있다"는 켜 둔 채 취소하고 다시 연 모달에도 적용한다.
// 3. 스위치 색은 바탕이 칠해진 트랙(스위치 자신 또는 그 안의 폭 30px 이상 요소)의 색이다. 마우스를 올리지 않은 상태로 본다.
// 4. 조건 21 "저장된 값은 그대로"는 실패한 뒤 새로고침하면 전의 값이 보이는 것이다. 실패 직후 고른 값을 남길지는 정하지 않는다.
// 5. 조건 20·22는 2026-12-17 PM 화면 확인 뒤 바뀌었다: 비밀번호가 있어도 공개할 수 있고, 안내는 스위치가 꺼져 있어도 보인다.
import type { Locator, Page } from '@playwright/test';
import { test, expect } from './support/browser';
import { contrastRatio, hexColor, sameColor } from './support/color';
import { BROWSER_URL } from './support/env';
import * as X from './support/explore';
import { resetFakes, type FakeState } from './support/fakes';
import {
    CALENDAR_TODAY,
    fillCreateForm,
    homeHeading,
    openCreateDialog,
    passwordInput,
    studyPageResponses,
    submitButton,
    tagInput,
    titleInput,
} from './support/home';
import { S, STUDY_PATH, anyShown, openStudy, sectionOf, studyFakes, type StudyStatus } from './support/study';

const NAME = '탐색에 공개';
const HELP = '켜면 로그인한 누구나 탐색에서 이 스터디의 제목·설명·태그·기간·인원을 보고 참여할 수 있어요.';
const NOTE = '비밀번호가 있는 스터디는 비밀번호를 아는 사람만 참여할 수 있어요.';
/** 2026-12-17에 없앤 문구 */
const OLD_NOTE = '비밀번호가 있는 스터디는 탐색에 공개할 수 없어요.';
const REFUSED = '공개 값을 바꾸지 못했어요. (테스트)';
const SAVED = '변경사항을 저장했어요.';
const OFF = '#64748B';
const ON = '#059669';

const switchIn = (scope: Locator) => scope.getByRole('switch', { name: NAME, exact: true });
const expectOn = (s: Locator, on: boolean, what = '') => expect(s, what).toHaveAttribute('aria-checked', String(on));

/** 트랙 색과, 그 바깥 바탕·손잡이와의 대비 */
async function expectTrack(s: Locator, hex: string, name: string) {
    await s.page().mouse.move(0, 0);
    const look = await s.evaluate(async (el) => {
        await new Promise((r) => requestAnimationFrame(() => r(undefined)));
        await Promise.all(el.getAnimations({ subtree: true }).map((a) => a.finished.catch(() => undefined)));
        const painted = (e: Element) => !/rgba\(.*, 0\)|transparent/.test(getComputedStyle(e).backgroundColor);
        const track = [el, ...Array.from(el.querySelectorAll('*'))].find((e) => painted(e) && e.getBoundingClientRect().width >= 30);
        if (!track) return null;
        const knob = Array.from(track.querySelectorAll('*')).find(painted);
        let around: Element | null = track.parentElement;
        while (around && !painted(around)) around = around.parentElement;
        return {
            track: getComputedStyle(track).backgroundColor,
            knob: knob ? getComputedStyle(knob).backgroundColor : null,
            around: around ? getComputedStyle(around).backgroundColor : 'rgb(255, 255, 255)',
        };
    });
    if (!look) throw new Error(`${name}: 칠해진 트랙이 없음`);
    expect(sameColor(look.track, hexColor(hex)), `${name} 트랙 ${look.track}`).toBe(true);
    expect(contrastRatio(look.track, look.around), `${name}: 바탕과 대비`).toBeGreaterThanOrEqual(3);
    if (look.knob) expect(contrastRatio(look.track, look.knob), `${name}: 손잡이와 대비`).toBeGreaterThanOrEqual(3);
}

// ═════════════════════════════════════════════════════════════
// 만들기 모달
// ═════════════════════════════════════════════════════════════
const CREATED = { ...X.previewOf(X.row(50, { title: '새로 만든 스터디 (테스트)' })), id: 'created-1' };

async function openCreate(page: Page, { extra = {} as Partial<FakeState>, width = 1280 } = {}) {
    await resetFakes(X.exploreFakes([], { responses: studyPageResponses(CREATED, true), ...extra }));
    await page.clock.setFixedTime(CALENDAR_TODAY);
    await page.setViewportSize({ width, height: 900 });
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await X.signIn(page);
    await page.goto('/');
    await expect(homeHeading(page)).toBeVisible({ timeout: 15_000 });
    await page.waitForLoadState('networkidle');
    return openCreateDialog(page);
}
const fill = (page: Page, dialog: Locator) =>
    fillCreateForm(page, dialog, { title: CREATED.title, start: 16, end: 22, tags: ['cs'] });
/** 만들고 보낸 본문을 돌려준다 */
async function create(page: Page, dialog: Locator) {
    await submitButton(dialog).click();
    await expect(page).toHaveURL(`${BROWSER_URL}/study/${CREATED.id}`, { timeout: 15_000 });
    const posts = await X.callsTo('POST', '/studies');
    expect(posts).toHaveLength(1);
    return posts[0].body as Record<string, unknown>;
}

test.describe('19. 만들기 모달의 스위치', () => {
    test('처음에는 꺼져 있고 설명이 연결돼 있으며, 누르기·글 누르기·Space·Enter로 바뀐다', async ({ page }) => {
        const dialog = await openCreate(page);
        const s = switchIn(dialog);
        await expect(s).toHaveCount(1);
        await expectOn(s, false, '처음');
        await expect(s).toBeEnabled();
        await expect(s).toHaveAccessibleDescription(HELP);
        await expect(X.text(dialog, HELP)).toBeVisible();
        await expect(X.text(dialog, NOTE)).toHaveCount(0);
        await s.click();
        await expectOn(s, true, '누르기');
        await X.text(dialog, NAME).click();
        await expectOn(s, false, '글 누르기');
        await s.focus();
        await page.keyboard.press('Space');
        await expectOn(s, true, 'Space');
        await page.keyboard.press('Enter');
        await expectOn(s, false, 'Enter');
        expect(await X.callsTo('POST', '/studies'), 'Enter가 폼을 보내지 않음').toHaveLength(0);
    });

    test('다 채운 폼에서도 스위치의 Enter는 만들기를 보내지 않는다. 켜고 만들면 exploreVisible: true다', async ({ page }) => {
        const dialog = await openCreate(page);
        await fill(page, dialog);
        await switchIn(dialog).focus();
        await page.keyboard.press('Enter');
        await expectOn(switchIn(dialog), true);
        await page.waitForTimeout(500);
        expect(await X.callsTo('POST', '/studies')).toHaveLength(0);
        expect((await create(page, dialog)).exploreVisible).toBe(true);
    });

    for (const toggled of [false, true]) {
        test(`${toggled ? '켰다가 끄고' : '건드리지 않고'} 만들면 필드를 보내지 않는다`, async ({ page }) => {
            const dialog = await openCreate(page);
            await fill(page, dialog);
            if (toggled) {
                await switchIn(dialog).click();
                await expectOn(switchIn(dialog), true);
                await switchIn(dialog).click();
            }
            await expectOn(switchIn(dialog), false);
            expect(Object.keys(await create(page, dialog))).not.toContain('exploreVisible');
        });
    }

    test('켜 둔 채 취소하고 다시 열면 꺼져 있다', async ({ page }) => {
        const dialog = await openCreate(page);
        await switchIn(dialog).click();
        await expectOn(switchIn(dialog), true);
        await X.button(dialog, '취소').click();
        await expect(dialog).toHaveCount(0);
        await expectOn(switchIn(await openCreateDialog(page)), false);
    });

    test('Tab 차례: 태그 → 탐색에 공개 → 취소', async ({ page }) => {
        const dialog = await openCreate(page);
        await tagInput(dialog).focus();
        await page.keyboard.press('Tab');
        await expect(switchIn(dialog)).toBeFocused();
        await page.keyboard.press('Tab');
        await expect(X.button(dialog, '취소')).toBeFocused();
    });
});

test.describe('20. 만들기 모달: 비밀번호와 스위치', () => {
    test('비밀번호를 넣어도 켜진 채이고 켜고 끌 수 있으며, 안내가 보이고 설명으로 읽힌다. 지우면 안내만 없어진다', async ({ page }) => {
        const dialog = await openCreate(page);
        const s = switchIn(dialog);
        await s.click();
        await expectOn(s, true);
        await passwordInput(dialog).fill('test-pass-1');
        await expect(X.text(dialog, NOTE)).toBeVisible();
        await X.expectContrast(X.text(dialog, NOTE), '비밀번호 안내');
        await expect(dialog.getByText(OLD_NOTE)).toHaveCount(0);
        await expect(s).toHaveAccessibleDescription(`${HELP} ${NOTE}`);
        await expectOn(s, true, '비밀번호를 넣음');
        await expect(s).toBeEnabled();
        await expect(s, '흐리지 않음').toHaveCSS('opacity', '1');
        await s.click();
        await expectOn(s, false, '누르기');
        await expect(X.text(dialog, NOTE), '꺼져 있어도 안내가 보임').toBeVisible();
        await X.text(dialog, NAME).click();
        await expectOn(s, true, '글 누르기');
        await s.focus();
        await page.keyboard.press('Space');
        await expectOn(s, false, 'Space');
        await page.keyboard.press('Enter');
        await expectOn(s, true, 'Enter');
        await passwordInput(dialog).fill('');
        await expect(X.text(dialog, NOTE)).toHaveCount(0);
        await expect(s).toHaveAccessibleDescription(HELP);
        await expectOn(s, true, '비밀번호를 지움');
    });

    for (const [name, steps] of [
        ['켠 뒤 비밀번호를 넣고', ['switch', 'password']],
        ['비밀번호를 넣은 뒤 켜고', ['password', 'switch']],
    ] as const) {
        test(`${name} 만들면 비밀번호와 공개를 함께 보낸다`, async ({ page }) => {
            const dialog = await openCreate(page);
            await fill(page, dialog);
            for (const step of steps) {
                if (step === 'switch') await switchIn(dialog).click();
                else await passwordInput(dialog).fill('test-pass-1');
            }
            await expectOn(switchIn(dialog), true);
            expect(await create(page, dialog)).toMatchObject({ password: 'test-pass-1', exploreVisible: true });
        });
    }

    test('켜지 않고 비밀번호만 넣으면 공개를 보내지 않는다', async ({ page }) => {
        const dialog = await openCreate(page);
        await fill(page, dialog);
        await passwordInput(dialog).fill('test-pass-1');
        await expectOn(switchIn(dialog), false, '저절로 켜지지 않음');
        const body = await create(page, dialog);
        expect(body.password).toBe('test-pass-1');
        expect(Object.keys(body)).not.toContain('exploreVisible');
    });

    test('공백만 넣은 비밀번호는 없는 것으로 본다', async ({ page }) => {
        const dialog = await openCreate(page);
        await fill(page, dialog);
        await switchIn(dialog).click();
        await passwordInput(dialog).fill('   ');
        await expectOn(switchIn(dialog), true);
        await expect(switchIn(dialog)).toBeEnabled();
        await expect(X.text(dialog, NOTE)).toHaveCount(0);
        const body = await create(page, dialog);
        expect(body.exploreVisible).toBe(true);
        expect(String(body.password ?? '').trim()).toBe('');
    });
});

// ═════════════════════════════════════════════════════════════
// 설정 탭
// ═════════════════════════════════════════════════════════════
interface Settings {
    visible?: boolean;
    hasPassword?: boolean;
    status?: StudyStatus;
    extra?: Partial<FakeState>;
}
const infoCard = (page: Page) => sectionOf(page, '설정', '변경사항 저장');
const save = (page: Page) => X.button(infoCard(page), '변경사항 저장');
const settingTitle = (page: Page) => infoCard(page).getByRole('textbox', { name: /스터디 제목/ });
const patches = async () => (await X.callsTo('PATCH', `/studies/${S}`)).map((c) => c.body);

async function openSettings(page: Page, { visible = false, hasPassword = false, status = 'IN_PROGRESS', extra = {} }: Settings = {}) {
    const base = studyFakes({ isHost: true, status, description: '설정 시험용 설명 (테스트)' });
    const detail = { ...(base.responses?.[`/studies/${S}`] as object), hasPassword, ...(visible ? { exploreVisible: true } : {}) };
    await resetFakes({ ...base, explore: true, ...extra, responses: { ...base.responses, [`/studies/${S}`]: detail } });
    await openStudy(page, `?tab=${encodeURIComponent('설정')}`);
    await expect(infoCard(page)).toBeVisible();
    await X.waitHydrated(settingTitle(page));
}
const expectSaved = (page: Page) =>
    expect.poll(() => anyShown(page.getByText(SAVED, { exact: true })), { message: '저장 Toast', timeout: 10_000 }).toBe(true);

test.describe('21. 설정 탭의 스위치', () => {
    for (const visible of [false, true]) {
        test(`저장된 값(${visible ? '켜짐' : '꺼짐'})으로 보이고, 바꿔 저장하면 exploreVisible만 보낸다`, async ({ page }) => {
            await openSettings(page, { visible });
            const s = switchIn(infoCard(page));
            await expectOn(s, visible, '저장된 값');
            await expect(s).toHaveAccessibleDescription(HELP);
            await expect(save(page), '바꾸기 전').toBeDisabled();
            await s.click();
            await expectOn(s, !visible);
            await save(page).click();
            await expectSaved(page);
            expect(await patches()).toEqual([{ exploreVisible: !visible }]);
            await expect(save(page), '저장한 뒤').toBeDisabled();
            await page.reload();
            await expectOn(s, !visible, '새로고침');
        });
    }

    test('되돌리면 저장할 것이 없고, 다른 칸만 바꾸면 exploreVisible을 보내지 않는다', async ({ page }) => {
        await openSettings(page, { visible: true });
        const s = switchIn(infoCard(page));
        await s.click();
        await expect(save(page)).toBeEnabled();
        await s.click();
        await expect(save(page)).toBeDisabled();
        await settingTitle(page).fill('바뀐 제목 (테스트)');
        await save(page).click();
        await expectSaved(page);
        expect(await patches()).toEqual([{ title: '바뀐 제목 (테스트)' }]);
    });

    test('다른 칸과 함께 바꾸면 함께 보낸다', async ({ page }) => {
        await openSettings(page);
        await switchIn(infoCard(page)).click();
        await settingTitle(page).fill('함께 바꾼 제목 (테스트)');
        await save(page).click();
        await expectSaved(page);
        expect(await patches()).toEqual([{ title: '함께 바꾼 제목 (테스트)', exploreVisible: true }]);
    });

    test('실패하면 백엔드 message가 보이고 저장된 값은 그대로다', async ({ page }) => {
        await openSettings(page, {
            extra: { errors: { [`PATCH /studies/${S}`]: { status: 400, body: { statusCode: 400, message: REFUSED, error: 'Bad Request' } } } },
        });
        await switchIn(infoCard(page)).click();
        await save(page).click();
        await expect(infoCard(page).getByRole('alert').filter({ hasText: REFUSED })).toBeVisible({ timeout: 10_000 });
        await expect(page.getByText(SAVED, { exact: true })).toHaveCount(0);
        await page.reload();
        await expectOn(switchIn(infoCard(page)), false, '저장된 값');
    });
});

test.describe('22. 설정 탭: 비밀번호가 있을 때와 끝난 스터디', () => {
    for (const visible of [false, true]) {
        test(`비밀번호가 있어도 저장된 값(${visible ? '켜짐' : '꺼짐'})으로 보이고 바꿔 저장된다. 안내가 보이고 설명으로 읽힌다`, async ({ page }) => {
            await openSettings(page, { hasPassword: true, visible });
            const s = switchIn(infoCard(page));
            await expectOn(s, visible, '저장된 값');
            await expect(s).toBeEnabled();
            await expect(s, '흐리지 않음').toHaveCSS('opacity', '1');
            await expect(X.text(infoCard(page), NOTE)).toBeVisible();
            await X.expectContrast(X.text(infoCard(page), NOTE), '비밀번호 안내');
            await expect(infoCard(page).getByText(OLD_NOTE)).toHaveCount(0);
            await expect(s).toHaveAccessibleDescription(`${HELP} ${NOTE}`);
            await expect(save(page), '바꾸기 전').toBeDisabled();
            await s.click();
            await expectOn(s, !visible);
            await save(page).click();
            await expectSaved(page);
            expect(await patches()).toEqual([{ exploreVisible: !visible }]);
            await page.reload();
            await expectOn(s, !visible, '새로고침');
            await expect(X.text(infoCard(page), NOTE)).toBeVisible();
        });
    }

    test('비밀번호가 있고 공개된 스터디에서 다른 칸만 바꾸면 공개 값을 보내지 않고 그대로다', async ({ page }) => {
        await openSettings(page, { hasPassword: true, visible: true });
        await settingTitle(page).fill('바뀐 제목 (테스트)');
        await save(page).click();
        await expectSaved(page);
        expect(await patches()).toEqual([{ title: '바뀐 제목 (테스트)' }]);
        await page.reload();
        await expectOn(switchIn(infoCard(page)), true, '새로고침');
    });

    test('끝난 스터디는 저장된 값이 보이지만 바꿀 수 없다', async ({ page }) => {
        await openSettings(page, { visible: true, status: 'ENDED' });
        const s = switchIn(infoCard(page));
        await expectOn(s, true);
        await expect(s).toBeDisabled();
        await s.click({ force: true });
        await expectOn(s, true, '눌러도');
        await expect(save(page)).toBeDisabled();
    });
});

// ═════════════════════════════════════════════════════════════
// 새 백엔드가 없을 때, 폭·대비
// ═════════════════════════════════════════════════════════════
test.describe('23. 새 백엔드가 없으면 스위치가 없고 지금처럼 동작한다', () => {
    for (const [name, extra] of [
        ['내 정보에 신호가 없음', { explore: false }],
        ['상세에만 값이 있음', { exploreOmit: ['me'] }],
        ['신호가 true가 아님', { explore: false, user: { ...X.USER, exploreSupported: 'true' } }],
    ] as [string, Partial<FakeState>][]) {
        test(`만들기 모달: ${name}`, async ({ page }) => {
            const dialog = await openCreate(page, { extra });
            await fill(page, dialog);
            await expect(dialog.getByRole('switch')).toHaveCount(0);
            await expect(dialog.getByText(NAME)).toHaveCount(0);
            expect(Object.keys(await create(page, dialog))).not.toContain('exploreVisible');
        });
    }

    for (const [name, extra] of [
        ['옛 백엔드', { explore: false }],
        ['내 정보에만 신호가 있음', { exploreOmit: ['detail'] }],
    ] as [string, Partial<FakeState>][]) {
        test(`설정 탭: 상세에 값이 없음(${name})`, async ({ page }) => {
            await openSettings(page, { extra });
            await expect(infoCard(page).getByRole('switch')).toHaveCount(0);
            await expect(infoCard(page).getByText(NAME)).toHaveCount(0);
            await settingTitle(page).fill('바뀐 제목 (테스트)');
            await save(page).click();
            await expectSaved(page);
            expect(await patches()).toEqual([{ title: '바뀐 제목 (테스트)' }]);
        });
    }
});

test.describe('25·27. 스위치의 색·대비·포커스·폭', () => {
    test('만들기: 꺼짐 #64748B, 켜짐 #059669, 글자 4.5 이상, 포커스 윤곽선 3 이상', async ({ page }) => {
        const dialog = await openCreate(page);
        const s = switchIn(dialog);
        await expectTrack(s, OFF, '꺼짐');
        await X.expectContrast(X.text(dialog, NAME), '이름');
        await X.expectContrast(X.text(dialog, HELP), '설명');
        await X.expectRing(s, '스위치');
        await s.click();
        await expectTrack(s, ON, '켜짐');
    });

    test('설정: 꺼짐 #64748B, 켜짐 #059669', async ({ page }) => {
        await openSettings(page);
        const s = switchIn(infoCard(page));
        await expectTrack(s, OFF, '꺼짐');
        await X.expectContrast(X.text(infoCard(page), HELP), '설명');
        await X.expectRing(s, '스위치');
        await s.click();
        await expectTrack(s, ON, '켜짐');
    });

    for (const width of [320, 1024]) {
        test(`${width}px: 만들기 모달과 설정 카드가 가로로 넘치지 않는다`, async ({ page }) => {
            const dialog = await openCreate(page, { width });
            await titleInput(dialog).fill('폭 시험 (테스트)');
            await passwordInput(dialog).fill('test-pass-1');
            await expect(X.text(dialog, NOTE)).toBeVisible();
            await X.expectFits(dialog, '만들기 모달');
            await openSettings(page, { hasPassword: true });
            await page.setViewportSize({ width, height: 900 });
            await expect(X.text(infoCard(page), NOTE)).toBeVisible();
            await X.expectFits(infoCard(page), '설정 카드');
            expect(new URL(page.url()).pathname).toBe(STUDY_PATH);
        });
    }
});
