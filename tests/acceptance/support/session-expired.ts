import { expect, type Locator, type Page } from '@playwright/test';

/**
 * 모달(Dialog)이 열린 채 401이 왔을 때의 세션 만료 안내(이슈 #190):
 * role="alertdialog"에 이름(제목)·설명(안내 글), 열린 모달보다 위에 보이고 "확인"에 포커스가 머물며, 누르면 /login으로 간다.
 * opened: 열려 있던 모달(없으면 생략). 안내가 뜬 뒤 닫혔어도 되고 남아 있어도 된다(남아 있으면 그 버튼이 안내에 덮여 있어야 한다).
 */
export async function expectSessionExpiredOnTop(page: Page, opened?: Locator) {
    const alert = page.getByRole('alertdialog', { name: '로그인 세션이 만료되었어요', exact: true });
    await expect(alert).toBeVisible({ timeout: 10_000 });
    await expect(alert).toHaveCount(1);
    await expect(alert).toHaveAccessibleDescription('다시 로그인해 주세요.');
    await expect(alert).toHaveAttribute('aria-modal', 'true');

    const confirm = alert.getByRole('button', { name: '확인', exact: true });
    await expect(confirm, '"확인" 포커스').toBeFocused();
    // 늦게 돌아오는 포커스(모달이 닫히며 연 버튼으로)가 빼앗지 않는다
    await page.waitForTimeout(500);
    await expect(alert, '안내가 다른 안내로 바뀌지 않음(0.5초 뒤)').toBeVisible({ timeout: 100 });
    await expect(confirm, '"확인" 포커스(0.5초 뒤)').toBeFocused({ timeout: 100 });
    for (const key of ['Tab', 'Shift+Tab', 'Tab']) {
        await page.keyboard.press(key);
        await expect(confirm, `${key} 뒤에도 "확인"`).toBeFocused({ timeout: 1_000 });
    }

    /** 그 요소의 가운데에서 맨 위에 있는 요소가 그 요소 안인지 */
    const reachable = (locator: Locator) =>
        locator.evaluate((el) => {
            const r = el.getBoundingClientRect();
            const top = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2);
            return Boolean(top && el.contains(top));
        });
    expect(await reachable(alert), '안내가 맨 위').toBe(true);
    expect(await reachable(confirm), '"확인"이 맨 위').toBe(true);
    for (const button of (await opened?.getByRole('button').all()) ?? []) {
        expect(await reachable(button), '열려 있던 모달의 버튼은 안내에 덮임').toBe(false);
    }

    await confirm.click();
    await expect(page).toHaveURL(/\/login(\?.*)?$/, { timeout: 10_000 });
}
