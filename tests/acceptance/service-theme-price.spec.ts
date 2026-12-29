// 이슈 #213 결함 수정: 서비스 테마 모달이 가격을 5코인으로 고정해 보여주던 문제의 인수 테스트(구현 전에 완료 조건만 보고 씀).
//
// 완료 조건
// 1. 서버가 theme.price=0이면: 미보유 칸 라벨에 코인 문구(숫자+코인)가 없고, 하단 안내에 "N코인이 차감"이 없고,
//    잔액 0이어도 "코인이 부족해요."가 없으며 구매 버튼이 눌린다(요청이 나간다).
// 2. theme.price=N(3·5 등)이면 라벨·버튼·안내가 N을 쓰고, 잔액이 N보다 적으면 부족 안내+비활성, 같거나 많으면 활성.
// 3. 가격 필드가 없거나 모양이 틀리면 기본 5(기존 동작).
// 4. 기존 service-theme*.spec은 그대로(이 파일은 건드리지 않는다).
//
// 방법: 브라우저가 부르는 GET /api/users/me/cosmetics 응답을 page.route로 받아 theme.price만 바꾼다(나머지는 가짜 백엔드 응답 그대로).
// 가짜 백엔드의 구매는 5코인 고정이라 "구매 요청이 나갔는지"까지만 본다(결과 잔액은 보지 않는다).
//
// QA가 정한 해석(팀장 확인 필요):
// - "모양이 틀림"은 price가 없음·null·문자열·음수·소수·객체·배열인 경우다(0 이상의 정수만 유효).
// - 가격 0의 문구는 정하지 않았다. "숫자+코인"이 라벨·버튼에 없고, "숫자+코인이 차감" 안내가 없으면 통과한다.
//   (안내 줄 자체를 아예 없애도, "차감되지 않아요" 같은 문구도 통과)
import type { Locator, Page } from '@playwright/test';
import { test, expect } from './support/browser';
import { BROWSER_URL } from './support/env';
import { readFakes, resetFakes, type FakeState } from './support/fakes';

const ME = { id: 'user-1', nickname: '서연 (테스트)' };
const IN_USE_OR_BUY = /^(사용 중|이 테마 적용하기|.*구매.*|처리하는 중…)$/;
const LOW = '코인이 부족해요.';
const PURCHASE = '/users/me/cosmetics/purchase';
const COIN_WORD = /\d\s*코인/;

function fakes(balance: number): Partial<FakeState> {
    return {
        redis: { 'token:refresh-e2e': 'access-e2e' },
        accessTokens: ['access-e2e'],
        user: {
            id: ME.id,
            nickname: ME.nickname,
            image: null,
            accounts: [{ provider: 'google', email: 'seoyeon@example.com' }],
            attendance: [],
            nicknameColor: null,
            serviceTheme: 'MINT_TERMINAL',
            coinBalance: balance,
        },
        usersBackend: true,
        takenNicknames: [ME.nickname],
        coins: true,
        coinTransactions: [],
        cosmeticsApi: true,
        cosmetics: { color: { selected: null, owned: [] }, theme: { selected: 'MINT_TERMINAL', owned: ['MINT_TERMINAL'] } },
    };
}

/** price: 'keep'(서버 값 그대로) | 'absent'(필드 삭제) | 그 밖의 값(그대로 넣음) */
async function open(page: Page, balance: number, price: unknown) {
    await resetFakes(fakes(balance));
    await page.route('**/api/users/me/cosmetics', async (route) => {
        if (route.request().method() !== 'GET') return route.fallback();
        const res = await route.fetch();
        const body = await res.json();
        if (price === 'absent') delete body.theme.price;
        else if (price !== 'keep') body.theme.price = price;
        await route.fulfill({ response: res, json: body });
    });
    await page.context().addCookies([{ name: 'refresh_token', value: 'refresh-e2e', url: BROWSER_URL }]);
    await page.setViewportSize({ width: 1280, height: 900 });
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.goto('/mypage');
    const tile = page.getByRole('button', { name: /^서비스 테마/ }).filter({ visible: true });
    await expect(tile).toHaveCount(1, { timeout: 20_000 });
    await expect
        .poll(() => tile.first().evaluate((el) => Object.keys(el).some((k) => k.startsWith('__react'))), { timeout: 20_000 })
        .toBe(true);
    await tile.click();
    const d = page.getByRole('dialog', { name: '서비스 테마', exact: true });
    await expect(d).toBeVisible();
    // #215(3-12f): 테마 8종, 표시 이름은 한글(SKY_BREEZE = "클리어 스카이")
    await expect(d.getByRole('radio')).toHaveCount(8);
    // 안 가진 테마(SKY_BREEZE)를 고른다
    const radio = d.getByRole('radio').filter({ hasText: '클리어 스카이' });
    await radio.click();
    const buy = d.getByRole('button', { name: IN_USE_OR_BUY });
    return { d, radio, buy };
}

const inner = (l: Locator) => l.first().evaluate((el) => (el as HTMLElement).innerText.replace(/\s+/g, ' ').trim());
const isOff = (l: Locator) => l.first().evaluate((el) => (el as HTMLButtonElement).disabled || el.getAttribute('aria-disabled') === 'true');
const lowCount = (d: Locator) => d.getByText(LOW, { exact: true }).filter({ visible: true }).count();
const purchaseCalls = async () => (await readFakes()).calls.filter((c) => c.method === 'POST' && c.path === PURCHASE);

test.describe('1. 가격 0(테스트 기간)', () => {
    test('코인 문구·차감 안내·부족 안내가 없고, 잔액 0이어도 구매 버튼이 눌려 요청이 나간다', async ({ page }) => {
        const { d, radio, buy } = await open(page, 0, 0);
        const label = await inner(radio);
        expect(label, `칸 글 "${label}"에 코인 숫자 문구 없음`).not.toMatch(COIN_WORD);
        expect(label).not.toContain('5코인');
        const buyText = await inner(buy);
        expect(buyText, `버튼 글 "${buyText}"`).not.toMatch(COIN_WORD);
        expect(buyText).toMatch(/구매/); // 미보유 칸이라 구매 버튼이다
        const dialogText = await inner(d);
        expect(dialogText, '안내 "N코인이 차감"').not.toMatch(/\d\s*코인이 차감/);
        expect(dialogText).not.toContain('5코인');
        expect(await lowCount(d), '부족 안내 없음').toBe(0);
        expect(await isOff(buy), '버튼이 꺼져 있지 않음').toBe(false);
        await buy.click();
        await expect.poll(async () => (await purchaseCalls()).length, { message: '구매 요청', timeout: 10_000 }).toBe(1);
    });

    test('잔액이 있어도 같다(잔액 24)', async ({ page }) => {
        const { d, radio, buy } = await open(page, 24, 0);
        expect(await inner(radio)).not.toMatch(COIN_WORD);
        expect(await inner(buy)).not.toMatch(COIN_WORD);
        expect(await inner(d)).not.toMatch(/\d\s*코인이 차감/);
        expect(await isOff(buy)).toBe(false);
    });
});

test.describe('2. 서버 가격을 그대로 쓴다', () => {
    test('가격 3: 라벨·버튼·안내가 3코인', async ({ page }) => {
        const { d, radio, buy } = await open(page, 24, 3);
        expect(await inner(radio)).toContain('3코인 구매');
        expect(await inner(radio)).not.toContain('5코인');
        await expect(buy).toHaveText('3코인으로 구매 및 적용');
        await expect(d.getByText('보유 코인에서 3코인이 차감되고, 환불되지 않아요.', { exact: true }).filter({ visible: true })).toHaveCount(1);
        expect(await inner(d)).not.toContain('5코인');
    });

    for (const [price, balance, enabled] of [
        [3, 2, false],
        [3, 3, true],
        [3, 4, true],
        [5, 4, false],
        [5, 5, true],
        [5, 6, true],
        [7, 6, false],
        [7, 7, true],
    ] as const) {
        test(`가격 ${price}·잔액 ${balance}: 구매 버튼 ${enabled ? '활성' : '비활성+부족 안내'}`, async ({ page }) => {
            const { d, buy } = await open(page, balance, price);
            await expect(buy).toHaveText(`${price}코인으로 구매 및 적용`);
            if (enabled) {
                expect(await isOff(buy)).toBe(false);
                expect(await lowCount(d)).toBe(0);
                await buy.click();
                await expect.poll(async () => (await purchaseCalls()).length, { timeout: 10_000 }).toBe(1);
            } else {
                await expect.poll(() => isOff(buy)).toBe(true);
                expect(await lowCount(d), '부족 안내 한 번').toBe(1);
                await buy.click({ force: true });
                await page.waitForTimeout(500);
                expect(await purchaseCalls(), '요청 없음').toEqual([]);
            }
        });
    }
});

test.describe('3. 가격이 없거나 모양이 틀리면 기본 5', () => {
    const cases: [string, unknown][] = [
        ['필드 없음', 'absent'],
        ['null', null],
        ['문자열 "3"', '3'],
        ['음수', -1],
        ['소수', 2.5],
        ['객체', { amount: 3 }],
    ];
    for (const [name, price] of cases) {
        test(`${name}: 5코인 라벨·버튼·안내, 잔액 4면 부족, 5면 활성`, async ({ page }) => {
            const low = await open(page, 4, price);
            expect(await inner(low.radio)).toContain('5코인 구매');
            await expect(low.buy).toHaveText('5코인으로 구매 및 적용');
            await expect(low.d.getByText('보유 코인에서 5코인이 차감되고, 환불되지 않아요.', { exact: true }).filter({ visible: true })).toHaveCount(1);
            await expect.poll(() => isOff(low.buy)).toBe(true);
            expect(await lowCount(low.d)).toBe(1);
        });
        test(`${name}: 잔액 5면 활성`, async ({ page }) => {
            const ok = await open(page, 5, price);
            await expect(ok.buy).toHaveText('5코인으로 구매 및 적용');
            expect(await isOff(ok.buy)).toBe(false);
            expect(await lowCount(ok.d)).toBe(0);
        });
    }

    test('서버 값 그대로(가짜 백엔드 기본 price 5): 기존 동작', async ({ page }) => {
        const { d, radio, buy } = await open(page, 4, 'keep');
        expect(await inner(radio)).toContain('5코인 구매');
        await expect(buy).toHaveText('5코인으로 구매 및 적용');
        expect(await lowCount(d)).toBe(1);
    });
});
