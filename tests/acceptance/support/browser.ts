import { test as base } from '@playwright/test';
import { BACKEND_URL, BROWSER_URL } from './env';
import { seedGuideSeen } from './guide';

const allowedOrigins = [BACKEND_URL, BROWSER_URL];

/**
 * 외부 요청을 막고, 막은 주소를 기록하는 브라우저 테스트.
 * #223: 홈의 초기 안내가 자동으로 떠서 다른 테스트를 가리지 않게, 기본으로 본 기록(support/guide.ts)을 넣는다.
 * 안내를 시험하는 스펙은 `test.use({ guideSeen: false })`.
 */
export const test = base.extend<{ blockedUrls: string[]; guideSeen: boolean; guideSeenSeed: void }>({
    guideSeen: [true, { option: true }],
    guideSeenSeed: [
        async ({ context, guideSeen }, use) => {
            if (guideSeen) await seedGuideSeen(context);
            await use();
        },
        { auto: true },
    ],
    blockedUrls: [
        async ({ context }, use) => {
            const blocked: string[] = [];
            await context.route(
                (url) => !allowedOrigins.includes(url.origin),
                (route) => {
                    blocked.push(route.request().url());
                    return route.abort('blockedbyclient');
                },
            );
            await use(blocked);
        },
        { auto: true },
    ],
});

export { expect } from '@playwright/test';
