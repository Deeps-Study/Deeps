// 이슈 #206(개편 3차 3-12a): 닉네임 컬러 타일·모달(10종, 1코인 구매·적용)과 닉네임이 보이는 모든 곳의 색 인수 테스트(구현 전에 완료 조건만 보고 씀).
//
// 근거: 프론트 이슈 #206 완료 조건 A 1~15, docs/stage3-12-designer-answers.md(질문 1~4, 10~11, 14, 3절 진한 글자값, 6절 접근성), docs/stage3-12-design.md 2절,
// 백엔드 3-12 계약(support/cosmetics-shape.mjs 한 곳). 문구·상태는 designer 확정안, 코인 내역 이유 글은 T5, 탈퇴 모달 문구는 T9.
//
// 가짜 백엔드: cosmeticsApi를 켜면 보유 읽기·적용·구매를 흉내 낸다(구매는 잔액 −1과 코인 내역 NICKNAME_COLOR_PURCHASE, 이미 가진 것은 charged:false).
// 끄면(기본) 그 API가 없는 옛 백엔드처럼 404다(완료 조건 12). 다른 사람 닉네임 색은 응답 데이터(멤버·출제자·답변 author·댓글 author)의 nicknameColor로 준다.
// 닉네임 색은 클래스 이름이 아니라 그려진 글자색(designer 3절 진한 값)으로 본다.
//
// QA가 정한 해석(팀장 확인 필요):
// 1. 타일은 버튼이고 이름이 "닉네임 컬러"로 시작하며 "변경하기"로 끝나고 가운데에 색 이름이 든다(designer 6절). 색이 없으면 "색 없음".
//    타일 견본은 폭·높이 20px 원이고 배경이 6-1 견본 값이다. 색 없음은 6-1 견본 값이 아닌 윤곽 원이다.
// 2. 모달은 role=dialog 이름 "닉네임 컬러", 안에 role=radiogroup "닉네임 컬러"와 radio 11개(색 없음 + 10종, 6-1 순서)다. 칸 글에 이름과 상태("사용 중"·"보유 중"·"1코인 구매")가 든다.
//    칸 견본은 32px 원이다. 사용 중·구매 칸에는 아이콘(svg)이 있다(색만으로 구분하지 않음, 질문 14). 처음 포커스는 지금 쓰는 칸(없으면 "색 없음"), 칸은 roving tabindex다.
// 3. 하단 버튼은 [닫기]와 적용 버튼 하나다. 적용 버튼 글은 "사용 중"(꺼짐)·"선택한 컬러 적용"·"1코인으로 구매 및 적용"·"처리하는 중…"이고 꺼짐은 aria-disabled="true"다(disabled 아님).
//    미보유 칸을 고르면 "보유 코인에서 1코인이 차감되고, 환불되지 않아요." 줄이 보인다. 미리보기 줄에 내 닉네임이 고른 칸의 진한 값으로 보인다(질문 3).
// 4. 성공(구매·적용 모두)은 모달이 닫히고 토스트(role=status) "닉네임 컬러를 적용했어요."가 나오며 포커스가 타일로 돌아온다. 구매는 헤더·프로필 카드 잔액이 1 줄고 코인 내역에 "닉네임 컬러 구매" −1이다.
// 5. 잔액 부족 줄은 "코인이 부족해요."이고 role=alert 밖이다. 그 밖의 실패는 role=alert "구매하지 못했어요. 잠시 후 다시 시도해 주세요."이고 모달이 열려 있다.
// 6. 컬러 읽기 실패(500)는 타일에 "불러오지 못했어요."와 [다시 시도]가 있고 다른 카드는 영향이 없다. 모달 안 읽기 실패는 모달이 열릴 때 따로 읽지 않는 구조라 이 파일에서 시험하지 못한다(남은 질문).
// 7. 문제 화면의 "답글 대상"은 입력칸 이름(aria-label)뿐이라 글자색이 없다. 대신 답글 작성자 닉네임의 색을 본다.
// 8. "내보내기 모달"은 방장이 나갈 때 뜨는 "새 방장을 선택해주세요" 모달의 닉네임 목록이다. 문제 목록 "출제자"는 문제 탭 행의 "출제자 닉네임"이다.
// 11. 닉네임은 "출제자 닉네임"처럼 글 중간에 있어도 닉네임만 따로 든 요소(span 등)여야 한다. 닉네임 글만 그 색이고 "출제자" 글은 그대로다.
//     출제자 댓글의 이름(지금 primary-strong)도 닉네임 색이 이긴다고 본다(팀장 확인 필요).
// 9. 모르는 코드는 색 없음으로 본다(색 없는 사용자와 같은 글자색). 색이 없는 사용자의 글자색은 옛 백엔드 화면과 같다.
// 10. BFF 경로는 /api/users/me/cosmetics(GET)·/nickname-color(PUT)·/purchase(POST)로 가정했다. 화면 결과만 보는 시험은 경로와 무관하고 auth-matrix.spec.ts만 이 경로를 쓴다.
import type { Locator, Page } from '@playwright/test';
import { test, expect } from './support/browser';
import { BROWSER_URL } from './support/env';
import { patchFakes, readFakes, resetFakes, type FakeAnswer, type FakeComment, type FakeCoinTransaction, type FakeState } from './support/fakes';
import { COLORS } from './support/cosmetics-shape.mjs';
import { F, quizTypeRaw } from './support/quiz-shape.mjs';
import { fakeComment, uuid } from './support/comment-shape.mjs';
import { member as memberBody } from './support/study';
import { contrastRatio, toSrgb } from './support/color';

// ─── 문구 ──────────────────────────────────────────────────────
const TILE_LABEL = '닉네임 컬러';
const NONE_NAME = '색 없음';
const IN_USE = '사용 중';
const OWNED = '보유 중';
const BUY_STATE = '1코인 구매';
const APPLY = '선택한 컬러 적용';
const BUY = '1코인으로 구매 및 적용';
const BUSY = '처리하는 중…';
const CLOSE = '닫기';
const COST_NOTE = '보유 코인에서 1코인이 차감되고, 환불되지 않아요.';
const LOW = '코인이 부족해요.';
const FAILED = '구매하지 못했어요. 잠시 후 다시 시도해 주세요.';
const TOAST = '닉네임 컬러를 적용했어요.';
const TILE_FAILED = '불러오지 못했어요.';
const RETRY = '다시 시도';
const PREVIEW = '내 닉네임이 이렇게 보여요';
const HISTORY_TITLE = '코인 내역';
const PURCHASE_REASON = '닉네임 컬러 구매';
const WITHDRAW = '회원 탈퇴';
const WITHDRAW_TITLE = '정말 탈퇴하시겠어요?';
const DIALOG_DESC = '탈퇴하면 출석 기록과 계정 정보가 모두 삭제되고 복구할 수 없습니다.';
const DIALOG_COIN_NOTE = '남은 코인, 코인 내역, 구매한 컬러·테마는 함께 사라지고 환불되지 않아요.';
const NAMES = COLORS.map((c) => c.name);
const nameOf = (code: string) => COLORS.find((c) => c.code === code)!.name;
const inkOf = (code: string) => COLORS.find((c) => c.code === code)!.ink;
const swatchOf = (code: string) => COLORS.find((c) => c.code === code)!.swatch;

// ─── 가짜 데이터 ───────────────────────────────────────────────
type Who = { id: string; nickname: string };
const ME: Who = { id: 'user-1', nickname: '서연 (테스트)' };
const HOST: Who = { id: 'user-2', nickname: '민지 (테스트)' };
const A: Who = { id: 'user-3', nickname: '준호 (테스트)' };
const B: Who = { id: 'user-4', nickname: '하린 (테스트)' };
const EMAIL = 'seoyeon@example.com';
const BALANCE = 24;
const MIN = 60 * 1000;
const HOUR = 60 * MIN;
const DAY = 24 * HOUR;
const nest = (status: number, message?: string) => ({
    status,
    body: message === undefined ? { statusCode: status } : { statusCode: status, message, error: 'Error' },
});
const hexToRgb = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
const sameColor = (value: string, hex: string) => {
    const [r, g, b] = toSrgb(value);
    const [er, eg, eb] = hexToRgb(hex);
    return Math.abs(r - er) <= 1.5 && Math.abs(g - eg) <= 1.5 && Math.abs(b - eb) <= 1.5;
};
const INKS = COLORS.map((c) => c.ink);
const SWATCHES = COLORS.map((c) => c.swatch);
/** 색 없음이면 이 값들이 아니어야 한다. 브라이트 에메랄드의 진한 값(#047857)은 기존 primary-strong(출제자 댓글 이름)과 같아 뺀다 */
const NOT_COLORS = [...INKS.filter((hex) => hex !== '#047857'), ...SWATCHES];

const txRow = (id: string, amount: number, reason: string, balanceAfter: number, minutesAgo: number): FakeCoinTransaction => ({
    id,
    amount,
    reason,
    balanceAfter,
    createdAt: new Date(Date.now() - minutesAgo * 60_000).toISOString(),
});
const OLD_TX = [txRow('tx-1', 1, 'DEEPS_CREATED', BALANCE, 30)];

// ─── 찾기 도우미 ───────────────────────────────────────────────
const signIn = (page: Page) => page.context().addCookies([{ name: 'refresh_token', value: 'refresh-e2e', url: BROWSER_URL }]);
const text = (scope: Page | Locator, t: string) => scope.getByText(t, { exact: true }).filter({ visible: true });
const button = (scope: Page | Locator, name: string) => scope.getByRole('button', { name, exact: true }).filter({ visible: true });
const heading = (page: Page, name: string, level?: number) =>
    page.getByRole('heading', { name, exact: true, ...(level ? { level } : {}) }).filter({ visible: true });
const profileLink = (page: Page) => page.getByRole('banner').locator('a[href="/mypage"]').filter({ visible: true });
const tileOf = (page: Page) => page.getByRole('button', { name: new RegExp(`^${TILE_LABEL}`) }).filter({ visible: true });
const modalOf = (page: Page) => page.getByRole('dialog', { name: TILE_LABEL, exact: true });
const radios = (d: Locator) => d.getByRole('radio');
const radioOf = (d: Locator, name: string) => radios(d).filter({ hasText: name });
const applyOf = (d: Locator) => d.getByRole('button', { name: new RegExp(`^(${IN_USE}|${APPLY}|${BUY}|${BUSY})$`) });
const shownText = (locator: Locator) => locator.first().evaluate((el) => (el as HTMLElement).innerText.replace(/\s+/g, ' ').trim());
const isOff = (locator: Locator) => locator.first().evaluate((el) => (el as HTMLButtonElement).disabled || el.getAttribute('aria-disabled') === 'true');
const described = (locator: Locator) =>
    locator.first().evaluate((el) =>
        (el.getAttribute('aria-describedby') ?? '')
            .split(/\s+/)
            .filter(Boolean)
            .map((id) => document.getElementById(id)?.textContent ?? '')
            .join(' ')
            .replace(/\s+/g, ' ')
            .trim(),
    );
const pageOverflow = (page: Page) =>
    page.evaluate(() => Math.max(document.documentElement.scrollWidth, document.body.scrollWidth) - window.innerWidth);
const backendCalls = async (method: string, p: string) => (await readFakes()).calls.filter((c) => c.method === method && c.path === p);
const PURCHASE = '/users/me/cosmetics/purchase';
const APPLY_PATH = '/users/me/cosmetics/nickname-color';
const LIST_PATH = '/users/me/cosmetics';

async function waitHydrated(locator: Locator) {
    await expect
        .poll(() => locator.first().evaluate((el) => Object.keys(el).some((k) => k.startsWith('__react'))), { message: '하이드레이션', timeout: 20_000 })
        .toBe(true);
}
async function rect(locator: Locator) {
    const b = await locator.first().boundingBox();
    if (!b) throw new Error('요소 위치를 읽지 못함');
    return b;
}
const statusTexts = (page: Page) =>
    page.getByRole('status').evaluateAll((els) => els.map((el) => (el as HTMLElement).innerText.replace(/\s+/g, ' ').trim()).filter(Boolean));
async function expectToast(page: Page, t: string) {
    await expect.poll(() => statusTexts(page), { message: `토스트 "${t}"`, timeout: 10_000, intervals: [100] }).toContain(t);
}
const headerBalance = (page: Page, n: number) =>
    expect(profileLink(page)).toHaveAccessibleName(new RegExp(`보유 ${n.toLocaleString('ko-KR')} 코인`), { timeout: 10_000 });

let boxSeq = 0;
/** 앵커에서 위로 올라가 처음 만나는, 테두리와 둥근 모서리가 있는 요소 */
async function boxOf(page: Page, anchor: Locator): Promise<Locator> {
    const key = `qa-nick-box-${++boxSeq}`;
    await expect(anchor.first()).toBeVisible({ timeout: 10_000 });
    await anchor.first().evaluate((el, key) => {
        for (let e = el.parentElement; e && e !== document.body; e = e.parentElement) {
            const s = getComputedStyle(e);
            if (parseFloat(s.borderTopWidth) > 0 && parseFloat(s.borderTopLeftRadius) > 0) {
                e.setAttribute('data-qa-box', key);
                return;
            }
        }
        throw new Error('상자를 찾지 못함');
    }, key);
    return page.locator(`[data-qa-box="${key}"]`);
}

/** 글자색과 겹친 배경으로 잰 대비 */
async function contrastOf(locator: Locator): Promise<number> {
    const { color, layers } = await locator.evaluate((el) => {
        const layers: string[] = [];
        for (let e: Element | null = el; e; e = e.parentElement) layers.push(getComputedStyle(e).backgroundColor);
        return { color: getComputedStyle(el).color, layers: layers.reverse() };
    });
    let [r, g, b] = [255, 255, 255];
    for (const layer of layers) {
        const [lr, lg, lb, la] = toSrgb(layer);
        if (la <= 0) continue;
        [r, g, b] = [lr * la + r * (1 - la), lg * la + g * (1 - la), lb * la + b * (1 - la)];
    }
    const [cr, cg, cb, ca] = toSrgb(color);
    return contrastRatio(`rgb(${cr * ca + r * (1 - ca)}, ${cg * ca + g * (1 - ca)}, ${cb * ca + b * (1 - ca)})`, `rgb(${r}, ${g}, ${b})`);
}

/** 그려진 원(폭·높이 size px, 둥근 모서리)의 배경색. 없으면 null */
const circleBg = (scope: Locator, size: number) =>
    scope.first().evaluate((root, size) => {
        for (const el of [root, ...Array.from(root.querySelectorAll('*'))]) {
            const r = el.getBoundingClientRect();
            const s = getComputedStyle(el);
            const radius = parseFloat(s.borderTopLeftRadius);
            const round = s.borderTopLeftRadius.endsWith('%') ? radius >= 50 : radius >= size / 2 - 1;
            if (Math.abs(r.width - size) > 2 || Math.abs(r.height - size) > 2 || !round) continue;
            return s.backgroundColor;
        }
        return null;
    }, size);

/** 범위 안(범위 자신 포함)에서 글이 닉네임과 정확히 같은, 가장 안쪽 보이는 요소들 */
const nickEls = (scope: Page | Locator, nickname: string) => {
    const test = `*[normalize-space(.)="${nickname}"][not(*[normalize-space(.)="${nickname}"])]`;
    return ('goto' in scope ? scope.locator(`xpath=//${test}`) : scope.locator(`xpath=descendant-or-self::${test}`)).filter({ visible: true });
};
/** 닉네임 글의 글자색 */
const nickColors = (scope: Page | Locator, nickname: string) => nickEls(scope, nickname).evaluateAll((els) => els.map((el) => getComputedStyle(el).color));

/**
 * 범위 안 닉네임들의 글자색을 본다. expected: 닉네임 -> 코드(그 색의 진한 값) 또는 null(색 없음, 어떤 컬러 값도 아님).
 * min: 닉네임별 최소 개수(기본 1). 색이 있으면 그 자리 바탕과 4.5:1 이상이다.
 */
async function expectNicknames(scope: Page | Locator, expected: Record<string, string | null>, min: Record<string, number> = {}, where = '') {
    for (const [nickname, code] of Object.entries(expected)) {
        const label = `${where} ${nickname}`.trim();
        const loc = nickEls(scope, nickname);
        await expect.poll(() => loc.count(), { message: `${label} 개수`, timeout: 10_000 }).toBeGreaterThanOrEqual(min[nickname] ?? 1);
        const colors = await nickColors(scope, nickname);
        for (const [i, color] of colors.entries()) {
            if (code) {
                expect(sameColor(color, inkOf(code)), `${label} #${i} 글자색 ${color}, 기대 ${nameOf(code)} ${inkOf(code)}`).toBe(true);
                const ratio = await contrastOf(loc.nth(i));
                expect(ratio, `${label} #${i} 대비 ${ratio.toFixed(2)}`).toBeGreaterThanOrEqual(4.5);
            } else {
                expect(
                    [...NOT_COLORS].some((hex) => sameColor(color, hex)),
                    `${label} #${i} 색 없음인데 컬러 값 ${color}`,
                ).toBe(false);
            }
        }
    }
}

// ═════════════════════════════════════════════════════════════
// 마이페이지 가짜 데이터
// ═════════════════════════════════════════════════════════════
interface MyOptions {
    /** 지금 쓰는 색(없으면 null) */
    selected?: string | null;
    /** 보유한 색. 기본은 지금 쓰는 색만 */
    owned?: string[];
    /** null이면 coinBalance 필드 없음 */
    balance?: number | null;
    /** 끄면 옛 백엔드(404, 내 정보에 필드 없음) */
    api?: boolean;
    tx?: FakeCoinTransaction[];
    extra?: Partial<FakeState>;
}

function myFakes({ selected = null, owned, balance = BALANCE, api = true, tx = OLD_TX, extra = {} }: MyOptions = {}): Partial<FakeState> {
    const have = owned ?? (selected ? [selected] : []);
    const user: Record<string, unknown> = {
        id: ME.id,
        nickname: ME.nickname,
        image: null,
        accounts: [{ provider: 'google', email: EMAIL }],
        attendance: [],
        ...(api ? { nicknameColor: selected, serviceTheme: 'MINT_TERMINAL' } : {}),
    };
    if (balance !== null) user.coinBalance = balance;
    return {
        redis: { 'token:refresh-e2e': 'access-e2e' },
        accessTokens: ['access-e2e'],
        studies: [],
        user,
        usersBackend: true,
        takenNicknames: [ME.nickname],
        coins: true,
        coinTransactions: tx,
        streakApi: true,
        streak: { state: 'ACTIVE', days: 18 },
        cosmeticsApi: api,
        cosmetics: { color: { selected, owned: have }, theme: { selected: 'MINT_TERMINAL', owned: ['MINT_TERMINAL'] } },
        ...extra,
    };
}

const nameHeading = (page: Page) => heading(page, ME.nickname, 2);

async function openMypage(page: Page, o: MyOptions = {}, width = 1280, height = 900) {
    await resetFakes(myFakes(o));
    await page.setViewportSize({ width, height });
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await signIn(page);
    await page.goto('/mypage');
    await expect(heading(page, '마이페이지', 1)).toBeVisible();
    await expect(nameHeading(page)).toBeVisible({ timeout: 15_000 });
    await waitHydrated(button(page, '닉네임 수정'));
}

/** 마이페이지를 열고 타일이 그려질 때까지 기다린다 */
async function openTile(page: Page, o: MyOptions = {}, width = 1280, height = 900) {
    await openMypage(page, o, width, height);
    const tile = tileOf(page);
    await expect(tile).toHaveCount(1, { timeout: 15_000 });
    await waitHydrated(tile);
    return tile;
}

/** 타일을 눌러 모달을 연다 */
async function openModal(page: Page, o: MyOptions = {}, width = 1280, height = 900) {
    const tile = await openTile(page, o, width, height);
    await tile.click();
    const d = modalOf(page);
    await expect(d).toBeVisible();
    await expect(radios(d)).toHaveCount(11);
    return { tile, d };
}

test.use({ actionTimeout: 5_000 });

// ═════════════════════════════════════════════════════════════
// 1. 타일(완료 조건 1)
// ═════════════════════════════════════════════════════════════
test.describe('1. 마이페이지 닉네임 컬러 타일', () => {
    for (const code of ['CRIMSON_PINK', 'MINT_CYAN', 'SUNSHINE_YELLOW']) {
        test(`${nameOf(code)}: 라벨·색 견본(6-1 값)·이름`, async ({ page }) => {
            const tile = await openTile(page, { selected: code });
            await expect(tile).toContainText(TILE_LABEL);
            await expect(tile).toContainText(nameOf(code));
            await expect(tile).toHaveAccessibleName(new RegExp(`^${TILE_LABEL}.*${nameOf(code)}.*변경하기$`));
            await expect(tile).toHaveAttribute('aria-haspopup', 'dialog');
            const bg = await circleBg(tile, 20);
            expect(bg, '견본 원').not.toBeNull();
            expect(sameColor(bg!, swatchOf(code)), `견본 ${bg} 기대 ${swatchOf(code)}`).toBe(true);
            expect((await rect(tile)).height, '타일 높이 44px 이상').toBeGreaterThanOrEqual(44);
        });
    }

    test('색이 없으면 "색 없음"과 윤곽 원(컬러 값이 아님)', async ({ page }) => {
        const tile = await openTile(page, { selected: null });
        await expect(tile).toContainText(NONE_NAME);
        await expect(tile).toHaveAccessibleName(new RegExp(`^${TILE_LABEL}.*${NONE_NAME}.*변경하기$`));
        const bg = await circleBg(tile, 20);
        if (bg) expect(SWATCHES.some((hex) => sameColor(bg, hex)), '견본 값이 아님').toBe(false);
    });

    test('1280px: 컬러 타일과 연속 학습 타일이 같은 줄에, 연속 학습 타일은 그대로 있다', async ({ page }) => {
        const tile = await openTile(page, { selected: 'LIME_GREEN' });
        const streak = text(page, '연속 학습');
        await expect(streak).toHaveCount(1);
        const a = await rect(tile);
        const b = await rect(streak);
        expect(Math.abs(a.y - b.y), '같은 줄').toBeLessThan(40);
        expect(a.x, '컬러 타일이 왼쪽').toBeLessThan(b.x);
    });

    test('누르면 모달이 열리고 Esc·[닫기]로 닫히며 포커스가 타일로 돌아온다(0.5초 뒤에도)', async ({ page }) => {
        const tile = await openTile(page, { selected: 'CLEAR_SKY' });
        for (const close of ['Escape', CLOSE]) {
            await tile.click();
            const d = modalOf(page);
            await expect(d).toBeVisible();
            await expect(d).toHaveAttribute('aria-modal', 'true');
            await expect(d.getByRole('heading', { name: TILE_LABEL, exact: true })).toBeVisible();
            if (close === 'Escape') await page.keyboard.press('Escape');
            else await button(d, CLOSE).click();
            await expect(d).toHaveCount(0);
            await expect(tile, close).toBeFocused({ timeout: 5_000 });
            await page.waitForTimeout(500);
            await expect(tile, `${close} 0.5초 뒤`).toBeFocused({ timeout: 100 });
        }
        expect(await backendCalls('POST', PURCHASE)).toEqual([]);
        expect(await backendCalls('PUT', APPLY_PATH)).toEqual([]);
    });

    test('키보드: Enter로 열린다', async ({ page }) => {
        const tile = await openTile(page, { selected: null });
        await tile.focus();
        await page.keyboard.press('Enter');
        await expect(modalOf(page)).toBeVisible();
    });
});

// ═════════════════════════════════════════════════════════════
// 2~4. 컬러 모달(완료 조건 2·3·4)
// ═════════════════════════════════════════════════════════════
test.describe('2. 모달의 11칸(색 없음 + 10종)', () => {
    test('색 없음이 첫 칸, 이어서 10종이 6-1 이름·견본 값 그대로 순서대로', async ({ page }) => {
        const { d } = await openModal(page, { selected: 'LIME_GREEN', owned: ['CRIMSON_PINK', 'LIME_GREEN'] });
        await expect(d.getByRole('radiogroup', { name: TILE_LABEL, exact: true })).toHaveCount(1);
        const names = await radios(d).evaluateAll((els) => els.map((el) => (el as HTMLElement).innerText.replace(/\s+/g, ' ').trim()));
        expect(names).toHaveLength(11);
        expect(names[0]).toContain(NONE_NAME);
        for (const [i, c] of COLORS.entries()) {
            expect(names[i + 1], `${i + 1}번째 칸`).toContain(c.name);
            const bg = await circleBg(radios(d).nth(i + 1), 32);
            expect(bg, `${c.name} 견본`).not.toBeNull();
            expect(sameColor(bg!, c.swatch), `${c.name} 견본 ${bg} 기대 ${c.swatch}(모달은 기획 값 그대로)`).toBe(true);
        }
    });

    test('상태 글: 쓰는 색 "사용 중"·산 색 "보유 중"·안 산 색 "1코인 구매", 색 없음은 보유(구매 아님)', async ({ page }) => {
        const { d } = await openModal(page, { selected: 'LIME_GREEN', owned: ['CRIMSON_PINK', 'LIME_GREEN'] });
        for (const c of COLORS) {
            const want = c.code === 'LIME_GREEN' ? IN_USE : c.code === 'CRIMSON_PINK' ? OWNED : BUY_STATE;
            const t = await shownText(radioOf(d, c.name));
            expect(t, c.name).toContain(want);
            for (const other of [IN_USE, OWNED, BUY_STATE].filter((s) => s !== want)) expect(t, `${c.name}에 ${other} 없음`).not.toContain(other);
        }
        expect(await shownText(radioOf(d, NONE_NAME))).toContain(OWNED);
        expect(await shownText(radioOf(d, NONE_NAME))).not.toContain(BUY_STATE);
        // 색만으로 구분하지 않는다: 쓰는 칸·안 산 칸에는 아이콘도 있다
        expect(await radioOf(d, '라임 그린').locator('svg').count(), '사용 중 아이콘').toBeGreaterThanOrEqual(1);
        expect(await radioOf(d, '탠저린 오렌지').locator('svg').count(), '구매 아이콘').toBeGreaterThanOrEqual(1);
        // 처음 열면 지금 쓰는 칸이 고른 칸이다
        await expect(radioOf(d, '라임 그린')).toHaveAttribute('aria-checked', 'true');
        await expect(radios(d).and(d.locator('[aria-checked="true"]'))).toHaveCount(1);
    });

    test('색이 없는 사용자: 색 없음이 "사용 중", 처음 포커스도 그 칸', async ({ page }) => {
        const { d } = await openModal(page, { selected: null, owned: ['CRIMSON_PINK'] });
        expect(await shownText(radioOf(d, NONE_NAME))).toContain(IN_USE);
        await expect(radioOf(d, NONE_NAME)).toHaveAttribute('aria-checked', 'true');
        await expect(radioOf(d, NONE_NAME)).toBeFocused();
        expect(await shownText(radioOf(d, '크림슨 핑크'))).toContain(OWNED);
    });

    test('모달을 열면 지금 쓰는 칸에 포커스, Tab은 그 칸 → [닫기] → 적용 버튼 → 처음 순서로 돈다(모달 밖으로 안 나감)', async ({ page }) => {
        const { d } = await openModal(page, { selected: 'CANDY_PINK', owned: ['CANDY_PINK', 'MINT_CYAN'] });
        await expect(radioOf(d, '캔디 핑크')).toBeFocused();
        const seen: string[] = [];
        const here = () =>
            page.evaluate(() => {
                const el = document.activeElement as HTMLElement | null;
                return el ? (el.getAttribute('role') === 'radio' ? 'radio' : (el.innerText || el.getAttribute('aria-label') || '').trim()) : '';
            });
        for (let i = 0; i < 4; i++) {
            await page.keyboard.press('Tab');
            seen.push(await here());
        }
        expect(seen).toEqual([CLOSE, IN_USE, 'radio', CLOSE]);
        await page.keyboard.press('Shift+Tab');
        expect(await here()).toBe('radio');
        await page.keyboard.press('Shift+Tab');
        expect(await here()).toBe(IN_USE);
    });

    test('방향키(←↑ 이전, →↓ 다음)·Home·End로 칸이 바뀌고 바로 고른 칸이 된다', async ({ page }) => {
        const { d } = await openModal(page, { selected: 'LIME_GREEN', owned: ['LIME_GREEN'] });
        const checked = () => d.locator('[role="radio"][aria-checked="true"]').evaluateAll((els) => els.map((e) => (e as HTMLElement).innerText));
        await page.keyboard.press('ArrowRight');
        expect(await checked()).toHaveLength(1);
        expect((await checked())[0]).toContain('브라이트 에메랄드');
        await page.keyboard.press('ArrowDown');
        expect((await checked())[0]).toContain('클리어 스카이');
        await page.keyboard.press('ArrowLeft');
        expect((await checked())[0]).toContain('브라이트 에메랄드');
        await page.keyboard.press('ArrowUp');
        expect((await checked())[0]).toContain('라임 그린');
        await page.keyboard.press('End');
        expect((await checked())[0]).toContain('민트 시안');
        await page.keyboard.press('Home');
        expect((await checked())[0]).toContain(NONE_NAME);
        await expect(radioOf(d, NONE_NAME)).toBeFocused();
        // 고른 칸만 Tab 대상
        expect(await radios(d).evaluateAll((els) => els.filter((e) => (e as HTMLElement).tabIndex >= 0).length)).toBe(1);
    });

    test('하단 버튼: 쓰는 색 "사용 중"(꺼짐)·산 색 "선택한 컬러 적용"·안 산 색 "1코인으로 구매 및 적용"(+차감 안내 줄)·색 없음 "선택한 컬러 적용"', async ({ page }) => {
        const { d } = await openModal(page, { selected: 'LIME_GREEN', owned: ['CRIMSON_PINK', 'LIME_GREEN'] });
        await expect(applyOf(d)).toHaveCount(1);
        await expect(applyOf(d)).toHaveText(IN_USE);
        expect(await isOff(applyOf(d))).toBe(true);
        expect(await applyOf(d).evaluate((el) => (el as HTMLButtonElement).disabled), 'disabled 속성이 아님').toBe(false);
        await expect(text(d, COST_NOTE)).toHaveCount(0);
        await radioOf(d, '크림슨 핑크').click();
        await expect(applyOf(d)).toHaveText(APPLY);
        expect(await isOff(applyOf(d))).toBe(false);
        await expect(text(d, COST_NOTE)).toHaveCount(0);
        await radioOf(d, '민트 시안').click();
        await expect(applyOf(d)).toHaveText(BUY);
        expect(await isOff(applyOf(d))).toBe(false);
        await expect(text(d, COST_NOTE)).toBeVisible();
        await radioOf(d, NONE_NAME).click();
        await expect(applyOf(d)).toHaveText(APPLY);
        await expect(text(d, COST_NOTE)).toHaveCount(0);
        // 칸을 골라도 요청은 없다
        expect(await backendCalls('POST', PURCHASE)).toEqual([]);
        expect(await backendCalls('PUT', APPLY_PATH)).toEqual([]);
    });

    test('미리보기 줄: 내 닉네임이 고른 칸의 진한 글자값으로(10색 모두), 색 없음이면 컬러 값이 아님', async ({ page }) => {
        const { d } = await openModal(page, { selected: null });
        await expect(text(d, PREVIEW)).toBeVisible();
        for (const c of COLORS) {
            await radioOf(d, c.name).click();
            const colors = await nickColors(d, ME.nickname);
            expect(colors, `${c.name} 미리보기 닉네임`).toHaveLength(1);
            expect(sameColor(colors[0], c.ink), `${c.name} 미리보기 ${colors[0]} 기대 ${c.ink}`).toBe(true);
        }
        await radioOf(d, NONE_NAME).click();
        const none = await nickColors(d, ME.nickname);
        expect([...INKS, ...SWATCHES].some((hex) => sameColor(none[0], hex)), '색 없음 미리보기').toBe(false);
    });
});

// ═════════════════════════════════════════════════════════════
// 5. 구매·적용 성공
// ═════════════════════════════════════════════════════════════
test.describe('5. 구매·적용', () => {
    test('구매: 두 번 눌러도 요청 한 번, "처리하는 중…", 성공 시 닫힘·토스트·잔액 −1·타일·코인 내역·헤더 닉네임 색, 새로고침 뒤에도 유지', async ({ page }) => {
        const { tile, d } = await openModal(page, { selected: 'CRIMSON_PINK', extra: { delays: { 'POST /users/me/cosmetics/purchase': 1_500 } } });
        await page.evaluate(() => ((window as unknown as { __qaMark: number }).__qaMark = 1));
        await headerBalance(page, BALANCE);
        await radioOf(d, '클리어 스카이').click();
        const buy = applyOf(d);
        await expect(buy).toHaveText(BUY);
        await buy.dblclick();
        await expect(applyOf(d)).toHaveText(BUSY, { timeout: 1_000 });
        expect(await isOff(applyOf(d)), '처리 중에는 꺼짐').toBe(true);
        await expect(d).toHaveCount(0, { timeout: 10_000 });
        const calls = await backendCalls('POST', PURCHASE);
        expect(calls, '구매 요청 한 번').toHaveLength(1);
        expect(calls[0].body).toEqual({ kind: 'NICKNAME_COLOR', code: 'CLEAR_SKY' });
        await expectToast(page, TOAST);
        await headerBalance(page, BALANCE - 1);
        await expect(tile).toContainText('클리어 스카이');
        await expect(tile).toHaveAccessibleName(/클리어 스카이/);
        expect(sameColor((await circleBg(tile, 20))!, swatchOf('CLEAR_SKY'))).toBe(true);
        await expect(tile, '포커스는 타일로').toBeFocused({ timeout: 5_000 });
        await expectNicknames(profileLink(page), { [ME.nickname]: 'CLEAR_SKY' }, {}, '헤더(새로고침 없이)');
        await expectNicknames(page.locator('main'), { [ME.nickname]: 'CLEAR_SKY' }, {}, '마이페이지(새로고침 없이)');
        // 코인 내역: 새로고침 없이 "닉네임 컬러 구매" −1, "코인 사용"이 아님
        const history = await boxOf(page, heading(page, HISTORY_TITLE));
        const row = history.getByRole('listitem').filter({ hasText: PURCHASE_REASON });
        await expect(row).toHaveCount(1, { timeout: 10_000 });
        await expect(row).toContainText(/[−-]1(?!\d)/);
        await expect(history.getByText('코인 사용')).toHaveCount(0);
        expect(await page.evaluate(() => (window as unknown as { __qaMark?: number }).__qaMark), '새로고침 없음').toBe(1);
        // 새로고침 뒤에도 유지
        await page.reload();
        await expect(nameHeading(page)).toBeVisible({ timeout: 15_000 });
        await expect(tileOf(page)).toContainText('클리어 스카이', { timeout: 15_000 });
        await headerBalance(page, BALANCE - 1);
        await expectNicknames(profileLink(page), { [ME.nickname]: 'CLEAR_SKY' }, {}, '헤더(새로고침 뒤)');
        const fakes = await readFakes();
        expect((fakes.user as { coinBalance: number }).coinBalance).toBe(BALANCE - 1);
    });

    test('잔액이 정확히 1이면 구매되고 0이 된다', async ({ page }) => {
        const { d } = await openModal(page, { selected: null, balance: 1 });
        await radioOf(d, '민트 시안').click();
        expect(await isOff(applyOf(d))).toBe(false);
        await applyOf(d).click();
        await expect(d).toHaveCount(0, { timeout: 10_000 });
        await headerBalance(page, 0);
        await expect(tileOf(page)).toContainText('민트 시안');
    });

    test('보유한 색 적용: 잔액 그대로, 구매 요청 없음, 적용 요청 본문 { code }, 토스트, 새로고침 뒤에도 유지', async ({ page }) => {
        const { tile, d } = await openModal(page, { selected: 'LIME_GREEN', owned: ['CRIMSON_PINK', 'LIME_GREEN'] });
        await radioOf(d, '크림슨 핑크').click();
        await applyOf(d).dblclick();
        await expect(d).toHaveCount(0, { timeout: 10_000 });
        await expectToast(page, TOAST);
        await expect(tile).toContainText('크림슨 핑크');
        await headerBalance(page, BALANCE);
        expect(await backendCalls('POST', PURCHASE), '구매 요청 없음').toEqual([]);
        const puts = await backendCalls('PUT', APPLY_PATH);
        expect(puts, '적용 요청 한 번').toHaveLength(1);
        expect(puts[0].body).toEqual({ code: 'CRIMSON_PINK' });
        expect(((await readFakes()).user as { coinBalance: number }).coinBalance).toBe(BALANCE);
        await expectNicknames(profileLink(page), { [ME.nickname]: 'CRIMSON_PINK' });
        await page.reload();
        await expect(tileOf(page)).toContainText('크림슨 핑크', { timeout: 15_000 });
        await expectNicknames(profileLink(page), { [ME.nickname]: 'CRIMSON_PINK' });
    });

    test('색 없음 적용: 요청 본문 { code: null }, 잔액 그대로, 타일 "색 없음", 닉네임은 컬러 값이 아님', async ({ page }) => {
        const { tile, d } = await openModal(page, { selected: 'LIME_GREEN', owned: ['LIME_GREEN'] });
        await radioOf(d, NONE_NAME).click();
        await expect(applyOf(d)).toHaveText(APPLY);
        await applyOf(d).click();
        await expect(d).toHaveCount(0, { timeout: 10_000 });
        const puts = await backendCalls('PUT', APPLY_PATH);
        expect(puts).toHaveLength(1);
        expect(puts[0].body).toEqual({ code: null });
        expect(await backendCalls('POST', PURCHASE)).toEqual([]);
        await expect(tile).toContainText(NONE_NAME);
        await headerBalance(page, BALANCE);
        await expectNicknames(profileLink(page), { [ME.nickname]: null });
    });

    test('이미 가진 색을 산 색으로 되돌려도 추가 차감이 없다(A 구매 → B로 적용 → A로 적용)', async ({ page }) => {
        const { d } = await openModal(page, { selected: null, owned: ['CANDY_PINK'] });
        await radioOf(d, '라임 그린').click();
        await applyOf(d).click();
        await expect(d).toHaveCount(0, { timeout: 10_000 });
        await headerBalance(page, BALANCE - 1);
        await tileOf(page).click();
        const d2 = modalOf(page);
        await expect(d2).toBeVisible();
        expect(await shownText(radioOf(d2, '라임 그린'))).toContain(IN_USE);
        await radioOf(d2, '캔디 핑크').click();
        await applyOf(d2).click();
        await expect(d2).toHaveCount(0, { timeout: 10_000 });
        await tileOf(page).click();
        const d3 = modalOf(page);
        await radioOf(d3, '라임 그린').click();
        await expect(applyOf(d3), '이미 산 색은 구매가 아니라 적용').toHaveText(APPLY);
        await applyOf(d3).click();
        await expect(d3).toHaveCount(0, { timeout: 10_000 });
        await headerBalance(page, BALANCE - 1);
        expect(await backendCalls('POST', PURCHASE)).toHaveLength(1);
    });
});

// ═════════════════════════════════════════════════════════════
// 6. 잔액 부족
// ═════════════════════════════════════════════════════════════
test.describe('6. 잔액 부족', () => {
    test('잔액 0: 안 산 색의 구매 버튼은 aria-disabled·"코인이 부족해요." 설명(빨강 아님), Tab이 닿고 눌러도 요청 없음, 산 색 적용은 눌린다', async ({ page }) => {
        const { d } = await openModal(page, { selected: 'LIME_GREEN', owned: ['CRIMSON_PINK', 'LIME_GREEN'], balance: 0 });
        await radioOf(d, '민트 시안').click();
        const buy = applyOf(d);
        await expect(buy).toHaveText(BUY);
        await expect.poll(() => isOff(buy)).toBe(true);
        expect(await buy.evaluate((el) => (el as HTMLButtonElement).disabled), 'disabled 속성이 아님').toBe(false);
        await expect(text(d, LOW)).toHaveCount(1);
        await expect(text(d, LOW)).toBeVisible();
        expect(await described(buy)).toContain(LOW);
        const lowColor = await text(d, LOW).evaluate((el) => getComputedStyle(el).color);
        const [r, g, b] = toSrgb(lowColor);
        expect(r > 150 && g < 100 && b < 100, `빨강이 아닌 색 ${lowColor}`).toBe(false);
        await page.keyboard.press('Tab');
        await page.keyboard.press('Tab');
        await expect(buy, 'Tab으로 구매 버튼에 닿음').toBeFocused();
        await buy.click({ force: true });
        await page.keyboard.press('Enter');
        await page.waitForTimeout(500);
        expect(await backendCalls('POST', PURCHASE)).toEqual([]);
        await expect(d).toBeVisible();
        // 산 색 적용은 잔액과 상관없이 눌린다
        await radioOf(d, '크림슨 핑크').click();
        await expect(applyOf(d)).toHaveText(APPLY);
        expect(await isOff(applyOf(d))).toBe(false);
        await expect(text(d, LOW)).toHaveCount(0);
        await applyOf(d).click();
        await expect(d).toHaveCount(0, { timeout: 10_000 });
        await expect(tileOf(page)).toContainText('크림슨 핑크');
    });

    test('잔액을 모를 때(내 정보에 coinBalance 없음): 구매 버튼이 켜져 있고, 409면 "코인이 부족해요." 줄이 한 번 나오며 role=alert가 아니고 잔액을 다시 읽는다', async ({ page }) => {
        const { d } = await openModal(page, { selected: null, balance: null });
        await radioOf(d, '민트 시안').click();
        const buy = applyOf(d);
        expect(await isOff(buy)).toBe(false);
        const before = (await backendCalls('GET', '/users/me')).length;
        await buy.click();
        await expect(text(d, LOW)).toHaveCount(1, { timeout: 10_000 });
        await expect(d.getByRole('alert').filter({ hasText: LOW })).toHaveCount(0);
        await expect(d).toBeVisible();
        expect((await backendCalls('POST', PURCHASE)).length).toBe(1);
        await expect.poll(async () => (await backendCalls('GET', '/users/me')).length, { message: '내 정보를 다시 읽음' }).toBeGreaterThan(before);
        await expect(tileOf(page)).toContainText(NONE_NAME);
    });

    test('잔액이 충분하다고 알았는데 서버가 409: 같은 줄, 잔액·적용 색 그대로, 다시 읽음', async ({ page }) => {
        const { d } = await openModal(page, { selected: 'LIME_GREEN', extra: { errors: { 'POST /users/me/cosmetics/purchase': nest(409, LOW) } } });
        await radioOf(d, '클리어 스카이').click();
        const before = (await backendCalls('GET', '/users/me')).length;
        await applyOf(d).click();
        await expect(text(d, LOW)).toHaveCount(1, { timeout: 10_000 });
        await expect(d.getByRole('alert')).toHaveCount(0);
        await expect.poll(async () => (await backendCalls('GET', '/users/me')).length).toBeGreaterThan(before);
        await headerBalance(page, BALANCE);
        await expect(tileOf(page)).toContainText('라임 그린');
    });
});

// ═════════════════════════════════════════════════════════════
// 7. 실패
// ═════════════════════════════════════════════════════════════
test.describe('7. 실패', () => {
    for (const [name, extra] of [
        ['서버 500', { errors: { 'POST /users/me/cosmetics/purchase': nest(500) } }],
        ['네트워크 끊김', { failures: { '/users/me/cosmetics/purchase': 'drop' as const } }],
    ] as [string, Partial<FakeState>][]) {
        test(`구매 ${name}: role=alert 오류 줄, 잔액·적용 색 그대로, 모달 유지, 다시 누를 수 있다`, async ({ page }) => {
            const { tile, d } = await openModal(page, { selected: 'LIME_GREEN', extra });
            await radioOf(d, '클리어 스카이').click();
            await applyOf(d).click();
            await expect(d.getByRole('alert')).toHaveText(FAILED, { timeout: 10_000 });
            await expect(d).toBeVisible();
            await headerBalance(page, BALANCE);
            await expect(tile).toContainText('라임 그린');
            expect(await isOff(applyOf(d)), '다시 누를 수 있음').toBe(false);
            await expect(applyOf(d)).toHaveText(BUY);
            expect(await shownText(radioOf(d, '클리어 스카이'))).toContain(BUY_STATE);
            expect(await shownText(radioOf(d, '라임 그린'))).toContain(IN_USE);
            // 고쳐지면 같은 모달에서 다시 눌러 성공한다
            await patchFakes({ errors: { 'POST /users/me/cosmetics/purchase': null }, failures: { '/users/me/cosmetics/purchase': null } });
            await applyOf(d).click();
            await expect(d).toHaveCount(0, { timeout: 10_000 });
            await expect(tile).toContainText('클리어 스카이');
            await headerBalance(page, BALANCE - 1);
        });
    }

    test('보유한 색 적용 실패(500): 오류 줄, 적용 색 그대로, 잔액 그대로', async ({ page }) => {
        const { tile, d } = await openModal(page, {
            selected: 'LIME_GREEN',
            owned: ['CRIMSON_PINK', 'LIME_GREEN'],
            extra: { errors: { 'PUT /users/me/cosmetics/nickname-color': nest(500) } },
        });
        await radioOf(d, '크림슨 핑크').click();
        await applyOf(d).click();
        await expect(d.getByRole('alert')).toBeVisible({ timeout: 10_000 });
        await expect(d).toBeVisible();
        await expect(tile).toContainText('라임 그린');
        await headerBalance(page, BALANCE);
        expect(await isOff(applyOf(d))).toBe(false);
    });
});

// ═════════════════════════════════════════════════════════════
// 11~12. 읽기 실패·구버전(완료 조건 11·12)
// ═════════════════════════════════════════════════════════════
test.describe('11. 읽기 실패·읽는 중', () => {
    test('읽는 중에는 타일이 아직 없고(자리표시), 읽히면 그려진다', async ({ page }) => {
        await resetFakes(myFakes({ selected: 'LIME_GREEN', extra: { delays: { 'GET /users/me/cosmetics': 2_500 } } }));
        await page.setViewportSize({ width: 1280, height: 900 });
        await signIn(page);
        await page.goto('/mypage');
        await expect(nameHeading(page)).toBeVisible({ timeout: 15_000 });
        await expect(tileOf(page)).toHaveCount(0);
        await expect(text(page, TILE_FAILED)).toHaveCount(0);
        await expect(tileOf(page)).toHaveCount(1, { timeout: 10_000 });
    });

    for (const code of [500, 503]) {
        test(`읽기 ${code}: 타일에 "불러오지 못했어요."와 [다시 시도], 다른 카드는 그대로, [다시 시도]로 복구`, async ({ page }) => {
            await openMypage(page, { selected: 'LIME_GREEN', extra: { errors: { 'GET /users/me/cosmetics': nest(code) } } });
            await expect(text(page, TILE_FAILED)).toBeVisible({ timeout: 15_000 });
            await expect(tileOf(page)).toHaveCount(0);
            const retry = button(page, RETRY);
            await expect(retry).toHaveCount(1);
            // 다른 카드는 영향 없음
            await expect(nameHeading(page)).toBeVisible();
            await expect(heading(page, HISTORY_TITLE)).toBeVisible();
            await expect(text(page, EMAIL)).toBeVisible();
            await expect(text(page, '연속 학습')).toBeVisible();
            await waitHydrated(retry);
            await patchFakes({ errors: { 'GET /users/me/cosmetics': null } });
            await retry.click();
            await expect(tileOf(page)).toContainText('라임 그린', { timeout: 10_000 });
            await expect(text(page, TILE_FAILED)).toHaveCount(0);
        });
    }
});

test.describe('12. 구버전 백엔드(새 응답 없음)', () => {
    test('타일이 없고 "닉네임 컬러"도 없고 오류 글도 없으며 닉네임은 지금 모습 그대로다', async ({ page }) => {
        await openMypage(page, { api: false });
        await page.waitForTimeout(1_000);
        await expect(tileOf(page)).toHaveCount(0);
        await expect(page.getByText(TILE_LABEL)).toHaveCount(0);
        await expect(text(page, TILE_FAILED)).toHaveCount(0);
        await expect(page.getByRole('alert').filter({ hasText: /\S/ })).toHaveCount(0);
        await expect(nameHeading(page)).toBeVisible();
        await expect(heading(page, HISTORY_TITLE)).toBeVisible();
        await expect(text(page, '연속 학습')).toBeVisible();
        await expectNicknames(profileLink(page), { [ME.nickname]: null });
        await expectNicknames(page.locator('main'), { [ME.nickname]: null });
    });
});

// ═════════════════════════════════════════════════════════════
// 14·10. 코인 내역 이유 글·탈퇴 모달 문구
// ═════════════════════════════════════════════════════════════
test.describe('14. 코인 내역', () => {
    test('이유 NICKNAME_COLOR_PURCHASE는 "닉네임 컬러 구매"·"−1"이고 "코인 사용"이 아니다', async ({ page }) => {
        await openMypage(page, { selected: 'CLEAR_SKY', balance: 23, tx: [txRow('tx-2', -1, 'NICKNAME_COLOR_PURCHASE', 23, 5), ...OLD_TX] });
        const card = await boxOf(page, heading(page, HISTORY_TITLE));
        const row = card.getByRole('listitem').filter({ hasText: PURCHASE_REASON });
        await expect(row).toHaveCount(1, { timeout: 10_000 });
        await expect(row).toContainText(/[−-]1(?!\d)/);
        await expect(card.getByText('코인 사용')).toHaveCount(0);
    });
});

test.describe('10. 탈퇴 모달 문구', () => {
    for (const api of [true, false]) {
        test(`구매한 컬러·테마가 함께 사라지고 환불되지 않는다는 문구(${api ? '새 백엔드' : '구버전'}), 설명으로도 읽힌다`, async ({ page }) => {
            await openMypage(page, { selected: api ? 'LIME_GREEN' : null, api });
            const trigger = button(page, WITHDRAW);
            await waitHydrated(trigger);
            const dialog = page.getByRole('dialog', { name: WITHDRAW_TITLE, exact: true }).or(page.getByRole('alertdialog', { name: WITHDRAW_TITLE, exact: true }));
            await expect(async () => {
                await trigger.click();
                await expect(dialog).toBeVisible({ timeout: 1_500 });
            }).toPass({ timeout: 15_000 });
            await expect(text(dialog, DIALOG_COIN_NOTE)).toBeVisible();
            await expect(text(dialog, DIALOG_DESC)).toBeVisible();
            await expect(dialog).toHaveAccessibleDescription(`${DIALOG_DESC} ${DIALOG_COIN_NOTE}`);
        });
    }
});

// ═════════════════════════════════════════════════════════════
// 13. 320px
// ═════════════════════════════════════════════════════════════
test.describe('13. 320px', () => {
    test('타일: 가로 스크롤 없음, 한 줄에 하나(컬러 → 연속 학습 순), 높이 44px 이상', async ({ page }) => {
        const tile = await openTile(page, { selected: 'BRIGHT_EMERALD' }, 320, 568);
        expect(await pageOverflow(page)).toBeLessThanOrEqual(0);
        const a = await rect(tile);
        const b = await rect(text(page, '연속 학습'));
        expect(a.y, '컬러 타일이 위').toBeLessThan(b.y);
        expect(a.x + a.width, '타일이 화면 안').toBeLessThanOrEqual(320 + 0.5);
        expect(a.height).toBeGreaterThanOrEqual(44);
        await expect(tile).toContainText('브라이트 에메랄드');
    });

    test('모달: 가로 스크롤 없음, 11칸이 줄바꿈되고 이름이 잘리지 않으며 칸 44px 이상, 하단 버튼이 겹치지 않고 화면 안에 보인다', async ({ page }) => {
        const { d } = await openModal(page, { selected: 'LIME_GREEN', owned: ['LIME_GREEN'] }, 320, 568);
        expect(await pageOverflow(page)).toBeLessThanOrEqual(0);
        const dr = await rect(d);
        expect(dr.x).toBeGreaterThanOrEqual(-0.5);
        expect(dr.x + dr.width).toBeLessThanOrEqual(320 + 0.5);
        const ys = new Set<number>();
        for (const [i, c] of [{ name: NONE_NAME }, ...COLORS].entries()) {
            const radio = radios(d).nth(i);
            await radio.scrollIntoViewIfNeeded();
            const r = await rect(radio);
            ys.add(Math.round(r.y + (await d.evaluate((el) => el.scrollTop))));
            expect(r.width, `${c.name} 폭`).toBeGreaterThanOrEqual(44);
            expect(r.height, `${c.name} 높이`).toBeGreaterThanOrEqual(44);
            expect(r.x, `${c.name} 왼쪽`).toBeGreaterThanOrEqual(dr.x - 0.5);
            expect(r.x + r.width, `${c.name} 오른쪽`).toBeLessThanOrEqual(dr.x + dr.width + 0.5);
            const clipped = await radio.evaluate((el) =>
                Array.from(el.querySelectorAll('*')).filter((e) => {
                    const x = e as HTMLElement;
                    return x.innerText?.trim() && x.scrollWidth > x.clientWidth + 1 && getComputedStyle(x).overflow !== 'visible';
                }).length,
            );
            expect(clipped, `${c.name} 글이 잘림`).toBe(0);
            const box = await radio.boundingBox();
            const over = await radio.evaluate((el, w) => Array.from(el.querySelectorAll('*')).some((e) => e.getBoundingClientRect().right > w + 0.5), box!.x + box!.width);
            expect(over, `${c.name} 안 글이 칸 밖으로 넘침`).toBe(false);
        }
        expect(ys.size, '여러 줄로 줄바꿈').toBeGreaterThanOrEqual(3);
        // 하단 버튼: 겹치지 않고 높이 44px 이상, 글이 잘리지 않음
        await radioOf(d, '민트 시안').click();
        const apply = applyOf(d);
        const close = button(d, CLOSE);
        await expect(apply).toBeVisible();
        const ar = await rect(apply);
        const cr = await rect(close);
        expect(ar.height).toBeGreaterThanOrEqual(44);
        expect(cr.height).toBeGreaterThanOrEqual(44);
        const overlap = !(ar.x + ar.width <= cr.x || cr.x + cr.width <= ar.x || ar.y + ar.height <= cr.y || cr.y + cr.height <= ar.y);
        expect(overlap, '버튼이 겹침').toBe(false);
        expect(await apply.evaluate((el) => el.scrollWidth <= el.clientWidth + 1 && el.scrollHeight <= el.clientHeight + 1), '적용 버튼 글이 잘림').toBe(true);
        // 낮은 폰에서도 버튼이 스크롤 없이 보인다(하단 고정)
        await d.evaluate((el) => el.scrollTo(0, 0));
        const top = await rect(apply);
        expect(top.y + top.height, '적용 버튼이 화면 안').toBeLessThanOrEqual(568 + 0.5);
        expect(top.y).toBeGreaterThanOrEqual(0);
        expect(await pageOverflow(page)).toBeLessThanOrEqual(0);
    });
});

// ═════════════════════════════════════════════════════════════
// 8·9. 닉네임이 보이는 모든 곳의 색
// ═════════════════════════════════════════════════════════════
const S = 'study-1';
const Q = 'deeps-1';
const Q_ONGOING = 'deeps-2';
const STUDY = `/study/${S}`;
const QUIZ = `${STUDY}/quiz/${Q}`;
const tabUrl = (name: string) => `${STUDY}?tab=${encodeURIComponent(name)}`;
const TITLE = '컬러 문제 (테스트)';
const ONGOING_TITLE = '진행 문제 (테스트)';
const MY_TEXT = '내 답변 글 (테스트)';
const A_TEXT = '준호 답변 글 (테스트)';
const B_TEXT = '하린 답변 글 (테스트)';
const C1 = '출제자 댓글 (테스트)';
const R1 = '하린 답글 (테스트)';
const C2 = '내 댓글 (테스트)';
const C3 = '준호 댓글 (테스트)';
const iso = (ms: number) => new Date(Date.now() + ms).toISOString();
const kstDate = (ms: number) => new Date(Date.now() + ms + 9 * HOUR).toISOString().slice(0, 10);

/** 닉네임 → 색 코드(null은 색 없음). 내 색은 내 정보와 멤버 목록 둘 다에 들어간다 */
const WORLD_COLORS: Record<string, string | null> = {
    [ME.nickname]: 'CRIMSON_PINK',
    [HOST.nickname]: 'TANGERINE_ORANGE',
    [A.nickname]: 'SUNSHINE_YELLOW',
    [B.nickname]: null,
};
/** 10색을 하나씩 가진 멤버(컬러1~컬러10) + 모르는 코드를 가진 멤버 */
const PALETTE_PEOPLE: (Who & { code: string | null })[] = [
    ...COLORS.map((c, i) => ({ id: `user-c${i + 1}`, nickname: `컬러${i + 1} (테스트)`, code: c.code })),
    { id: 'user-unknown', nickname: '미지 (테스트)', code: 'RAINBOW_SPARKLE' },
];

interface WorldOptions {
    /** 내가 방장 */
    host?: boolean;
    /** 10색 멤버를 더한다 */
    palette?: boolean;
    /** 색 필드 없는 옛 백엔드 응답 */
    old?: boolean;
    extra?: Partial<FakeState>;
}

function worldFakes({ host = false, palette = false, old = false, extra = {} }: WorldOptions = {}): Partial<FakeState> {
    const col = (who: Who): { nicknameColor?: string | null } => (old ? {} : { nicknameColor: WORLD_COLORS[who.nickname] ?? null });
    const study = {
        id: S,
        title: '컬러 스터디 (테스트)',
        description: '설명 (테스트)',
        rule: '',
        status: 'IN_PROGRESS',
        startDate: kstDate(-30 * DAY),
        endDate: kstDate(30 * DAY),
        currentMemberCount: 4 + (palette ? PALETTE_PEOPLE.length : 0),
        maxMemberCount: 30,
        tags: ['테스트'],
        hasPassword: false,
        hostId: host ? ME.id : HOST.id,
        isHost: host,
    };
    const memberOf = (who: Who, likes: number, color: { nicknameColor?: string | null }, isHost: boolean) => ({
        ...memberBody({ id: who.id, nickname: who.nickname, isHost, likes }),
        ...color,
    });
    const people = [ME, HOST, A, B];
    const members = [
        ...people.map((who, i) => memberOf(who, 40 - i, col(who), (host ? ME : HOST).id === who.id)),
        ...(palette ? PALETTE_PEOPLE.map((p, i) => memberOf(p, 10 - i, old ? {} : { nicknameColor: p.code }, false)) : []),
    ];
    const creatorOf = (who: Who) => ({ nickname: who.nickname, profileImageUrl: '', ...col(who) });
    const detail = (id: string, title: string, expiresIn: number, who: Who) => ({
        id,
        title,
        description: '<p>문제 본문 (테스트)</p>',
        durationSeconds: 3 * 24 * 60 * 60,
        createdAt: iso(expiresIn - 3 * DAY),
        expiredAt: iso(expiresIn),
        hint: null,
        myAnswerStatus: 'NOT_SUBMITTED',
        isCreatedByMe: false,
        hasAnswers: id === Q,
        creator: creatorOf(who),
        explanation: '<p>해설 (테스트)</p>',
        ...quizTypeRaw({ type: 'SUBJECTIVE', choices: [], correct: [], ox: true, guide: null, template: null }),
    });
    const listItem = (id: string, title: string, expiresIn: number, who: Who) => ({
        id,
        title,
        creator: creatorOf(who),
        createdAt: iso(expiresIn - 3 * DAY),
        expiredAt: iso(expiresIn),
        isSubmitted: id === Q,
        isCreator: false,
        submittedCount: 3,
        type: 'SUBJECTIVE',
        myResult: null,
    });
    const answer = (who: Who, content: string, minutesAgo: number): FakeAnswer => ({
        answerId: `a-${who.id}`,
        authorId: who.id,
        author: { nickname: who.nickname, image: '', ...col(who) },
        content: `<p>${content}</p>`,
        likedBy: [],
        createdAt: iso(-minutesAgo * MIN),
        [F.selectedChoiceIndexes]: [],
        [F.selectedOx]: null,
    });
    let seq = 0;
    const comment = (on: Who, author: Who, content: string, minutesAgo: number, parent?: FakeComment): FakeComment =>
        fakeComment({
            id: uuid(++seq),
            answerId: `a-${on.id}`,
            author: { ...author, image: '', ...col(author) },
            parentId: parent?.id ?? null,
            content,
            createdAt: iso(-minutesAgo * MIN),
        }) as FakeComment;
    const c1 = comment(A, HOST, C1, 50);
    const comments = [c1, comment(A, B, R1, 45, c1), comment(A, ME, C2, 40), comment(ME, A, C3, 35)];
    return {
        redis: { 'token:refresh-e2e': 'access-e2e' },
        accessTokens: ['access-e2e'],
        studies: [study],
        user: {
            id: ME.id,
            nickname: ME.nickname,
            image: null,
            accounts: [{ provider: 'google', email: EMAIL }],
            attendance: [],
            coinBalance: BALANCE,
            ...(old ? {} : { nicknameColor: WORLD_COLORS[ME.nickname], serviceTheme: 'MINT_TERMINAL' }),
        },
        usersBackend: true,
        takenNicknames: [ME.nickname],
        coins: true,
        coinTransactions: OLD_TX,
        cosmeticsApi: !old,
        cosmetics: { color: { selected: WORLD_COLORS[ME.nickname], owned: ['CRIMSON_PINK'] }, theme: { selected: 'MINT_TERMINAL', owned: ['MINT_TERMINAL'] } },
        responses: {
            [`/studies/${S}`]: study,
            [`/studies/${S}/preview`]: study,
            [`/studies/${S}/members`]: members,
            [`/studies/${S}/deeps`]: [listItem(Q, TITLE, -HOUR, HOST), listItem(Q_ONGOING, ONGOING_TITLE, 5 * HOUR, A)],
            [`/studies/${S}/deeps/${Q}`]: detail(Q, TITLE, -HOUR, HOST),
            [`/studies/${S}/deeps/${Q_ONGOING}`]: detail(Q_ONGOING, ONGOING_TITLE, 5 * HOUR, A),
        },
        answersBackend: true,
        deepsBackend: true,
        quizTypes: true,
        answers: { [Q]: [answer(ME, MY_TEXT, 200), answer(A, A_TEXT, 180), answer(B, B_TEXT, 170)], [Q_ONGOING]: [] },
        lateHints: true,
        hints: { [Q]: [], [Q_ONGOING]: [] },
        lateChoices: {},
        answerComments: true,
        comments: { [Q]: comments },
        deepsCreatorIds: { [Q]: HOST.id },
        ...extra,
    };
}

async function openWorld(page: Page, url: string, headingName: string, o: WorldOptions = {}, width = 1280, height = 900) {
    await resetFakes(worldFakes(o));
    await page.setViewportSize({ width, height });
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await signIn(page);
    await page.goto(url);
    const title = heading(page, headingName).first();
    await expect(title).toBeVisible({ timeout: 15_000 });
    await waitHydrated(title);
}

const section = (page: Page, headingName: string) => boxOf(page, heading(page, headingName));
const oldColor = (who: Who) => (WORLD_COLORS[who.nickname] === null ? null : WORLD_COLORS[who.nickname]);
const colored = (...who: Who[]) => Object.fromEntries(who.map((w) => [w.nickname, oldColor(w)]));
/** 답변 항목: 답변 글에서 가장 가까운 li, 없으면 테두리 있는 조상 */
async function itemOf(page: Page, content: string): Promise<Locator> {
    const key = `qa-nick-item-${++boxSeq}`;
    const anchor = text(page, content);
    await expect(anchor.first()).toBeVisible({ timeout: 10_000 });
    await anchor.first().evaluate((el, key) => {
        const li = el.parentElement?.closest('li');
        if (li) return li.setAttribute('data-qa-box', key);
        for (let e = el.parentElement; e && e !== document.body; e = e.parentElement) {
            const s = getComputedStyle(e);
            if (parseFloat(s.borderTopWidth) > 0 && parseFloat(s.borderTopLeftRadius) > 0) return e.setAttribute('data-qa-box', key);
        }
        throw new Error('답변 항목을 찾지 못함');
    }, key);
    return page.locator(`[data-qa-box="${key}"]`);
}

test.describe('8. 헤더·마이페이지', () => {
    test('헤더 프로필 링크·프로필 카드 이름·프로필 정보의 닉네임이 고른 색의 진한 값이다(색별로 10종 모두)', async ({ page }) => {
        for (const c of COLORS) {
            await resetFakes(myFakes({ selected: c.code }));
            await page.setViewportSize({ width: 1280, height: 900 });
            await signIn(page);
            await page.goto('/mypage');
            await expect(nameHeading(page)).toBeVisible({ timeout: 15_000 });
            await expectNicknames(profileLink(page), { [ME.nickname]: c.code }, {}, `헤더 ${c.name}`);
            await expectNicknames(nameHeading(page), { [ME.nickname]: c.code }, {}, `프로필 카드 ${c.name}`);
            const info = await boxOf(page, heading(page, '프로필 정보'));
            await expectNicknames(info, { [ME.nickname]: c.code }, {}, `프로필 정보 ${c.name}`);
        }
    });

    test('색이 없는 사용자는 닉네임이 컬러 값이 아니다(헤더·카드·정보)', async ({ page }) => {
        await openMypage(page, { selected: null });
        const info = await boxOf(page, heading(page, '프로필 정보'));
        for (const scope of [profileLink(page), nameHeading(page), info]) await expectNicknames(scope, { [ME.nickname]: null });
    });
});

test.describe('8. 스터디 화면', () => {
    test('추천 랭킹: 멤버가 고른 대로 보이고 색 없는 멤버는 컬러 값이 아니다', async ({ page }) => {
        await openWorld(page, STUDY, '추천 랭킹');
        const ranking = await section(page, '추천 랭킹');
        await expectNicknames(ranking, colored(HOST, A, B, ME), {}, '랭킹');
        await expectNicknames(profileLink(page), colored(ME), {}, '헤더');
    });

    test('색 없는 멤버의 글자색은 색 필드가 없는 옛 응답에서와 같다', async ({ page }) => {
        await openWorld(page, STUDY, '추천 랭킹');
        const now = await nickColors(await section(page, '추천 랭킹'), B.nickname);
        await openWorld(page, STUDY, '추천 랭킹', { old: true });
        const before = await nickColors(await section(page, '추천 랭킹'), B.nickname);
        expect(now.length).toBeGreaterThan(0);
        expect(now[0]).toBe(before[0]);
    });

    test('멤버 관리: 10색 모두 진한 글자값(흰 바탕 4.5:1 이상), 색 없는 멤버·모르는 코드는 컬러 값이 아니다', async ({ page }) => {
        await openWorld(page, tabUrl('설정'), '멤버 관리', { host: true, palette: true });
        const list = await section(page, '멤버 관리');
        await expectNicknames(list, { ...colored(HOST, A, B) }, {}, '멤버 관리');
        for (const p of PALETTE_PEOPLE.filter((p) => p.code && COLORS.some((c) => c.code === p.code))) {
            await expectNicknames(list, { [p.nickname]: p.code }, {}, '멤버 관리');
        }
        const unknown = PALETTE_PEOPLE.find((p) => p.code === 'RAINBOW_SPARKLE')!;
        await expectNicknames(list, { [unknown.nickname]: null }, {}, '모르는 코드');
        // 모르는 코드는 색 없는 멤버와 같은 글자색
        const none = (await nickColors(list, B.nickname))[0];
        expect((await nickColors(list, unknown.nickname))[0]).toBe(none);
    });

    test('방장 나가기 모달(새 방장 선택): 후보 닉네임이 각자 색으로 보인다', async ({ page }) => {
        await openWorld(page, STUDY, '추천 랭킹', { host: true });
        await button(page, '나가기').first().click();
        const d = page.getByRole('dialog').filter({ visible: true }).filter({ hasText: '새 방장을 선택해주세요' });
        await expect(d).toBeVisible();
        await expectNicknames(d, colored(HOST, A, B), {}, '나가기 모달');
    });

    test('문제 목록 "출제자": 출제자가 고른 대로 보인다', async ({ page }) => {
        await openWorld(page, tabUrl('문제'), '추천 랭킹');
        await expect(text(page, TITLE)).toBeVisible({ timeout: 10_000 });
        const line = (who: Who) => page.getByText(`출제자 ${who.nickname}`, { exact: true }).filter({ visible: true }).first();
        await expect(line(HOST)).toBeVisible();
        await expectNicknames(line(HOST), colored(HOST), {}, '출제자(지난 문제)');
        await expect(line(A)).toBeVisible();
        await expectNicknames(line(A), colored(A), {}, '출제자(진행 문제)');
        // 글자 "출제자"는 닉네임과 따로(닉네임만 색을 입는다)
        const label = await line(HOST).evaluate((el) => getComputedStyle(el).color);
        expect(INKS.some((hex) => sameColor(label, hex)), '"출제자" 글자에는 색이 없다').toBe(false);
    });

    test('프로필 모달: 닉네임이 그 멤버의 색이다', async ({ page }) => {
        await openWorld(page, STUDY, '추천 랭킹');
        const ranking = await section(page, '추천 랭킹');
        for (const who of [A, HOST]) {
            await button(ranking, `${who.nickname} 프로필 보기`).click();
            const d = page.getByRole('dialog', { name: who.nickname, exact: true });
            await expect(d).toBeVisible();
            await expectNicknames(d.getByRole('heading', { name: who.nickname, exact: true }), colored(who), {}, `프로필 모달 ${who.nickname}`);
            await page.keyboard.press('Escape');
            await expect(d).toHaveCount(0);
        }
    });
});

test.describe('8. 문제 화면', () => {
    test('출제자·내 답변·멤버 답변·댓글·답글 작성자가 각자 고른 색으로 보인다', async ({ page }) => {
        await openWorld(page, QUIZ, '멤버 답변과 댓글');
        // 출제자
        const creator = page.getByText(`출제자 ${HOST.nickname}`, { exact: true }).filter({ visible: true }).first();
        await expect(creator).toBeVisible({ timeout: 10_000 });
        await expectNicknames(creator, colored(HOST), {}, '출제자');
        // 내 답변: 머리의 내 닉네임과 내 답변에 단 준호 댓글
        const mine = await itemOf(page, MY_TEXT);
        await expectNicknames(mine, colored(ME, A), { [ME.nickname]: 1, [A.nickname]: 1 }, '내 답변 항목');
        // 준호 답변: 머리 + 출제자 댓글 + 하린 답글 + 내 댓글
        const itemA = await itemOf(page, A_TEXT);
        await expectNicknames(itemA, colored(A, HOST, B, ME), { [A.nickname]: 1, [HOST.nickname]: 1, [B.nickname]: 1, [ME.nickname]: 1 }, '멤버 답변 항목');
        // 하린 답변(색 없음)
        const itemB = await itemOf(page, B_TEXT);
        await expectNicknames(itemB, colored(B), {}, '색 없는 멤버 답변 항목');
        await expectNicknames(profileLink(page), colored(ME), {}, '헤더');
    });

    test('옛 응답(색 필드 없음)이면 문제 화면의 닉네임이 모두 컬러 값이 아니다', async ({ page }) => {
        await openWorld(page, QUIZ, '멤버 답변과 댓글', { old: true });
        const itemA = await itemOf(page, A_TEXT);
        await expectNicknames(itemA, { [A.nickname]: null, [HOST.nickname]: null, [B.nickname]: null, [ME.nickname]: null }, {}, '옛 응답');
        await expectNicknames(page.locator('main'), { [HOST.nickname]: null, [ME.nickname]: null }, {}, '옛 응답(본문)');
    });
});
