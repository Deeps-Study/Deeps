// 이슈 #158 7단계: 마이페이지(프로필·학습 잔디·닉네임 수정·계정 관리) 인수 테스트(구현 전에 완료 조건만 보고 씀)
//
// 근거: docs/stage7-mypage.md "초안 1"(완료 조건 1~40, 닉네임 수정 규칙, 탈퇴 확인 모달, 불러오기·오류, BFF)과 "QA 참고",
// docs/decisions.md(2026-12-03 7단계 질문 2~4 팀장 확정). 질문 1(잔디 넣기)은 PM 확인 중이고 A로 쓴다.
// 질문 1이 바뀌면 "학습 잔디" 절(조건 10~14)과 40, auth-matrix의 activity 행만 고친다.
//
// 가짜 백엔드(support/fake-servers.mjs)에 이번에 더한 것:
// - takenNicknames: 중복 확인이 "사용 중"으로 답할 닉네임. 백엔드처럼 내 지금 닉네임도 넣어 둔다.
// - checkDelays: 닉네임 값마다 확인 응답을 늦춘다(조건 21·22). delays는 경로 단위라 값을 가리지 못한다.
// - usersBackend: 닉네임 저장이 user.nickname을 바꾸고(남의 닉네임이면 409), 탈퇴는 { message } 200.
// - GET /users/me/activity: responses에 없으면 오늘(KST)까지 84일 0회(다른 테스트 파일이 마이페이지를 열 때도 정상 응답).
//
// 시간: 잔디 날짜는 실제 시계의 한국 날짜로 만든다(가짜 백엔드가 날짜를 주고 화면은 그대로 그린다).
//
// QA가 정한 해석(팀장 확인 필요):
// 1. "Card"는 제목(h2·h3)에서 위로 올라가 처음 만나는, 테두리 두께와 둥근 모서리가 모두 있는 요소다.
// 2. 배치(4)는 네 Card의 화면 위치로 본다. 1280px 이상: 프로필·잔디 Card의 왼쪽이 같고 폭이 320px(±1),
//    프로필 정보·계정 관리 Card는 그 오른쪽. 1279px: 네 Card의 왼쪽·폭이 같고 위에서부터 프로필 → 잔디 → 프로필 정보 → 계정 관리.
//    "본문 폭 1280px 이하"는 1920px 화면에서 프로필 Card 왼쪽 끝 ~ 프로필 정보 Card 오른쪽 끝이 1280px 이하인 것이다.
// 3. 금지 글(2)은 화면 전체(body)의 보이는 글(innerText)로 본다. "회원 탈퇴"는 있어야 하므로 "회원탈퇴"만 금지한다.
//    업로드 버튼은 이름에 "업로드"·"사진"·"이미지 변경"이 든 버튼·링크와 파일 입력칸이 없는 것으로 본다.
//    #190(3-9): 이미지 신호(imageEditable)가 없는 백엔드에서만 그렇다. 신호가 있으면 "프로필 이미지 바꾸기" 버튼과 입력칸이 하나씩 있다(profile.spec.ts).
// 4. `main-*` 검사(3)는 <main>과 그 안 요소의 class 낱말에서 변형(`hover:` 등)을 뺀 뒤 `main-`으로 시작하거나 `-main-`이 든 것이다.
// 5. 프로필 이미지(8)는 Card 안 <img>가 그 이미지를 실제로 읽었고(naturalWidth > 0), 그 img 또는 Card 안 조상 중 하나가
//    64px(±1) 정사각형에 모서리 반지름이 폭의 절반 이상인 것이다. 첫 글자는 같은 모양 안의 글로 본다.
//    이미지 주소는 Google 이미지 주소 모양이고, 브라우저에서 그 주소(또는 /_next/image 경유)를 가짜 PNG로 돌려준다.
// 6. 잔디 칸(10·11·13)은 role="img" 잔디 영역 안에서 8~20px 정사각형으로 보이는 가장 안쪽 요소다. 위 → 아래, 왼 → 오 순서로 센다.
//    색은 결정 2(PM 컬러칩 잔디 4단계 #F0F0F0·#CCEEDD·#93E7A2·#00D169)의 값과 정확히 비교한다(배경색, SVG면 fill).
// 7. 잔디가 "하나로 읽힌다"(12)는 잔디 영역의 접근성 트리가 `- img "최근 12주 활동 N회"` 한 줄이고, 그 안에 Tab으로 갈 요소가 없는 것이다.
//    호버 글은 화면에 그려진 글(브라우저 title 툴팁 아님, 결정 2)이다. 날짜 표기는 "M월 D일"(앞 0 없음), 가운데 점은 "·"(U+00B7).
// 8. "확인 요청이 가지 않는다"는 가짜 백엔드에 GET /users/me/nickname/check가 기록되지 않는 것이다. 디바운스(300ms)를 넘겨 1초 기다린다.
// 9. 상태 문구(20)는 입력칸 aria-describedby가 가리키는 요소의 글에 들어 있고, 그 글이 aria-live="polite" 영역 안에 있다.
//    "영역 하나"는 문구가 바뀌어도 같은 DOM 요소인 것으로 본다. "오류 색"은 기본 안내의 글자색과 다른 것으로 본다.
// 10. 저장 실패 문구(26·27)는 상태 문구 자리든 다른 자리든 보이면 된다(role은 보지 않는다).
// 11. 빠르게 두 번(23·31·35)은 dblclick, Enter 반복은 Enter 세 번이다. 요청을 1.5~2초 붙잡아(delays) 그 사이에 누른다.
// 12. "aria-busy 영역이 나타나지 않는다"(25)는 저장을 누른 뒤 닫힐 때까지 문서에 aria-busy="true" 요소가 한 번도 생기지 않는 것이다.
//     새로고침 없음은 window에 둔 표시가 남아 있는 것으로 본다.
// 13. 탈퇴 성공(35)은 주소가 /login(쿼리는 허용)이다. 가짜 백엔드는 탈퇴 뒤 세션을 지운다(실제 백엔드는 사용자와 토큰을 지움).
//     요청 중 Esc로 닫히지 않는 것(이슈 본문 "탈퇴 확인 모달")도 함께 본다.
// 14. 세션 만료(37)는 쿠키는 있고 세션 저장소·refresh token이 거부된 상태로 연다. 기존 처리 = "로그인 세션이 만료되었어요" 안내.
// 15. BFF 기본 문구(39)는 백엔드가 message 없는 500·502를 줄 때 응답 JSON message가 정확히 그 문구이고 상태 코드가 같은 것이다.
//     탈퇴·활동 BFF 문구(초안 1 "BFF" 절, 질문 4)도 같은 방식으로 본다.
//     백엔드 message가 있으면 그대로 전달한다고 본다("message 없이"라는 조건, 4단계 결정, 조건 36의 탈퇴 실패 문구).
//     지금 내 정보·닉네임·탈퇴 BFF는 message를 버리고 고정 문구를 준다(팀장 확인 필요).
// 16. 불러오기 실패(7)·잔디 실패(14)는 message 없는 500으로 만든다. 잔디 실패는 404(라우트 없음)·연결 끊김도 본다.
// 17. 내 정보 불러오는 중(6)은 GET /users/me를 4초 붙잡고, 그 사이 크기가 있는 aria-busy="true" 요소가 보이는 것이다.
import type { Locator, Page, Route } from '@playwright/test';
import { test, expect } from './support/browser';
import { BROWSER_URL } from './support/env';
import { patchFakes, readFakes, resetFakes, type FakeState } from './support/fakes';
import { clickUntilVisible } from './support/home';
import { anyShown } from './support/study';
import { expectSessionExpiredOnTop } from './support/session-expired';

// ─── 문구(docs/stage7-mypage.md 초안 1, 질문 4) ─────────────────
const H1 = '마이페이지';
const INFO_HEADING = '프로필 정보';
const ACCOUNT_HEADING = '계정 관리';
const ACCOUNT_DESC = '로그아웃하거나 계정을 삭제할 수 있어요.';
const GRASS_HEADING = '학습 잔디';
const GRASS_DESC = '최근 12주 동안의 활동 빈도예요.';
const NICKNAME_LABEL = '닉네임';
const EDIT = '닉네임 수정';
const SAVE = '닉네임 저장';
const CANCEL_EDIT = '수정 취소';
const GUIDE = '한글, 영문, 숫자만 사용할 수 있어요.';
const LENGTH_ERROR = '2~12자로 입력해주세요.';
const AVAILABLE_MSG = '사용할 수 있는 닉네임이에요.';
const TAKEN_MSG = '이미 존재하는 닉네임 입니다.';
const CHECK_FAILED = '확인하지 못했어요. 다시 시도해주세요.';
const CONFLICT_MSG = '이미 사용 중인 닉네임입니다.';
const SAVE_FAILED = '닉네임을 바꾸지 못했어요. 잠시 후 다시 시도해 주세요.';
const SAVED_TOAST = '닉네임을 바꿨어요.';
const LOAD_FAILED = '내 정보를 불러오지 못했어요.';
const RETRY = '다시 시도';
const LOGOUT = '로그아웃';
const WITHDRAW = '회원 탈퇴';
const DIALOG_TITLE = '정말 탈퇴하시겠어요?';
const DIALOG_DESC = '탈퇴하면 출석 기록과 계정 정보가 모두 삭제되고 복구할 수 없습니다.';
// #176 완료 조건 23: 탈퇴 모달의 코인 안내. 설명(aria-describedby)이 두 문단을 함께 가리킨다(디자인 안 6절).
const DIALOG_COIN_NOTE = '남은 코인, 코인 내역, 구매한 컬러·테마는 함께 사라지고 환불되지 않아요.';
const DIALOG_CANCEL = '취소';
const DIALOG_CONFIRM = '탈퇴하기';
const DELETE_FAILED = '회원 탈퇴를 하지 못했어요. 잠시 후 다시 시도해 주세요.';
const ACTIVITY_FAILED = '활동 기록을 불러오지 못했어요.';
const SESSION_EXPIRED = '로그인 세션이 만료되었어요';
const FORBIDDEN_WORDS = [
    '이번주 출석',
    '계정 정보',
    '연동된 계정',
    'Google',
    '프로필 및 설정',
    // #176(3-4): 코인 배지·월간 퀘스트·코인 내역이 범위 안이 되어 '코인'·'월간 퀘스트'를 뺐다(coins.spec.ts).
    // #203(3-11): 내 배지·연속 학습이 범위 안이 되어 '내 배지'·'연속 학습'을 뺐다. 옛 백엔드에서 안 보이는 것은 streak-badges.spec.ts 16이 본다.
    // #206(3-12a): 닉네임 컬러가 범위 안이 되어 '닉네임 컬러'를 뺐다. 옛 백엔드에서 안 보이는 것은 nickname-color.spec.ts 12가 본다.
    // #207(3-12b): 서비스 테마가 범위 안이 되어 '서비스 테마'를 뺐다. 옛 백엔드에서 안 보이는 것은 service-theme.spec.ts 12가 본다.
    '변경',
    '회원탈퇴',
];
/** 결정 2: PM 컬러칩 잔디 4단계(0회·1회·2회·3회 이상) */
const GRASS_COLORS = ['rgb(240, 240, 240)', 'rgb(204, 238, 221)', 'rgb(147, 231, 162)', 'rgb(0, 209, 105)'];
const grassName = (total: number) => `최근 12주 활동 ${total}회`;

// ─── 시간 ──────────────────────────────────────────────────────
const DAY = 24 * 60 * 60 * 1000;
const KST = 9 * 60 * 60 * 1000;
const kstDate = (ms = Date.now()) => new Date(ms + KST).toISOString().slice(0, 10);
const addDays = (iso: string, n: number) => new Date(Date.parse(`${iso}T00:00:00Z`) + n * DAY).toISOString().slice(0, 10);
const tooltip = (iso: string, count: number) => {
    const [, m, d] = iso.split('-');
    return `${Number(m)}월 ${Number(d)}일 · 활동 ${count}회`;
};

// ─── 가짜 데이터 ───────────────────────────────────────────────
const ME = { id: 'user-1', nickname: 'tester', email: 'tester@example.com' };
/** 다른 사람이 쓰는 닉네임 */
const TAKEN = '남의닉네임';
const NEW_NICK = 'qa새닉네임';
const MYPAGE_URL = `${BROWSER_URL}/mypage`;
const LOGIN_URL_RE = new RegExp(`^${BROWSER_URL}/login(\\?.*)?$`);
const PROFILE_IMAGE = 'https://lh3.googleusercontent.com/a/qa-fake-profile';
const PNG = Buffer.from(
    'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==',
    'base64',
);

/** 칸 i(0 = 83일 전)의 활동 수. 0·1·2·3·0·4·10이 되풀이된다(합계 12주 × 20 = 240). */
const PATTERN = [0, 1, 2, 3, 0, 4, 10];
const patternCount = (i: number) => PATTERN[i % PATTERN.length];

function activity(count: (i: number) => number = patternCount) {
    const today = kstDate();
    return { days: Array.from({ length: 84 }, (_, i) => ({ date: addDays(today, i - 83), count: count(i) })) };
}
const total = (a: ReturnType<typeof activity>) => a.days.reduce((sum, d) => sum + d.count, 0);

function week() {
    const today = kstDate();
    return Array.from({ length: 7 }, (_, i) => ({ date: addDays(today, i - 6), attended: i % 2 === 0 }));
}

interface UserOptions {
    nickname?: string;
    image?: string | null;
    accounts?: { provider: string; email: string }[];
}

function user({ nickname = ME.nickname, image = null, accounts = [{ provider: 'google', email: ME.email }] }: UserOptions = {}) {
    return { id: ME.id, nickname, image, accounts, attendance: week() };
}

interface FakeOptions extends UserOptions {
    act?: ReturnType<typeof activity>;
    extra?: Partial<FakeState>;
}

function fakes({ act = activity(), extra = {}, ...u }: FakeOptions = {}): Partial<FakeState> {
    const me = user(u);
    return {
        redis: { 'token:refresh-e2e': 'access-e2e' },
        accessTokens: ['access-e2e'],
        studies: [],
        user: me,
        responses: { '/users/me/activity': act },
        usersBackend: true,
        takenNicknames: [me.nickname, TAKEN],
        ...extra,
    };
}

const nest = (status: number, message?: string) => ({
    status,
    body: message === undefined ? { statusCode: status } : { statusCode: status, message, error: 'Error' },
});

// ─── 찾기 도우미 ───────────────────────────────────────────────
const h1 = (page: Page) => page.getByRole('heading', { level: 1, name: H1, exact: true });
const profileName = (page: Page, nickname = ME.nickname) =>
    page.getByRole('heading', { level: 2, name: nickname, exact: true }).filter({ visible: true });
const heading = (page: Page, name: string) => page.getByRole('heading', { name, exact: true }).filter({ visible: true });
const button = (scope: Page | Locator, name: string) =>
    scope.getByRole('button', { name, exact: true }).filter({ visible: true });
const editButton = (page: Page) => button(page, EDIT);
const saveButton = (page: Page) => page.getByRole('button', { name: SAVE, exact: true });
const cancelButton = (page: Page) => page.getByRole('button', { name: CANCEL_EDIT, exact: true });
const nicknameInput = (page: Page) => page.getByRole('textbox', { name: NICKNAME_LABEL, exact: true });
const text = (scope: Page | Locator, t: string) => scope.getByText(t, { exact: true }).filter({ visible: true });
const grass = (page: Page, sum: number) => page.getByRole('img', { name: grassName(sum), exact: true });
const withdrawDialog = (page: Page) => page.getByRole('dialog', { name: DIALOG_TITLE, exact: true });

async function waitHydrated(locator: Locator) {
    await expect
        .poll(() => locator.first().evaluate((el) => Object.keys(el).some((k) => k.startsWith('__react'))), {
            message: '하이드레이션',
            timeout: 20_000,
        })
        .toBe(true);
}

let cardSeq = 0;
/** 해석 1: 제목에서 위로 올라가 처음 만나는, 테두리와 둥근 모서리가 있는 요소에 표시를 달아 찾는다. */
async function cardOf(page: Page, title: Locator): Promise<Locator> {
    const key = `qa-card-${++cardSeq}`;
    await expect(title.first()).toBeVisible();
    await title.first().evaluate((el, key) => {
        for (let e = el.parentElement; e && e !== document.body; e = e.parentElement) {
            const s = getComputedStyle(e);
            if (parseFloat(s.borderTopWidth) > 0 && parseFloat(s.borderTopLeftRadius) > 0) {
                e.setAttribute('data-qa-card', key);
                return;
            }
        }
        throw new Error('Card(테두리·둥근 모서리가 있는 조상)를 찾지 못함');
    }, key);
    return page.locator(`[data-qa-card="${key}"]`);
}

async function rect(locator: Locator) {
    const b = await locator.first().boundingBox();
    if (!b) throw new Error('요소 위치를 읽지 못함');
    return b;
}

const visibleText = (locator: Locator) =>
    locator.first().evaluate((el) => (el as HTMLElement).innerText.replace(/\s+/g, ' ').trim());

async function backendCalls(method: string, path: string) {
    return (await readFakes()).calls.filter((c) => c.method === method && c.path === path);
}
const checkCalls = async () =>
    (await backendCalls('GET', '/users/me/nickname/check')).map((c) => new URLSearchParams(c.search).get('nickname'));
const saveCalls = async () => (await backendCalls('PATCH', '/users/me/nickname')).map((c) => c.body);

async function expectToast(page: Page, t: string) {
    await expect
        .poll(() => anyShown(page.getByText(t, { exact: true })), { message: `토스트 "${t}"`, timeout: 10_000 })
        .toBe(true);
}

/** 가로 스크롤이 없다(문서 폭이 화면 폭을 넘지 않는다) */
async function expectNoHorizontalScroll(page: Page) {
    const { scroll, width } = await page.evaluate(() => ({
        scroll: Math.max(document.documentElement.scrollWidth, document.body.scrollWidth),
        width: window.innerWidth,
    }));
    expect(scroll, '가로 스크롤 없음').toBeLessThanOrEqual(width);
}

/** 프로필 이미지 주소(직접 또는 /_next/image 경유)를 가짜 PNG로 돌려준다. */
async function serveProfileImage(page: Page) {
    await page.route(
        (url) => url.href.includes('qa-fake-profile'),
        (route: Route) => route.fulfill({ status: 200, contentType: 'image/png', body: PNG }),
    );
}

const signIn = (page: Page) =>
    page.context().addCookies([{ name: 'refresh_token', value: 'refresh-e2e', url: BROWSER_URL }]);

/** 마이페이지를 열고 "닉네임 수정" 버튼이 하이드레이션될 때까지 기다린다. */
async function open(page: Page) {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await signIn(page);
    await page.goto('/mypage');
    await expect(h1(page)).toBeVisible();
    await waitHydrated(editButton(page));
}

/** 잔디까지 그려질 때까지 기다린다. */
async function openWithGrass(page: Page, sum: number) {
    await open(page);
    await expect(grass(page, sum)).toBeVisible({ timeout: 10_000 });
}

async function openEditor(page: Page) {
    const input = nicknameInput(page);
    await clickUntilVisible(editButton(page), input);
    return input;
}

/** 값을 넣고 "사용할 수 있는 닉네임이에요."가 보일 때까지 기다린다. */
async function typeAvailable(input: Locator, page: Page, value: string) {
    await input.fill(value);
    await expect(text(page, AVAILABLE_MSG)).toBeVisible({ timeout: 5_000 });
    await expect(saveButton(page)).toBeEnabled();
}

/** 입력칸 aria-describedby가 가리키는 요소들의 글 */
const describedText = (input: Locator) =>
    input.evaluate((el) =>
        (el.getAttribute('aria-describedby') ?? '')
            .split(/\s+/)
            .filter(Boolean)
            .map((id) => document.getElementById(id)?.textContent ?? '')
            .join(' ')
            .replace(/\s+/g, ' ')
            .trim(),
    );

/** 문구가 든 aria-live="polite" 영역에 표시를 남기고, 이전 표시가 있었는지 돌려준다(해석 9: 같은 요소). */
const liveRegionOf = (page: Page, message: string) =>
    page.evaluate((message) => {
        const regions = [...document.querySelectorAll('[aria-live="polite"]')].filter((r) =>
            (r.textContent ?? '').includes(message),
        );
        if (regions.length !== 1) return { count: regions.length, marked: false };
        const region = regions[0] as HTMLElement & { __qaLive?: boolean };
        const marked = region.__qaLive === true;
        region.__qaLive = true;
        return { count: 1, marked };
    }, message);

/** 문구 글자(정확히 같은 글, 보이는 것)의 색 */
const colorOf = (page: Page, message: string) =>
    text(page, message)
        .first()
        .evaluate((el) => getComputedStyle(el).color);

// ─── 테스트 ────────────────────────────────────────────────────
// 구현 전 코드에서는 요소가 없어 실패한다. 동작 대기 시간만 줄인다(검사 내용은 같다).
test.use({ actionTimeout: 5_000 });

test.beforeEach(async () => {
    await resetFakes(fakes());
});

test.describe('1~3. 틀: AppShell 안 h1·프로필·프로필 정보·계정 관리, 옛 요소 없음', () => {
    test('1. 헤더·사이드바 안에 h1 "마이페이지", 프로필 Card(닉네임 h2·이메일), "프로필 정보", "계정 관리"', async ({ page }) => {
        await open(page);
        await expect(page.getByRole('banner')).toBeVisible();
        await expect(page.getByRole('navigation').filter({ visible: true }).first()).toBeVisible();
        await expect(h1(page)).toBeVisible();
        await expect(profileName(page)).toBeVisible();
        const profile = await cardOf(page, profileName(page));
        await expect(text(profile, ME.email)).toBeVisible();
        await expect(heading(page, INFO_HEADING)).toBeVisible();
        await expect(heading(page, ACCOUNT_HEADING)).toBeVisible();
    });

    // #190: 기본 가짜 백엔드에는 imageEditable 신호가 없다(옛 백엔드). 신호가 있을 때는 바로 아래 시험.
    test('2. 옛 글·범위 밖 글이 없고 프로필 이미지 업로드 버튼이 없다(이미지 신호 없는 백엔드)', async ({ page }) => {
        await openWithGrass(page, total(activity()));
        const body = await page.locator('body').evaluate((el) => (el as HTMLElement).innerText);
        const found = FORBIDDEN_WORDS.filter((w) => body.includes(w));
        expect(found, '화면에 없어야 하는 글').toEqual([]);
        await expect(text(page, WITHDRAW)).toBeVisible();
        await expect(page.getByRole('button', { name: /업로드|사진|이미지 변경/ })).toHaveCount(0);
        await expect(page.getByRole('link', { name: /업로드|사진|이미지 변경/ })).toHaveCount(0);
        await expect(page.locator('input[type="file"]')).toHaveCount(0);
        await expect(page.getByRole('button', { name: /이미지/ })).toHaveCount(0);
    });

    test('2. 이미지 신호가 있어도 옛 글·범위 밖 글이 없고, 이미지 버튼은 "프로필 이미지 바꾸기" 하나(#190)', async ({ page }) => {
        await resetFakes(fakes({ extra: { imageEditable: true } }));
        await openWithGrass(page, total(activity()));
        await expect(page.getByRole('button', { name: '프로필 이미지 바꾸기', exact: true })).toHaveCount(1);
        const body = await page.locator('body').evaluate((el) => (el as HTMLElement).innerText);
        expect(FORBIDDEN_WORDS.filter((w) => body.includes(w)), '화면에 없어야 하는 글').toEqual([]);
        await expect(page.getByRole('button', { name: /업로드|사진|이미지/ })).toHaveCount(1);
        await expect(page.getByRole('link', { name: /업로드|사진|이미지/ })).toHaveCount(0);
        await expect(page.locator('input[type="file"]')).toHaveCount(1);
        await expect(page.locator('input[type="file"]'), '입력칸은 보이지 않음').toBeHidden();
    });

    test('3. 마이페이지 요소의 class에 main-*가 없다(수정 중·탈퇴 모달 포함)', async ({ page }) => {
        await openWithGrass(page, total(activity()));
        const mainClasses = () =>
            page.evaluate(() => {
                const els = [...document.querySelectorAll('main, main *, [role="dialog"], [role="dialog"] *')];
                const bad = new Set<string>();
                for (const el of els) {
                    const cls = el.getAttribute('class') ?? '';
                    for (const word of cls.split(/\s+/)) {
                        const base = word.slice(word.lastIndexOf(':') + 1);
                        if (/^main-|-main-/.test(base)) bad.add(word);
                    }
                }
                return [...bad];
            });
        expect(await page.locator('main').count(), '<main>이 있다').toBeGreaterThan(0);
        expect(await mainClasses(), '보기').toEqual([]);
        await openEditor(page);
        expect(await mainClasses(), '닉네임 수정 중').toEqual([]);
        await cancelButton(page).click();
        await button(page, WITHDRAW).click();
        await expect(withdrawDialog(page)).toBeVisible();
        expect(await mainClasses(), '탈퇴 모달').toEqual([]);
    });
});

test.describe('4~5. 배치와 좁은 폭', () => {
    const sum = total(activity());

    async function cards(page: Page) {
        return {
            profile: await rect(await cardOf(page, profileName(page))),
            grass: await rect(await cardOf(page, heading(page, GRASS_HEADING))),
            info: await rect(await cardOf(page, heading(page, INFO_HEADING))),
            account: await rect(await cardOf(page, heading(page, ACCOUNT_HEADING))),
        };
    }

    for (const width of [1280, 1440]) {
        test(`4. ${width}px: 왼쪽 320px 열(프로필·잔디), 오른쪽 열(프로필 정보·계정 관리)`, async ({ page }) => {
            await page.setViewportSize({ width, height: 900 });
            await openWithGrass(page, sum);
            const c = await cards(page);
            expect(Math.abs(c.profile.width - 320), `프로필 Card 폭 ${c.profile.width}`).toBeLessThanOrEqual(1);
            expect(Math.abs(c.grass.width - 320), `잔디 Card 폭 ${c.grass.width}`).toBeLessThanOrEqual(1);
            expect(Math.abs(c.grass.x - c.profile.x), '잔디는 프로필과 같은 열').toBeLessThanOrEqual(1);
            expect(c.grass.y, '잔디는 프로필 아래').toBeGreaterThanOrEqual(c.profile.y + c.profile.height);
            expect(c.info.x, '프로필 정보는 왼쪽 열 오른쪽').toBeGreaterThan(c.profile.x + c.profile.width);
            expect(Math.abs(c.account.x - c.info.x), '계정 관리는 프로필 정보와 같은 열').toBeLessThanOrEqual(1);
            expect(c.account.y, '계정 관리는 프로필 정보 아래').toBeGreaterThanOrEqual(c.info.y + c.info.height);
            expect(Math.abs(c.info.y - c.profile.y), '두 열은 같은 높이에서 시작').toBeLessThanOrEqual(1);
        });
    }

    for (const width of [1279, 768, 375]) {
        test(`4. ${width}px: 프로필 → 잔디 → 프로필 정보 → 계정 관리 한 열`, async ({ page }) => {
            await page.setViewportSize({ width, height: 900 });
            await openWithGrass(page, sum);
            const c = await cards(page);
            const order = [c.profile, c.grass, c.info, c.account];
            for (const r of order) {
                expect(Math.abs(r.x - c.profile.x), '왼쪽 끝이 같다').toBeLessThanOrEqual(1);
                expect(Math.abs(r.width - c.profile.width), '폭이 같다').toBeLessThanOrEqual(1);
            }
            for (let i = 1; i < order.length; i++) {
                expect(order[i].y, `${i}번째 Card는 앞 Card 아래`).toBeGreaterThanOrEqual(order[i - 1].y + order[i - 1].height);
            }
        });
    }

    test('4. 1920px: 본문 폭이 1280px을 넘지 않는다', async ({ page }) => {
        await page.setViewportSize({ width: 1920, height: 1000 });
        await openWithGrass(page, sum);
        const c = await cards(page);
        expect(c.info.x + c.info.width - c.profile.x).toBeLessThanOrEqual(1280);
        expect(Math.abs(c.profile.width - 320)).toBeLessThanOrEqual(1);
    });

    const LONG_EMAIL = 'qa.very.long.fake.address.for.layout.check@example-long-domain.com';
    for (const nickname of ['WWWWWWWWWWWW', '가나다라마바사아자차카타']) {
        test(`5. 320px: 12자 닉네임 "${nickname}"과 40자 넘는 이메일로도 가로 스크롤이 없다(보기·수정 중)`, async ({ page }) => {
            expect(LONG_EMAIL.length).toBeGreaterThan(40);
            await resetFakes(fakes({ nickname, accounts: [{ provider: 'google', email: LONG_EMAIL }] }));
            await page.setViewportSize({ width: 320, height: 800 });
            await open(page);
            await expect(profileName(page, nickname)).toBeVisible();
            await expect(text(page, LONG_EMAIL)).toBeVisible();
            await page.evaluate(() => document.fonts.ready.then(() => undefined));
            await expectNoHorizontalScroll(page);
            const email = await rect(text(page, LONG_EMAIL));
            const profile = await rect(await cardOf(page, profileName(page, nickname)));
            expect(email.x + email.width, '이메일이 Card 안에').toBeLessThanOrEqual(profile.x + profile.width + 1);
            await openEditor(page);
            await expectNoHorizontalScroll(page);
        });
    }
});

test.describe('6~7. 불러오는 동안·실패', () => {
    test('6. 내 정보를 불러오는 동안 aria-busy="true" 영역이 보인다', async ({ page }) => {
        await resetFakes(fakes({ extra: { delays: { 'GET /users/me': 4_000 } } }));
        await signIn(page);
        await page.goto('/mypage');
        await expect
            .poll(() =>
                page.locator('[aria-busy="true"]').evaluateAll((els) =>
                    els.some((el) => {
                        const r = el.getBoundingClientRect();
                        return r.width > 0 && r.height > 0;
                    }),
                ),
            { message: '크기가 있는 aria-busy 영역', timeout: 3_000 })
            .toBe(true);
        await expect(profileName(page)).toBeVisible({ timeout: 10_000 });
    });

    test('7. 500이면 "내 정보를 불러오지 못했어요."와 "다시 시도", 누르면 다시 읽어 화면이 보인다', async ({ page }) => {
        await resetFakes(fakes({ extra: { errors: { 'GET /users/me': nest(500) } } }));
        await signIn(page);
        await page.goto('/mypage');
        await expect(text(page, LOAD_FAILED)).toBeVisible({ timeout: 10_000 });
        const retry = button(page, RETRY);
        await expect(retry).toBeVisible();
        await waitHydrated(retry);
        const before = (await backendCalls('GET', '/users/me')).length;
        await patchFakes({ errors: { 'GET /users/me': null } });
        await retry.click();
        await expect(profileName(page)).toBeVisible({ timeout: 10_000 });
        await expect(heading(page, INFO_HEADING)).toBeVisible();
        expect((await backendCalls('GET', '/users/me')).length, '다시 읽음').toBeGreaterThan(before);
        await expect(text(page, LOAD_FAILED)).toHaveCount(0);
    });
});

test.describe('8~9. 프로필 Card', () => {
    test('8. 이미지가 있으면 64px 원 안에 그 이미지', async ({ page }) => {
        await resetFakes(fakes({ image: PROFILE_IMAGE }));
        await serveProfileImage(page);
        await open(page);
        const profile = await cardOf(page, profileName(page));
        const img = profile.locator('img');
        await expect(img).toHaveCount(1);
        await expect
            .poll(() => img.evaluate((el) => (el as HTMLImageElement).complete && (el as HTMLImageElement).naturalWidth > 0), {
                message: '이미지를 읽음',
            })
            .toBe(true);
        expect(await img.evaluate((el) => (el as HTMLImageElement).currentSrc), '그 이미지').toContain('qa-fake-profile');
        const circle = await img.evaluate((el) => {
            const card = el.closest('[data-qa-card]');
            for (let e: Element | null = el; e && e !== card; e = e.parentElement) {
                const r = e.getBoundingClientRect();
                const radius = parseFloat(getComputedStyle(e).borderTopLeftRadius);
                const pct = getComputedStyle(e).borderTopLeftRadius.endsWith('%');
                if (Math.abs(r.width - 64) <= 1 && Math.abs(r.height - 64) <= 1 && (pct ? radius >= 50 : radius >= 31.5)) return true;
            }
            return false;
        });
        expect(circle, '64px 원').toBe(true);
    });

    test('8. 이미지가 없으면 64px 원 안에 닉네임 첫 글자', async ({ page }) => {
        await resetFakes(fakes({ nickname: '큐에이닉' }));
        await open(page);
        const profile = await cardOf(page, profileName(page, '큐에이닉'));
        await expect(profile.locator('img')).toHaveCount(0);
        const initial = text(profile, '큐');
        await expect(initial).toHaveCount(1);
        const circle = await initial.evaluate((el) => {
            const card = el.closest('[data-qa-card]');
            for (let e: Element | null = el; e && e !== card; e = e.parentElement) {
                const r = e.getBoundingClientRect();
                const radius = parseFloat(getComputedStyle(e).borderTopLeftRadius);
                const pct = getComputedStyle(e).borderTopLeftRadius.endsWith('%');
                if (Math.abs(r.width - 64) <= 1 && Math.abs(r.height - 64) <= 1 && (pct ? radius >= 50 : radius >= 31.5)) return true;
            }
            return false;
        });
        expect(circle, '64px 원').toBe(true);
    });

    test('9. 닉네임 아래 연동 계정 이메일', async ({ page }) => {
        await open(page);
        const name = await rect(profileName(page));
        const email = await rect(text(page, ME.email));
        expect(email.y, '이메일은 닉네임 아래').toBeGreaterThanOrEqual(name.y + name.height - 1);
    });

    test('9. 연동 계정이 없으면(빈 배열) 이메일 줄 없이 정상', async ({ page }) => {
        const errors: string[] = [];
        page.on('pageerror', (e) => errors.push(e.message));
        await resetFakes(fakes({ accounts: [] }));
        await open(page);
        await expect(profileName(page)).toBeVisible();
        await expect(heading(page, INFO_HEADING)).toBeVisible();
        await expect(heading(page, ACCOUNT_HEADING)).toBeVisible();
        const profile = await cardOf(page, profileName(page));
        const t = await visibleText(profile);
        expect(t).not.toMatch(/@|undefined|null/);
        expect(errors, '페이지 오류 없음').toEqual([]);
    });
});

test.describe('10~14. 학습 잔디', () => {
    interface Cell {
        x: number;
        y: number;
        size: number;
        color: string;
    }

    /** 해석 6: 잔디 영역 안 8~20px 정사각형 중 가장 안쪽 요소, 위→아래·왼→오 */
    const cellsOf = (img: Locator) =>
        img.evaluate((root): Cell[] => {
            const isCell = (el: Element) => {
                const r = el.getBoundingClientRect();
                const s = getComputedStyle(el);
                if (s.display === 'none' || s.visibility === 'hidden') return false;
                return r.width >= 8 && r.width <= 20 && Math.abs(r.width - r.height) <= 1;
            };
            const all = [...root.querySelectorAll('*')].filter(isCell);
            const inner = all.filter((el) => !all.some((o) => o !== el && el.contains(o)));
            const cells = inner.map((el) => {
                const r = el.getBoundingClientRect();
                const s = getComputedStyle(el);
                const bg = s.backgroundColor;
                const color = bg && bg !== 'rgba(0, 0, 0, 0)' && bg !== 'transparent' ? bg : s.fill;
                return { x: r.x + r.width / 2, y: r.y + r.height / 2, size: r.width, color };
            });
            cells.sort((a, b) => (Math.abs(a.y - b.y) > 2 ? a.y - b.y : a.x - b.x));
            return cells;
        });

    test('10. h3 "학습 잔디", 설명, "N회"(84일 합계), 6줄 × 14칸 = 84칸', async ({ page }) => {
        const act = activity();
        const sum = total(act);
        expect(sum).toBe(240);
        await openWithGrass(page, sum);
        await expect(page.getByRole('heading', { level: 3, name: GRASS_HEADING, exact: true })).toBeVisible();
        const card = await cardOf(page, heading(page, GRASS_HEADING));
        await expect(text(card, GRASS_DESC)).toBeVisible();
        await expect(text(card, `${sum}회`)).toBeVisible();
        const cells = await cellsOf(grass(page, sum));
        expect(cells).toHaveLength(84);
        const rows: number[] = [];
        for (const c of cells) if (!rows.some((y) => Math.abs(y - c.y) <= 2)) rows.push(c.y);
        expect(rows, '6줄').toHaveLength(6);
        for (const y of rows) expect(cells.filter((c) => Math.abs(c.y - y) <= 2), '줄마다 14칸').toHaveLength(14);
        // 잔디는 왼쪽 열(프로필 Card와 같은 열)
        const profile = await rect(await cardOf(page, profileName(page)));
        expect(Math.abs((await rect(card)).x - profile.x)).toBeLessThanOrEqual(1);
    });

    test('11. 첫 칸 83일 전, 마지막 칸 오늘(KST). 0·1·2·3회 이상이 서로 다른 4색(PM 컬러칩)', async ({ page }) => {
        const act = activity();
        const sum = total(act);
        await openWithGrass(page, sum);
        const cells = await cellsOf(grass(page, sum));
        expect(cells).toHaveLength(84);
        const expected = act.days.map((d) => GRASS_COLORS[Math.min(d.count, 3)]);
        expect(cells.map((c) => c.color), '칸 색(0회·1회·2회·3회 이상)').toEqual(expected);
        expect(new Set(cells.map((c) => c.color)).size, '서로 다른 4색').toBe(4);
        // 첫 칸·마지막 칸·가운데 칸에 마우스를 올려 날짜를 확인한다.
        for (const i of [0, 41, 83]) {
            await page.mouse.move(cells[i].x, cells[i].y);
            await expect(text(page, tooltip(act.days[i].date, act.days[i].count)), `칸 ${i}`).toBeVisible();
        }
        expect(act.days[83].date).toBe(kstDate());
        expect(act.days[0].date).toBe(addDays(kstDate(), -83));
    });

    for (const timezoneId of ['Pacific/Pago_Pago', 'Pacific/Kiritimati']) {
        test.describe(`브라우저 시간대 ${timezoneId}`, () => {
            test.use({ timezoneId });
            test('11·12. 호버 날짜는 받은 날짜 그대로(브라우저 시간대로 하루 밀리지 않음)', async ({ page }) => {
                const act = activity();
                const sum = total(act);
                await openWithGrass(page, sum);
                const cells = await cellsOf(grass(page, sum));
                expect(cells).toHaveLength(84);
                for (const i of [0, 83]) {
                    await page.mouse.move(cells[i].x, cells[i].y);
                    await expect(text(page, tooltip(act.days[i].date, act.days[i].count)), `칸 ${i}`).toBeVisible();
                }
            });
        });
    }

    test('12. 마우스를 올리면 "M월 D일 · 활동 N회"가 보이고, 잔디는 "최근 12주 활동 N회" 하나로 읽힌다', async ({ page }) => {
        const act = activity();
        const sum = total(act);
        await openWithGrass(page, sum);
        const img = grass(page, sum);
        expect((await img.ariaSnapshot()).trim(), '접근성 트리에 잔디 하나').toBe(`- img "${grassName(sum)}"`);
        await expect(
            img.locator('a, button, input, select, textarea, [tabindex]:not([tabindex="-1"]), [contenteditable="true"]'),
            '칸은 Tab 대상 아님',
        ).toHaveCount(0);
        const cells = await cellsOf(img);
        const i = 5; // 4회
        expect(act.days[i].count).toBe(4);
        await page.mouse.move(cells[i].x, cells[i].y);
        const tip = text(page, tooltip(act.days[i].date, 4));
        await expect(tip).toBeVisible();
        expect(await anyShown(tip), '그려진 글').toBe(true);
    });

    test('13. 84일 모두 0회면 Card는 그대로, "0회", 모든 칸이 0회 색', async ({ page }) => {
        await resetFakes(fakes({ act: activity(() => 0) }));
        await openWithGrass(page, 0);
        await expect(heading(page, GRASS_HEADING)).toBeVisible();
        const card = await cardOf(page, heading(page, GRASS_HEADING));
        await expect(text(card, '0회')).toBeVisible();
        const cells = await cellsOf(grass(page, 0));
        expect(cells).toHaveLength(84);
        expect(new Set(cells.map((c) => c.color))).toEqual(new Set([GRASS_COLORS[0]]));
    });

    const failures: [string, Partial<FakeState>][] = [
        ['500', { errors: { 'GET /users/me/activity': nest(500) } }],
        ['404(백엔드에 아직 없음)', { errors: { 'GET /users/me/activity': nest(404, 'Cannot GET /users/me/activity') } }],
        ['연결 끊김', { failures: { '/users/me/activity': 'drop' } }],
    ];
    for (const [name, extra] of failures) {
        test(`14. 활동 요청 실패(${name})면 잔디 Card 없이 프로필 Card만, 나머지는 정상`, async ({ page }) => {
            // #176: 코인 흉내를 켜 코인 내역 카드가 정상(빈 목록)이게 한다. 끄면 내역 404로 "불러오지 못했어요"·"다시 시도"가 보인다.
            await resetFakes(fakes({ extra: { coins: true, coinTransactions: [], ...extra } }));
            await open(page);
            await expect
                .poll(async () => (await backendCalls('GET', '/users/me/activity')).length, { message: '활동 요청' })
                .toBeGreaterThan(0);
            await expect(heading(page, GRASS_HEADING)).toHaveCount(0, { timeout: 5_000 });
            await expect(page.getByRole('img', { name: /최근 12주/ })).toHaveCount(0);
            await expect(page.locator('[aria-busy="true"]')).toHaveCount(0, { timeout: 5_000 });
            await expect(profileName(page)).toBeVisible();
            await expect(heading(page, INFO_HEADING)).toBeVisible();
            await expect(heading(page, ACCOUNT_HEADING)).toBeVisible();
            await expect(page.getByText(/불러오지 못했어요/).filter({ visible: true })).toHaveCount(0);
            await expect(button(page, RETRY)).toHaveCount(0);
            // 1280px: 왼쪽은 프로필 Card만, 오른쪽에 프로필 정보
            const profile = await rect(await cardOf(page, profileName(page)));
            const info = await rect(await cardOf(page, heading(page, INFO_HEADING)));
            expect(info.x).toBeGreaterThan(profile.x + profile.width);
        });
    }
});

test.describe('15~20. 닉네임 수정: 열기·자동 확인·상태 문구', () => {
    test('15. "프로필 정보" Card에 "닉네임" 라벨, 지금 닉네임, "닉네임 수정" 버튼', async ({ page }) => {
        await open(page);
        const info = await cardOf(page, heading(page, INFO_HEADING));
        await expect(text(info, NICKNAME_LABEL)).toBeVisible();
        await expect(text(info, ME.nickname)).toBeVisible();
        await expect(button(info, EDIT)).toBeVisible();
    });

    test('16. 누르면 "닉네임" 입력칸(지금 닉네임)에 포커스, 저장 꺼짐·취소, 기본 안내, 확인 요청 없음', async ({ page }) => {
        await open(page);
        const input = await openEditor(page);
        await expect(input).toHaveValue(ME.nickname);
        await expect(input).toBeFocused();
        await expect(saveButton(page)).toBeVisible();
        await expect(saveButton(page)).toBeDisabled();
        await expect(cancelButton(page)).toBeVisible();
        await expect(text(page, GUIDE)).toBeVisible();
        await expect(text(page, TAKEN_MSG)).toHaveCount(0);
        await page.waitForTimeout(1_000);
        expect(await checkCalls(), '확인 요청 없음').toEqual([]);
        await expect(saveButton(page)).toBeDisabled();
        await expect(input).not.toHaveAttribute('aria-invalid', 'true');
    });

    test('16. 앞뒤 공백만 더한 지금 닉네임도 확인 요청 없이 기본 안내, 저장 꺼짐', async ({ page }) => {
        await open(page);
        const input = await openEditor(page);
        await input.fill(` ${ME.nickname} `);
        await page.waitForTimeout(1_000);
        expect(await checkCalls()).toEqual([]);
        await expect(text(page, GUIDE)).toBeVisible();
        await expect(saveButton(page)).toBeDisabled();
    });

    test('17. 형식에 맞는 다른 값: 앞뒤 공백 뺀 값으로 확인 한 번, 사용 가능이면 문구와 저장 켜짐', async ({ page }) => {
        await open(page);
        const input = await openEditor(page);
        await input.fill(`  ${NEW_NICK}  `);
        await expect(text(page, AVAILABLE_MSG)).toBeVisible({ timeout: 5_000 });
        await expect(saveButton(page)).toBeEnabled();
        await page.waitForTimeout(700);
        expect(await checkCalls()).toEqual([NEW_NICK]);
    });

    test('17. 사용 중이면 "이미 존재하는 닉네임 입니다."이고 저장 꺼짐', async ({ page }) => {
        await open(page);
        const input = await openEditor(page);
        await input.fill(TAKEN);
        await expect(text(page, TAKEN_MSG)).toBeVisible({ timeout: 5_000 });
        await expect(saveButton(page)).toBeDisabled();
        expect(await checkCalls()).toEqual([TAKEN]);
        await expect(text(page, AVAILABLE_MSG)).toHaveCount(0);
    });

    test('18. 허용하지 않는 글자는 형식 오류(오류 색), 1자는 길이 오류. 확인 요청 없음·저장 꺼짐', async ({ page }) => {
        await open(page);
        const input = await openEditor(page);
        const guideColor = await colorOf(page, GUIDE);
        for (const value of ['qa!!', 'qa 닉']) {
            await input.fill(value);
            await expect(text(page, GUIDE), value).toBeVisible();
            await expect(input, value).toHaveAttribute('aria-invalid', 'true');
            await expect.poll(() => colorOf(page, GUIDE), { message: `${value}: 오류 색` }).not.toBe(guideColor);
            await expect(saveButton(page)).toBeDisabled();
        }
        await input.fill('가');
        await expect(text(page, LENGTH_ERROR)).toBeVisible();
        await expect(input).toHaveAttribute('aria-invalid', 'true');
        await expect(saveButton(page)).toBeDisabled();
        await page.waitForTimeout(1_000);
        expect(await checkCalls(), '확인 요청 없음').toEqual([]);
    });

    test('18. 입력칸은 13자 이상 들어가지 않는다', async ({ page }) => {
        await open(page);
        const input = await openEditor(page);
        await expect(input).toHaveAttribute('maxlength', '12');
        await input.fill('');
        await input.pressSequentially('abcdefghijklm');
        await expect(input).toHaveValue('abcdefghijkl');
    });

    test('19. 확인 요청이 실패하면 "확인하지 못했어요. 다시 시도해주세요."이고 저장 꺼짐', async ({ page }) => {
        await resetFakes(fakes({ extra: { errors: { 'GET /users/me/nickname/check': nest(500) } } }));
        await open(page);
        const input = await openEditor(page);
        await input.fill(NEW_NICK);
        await expect(text(page, CHECK_FAILED)).toBeVisible({ timeout: 5_000 });
        await expect(saveButton(page)).toBeDisabled();
        await expect(input).toHaveAttribute('aria-invalid', 'true');
    });

    test('20. 상태 문구는 aria-live="polite" 영역 하나에 바뀌고 aria-describedby로 연결, 오류면 aria-invalid', async ({ page }) => {
        await open(page);
        const input = await openEditor(page);
        const steps: [string, string, boolean][] = [
            ['', GUIDE, false],
            [NEW_NICK, AVAILABLE_MSG, false],
            [TAKEN, TAKEN_MSG, true],
            ['qa!!', GUIDE, true],
            ['가', LENGTH_ERROR, true],
        ];
        for (const [value, message, invalid] of steps) {
            if (value) await input.fill(value);
            await expect(text(page, message), value || '처음').toBeVisible({ timeout: 5_000 });
            await expect.poll(() => describedText(input), { message: `${value || '처음'}: aria-describedby` }).toContain(message);
            const live = await liveRegionOf(page, message);
            expect(live.count, `${value || '처음'}: 문구가 든 polite 영역 하나`).toBe(1);
            if (value) expect(live.marked, `${value}: 처음과 같은 영역`).toBe(true);
            if (invalid) await expect(input).toHaveAttribute('aria-invalid', 'true');
            else await expect(input).not.toHaveAttribute('aria-invalid', 'true');
        }
    });
});

test.describe('21~22. 확인 결과는 지금 입력값에만 붙는다(11-27 문제)', () => {
    test('21. 사용 가능 뒤 한 글자를 더 넣으면 새 응답 전에도 문구가 사라지고 저장이 꺼진다', async ({ page }) => {
        await resetFakes(fakes({ extra: { checkDelays: { qaname12: 5_000 } } }));
        await open(page);
        const input = await openEditor(page);
        await typeAvailable(input, page, 'qaname1');
        await input.press('End');
        await input.pressSequentially('2');
        await expect(input).toHaveValue('qaname12');
        // 새 값의 응답은 5초 뒤에 온다. 그 전에 이전 결과가 사라져야 한다.
        await expect(text(page, AVAILABLE_MSG)).toHaveCount(0, { timeout: 1_500 });
        await expect(saveButton(page)).toBeDisabled({ timeout: 500 });
        // 새 값의 응답이 오면 새 값의 결과가 붙는다.
        await expect(text(page, AVAILABLE_MSG)).toBeVisible({ timeout: 10_000 });
        await expect(saveButton(page)).toBeEnabled();
        expect(await checkCalls()).toEqual(['qaname1', 'qaname12']);
    });

    test('21. 사용 가능 뒤 형식에 어긋나게 바꾸면 이전 결과가 남지 않는다', async ({ page }) => {
        await open(page);
        const input = await openEditor(page);
        await typeAvailable(input, page, 'qaname1');
        await input.press('End');
        await input.pressSequentially('!');
        await expect(text(page, AVAILABLE_MSG)).toHaveCount(0, { timeout: 1_000 });
        await expect(saveButton(page)).toBeDisabled();
        await expect(text(page, GUIDE)).toBeVisible();
        await expect(input).toHaveAttribute('aria-invalid', 'true');
    });

    test('22. 이전 값의 늦은 응답(사용 가능)이 와도, 다음 값(사용 중)의 결과가 남고 저장 꺼짐', async ({ page }) => {
        await resetFakes(fakes({ extra: { checkDelays: { qaslow1: 2_500 } } }));
        await open(page);
        const input = await openEditor(page);
        await input.fill('qaslow1');
        await expect.poll(checkCalls, { message: '느린 값 확인 요청이 나감' }).toEqual(['qaslow1']);
        await input.fill(TAKEN);
        await expect(text(page, TAKEN_MSG)).toBeVisible({ timeout: 5_000 });
        await page.waitForTimeout(3_000); // 느린 응답이 도착한 뒤
        await expect(text(page, AVAILABLE_MSG)).toHaveCount(0);
        await expect(text(page, TAKEN_MSG)).toBeVisible();
        await expect(saveButton(page)).toBeDisabled();
    });

    test('22. 이전 값의 늦은 응답이 다음 값의 응답보다 먼저 와도 결과가 보이지 않고 저장이 켜지지 않는다', async ({ page }) => {
        await resetFakes(fakes({ extra: { checkDelays: { qaslow1: 1_500, qaslow2: 6_000 } } }));
        await open(page);
        const input = await openEditor(page);
        await input.fill('qaslow1');
        await expect.poll(checkCalls, { message: '첫 값 확인 요청이 나감' }).toEqual(['qaslow1']);
        await input.fill('qaslow2');
        await expect.poll(checkCalls, { message: '둘째 값 확인 요청이 나감' }).toEqual(['qaslow1', 'qaslow2']);
        // 첫 값 응답(사용 가능)이 도착한 뒤, 둘째 값 응답 전
        await page.waitForTimeout(2_000);
        await expect(text(page, AVAILABLE_MSG)).toHaveCount(0);
        await expect(saveButton(page)).toBeDisabled();
        await expect(text(page, AVAILABLE_MSG)).toBeVisible({ timeout: 10_000 });
        await expect(saveButton(page)).toBeEnabled();
    });

    test('22. 이전 값의 늦은 응답이 와도 1자(길이 오류) 상태가 그대로다', async ({ page }) => {
        await resetFakes(fakes({ extra: { checkDelays: { qaslow1: 2_000 } } }));
        await open(page);
        const input = await openEditor(page);
        await input.fill('qaslow1');
        await expect.poll(checkCalls).toEqual(['qaslow1']);
        await input.fill('가');
        await expect(text(page, LENGTH_ERROR)).toBeVisible();
        await page.waitForTimeout(2_500);
        await expect(text(page, AVAILABLE_MSG)).toHaveCount(0);
        await expect(text(page, LENGTH_ERROR)).toBeVisible();
        await expect(saveButton(page)).toBeDisabled();
    });
});

test.describe('23~29. 닉네임 저장·취소', () => {
    test('23. 저장 버튼: 앞뒤 공백 뺀 값으로 PATCH 한 번(빠르게 두 번 눌러도)', async ({ page }) => {
        await resetFakes(fakes({ extra: { delays: { 'PATCH /users/me/nickname': 1_500 } } }));
        await open(page);
        const input = await openEditor(page);
        await typeAvailable(input, page, ` ${NEW_NICK} `);
        await saveButton(page).dblclick();
        await expect(profileName(page, NEW_NICK)).toBeVisible({ timeout: 10_000 });
        await page.waitForTimeout(500);
        expect(await saveCalls()).toEqual([{ nickname: NEW_NICK }]);
    });

    test('23. Enter: PATCH 한 번(Enter를 반복해도)', async ({ page }) => {
        await resetFakes(fakes({ extra: { delays: { 'PATCH /users/me/nickname': 1_500 } } }));
        await open(page);
        const input = await openEditor(page);
        await typeAvailable(input, page, NEW_NICK);
        await expect(input).toBeFocused();
        await page.keyboard.press('Enter');
        await page.keyboard.press('Enter');
        await page.keyboard.press('Enter');
        await expect(profileName(page, NEW_NICK)).toBeVisible({ timeout: 10_000 });
        await page.waitForTimeout(500);
        expect(await saveCalls()).toEqual([{ nickname: NEW_NICK }]);
    });

    test('23. 저장 중에는 입력칸 읽기 전용, 저장·취소 꺼짐', async ({ page }) => {
        await resetFakes(fakes({ extra: { delays: { 'PATCH /users/me/nickname': 2_000 } } }));
        await open(page);
        const input = await openEditor(page);
        await typeAvailable(input, page, NEW_NICK);
        await saveButton(page).click();
        await expect(saveButton(page)).toBeDisabled({ timeout: 1_000 });
        await expect(cancelButton(page)).toBeDisabled({ timeout: 1_000 });
        await expect(input).not.toBeEditable({ timeout: 1_000 });
        await expect(profileName(page, NEW_NICK)).toBeVisible({ timeout: 10_000 });
    });

    const notReady: [string, (input: Locator, page: Page) => Promise<void>][] = [
        ['지금 닉네임 그대로', async () => {}],
        ['확인 전(입력 직후)', async (input) => input.fill('qawait1')],
        [
            '확인 중',
            async (input) => {
                await input.fill('qawait1');
                await expect.poll(checkCalls).toEqual(['qawait1']);
            },
        ],
        [
            '사용 중',
            async (input, page) => {
                await input.fill(TAKEN);
                await expect(text(page, TAKEN_MSG)).toBeVisible({ timeout: 5_000 });
            },
        ],
        [
            '형식 오류',
            async (input, page) => {
                await input.fill('qa!!');
                await expect(input).toHaveAttribute('aria-invalid', 'true');
                await expect(text(page, GUIDE)).toBeVisible();
            },
        ],
    ];
    for (const [name, arrange] of notReady) {
        test(`24. 저장할 수 없는 상태(${name})에서 Enter를 눌러도 요청이 없다`, async ({ page }) => {
            await resetFakes(fakes({ extra: { checkDelays: { qawait1: 5_000 } } }));
            await open(page);
            const input = await openEditor(page);
            await arrange(input, page);
            await expect(input).toBeFocused();
            await page.keyboard.press('Enter');
            await page.waitForTimeout(1_000);
            expect(await saveCalls()).toEqual([]);
            await expect(input).toBeVisible();
        });
    }

    test('25. 성공: 입력칸 닫힘, 프로필 정보·프로필 Card·헤더에 새 닉네임, Toast, 포커스는 "닉네임 수정", aria-busy 없음', async ({ page }) => {
        const sum = total(activity());
        await openWithGrass(page, sum);
        await expect(page.locator('[aria-busy="true"]')).toHaveCount(0, { timeout: 5_000 });
        await expect(page.getByRole('banner').getByText(ME.nickname, { exact: true }).filter({ visible: true })).toBeVisible();
        const input = await openEditor(page);
        await typeAvailable(input, page, NEW_NICK);
        await page.evaluate(() => {
            const w = window as unknown as { __qaKept: boolean; __qaBusy: number };
            w.__qaKept = true;
            w.__qaBusy = 0;
            const check = () => {
                if (document.querySelector('[aria-busy="true"]')) w.__qaBusy += 1;
            };
            new MutationObserver(check).observe(document.documentElement, {
                subtree: true,
                childList: true,
                attributes: true,
                attributeFilter: ['aria-busy'],
            });
        });
        await saveButton(page).click();
        await expect(nicknameInput(page)).toHaveCount(0, { timeout: 10_000 });
        await expect(profileName(page, NEW_NICK)).toBeVisible();
        const info = await cardOf(page, heading(page, INFO_HEADING));
        await expect(text(info, NEW_NICK)).toBeVisible();
        await expect(page.getByRole('banner').getByText(NEW_NICK, { exact: true }).filter({ visible: true })).toBeVisible();
        await expect(text(page, ME.nickname)).toHaveCount(0);
        await expectToast(page, SAVED_TOAST);
        await expect(editButton(page)).toBeFocused();
        const marks = await page.evaluate(() => {
            const w = window as unknown as { __qaKept?: boolean; __qaBusy?: number };
            return { kept: w.__qaKept === true, busy: w.__qaBusy ?? -1 };
        });
        expect(marks.kept, '새로고침 없음').toBe(true);
        expect(marks.busy, 'aria-busy 영역이 나타나지 않음').toBe(0);
        expect(await saveCalls()).toEqual([{ nickname: NEW_NICK }]);
    });

    test('26. 409면 입력칸 그대로, "이미 사용 중인 닉네임입니다.", 값을 바꾸기 전까지 저장 꺼짐', async ({ page }) => {
        await resetFakes(
            fakes({ extra: { errors: { 'PATCH /users/me/nickname': { status: 409, body: { statusCode: 409, message: CONFLICT_MSG, error: 'Conflict' } } } } }),
        );
        await open(page);
        const input = await openEditor(page);
        await typeAvailable(input, page, NEW_NICK);
        await saveButton(page).click();
        await expect(text(page, CONFLICT_MSG)).toBeVisible({ timeout: 5_000 });
        await expect(input).toBeVisible();
        await expect(input).toHaveValue(NEW_NICK);
        await expect(saveButton(page)).toBeDisabled();
        await page.waitForTimeout(1_000);
        await expect(saveButton(page)).toBeDisabled();
        await page.keyboard.press('Enter');
        await page.waitForTimeout(500);
        expect((await saveCalls()).length, '409 뒤 Enter로 다시 보내지 않음').toBe(1);
        await input.press('End');
        await input.pressSequentially('2');
        await expect(text(page, AVAILABLE_MSG)).toBeVisible({ timeout: 5_000 });
        await expect(saveButton(page)).toBeEnabled();
    });

    test('27. 그 밖의 실패(500)면 입력칸과 값 그대로, 실패 문구, 저장 다시 켜짐', async ({ page }) => {
        await resetFakes(fakes({ extra: { errors: { 'PATCH /users/me/nickname': nest(500) } } }));
        await open(page);
        const input = await openEditor(page);
        await typeAvailable(input, page, NEW_NICK);
        await saveButton(page).click();
        await expect(text(page, SAVE_FAILED)).toBeVisible({ timeout: 5_000 });
        await expect(input).toBeVisible();
        await expect(input).toHaveValue(NEW_NICK);
        await expect(saveButton(page)).toBeEnabled();
        await expect(profileName(page)).toBeVisible();
    });

    for (const how of ['수정 취소 버튼', 'Esc'] as const) {
        test(`28. ${how}: 요청 없이 닫히고 닉네임 그대로, 포커스는 "닉네임 수정"`, async ({ page }) => {
            await open(page);
            const input = await openEditor(page);
            await input.fill('qa!!');
            await expect(input).toHaveAttribute('aria-invalid', 'true');
            if (how === 'Esc') await input.press('Escape');
            else await cancelButton(page).click();
            await expect(nicknameInput(page)).toHaveCount(0);
            await expect(editButton(page)).toBeFocused();
            await page.waitForTimeout(500);
            await expect(editButton(page), '0.5초 뒤에도 포커스 유지').toBeFocused({ timeout: 100 });
            const info = await cardOf(page, heading(page, INFO_HEADING));
            await expect(text(info, ME.nickname)).toBeVisible();
            await expect(profileName(page)).toBeVisible();
            await page.waitForTimeout(800);
            expect(await saveCalls()).toEqual([]);
            expect(await checkCalls()).toEqual([]);
        });
    }

    for (const value of ['가나다라마바사아자차카타', 'abcdefghijkl']) {
        test(`29. 12자 "${value}"는 저장할 수 있다`, async ({ page }) => {
            await open(page);
            const input = await openEditor(page);
            await typeAvailable(input, page, value);
            await saveButton(page).click();
            await expect(profileName(page, value)).toBeVisible({ timeout: 10_000 });
            expect(await saveCalls()).toEqual([{ nickname: value }]);
        });
    }
});

test.describe('30~36. 계정 관리·탈퇴 모달', () => {
    async function openDialog(page: Page) {
        await open(page);
        const trigger = button(page, WITHDRAW);
        await waitHydrated(trigger);
        const dialog = withdrawDialog(page);
        await clickUntilVisible(trigger, dialog);
        return dialog;
    }

    test('30. "계정 관리" Card에 설명과 "로그아웃"·"회원 탈퇴" 버튼', async ({ page }) => {
        await open(page);
        const card = await cardOf(page, heading(page, ACCOUNT_HEADING));
        await expect(text(card, ACCOUNT_DESC)).toBeVisible();
        await expect(button(card, LOGOUT)).toBeVisible();
        await expect(button(card, WITHDRAW)).toBeVisible();
    });

    test('31. 로그아웃: POST /api/auth/logout 한 번(두 번 눌러도), /login, 그 뒤 /는 /login', async ({ page }) => {
        await resetFakes(fakes({ extra: { delays: { 'POST /auth/logout': 1_500 } } }));
        await open(page);
        const logout = button(page, LOGOUT);
        await waitHydrated(logout);
        const bff: string[] = [];
        page.on('request', (r) => {
            if (new URL(r.url()).pathname === '/api/auth/logout') bff.push(r.method());
        });
        await logout.dblclick();
        await expect(page).toHaveURL(LOGIN_URL_RE, { timeout: 10_000 });
        expect(bff, 'BFF 요청').toEqual(['POST']);
        expect((await backendCalls('POST', '/auth/logout')).length).toBe(1);
        await page.goto('/');
        await expect(page).toHaveURL(LOGIN_URL_RE);
    });

    test('32. "회원 탈퇴": dialog·aria-modal·이름·설명 연결, 포커스는 "취소", 요청 없음', async ({ page }) => {
        const dialog = await openDialog(page);
        await expect(dialog).toHaveAttribute('aria-modal', 'true');
        await expect(dialog).toHaveAccessibleName(DIALOG_TITLE);
        await expect(dialog).toHaveAccessibleDescription(`${DIALOG_DESC} ${DIALOG_COIN_NOTE}`);
        await expect(button(dialog, DIALOG_CANCEL)).toBeFocused();
        await expect(button(dialog, DIALOG_CONFIRM)).toBeVisible();
        await page.waitForTimeout(500);
        expect(await backendCalls('DELETE', '/users/me')).toEqual([]);
    });

    test('33. Tab·Shift+Tab을 눌러도 포커스가 모달 밖으로 나가지 않는다', async ({ page }) => {
        const dialog = await openDialog(page);
        const inside = () => dialog.evaluate((el) => el.contains(document.activeElement));
        for (let i = 0; i < 6; i++) {
            await page.keyboard.press('Tab');
            expect(await inside(), `Tab ${i + 1}`).toBe(true);
        }
        for (let i = 0; i < 6; i++) {
            await page.keyboard.press('Shift+Tab');
            expect(await inside(), `Shift+Tab ${i + 1}`).toBe(true);
        }
    });

    for (const how of ['취소', 'Esc', '바깥 클릭'] as const) {
        test(`34. ${how}로 닫으면 요청 없이 포커스가 "회원 탈퇴"로`, async ({ page }) => {
            const dialog = await openDialog(page);
            if (how === '취소') await button(dialog, DIALOG_CANCEL).click();
            else if (how === 'Esc') await page.keyboard.press('Escape');
            else await page.mouse.click(5, 5);
            await expect(dialog).toBeHidden();
            await expect(button(page, WITHDRAW)).toBeFocused();
            await page.waitForTimeout(500);
            // 돌려준 포커스가 잠시 뒤 빠지지 않는다(늦게 body로 빠지는 결함, QA 결함 주입 E)
            await expect(button(page, WITHDRAW), '0.5초 뒤에도 포커스 유지').toBeFocused({ timeout: 100 });
            expect(await backendCalls('DELETE', '/users/me')).toEqual([]);
            await expect(page).toHaveURL(MYPAGE_URL);
        });
    }

    test('35. "탈퇴하기": DELETE 한 번(두 번 눌러도), 요청 중 두 버튼 꺼짐·Esc로 안 닫힘, 성공하면 /login', async ({ page }) => {
        await resetFakes(fakes({ extra: { delays: { 'DELETE /users/me': 2_000 } } }));
        const dialog = await openDialog(page);
        const confirm = button(dialog, DIALOG_CONFIRM);
        await confirm.dblclick();
        await expect(confirm).toBeDisabled({ timeout: 1_000 });
        await expect(button(dialog, DIALOG_CANCEL)).toBeDisabled({ timeout: 1_000 });
        await page.keyboard.press('Escape');
        await expect(dialog).toBeVisible();
        await expect(page).toHaveURL(LOGIN_URL_RE, { timeout: 10_000 });
        expect((await backendCalls('DELETE', '/users/me')).length).toBe(1);
    });

    const failures: [string, { status: number; body?: unknown }, string][] = [
        ['백엔드 message', nest(500, '가짜 탈퇴 실패 사유입니다.'), '가짜 탈퇴 실패 사유입니다.'],
        ['message 없음', nest(500), DELETE_FAILED],
    ];
    for (const [name, error, message] of failures) {
        test(`36. 실패(${name})면 모달 안 role="alert" 문구, 주소 그대로, 두 버튼 다시 켜짐`, async ({ page }) => {
            await resetFakes(fakes({ extra: { errors: { 'DELETE /users/me': error } } }));
            const dialog = await openDialog(page);
            await button(dialog, DIALOG_CONFIRM).click();
            const alert = dialog.getByRole('alert').filter({ hasText: message }).filter({ visible: true });
            await expect(alert).toHaveCount(1, { timeout: 5_000 });
            await expect(alert).toHaveText(message);
            await page.waitForTimeout(1_000);
            await expect(page).toHaveURL(MYPAGE_URL);
            await expect(dialog).toBeVisible();
            await expect(button(dialog, DIALOG_CONFIRM)).toBeEnabled();
            await expect(button(dialog, DIALOG_CANCEL)).toBeEnabled();
        });
    }

    test('#190. 탈퇴 모달에서 401이면 세션 만료 안내가 모달 위에 보이고 "확인"에 포커스, 누르면 /login', async ({ page }) => {
        await resetFakes(fakes());
        const dialog = await openDialog(page);
        await patchFakes({ redis: { 'token:refresh-e2e': null }, accessTokens: [], refreshTokens: {}, rejectStatus: 401 });
        await button(dialog, DIALOG_CONFIRM).click();
        await expectSessionExpiredOnTop(page, dialog);
    });
});

test.describe('37~38. 세션', () => {
    test('37. 내 정보 요청이 401이면 기존 세션 만료 처리', async ({ page }) => {
        await resetFakes(fakes({ extra: { redis: {}, accessTokens: [], refreshTokens: {}, rejectStatus: 401 } }));
        await signIn(page);
        await page.goto('/mypage');
        await expect(page.getByText(SESSION_EXPIRED).filter({ visible: true }).first()).toBeVisible({ timeout: 10_000 });
    });

    test('38. 로그인 쿠키 없이 열면 /login', async ({ page }) => {
        await page.goto('/mypage');
        await expect(page).toHaveURL(LOGIN_URL_RE);
    });
});

test.describe('39~40. BFF', () => {
    // 파일 전체의 actionTimeout(5초)이 API 요청에도 걸린다. 긴 실행 중 한 번 5초를 넘긴 적이 있어(재현 안 됨) 요청만 넉넉히 둔다.
    const API_TIMEOUT = 15_000;
    const cookie = { Cookie: 'refresh_token=refresh-e2e' };
    const rows: { name: string; method: string; url: string; key: string; message: string; data?: object }[] = [
        { name: '내 정보', method: 'GET', url: '/api/users/me', key: 'GET /users/me', message: LOAD_FAILED },
        {
            name: '닉네임 저장',
            method: 'PATCH',
            url: '/api/users/me/nickname',
            key: 'PATCH /users/me/nickname',
            message: SAVE_FAILED,
            data: { nickname: 'qa' },
        },
        {
            name: '닉네임 확인',
            method: 'GET',
            url: '/api/users/me/nickname/check?nickname=qa',
            key: 'GET /users/me/nickname/check',
            message: CHECK_FAILED,
        },
        // 해석 15: 초안 1 "BFF" 절의 탈퇴·활동 기본 문구
        { name: '탈퇴', method: 'DELETE', url: '/api/users/me', key: 'DELETE /users/me', message: DELETE_FAILED },
        { name: '활동', method: 'GET', url: '/api/users/me/activity', key: 'GET /users/me/activity', message: ACTIVITY_FAILED },
    ];
    for (const row of rows) {
        for (const status of [500, 502]) {
            test(`39. ${row.name} BFF: 백엔드가 message 없이 ${status}면 한국어 기본 문구, 상태 코드 그대로`, async ({ request }) => {
                await resetFakes(fakes({ extra: { errors: { [row.key]: nest(status) } } }));
                const res = await request.fetch(row.url, { method: row.method, headers: cookie, data: row.data, maxRedirects: 0, timeout: API_TIMEOUT });
                expect(res.status()).toBe(status);
                expect((await res.json()).message).toBe(row.message);
            });
        }
        test(`39. ${row.name} BFF: 백엔드 message가 있으면 그대로`, async ({ request }) => {
            await resetFakes(fakes({ extra: { errors: { [row.key]: nest(400, '가짜 백엔드 사유') } } }));
            const res = await request.fetch(row.url, { method: row.method, headers: cookie, data: row.data, maxRedirects: 0, timeout: API_TIMEOUT });
            expect(res.status()).toBe(400);
            expect((await res.json()).message).toBe('가짜 백엔드 사유');
        });
    }

    test('40. GET /api/users/me/activity: 로그인 없이 401', async ({ request }) => {
        const res = await request.get('/api/users/me/activity', { maxRedirects: 0, timeout: API_TIMEOUT });
        expect(res.status()).toBe(401);
        expect(await backendCalls('GET', '/users/me/activity')).toEqual([]);
    });

    test('40. GET /api/users/me/activity: 로그인하면 백엔드 응답 그대로', async ({ request }) => {
        const act = activity();
        await resetFakes(fakes({ act }));
        const res = await request.get('/api/users/me/activity', { headers: cookie, maxRedirects: 0, timeout: API_TIMEOUT });
        expect(res.status()).toBe(200);
        expect(await res.json()).toEqual(act);
        const calls = await backendCalls('GET', '/users/me/activity');
        expect(calls.map((c) => c.authorization)).toEqual(['Bearer access-e2e']);
    });
});
