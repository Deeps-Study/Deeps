// 이슈 #158 4단계: 스터디 설정 탭(정보 수정·멤버 관리) 인수 테스트(구현 전에 완료 조건만 보고 씀)
//
// 근거: docs/stage4-frontend.md(완료 조건 24개, 정한 문구, 저장 규칙, BFF), docs/decisions.md(2026-12-01 4단계 질문 1~6 확정).
// - 설정 탭은 방장만. 정보 수정 Card(h2 "설정")와 멤버 관리 Card(h2 "멤버 관리"). 옛 "정보 수정" 버튼·모달 없음.
// - 비밀번호·태그·규칙 칸은 설정에 없다. 보내는 본문은 바뀐 필드(title·startDate·endDate·maxMemberCount)만.
// - #168(2026-12-08): 설명 칸이 생겼고 필수다(팀장 결정 A). 설명 칸 시험은 home-finish.spec.ts 4절에 있다.
//   여기 시험은 설명이 채워진 스터디(SETTINGS_DESCRIPTION)로 연다. 설명을 바꾸지 않으면 본문에 description이 없다.
// - 진행 중이면 누른 날짜가 종료일만 바꾸고 본문에 startDate가 없다. 종료면 정보 수정 비활성, 멤버 관리는 허용.
// - 백엔드 새 API: PATCH /studies/:id/host { nextHostId } 204, DELETE /studies/:id/members/:userId 204.
// - 브라우저 시계는 2030-03-15 10:00 KST로 고정한다(support/study.ts의 NOW).
//
// QA가 정한 해석(팀장 확인 필요):
// - 입력은 이름으로 찾는다: 제목은 이름에 "스터디 제목", 기간은 "스터디 기간"(만들기 모달과 같은 도우미),
//   인원은 "참여 인원"이 든 textbox 또는 spinbutton. label 연결이 없으면 찾지 못한다.
// - 멤버 행은 멤버 관리 Card 안의 listitem(ul > li)이다. 아바타는 행 안의 약 28px 정사각형 요소로 본다.
// - 인원 오류는 포커스를 옮긴 뒤(Tab) 본다. "도움말 자리"는 오류가 보이는 동안 도움말 "최대 10명까지…"가 보이지 않는 것,
//   "빨간"은 글자색의 빨강 성분이 초록·파랑보다 큰 것으로 본다.
// - 저장 중 "입력과 버튼 비활성"은 제목·인원 입력과 저장 버튼이 disabled인 것으로 본다(기간 칸은 보지 않는다).
// - 위임·내보내기 요청 중 "모달 버튼 비활성"은 확인 버튼과 취소 버튼 둘 다 비활성으로 본다.
// - "메시지가 없으면 기본 문구"는 백엔드 오류 본문에 message가 없을 때 화면에 정한 기본 문구가 보이는 것으로 본다
//   (BFF의 기본 문구를 거쳐도 사용자에게는 정한 문구가 보여야 한다).
// - 401은 세션이 끝난 상황(화면을 연 뒤 세션 저장소와 refresh token이 거부됨)으로 만든다. 기존 처리 = 알림 "로그인 세션이 만료되었어요".
// - 403 "화면이 깨지지 않는다"는 오류 문구가 보이고, 제목(h1)이 그대로이며 페이지 오류(pageerror)가 없는 것으로 본다.
// - 멤버 목록을 불러오지 못하면(GET /members 500) 설정 탭의 멤버 관리 Card에 "멤버 목록을 불러오지 못했어요."가 보인다.
import fs from 'node:fs';
import path from 'node:path';
import type { Locator, Page } from '@playwright/test';
import { test, expect } from './support/browser';
import { readFakes, resetFakes, type FakeState } from './support/fakes';
import { dayButton, fieldText, periodField } from './support/home';
import {
    S,
    STUDY_URL,
    STUDY_TITLE,
    anyShown,
    dateRe,
    dialogWith,
    openStudy,
    pageButton,
    sectionOf,
    studyFakes,
    studyHeading,
    tab,
    tabQuery,
    type FakeMember,
    type StudyFakeOptions,
    type StudyStatus,
} from './support/study';

const SETTINGS_Q = `?tab=${encodeURIComponent('설정')}`;

const MEMBERS_HELP = '최대 10명까지 설정할 수 있어요.';
const IN_PROGRESS_HELP = '진행 중인 스터디는 종료일만 바꿀 수 있어요.';
const ENDED_NOTICE = '종료된 스터디는 정보를 수정할 수 없어요.';
const SAVED_TOAST = '변경사항을 저장했어요.';
const MEMBERS_ERROR = (n: number) => `현재 참여 인원(${n}명)보다 적게 설정할 수 없어요.`;
const SAVE_FAILED = '스터디 정보를 수정하지 못했어요. 잠시 후 다시 시도해 주세요.';
const DELEGATE_FAILED = '방장 권한을 위임하지 못했어요. 잠시 후 다시 시도해 주세요.';
const KICK_FAILED = '멤버를 내보내지 못했어요. 잠시 후 다시 시도해 주세요.';
const MEMBERS_LOAD_FAILED = '멤버 목록을 불러오지 못했어요.';
const DELEGATE_TITLE = '방장 권한을 위임할까요?';
const DELEGATE_DESC = '위임 후에는 해당 멤버가 스터디 설정 권한을 갖습니다.';
const DELEGATE_CONFIRM = '권한 위임하기';
const DELEGATED_TOAST = '방장 권한을 위임했어요.';
const KICK_TITLE = '멤버를 내보낼까요?';
const KICK_DESC = '내보낸 멤버는 스터디에 다시 가입해야 참여할 수 있습니다.';
const KICK_CONFIRM = '내보내기';
const KICKED_TOAST = (nickname: string) => `${nickname}님을 내보냈어요.`;
const SESSION_EXPIRED = '로그인 세션이 만료되었어요';
const HANDOVER_TITLE = '새 방장을 선택해주세요';

// 나(tester)는 방장. 다른 멤버 이름은 "방장"·서로의 이름을 글자로 포함하지 않는다.
const ME: FakeMember = { id: 'user-1', nickname: 'tester', isHost: true, likes: 17 };
const SKY: FakeMember = { id: 'user-2', nickname: '하늘', isHost: false, likes: 27 };
const SEA: FakeMember = { id: 'user-3', nickname: '바다', isHost: false, likes: 32 };
const CLOUD: FakeMember = { id: 'user-4', nickname: '구름', isHost: false, likes: 12 };
const TREE: FakeMember = { id: 'user-5', nickname: '나무', isHost: false, likes: 5 };
const TRIO = [ME, SKY, SEA];

const nest = (status: number, message?: string) => ({
    status,
    body:
        message === undefined
            ? { statusCode: status }
            : { statusCode: status, message, error: status === 403 ? 'Forbidden' : 'Bad Request' },
});

const PATCH_KEY = `PATCH /studies/${S}`;
const HOST_KEY = `PATCH /studies/${S}/host`;
const kickKey = (m: FakeMember) => `DELETE /studies/${S}/members/${m.id}`;

interface SettingsOptions {
    status?: StudyStatus;
    memberList?: FakeMember[];
    extra?: Partial<FakeState>;
}

/** #168부터 설명은 필수라, 설명이 빈 스터디는 저장할 수 없다. 기존 시험은 설명이 있는 스터디로 연다. */
const SETTINGS_DESCRIPTION = '가짜 설정 시험용 스터디 설명';

function settingsFakes({ status = 'IN_PROGRESS', memberList = TRIO, extra = {} }: SettingsOptions = {}) {
    const options: StudyFakeOptions = { isHost: true, status, memberList, extra, description: SETTINGS_DESCRIPTION };
    return studyFakes(options);
}

// ─── 찾기 도우미 ───────────────────────────────────────────────
const infoCard = (page: Page) => sectionOf(page, '설정', '변경사항 저장');
const memberCard = (page: Page) => sectionOf(page, '멤버 관리', 'tester');
const saveButton = (page: Page) => infoCard(page).getByRole('button', { name: '변경사항 저장', exact: true });
const titleInput = (page: Page) => infoCard(page).getByRole('textbox', { name: /스터디 제목/ });
const membersInput = (page: Page) =>
    infoCard(page)
        .getByRole('textbox', { name: /참여 인원/ })
        .or(infoCard(page).getByRole('spinbutton', { name: /참여 인원/ }))
        .first();
const period = (page: Page) => periodField(infoCard(page));
const memberRows = (page: Page) => memberCard(page).getByRole('listitem');
const memberRow = (page: Page, m: FakeMember) =>
    memberRows(page).filter({ has: page.getByText(m.nickname, { exact: true }) });
const delegateButton = (page: Page, m: FakeMember) =>
    memberCard(page).getByRole('button', { name: `${m.nickname}에게 방장 위임하기`, exact: true });
const kickButton = (page: Page, m: FakeMember) =>
    memberCard(page).getByRole('button', { name: `${m.nickname} 내보내기`, exact: true });
/** #190(3-9) 아바타·닉네임 프로필 버튼 */
const profileButton = (scope: Locator, m: FakeMember) =>
    scope.getByRole('button', { name: `${m.nickname} 프로필 보기`, exact: true });
const delegateDialog = (page: Page) => dialogWith(page, DELEGATE_TITLE).first();
const kickDialog = (page: Page) => dialogWith(page, KICK_TITLE).first();
const rankingSection = (page: Page, someone: string) => sectionOf(page, '추천 랭킹', someone);

/** 보이는 글자(innerText)를 공백 하나로 모은다. */
const visibleText = (locator: Locator) =>
    locator.first().evaluate((el) => (el as HTMLElement).innerText.replace(/\s+/g, ' ').trim());

async function box(locator: Locator) {
    const b = await locator.boundingBox();
    if (!b) throw new Error('요소 위치를 읽지 못함');
    return b;
}

/** 요소에 React가 붙었는지(하이드레이션 전 입력이 되돌려지는 것을 피한다) */
async function waitHydrated(locator: Locator) {
    await expect
        .poll(() => locator.first().evaluate((el) => Object.keys(el).some((k) => k.startsWith('__react'))), {
            message: '하이드레이션',
            timeout: 20_000,
        })
        .toBe(true);
}

/** 방장으로 설정 탭을 연다. */
async function openSettings(page: Page, options: SettingsOptions = {}) {
    await resetFakes(settingsFakes(options));
    await openStudy(page, SETTINGS_Q);
    await expect(infoCard(page)).toBeVisible();
    await waitHydrated(titleInput(page));
}

/** 키보드로 칸을 비우고 새로 친다. */
async function retype(page: Page, input: Locator, value: string) {
    await input.click();
    await page.keyboard.press('ControlOrMeta+a');
    await page.keyboard.press('Backspace');
    await expect(input).toHaveValue('');
    if (value) await page.keyboard.type(value);
}

/** 누른 뒤 대상이 보일 때까지 다시 누른다(앱 준비 전 클릭이 사라지는 경우). */
async function openBy(trigger: Locator, target: Locator) {
    await expect(async () => {
        if (!(await target.isVisible())) await trigger.click({ timeout: 3_000 });
        await expect(target).toBeVisible({ timeout: 3_000 });
    }).toPass({ timeout: 20_000 });
    return target;
}

/** 달력을 열고(닫혀 있으면) 그 달의 날짜를 누른다. */
async function pickDay(page: Page, day: number) {
    if (!(await dayButton(page, day).isVisible())) await period(page).click();
    await expect(dayButton(page, day), '캘린더가 열려 있다').toBeVisible();
    await dayButton(page, day).click();
}

/** 기간 칸의 "YYYY.MM.DD ~ YYYY.MM.DD"를 ISO 날짜 둘로 */
async function readPeriod(page: Page): Promise<[string, string]> {
    const text = await fieldText(period(page));
    const m = text.match(/(\d{4})\.(\d{2})\.(\d{2})\s*~\s*(\d{4})\.(\d{2})\.(\d{2})/);
    if (!m) throw new Error(`기간 칸 형식이 아님: ${text}`);
    return [`${m[1]}-${m[2]}-${m[3]}`, `${m[4]}-${m[5]}-${m[6]}`];
}

const backendCalls = async (method: string, p: string) =>
    (await readFakes()).calls.filter((c) => c.method === method && c.path === p);

/** 브라우저가 보낸 BFF 요청을 센다. */
function countRequests(page: Page, method: string, pathname: string) {
    const seen: string[] = [];
    page.on('request', (r) => {
        if (r.method() === method && new URL(r.url()).pathname === pathname) seen.push(r.url());
    });
    return seen;
}

/** BFF 요청을 붙잡아 둔다. release()를 부르면 보낸다. */
async function holdRequests(page: Page, method: string, pathname: string) {
    let release!: () => void;
    const gate = new Promise<void>((r) => (release = r));
    const held: string[] = [];
    await page.route(
        (url) => url.pathname === pathname,
        async (route) => {
            if (route.request().method() !== method) return route.continue();
            held.push(route.request().url());
            await gate;
            await route.continue();
        },
    );
    return { held, release };
}

async function expectToast(page: Page, text: string) {
    await expect
        .poll(() => anyShown(page.getByText(text, { exact: true })), { message: `토스트 "${text}"`, timeout: 10_000 })
        .toBe(true);
}

/** 글자색의 빨강 성분이 초록·파랑보다 큰지 */
const isReddish = (locator: Locator) =>
    locator.first().evaluate((el) => {
        const m = getComputedStyle(el).color.match(/[\d.]+/g)?.map(Number) ?? [];
        if (m.length < 3) return false;
        // oklch 등으로 나오면 캔버스로 sRGB를 얻는다.
        let [r, g, b] = m;
        if (!getComputedStyle(el).color.startsWith('rgb')) {
            const ctx = document.createElement('canvas').getContext('2d');
            if (!ctx) return false;
            ctx.fillStyle = getComputedStyle(el).color;
            ctx.fillRect(0, 0, 1, 1);
            [r, g, b] = ctx.getImageData(0, 0, 1, 1).data;
        }
        return r > g + 40 && r > b + 40;
    });

/** 머리 영역: 제목(h1)에서 위로 올라가며 날짜(2030)가 처음 들어오는 조상 */
const headerArea = (page: Page) =>
    page
        .getByRole('heading', { level: 1 })
        .first()
        .locator('xpath=ancestor::*[contains(normalize-space(.), "2030")][1]');

// ─────────────────────────────────────────────────────────────
test.describe('1. 방장의 설정 탭: 설정 Card와 멤버 관리 Card, 옛 정보 수정 없음', () => {
    test('h2 "설정"·"멤버 관리"가 보이고 "정보 수정" 버튼·모달이 없다', async ({ page }) => {
        await openSettings(page);
        await expect(page.getByRole('heading', { name: '설정', level: 2, exact: true })).toBeVisible();
        await expect(page.getByRole('heading', { name: '멤버 관리', level: 2, exact: true })).toBeVisible();
        await expect(saveButton(page)).toBeVisible();
        await expect(page.getByRole('button', { name: /정보 수정/ })).toHaveCount(0);
        await expect(page.getByRole('dialog').filter({ visible: true })).toHaveCount(0);
    });
});

test.describe('2. 방장이 아니면 설정 탭이 없다', () => {
    test('멤버가 ?tab=설정을 열면 설정 Card·멤버 관리가 없고 개요다', async ({ page }) => {
        await resetFakes(studyFakes({ isHost: false }));
        await openStudy(page, SETTINGS_Q);
        await expect(tab(page, '개요')).toHaveCount(1);
        await expect(tab(page, '설정')).toHaveCount(0);
        await expect(page.getByText(/아직 제출하지 않은 문제가 \d+개 있어요|모든 문제를 풀었어요\./).first()).toBeVisible();
        await expect(page.getByRole('heading', { name: '멤버 관리' })).toHaveCount(0);
        await expect(page.getByRole('button', { name: '변경사항 저장' })).toHaveCount(0);
        await expect(page.getByRole('button', { name: /방장 위임하기|내보내기/ })).toHaveCount(0);
    });
});

// ─────────────────────────────────────────────────────────────
test.describe('3. 정보 수정 칸의 처음 값', () => {
    test('제목·기간("YYYY.MM.DD ~ YYYY.MM.DD")·참여 인원이 채워져 있고 도움말이 보인다', async ({ page }) => {
        await openSettings(page);
        await expect(titleInput(page)).toHaveValue(STUDY_TITLE);
        await expect.poll(() => fieldText(period(page))).toContain('2030.03.01 ~ 2030.06.30');
        await expect(membersInput(page)).toHaveValue('10');
        await expect(infoCard(page).getByText(MEMBERS_HELP, { exact: true })).toBeVisible();
    });

    // #168: 설명 칸은 생겼다(home-finish.spec.ts 4절). 나머지는 그대로 없다.
    test('비밀번호·태그·규칙 입력이 없다', async ({ page }) => {
        await openSettings(page);
        const card = infoCard(page);
        await expect(card.getByLabel(/비밀번호|태그|규칙/)).toHaveCount(0);
        await expect(card.getByPlaceholder(/비밀번호|태그|규칙/)).toHaveCount(0);
        await expect(card.locator('input[type="password"]')).toHaveCount(0);
    });
});

// ─────────────────────────────────────────────────────────────
test.describe('4·5. 저장 버튼 활성 조건', () => {
    test('처음 비활성, 제목을 바꾸면 활성, 원래대로 되돌리면 비활성', async ({ page }) => {
        await openSettings(page);
        await expect(saveButton(page), '처음').toBeDisabled();
        await titleInput(page).fill('가짜 바뀐 제목');
        await expect(saveButton(page), '제목 바꿈').toBeEnabled();
        await titleInput(page).fill(STUDY_TITLE);
        await expect(saveButton(page), '제목 되돌림').toBeDisabled();
    });

    test('인원을 바꾸면 활성, 원래대로 되돌리면 비활성', async ({ page }) => {
        await openSettings(page);
        await retype(page, membersInput(page), '5');
        await page.keyboard.press('Tab');
        await expect(membersInput(page)).toHaveValue('5');
        await expect(saveButton(page), '인원 바꿈').toBeEnabled();
        await retype(page, membersInput(page), '10');
        await page.keyboard.press('Tab');
        await expect(saveButton(page), '인원 되돌림').toBeDisabled();
    });

    for (const [label, value] of [
        ['비우면', ''],
        ['공백만 넣으면', '   '],
    ] as const) {
        test(`제목을 ${label} 비활성이다(다른 값을 바꿔도)`, async ({ page }) => {
            await openSettings(page);
            await retype(page, membersInput(page), '5');
            await page.keyboard.press('Tab');
            await expect(saveButton(page), '인원 바꿈').toBeEnabled();
            await titleInput(page).fill(value);
            await expect(saveButton(page)).toBeDisabled();
        });
    }
});

// ─────────────────────────────────────────────────────────────
test.describe('6. 참여 인원 입력', () => {
    test('숫자 아닌 글자는 들어가지 않고 최대 두 자리다', async ({ page }) => {
        await openSettings(page);
        await retype(page, membersInput(page), '5a');
        await expect(membersInput(page)).toHaveValue('5');
        await retype(page, membersInput(page), '123');
        await expect(membersInput(page)).toHaveValue('12');
    });

    for (const [typed, clamped] of [
        ['12', '10'],
        ['99', '10'],
        ['1', '2'],
        ['0', '2'],
    ] as const) {
        test(`${typed}을 넣고 포커스를 옮기면 ${clamped}로 맞춰진다`, async ({ page }) => {
            await openSettings(page);
            await retype(page, membersInput(page), typed);
            await page.keyboard.press('Tab');
            await expect(membersInput(page)).toHaveValue(clamped);
        });
    }
});

// ─────────────────────────────────────────────────────────────
test.describe('7. 참여 인원이 현재 인원보다 적으면 필드 오류', () => {
    const FIVE = [ME, SKY, SEA, CLOUD, TREE];

    for (const [typed, shown] of [
        ['4', '4'],
        ['1', '2'],
    ] as const) {
        test(`현재 5명에서 ${typed}(→${shown})이면 aria-invalid, 빨간 오류 문구, 저장 비활성`, async ({ page }) => {
            await openSettings(page, { memberList: FIVE });
            await retype(page, membersInput(page), typed);
            await page.keyboard.press('Tab');
            await expect(membersInput(page)).toHaveValue(shown);
            await expect(membersInput(page)).toHaveAttribute('aria-invalid', 'true');
            const error = infoCard(page).getByText(MEMBERS_ERROR(5), { exact: true });
            await expect(error).toBeVisible();
            expect(await isReddish(error), '빨간 글자').toBe(true);
            await expect(infoCard(page).getByText(MEMBERS_HELP, { exact: true }), '도움말 자리에 오류').toBeHidden();
            await expect(saveButton(page)).toBeDisabled();

            // 현재 인원 이상으로 고치면 오류가 사라지고 저장할 수 있다.
            await retype(page, membersInput(page), '5');
            await page.keyboard.press('Tab');
            await expect(membersInput(page)).not.toHaveAttribute('aria-invalid', 'true');
            await expect(error).toBeHidden();
            await expect(saveButton(page)).toBeEnabled();
        });
    }
});

// ─────────────────────────────────────────────────────────────
test.describe('8. 시작 전 스터디의 기간', () => {
    test('기간 칸을 누르면 캘린더가 열리고 시작일·종료일을 새로 고른다. 시작일만 고르면 저장 비활성', async ({ page }) => {
        await openSettings(page, { status: 'BEFORE_START' });
        await expect(infoCard(page).getByText(IN_PROGRESS_HELP)).toHaveCount(0);
        await expect.poll(() => fieldText(period(page))).toContain('2030.04.01 ~ 2030.06.30');
        await expect(dayButton(page, 20), '처음에는 닫혀 있다').toHaveCount(0);
        await period(page).click();
        await expect(dayButton(page, 20), '캘린더가 열린다').toBeVisible();
        await dayButton(page, 20).click();
        await expect(saveButton(page), '시작일만').toBeDisabled();
        await pickDay(page, 25);
        await expect
            .poll(() => fieldText(period(page)))
            .toMatch(/(\d{4})\.(\d{2})\.20 ~ \1\.\2\.25/);
        await expect(saveButton(page), '시작일·종료일').toBeEnabled();
    });
});

// ─────────────────────────────────────────────────────────────
test.describe('9. 진행 중 스터디의 기간', () => {
    test('도움말이 보이고, 날짜를 눌러도 시작일은 그대로이고 종료일만 바뀐다', async ({ page }) => {
        await openSettings(page, { status: 'IN_PROGRESS' });
        await expect(infoCard(page).getByText(IN_PROGRESS_HELP, { exact: true })).toBeVisible();
        await pickDay(page, 25);
        await expect.poll(() => fieldText(period(page))).toMatch(/^.*2030\.03\.01 ~ 2030\.\d{2}\.25/);
        await pickDay(page, 20);
        await expect.poll(() => fieldText(period(page))).toMatch(/^.*2030\.03\.01 ~ 2030\.\d{2}\.20/);
        await expect(saveButton(page)).toBeEnabled();
    });
});

// ─────────────────────────────────────────────────────────────
test.describe('10. 종료된 스터디', () => {
    test('정보 수정 입력·저장 비활성과 안내, 멤버 관리는 그대로', async ({ page }) => {
        await openSettings(page, { status: 'ENDED' });
        await expect(infoCard(page).getByText(ENDED_NOTICE, { exact: true })).toBeVisible();
        await expect(titleInput(page)).toBeDisabled();
        await expect(membersInput(page)).toBeDisabled();
        await expect(period(page)).toBeDisabled();
        await expect(saveButton(page)).toBeDisabled();
        for (const m of [SKY, SEA]) {
            await expect(delegateButton(page, m)).toBeEnabled();
            await expect(kickButton(page, m)).toBeEnabled();
        }
        await openBy(kickButton(page, SEA), kickDialog(page));
        await expect(kickDialog(page).getByRole('button', { name: KICK_CONFIRM, exact: true })).toBeEnabled();
    });
});

// ─────────────────────────────────────────────────────────────
test.describe('11. 저장 요청 본문', () => {
    test('바뀐 필드(제목 앞뒤 공백 제거·인원)만 한 번 보내고 tags·password·rule은 없다', async ({ page }) => {
        await openSettings(page);
        await titleInput(page).fill('  가짜 새 제목  ');
        await retype(page, membersInput(page), '5');
        await page.keyboard.press('Tab');
        await saveButton(page).click();
        await expectToast(page, SAVED_TOAST);
        const patches = await backendCalls('PATCH', `/studies/${S}`);
        expect(patches).toHaveLength(1);
        const body = patches[0].body as Record<string, unknown>;
        expect(Object.keys(body).sort()).toEqual(['maxMemberCount', 'title']);
        expect(body.title).toBe('가짜 새 제목');
        expect(Number(body.maxMemberCount)).toBe(5);
    });

    test('제목만 바꾸면 title만 보낸다', async ({ page }) => {
        await openSettings(page);
        await titleInput(page).fill('가짜 제목만');
        await saveButton(page).click();
        await expectToast(page, SAVED_TOAST);
        const patches = await backendCalls('PATCH', `/studies/${S}`);
        expect(patches.map((c) => c.body)).toEqual([{ title: '가짜 제목만' }]);
    });

    test('시작 전: 고른 시작일·종료일을 보낸다', async ({ page }) => {
        await openSettings(page, { status: 'BEFORE_START' });
        await pickDay(page, 20);
        await pickDay(page, 25);
        await expect.poll(() => fieldText(period(page))).toMatch(/\.20 ~ .*\.25/);
        const [start, end] = await readPeriod(page);
        await saveButton(page).click();
        await expectToast(page, SAVED_TOAST);
        const patches = await backendCalls('PATCH', `/studies/${S}`);
        expect(patches).toHaveLength(1);
        const body = patches[0].body as Record<string, unknown>;
        expect(Object.keys(body).sort()).toEqual(['endDate', 'startDate']);
        expect(String(body.startDate)).toMatch(new RegExp(`^${start}`));
        expect(String(body.endDate)).toMatch(new RegExp(`^${end}`));
    });

    test('진행 중: 본문에 startDate가 없고 endDate만 있다', async ({ page }) => {
        await openSettings(page, { status: 'IN_PROGRESS' });
        await pickDay(page, 25);
        await expect.poll(() => fieldText(period(page))).toMatch(/2030\.03\.01 ~ 2030\.\d{2}\.25/);
        const [, end] = await readPeriod(page);
        await saveButton(page).click();
        await expectToast(page, SAVED_TOAST);
        const patches = await backendCalls('PATCH', `/studies/${S}`);
        expect(patches).toHaveLength(1);
        const body = patches[0].body as Record<string, unknown>;
        expect(Object.keys(body)).toEqual(['endDate']);
        expect(String(body.endDate)).toMatch(new RegExp(`^${end}`));
    });
});

// ─────────────────────────────────────────────────────────────
test.describe('12. 저장 성공', () => {
    test('Toast, 상단 제목·기간 갱신, 저장 비활성. 새로고침해도 새 값', async ({ page }) => {
        await openSettings(page, { status: 'IN_PROGRESS' });
        await titleInput(page).fill('가짜 저장된 제목');
        await pickDay(page, 25);
        await expect.poll(() => fieldText(period(page))).toMatch(/2030\.03\.01 ~ 2030\.\d{2}\.25/);
        const [, end] = await readPeriod(page);
        await saveButton(page).click();
        await expectToast(page, SAVED_TOAST);

        const h1 = page.getByRole('heading', { level: 1, name: '가짜 저장된 제목' });
        await expect(h1, '상단 제목').toBeVisible();
        await expect(studyHeading(page), '옛 제목 없음').toHaveCount(0);
        await expect(headerArea(page).getByRole('heading', { name: '설정' }), '머리 영역이 설정 Card를 담지 않음').toHaveCount(0);
        await expect.poll(() => visibleText(headerArea(page)), '상단 종료일').toMatch(dateRe(end));
        expect(await visibleText(headerArea(page)), '옛 종료일 없음').not.toMatch(dateRe('2030-06-30'));
        await expect(saveButton(page), '저장 뒤 비활성').toBeDisabled();

        await page.reload();
        await expect(h1).toBeVisible();
        expect(tabQuery(page)).toBe('설정');
        await expect(titleInput(page)).toHaveValue('가짜 저장된 제목');
        await expect.poll(() => readPeriod(page)).toEqual(['2030-03-01', end]);
        await expect.poll(() => visibleText(headerArea(page))).toMatch(dateRe(end));
    });
});

// ─────────────────────────────────────────────────────────────
test.describe('13. 저장 중', () => {
    test('입력과 버튼이 비활성이고, 연달아 눌러도 요청은 한 번이다', async ({ page }) => {
        await openSettings(page);
        const sent = countRequests(page, 'PATCH', `/api/studies/${S}`);
        const { held, release } = await holdRequests(page, 'PATCH', `/api/studies/${S}`);
        await titleInput(page).fill('가짜 저장 중 제목');
        // 1280x720에서 저장 버튼이 화면 아래에 있어 좌표로 누르기 전에 화면 안으로 스크롤한다.
        await saveButton(page).scrollIntoViewIfNeeded();
        const b = await box(saveButton(page));
        await page.mouse.dblclick(b.x + b.width / 2, b.y + b.height / 2);
        await expect.poll(() => held.length).toBe(1);
        await expect(saveButton(page)).toBeDisabled();
        await expect(titleInput(page)).toBeDisabled();
        await expect(membersInput(page)).toBeDisabled();
        await page.mouse.click(b.x + b.width / 2, b.y + b.height / 2);
        await page.waitForTimeout(500);
        expect(sent, '저장 중 다시 눌러도').toHaveLength(1);
        release();
        await expectToast(page, SAVED_TOAST);
        expect(sent).toHaveLength(1);
        expect(await backendCalls('PATCH', `/studies/${S}`)).toHaveLength(1);
    });
});

// ─────────────────────────────────────────────────────────────
test.describe('14. 저장 실패', () => {
    const BACKEND_MESSAGE = '현재 참여 인원(3명)보다 적은 인원수로 설정할 수 없습니다.';

    test('백엔드 400 메시지가 저장 버튼 근처 role="alert"에 보이고 입력값은 남는다', async ({ page }) => {
        await openSettings(page, { extra: { errors: { [PATCH_KEY]: nest(400, BACKEND_MESSAGE) } } });
        await titleInput(page).fill('가짜 실패 제목');
        await saveButton(page).click();
        const alert = infoCard(page).getByRole('alert').filter({ hasText: BACKEND_MESSAGE });
        await expect(alert).toBeVisible();
        await expect(titleInput(page)).toHaveValue('가짜 실패 제목');
        await expect(page.getByText(SAVED_TOAST, { exact: true })).toHaveCount(0);
        await expect(studyHeading(page), '상단 제목은 그대로').toBeVisible();
    });

    test('백엔드 메시지가 없으면 기본 문구가 보인다', async ({ page }) => {
        await openSettings(page, { extra: { errors: { [PATCH_KEY]: nest(500) } } });
        await titleInput(page).fill('가짜 실패 제목');
        await saveButton(page).click();
        await expect(infoCard(page).getByRole('alert').filter({ hasText: SAVE_FAILED })).toBeVisible();
        await expect(titleInput(page)).toHaveValue('가짜 실패 제목');
    });
});

// ─────────────────────────────────────────────────────────────
test.describe('15·16. 멤버 목록', () => {
    test('멤버마다 아바타·닉네임 한 행, 방장 행은 "방장" 표시만, 다른 멤버 행에 위임·내보내기 버튼', async ({ page }) => {
        await openSettings(page);
        await expect(memberRows(page)).toHaveCount(3);
        for (const m of TRIO) {
            const row = memberRow(page, m);
            await expect(row, m.nickname).toHaveCount(1);
            const hasAvatar = await row.evaluate((el) =>
                [...el.querySelectorAll('*')].some((e) => {
                    const r = e.getBoundingClientRect();
                    return Math.abs(r.width - 28) <= 1 && Math.abs(r.height - 28) <= 1;
                }),
            );
            expect(hasAvatar, `${m.nickname}: 아바타(약 28px)`).toBe(true);
        }
        const hostRow = memberRow(page, ME);
        await expect(hostRow.getByText('방장', { exact: true })).toBeVisible();
        // #190(3-9): 행마다 아바타·닉네임이 프로필 버튼 하나다(profile.spec.ts). 방장 행의 버튼은 그것뿐이다.
        await expect(hostRow.getByRole('button')).toHaveCount(1);
        await expect(profileButton(hostRow, ME)).toHaveCount(1);
        for (const m of [SKY, SEA]) {
            const row = memberRow(page, m);
            await expect(row.getByText('방장', { exact: true }), `${m.nickname}: 방장 표시 없음`).toHaveCount(0);
            await expect(row.getByRole('button', { name: `${m.nickname}에게 방장 위임하기`, exact: true })).toBeVisible();
            await expect(row.getByRole('button', { name: `${m.nickname} 내보내기`, exact: true })).toBeVisible();
            await expect(profileButton(row, m)).toHaveCount(1);
            await expect(row.getByRole('button'), `${m.nickname}: 프로필·위임·내보내기 셋`).toHaveCount(3);
        }
        await expect(memberCard(page).getByRole('button', { name: /프로필 보기/ })).toHaveCount(3);
    });

    test('방장 혼자면 방장 행 하나만 있고 위임·내보내기 버튼이 없다', async ({ page }) => {
        await openSettings(page, { memberList: [ME] });
        await expect(memberRows(page)).toHaveCount(1);
        await expect(memberRow(page, ME).getByText('방장', { exact: true })).toBeVisible();
        await expect(memberCard(page).getByRole('button', { name: /방장 위임하기|내보내기/ })).toHaveCount(0);
        // #190(3-9): 남는 버튼은 내 프로필 하나
        await expect(memberCard(page).getByRole('button')).toHaveCount(1);
        await expect(profileButton(memberRow(page, ME), ME)).toHaveCount(1);
    });

    test('멤버 목록을 불러오지 못하면 "멤버 목록을 불러오지 못했어요."가 보인다', async ({ page }) => {
        await resetFakes(settingsFakes({ extra: { errors: { [`GET /studies/${S}/members`]: nest(500, 'fake members error') } } }));
        await openStudy(page, SETTINGS_Q);
        await expect(page.getByRole('heading', { name: '멤버 관리', level: 2 })).toBeVisible();
        await expect(page.getByText(MEMBERS_LOAD_FAILED, { exact: true }).filter({ visible: true }).first()).toBeVisible();
    });
});

// ─────────────────────────────────────────────────────────────
test.describe('17. 위임·내보내기 모달 열기와 닫기', () => {
    const cases = [
        {
            name: '방장 위임하기',
            trigger: (page: Page) => delegateButton(page, SKY),
            dialog: delegateDialog,
            title: DELEGATE_TITLE,
            desc: DELEGATE_DESC,
            confirm: DELEGATE_CONFIRM,
        },
        {
            name: '내보내기',
            trigger: (page: Page) => kickButton(page, SKY),
            dialog: kickDialog,
            title: KICK_TITLE,
            desc: KICK_DESC,
            confirm: KICK_CONFIRM,
        },
    ];

    for (const c of cases) {
        test(`${c.name}: 제목·설명·취소/${c.confirm} 버튼`, async ({ page }) => {
            await openSettings(page);
            const dialog = await openBy(c.trigger(page), c.dialog(page));
            await expect(dialog.getByRole('heading', { name: c.title, exact: true })).toBeVisible();
            await expect(dialog.getByText(c.desc, { exact: true })).toBeVisible();
            await expect(dialog.getByRole('button', { name: '취소', exact: true })).toBeVisible();
            await expect(dialog.getByRole('button', { name: c.confirm, exact: true })).toBeVisible();
        });

        for (const how of ['취소', 'Esc'] as const) {
            test(`${c.name}: ${how}로 닫으면 요청이 없고 포커스가 누른 버튼으로 돌아간다`, async ({ page }) => {
                await openSettings(page);
                const dialog = await openBy(c.trigger(page), c.dialog(page));
                if (how === '취소') await dialog.getByRole('button', { name: '취소', exact: true }).click();
                else await page.keyboard.press('Escape');
                await expect(c.dialog(page)).toHaveCount(0);
                await expect(c.trigger(page)).toBeFocused();
                await page.waitForTimeout(300);
                const calls = (await readFakes()).calls.filter((x) => x.method === 'PATCH' || x.method === 'DELETE');
                expect(calls).toEqual([]);
            });
        }
    }
});

// ─────────────────────────────────────────────────────────────
test.describe('18. 방장 위임 성공', () => {
    test('PATCH /host { nextHostId } 한 번, 개요로 이동, 설정 탭 사라짐, Toast. 새로고침해도 설정 탭 없음', async ({ page }) => {
        await openSettings(page);
        const dialog = await openBy(delegateButton(page, SKY), delegateDialog(page));
        await dialog.getByRole('button', { name: DELEGATE_CONFIRM, exact: true }).click();
        await expect(page).toHaveURL(STUDY_URL);
        await expectToast(page, DELEGATED_TOAST);
        await expect(tab(page, '설정')).toHaveCount(0);
        await expect(page.getByRole('heading', { name: '멤버 관리' })).toHaveCount(0);
        const calls = await backendCalls('PATCH', `/studies/${S}/host`);
        expect(calls.map((c) => c.body)).toEqual([{ nextHostId: SKY.id }]);

        await page.reload();
        await expect(studyHeading(page)).toBeVisible();
        await expect(tab(page, '개요')).toHaveCount(1);
        await expect(tab(page, '설정')).toHaveCount(0);
    });
});

// ─────────────────────────────────────────────────────────────
test.describe('19. 내보내기 성공', () => {
    test('DELETE /members/{id} 한 번, 모달 닫힘, 목록·추천 랭킹·나가기 후보에서 빠짐, Toast', async ({ page }) => {
        await openSettings(page);
        await expect.poll(() => visibleText(rankingSection(page, SKY.nickname)), '처음에는 랭킹에 있다').toContain(SEA.nickname);
        const dialog = await openBy(kickButton(page, SEA), kickDialog(page));
        await dialog.getByRole('button', { name: KICK_CONFIRM, exact: true }).click();
        await expect(kickDialog(page)).toHaveCount(0);
        await expectToast(page, KICKED_TOAST(SEA.nickname));
        await expect(memberRow(page, SEA)).toHaveCount(0);
        await expect(memberRows(page)).toHaveCount(2);
        await expect.poll(() => visibleText(rankingSection(page, SKY.nickname)), '랭킹에서 빠짐').not.toContain(SEA.nickname);
        const calls = await backendCalls('DELETE', `/studies/${S}/members/${SEA.id}`);
        expect(calls).toHaveLength(1);
        expect((await readFakes()).calls.filter((c) => c.method === 'DELETE')).toHaveLength(1);

        // 나가기 모달의 새 방장 후보에서도 빠진다.
        const handover = await openBy(pageButton(page, '나가기'), dialogWith(page, HANDOVER_TITLE).first());
        await expect(handover.getByRole('radio', { name: SKY.nickname })).toHaveCount(1);
        await expect(handover.getByRole('radio', { name: SEA.nickname })).toHaveCount(0);
        await expect(handover.getByRole('radio')).toHaveCount(1);
    });
});

// ─────────────────────────────────────────────────────────────
test.describe('20. 위임·내보내기 요청 중과 실패', () => {
    const cases = [
        {
            name: '위임',
            trigger: (page: Page) => delegateButton(page, SKY),
            dialog: delegateDialog,
            confirm: DELEGATE_CONFIRM,
            method: 'PATCH',
            api: `/api/studies/${S}/host`,
            key: HOST_KEY,
            fallback: DELEGATE_FAILED,
        },
        {
            name: '내보내기',
            trigger: (page: Page) => kickButton(page, SKY),
            dialog: kickDialog,
            confirm: KICK_CONFIRM,
            method: 'DELETE',
            api: `/api/studies/${S}/members/${SKY.id}`,
            key: kickKey(SKY),
            fallback: KICK_FAILED,
        },
    ];

    for (const c of cases) {
        test(`${c.name}: 요청 중 모달 버튼이 비활성이고 연달아 눌러도 한 번`, async ({ page }) => {
            await openSettings(page);
            const sent = countRequests(page, c.method, c.api);
            const { held, release } = await holdRequests(page, c.method, c.api);
            const dialog = await openBy(c.trigger(page), c.dialog(page));
            const confirm = dialog.getByRole('button', { name: c.confirm, exact: true });
            await confirm.scrollIntoViewIfNeeded();
            const b = await box(confirm);
            await page.mouse.dblclick(b.x + b.width / 2, b.y + b.height / 2);
            await expect.poll(() => held.length).toBe(1);
            await expect(confirm).toBeDisabled();
            await expect(dialog.getByRole('button', { name: '취소', exact: true })).toBeDisabled();
            await page.waitForTimeout(500);
            expect(sent).toHaveLength(1);
            release();
            await expect(c.dialog(page)).toHaveCount(0, { timeout: 10_000 });
            expect(sent).toHaveLength(1);
        });

        test(`${c.name}: 실패하면 모달이 열린 채 버튼 줄 위 role="alert"에 백엔드 메시지`, async ({ page }) => {
            const message = `가짜 ${c.name} 실패 메시지`;
            await openSettings(page, { extra: { errors: { [c.key]: nest(400, message) } } });
            const dialog = await openBy(c.trigger(page), c.dialog(page));
            const confirm = dialog.getByRole('button', { name: c.confirm, exact: true });
            await confirm.click();
            const alert = dialog.getByRole('alert').filter({ hasText: message });
            await expect(alert).toBeVisible();
            await expect(c.dialog(page)).toBeVisible();
            const a = await box(alert);
            const btn = await box(confirm);
            expect(a.y + a.height, '버튼 줄 위').toBeLessThanOrEqual(btn.y + 1);
        });

        test(`${c.name}: 백엔드 메시지가 없으면 기본 문구`, async ({ page }) => {
            await openSettings(page, { extra: { errors: { [c.key]: nest(500) } } });
            const dialog = await openBy(c.trigger(page), c.dialog(page));
            await dialog.getByRole('button', { name: c.confirm, exact: true }).click();
            await expect(dialog.getByRole('alert').filter({ hasText: c.fallback })).toBeVisible();
            await expect(c.dialog(page)).toBeVisible();
        });
    }
});

// ─────────────────────────────────────────────────────────────
/** 화면을 연 뒤 세션이 끝난 것처럼 만든다(캐시된 access token 없음, refresh token 거부). */
async function expireSession(options: SettingsOptions = {}) {
    await resetFakes({ ...settingsFakes(options), redis: {}, accessTokens: [], refreshTokens: {}, rejectStatus: 401 });
}

const actions = [
    {
        name: '저장',
        run: async (page: Page) => {
            await titleInput(page).fill('가짜 세션 제목');
            await saveButton(page).click();
        },
        errorScope: (page: Page) => infoCard(page),
        key: PATCH_KEY,
    },
    {
        name: '위임',
        run: async (page: Page) => {
            const dialog = await openBy(delegateButton(page, SKY), delegateDialog(page));
            await dialog.getByRole('button', { name: DELEGATE_CONFIRM, exact: true }).click();
        },
        errorScope: (page: Page) => delegateDialog(page),
        key: HOST_KEY,
    },
    {
        name: '내보내기',
        run: async (page: Page) => {
            const dialog = await openBy(kickButton(page, SKY), kickDialog(page));
            await dialog.getByRole('button', { name: KICK_CONFIRM, exact: true }).click();
        },
        errorScope: (page: Page) => kickDialog(page),
        key: kickKey(SKY),
    },
];

test.describe('21. 401이면 기존 세션 만료 처리', () => {
    for (const a of actions) {
        test(`${a.name} 중 401`, async ({ page }) => {
            await openSettings(page);
            await expireSession();
            await a.run(page);
            await expect(page.getByText(SESSION_EXPIRED).filter({ visible: true }).first()).toBeVisible();
        });
    }
});

test.describe('22. 다른 곳에서 방장이 바뀌었거나 아카이브된 뒤(403)', () => {
    const FORBIDDEN = '가짜 403: 방장만 할 수 있습니다.';
    for (const a of actions) {
        test(`${a.name}: 오류 문구가 보이고 화면이 깨지지 않는다`, async ({ page }) => {
            const errors: string[] = [];
            page.on('pageerror', (e) => errors.push(String(e)));
            await openSettings(page, { extra: { errors: { [a.key]: nest(403, FORBIDDEN) } } });
            await a.run(page);
            await expect(a.errorScope(page).getByText(FORBIDDEN).filter({ visible: true }).first()).toBeVisible();
            await expect(page.getByRole('heading', { level: 1 }).first()).toBeVisible();
            await expect(tab(page, '개요')).toHaveCount(1);
            expect(errors, '페이지 오류 없음').toEqual([]);
        });
    }
});

// ─────────────────────────────────────────────────────────────
// 23. BFF: 토큰·401·204·오류 전달. 라우트 목록과 기본 인증 동작은 auth-matrix.spec.ts에도 있다.
test.describe('23. BFF 새 경로와 오류 전달', () => {
    const session = {
        redis: { 'token:refresh-valid': 'access-valid' },
        accessTokens: ['access-valid'],
        responses: {
            '/studies/s1': { id: 's1', isHost: true },
            '/studies/s1/members': [
                { id: 'u1', nickname: 'a', isHost: true },
                { id: 'u2', nickname: 'b', isHost: false },
            ],
        },
    };
    const cookie = { Cookie: 'refresh_token=refresh-valid' };
    const routes = [
        { method: 'PATCH', url: '/api/studies/s1/host', backend: 'PATCH /studies/s1/host', data: { nextHostId: 'u2' } },
        { method: 'DELETE', url: '/api/studies/s1/members/u2', backend: 'DELETE /studies/s1/members/u2', data: undefined },
    ];

    for (const r of routes) {
        test(`${r.method} ${r.url}: 토큰 없으면 401 { message }, 백엔드 호출 없음`, async ({ request }) => {
            await resetFakes(session);
            const res = await request.fetch(r.url, { method: r.method, data: r.data });
            expect(res.status()).toBe(401);
            const json = await res.json();
            expect(typeof json.message, 'message 문자열').toBe('string');
            expect((await readFakes()).calls).toEqual([]);
        });

        test(`${r.method} ${r.url}: 성공하면 204, 백엔드에 같은 본문`, async ({ request }) => {
            await resetFakes(session);
            const res = await request.fetch(r.url, { method: r.method, data: r.data, headers: cookie });
            expect(res.status()).toBe(204);
            const calls = (await readFakes()).calls;
            expect(calls.map((c) => `${c.method} ${c.path}`)).toEqual([r.backend]);
            if (r.data) expect(calls[0].body).toEqual(r.data);
        });

        for (const status of [400, 403, 404]) {
            test(`${r.method} ${r.url}: 백엔드 ${status}의 상태와 message를 그대로`, async ({ request }) => {
                const message = `가짜 ${status} 메시지`;
                await resetFakes({ ...session, errors: { [r.backend]: nest(status, message) } });
                const res = await request.fetch(r.url, { method: r.method, data: r.data, headers: cookie });
                expect(res.status()).toBe(status);
                expect((await res.json()).message).toBe(message);
            });
        }

        test(`${r.method} ${r.url}: 백엔드 message가 없으면 같은 상태와 기본 문구`, async ({ request }) => {
            await resetFakes({ ...session, errors: { [r.backend]: nest(500) } });
            const res = await request.fetch(r.url, { method: r.method, data: r.data, headers: cookie });
            expect(res.status()).toBe(500);
            const json = await res.json();
            expect(typeof json.message).toBe('string');
            expect(json.message.trim().length, '기본 문구').toBeGreaterThan(0);
        });
    }

    test('PATCH /api/studies/[studyId]: 백엔드 400의 상태와 message를 그대로', async ({ request }) => {
        const message = '현재 참여 인원(3명)보다 적은 인원수로 설정할 수 없습니다.';
        await resetFakes({ ...session, errors: { 'PATCH /studies/s1': nest(400, message) } });
        const res = await request.fetch('/api/studies/s1', { method: 'PATCH', data: { maxMemberCount: 2 }, headers: cookie });
        expect(res.status()).toBe(400);
        expect((await res.json()).message).toBe(message);
    });

    test('DELETE /api/studies/[studyId]: 실패 응답의 키는 message다(messgae 아님)', async ({ request }) => {
        await resetFakes({ ...session, errors: { 'DELETE /studies/s1': nest(403, '가짜 삭제 거부') } });
        const res = await request.fetch('/api/studies/s1', { method: 'DELETE', headers: cookie });
        expect(res.status()).toBe(403);
        const json = await res.json();
        expect(typeof json.message).toBe('string');
        expect(json).not.toHaveProperty('messgae');
    });

    test('DELETE /api/studies/[studyId]/members/me 나가기는 그대로(nextHostId 전달)', async ({ request }) => {
        await resetFakes(session);
        const res = await request.fetch('/api/studies/s1/members/me', {
            method: 'DELETE',
            data: { nextHostId: 'u2' },
            headers: cookie,
        });
        expect(res.ok()).toBe(true);
        const calls = (await readFakes()).calls;
        expect(calls.map((c) => `${c.method} ${c.path}`)).toEqual(['DELETE /studies/s1/members/me']);
        expect(calls[0].body).toMatchObject({ nextHostId: 'u2' });
    });
});

// ─────────────────────────────────────────────────────────────
test.describe('24. 옛 StudyFormModal 정리', () => {
    test('src에 StudyFormModal 파일과 참조가 없다', () => {
        const srcDir = path.resolve(__dirname, '../../src');
        const files = fs.readdirSync(srcDir, { recursive: true, encoding: 'utf8' });
        expect(files.filter((f) => /StudyFormModal/.test(path.basename(f))), '파일').toEqual([]);
        const referencing = files.filter((f) => {
            const full = path.join(srcDir, f);
            if (!/\.(ts|tsx|js|jsx|mjs)$/.test(f) || !fs.statSync(full).isFile()) return false;
            return fs.readFileSync(full, 'utf8').includes('StudyFormModal');
        });
        expect(referencing, '참조').toEqual([]);
    });
});
