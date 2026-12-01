import type { Page } from '@playwright/test';
import { test, expect } from './support/browser';
import { BACKEND_URL, BROWSER_URL } from './support/env';
import { readFakes, resetFakes, type FakeState } from './support/fakes';
import { onboarding } from './support/onboarding';
import {
    CALENDAR_TODAY,
    HOME_TITLE,
    fillCreateForm,
    openCreateDialog,
    studyPageResponses,
    submitButton,
} from './support/home';

const study = {
    id: 'study-1',
    title: '가짜 알고리즘 스터디',
    status: 'IN_PROGRESS',
    startDate: '2030-01-01',
    endDate: '2030-12-31',
    currentMemberCount: 2,
    maxMemberCount: 4,
    tags: ['fake'],
    hasPassword: false,
};

const login: Partial<FakeState> = {
    codes: {
        'code-existing': {
            accessToken: 'access-e2e',
            refreshToken: 'refresh-e2e',
            nickname: 'tester',
            isNewUser: false,
        },
        'code-new': {
            accessToken: 'access-e2e',
            refreshToken: 'refresh-e2e',
            nickname: null,
            isNewUser: true,
        },
    },
    accessTokens: ['access-e2e'],
    studies: [study],
    user: {
        id: 'user-1',
        nickname: 'tester',
        image: null,
        accounts: [{ provider: 'google', email: 'tester@example.com' }],
        attendance: [],
    },
};

// 이슈 #158 2단계: 홈 타이틀이 바뀜
const heading = HOME_TITLE;

async function logIn(page: Page) {
    await page.goto('/auth/callback?code=code-existing');
    await expect(page).toHaveURL(`${BROWSER_URL}/`);
    await expect(page.getByRole('heading', { name: heading })).toBeVisible();
}

test.beforeEach(async () => {
    await resetFakes(login);
});

for (const path of ['/', '/home']) {
    test(`비로그인으로 ${path}에 가면 /login으로 이동한다`, async ({ page }) => {
        await page.goto(path);
        await expect(page).toHaveURL(`${BROWSER_URL}/login`);
        expect((await readFakes()).calls).toEqual([]);
    });
}

test('로그인 버튼이 백엔드 OAuth를 시작한다', async ({ page }) => {
    await page.goto('/login');
    await page.getByRole('button', { name: 'Google로 계속하기', exact: true }).click();
    await expect(
        page.getByRole('heading', { name: 'fake oauth start' }),
    ).toBeVisible();
    const url = new URL(page.url());
    expect(url.origin + url.pathname).toBe(`${BACKEND_URL}/auth/google`);
    const { calls } = await readFakes();
    expect(calls.map((c) => `${c.method} ${c.path}`)).toEqual([
        'GET /auth/google',
    ]);
});

test('콜백 성공(기존 사용자): /에 스터디가 보인다', async ({ page }) => {
    await logIn(page);
    await expect(page.getByText(study.title)).toBeVisible();
    const { calls } = await readFakes();
    expect(calls[0]).toMatchObject({
        method: 'POST',
        path: '/auth/exchange',
        body: { code: 'code-existing' },
    });
    expect(
        calls.find((c) => c.path === '/studies/me')?.authorization,
    ).toBe('Bearer access-e2e');
});

test('콜백 성공(신규 사용자): /onboarding으로 이동한다', async ({ page }) => {
    await page.goto('/auth/callback?code=code-new');
    await expect(page).toHaveURL(`${BROWSER_URL}/onboarding`);
    await expect(onboarding.input(page)).toBeVisible();
});

for (const [name, query] of [
    ['백엔드가 거부', '?code=code-rejected'],
    ['code 없음', ''],
]) {
    test(`콜백 실패(${name}): 로그인 실패 문구가 보인다`, async ({ page }) => {
        await page.goto(`/auth/callback${query}`);
        await expect(page).toHaveURL(/\/login\?/);
        await expect(
            page.getByText('로그인에 실패했어요. 다시 시도해 주세요.'),
        ).toBeVisible();
        const cookies = await page.context().cookies();
        expect(cookies.map((c) => c.name)).not.toContain('refresh_token');
    });
}

// 이슈 #158 2단계: 만들기 모달이 새 모양이고, 만들면 그 스터디 페이지로 간다.
test('스터디를 만들면 그 스터디 페이지로 가고 /에 나타난다', async ({ page }) => {
    const createdId = 'created-2';
    await resetFakes({
        ...login,
        responses: studyPageResponses({ ...study, id: createdId, title: '새로 만든 가짜 스터디' }),
    });
    await page.clock.setFixedTime(CALENDAR_TODAY);
    await logIn(page);
    await expect(page.getByText(study.title)).toBeVisible();

    const dialog = await openCreateDialog(page);
    await fillCreateForm(page, dialog, {
        title: '새로 만든 가짜 스터디',
        start: 16,
        end: 22,
        members: '4',
        tags: ['faketag'],
    });
    await submitButton(dialog).click();
    await expect(page).toHaveURL(`${BROWSER_URL}/study/${createdId}`);

    const { calls } = await readFakes();
    const created = calls.filter((c) => c.method === 'POST' && c.path === '/studies');
    expect(created).toHaveLength(1);
    expect(created[0].authorization).toBe('Bearer access-e2e');
    expect(created[0].body).toMatchObject({
        title: '새로 만든 가짜 스터디',
        startDate: expect.stringMatching(/^2030-03-16/),
        endDate: expect.stringMatching(/^2030-03-22/),
        maxMemberCount: 4,
        tags: ['faketag'],
    });

    await page.goto('/');
    await expect(page.getByText('새로 만든 가짜 스터디')).toBeVisible();
    await expect(page.getByText(study.title)).toBeVisible();
});

test('로그아웃하면 /에 갈 수 없다', async ({ page }) => {
    await logIn(page);
    await page.goto('/mypage');
    await page.getByRole('button', { name: '로그아웃' }).click();
    await expect(page).toHaveURL(`${BROWSER_URL}/login`);

    for (const path of ['/', '/home']) {
        await page.goto(path);
        await expect(page).toHaveURL(`${BROWSER_URL}/login`);
    }
    const { calls } = await readFakes();
    expect(calls.filter((c) => c.path === '/auth/logout')).toHaveLength(1);
});
