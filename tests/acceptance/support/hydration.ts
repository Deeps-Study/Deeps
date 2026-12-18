import type { Locator, Page } from '@playwright/test';
import { expect } from './browser';

/**
 * onClick(router.push)으로 이동하는 요소를, 주소가 바뀔 때까지 다시 누른다.
 *
 * 서버가 그린 HTML에는 카드·버튼이 먼저 보이지만, 앱이 클릭을 처리할 준비가 되기 전에 누르면
 * 그 클릭은 사라진다(요청도 이동도 없음). CI(GitHub Actions)와 로컬 CPU 6배 제한에서 재현했다.
 * 요소에 React 속성이 붙고 networkidle이 된 뒤의 첫 클릭도 사라질 수 있어 단일 신호로 기다릴 수 없다.
 * 사람이 반응이 없으면 다시 누르는 것과 같게 재시도한다. 클릭이 사라지는 것 자체는 기존 동작이며,
 * 카드를 링크로 바꾸는 3단계에서 다룬다(팀장 2026-11-30).
 * 링크(<a href>)는 하이드레이션 전에도 동작하므로 쓰지 않는다.
 */
export async function clickUntilUrl(page: Page, locator: Locator, url: string, timeout = 20_000) {
    await expect(async () => {
        // 이전 시도의 클릭이 늦게 처리돼 이미 이동했으면 더 누르지 않는다.
        if (page.url() !== url) {
            await locator.click({ timeout: 3_000 }).catch(() => undefined);
        }
        await expect(page).toHaveURL(url, { timeout: 3_000 });
    }).toPass({ timeout, intervals: [500, 1_000, 2_000] });
}
