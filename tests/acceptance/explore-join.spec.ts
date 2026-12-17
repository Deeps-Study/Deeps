// 이슈 #192(개편 3차 3-10) 탐색 카드에서 여는 모달과 참여(완료 조건 13~18, 25·26·28 일부) 인수 테스트(구현 전에 완료 조건만 보고 씀)
//
// 근거: 이슈 #192 완료 조건과 동작표, docs/stage3-10-design.md 5-3·5-4. 공용 데이터와 도우미는 support/explore.ts다.
//
// QA가 정한 해석(팀장 확인 필요):
// 1. 모달을 열 때 읽는 것은 GET /studies/:id/preview다. 다른 카드를 함께 눌러도 먼저 누른 하나만 열린다(디자인 5-3).
// 2. 조건 17은 브라우저가 GET /api/users/me를 기다리는 동안으로 본다. 이미 읽어 둔 내 정보를 써서 새로 읽지 않으면 바로 누를 수 있어도 된다.
//    "로그인"이 잠깐이라도 나타나면 실패다(모달 안의 버튼·링크를 계속 기록).
// 3. 조건 16의 "지금 참여 모달의 알림과 같다"는 같은 오류에서 초대 링크 모달과 알림 창의 글이 똑같은 것이다.
// 4. 참여 모달의 인원·비밀번호·모집 완료는 기존 테스트(home.spec.ts 9절)와 같은 이름으로 찾는다.
import type { Page } from '@playwright/test';
import { test, expect } from './support/browser';
import { BROWSER_URL } from './support/env';
import * as X from './support/explore';
import { patchFakes, resetFakes, type FakeState } from './support/fakes';
import { cardHeading, clickUntilVisible, homeHeading } from './support/home';
import { expectSessionExpiredOnTop } from './support/session-expired';

const { BASE, REACT, MINE, MINE_FILLED, FILLED, SECRET, LONG } = X;

const NOT_FOUND = '지금은 볼 수 없는 스터디예요.';
const PREVIEW_FAILED = '스터디 정보를 불러오지 못했어요. 잠시 후 다시 시도해 주세요.';
const studyUrl = (r: { id: string }) => `${BROWSER_URL}/study/${r.id}`;
const previews = (r: { id: string }) => X.callsTo('GET', X.previewPath(r));
const joins = (r: { id: string }) => X.callsTo('POST', X.joinPath(r));

/** 카드를 눌러 모달을 연다 */
async function openDialog(page: Page, r: typeof REACT) {
    await X.opener(page, r).click();
    const dialog = X.studyDialog(page, r);
    await expect(dialog).toBeVisible({ timeout: 10_000 });
    return dialog;
}
/** 초대 링크로 참여 모달을 연다 */
async function openInvite(page: Page, r: typeof REACT, extra: Partial<FakeState> = {}, width = 1280) {
    await resetFakes(X.exploreFakes(BASE.includes(r) ? BASE : [r], extra));
    await page.setViewportSize({ width, height: 900 });
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await X.signIn(page);
    await page.goto(`/?joinStudy=${r.id}`);
    const dialog = X.studyDialog(page, r);
    await expect(dialog).toBeVisible({ timeout: 20_000 });
    return dialog;
}

test.describe('13. 카드를 누르면 미리보기를 새로 읽고 모달을 연다', () => {
    test('참여 중이 아니면 참여 모달("스터디 입장하기")이다', async ({ page }) => {
        await X.openList(page);
        expect(await previews(REACT), '누르기 전에는 읽지 않음').toHaveLength(0);
        const dialog = await openDialog(page, REACT);
        await expect(X.button(dialog, X.JOIN)).toBeEnabled({ timeout: 10_000 });
        await expect(X.button(dialog, X.ENTER)).toHaveCount(0);
        for (const tag of REACT.tags) await expect(dialog.getByText(`# ${tag}`, { exact: true })).toBeVisible();
        await expect(dialog.getByLabel('스터디 비밀번호 입력')).toHaveCount(0);
        expect(await previews(REACT)).toHaveLength(1);
        expect(page.url(), '주소는 그대로').toBe(`${BROWSER_URL}/explore`);
    });

    test('비밀번호가 있으면 비밀번호 칸이 있는 참여 모달이고, 넣은 값으로 참여한다', async ({ page }) => {
        await X.openList(page, { rows: [...BASE, SECRET] });
        const dialog = await openDialog(page, SECRET);
        await expect(X.text(dialog, X.PRIVATE)).toBeVisible();
        const password = dialog.getByLabel('스터디 비밀번호 입력');
        await expect(password).toBeVisible();
        await expect(X.button(dialog, X.JOIN), '비밀번호를 넣기 전').toBeDisabled();
        await password.fill('test-join-pass');
        await X.button(dialog, X.JOIN).click();
        await expect(page).toHaveURL(studyUrl(SECRET), { timeout: 15_000 });
        expect((await joins(SECRET)).map((c) => c.body)).toEqual([{ password: 'test-join-pass' }]);
    });

    test('비밀번호가 있어도 참여 중이면 비밀번호 칸 없는 상세 모달이다', async ({ page }) => {
        const mine = { ...SECRET, isMember: true };
        await X.openList(page, { rows: [mine] });
        const dialog = await openDialog(page, mine);
        await expect(X.button(dialog, X.ENTER)).toBeVisible();
        await expect(dialog.getByLabel('스터디 비밀번호 입력')).toHaveCount(0);
    });

    for (const r of [MINE, MINE_FILLED]) {
        test(`참여 중이면 상세 모달("입장하기")이고 스터디로 간다: ${r.title}`, async ({ page }) => {
            await X.openList(page);
            const dialog = await openDialog(page, r);
            await expect(X.button(dialog, X.JOIN)).toHaveCount(0);
            await X.button(dialog, X.ENTER).click();
            await expect(page).toHaveURL(studyUrl(r), { timeout: 15_000 });
            expect(await joins(r), '참여 요청 없음').toHaveLength(0);
        });
    }

    test('카드 아무 곳이나 눌러도 열린다', async ({ page }) => {
        await X.openList(page);
        const box = await X.rect(X.cardOf(page, REACT));
        await page.mouse.click(box.x + box.width / 2, box.y + box.height - 12);
        await expect(X.studyDialog(page, REACT)).toBeVisible({ timeout: 10_000 });
    });

    test('읽는 동안 다시 누르거나 다른 카드를 눌러도 요청과 모달이 하나다', async ({ page }) => {
        await X.openList(page, { extra: { delays: { [`GET ${X.previewPath(REACT)}`]: 1_500 } } });
        const open = X.opener(page, REACT);
        await open.focus();
        await page.keyboard.press('Enter');
        await expect.poll(async () => (await previews(REACT)).length).toBe(1);
        await page.keyboard.press('Enter');
        await open.click({ force: true });
        await X.opener(page, FILLED).click({ force: true });
        await expect(X.studyDialog(page, REACT)).toBeVisible({ timeout: 10_000 });
        await page.waitForTimeout(1_000);
        await expect(X.anyDialog(page)).toHaveCount(1);
        expect(await previews(REACT)).toHaveLength(1);
        expect(await previews(FILLED), '다른 카드는 읽지 않음').toHaveLength(0);
    });
});

test.describe('14. 모달의 값은 새로 읽은 것이다', () => {
    test('그사이 정원이 찼으면 새 인원이 보이고 "모집 완료"를 누를 수 없다', async ({ page }) => {
        await X.openList(page);
        await patchFakes({ responses: { [X.previewPath(REACT)]: X.previewOf(REACT, { currentMemberCount: 8 }) } });
        const dialog = await openDialog(page, REACT);
        await expect(dialog).toContainText(/8\s*\/\s*8/);
        await expect(X.button(dialog, X.FULL)).toBeDisabled();
        await expect(X.button(dialog, X.JOIN)).toHaveCount(0);
        expect(await joins(REACT)).toHaveLength(0);
    });

    test('그사이 비밀번호가 걸렸으면 비밀번호 칸이 있고, 넣은 값으로 참여한다', async ({ page }) => {
        await X.openList(page);
        await patchFakes({ responses: { [X.previewPath(REACT)]: X.previewOf(REACT, { hasPassword: true }) } });
        const dialog = await openDialog(page, REACT);
        await dialog.getByLabel('스터디 비밀번호 입력').fill('test-join-pass');
        await X.button(dialog, X.JOIN).click();
        await expect(page).toHaveURL(studyUrl(REACT), { timeout: 15_000 });
        expect((await joins(REACT)).map((c) => c.body)).toEqual([{ password: 'test-join-pass' }]);
    });

    test('목록에서 모집 완료인 스터디도 열어 볼 수 있다', async ({ page }) => {
        await X.openList(page);
        const dialog = await openDialog(page, FILLED);
        await expect(X.button(dialog, X.FULL)).toBeDisabled();
    });
});

test.describe('15. 미리보기를 읽지 못하면 알림 창이다', () => {
    const key = `GET ${X.previewPath(REACT)}`;
    for (const [name, extra, want] of [
        ['404', { errors: { [key]: { status: 404, body: { statusCode: 404, message: '존재하지 않는 스터디입니다.', error: 'Not Found' } } } }, NOT_FOUND],
        ['500', { errors: { [key]: { status: 500, body: { statusCode: 500, message: '백엔드 사유 (테스트)' } } } }, PREVIEW_FAILED],
        ['백엔드 연결 끊김', { failures: { [X.previewPath(REACT)]: 'drop' } }, PREVIEW_FAILED],
        ['네트워크 오류', {}, PREVIEW_FAILED],
    ] as [string, Partial<FakeState>, string][]) {
        test(`${name}: "${want}", 목록은 그대로이고 닫으면 포커스가 카드로 돌아온다`, async ({ page }) => {
            await X.openList(page, { extra });
            if (name === '네트워크 오류') await page.route((url) => url.pathname.endsWith('/preview'), (route) => route.abort('connectionreset'));
            await X.pressOn(X.opener(page, REACT));
            const alert = X.notice(page, want);
            await expect(alert).toBeVisible({ timeout: 10_000 });
            await expect(X.text(alert, want)).toHaveCount(1);
            await expect(X.studyDialog(page, REACT), '스터디 모달 없음').toHaveCount(0);
            await X.button(alert, '확인').click();
            await expect(alert).toHaveCount(0);
            await X.expectCards(page, X.titles(BASE));
            await X.expectFocusStays(X.opener(page, REACT), '누른 카드');
        });
    }
});

test.describe('16. 참여 결과', () => {
    for (const [name, extra] of [
        ['성공', {}],
        ['이미 참여 중(409)', { failures: { [X.joinPath(REACT)]: 409 } }],
    ] as [string, Partial<FakeState>][]) {
        test(`${name}: 그 스터디 화면으로 간다`, async ({ page }) => {
            await X.openList(page, { extra });
            const dialog = await openDialog(page, REACT);
            await X.button(dialog, X.JOIN).click();
            await expect(page).toHaveURL(studyUrl(REACT), { timeout: 15_000 });
            expect(await joins(REACT)).toHaveLength(1);
        });
    }

    for (const [status, message] of [
        [400, '정원이 찬 스터디입니다. (테스트)'],
        [403, '비밀번호가 다릅니다. (테스트)'],
        [500, '참여하지 못했습니다. (테스트)'],
    ] as const) {
        test(`${status}: 알림이 초대 링크 모달과 같고 화면을 옮기지 않는다`, async ({ page }) => {
            const extra = { errors: { [`POST ${X.joinPath(REACT)}`]: { status, body: { statusCode: status, message } } } };
            const read = async (dialog: Awaited<ReturnType<typeof openDialog>>) => {
                await X.button(dialog, X.JOIN).click();
                const alert = page.getByRole('alertdialog').filter({ visible: true });
                await expect(alert).toBeVisible({ timeout: 10_000 });
                return alert.innerText();
            };
            const invite = await read(await openInvite(page, REACT, extra));
            expect(invite).toContain(message);
            await X.openList(page, { extra });
            expect(await read(await openDialog(page, REACT))).toBe(invite);
            expect(new URL(page.url()).pathname).toBe('/explore');
        });
    }

    for (const [name, open] of [
        ['탐색', async (page: Page) => (await X.openList(page), openDialog(page, REACT))],
        ['초대 링크', (page: Page) => openInvite(page, REACT)],
    ] as const) {
        test(`참여 요청이 401이면 세션 만료 흐름이다(${name})`, async ({ page }) => {
            const dialog = await open(page);
            await expect(X.button(dialog, X.JOIN)).toBeEnabled({ timeout: 10_000 });
            await X.signedOut();
            await X.button(dialog, X.JOIN).click();
            await expectSessionExpiredOnTop(page, dialog);
        });
    }
});

/** 모달 안에 "로그인"이 한 번이라도 나타났는지 기록한다(addInitScript) */
const LOGIN_LOG = () => {
    const w = window as unknown as { __qaLogin: boolean };
    w.__qaLogin = false;
    const scan = () => {
        for (const el of Array.from(document.querySelectorAll('[role="dialog"] button, [role="dialog"] a'))) {
            if ((el.textContent ?? '').trim() === '로그인') w.__qaLogin = true;
        }
    };
    new MutationObserver(scan).observe(document, { subtree: true, childList: true, characterData: true });
};
const loginSeen = (page: Page) => page.evaluate(() => (window as unknown as { __qaLogin: boolean }).__qaLogin);

test.describe('17. 내 정보를 읽는 동안과 읽지 못했을 때', () => {
    for (const where of ['탐색', '초대 링크'] as const) {
        test(`로그인한 사람에게 "로그인"이 보이지 않고, 읽는 동안 입장 버튼을 누를 수 없다(${where})`, async ({ page }) => {
            await page.addInitScript(LOGIN_LOG);
            // 브라우저가 보낸 내 정보 요청만 붙잡는다
            let release = () => {};
            const gate = new Promise<void>((r) => (release = r));
            let held = 0;
            const hold = () =>
                page.route((url) => url.pathname === '/api/users/me', async (route) => {
                    held += 1;
                    await gate;
                    await route.continue();
                });
            let dialog;
            if (where === '탐색') {
                await X.openList(page);
                await hold();
                dialog = await openDialog(page, REACT);
            } else {
                await hold();
                dialog = await openInvite(page, REACT);
            }
            await page.waitForTimeout(1_000);
            await expect(X.button(dialog, X.LOGIN)).toHaveCount(0);
            await expect(X.button(dialog, X.JOIN)).toHaveCount(1);
            if (held > 0) {
                await expect(X.button(dialog, X.JOIN)).toBeDisabled();
                await X.button(dialog, X.JOIN).click({ force: true });
                await page.waitForTimeout(300);
                expect(await joins(REACT), '읽는 동안 참여 요청 없음').toHaveLength(0);
            }
            release();
            await expect(X.button(dialog, X.JOIN)).toBeEnabled({ timeout: 10_000 });
            expect(await loginSeen(page), '"로그인"이 나타난 적 없음').toBe(false);
        });
    }

    test('내 정보를 읽지 못해 "로그인"이 보이면, 로그인 뒤 참여 모달이 다시 열린다', async ({ page }) => {
        await X.openList(page, { q: 'react', expected: X.titles([REACT, X.SOON_FILLED]), extra: { failures: { '/users/me': 500 } } });
        const dialog = await openDialog(page, REACT);
        await X.button(dialog, X.LOGIN).click();
        await expect(page).toHaveURL((url) => url.pathname === '/login', { timeout: 15_000 });
        await patchFakes({ failures: { '/users/me': null } });
        await X.loginBack(page);
        await expect(page).toHaveURL(`${BROWSER_URL}/?joinStudy=${REACT.id}`, { timeout: 15_000 });
        await expect(X.button(X.studyDialog(page, REACT), X.JOIN)).toBeEnabled({ timeout: 15_000 });
    });
});

test.describe('18. 모달을 닫으면 화면이 그대로다', () => {
    const rows = X.fillers(45).map((r, i) => (i === 31 ? { ...r, isMember: true } : r));
    for (const [name, index] of [
        ['참여 모달', 30],
        ['상세 모달', 31],
    ] as const) {
        for (const how of ['닫기', '바깥 누르기']) {
            test(`${name}, ${how}: 주소·검색어·불러온 카드·스크롤이 그대로이고 포커스는 누른 카드다`, async ({ page }) => {
                await X.openList(page, { rows: [...BASE, ...rows], q: '채움', expected: X.titles(rows).slice(0, 20) });
                await X.pressOn(X.moreButton(page));
                await X.expectCards(page, X.titles(rows).slice(0, 40));
                const target = rows[index];
                await X.opener(page, target).scrollIntoViewIfNeeded();
                await page.mouse.move(0, 0);
                const top = (await X.rect(X.cardOf(page, target))).y;
                const calls = (await X.listCalls()).length;
                const dialog = await openDialog(page, target);
                if (how === '닫기') await X.button(dialog, X.CLOSE).click();
                else await page.mouse.click(5, 5);
                await expect(dialog).toHaveCount(0);
                await X.expectFocusStays(X.opener(page, target), '누른 카드');
                await X.expectQuery(page, '채움');
                await expect(X.searchInput(page)).toHaveValue('채움');
                await X.expectCards(page, X.titles(rows).slice(0, 40));
                expect(Math.abs((await X.rect(X.cardOf(page, target))).y - top), '스크롤 위치').toBeLessThanOrEqual(2);
                expect((await X.listCalls()).length, '목록을 다시 읽지 않음').toBe(calls);
            });
        }
    }
});

// 검증에서 찾은 결함 ③: 뒤로 가면 목록만 바뀌고 모달이 남았으며, 닫으면 포커스가 문서 처음으로 갔다.
test.describe('18-1. 모달이 열린 채 뒤로·앞으로 가기', () => {
    const focusPlace = (page: Page) =>
        page.evaluate(() => {
            const el = document.activeElement;
            return !el || el === document.body || el === document.documentElement ? '문서 처음' : '요소';
        });
    for (const [name, r, q, found] of [
        ['참여 모달', REACT, 'react', [REACT, X.SOON_FILLED]],
        ['상세 모달', MINE, 'network', [MINE]],
    ] as const) {
        test(`${name}: 검색어가 바뀌면 닫히고 포커스를 잃지 않는다`, async ({ page }) => {
            await X.openList(page);
            await X.submitSearch(page, q);
            await X.expectCards(page, X.titles([...found]));
            const expectClosed = async (cards: string[], how: string) => {
                await expect(X.anyDialog(page), `${how}: 모달이 닫힘`).toHaveCount(0);
                await X.expectCards(page, cards, how);
                await expect.poll(() => focusPlace(page), `${how}: 포커스`).toBe('요소');
                await page.waitForTimeout(500);
                expect(await focusPlace(page), `${how}: 포커스(0.5초 뒤)`).toBe('요소');
                await expect(X.anyDialog(page), `${how}: 다시 열리지 않음`).toHaveCount(0);
            };
            await openDialog(page, r);
            await page.goBack();
            await X.expectQuery(page, null);
            await expectClosed(X.titles(BASE), '뒤로');
            await expect(X.searchInput(page)).toHaveValue('');

            await openDialog(page, r);
            await page.goForward();
            await X.expectQuery(page, q);
            await expectClosed(X.titles([...found]), '앞으로');
            await expect(X.searchInput(page)).toHaveValue(q);

            // 닫힌 뒤에도 다시 열 수 있다
            await openDialog(page, r);
        });
    }
});

test.describe('26. 키보드만으로', () => {
    test('검색 → 카드 열기 → 참여', async ({ page }) => {
        await X.openList(page);
        await X.searchInput(page).focus();
        await page.keyboard.type('typescript');
        await page.keyboard.press('Enter');
        await X.expectCards(page, [REACT.title]);
        for (let i = 0; i < 3; i++) await page.keyboard.press('Tab');
        await expect(X.opener(page, REACT)).toBeFocused();
        await page.keyboard.press('Enter');
        const join = X.button(X.studyDialog(page, REACT), X.JOIN);
        await expect(join).toBeEnabled({ timeout: 10_000 });
        for (let i = 0; i < 5 && !(await join.evaluate((el) => el === document.activeElement)); i++) await page.keyboard.press('Tab');
        await expect(join).toBeFocused();
        await page.keyboard.press('Enter');
        await expect(page).toHaveURL(studyUrl(REACT), { timeout: 15_000 });
    });
});

test.describe('25·28. 긴 제목·태그의 모달이 가로로 넘치지 않는다', () => {
    for (const width of [320, 1024]) {
        test(`${width}px: 탐색의 참여·상세 모달, 초대 링크 모달, 홈 상세 모달`, async ({ page }) => {
            const mine = X.row(-1, { title: `${LONG.title.slice(0, 98)}둘.`, description: LONG.description, tags: LONG.tags, isMember: true });
            await X.openList(page, { rows: [mine, LONG], width });
            for (const r of [LONG, mine]) {
                const dialog = await openDialog(page, r);
                await X.expectFits(dialog, r === mine ? '상세 모달' : '참여 모달');
                await X.button(dialog, X.CLOSE).click();
                await expect(dialog).toHaveCount(0);
            }
            await X.expectFits(await openInvite(page, LONG, {}, width), '초대 링크 모달');
            await resetFakes(X.exploreFakes([LONG], { studies: [X.previewOf(LONG)] }));
            await page.goto('/');
            await expect(homeHeading(page)).toBeVisible({ timeout: 15_000 });
            const dialog = X.studyDialog(page, LONG);
            await clickUntilVisible(cardHeading(page, LONG.title), dialog);
            await X.expectFits(dialog, '홈 상세 모달');
        });
    }
});
