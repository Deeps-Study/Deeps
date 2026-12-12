// 이슈 #172: 출제·수정 화면의 마감 날짜는 스터디 만들기 기간 선택과 같은 달력(src/app/(home)/components/Calendar)으로 고른다.
// 달력의 날짜 칸은 이름이 "YYYY년 M월 D일"인 버튼이고(앞뒤 달 미리보기 칸도 그 달 날짜 이름이라 겹치지 않는다),
// 달 이동은 "이전 달"·"다음 달" 버튼, 보이는 달은 "YYYY년 M월" 글이다.
//
// QA 해석(팀장 확인 필요):
// - 마감 날짜 칸은 스터디 기간 칸처럼 이름 "마감 날짜"(fieldset legend 또는 label)로 찾는다. fieldset이면 그 안의 첫 버튼·입력칸이다.
// - "고른 날짜가 입력칸에 보인다"는 칸의 value 또는 글에 그 날짜가 "2030. 03. 01"·"2030-03-01"·"2030년 3월 1일" 꼴로 있는 것이다.
import type { Locator, Page } from '@playwright/test';
import { expect } from '@playwright/test';
import { dateRe } from './study';

/** 마감 날짜 칸(달력을 여는 버튼 또는 입력칸) */
export const deadlineField = (page: Page) =>
    page
        .getByRole('group', { name: /^\s*마감 날짜/ })
        .locator('button, input')
        .or(page.getByLabel(/^\s*마감 날짜\s*\*?\s*$/))
        .first();

/** 칸에 보이는 값(value + 글) */
export const deadlineText = (page: Page) =>
    deadlineField(page).evaluate((el) => `${(el as HTMLInputElement).value ?? ''} ${el.textContent ?? ''}`.trim());

const dayName = (iso: string) => {
    const [y, m, d] = iso.split('-').map(Number);
    return `${y}년 ${m}월 ${d}일`;
};

/** 달력의 날짜 칸(그 날짜 이름의 보이는 버튼) */
export const dayCell = (page: Page, iso: string) =>
    page.getByRole('button', { name: dayName(iso), exact: true }).filter({ visible: true }).first();

export const nextMonth = (page: Page) => page.getByRole('button', { name: '다음 달', exact: true }).filter({ visible: true });
export const prevMonth = (page: Page) => page.getByRole('button', { name: '이전 달', exact: true }).filter({ visible: true });
const monthLabel = (page: Page) => page.getByText(/^\s*\d{4}년\s*\d{1,2}월\s*$/).filter({ visible: true }).first();

/** 달력이 열려 있는지 */
export const calendarOpen = async (page: Page) => (await nextMonth(page).count()) > 0;

/** 마감 날짜 칸을 눌러 달력을 연다(앱 준비 전 클릭이 사라지면 다시 누른다). */
export async function openDeadlineCalendar(page: Page) {
    await expect(async () => {
        if (!(await calendarOpen(page))) await deadlineField(page).click({ timeout: 3_000 });
        await expect(nextMonth(page)).toBeVisible({ timeout: 2_000 });
    }).toPass({ timeout: 20_000, intervals: [300, 1_000, 2_000] });
}

/** 열린 달력을 iso가 든 달로 옮긴다(이동 버튼이 꺼져 있으면 멈춘다). */
export async function showMonth(page: Page, iso: string) {
    const [y, m] = iso.split('-').map(Number);
    const want = y * 12 + m;
    for (let i = 0; i < 24; i += 1) {
        const label = (await monthLabel(page).textContent()) ?? '';
        const [, ly, lm] = label.match(/(\d{4})년\s*(\d{1,2})월/) ?? [];
        const shown = Number(ly) * 12 + Number(lm);
        if (shown === want) return;
        const button = shown < want ? nextMonth(page) : prevMonth(page);
        if (await button.isDisabled()) return;
        await button.click();
        await expect(monthLabel(page)).not.toHaveText(label);
    }
}

/** 달력에서 날짜를 고른다. 고른 뒤 칸에 그 날짜가 보이는지 확인한다. */
export async function pickDeadline(page: Page, iso: string) {
    await openDeadlineCalendar(page);
    await showMonth(page, iso);
    await expect(dayCell(page, iso), `${iso} 칸`).toBeEnabled();
    await dayCell(page, iso).click();
    await expect.poll(() => deadlineText(page), { message: `칸에 ${iso}` }).toMatch(dateRe(iso));
}

/** 그 날짜를 고를 수 없는지(칸이 꺼져 있거나 그 달로 갈 수 없어 칸이 없다) */
export async function isDayBlocked(page: Page, iso: string) {
    await openDeadlineCalendar(page);
    await showMonth(page, iso);
    const cell: Locator = dayCell(page, iso);
    if ((await cell.count()) === 0) return true;
    return cell.isDisabled();
}
