// 이슈 #196 참여 모달: 비밀번호를 너무 많이 틀려 참여가 막혔을 때(429) 안내(완료 조건 1~7) 인수 테스트(구현 전에 완료 조건만 보고 씀)
//
// 근거: 이슈 #196 완료 조건. 기존 참여 모달 테스트(explore-join.spec.ts 16절, home.spec.ts 10절)와 같은 도우미·선택자를 쓴다.
// 참여 모달이 비밀번호를 받는 곳은 둘이다: 탐색의 비밀번호 스터디 카드, 초대 링크(/?joinStudy=) 모달(홈 화면).
//
// QA가 정한 해석(팀장 확인 필요):
// 1. 제목 "잠시 후 다시 시도해 주세요"와 기본 문구는 이슈에서 "초안"이다. 문구가 바뀌면 TITLE·FALLBACK만 고친다.
// 2. 조건 6의 "다른 오류 알림과 같다"는 같은 자리에서 403 알림을 띄운 결과와 같은 것으로 본다
//    (알림 안으로 포커스 이동, 확인으로 닫힘, 닫은 뒤 포커스 자리, 글 줄바꿈 속성, 320px에서 가로 넘침 없음).
// 3. 조건 2: 지금 BFF는 백엔드 문구가 없으면 자기 기본 문구를 채워 보낸다. 429에서는 그 문구가 아니라 위 기본 문구가 보여야 한다(BFF가 채우지 않거나 모달이 가려낸다).
// 4. 조건 3의 "403 뒤와 같은 상태"는 429 뒤의 입력 값·입력 칸·버튼 상태가 같은 자리의 403 뒤와 같은 것으로 본다.
import type { Page } from '@playwright/test';
import { test, expect } from './support/browser';
import { BROWSER_URL } from './support/env';
import * as X from './support/explore';
import { patchFakes, resetFakes, type FakeState } from './support/fakes';
import { watchAppLog } from './support/app-log';
import { expectSessionExpiredOnTop } from './support/session-expired';

const { SECRET } = X;

const TITLE = '잠시 후 다시 시도해 주세요';
const FALLBACK = '비밀번호를 여러 번 틀려 잠시 참여할 수 없습니다. 잠시 후 다시 시도해 주세요.';
const BACKEND_TEXT = '비밀번호를 여러 번 틀렸습니다. 7분 뒤에 다시 시도해 주세요.';
const PASSWORD = 'test-join-pass-429';
const WRONG_TITLE = '비밀번호 오류';

const JOIN_KEY = `POST ${X.joinPath(SECRET)}`;
const failWith = (status: number, message?: string): Partial<FakeState> => ({
    errors: { [JOIN_KEY]: { status, body: message === undefined ? { statusCode: status } : { statusCode: status, message } } },
});
const joins = () => X.callsTo('POST', X.joinPath(SECRET));
const studyUrl = `${BROWSER_URL}/study/${SECRET.id}`;

type Dialog = ReturnType<typeof X.studyDialog>;
const PLACES = ['탐색', '초대 링크'] as const;
type Place = (typeof PLACES)[number];

/** 참여 모달을 연다(비밀번호 스터디). 탐색은 카드를 누르고, 초대 링크는 /?joinStudy= 로 연다 */
async function open(page: Page, place: Place, extra: Partial<FakeState> = {}, width = 1280): Promise<Dialog> {
    if (place === '탐색') {
        await X.openList(page, { rows: [...X.BASE, SECRET], extra, width });
        await X.opener(page, SECRET).click();
    } else {
        await resetFakes(X.exploreFakes([...X.BASE, SECRET], extra));
        await page.setViewportSize({ width, height: 900 });
        await page.emulateMedia({ reducedMotion: 'reduce' });
        await X.signIn(page);
        await page.goto(`/?joinStudy=${SECRET.id}`);
    }
    const dialog = X.studyDialog(page, SECRET);
    await expect(dialog).toBeVisible({ timeout: 20_000 });
    await expect(X.button(dialog, X.JOIN)).toBeDisabled({ timeout: 10_000 });
    return dialog;
}
const passwordInput = (dialog: Dialog) => dialog.getByLabel('스터디 비밀번호 입력');

/** 비밀번호를 넣고 참여를 눌러 알림 창이 뜰 때까지 */
async function submit(page: Page, dialog: Dialog) {
    await passwordInput(dialog).fill(PASSWORD);
    await expect(X.button(dialog, X.JOIN)).toBeEnabled({ timeout: 10_000 });
    await X.button(dialog, X.JOIN).click();
    const alert = page.getByRole('alertdialog').filter({ visible: true });
    await expect(alert).toBeVisible({ timeout: 10_000 });
    return alert;
}
const confirm = (alert: ReturnType<typeof X.notice>) => X.button(alert, '확인');

test.describe('1. 429면 "잠시 후 다시 시도해 주세요" 알림에 백엔드 문구가 보인다', () => {
    for (const place of PLACES) {
        test(`${place}: 제목과 백엔드 문구, 확인으로 닫힌다`, async ({ page }) => {
            const dialog = await open(page, place, failWith(429, BACKEND_TEXT));
            const alert = await submit(page, dialog);
            await expect(X.text(alert, TITLE), '제목').toBeVisible();
            await expect(X.text(alert, BACKEND_TEXT), '백엔드 문구(남은 시간 포함)').toBeVisible();
            await expect(alert, '일반 제목이 아님').not.toContainText('참여 실패');
            await expect(alert, '비밀번호 오류 제목이 아님').not.toContainText(WRONG_TITLE);
            expect(await joins(), '참여 요청은 한 번').toHaveLength(1);
            await confirm(alert).click();
            await expect(alert).toHaveCount(0);
        });
    }
});

test.describe('2. 백엔드 문구가 없으면 기본 문구다', () => {
    for (const place of PLACES) {
        for (const [name, message] of [
            ['문구 필드 없음', undefined],
            ['빈 문구', ''],
        ] as const) {
            test(`${place}, ${name}: 기본 문구`, async ({ page }) => {
                const dialog = await open(page, place, failWith(429, message));
                const alert = await submit(page, dialog);
                await expect(X.text(alert, TITLE)).toBeVisible();
                await expect(X.text(alert, FALLBACK)).toBeVisible();
            });
        }
    }

    test('본문이 JSON이 아닌 429도 기본 문구다', async ({ page }) => {
        const dialog = await open(page, '탐색');
        await page.route(
            (url) => url.pathname === `/api/studies/${SECRET.id}/join`,
            (route) => route.fulfill({ status: 429, contentType: 'text/plain', body: 'Too Many Requests' }),
        );
        const alert = await submit(page, dialog);
        await expect(X.text(alert, TITLE)).toBeVisible();
        await expect(X.text(alert, FALLBACK)).toBeVisible();
    });
});

test.describe('3. 429 뒤에도 모달이 열려 있고 이동하지 않는다. 입력 칸과 버튼은 403 뒤와 같다', () => {
    const stateAfter = async (page: Page, dialog: Dialog) => {
        await expect(dialog).toBeVisible();
        return {
            url: new URL(page.url()).pathname + new URL(page.url()).search,
            value: await passwordInput(dialog).inputValue(),
            inputEnabled: await passwordInput(dialog).isEnabled(),
            joinEnabled: await X.button(dialog, X.JOIN).isEnabled(),
            closeEnabled: await X.button(dialog, X.CLOSE).isEnabled(),
            joinLabel: await X.button(dialog, X.JOIN).innerText().catch(() => null),
        };
    };

    for (const place of PLACES) {
        test(`${place}: 모달이 열려 있고 입력한 값이 남고 다시 쓸 수 있으며, 403 뒤와 같은 상태다`, async ({ page }) => {
            // 403 뒤 상태(기준)
            let dialog = await open(page, place, failWith(403, '비밀번호가 다릅니다. (테스트)'));
            let alert = await submit(page, dialog);
            await expect(X.text(alert, WRONG_TITLE)).toBeVisible();
            await confirm(alert).click();
            await expect(alert).toHaveCount(0);
            const after403 = await stateAfter(page, dialog);

            // 429 뒤 상태
            dialog = await open(page, place, failWith(429, BACKEND_TEXT));
            alert = await submit(page, dialog);
            await expect(X.text(alert, TITLE)).toBeVisible();
            await confirm(alert).click();
            await expect(alert).toHaveCount(0);
            const after429 = await stateAfter(page, dialog);

            expect(after429).toEqual(after403);
            expect(after429.value, '입력한 값 유지').toBe(PASSWORD);
            expect(after429.inputEnabled && after429.joinEnabled, '다시 쓸 수 있음').toBe(true);
            expect(after429.url, '이동하지 않음').not.toContain('/study/');
            expect(await joins(), '다시 보내지 않음').toHaveLength(1);
        });
    }

    test('429 뒤 막힘이 풀리면 같은 모달에서 다시 눌러 스터디로 간다', async ({ page }) => {
        const dialog = await open(page, '탐색', failWith(429, BACKEND_TEXT));
        const alert = await submit(page, dialog);
        await confirm(alert).click();
        await expect(alert).toHaveCount(0);
        await patchFakes({ errors: { [JOIN_KEY]: null } });
        await X.button(dialog, X.JOIN).click();
        await expect(page).toHaveURL(studyUrl, { timeout: 15_000 });
        expect((await joins()).map((c) => c.body)).toEqual([{ password: PASSWORD }, { password: PASSWORD }]);
    });

    test('429 뒤 다시 눌러도 막혀 있으면 같은 알림이 다시 뜬다', async ({ page }) => {
        const dialog = await open(page, '탐색', failWith(429, BACKEND_TEXT));
        let alert = await submit(page, dialog);
        await confirm(alert).click();
        await expect(alert).toHaveCount(0);
        await X.button(dialog, X.JOIN).click();
        alert = page.getByRole('alertdialog').filter({ visible: true });
        await expect(X.text(alert, BACKEND_TEXT)).toBeVisible({ timeout: 10_000 });
        expect(await joins()).toHaveLength(2);
    });
});

test.describe('4. 다른 오류는 지금과 같다', () => {
    for (const place of PLACES) {
        test(`${place}, 403: "${WRONG_TITLE}" 알림에 백엔드 문구, 429 제목 아님`, async ({ page }) => {
            const dialog = await open(page, place, failWith(403, '비밀번호가 다릅니다. (테스트)'));
            const alert = await submit(page, dialog);
            await expect(X.text(alert, WRONG_TITLE)).toBeVisible();
            await expect(X.text(alert, '비밀번호가 다릅니다. (테스트)')).toBeVisible();
            await expect(alert).not.toContainText(TITLE);
        });

        test(`${place}, 403에 문구가 없어도 "${WRONG_TITLE}" 알림이다(내용은 지금 동작 그대로라 확인하지 않음)`, async ({ page }) => {
            const dialog = await open(page, place, failWith(403));
            const alert = await submit(page, dialog);
            await expect(X.text(alert, WRONG_TITLE)).toBeVisible();
            await expect(alert).not.toContainText(TITLE);
        });

        test(`${place}, 400: "참여 불가" 알림이고 이동하지 않는다`, async ({ page }) => {
            const dialog = await open(page, place, failWith(400, '정원이 찬 스터디입니다. (테스트)'));
            const alert = await submit(page, dialog);
            await expect(X.text(alert, '참여 불가')).toBeVisible();
            await expect(X.text(alert, '정원이 찬 스터디입니다. (테스트)')).toBeVisible();
            await expect(alert).not.toContainText(TITLE);
        });

        test(`${place}, 500: "참여 실패" 알림이다`, async ({ page }) => {
            const dialog = await open(page, place, failWith(500, '참여하지 못했습니다. (테스트)'));
            const alert = await submit(page, dialog);
            await expect(X.text(alert, '참여 실패')).toBeVisible();
            await expect(X.text(alert, '참여하지 못했습니다. (테스트)')).toBeVisible();
            await expect(alert).not.toContainText(TITLE);
        });

        test(`${place}, 409: 스터디로 이동하고 알림이 없다`, async ({ page }) => {
            const dialog = await open(page, place, failWith(409, '이미 참여 중입니다. (테스트)'));
            await passwordInput(dialog).fill(PASSWORD);
            await X.button(dialog, X.JOIN).click();
            await expect(page).toHaveURL(studyUrl, { timeout: 15_000 });
            await expect(page.getByRole('alertdialog').filter({ visible: true })).toHaveCount(0);
        });

        test(`${place}, 401: 세션 만료 흐름이고 429 알림이 아니다`, async ({ page }) => {
            const dialog = await open(page, place);
            await passwordInput(dialog).fill(PASSWORD);
            await expect(X.button(dialog, X.JOIN)).toBeEnabled({ timeout: 10_000 });
            await X.signedOut();
            await X.button(dialog, X.JOIN).click();
            await expect(page.getByText(TITLE, { exact: true }).filter({ visible: true })).toHaveCount(0);
            await expect(page.getByText(FALLBACK, { exact: true }).filter({ visible: true })).toHaveCount(0);
            await expectSessionExpiredOnTop(page, dialog);
        });
    }

    test('네트워크 오류는 지금처럼 "네트워크 오류"다', async ({ page }) => {
        const dialog = await open(page, '탐색');
        await page.route(
            (url) => url.pathname === `/api/studies/${SECRET.id}/join`,
            (route) => route.abort('connectionreset'),
        );
        const alert = await submit(page, dialog);
        await expect(X.text(alert, '네트워크 오류')).toBeVisible();
        await expect(alert).not.toContainText(TITLE);
    });
});

test.describe('5. BFF는 429 상태와 백엔드 문구를 그대로 돌려준다', () => {
    for (const [name, message] of [
        ['문구 있음', BACKEND_TEXT],
        ['문구 없음', undefined],
    ] as const) {
        test(`${name}`, async ({ page }) => {
            await resetFakes(X.exploreFakes([...X.BASE, SECRET], failWith(429, message)));
            await X.signIn(page);
            const res = await page.request.post(`/api/studies/${SECRET.id}/join`, { data: { password: PASSWORD } });
            expect(res.status()).toBe(429);
            const body = (await res.json()) as { message?: string };
            if (message === undefined) {
                // 문구가 없을 때 BFF가 무엇을 채우든 429이고 비밀번호가 새지 않아야 한다
                expect(JSON.stringify(body)).not.toContain(PASSWORD);
            } else {
                expect(body.message).toBe(message);
            }
            expect((await joins()).map((c) => c.body)).toEqual([{ password: PASSWORD }]);
        });
    }
});

test.describe('6. 알림 창의 접근성과 줄바꿈은 403 알림과 같다', () => {
    /** 알림이 뜬 순간의 포커스, 닫은 뒤의 포커스, 글의 줄바꿈 속성, 넘침을 읽는다 */
    async function trace(page: Page, place: Place, status: 403 | 429, width: number, message: string) {
        const dialog = await open(page, place, failWith(status, message), width);
        const alert = await submit(page, dialog);
        const inside = await expect
            .poll(() => alert.evaluate((el) => el.contains(document.activeElement)), { message: '알림 안으로 포커스', timeout: 5_000 })
            .toBe(true)
            .then(() => true)
            .catch(() => false);
        const wrap = await alert.evaluate((el) => {
            const leaf = Array.from(el.querySelectorAll('*')).filter((n) => n.children.length === 0 && (n.textContent ?? '').trim());
            return leaf.map((n) => {
                const s = getComputedStyle(n);
                return { overflowWrap: s.overflowWrap, wordBreak: s.wordBreak, whiteSpace: s.whiteSpace };
            });
        });
        const overflow = await X.expectFits(alert, `${status} 알림 ${width}px`).then(() => 'fits');
        const box = await alert.boundingBox();
        expect(box && box.x >= -1 && box.x + box.width <= width + 1, `${status} 알림이 화면 안`).toBe(true);
        await confirm(alert).click();
        await expect(alert).toHaveCount(0);
        const after = await page.evaluate(() => {
            const el = document.activeElement;
            return !el || el === document.body ? '문서' : el.closest('[role="dialog"]') ? '모달 안' : '모달 밖';
        });
        return { inside, wrapKinds: wrap.map((w) => `${w.overflowWrap}/${w.wordBreak}/${w.whiteSpace}`), overflow, after, dialogOpen: await dialog.isVisible() };
    }

    for (const place of PLACES) {
        for (const width of [1280, 320]) {
            test(`${place}, ${width}px: 포커스 이동·닫기·줄바꿈·넘침이 403 알림과 같다`, async ({ page }) => {
                const long = `${BACKEND_TEXT} ${'아주 긴 안내 문장이 이어집니다. '.repeat(12)}`;
                const base = await trace(page, place, 403, width, long);
                const got = await trace(page, place, 429, width, long);
                expect(base.inside, '403 알림도 포커스가 알림 안으로 간다(기준)').toBe(true);
                expect(got.inside, '429 알림 안으로 포커스').toBe(true);
                expect(got).toEqual(base);
            });
        }
    }

    test('키보드: 확인 버튼에 포커스가 있고 Enter로 닫히며 모달이 남는다', async ({ page }) => {
        const dialog = await open(page, '탐색', failWith(429, BACKEND_TEXT));
        const alert = await submit(page, dialog);
        await expect(confirm(alert)).toBeFocused();
        await page.keyboard.press('Enter');
        await expect(alert).toHaveCount(0);
        await expect(dialog).toBeVisible();
    });
});

test.describe('7. 비밀번호가 화면 로그, 콘솔, BFF 로그에 남지 않는다', () => {
    for (const place of PLACES) {
        test(`${place}: 429 알림 뒤 콘솔·페이지 오류·앱 로그·알림 글에 비밀번호가 없다`, async ({ page }) => {
            const consoleText: string[] = [];
            page.on('console', (m) => consoleText.push(m.text()));
            page.on('pageerror', (e) => consoleText.push(e.message));
            const log = watchAppLog();
            const dialog = await open(page, place, failWith(429, BACKEND_TEXT));
            const alert = await submit(page, dialog);
            await expect(X.text(alert, TITLE)).toBeVisible();
            await expect(alert, '알림 글').not.toContainText(PASSWORD);
            await page.waitForTimeout(1_000);
            expect(consoleText.join('\n'), '콘솔').not.toContain(PASSWORD);
            expect(await log.waitFor([]), '앱(BFF) 로그').not.toContain(PASSWORD);
            // 입력 칸은 비밀번호 칸이고 값이 화면 글(innerText)로 드러나지 않는다
            await expect(passwordInput(dialog)).toHaveAttribute('type', 'password');
            expect(await page.evaluate(() => document.body.innerText)).not.toContain(PASSWORD);
        });
    }
});
