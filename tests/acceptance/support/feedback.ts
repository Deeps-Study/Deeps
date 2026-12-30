import type { Locator, Page } from '@playwright/test';
import { expect } from './browser';
import { uuid } from './comment-shape.mjs';
import * as X from './explore';
import type { FakeFeedback, FakeState } from './fakes';
import { studyPageResponses } from './home';

/** 이슈 #224 의견 보내기 창(feedback.spec.ts)과 관리자 의견함(admin-feedback.spec.ts)이 함께 쓰는 데이터와 도우미 */

export const HELP_NAV = '도움';
export const GUIDE_ITEM = '사용 안내';
export const SEND_ITEM = '의견 보내기';
export const INBOX_ITEM = '의견함';
export const MENU_OPEN = '메뉴 열기';
/** 의견함 주소. 이슈의 "주소 예"를 그대로 쓴다. 다른 주소로 정해지면 여기만 바꾼다 */
export const INBOX_PATH = '/admin/feedback';

export const WIDE = 1280;
export const NARROW = 390;

export const STUDY = {
    id: 'study-1',
    title: '의견 확인 스터디 (테스트)',
    status: 'IN_PROGRESS',
    startDate: '2020-01-01',
    endDate: '2099-12-31',
    currentMemberCount: 2,
    maxMemberCount: 4,
    tags: ['feedback'],
    hasPassword: false,
};
export const STUDY_PATH = `/study/${STUDY.id}`;

/** isAdmin을 주지 않으면 내 정보에 그 칸이 없다(옛 백엔드) */
export function feedbackFakes({ isAdmin, extra = {} }: { isAdmin?: unknown; extra?: Partial<FakeState> } = {}): Partial<FakeState> {
    return X.exploreFakes(X.BASE, {
        studies: [STUDY],
        user: { ...X.USER, ...(isAdmin === undefined ? {} : { isAdmin }) },
        myLearning: true,
        feedbackApi: true,
        ...extra,
        responses: { ...studyPageResponses(STUDY), ...(extra.responses ?? {}) },
    });
}

/** n이 작을수록 새 의견 */
export function opinion(n: number, o: Partial<FakeFeedback> = {}): FakeFeedback {
    return {
        id: uuid(22400 + n),
        kind: 'OTHER',
        content: `의견 ${n}번 (테스트)`,
        pagePath: '/explore',
        createdAt: new Date(Date.UTC(2026, 11, 30, 5, 5) - n * 60_000).toISOString(),
        checkedAt: null,
        author: { nickname: '민트 (테스트)' },
        ...o,
    };
}

// ─── 찾기 ──────────────────────────────────────────────────────
export const helpNav = (scope: Page | Locator) =>
    scope.getByRole('navigation', { name: HELP_NAV, exact: true }).filter({ visible: true });
export const sendItem = (scope: Page | Locator) => helpNav(scope).getByRole('button', { name: SEND_ITEM, exact: true });
export const inboxItem = (scope: Page | Locator) => helpNav(scope).getByRole('link', { name: INBOX_ITEM, exact: true });
export const menuButton = (page: Page) => page.getByRole('button', { name: MENU_OPEN, exact: true });
export const drawer = (page: Page) =>
    page.getByRole('dialog').filter({ has: page.getByRole('link', { name: '홈', exact: true }) }).filter({ visible: true });
/** 화면에 그려진 서랍. 다른 창이 떠서 접근성 트리에서 가려졌어도 찾는다("서랍이 닫혔다"를 볼 때 쓴다) */
export const paintedDrawer = (page: Page) =>
    page.locator('[role="dialog"]').filter({ has: page.locator('a[href="/"]') }).filter({ visible: true });
/** 넓은 폭 사이드바 접기·펼치기 */
export const sidebarToggle = (page: Page) =>
    page.locator('xpath=//button[@aria-expanded][not(ancestor::main)]').filter({ visible: true }).first();
export const sendDialog = (page: Page) => page.getByRole('dialog', { name: SEND_ITEM, exact: true });

export async function openDrawer(page: Page): Promise<Locator> {
    await X.waitHydrated(menuButton(page));
    await menuButton(page).click();
    await expect(drawer(page)).toBeVisible();
    return drawer(page);
}
export async function collapseSidebar(page: Page) {
    await X.waitHydrated(sidebarToggle(page));
    await sidebarToggle(page).click();
    await expect(sidebarToggle(page)).toHaveAttribute('aria-expanded', 'false');
}

/** 접힌 사이드바 항목 옆의 이름 말풍선이 그려지는지: 항목 오른쪽에 불투명한 글이 있다 */
export const bubbleShown = (item: Locator, name: string) =>
    item.evaluate((el, name) => {
        const right = el.getBoundingClientRect().right;
        const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
        for (let n = walker.nextNode(); n; n = walker.nextNode()) {
            if (n.textContent?.trim() !== name || !n.parentElement) continue;
            const range = document.createRange();
            range.selectNodeContents(n);
            const r = range.getBoundingClientRect();
            let opacity = 1;
            for (let e: Element | null = n.parentElement; e; e = e.parentElement) opacity *= Number(getComputedStyle(e).opacity);
            if (r.width > 4 && r.left >= right - 1 && opacity > 0.5 && getComputedStyle(n.parentElement).visibility === 'visible') return true;
        }
        return false;
    }, name);

export const expectToast = (page: Page, message: string) =>
    expect(page.getByRole('status').getByText(message, { exact: true }), `토스트 "${message}"`).toBeVisible({ timeout: 10_000 });

/** 창·화면을 열 준비: 가짜 상태는 부르는 쪽이 먼저 정한다 */
export async function visit(page: Page, path: string, width: number, height = 900) {
    await page.setViewportSize({ width, height });
    await X.signIn(page);
    return page.goto(path);
}
