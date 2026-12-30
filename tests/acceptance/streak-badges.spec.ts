// 이슈 #203(개편 3차 3-11): 연속 학습·복구(10코인)·배지 10종·대표 배지 인수 테스트(구현 전에 완료 조건만 보고 씀)
//
// 근거: 프론트 이슈 #203 완료 조건 1~17, docs/stage3-11-design.md 2절, docs/stage3-11-designer-answers.md(확정안: 툴팁 대신 정보 칸,
// 대표 배지 다시 누르면 해제, NONE 문구, 호박색 토큰, aside는 상태만·복구 링크 없음, 프로필 카드 안 타일·배너,
// 내 배지 카드는 프로필 정보 다음·코인 내역 앞, 복구 확인 모달, 잔액 부족은 aria-disabled + "코인이 부족해요."), PM 확정(질문 1~8 A, 팀장 결정 T1~T8).
// 백엔드 응답 모양은 support/streak-shape.mjs 한 곳에 있다(GET /users/me/streak·badges, POST …/streak/recovery, PUT …/badges/pinned).
//
// 가짜 백엔드: streakApi를 켜면 네 경로를 흉내 낸다(복구는 잔액 −10과 코인 내역 STREAK_RECOVERY, 대표 배지는 얻은 배지만 400).
// 끄면(기본) 그 API가 없는 옛 백엔드처럼 404다(완료 조건 16). 테스트는 화면 결과로 확인하고, 백엔드 호출은 가짜가 받은 기록으로 센다.
// 프런트 BFF 경로는 developer가 정한다. QA는 /api/users/me/streak·/streak/recovery·/badges·/badges/pinned로 가정했으나 화면 결과만 본다.
//
// QA가 정한 해석(팀장 확인 필요):
// 1. 연속 읽기 404(옛 백엔드)는 칸을 숨기고(aside 카드·마이페이지 타일·배너·내 배지 카드 모두 없음), 500 같은 실패는
//    aside만 숨기고 마이페이지는 타일 틀 + "불러오지 못했어요." 한 줄, 내 배지는 "배지를 불러오지 못했어요." + [다시 시도]다(7단계 잔디: 404도 숨김).
// 2. 타일·카드는 라벨 글("연속 학습"·"연속 참여"·"내 배지")에서 위로 올라가 처음 만나는, 테두리와 둥근 모서리가 있는 요소다.
//    일수 글은 "N일 연속 학습"(타일)·"N일 연속 참여"(aside)이며 글 조각이 나뉘어도 된다(그려진 글에 든 것으로 본다).
// 3. 불꽃 색: 카드·타일 안 첫 svg의 stroke(없으면 fill, 없으면 color). ACTIVE는 테마의 streak-strong(Mint #047857), 복구 대기·NONE은 회색 계열(빨강−파랑 20 이하).
//    이슈 #211(3-12d)로 바뀜: 연속 참여 불꽃은 주황·호박이 아니라 테마색 streak-strong이다. 기본 테마(Mint)에서는 #047857(초록)이고, ACTIVE 불꽃은 이 값으로 본다.
// 4. 복구 확인 모달(T1): 제목 "연속 학습을 복구할까요?", 설명 "보유 코인에서 10코인이 차감됩니다.", [취소]·[10코인 사용], 처음 포커스는 [취소].
//    요청 중 글은 "처리하는 중…". 성공 문구는 토스트 "연속 학습을 복구했어요."(role="status"). 포커스는 타일 값 줄 안으로 간다(0.5초 뒤에도).
//    잔액 부족 줄과 복구 불가·실패 문구는 모달 안에 있다(designer 9절). 실패 문구는 "복구하지 못했어요. 잠시 후 다시 시도해 주세요."(T5).
// 5. 잔액을 모를 때(내 정보에 coinBalance 없음)는 버튼이 켜져 있고, 409 "코인이 부족해요."가 오면 그 줄이 한 번만 읽히고 role="alert" 안에는 없으며 내 정보를 다시 읽는다.
// 6. "코인 내역에 보인다"(4)는 새로고침 없이 같은 화면의 코인 내역 카드에 "연속 학습 복구"와 "−10"(빼기 기호 또는 하이픈) 줄이 생기는 것이다.
// 7. 내 배지 칸(8)은 카드 안 button 10개다. 접근 가능한 이름에 배지 이름이 들고, 얻은 것은 "획득함", 못 얻은 것은 "아직 획득하지 않았어요",
//    대표는 "대표 배지"가 든다. 얻은 것은 aria-pressed(대표 여부), 못 얻은 것은 aria-disabled="true"(disabled 아님, 포커스 가능). 대표 이름은 하나만.
//    시각 구분(designer 5절): 못 얻은 칸 테두리 점선, 대표 칸은 핀 아이콘(svg)이 더 있고 테두리가 굵거나 링(box-shadow)이 있다.
// 8. 정보 칸(10): aria-live="polite" 영역 하나(처음 글 "배지를 누르면 조건과 획득일이 여기에 보여요.")가 hover·포커스·누름으로 이름·조건·
//    "YYYY. MM. DD 획득"(KST) 또는 "아직 획득하지 않았어요"로 바뀌고, 같은 요소이며 카드 높이가 변하지 않는다.
// 9. 대표 배지 고정(11): 누르면 요청 전에 바로 바뀌고(요청을 1.5초 붙잡아 0.7초 안에), 요청 본문은 { code }, 대표를 다시 누르면 { code: null }(해제), 빠르게 두 번 눌러도 요청 한 번.
//    실패하면 이전 대표로 돌아가고 role="alert" "대표 배지를 바꾸지 못했어요. 잠시 후 다시 시도해 주세요."가 카드 안에 보인다.
// 10. 프로필 모달(12): 스터디 추천 랭킹의 "닉네임 프로필 보기"로 연다. 멤버 응답 pinnedBadge가 있으면 배지 이름이 모달 안에 보이고
//     (누르는 대상 아님), 없으면 닉네임·첫 글자 말고는 글이 없다. 이메일·코인·연속·다른 배지 이름은 보이지 않는다.
// 11. 색 대비(15)는 글자색과 위로 겹친 배경(반투명 합성, 끝은 흰색)으로 재고 4.5 이상이다. 글 흐림(opacity)은 쓰지 않는다(1).
// 12. 320px(14): 문서 가로 넘침 없음, 배너는 제목·설명 아래에 버튼이 쌓이고 버튼 글이 잘리지 않으며, 배지는 3열(3·3·3·1줄), 칸 안 글이 잘리지 않고,
//     배지 칸·복구 버튼 높이와 폭이 44px 이상이다. 1280px는 4열(4·4·2줄).
// 13. 기존 mypage.spec.ts 금지 글 목록에서 "내 배지"·"연속 학습"을 뺐다(이 단계에서 허용). 옛 백엔드에서 안 보이는 것은 이 파일 16에서 대신 본다.
import type { Locator, Page } from '@playwright/test';
import { test, expect } from './support/browser';
import { BROWSER_URL } from './support/env';
import { patchFakes, readFakes, resetFakes, type FakeCoinTransaction, type FakeState } from './support/fakes';
import { BADGES } from './support/streak-shape.mjs';
import { signIn as studySignIn, studyFakes, STUDY_PATH, type FakeMember } from './support/study';
import { contrastRatio, toSrgb } from './support/color';

// ─── 문구 ──────────────────────────────────────────────────────
const TILE_LABEL = '연속 학습';
const ASIDE_LABEL = '연속 참여';
const WAITING = '복구 대기 중';
const TILE_NONE = '아직 없어요';
const ASIDE_NONE = '연속 참여가 없어요';
const ASIDE_NONE_HINT = '문제를 풀거나 내면 시작돼요.';
const BANNER_TITLE = '어제 학습을 하루 놓쳤어요';
const BANNER_DESC = '오늘 23:59까지 복구권을 구매하면 기존 연속 학습 기록을 이어갈 수 있어요.';
const RECOVER = '10코인으로 복구하기';
const DIALOG_TITLE = '연속 학습을 복구할까요?';
const DIALOG_DESC = '보유 코인에서 10코인이 차감됩니다.';
const CONFIRM = '10코인 사용';
const CANCEL = '취소';
const BUSY = '처리하는 중…';
const LOW = '코인이 부족해요.';
const CANNOT = '지금은 복구할 수 없어요.';
const RECOVER_FAILED = '복구하지 못했어요. 잠시 후 다시 시도해 주세요.';
const RECOVER_TOAST = '연속 학습을 복구했어요.';
const TILE_FAILED = '불러오지 못했어요.';
const BADGES_TITLE = '내 배지';
const BADGES_FAILED = '배지를 불러오지 못했어요.';
const RETRY = '다시 시도';
const GUIDE = '획득한 배지를 눌러 프로필에 표시할 대표 배지 하나를 고정하세요.';
const GUIDE_UNPIN = '대표 배지를 다시 누르면 해제돼요.';
const INFO_DEFAULT = '배지를 누르면 조건과 획득일이 여기에 보여요.';
const NOT_EARNED = '아직 획득하지 않았어요';
const PIN_FAILED = '대표 배지를 바꾸지 못했어요. 잠시 후 다시 시도해 주세요.';
const INFO_HEADING = '프로필 정보';
const HISTORY_TITLE = '코인 내역';
const ACCOUNT_HEADING = '계정 관리';
const QUEST_TITLE = '월간 퀘스트';
const RANKING_TITLE = '추천 랭킹';

// ─── 가짜 데이터 ───────────────────────────────────────────────
const ME = { id: 'user-1', nickname: '서연 (테스트)', email: 'seoyeon@example.com' };
const DAY = 24 * 60 * 60 * 1000;
const KST = 9 * 60 * 60 * 1000;
const kstDate = (ms = Date.now()) => new Date(ms + KST).toISOString().slice(0, 10);
const addDays = (iso: string, n: number) => new Date(Date.parse(`${iso}T00:00:00Z`) + n * DAY).toISOString().slice(0, 10);
const kstDot = (iso: string) => {
    const d = new Date(Date.parse(iso) + KST).toISOString();
    return `${d.slice(0, 4)}. ${d.slice(5, 7)}. ${d.slice(8, 10)}`;
};
const nest = (status: number, message?: string) => ({
    status,
    body: message === undefined ? { statusCode: status } : { statusCode: status, message, error: 'Error' },
});

type Streak = FakeState['streak'];
type BadgeState = FakeState['badges'];
const ACTIVE = (days = 18): Streak => ({ state: 'ACTIVE', days });
/** 5일 연속이다가 어제를 놓침. 복구하면 6일 */
const RECOVERABLE: Streak = { state: 'RECOVERABLE', days: 5, recoveredDays: 6 };
const NONE: Streak = { state: 'NONE', days: 0 };

const AWARDED: Record<string, string> = {
    FIRST_STEP: '2026-12-01T05:30:00Z',
    KNOWLEDGE_SHARER: '2026-12-05T10:00:00Z',
    PASSION_START: '2026-12-10T03:00:00Z',
    QUIZ_MASTER: '2026-12-20T08:00:00Z',
};
/** 얻은 배지 4개, 대표는 첫 발걸음 */
const FOUR: BadgeState = { earned: AWARDED, pinned: 'FIRST_STEP' };
const nameOf = (code: string) => BADGES.find((b) => b.code === code)!.name;
const conditionOf = (code: string) => BADGES.find((b) => b.code === code)!.condition;
const NAMES = BADGES.map((b) => b.name);

const BALANCE = 24;
const txRow = (id: string, amount: number, reason: string, balanceAfter: number, minutesAgo: number): FakeCoinTransaction => ({
    id,
    amount,
    reason,
    balanceAfter,
    createdAt: new Date(Date.now() - minutesAgo * 60_000).toISOString(),
});
const OLD_TX = [txRow('tx-1', 1, 'DEEPS_CREATED', BALANCE, 30)];

interface MyOptions {
    /** 내 정보 coinBalance. null이면 필드 없음 */
    balance?: number | null;
    streak?: Streak;
    badges?: BadgeState;
    /** 끄면 옛 백엔드(404) */
    streakApi?: boolean;
    tx?: FakeCoinTransaction[];
    extra?: Partial<FakeState>;
}

function week() {
    const today = kstDate();
    return Array.from({ length: 7 }, (_, i) => ({ date: addDays(today, i - 6), attended: i % 2 === 0 }));
}

function myFakes({ balance = BALANCE, streak = ACTIVE(), badges = FOUR, streakApi = true, tx = OLD_TX, extra = {} }: MyOptions = {}): Partial<FakeState> {
    const user: Record<string, unknown> = {
        id: ME.id,
        nickname: ME.nickname,
        image: null,
        accounts: [{ provider: 'google', email: ME.email }],
        attendance: week(),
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
        streakApi,
        streak,
        badges,
        ...extra,
    };
}

// ─── 찾기 도우미 ───────────────────────────────────────────────
const text = (scope: Page | Locator, t: string) => scope.getByText(t, { exact: true }).filter({ visible: true });
const heading = (page: Page, name: string) => page.getByRole('heading', { name, exact: true }).filter({ visible: true });
const button = (scope: Page | Locator, name: string) => scope.getByRole('button', { name, exact: true }).filter({ visible: true });
const profileLink = (page: Page) => page.getByRole('banner').locator('a[href="/mypage"]').filter({ visible: true });
const dialogOf = (page: Page, name = DIALOG_TITLE) => page.getByRole('dialog', { name, exact: true });
const signIn = (page: Page) => page.context().addCookies([{ name: 'refresh_token', value: 'refresh-e2e', url: BROWSER_URL }]);

async function waitHydrated(locator: Locator) {
    await expect
        .poll(() => locator.first().evaluate((el) => Object.keys(el).some((k) => k.startsWith('__react'))), { message: '하이드레이션', timeout: 20_000 })
        .toBe(true);
}

let boxSeq = 0;
/** 앵커에서 위로 올라가 처음 만나는, 테두리와 둥근 모서리가 있는 요소에 표시를 달아 찾는다 */
async function boxOf(page: Page, anchor: Locator): Promise<Locator> {
    const key = `qa-streak-box-${++boxSeq}`;
    await expect(anchor.first()).toBeVisible({ timeout: 10_000 });
    await anchor.first().evaluate((el, key) => {
        for (let e = el.parentElement; e && e !== document.body; e = e.parentElement) {
            const s = getComputedStyle(e);
            if (parseFloat(s.borderTopWidth) > 0 && parseFloat(s.borderTopLeftRadius) > 0) {
                e.setAttribute('data-qa-box', key);
                return;
            }
        }
        throw new Error('상자(테두리·둥근 모서리가 있는 조상)를 찾지 못함');
    }, key);
    return page.locator(`[data-qa-box="${key}"]`);
}

async function rect(locator: Locator) {
    const b = await locator.first().boundingBox();
    if (!b) throw new Error('요소 위치를 읽지 못함');
    return b;
}

/** 그려진 글 */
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

/** role="status" 요소의 그려진 글 */
const statusTexts = (page: Page) =>
    page.getByRole('status').evaluateAll((els) => els.map((el) => (el as HTMLElement).innerText.replace(/\s+/g, ' ').trim()).filter(Boolean));
async function expectToast(page: Page, t: string) {
    await expect.poll(() => statusTexts(page), { message: `토스트 "${t}"`, timeout: 10_000, intervals: [100] }).toContain(t);
}

/** 해석 3: 불꽃 색 */
const flameColor = (scope: Locator) =>
    scope.first().evaluate((root) => {
        const svg = root.querySelector('svg');
        if (!svg) return null;
        const s = getComputedStyle(svg);
        const real = (v: string) => (v && v !== 'none' && !v.startsWith('url') ? v : null);
        return real(s.stroke) ?? real(s.fill) ?? s.color;
    });
/** #211 3-12d: ACTIVE 불꽃 = streak-strong(Mint 기본 #047857). 주황·호박(빨강−파랑 80 이상)이 아니어야 한다 */
const isStreakFlame = (value: string | null) => {
    if (!value) return false;
    const [r, g, b] = toSrgb(value);
    return Math.abs(r - 4) <= 1 && Math.abs(g - 120) <= 1 && Math.abs(b - 87) <= 1;
};
const isGray = (value: string | null) => {
    if (!value) return false;
    const [r, , b] = toSrgb(value);
    return r - b <= 20;
};

/** 글자색과 겹친 배경으로 잰 대비, 흐림(opacity) 곱 */
async function contrastOf(locator: Locator): Promise<{ ratio: number; opacity: number }> {
    const { color, layers, opacity } = await locator.first().evaluate((el) => {
        const layers: string[] = [];
        let opacity = 1;
        for (let e: Element | null = el; e; e = e.parentElement) {
            const s = getComputedStyle(e);
            layers.push(s.backgroundColor);
            opacity *= Number(s.opacity);
        }
        return { color: getComputedStyle(el).color, layers: layers.reverse(), opacity };
    });
    let [r, g, b] = [255, 255, 255];
    for (const layer of layers) {
        const [lr, lg, lb, la] = toSrgb(layer);
        if (la <= 0) continue;
        [r, g, b] = [lr * la + r * (1 - la), lg * la + g * (1 - la), lb * la + b * (1 - la)];
    }
    const [cr, cg, cb, ca] = toSrgb(color);
    const fg = `rgb(${cr * ca + r * (1 - ca)}, ${cg * ca + g * (1 - ca)}, ${cb * ca + b * (1 - ca)})`;
    return { ratio: contrastRatio(fg, `rgb(${r}, ${g}, ${b})`), opacity };
}
async function expectContrast(locator: Locator, name: string) {
    await expect(locator.first(), name).toBeVisible();
    const { ratio, opacity } = await contrastOf(locator);
    expect(ratio, `${name} 대비 ${ratio.toFixed(2)}`).toBeGreaterThanOrEqual(4.5);
    expect(opacity, `${name} 흐림 없음`).toBeGreaterThanOrEqual(0.99);
}

// ─── 마이페이지 열기 ───────────────────────────────────────────
const profileHeading = (page: Page) => page.getByRole('heading', { level: 2, name: ME.nickname, exact: true }).filter({ visible: true });
const infoCard = (page: Page) => boxOf(page, heading(page, INFO_HEADING));
const tileOf = (page: Page) => boxOf(page, text(page, TILE_LABEL));
const bannerOf = (page: Page) => boxOf(page, heading(page, BANNER_TITLE));
const badgeCard = (page: Page) => boxOf(page, heading(page, BADGES_TITLE));
const historyCard = (page: Page) => boxOf(page, heading(page, HISTORY_TITLE));

async function openMypage(page: Page, o: MyOptions = {}, width = 1280, height = 900) {
    await resetFakes(myFakes(o));
    await page.setViewportSize({ width, height });
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await signIn(page);
    await page.goto('/mypage');
    await expect(page.getByRole('heading', { level: 1, name: '마이페이지' })).toBeVisible();
    await expect(profileHeading(page)).toBeVisible({ timeout: 15_000 });
    await waitHydrated(button(page, '닉네임 수정'));
}

/** 배지 카드의 배지 button 10개 */
const badgeButtons = (card: Locator) => card.getByRole('button');
const badgeBtn = (card: Locator, code: string) => badgeButtons(card).nth(BADGES.findIndex((b) => b.code === code));

/** 마이페이지를 열고 배지 10칸이 그려질 때까지 기다린다 */
async function openBadges(page: Page, o: MyOptions = {}, width = 1280): Promise<Locator> {
    await openMypage(page, o, width);
    const card = await badgeCard(page);
    await expect(badgeButtons(card)).toHaveCount(10, { timeout: 10_000 });
    return card;
}

// ─── 스터디 열기(aside) ────────────────────────────────────────
interface AsideOptions {
    streak?: Streak;
    streakApi?: boolean;
    memberList?: FakeMember[];
    extra?: Partial<FakeState>;
}
async function openStudy(page: Page, { streak = ACTIVE(), streakApi = true, memberList, extra = {} }: AsideOptions = {}, width = 1280) {
    await resetFakes(studyFakes({ memberList, extra: { coins: true, streakApi, streak, badges: FOUR, ...extra } }));
    await page.setViewportSize({ width, height: 900 });
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await studySignIn(page);
    await page.goto(STUDY_PATH);
    await expect(heading(page, RANKING_TITLE)).toBeVisible({ timeout: 15_000 });
    await expect(heading(page, QUEST_TITLE)).toBeVisible({ timeout: 15_000 });
}
const asideCard = (page: Page) => boxOf(page, text(page, ASIDE_LABEL));

test.use({ actionTimeout: 5_000 });

// ═════════════════════════════════════════════════════════════
// 1~2. 스터디 aside "연속 참여" 카드
// ═════════════════════════════════════════════════════════════
test.describe('1~2. aside 연속 참여 카드', () => {
    for (const days of [1, 18, 365]) {
        test(`ACTIVE ${days}일: "${days}일 연속 참여", 월간 퀘스트와 추천 랭킹 사이 같은 열, 테마색(streak-strong) 불꽃`, async ({ page }) => {
            await openStudy(page, { streak: ACTIVE(days) });
            await expect(text(page, ASIDE_LABEL)).toBeVisible({ timeout: 10_000 });
            const card = await asideCard(page);
            await expect(card).toContainText(`${days}일 연속 참여`);
            const [q, c, r] = [await rect(heading(page, QUEST_TITLE)), await rect(card), await rect(heading(page, RANKING_TITLE))];
            expect(q.y, '월간 퀘스트 아래').toBeLessThan(c.y);
            expect(c.y + c.height, '추천 랭킹 위').toBeLessThanOrEqual(r.y + 1);
            expect(Math.abs(c.x - q.x) < 40 || (c.x <= q.x && q.x <= c.x + c.width), '같은 열').toBe(true);
            expect(isStreakFlame(await flameColor(card)), `불꽃 색 ${await flameColor(card)}`).toBe(true);
            expect(await card.locator('svg').first().getAttribute('aria-hidden'), '불꽃은 장식').toBe('true');
        });
    }

    test('RECOVERABLE: "복구 대기 중", 일수 숫자 없음, 회색 불꽃, 버튼·링크 없음(상태만)', async ({ page }) => {
        await openStudy(page, { streak: RECOVERABLE });
        await expect(text(page, ASIDE_LABEL)).toBeVisible({ timeout: 10_000 });
        const card = await asideCard(page);
        await expect(card).toContainText(WAITING);
        const t = await shownText(card);
        expect(t, `숫자 없음: ${t}`).not.toMatch(/\d/);
        expect(t).not.toContain('일 연속 참여');
        expect(isGray(await flameColor(card)), `불꽃 색 ${await flameColor(card)}`).toBe(true);
        await expect(card.locator('a, button')).toHaveCount(0);
        await expect(page.getByText(RECOVER)).toHaveCount(0);
    });

    test('NONE: "연속 참여가 없어요"와 안내, 회색 불꽃', async ({ page }) => {
        await openStudy(page, { streak: NONE });
        await expect(text(page, ASIDE_NONE)).toBeVisible({ timeout: 10_000 });
        const card = await asideCard(page);
        await expect(card).toContainText(ASIDE_NONE_HINT);
        expect(isGray(await flameColor(card)), `불꽃 색 ${await flameColor(card)}`).toBe(true);
        expect(await shownText(card)).not.toContain(WAITING);
    });

    test('읽는 중: 월간 퀘스트와 추천 랭킹 사이에 같은 자리를 잡는 aria-busy 자리표시', async ({ page }) => {
        await openStudy(page, { extra: { delays: { 'GET /users/me/streak': 6_000 } } });
        const q = await rect(heading(page, QUEST_TITLE));
        const r = await rect(heading(page, RANKING_TITLE));
        const busy = page.locator('[aria-busy="true"]').filter({ visible: true });
        await expect.poll(() => busy.count(), { message: '자리표시', timeout: 4_000 }).toBeGreaterThan(0);
        const b = await rect(busy);
        expect(b.height, '자리표시 높이').toBeGreaterThan(40);
        expect(b.y, '퀘스트 아래').toBeGreaterThan(q.y);
        expect(b.y + b.height, '랭킹 위').toBeLessThanOrEqual(r.y + 1);
        await expect(text(page, ASIDE_LABEL)).toBeVisible({ timeout: 15_000 });
    });

    for (const [name, error] of [
        ['500', nest(500)],
        ['404', nest(404, 'Cannot GET /users/me/streak')],
    ] as const) {
        test(`읽기 실패(${name}): 카드를 숨기고 다른 카드는 그대로, 오류 글 없음`, async ({ page }) => {
            await openStudy(page, { extra: { errors: { 'GET /users/me/streak': error } } });
            await expect.poll(async () => (await backendCalls('GET', '/users/me/streak')).length, { message: '연속 읽기 요청' }).toBeGreaterThan(0);
            await page.waitForTimeout(800);
            await expect(text(page, ASIDE_LABEL)).toHaveCount(0);
            await expect(text(page, ASIDE_NONE)).toHaveCount(0);
            await expect(page.getByText(/불러오지 못했어요/).filter({ visible: true })).toHaveCount(0);
            await expect(heading(page, QUEST_TITLE)).toBeVisible();
            await expect(heading(page, RANKING_TITLE)).toBeVisible();
            await expect(page.locator('[aria-busy="true"]').filter({ visible: true })).toHaveCount(0);
        });
    }
});

// ═════════════════════════════════════════════════════════════
// 2~3. 마이페이지 연속 학습 타일·복구 배너
// ═════════════════════════════════════════════════════════════
test.describe('2~3. 마이페이지 타일과 복구 배너', () => {
    test('ACTIVE: 프로필 정보 카드 안 닉네임 아래 타일 "연속 학습"·"18일 연속 학습", 테마색 불꽃, 배너 없음', async ({ page }) => {
        await openMypage(page, { streak: ACTIVE(18) });
        await expect(text(page, TILE_LABEL)).toBeVisible({ timeout: 10_000 });
        const tile = await tileOf(page);
        await expect(tile).toContainText('18일 연속 학습');
        expect(isStreakFlame(await flameColor(tile)), `불꽃 색 ${await flameColor(tile)}`).toBe(true);
        const info = await rect(await infoCard(page));
        const t = await rect(tile);
        expect(t.x, '프로필 정보 카드 안').toBeGreaterThanOrEqual(info.x);
        expect(t.x + t.width).toBeLessThanOrEqual(info.x + info.width + 1);
        expect(t.y + t.height).toBeLessThanOrEqual(info.y + info.height + 1);
        const nick = await rect((await infoCard(page)).getByText(ME.nickname, { exact: true }).filter({ visible: true }));
        expect(t.y, '닉네임 줄 아래').toBeGreaterThanOrEqual(nick.y + nick.height - 1);
        await expect(heading(page, BANNER_TITLE)).toHaveCount(0);
        await expect(page.getByRole('button', { name: RECOVER })).toHaveCount(0);
    });

    test('RECOVERABLE: 타일 "복구 대기 중"·숫자 없음·회색 불꽃, 같은 카드 안 타일 아래 배너(원본 문구 글자 그대로)', async ({ page }) => {
        await openMypage(page, { streak: RECOVERABLE });
        await expect(heading(page, BANNER_TITLE)).toBeVisible({ timeout: 10_000 });
        const tile = await tileOf(page);
        await expect(tile).toContainText(WAITING);
        const t = await shownText(tile);
        expect(t, `숫자 없음: ${t}`).not.toMatch(/\d/);
        expect(isGray(await flameColor(tile)), `불꽃 색 ${await flameColor(tile)}`).toBe(true);
        const banner = await bannerOf(page);
        await expect(text(banner, BANNER_DESC)).toBeVisible();
        await expect(button(banner, RECOVER)).toBeVisible();
        expect((await shownText(banner)).replace(/\s+/g, ' ')).toBe(`${BANNER_TITLE} ${BANNER_DESC} ${RECOVER}`);
        const [info, tb, bb] = [await rect(await infoCard(page)), await rect(tile), await rect(banner)];
        expect(bb.y, '타일 아래').toBeGreaterThanOrEqual(tb.y + tb.height - 1);
        expect(bb.y + bb.height, '프로필 정보 카드 안').toBeLessThanOrEqual(info.y + info.height + 1);
        expect(bb.x).toBeGreaterThanOrEqual(info.x);
    });

    test('NONE: 타일 "아직 없어요", 회색 불꽃, 배너 없음', async ({ page }) => {
        await openMypage(page, { streak: NONE });
        await expect(text(page, TILE_LABEL)).toBeVisible({ timeout: 10_000 });
        const tile = await tileOf(page);
        await expect(tile).toContainText(TILE_NONE);
        expect(await shownText(tile)).not.toContain('일 연속 학습');
        expect(isGray(await flameColor(tile)), `불꽃 색 ${await flameColor(tile)}`).toBe(true);
        await expect(heading(page, BANNER_TITLE)).toHaveCount(0);
        await expect(page.getByRole('button', { name: RECOVER })).toHaveCount(0);
    });

    test('읽는 중: 타일 자리에 aria-busy 자리표시가 있고 배너는 그리지 않는다', async ({ page }) => {
        await resetFakes(myFakes({ streak: RECOVERABLE, extra: { delays: { 'GET /users/me/streak': 6_000 } } }));
        await signIn(page);
        await page.goto('/mypage');
        await expect(profileHeading(page)).toBeVisible({ timeout: 15_000 });
        await expect
            .poll(() => page.locator('[aria-busy="true"]').filter({ visible: true }).count(), { message: '자리표시', timeout: 4_000 })
            .toBeGreaterThan(0);
        await expect(heading(page, BANNER_TITLE)).toHaveCount(0);
        await expect(heading(page, BANNER_TITLE)).toBeVisible({ timeout: 15_000 });
    });

    for (const code of [500, 502]) {
        test(`읽기 실패(${code}): 타일 틀에 "불러오지 못했어요." 한 줄, 배너 없음, 다른 카드는 그대로`, async ({ page }) => {
            await openMypage(page, { extra: { errors: { 'GET /users/me/streak': nest(code) } } });
            const tile = await tileOf(page);
            await expect(text(tile, TILE_FAILED)).toBeVisible({ timeout: 10_000 });
            expect(await shownText(tile)).not.toContain('일 연속 학습');
            await expect(heading(page, BANNER_TITLE)).toHaveCount(0);
            await expect(heading(page, INFO_HEADING)).toBeVisible();
            await expect(heading(page, HISTORY_TITLE)).toBeVisible();
            await expect(heading(page, ACCOUNT_HEADING)).toBeVisible();
            await expect(heading(page, BADGES_TITLE)).toBeVisible();
            await expect(badgeButtons(await badgeCard(page))).toHaveCount(10);
            await expect(text(page, ME.email)).toBeVisible();
        });
    }

    test('코인 내역: 이유 STREAK_RECOVERY는 "연속 학습 복구"·"−10"이고 "코인 사용"이 아니다', async ({ page }) => {
        await openMypage(page, { tx: [txRow('tx-2', -10, 'STREAK_RECOVERY', 14, 5), ...OLD_TX], balance: 14 });
        const card = await historyCard(page);
        const row = card.getByRole('listitem').filter({ hasText: '연속 학습 복구' });
        await expect(row).toHaveCount(1, { timeout: 10_000 });
        await expect(row).toContainText(/[−-]10/);
        await expect(card.getByText('코인 사용')).toHaveCount(0);
    });
});

// ═════════════════════════════════════════════════════════════
// 4~6. 복구 실행
// ═════════════════════════════════════════════════════════════
const RECOVERY_KEY = 'POST /users/me/streak/recovery';
const recoveryCalls = () => backendCalls('POST', '/users/me/streak/recovery');

async function openRecoverable(page: Page, o: MyOptions = {}, width = 1280) {
    await openMypage(page, { streak: RECOVERABLE, ...o }, width);
    const banner = await bannerOf(page);
    const open = button(banner, RECOVER);
    await expect(open).toBeVisible({ timeout: 10_000 });
    await waitHydrated(open);
    return { banner, open };
}
const headerBalance = (page: Page, n: number) =>
    expect(profileLink(page)).toHaveAccessibleName(new RegExp(`보유 ${n.toLocaleString('ko-KR')} 코인`), { timeout: 10_000 });

test.describe('4. 확인 모달', () => {
    test('버튼 → 확인 모달(제목·설명·[취소]·[10코인 사용]), 처음 포커스는 [취소], 아직 요청 없음', async ({ page }) => {
        const { open } = await openRecoverable(page);
        await expect(open).toHaveAttribute('aria-haspopup', 'dialog');
        await open.dblclick();
        const d = dialogOf(page);
        await expect(d).toHaveCount(1);
        await expect(d).toBeVisible();
        await expect(d).toHaveAttribute('aria-modal', 'true');
        await expect(text(d, DIALOG_DESC)).toBeVisible();
        await expect(button(d, CANCEL)).toBeVisible();
        await expect(button(d, CONFIRM)).toBeVisible();
        await expect(button(d, CANCEL)).toBeFocused();
        await page.waitForTimeout(500);
        expect(await recoveryCalls(), '복구 요청 없음').toEqual([]);
    });

    for (const how of ['취소', 'Esc'] as const) {
        test(`${how}로 닫으면 요청 없이 배너가 그대로이고 포커스가 배너 버튼으로 돌아온다`, async ({ page }) => {
            const { open } = await openRecoverable(page);
            await open.click();
            const d = dialogOf(page);
            await expect(d).toBeVisible();
            if (how === '취소') await button(d, CANCEL).click();
            else await page.keyboard.press('Escape');
            await expect(d).toHaveCount(0);
            await expect(open).toBeFocused();
            await page.waitForTimeout(500);
            await expect(open, '0.5초 뒤에도 포커스').toBeFocused({ timeout: 100 });
            expect(await recoveryCalls()).toEqual([]);
            await headerBalance(page, BALANCE);
        });
    }
});

test.describe('4. 복구 성공', () => {
    test('두 번 눌러도 요청 한 번, 요청 중 "처리하는 중…", 성공: 배너 사라짐·6일 이어짐·잔액 −10·토스트·포커스·코인 내역', async ({ page }) => {
        const { open } = await openRecoverable(page, { extra: { delays: { [RECOVERY_KEY]: 1_500 } } });
        await headerBalance(page, BALANCE);
        await page.evaluate(() => ((window as unknown as { __qaMark: number }).__qaMark = 1));
        await open.click();
        const d = dialogOf(page);
        await button(d, CONFIRM).dblclick();
        await expect(text(d, BUSY).or(d.getByRole('button', { name: BUSY }))).toBeVisible({ timeout: 1_000 });
        await expect(d).toHaveCount(0, { timeout: 10_000 });
        const calls = await recoveryCalls();
        expect(calls, '복구 요청 한 번').toHaveLength(1);
        await expect(heading(page, BANNER_TITLE)).toHaveCount(0);
        await expect(page.getByRole('button', { name: RECOVER })).toHaveCount(0);
        const tile = await tileOf(page);
        await expect(tile).toContainText('6일 연속 학습');
        expect(await shownText(tile)).not.toContain(WAITING);
        expect(isStreakFlame(await flameColor(tile)), '다시 테마색 불꽃').toBe(true);
        await headerBalance(page, BALANCE - 10);
        await expectToast(page, RECOVER_TOAST);
        // 포커스는 타일 값 줄 안(버튼·배너가 사라졌다), 0.5초 뒤에도
        await expect
            .poll(() => page.evaluate(() => (document.activeElement as HTMLElement | null)?.innerText ?? ''), { message: '포커스는 타일 값 줄', timeout: 5_000 })
            .toContain('6일 연속 학습');
        await page.waitForTimeout(500);
        expect(await page.evaluate(() => (document.activeElement as HTMLElement | null)?.innerText ?? '')).toContain('6일 연속 학습');
        // 코인 내역: 새로고침 없이 "연속 학습 복구" −10
        const history = await historyCard(page);
        const row = history.getByRole('listitem').filter({ hasText: '연속 학습 복구' });
        await expect(row).toHaveCount(1, { timeout: 10_000 });
        await expect(row).toContainText(/[−-]10/);
        expect(await page.evaluate(() => (window as unknown as { __qaMark?: number }).__qaMark), '새로고침 없음').toBe(1);
        // 다시 읽어도 이어진 값
        await page.reload();
        await expect(profileHeading(page)).toBeVisible({ timeout: 15_000 });
        await expect(await tileOf(page)).toContainText('6일 연속 학습');
        await expect(heading(page, BANNER_TITLE)).toHaveCount(0);
    });

    test('잔액이 정확히 10이면 켜져 있고 복구하면 0이 된다', async ({ page }) => {
        const { open } = await openRecoverable(page, { balance: 10 });
        expect(await isOff(open)).toBe(false);
        await open.click();
        await button(dialogOf(page), CONFIRM).click();
        await expect(dialogOf(page)).toHaveCount(0, { timeout: 10_000 });
        await headerBalance(page, 0);
        await expect(await tileOf(page)).toContainText('6일 연속 학습');
    });
});

test.describe('5. 잔액 부족', () => {
    test('잔액 9: aria-disabled·"코인이 부족해요." 설명, 포커스 가능, 눌러도 모달·요청 없음', async ({ page }) => {
        const { banner, open } = await openRecoverable(page, { balance: 9 });
        await expect.poll(() => isOff(open)).toBe(true);
        expect(await open.evaluate((el) => (el as HTMLButtonElement).disabled), 'disabled 속성이 아님(Tab이 닿는다)').toBe(false);
        expect(await open.evaluate((el) => (el as HTMLElement).tabIndex)).toBeGreaterThanOrEqual(0);
        await expect(text(banner, LOW)).toHaveCount(1);
        await expect(text(banner, LOW)).toBeVisible();
        expect(await described(open)).toContain(LOW);
        await open.focus();
        await expect(open).toBeFocused();
        await open.click({ force: true });
        await page.waitForTimeout(500);
        await expect(dialogOf(page)).toHaveCount(0);
        expect(await recoveryCalls()).toEqual([]);
        await expect(await tileOf(page)).toContainText(WAITING);
    });

    test('잔액 10 이상이면 "코인이 부족해요." 줄이 보이지 않는다', async ({ page }) => {
        const { banner, open } = await openRecoverable(page, { balance: 10 });
        expect(await isOff(open)).toBe(false);
        await expect(text(banner, LOW)).toHaveCount(0);
    });

    test('잔액을 모르면(내 정보에 코인 없음) 누를 수 있고, 409 "코인이 부족해요."는 한 줄만 나오고 내 정보를 다시 읽는다', async ({ page }) => {
        const { open } = await openRecoverable(page, { balance: null });
        expect(await isOff(open)).toBe(false);
        const before = (await backendCalls('GET', '/users/me')).length;
        await open.click();
        const d = dialogOf(page);
        await button(d, CONFIRM).click();
        await expect(text(page, LOW)).toHaveCount(1, { timeout: 5_000 });
        await expect(text(page, LOW)).toBeVisible();
        await expect(page.getByRole('alert').filter({ hasText: LOW }), '오류 줄에 또 읽히지 않는다').toHaveCount(0);
        expect((await recoveryCalls()).length).toBe(1);
        await expect.poll(async () => (await backendCalls('GET', '/users/me')).length, { message: '내 정보를 다시 읽음' }).toBeGreaterThan(before);
    });

    test('잔액을 알아도 서버가 409 "코인이 부족해요."이면 같은 줄이 보이고 잔액을 다시 읽는다', async ({ page }) => {
        const { open } = await openRecoverable(page, { extra: { errors: { [RECOVERY_KEY]: nest(409, LOW) } } });
        const before = (await backendCalls('GET', '/users/me')).length;
        await open.click();
        await button(dialogOf(page), CONFIRM).click();
        await expect(text(page, LOW)).toHaveCount(1, { timeout: 5_000 });
        await expect(page.getByRole('alert').filter({ hasText: LOW })).toHaveCount(0);
        await expect.poll(async () => (await backendCalls('GET', '/users/me')).length).toBeGreaterThan(before);
        await expect(await tileOf(page)).toContainText(WAITING);
    });
});

test.describe('6. 복구 실패', () => {
    test('409 "지금은 복구할 수 없어요.": 오류 줄(role="alert"), 잔액·타일 그대로, 닫으면 상태를 다시 읽어 배너가 맞게 바뀐다', async ({ page }) => {
        const { open } = await openRecoverable(page, { extra: { errors: { [RECOVERY_KEY]: nest(409, CANNOT) } } });
        // 기한이 지나 서버에서는 이미 끊긴 상태가 된 것으로 둔다
        await patchFakes({ streak: NONE });
        const before = (await backendCalls('GET', '/users/me/streak')).length;
        await open.click();
        const d = dialogOf(page);
        await button(d, CONFIRM).click();
        const alert = d.getByRole('alert').filter({ hasText: CANNOT });
        await expect(alert).toHaveCount(1, { timeout: 5_000 });
        await expect(alert).toBeVisible();
        await headerBalance(page, BALANCE);
        await button(d, CANCEL).click();
        await expect(d).toHaveCount(0);
        await expect.poll(async () => (await backendCalls('GET', '/users/me/streak')).length, { message: '연속 상태를 다시 읽음' }).toBeGreaterThan(before);
        await expect(heading(page, BANNER_TITLE)).toHaveCount(0, { timeout: 5_000 });
        await expect(await tileOf(page)).toContainText(TILE_NONE);
        await headerBalance(page, BALANCE);
    });

    test('서버 오류(500, message 없음): 모달 안 오류 줄, 잔액·일수 그대로, 다시 눌러 성공할 수 있다', async ({ page }) => {
        const { open } = await openRecoverable(page, { extra: { errors: { [RECOVERY_KEY]: nest(500) } } });
        await open.click();
        const d = dialogOf(page);
        await button(d, CONFIRM).click();
        const alert = d.getByRole('alert').filter({ hasText: RECOVER_FAILED });
        await expect(alert).toHaveCount(1, { timeout: 5_000 });
        await headerBalance(page, BALANCE);
        await expect(button(d, CONFIRM)).toBeEnabled();
        await expect(button(d, CANCEL)).toBeEnabled();
        expect(await shownText(await tileOf(page))).not.toContain('일 연속 학습');
        await patchFakes({ errors: { [RECOVERY_KEY]: null } });
        await button(d, CONFIRM).click();
        await expect(d).toHaveCount(0, { timeout: 10_000 });
        expect((await recoveryCalls()).length, '두 번째 시도').toBe(2);
        await headerBalance(page, BALANCE - 10);
        await expect(await tileOf(page)).toContainText('6일 연속 학습');
    });

    test('네트워크 오류(연결 끊김): 같은 실패 줄, 잔액 그대로', async ({ page }) => {
        const { open } = await openRecoverable(page, { extra: { failures: { '/users/me/streak/recovery': 'drop' } } });
        await open.click();
        const d = dialogOf(page);
        await button(d, CONFIRM).click();
        await expect(d.getByRole('alert').filter({ hasText: RECOVER_FAILED })).toHaveCount(1, { timeout: 10_000 });
        await headerBalance(page, BALANCE);
        await expect(button(d, CONFIRM)).toBeEnabled();
    });
});

// ═════════════════════════════════════════════════════════════
// 8~10, 13. 내 배지 카드
// ═════════════════════════════════════════════════════════════
test.describe('8~9. 내 배지 10칸', () => {
    test('제목 "내 배지", "4 / 10 달성", 안내 글, 프로필 정보 다음·코인 내역 앞·계정 관리 위, 같은 열', async ({ page }) => {
        await openMypage(page);
        const card = await badgeCard(page);
        await expect(text(card, '4 / 10 달성').or(card.getByText('4 / 10 달성'))).toBeVisible({ timeout: 10_000 });
        const t = await shownText(card);
        expect(t).toContain(GUIDE);
        expect(t).toContain(GUIDE_UNPIN);
        const [info, badges, history, account] = [
            await rect(await infoCard(page)),
            await rect(card),
            await rect(await historyCard(page)),
            await rect(await boxOf(page, heading(page, ACCOUNT_HEADING))),
        ];
        expect(badges.y, '프로필 정보 다음').toBeGreaterThanOrEqual(info.y + info.height - 1);
        expect(history.y, '코인 내역 앞').toBeGreaterThanOrEqual(badges.y + badges.height - 1);
        expect(account.y, '계정 관리 위').toBeGreaterThanOrEqual(history.y + history.height - 1);
        expect(Math.abs(badges.x - info.x), '같은 열').toBeLessThanOrEqual(1);
        expect(Math.abs(badges.width - info.width)).toBeLessThanOrEqual(1);
    });

    test('달성 수는 획득한 수와 같다(0·4·9·10)', async ({ page }) => {
        const all = Object.fromEntries(BADGES.map((b) => [b.code, '2026-12-01T05:30:00Z']));
        const { IMPREGNABLE: _skip, ...nine } = all;
        void _skip;
        for (const [earned, n] of [
            [{}, 0],
            [AWARDED, 4],
            [nine, 9],
            [all, 10],
        ] as const) {
            await openMypage(page, { badges: { earned, pinned: null } });
            await expect((await badgeCard(page)).getByText(`${n} / 10 달성`)).toBeVisible({ timeout: 10_000 });
        }
    });

    test('10칸이 정해진 순서로 보이고 획득·미획득·대표가 이름·aria로 구분된다(색만으로 구분하지 않음)', async ({ page }) => {
        const card = await openBadges(page);
        const btns = badgeButtons(card);
        for (const [i, b] of BADGES.entries()) {
            const el = btns.nth(i);
            await expect(el, `${i + 1}번째`).toHaveAccessibleName(new RegExp(b.name));
            await expect(text(el, b.name).first(), `${b.name} 보이는 이름`).toBeVisible();
            if (b.code === 'FIRST_STEP') {
                await expect(el).toHaveAccessibleName(/대표 배지/);
                await expect(el).toHaveAttribute('aria-pressed', 'true');
                await expect(el).toHaveAccessibleName(/획득함/);
            } else if (b.code in AWARDED) {
                await expect(el).toHaveAccessibleName(/획득함/);
                await expect(el).not.toHaveAccessibleName(/대표 배지/);
                await expect(el).toHaveAttribute('aria-pressed', 'false');
            } else {
                await expect(el).toHaveAccessibleName(new RegExp(NOT_EARNED));
                await expect(el).not.toHaveAccessibleName(/획득함|대표 배지/);
                await expect(el).toHaveAttribute('aria-disabled', 'true');
                expect(await el.evaluate((n) => (n as HTMLButtonElement).disabled), '포커스 가능').toBe(false);
            }
        }
        await expect(btns.filter({ hasText: /대표 배지/ }), '대표는 하나').toHaveCount(1);
        expect(await card.locator('[aria-pressed="true"]').count()).toBe(1);
    });

    test('시각 구분: 못 얻은 칸 점선, 대표 칸은 핀 아이콘이 더 있고 테두리가 굵거나 링이 있다', async ({ page }) => {
        const card = await openBadges(page);
        const frame = (code: string) =>
            badgeBtn(card, code).evaluate((el) => {
                const cands = [el, ...Array.from(el.querySelectorAll('*')), el.parentElement].filter(Boolean) as Element[];
                const f = cands.find((c) => parseFloat(getComputedStyle(c).borderTopWidth) > 0) ?? el;
                const s = getComputedStyle(f);
                return {
                    style: s.borderTopStyle,
                    width: parseFloat(s.borderTopWidth),
                    ring: s.boxShadow !== 'none',
                    svgs: el.querySelectorAll('svg').length,
                };
            });
        const earned = await frame('KNOWLEDGE_SHARER');
        const pinned = await frame('FIRST_STEP');
        const missing = await frame('SHARPSHOOTER');
        expect(missing.style, '못 얻은 칸 테두리').toBe('dashed');
        expect(earned.style, '얻은 칸 테두리').not.toBe('dashed');
        expect(pinned.svgs, '핀 아이콘').toBeGreaterThan(earned.svgs);
        expect(pinned.width > earned.width || (pinned.ring && !earned.ring), `대표 칸 테두리·링 ${JSON.stringify({ pinned, earned })}`).toBe(true);
    });

    // #217(3-13) 완료 조건 15로 바뀜: 난공불락도 백엔드 earned대로 그린다(옛 시험 "항상 못 얻은 칸"을 대신함).
    test('난공불락은 earned가 아니면 못 얻은 칸(다른 9종을 모두 얻어도)', async ({ page }) => {
        const nine = Object.fromEntries(BADGES.filter((b) => b.code !== 'IMPREGNABLE').map((b) => [b.code, '2026-12-01T05:30:00Z']));
        const card = await openBadges(page, { badges: { earned: nine, pinned: null } });
        const el = badgeBtn(card, 'IMPREGNABLE');
        await expect(el).toHaveAccessibleName(new RegExp(NOT_EARNED));
        await expect(el).toHaveAttribute('aria-disabled', 'true');
        await expect(card.getByText('9 / 10 달성')).toBeVisible();
    });

    test('#217-15 난공불락이 earned: true면 획득 칸으로 그려지고 대표 배지로 고를 수 있다(요청 { code: "IMPREGNABLE" }, 새로고침 뒤에도 대표)', async ({ page }) => {
        const awardedAt = '2026-12-27T14:59:59Z';
        const card = await openBadges(page, { badges: { earned: { ...AWARDED, IMPREGNABLE: awardedAt }, pinned: 'FIRST_STEP' } });
        const el = badgeBtn(card, 'IMPREGNABLE');
        await expect(el).toHaveAccessibleName(new RegExp(nameOf('IMPREGNABLE')));
        await expect(el).toHaveAccessibleName(/획득함/);
        await expect(el).not.toHaveAccessibleName(new RegExp(NOT_EARNED));
        await expect(el).not.toHaveAttribute('aria-disabled', 'true');
        await expect(el).toHaveAttribute('aria-pressed', 'false');
        await expect(card.getByText('5 / 10 달성')).toBeVisible();
        await el.hover();
        await expect(card).toContainText(`${kstDot(awardedAt)} 획득`);
        await waitHydrated(el);
        await el.click();
        await expect(el).toHaveAttribute('aria-pressed', 'true');
        await expect(el).toHaveAccessibleName(/대표 배지/);
        await expect(badgeBtn(card, 'FIRST_STEP')).toHaveAttribute('aria-pressed', 'false');
        await expect.poll(async () => (await backendCalls('PUT', '/users/me/badges/pinned')).length, { timeout: 5_000 }).toBe(1);
        expect((await backendCalls('PUT', '/users/me/badges/pinned'))[0].body).toEqual({ code: 'IMPREGNABLE' });
        await expect(card.getByRole('alert')).toHaveCount(0);
        await page.reload();
        const again = await badgeCard(page);
        await expect(badgeButtons(again)).toHaveCount(10, { timeout: 10_000 });
        await expect(badgeBtn(again, 'IMPREGNABLE')).toHaveAttribute('aria-pressed', 'true');
    });

    test('1280px 4열(4·4·2줄), 320px 3열(3·3·3·1줄)', async ({ page }) => {
        for (const [width, rows] of [
            [1280, [4, 4, 2]],
            [320, [3, 3, 3, 1]],
        ] as const) {
            const card = await openBadges(page, {}, width);
            const ys: number[] = [];
            for (let i = 0; i < 10; i += 1) ys.push(Math.round((await rect(badgeButtons(card).nth(i))).y));
            const counts = [...new Set(ys)].map((y) => ys.filter((v) => Math.abs(v - y) <= 2).length);
            expect(counts, `${width}px 줄별 칸 수`).toEqual(rows);
        }
    });
});

test.describe('10. 정보 칸(hover·포커스·누름)', () => {
    /** 처음 글이 든 aria-live 영역에 표시를 달아 같은 요소를 계속 본다 */
    async function infoPanel(page: Page, card: Locator): Promise<Locator> {
        const key = 'qa-info-panel';
        await expect(card.getByText(INFO_DEFAULT)).toBeVisible();
        await card.getByText(INFO_DEFAULT).evaluate((el, key) => {
            for (let e: Element | null = el; e; e = e.parentElement) {
                if (e.getAttribute('aria-live') === 'polite') {
                    e.setAttribute('data-qa-info', key);
                    return;
                }
            }
            throw new Error('정보 칸에 aria-live="polite" 영역이 없음');
        }, key);
        return page.locator(`[data-qa-info="${key}"]`);
    }

    test('처음 안내 글 → hover로 대표·얻은·못 얻은 배지 정보(이름·조건·획득일), 같은 영역·카드 높이 그대로', async ({ page }) => {
        const card = await openBadges(page);
        const panel = await infoPanel(page, card);
        const h0 = (await rect(card)).height;
        await badgeBtn(card, 'KNOWLEDGE_SHARER').hover();
        await expect(panel).toContainText(nameOf('KNOWLEDGE_SHARER'));
        await expect(panel).toContainText(conditionOf('KNOWLEDGE_SHARER'));
        await expect(panel).toContainText(`${kstDot(AWARDED.KNOWLEDGE_SHARER)} 획득`);
        await badgeBtn(card, 'FIRST_STEP').hover();
        await expect(panel).toContainText(`${kstDot(AWARDED.FIRST_STEP)} 획득`);
        await expect(panel).toContainText('대표 배지예요');
        await badgeBtn(card, 'IMPREGNABLE').hover();
        await expect(panel).toContainText(nameOf('IMPREGNABLE'));
        await expect(panel).toContainText(conditionOf('IMPREGNABLE'));
        await expect(panel).toContainText(NOT_EARNED);
        expect((await rect(card)).height, '카드 높이 그대로').toBeCloseTo(h0, 0);
        expect(await panel.getAttribute('aria-live')).toBe('polite');
    });

    test('키보드 포커스와 누름(못 얻은 배지)으로도 바뀌고, 못 얻은 배지를 눌러도 대표·요청이 바뀌지 않는다', async ({ page }) => {
        const card = await openBadges(page);
        const panel = await infoPanel(page, card);
        await badgeBtn(card, 'QUIZ_MASTER').focus();
        await expect(panel).toContainText(`${kstDot(AWARDED.QUIZ_MASTER)} 획득`);
        await badgeBtn(card, 'BEST_TUTOR').focus();
        await expect(panel).toContainText(conditionOf('BEST_TUTOR'));
        await expect(panel).toContainText(NOT_EARNED);
        // aria-disabled 칸은 Playwright 기본 클릭이 막히므로 force로 사용자의 눌러 보기를 흉내 낸다
        await badgeBtn(card, 'POLYMATH').click({ force: true });
        await expect(panel).toContainText(conditionOf('POLYMATH'));
        await expect(panel).toContainText(NOT_EARNED);
        await page.waitForTimeout(500);
        expect(await backendCalls('PUT', '/users/me/badges/pinned'), '요청 없음').toEqual([]);
        await expect(badgeBtn(card, 'FIRST_STEP')).toHaveAttribute('aria-pressed', 'true');
        await expect(card.getByRole('alert')).toHaveCount(0);
    });
});

test.describe('11. 대표 배지 고정·해제·실패', () => {
    const PIN = 'PUT /users/me/badges/pinned';
    const pinnedCalls = () => backendCalls('PUT', '/users/me/badges/pinned');

    test('얻은 배지를 누르면 바로 대표가 바뀌고(핀 이동) 요청 본문은 { code }, 새로고침해도 유지', async ({ page }) => {
        const card = await openBadges(page, { extra: { delays: { [PIN]: 1_500 } } });
        await badgeBtn(card, 'KNOWLEDGE_SHARER').click();
        await expect(badgeBtn(card, 'KNOWLEDGE_SHARER'), '요청이 끝나기 전에 바뀜').toHaveAttribute('aria-pressed', 'true', { timeout: 700 });
        await expect(badgeBtn(card, 'FIRST_STEP')).toHaveAttribute('aria-pressed', 'false', { timeout: 700 });
        await expect.poll(async () => (await pinnedCalls()).length, { timeout: 5_000 }).toBe(1);
        expect((await pinnedCalls())[0].body).toEqual({ code: 'KNOWLEDGE_SHARER' });
        await page.waitForTimeout(2_000);
        expect(await card.locator('[aria-pressed="true"]').count(), '대표는 하나').toBe(1);
        await expect(card.getByRole('alert')).toHaveCount(0);
        await page.reload();
        const again = await badgeCard(page);
        await expect(badgeButtons(again)).toHaveCount(10, { timeout: 10_000 });
        await expect(badgeBtn(again, 'KNOWLEDGE_SHARER')).toHaveAttribute('aria-pressed', 'true');
        await expect(badgeBtn(again, 'FIRST_STEP')).toHaveAttribute('aria-pressed', 'false');
    });

    test('빠르게 두 번 눌러도 요청은 한 번이고 대표로 남는다(해제되지 않음)', async ({ page }) => {
        const card = await openBadges(page, { extra: { delays: { [PIN]: 1_500 } } });
        await badgeBtn(card, 'PASSION_START').dblclick();
        await page.waitForTimeout(2_500);
        const calls = await pinnedCalls();
        expect(calls).toHaveLength(1);
        expect(calls[0].body).toEqual({ code: 'PASSION_START' });
        await expect(badgeBtn(card, 'PASSION_START')).toHaveAttribute('aria-pressed', 'true');
    });

    test('대표 배지를 다시 누르면 해제된다({ code: null }), 새로고침해도 대표 없음', async ({ page }) => {
        const card = await openBadges(page);
        await badgeBtn(card, 'FIRST_STEP').click();
        await expect(badgeBtn(card, 'FIRST_STEP')).toHaveAttribute('aria-pressed', 'false');
        await expect.poll(async () => (await pinnedCalls()).length).toBe(1);
        expect((await pinnedCalls())[0].body).toEqual({ code: null });
        expect(await card.locator('[aria-pressed="true"]').count()).toBe(0);
        await expect(badgeButtons(card).filter({ hasText: /대표 배지/ })).toHaveCount(0);
        await page.reload();
        const again = await badgeCard(page);
        await expect(badgeButtons(again)).toHaveCount(10, { timeout: 10_000 });
        expect(await again.locator('[aria-pressed="true"]').count()).toBe(0);
    });

    for (const [name, error] of [
        ['500', nest(500)],
        ['400 아직 얻지 않은 배지', nest(400, '아직 얻지 않은 배지예요.')],
    ] as const) {
        test(`저장 실패(${name}): 이전 대표로 돌아가고 카드 안에 role="alert" 안내`, async ({ page }) => {
            const card = await openBadges(page, { extra: { errors: { [PIN]: error } } });
            await badgeBtn(card, 'KNOWLEDGE_SHARER').click();
            const alert = card.getByRole('alert').filter({ hasText: PIN_FAILED });
            await expect(alert).toHaveCount(1, { timeout: 5_000 });
            await expect(badgeBtn(card, 'FIRST_STEP'), '이전 대표로 돌아옴').toHaveAttribute('aria-pressed', 'true');
            await expect(badgeBtn(card, 'KNOWLEDGE_SHARER')).toHaveAttribute('aria-pressed', 'false');
            expect(await card.locator('[aria-pressed="true"]').count()).toBe(1);
        });
    }

    test('해제 실패: 대표가 그대로 남고 같은 안내', async ({ page }) => {
        const card = await openBadges(page, { extra: { errors: { [PIN]: nest(500) } } });
        await badgeBtn(card, 'FIRST_STEP').click();
        await expect(card.getByRole('alert').filter({ hasText: PIN_FAILED })).toHaveCount(1, { timeout: 5_000 });
        await expect(badgeBtn(card, 'FIRST_STEP')).toHaveAttribute('aria-pressed', 'true');
    });
});

test.describe('읽기 실패·읽는 중', () => {
    test('배지 읽기 500: 카드 안 "배지를 불러오지 못했어요." + [다시 시도], 눌러 다시 읽으면 10칸, 다른 카드는 그대로', async ({ page }) => {
        await openMypage(page, { extra: { errors: { 'GET /users/me/badges': nest(500) } } });
        const card = await badgeCard(page);
        await expect(text(card, BADGES_FAILED)).toBeVisible({ timeout: 10_000 });
        const retry = button(card, RETRY);
        await expect(retry).toBeVisible();
        await waitHydrated(retry);
        await expect(heading(page, INFO_HEADING)).toBeVisible();
        await expect(heading(page, HISTORY_TITLE)).toBeVisible();
        await expect(await tileOf(page)).toContainText('18일 연속 학습');
        const before = (await backendCalls('GET', '/users/me/badges')).length;
        await patchFakes({ errors: { 'GET /users/me/badges': null } });
        await retry.click();
        await expect(badgeButtons(card)).toHaveCount(10, { timeout: 10_000 });
        expect((await backendCalls('GET', '/users/me/badges')).length).toBeGreaterThan(before);
        await expect(text(card, BADGES_FAILED)).toHaveCount(0);
    });

    test('읽는 중: 10칸 크기의 aria-busy 자리표시, 칸 버튼은 아직 없다', async ({ page }) => {
        await resetFakes(myFakes({ extra: { delays: { 'GET /users/me/badges': 6_000 } } }));
        await signIn(page);
        await page.goto('/mypage');
        await expect(profileHeading(page)).toBeVisible({ timeout: 15_000 });
        await expect(heading(page, BADGES_TITLE)).toBeVisible();
        // "내 배지" 카드 안의 자리표시만 본다. 다른 카드(코인 내역 등)의 자리표시는 재는 사이에 사라질 수 있다
        const busy = (await badgeCard(page)).locator('[aria-busy="true"]').filter({ visible: true });
        await expect(busy, '내 배지 자리표시').toHaveCount(1, { timeout: 4_000 });
        expect((await rect(busy)).height, '자리표시 높이').toBeGreaterThan(250);
        await expect(page.getByRole('button', { name: new RegExp(NAMES[0]) })).toHaveCount(0);
        await expect(page.getByRole('button', { name: new RegExp(NAMES[0]) })).toHaveCount(1, { timeout: 15_000 });
    });
});

// ═════════════════════════════════════════════════════════════
// 12. 프로필 모달 대표 배지
// ═════════════════════════════════════════════════════════════
test.describe('12. 프로필 모달 대표 배지', () => {
    const A = { id: 'user-3', nickname: '준호 (테스트)' };
    const B = { id: 'user-4', nickname: '하린 (테스트)' };
    const C = { id: 'user-5', nickname: '민지 (테스트)' };
    const memberList: FakeMember[] = [
        { id: 'user-1', nickname: 'tester', isHost: false, likes: 17 },
        { id: 'user-2', nickname: '지우 (테스트)', isHost: true, likes: 12 },
        { ...A, isHost: false, likes: 32 },
        { ...B, isHost: false, likes: 27 },
        { ...C, isHost: false, likes: 22 },
    ];

    /** 멤버 응답에 모달이 쓰지 않아야 할 값과 pinnedBadge를 넣는다 */
    async function openRanking(page: Page, width = 1280) {
        await openStudy(page, { memberList }, width);
        const key = `/studies/study-1/members`;
        const base = (await readFakes()).responses[key] as Record<string, unknown>[];
        const extra: Record<string, Record<string, unknown>> = {
            [A.id]: { pinnedBadge: { code: 'FIRST_STEP', name: '첫 발걸음' } },
            [B.id]: { pinnedBadge: null },
            [C.id]: {},
        };
        await patchFakes({
            responses: { [key]: base.map((m) => ({ ...m, ...(extra[m.id as string] ?? {}), email: 'hidden@example.com', coinBalance: 99, streakDays: 12 })) },
        });
        await page.reload();
        await expect(heading(page, RANKING_TITLE)).toBeVisible({ timeout: 15_000 });
        await waitHydrated(page.getByRole('button', { name: `${A.nickname} 프로필 보기`, exact: true }));
    }
    const open = async (page: Page, nickname: string) => {
        await page.getByRole('button', { name: `${nickname} 프로필 보기`, exact: true }).click();
        const d = page.getByRole('dialog');
        await expect(d).toBeVisible();
        return d;
    };

    test('대표 배지가 있으면 이름이 보이고(버튼 아님), 이메일·코인·연속·다른 배지는 보이지 않는다', async ({ page }) => {
        await openRanking(page);
        const d = await open(page, A.nickname);
        await expect(d).toContainText('첫 발걸음');
        const t = await shownText(d);
        for (const other of NAMES.filter((n) => n !== '첫 발걸음')) expect(t, `다른 배지 ${other}`).not.toContain(other);
        expect(t).not.toMatch(/hidden@example\.com|99|연속|코인|12일/);
        await expect(d.getByRole('button'), '닫기 하나').toHaveCount(1);
        await expect(d.getByRole('button', { name: '닫기', exact: true })).toBeVisible();
        const chip = await rect(d.getByText('첫 발걸음').first());
        const box = await rect(d);
        expect(chip.x).toBeGreaterThanOrEqual(box.x);
        expect(chip.x + chip.width).toBeLessThanOrEqual(box.x + box.width + 1);
        await expectContrast(d.getByText('첫 발걸음').first(), '대표 배지 글');
        await page.keyboard.press('Escape');
        await expect(d).toHaveCount(0);
    });

    for (const who of [B, C]) {
        test(`대표 배지가 ${who === B ? 'null' : '필드 없음'}이면 지금 모양 그대로(배지·"대표 배지" 글 없음)`, async ({ page }) => {
            await openRanking(page);
            const d = await open(page, who.nickname);
            const t = await shownText(d);
            expect(t).toContain(who.nickname);
            expect(t).not.toContain('대표 배지');
            for (const n of NAMES) expect(t, `배지 ${n}`).not.toContain(n);
            expect(t.replace(who.nickname, '').trim(), '첫 글자 말고는 글 없음').toHaveLength(who.nickname[0].length);
            await expect(d.getByRole('button')).toHaveCount(1);
        });
    }

    test('320px: 모달 안에 들어가고 가로 넘침이 없다', async ({ page }) => {
        await openRanking(page, 320);
        const d = await open(page, A.nickname);
        await expect(d).toContainText('첫 발걸음');
        expect(await pageOverflow(page)).toBeLessThanOrEqual(0);
        const [b, c] = [await rect(d), await rect(d.getByText('첫 발걸음').first())];
        expect(c.x).toBeGreaterThanOrEqual(b.x);
        expect(c.x + c.width).toBeLessThanOrEqual(b.x + b.width + 1);
        expect(b.x + b.width).toBeLessThanOrEqual(320 + 0.5);
    });
});

// ═════════════════════════════════════════════════════════════
// 14. 320px
// ═════════════════════════════════════════════════════════════
test.describe('14. 320px', () => {
    test('복구 대기: 넘침 없음, 배너는 위아래로 쌓이고 버튼 글이 잘리지 않으며 44px 이상, 타일·배너가 화면 안', async ({ page }) => {
        const { banner, open } = await openRecoverable(page, {}, 320);
        await page.evaluate(() => document.fonts.ready.then(() => undefined));
        expect(await pageOverflow(page)).toBeLessThanOrEqual(0);
        const [bb, ob] = [await rect(banner), await rect(open)];
        const desc = await rect(text(banner, BANNER_DESC));
        const title = await rect(heading(page, BANNER_TITLE));
        expect(ob.y, '버튼이 설명 아래로 쌓임').toBeGreaterThanOrEqual(desc.y + desc.height - 1);
        expect(desc.y).toBeGreaterThanOrEqual(title.y + title.height - 1);
        expect(ob.height, '버튼 높이').toBeGreaterThanOrEqual(44);
        expect(ob.width, '버튼 폭').toBeGreaterThanOrEqual(44);
        expect(ob.x).toBeGreaterThanOrEqual(bb.x - 0.5);
        expect(ob.x + ob.width).toBeLessThanOrEqual(bb.x + bb.width + 0.5);
        const clipped = await open.evaluate((el) => el.scrollWidth > el.clientWidth + 1);
        expect(clipped, '버튼 글 잘림').toBe(false);
        expect(await open.evaluate((el) => el.getBoundingClientRect().right), '화면 안').toBeLessThanOrEqual(320);
        const tile = await rect(await tileOf(page));
        expect(tile.x + tile.width).toBeLessThanOrEqual(320 + 0.5);
        await open.click();
        const d = dialogOf(page);
        await expect(d).toBeVisible();
        const db = await rect(d);
        expect(db.x).toBeGreaterThanOrEqual(0);
        expect(db.x + db.width).toBeLessThanOrEqual(320 + 0.5);
        expect(await pageOverflow(page)).toBeLessThanOrEqual(0);
    });

    test('잔액 부족: "코인이 부족해요." 줄이 버튼 아래 화면 안에서 잘리지 않는다', async ({ page }) => {
        const { banner, open } = await openRecoverable(page, { balance: 3 }, 320);
        const low = text(banner, LOW);
        await expect(low).toBeVisible();
        const [lb, ob] = [await rect(low), await rect(open)];
        expect(lb.y).toBeGreaterThanOrEqual(ob.y + ob.height - 1);
        expect(lb.x + lb.width).toBeLessThanOrEqual(320 + 0.5);
        expect(await pageOverflow(page)).toBeLessThanOrEqual(0);
    });

    test('배지 3열: 칸이 44px 이상이고 이름·정보 칸이 화면 밖으로 나가지 않으며 글이 잘리지 않는다', async ({ page }) => {
        const card = await openBadges(page, { streak: RECOVERABLE }, 320);
        await page.evaluate(() => document.fonts.ready.then(() => undefined));
        expect(await pageOverflow(page)).toBeLessThanOrEqual(0);
        const cb = await rect(card);
        for (let i = 0; i < 10; i += 1) {
            const el = badgeButtons(card).nth(i);
            const b = await rect(el);
            expect(b.width, `${NAMES[i]} 폭`).toBeGreaterThanOrEqual(44);
            expect(b.height, `${NAMES[i]} 높이`).toBeGreaterThanOrEqual(44);
            expect(b.x, `${NAMES[i]} 왼쪽`).toBeGreaterThanOrEqual(cb.x - 0.5);
            expect(b.x + b.width, `${NAMES[i]} 오른쪽`).toBeLessThanOrEqual(Math.min(cb.x + cb.width, 320) + 0.5);
            const inner = await el.evaluate((n) => {
                const box = n.getBoundingClientRect();
                const walker = document.createTreeWalker(n, NodeFilter.SHOW_TEXT);
                for (let t = walker.nextNode(); t; t = walker.nextNode()) {
                    const p = t.parentElement as HTMLElement;
                    const r = p.getBoundingClientRect();
                    if (r.width <= 1 || r.height <= 1 || !(t.textContent ?? '').trim()) continue;
                    if (r.left < box.left - 0.5 || r.right > box.right + 0.5 || p.scrollWidth > p.clientWidth + 1) return false;
                }
                return true;
            });
            expect(inner, `${NAMES[i]} 글이 칸 안`).toBe(true);
        }
        await badgeBtn(card, 'IMPREGNABLE').hover();
        await expect(card).toContainText(conditionOf('IMPREGNABLE'));
        const panel = await rect(card.getByText(conditionOf('IMPREGNABLE')).first());
        expect(panel.x).toBeGreaterThanOrEqual(0);
        expect(panel.x + panel.width).toBeLessThanOrEqual(320 + 0.5);
        expect(await pageOverflow(page)).toBeLessThanOrEqual(0);
    });

    test('aside 연속 참여 카드(복구 대기·ACTIVE 365일)도 화면 안에 들어간다', async ({ page }) => {
        for (const streak of [RECOVERABLE, ACTIVE(365)]) {
            await openStudy(page, { streak }, 320);
            await expect(text(page, ASIDE_LABEL)).toBeVisible({ timeout: 10_000 });
            const c = await rect(await asideCard(page));
            expect(c.x).toBeGreaterThanOrEqual(0);
            expect(c.x + c.width).toBeLessThanOrEqual(320 + 0.5);
            expect(await pageOverflow(page)).toBeLessThanOrEqual(0);
        }
    });
});

// ═════════════════════════════════════════════════════════════
// 15. 색 대비
// ═════════════════════════════════════════════════════════════
test.describe('15. 색 대비 4.5:1 이상, 글에 흐림 없음', () => {
    test('복구 배너(제목·설명·버튼), 꺼진 버튼의 이유 줄, 타일 글', async ({ page }) => {
        const { banner, open } = await openRecoverable(page);
        await expectContrast(heading(page, BANNER_TITLE), '배너 제목');
        await expectContrast(text(banner, BANNER_DESC), '배너 설명');
        await expectContrast(open, '복구 버튼 글');
        await expectContrast(text(page, TILE_LABEL), '타일 라벨');
        await expectContrast(text(await tileOf(page), WAITING), '복구 대기 중');
        await open.hover();
        await expectContrast(open, '복구 버튼 글(hover)');
        await openRecoverable(page, { balance: 4 });
        const banner2 = await bannerOf(page);
        await expectContrast(text(banner2, LOW), '코인이 부족해요.');
        await expectContrast(button(banner2, RECOVER), '꺼진 복구 버튼 글');
    });

    test('배지: 달성 수·안내 글·이름(대표·얻은·못 얻은) 모두 4.5 이상이고 흐리지 않다', async ({ page }) => {
        const card = await openBadges(page);
        await expectContrast(card.getByText('4 / 10 달성'), '달성 수');
        await expectContrast(card.getByText(GUIDE, { exact: false }).first(), '안내 글');
        for (const code of ['FIRST_STEP', 'KNOWLEDGE_SHARER', 'SHARPSHOOTER', 'IMPREGNABLE']) {
            await expectContrast(text(badgeBtn(card, code), nameOf(code)).first(), `${nameOf(code)} 이름`);
        }
        await expectContrast(card.getByText(INFO_DEFAULT), '정보 칸 처음 글');
        await badgeBtn(card, 'SHARPSHOOTER').hover();
        await expectContrast(card.getByText(NOT_EARNED).first(), '정보 칸 글');
    });

    test('aside 연속 참여 카드 글(ACTIVE·복구 대기·NONE)', async ({ page }) => {
        for (const [streak, label] of [
            [ACTIVE(18), '18일 연속 참여'],
            [RECOVERABLE, WAITING],
            [NONE, ASIDE_NONE_HINT],
        ] as const) {
            await openStudy(page, { streak });
            await expect(text(page, ASIDE_LABEL)).toBeVisible({ timeout: 10_000 });
            const card = await asideCard(page);
            await expectContrast(text(card, ASIDE_LABEL), '라벨');
            await expectContrast(card.getByText(label).first(), label);
        }
    });
});

// ═════════════════════════════════════════════════════════════
// 16. 옛 백엔드(새 API 404)
// ═════════════════════════════════════════════════════════════
test.describe('16. 백엔드에 아직 없으면 연속·배지 칸이 모두 숨고 기존 화면은 그대로', () => {
    test('마이페이지: 타일·배너·내 배지·오류 글 없음, 프로필·잔디·코인 내역·계정 관리는 정상', async ({ page }) => {
        await openMypage(page, { streakApi: false });
        await page.waitForTimeout(800);
        const body = await page.locator('body').evaluate((el) => (el as HTMLElement).innerText);
        for (const w of ['내 배지', '연속 학습', WAITING, RECOVER, BANNER_TITLE, '달성', TILE_FAILED, BADGES_FAILED]) {
            expect(body, `화면에 없어야 하는 글 "${w}"`).not.toContain(w);
        }
        await expect(page.getByRole('button', { name: RETRY })).toHaveCount(0);
        await expect(page.locator('[aria-busy="true"]').filter({ visible: true })).toHaveCount(0);
        await expect(heading(page, INFO_HEADING)).toBeVisible();
        await expect(heading(page, HISTORY_TITLE)).toBeVisible();
        await expect(heading(page, ACCOUNT_HEADING)).toBeVisible();
        await expect(text(page, ME.email)).toBeVisible();
    });

    test('새 API를 시도하지만 404를 받아 조용히 숨는다(마이페이지·스터디 모두 읽기 요청이 간다)', async ({ page }) => {
        await openMypage(page, { streakApi: false });
        await expect.poll(async () => (await backendCalls('GET', '/users/me/streak')).length, { message: '연속 읽기를 시도함' }).toBeGreaterThan(0);
        await expect.poll(async () => (await backendCalls('GET', '/users/me/badges')).length, { message: '배지 읽기를 시도함' }).toBeGreaterThan(0);
        await page.waitForTimeout(800);
        await expect(text(page, TILE_LABEL)).toHaveCount(0);
        await expect(heading(page, BADGES_TITLE)).toHaveCount(0);
    });

    test('스터디: 연속 참여 카드 없음, 월간 퀘스트·추천 랭킹은 그대로', async ({ page }) => {
        await openStudy(page, { streakApi: false });
        await page.waitForTimeout(800);
        await expect(text(page, ASIDE_LABEL)).toHaveCount(0);
        await expect(text(page, ASIDE_NONE)).toHaveCount(0);
        await expect(heading(page, QUEST_TITLE)).toBeVisible();
        await expect(heading(page, RANKING_TITLE)).toBeVisible();
    });

    test('배지만 없어도(404) 내 배지 카드만 숨고 연속 학습 타일은 정상', async ({ page }) => {
        await openMypage(page, { extra: { errors: { 'GET /users/me/badges': nest(404, 'Cannot GET /users/me/badges') } } });
        await expect(await tileOf(page)).toContainText('18일 연속 학습');
        await page.waitForTimeout(800);
        await expect(heading(page, BADGES_TITLE)).toHaveCount(0);
        await expect(text(page, BADGES_FAILED)).toHaveCount(0);
    });

    test('연속 읽기가 404이면(배지는 정상) 타일만 숨고 배지 카드는 그대로', async ({ page }) => {
        await openMypage(page, { extra: { errors: { 'GET /users/me/streak': nest(404, 'Cannot GET /users/me/streak') } } });
        const card = await badgeCard(page);
        await expect(badgeButtons(card)).toHaveCount(10, { timeout: 10_000 });
        await page.waitForTimeout(500);
        await expect(text(page, TILE_LABEL)).toHaveCount(0);
        await expect(text(page, TILE_FAILED)).toHaveCount(0);
    });
});
