import type { Locator, Page } from '@playwright/test';
import { expect } from './browser';

/**
 * 이슈 #158 2단계 홈 화면의 요소(문구는 완료 조건 그대로).
 * 다른 테스트 파일(e2e·routes·layout-nav·login-redirect)도 이 도우미로 새 홈을 찾는다.
 */
export const HOME_TITLE = '오늘도 깊이 공부해볼까요?';
export const ENDED_DESCRIPTION = '지난 학습 기록은 계속 확인할 수 있어요.';
export const TITLE_PLACEHOLDER = '예: 프론트엔드 딥다이브';
export const PERIOD_HINT = '달력에서 시작일과 종료일을 선택해주세요.';
export const LIMIT_MESSAGE = /스터디는 최대 3개까지만 참여 및 생성할 수 있습니다/;

/** 만들기 모달의 달력을 고정하는 브라우저 시계. 2030-03-15(금)이고, 3월 달력에서 14일까지가 지난 날짜다. */
export const CALENDAR_TODAY = new Date('2030-03-15T10:00:00+09:00');

export const homeHeading = (page: Page) => page.getByRole('heading', { name: HOME_TITLE, level: 1 });

export async function expectHomeHeading(page: Page) {
    await expect(homeHeading(page)).toBeVisible();
}

const escape = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** 카드 제목(h3). 배지가 제목 안에 들어가도 찾도록 앞부분으로 맞춘다. */
export const cardHeading = (page: Page, title: string) =>
    page.getByRole('heading', { level: 3, name: new RegExp(`^${escape(title)}`) });

/**
 * 카드 전체. 제목에서 위로 올라가며 인원 표시("현재/최대")의 "/"가 처음 들어오는 조상이다.
 * 카드 태그(article·li 등)를 정하지 않으려고 이렇게 찾는다. 가짜 제목·태그에는 "/"가 없다.
 */
export const card = (page: Page, title: string) =>
    cardHeading(page, title).locator("xpath=ancestor::*[contains(normalize-space(.), '/')][1]");

/** 카드 우측 상단의 화살표(글자 없는 링크·버튼) */
export const cardArrow = (page: Page, title: string) =>
    card(page, title)
        .locator('a, button, [role="button"], [role="link"]')
        .filter({ visible: true })
        .filter({ hasNotText: /\S/ });

/** 본문 상단의 "스터디 만들기" 버튼(모달 안의 같은 이름 버튼은 뺀다) */
export const createButton = (page: Page) =>
    page
        .getByRole('button', { name: '스터디 만들기', exact: true })
        .filter({ visible: true })
        .and(page.locator(':not([role="dialog"] *):not(dialog *)'))
        .first();

export const dialogWithHeading = (page: Page, name: string | RegExp) =>
    page.getByRole('dialog').filter({ has: page.getByRole('heading', { name }) });

export const createDialog = (page: Page) => dialogWithHeading(page, '스터디 만들기');

/** 누른 뒤 대상이 보일 때까지 다시 누른다(앱 준비 전 클릭이 사라지는 경우, support/hydration.ts 참고). */
export async function clickUntilVisible(trigger: Locator, target: Locator, timeout = 20_000) {
    await expect(async () => {
        if (!(await target.isVisible())) {
            await trigger.click({ timeout: 3_000 }).catch(() => undefined);
        }
        await expect(target).toBeVisible({ timeout: 3_000 });
    }).toPass({ timeout, intervals: [500, 1_000, 2_000] });
}

export async function openCreateDialog(page: Page): Promise<Locator> {
    const dialog = createDialog(page);
    await clickUntilVisible(createButton(page), dialog);
    return dialog;
}

/**
 * 기간 입력 칸. 이름 "스터디 기간"(fieldset legend 또는 label)으로 찾는다.
 * fieldset이면 그 안의 첫 입력칸·버튼이 기간 칸이다(달력은 그 뒤에 열린다).
 */
export const periodField = (dialog: Locator) =>
    dialog
        .getByRole('group', { name: /스터디 기간/ })
        .locator('input, button')
        .or(dialog.getByLabel(/스터디 기간/))
        .first();

/**
 * 달력에 보이는 달의 날짜 버튼. 이름이 "16" 또는 "2030년 3월 16일"처럼 날짜를 담는다. 달력이 모달 밖(포털)에 있어도 찾는다.
 * 달력은 앞뒤 달 미리보기 칸(같은 숫자)도 그린다. 앞 칸은 지난달 23일 이후, 뒤 칸은 다음 달 1~6일뿐이라,
 * 숫자가 겹치면 15일 이후는 마지막(앞 칸이 먼저 나옴), 14일 이전은 첫 번째(뒤 칸이 나중에 나옴)가 보이는 달의 칸이다.
 */
export const dayButton = (page: Page, day: number) => {
    const matches = page
        .getByRole('button', { name: new RegExp(`^(${day}|.*\\D${day}일.*)$`) })
        .filter({ visible: true });
    return day >= 15 ? matches.last() : matches.first();
};

/** 기간 칸에 보이는 값(입력칸 value + 글자) */
export const fieldText = (field: Locator) =>
    field.evaluate((el) => `${(el as HTMLInputElement).value ?? ''} ${el.textContent ?? ''}`.trim());

/** 기간 칸을 눌러 달력을 열고 시작일·종료일(CALENDAR_TODAY 달의 날짜)을 누른다. */
export async function pickRange(page: Page, dialog: Locator, start: number, end: number) {
    await periodField(dialog).click();
    await dayButton(page, start).click();
    await dayButton(page, end).click();
}

export const titleInput = (dialog: Locator) => dialog.getByPlaceholder(TITLE_PLACEHOLDER);
/** 만들기 모달의 설명 칸(#168): 이름에 "설명"이 든 입력칸(textarea·input) */
export const descriptionInput = (dialog: Locator) => dialog.getByRole('textbox', { name: /설명/ });
/** fillCreateForm이 설명을 따로 받지 않으면 넣는 값(#168부터 설명은 필수) */
export const DEFAULT_DESCRIPTION = '가짜 스터디 설명입니다';
export const membersInput = (dialog: Locator) => dialog.getByLabel(/최대 인원/);
export const passwordInput = (dialog: Locator) => dialog.getByLabel(/비밀번호/);
export const tagInput = (dialog: Locator) =>
    dialog
        .getByRole('textbox', { name: /검색 태그/ })
        .or(dialog.getByPlaceholder(/태그/))
        .first();
export const submitButton = (dialog: Locator) =>
    dialog.getByRole('button', { name: '스터디 만들기', exact: true });

/** 키보드로 숫자 칸의 값을 지우고 새로 친다. */
export async function typeNumber(page: Page, input: Locator, value: string) {
    await input.click();
    await page.keyboard.press('End');
    for (let i = 0; i < 4; i++) await page.keyboard.press('Backspace');
    await page.keyboard.type(value);
}

export interface CreateInput {
    title: string;
    start: number;
    end: number;
    tags: string[];
    members?: string;
    password?: string;
    /** 설명(#168 필수). 없으면 DEFAULT_DESCRIPTION, null이면 칸을 건드리지 않는다. */
    description?: string | null;
}

/** 만들기 모달의 칸을 채운다(제출은 하지 않는다). 브라우저 시계는 CALENDAR_TODAY여야 한다. */
export async function fillCreateForm(page: Page, dialog: Locator, input: CreateInput) {
    await titleInput(dialog).fill(input.title);
    if (input.description !== null) await descriptionInput(dialog).fill(input.description ?? DEFAULT_DESCRIPTION);
    await pickRange(page, dialog, input.start, input.end);
    if (input.members !== undefined) await typeNumber(page, membersInput(dialog), input.members);
    if (input.password !== undefined) await passwordInput(dialog).fill(input.password);
    for (const tag of input.tags) {
        await tagInput(dialog).fill(tag);
        await tagInput(dialog).press('Enter');
        // 칩은 "# 태그"(# 뒤 한 칸, PM 결정 2026-12-01)
        await expect(dialog.getByText(`# ${tag}`, { exact: true }).first()).toBeVisible();
    }
}

/** 스터디 페이지가 열리도록 가짜 GET 응답을 만든다. */
export function studyPageResponses(study: { id: string } & Record<string, unknown>, isHost = false) {
    return {
        [`/studies/${study.id}`]: { ...study, isHost },
        [`/studies/${study.id}/members`]: [
            {
                id: 'user-1',
                nickname: 'tester',
                profileImageUrl: '',
                isHost,
                totalLikesReceived: 0,
                activityLogs: [],
            },
        ],
        [`/studies/${study.id}/deeps`]: [],
    };
}
