import type { BrowserContext } from '@playwright/test';

/**
 * 이슈 #223 초기 안내(둘러보기)의 본 기록. 기기(브라우저)의 localStorage에 값 "1"로 남는다.
 * 기록이 없는 홈에서는 안내가 자동으로 떠서 화면을 가리므로, 공통 픽스처(support/browser.ts)는
 * 테스트마다 이 기록을 미리 넣는다. 안내 자체를 시험하는 스펙만 `test.use({ guideSeen: false })`로 끈다.
 */
export const GUIDE_SEEN_KEY = 'deeps:guide-seen';
export const GUIDE_SEEN_VALUE = '1';

/** 문서마다 앱 스크립트보다 먼저 돈다. 이미 값이 있으면(테스트가 바꾼 값 포함) 건드리지 않는다. */
export function seedGuideSeenScript() {
    try {
        if (window.localStorage.getItem('deeps:guide-seen') === null) {
            window.localStorage.setItem('deeps:guide-seen', '1');
        }
    } catch {
        // 저장소를 못 쓰는 문서(about:blank 등)는 그냥 둔다.
    }
}

/** 공통 픽스처 밖에서 직접 만든 컨텍스트(browser.newContext)에 같은 기록을 넣는다. */
export async function seedGuideSeen(context: BrowserContext) {
    await context.addInitScript(seedGuideSeenScript);
}
