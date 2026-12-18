// 이슈 #158 1단계: 문제 화면 주소 이동 · 404 인수 테스트
//
// 근거: 이슈 #158 "1단계" 완료 조건과 공통 완료 조건, docs/decisions.md.
// "기존"은 develop의 옛 화면(/deepsCreator, /deepsDetail) 동작이다.
//
// QA가 정한 값(팀장 확인 필요):
// - 화면 구분: 문제 화면은 문제 제목이 h1, 출제 화면은 h1 "문제 출제하기"와 빈 "문제 제목" 입력칸,
//   수정 화면은 h1 "문제 수정하기"와 기존 제목이 채워진 "문제 제목" 입력칸(5단계에서 바뀜, docs/stage5-frontend.md).
// - 출제 후 이동: 5단계부터 그 스터디 페이지(/study/{s})로 replace 이동한다(1단계는 새 문제 화면이었다).
// - 5단계 출제·수정 화면 자체의 완료 조건은 quiz-form.spec.ts가 본다.
// - "옛 주소를 거치지 않는다"는 /deepsCreator·/deepsDetail로 시작하는 요청·이동이 하나도 없는 것으로 본다.
// - 옛 주소 이동은 서버 응답(3xx, Location)과 브라우저 최종 주소 둘 다 본다. 쿼리는 순서·값·중복까지 같아야 한다.
// - "홈으로 돌아가기"는 버튼 또는 링크(접근 가능한 이름이 정확히 "홈으로 돌아가기")면 된다.
// - 404의 "의미 토큰 사용"은 404 화면에 보이는 글자·배경·테두리 색이 모두 토큰 값이고(html·body 배경 제외),
//   "홈으로 돌아가기"의 배경 또는 글자가 primary 계열이며, class에 main-* 이 없는 것으로 본다.
// - 수정 화면으로 바꿀 때 이미 답변이 생겼으면(화면을 연 뒤의 변화) 기존처럼 수정 폼이 열리지 않는다.
// - 이슈 #158 6단계(docs/stage6-frontend.md): 문제 화면 이름이 바뀐다. 수정 버튼 "문제 수정하기"(답변 있으면 꺼진
//   "풀이자가 있어 수정 불가"), 해설 "공식 해설"(출제자는 "등록한 해설"), 마감 후 "멤버 답변", 풀이자 편집기 h2 "답변 작성",
//   뒤로 가기는 "이전 화면" 버튼. 6단계 화면 자체의 완료 조건은 quiz-page.spec.ts가 본다.
// - 새 의존성 없음은 design-tokens.spec.ts "9. 새 의존성이 없다"가 본다.
import type { Locator, Page } from '@playwright/test';
import { test, expect } from './support/browser';
import { APP_URL, BROWSER_URL } from './support/env';
import { readFakes, resetFakes, type FakeState } from './support/fakes';
import { clickUntilUrl } from './support/hydration';
import { deadlineField, pickDeadline } from './support/deadline';

const S = 'study-1';
const Q = 'deeps-1';
const QUIZ = `/study/${S}/quiz/${Q}`;
const CREATE = `/study/${S}/create-quiz`;

const study = {
    id: S,
    title: '가짜 알고리즘 스터디',
    status: 'IN_PROGRESS',
    startDate: '2020-01-01',
    endDate: '2099-12-31',
    currentMemberCount: 2,
    maxMemberCount: 4,
    tags: ['fake'],
    hasPassword: false,
};

const HOUR = 60 * 60 * 1000;

interface QuizOptions {
    mine?: boolean;
    expired?: boolean;
    hasAnswers?: boolean;
    /** 지금부터 마감까지(ms). expired보다 우선 */
    expiresIn?: number;
    title?: string;
    id?: string;
}

/** 문제 응답(가짜). 시간은 테스트 실행 시각 기준이라 브라우저 시계와 같다. */
function quiz({ mine = false, expired = false, hasAnswers = false, expiresIn, title, id = Q }: QuizOptions = {}) {
    const now = Date.now();
    const expiredAt = now + (expiresIn ?? (expired ? -HOUR : 2 * HOUR));
    return {
        id,
        title: title ?? '가짜 문제: 이진 탐색을 설명하세요',
        description: '<p>가짜 문제 본문</p>',
        durationSeconds: 3 * 60 * 60,
        createdAt: new Date(expiredAt - 3 * HOUR).toISOString(),
        expiredAt: new Date(expiredAt).toISOString(),
        hint: '가짜 힌트',
        myAnswerStatus: 'NOT_SUBMITTED',
        isCreatedByMe: mine,
        hasAnswers,
        creator: { nickname: mine ? 'tester' : '가짜출제자' },
        explanation: '<p>가짜 해설 본문</p>',
    };
}

const otherAnswers = [
    {
        answerId: 'answer-1',
        author: { nickname: '다른멤버', image: '' },
        content: '<p>다른 멤버의 가짜 답변</p>',
        recommendCount: 0,
        recommended: false,
    },
];

function listItem(q: ReturnType<typeof quiz>) {
    return {
        id: q.id,
        title: q.title,
        creator: q.creator,
        createdAt: q.createdAt,
        expiredAt: q.expiredAt,
        isSubmitted: false,
        isCreator: q.isCreatedByMe,
        submittedCount: 0,
    };
}

function fakes(q = quiz(), extra: Partial<FakeState> = {}): Partial<FakeState> {
    return {
        redis: { 'token:refresh-e2e': 'access-e2e' },
        accessTokens: ['access-e2e'],
        studies: [study],
        user: {
            id: 'user-1',
            nickname: 'tester',
            image: null,
            accounts: [{ provider: 'google', email: 'tester@example.com' }],
            attendance: [],
        },
        responses: {
            [`/studies/${S}`]: { ...study, isHost: false },
            [`/studies/${S}/preview`]: study,
            [`/studies/${S}/members`]: [
                {
                    id: 'user-1',
                    nickname: 'tester',
                    profileImageUrl: '',
                    isHost: false,
                    totalLikesReceived: 0,
                    activityLogs: [],
                },
            ],
            [`/studies/${S}/deeps`]: [listItem(q)],
            [`/studies/${S}/deeps/${q.id}`]: q,
            [`/studies/${S}/deeps/${q.id}/answers`]: otherAnswers,
        },
        failures: { [`/studies/${S}/deeps/${q.id}/answers/me`]: 404 },
        ...extra,
    };
}

const signIn = (page: Page) =>
    page.context().addCookies([{ name: 'refresh_token', value: 'refresh-e2e', url: BROWSER_URL }]);

const OLD = /^\/(deepsCreator|deepsDetail)(\/|$)/i;

/** 옛 주소(/deepsCreator, /deepsDetail)로 가는 요청·이동을 기록한다. */
function watchOld(page: Page) {
    const seen: string[] = [];
    const check = (url: string) => {
        const u = new URL(url);
        if (u.origin === BROWSER_URL && OLD.test(u.pathname)) seen.push(url);
    };
    page.on('request', (r) => check(r.url()));
    page.on('framenavigated', (f) => {
        if (f === page.mainFrame()) check(f.url());
    });
    return seen;
}

// 이슈 #158 5단계: 제목 입력은 라벨 "문제 제목"(필수 * 는 aria-hidden)
const titleInput = (page: Page) => page.getByLabel(/^\s*문제 제목\s*\*?\s*$/);
const backControl = (page: Page, name: string) =>
    page
        .getByRole('button', { name, exact: true })
        .or(page.getByRole('link', { name, exact: true }))
        .filter({ visible: true })
        .first();
const editButton = (page: Page) => page.getByRole('button', { name: '문제 수정하기', exact: true });
/** 6단계: 답변이 있으면 수정 버튼이 꺼지고 이름이 바뀐다 */
const lockedEditButton = (page: Page) => page.getByRole('button', { name: '풀이자가 있어 수정 불가', exact: true });
const exitButton = (page: Page) => page.getByRole('button', { name: '스터디 나가기' });

async function expectQuizScreen(page: Page, title = quiz().title) {
    await expect(page.getByRole('heading', { name: title, level: 1 })).toBeVisible();
    // 6단계: 문제 본문과 aside, 이전 화면 버튼
    await expect(page.getByText('가짜 문제 본문')).toBeVisible();
    await expect(page.locator('aside').filter({ visible: true }).filter({ has: page.getByRole('heading', { level: 2 }) }).first()).toBeVisible();
    await expect(backControl(page, '이전 화면')).toBeVisible();
    await expect(titleInput(page)).toHaveCount(0);
}

async function expectCreateScreen(page: Page) {
    await expect(page.getByRole('heading', { name: '문제 출제하기', level: 1 })).toBeVisible();
    await expect(titleInput(page)).toBeVisible();
    await expect(titleInput(page)).toHaveValue('');
    // 이슈 #172: 마감 날짜는 달력으로 고른다(date 입력 없음).
    await expect(deadlineField(page)).toBeVisible();
    await expect(page.locator('input[type="date"]')).toHaveCount(0);
    await expect(page.getByPlaceholder('풀이의 방향을 알려주세요.')).toBeVisible();
    await expect(page.getByRole('button', { name: '문제 출제하기', exact: true })).toBeVisible();
    await expect(page.getByRole('button', { name: '취소', exact: true })).toHaveCount(0);
    await expect(page.getByRole('button', { name: '1 시간', exact: true })).toHaveCount(0);
}

async function expectEditScreen(page: Page, title = quiz().title) {
    await expect(page.getByRole('heading', { name: '문제 수정하기', level: 1 })).toBeVisible();
    await expect(titleInput(page)).toBeVisible();
    await expect(titleInput(page)).toHaveValue(title);
    await expect(page.getByRole('button', { name: '수정 내용 저장하기', exact: true })).toBeVisible();
    await expect(backControl(page, '문제로 돌아가기')).toBeVisible();
    await expect(page.getByRole('button', { name: '취소', exact: true })).toHaveCount(0);
}

test.beforeEach(async () => {
    await resetFakes(fakes());
});

// ─────────────────────────────────────────────────────────────
test.describe('1. /study/{s}/create-quiz에서 출제 화면이 열린다(내용은 기존과 같다)', () => {
    test('출제 화면 구성', async ({ page }) => {
        await signIn(page);
        const res = await page.goto(CREATE);
        expect(res?.status()).toBe(200);
        await expect(page).toHaveURL(`${BROWSER_URL}${CREATE}`);
        await expectCreateScreen(page);
        await expect(backControl(page, '이전 화면')).toBeVisible();
        await expect(page.locator('[contenteditable="true"]')).toHaveCount(2);
        await expect(page.getByRole('button', { name: '문제 출제하기', exact: true })).toBeDisabled();
    });
    // 이슈 #158 5단계: 출제 화면은 새 디자인이라 design-tokens.spec.ts 5절("딥스 생성")은 "새 포커스 표시 없음"으로 본다.
});

// ─────────────────────────────────────────────────────────────
test.describe('2. /study/{s}/quiz/{q}에서 문제 화면이 열린다(출제자·풀이자, 마감 전·후 분기)', () => {
    // 이슈 #158 6단계: 이름이 바뀌었다(docs/stage6-frontend.md). 분기는 그대로다.
    test('풀이자, 마감 전: 힌트 보기, 답변 작성 편집기. 해설·멤버 답변·문제 수정하기 없음', async ({ page }) => {
        await signIn(page);
        const res = await page.goto(QUIZ);
        expect(res?.status()).toBe(200);
        await expectQuizScreen(page);
        await expect(page.getByRole('button', { name: '힌트 보기', exact: true })).toBeVisible();
        await expect(page.getByRole('heading', { name: '답변 작성', level: 2 })).toBeVisible();
        await expect(page.locator('[contenteditable="true"]')).toHaveCount(1);
        await expect(page.getByText('공식 해설')).toHaveCount(0);
        await expect(page.getByRole('heading', { name: '멤버 답변' })).toHaveCount(0);
        await expect(page.getByText('가짜 해설 본문')).toHaveCount(0);
        await expect(editButton(page)).toHaveCount(0);
        await expect(lockedEditButton(page)).toHaveCount(0);
    });

    test('풀이자, 마감 후: 공식 해설과 멤버 답변이 보이고 편집기는 없다', async ({ page }) => {
        await resetFakes(fakes(quiz({ expired: true })));
        await signIn(page);
        await page.goto(QUIZ);
        await expectQuizScreen(page);
        await expect(page.getByText('공식 해설', { exact: true })).toBeVisible();
        await expect(page.getByText('가짜 해설 본문')).toBeVisible();
        await expect(page.getByRole('heading', { name: '멤버 답변', level: 2 })).toBeVisible();
        await expect(page.getByText('다른 멤버의 가짜 답변')).toBeVisible();
        await expect(page.getByRole('heading', { name: '내 답변', level: 2 })).toBeVisible();
        await expect(page.locator('[contenteditable="true"]')).toHaveCount(0);
        await expect(editButton(page)).toHaveCount(0);
        await expect(lockedEditButton(page)).toHaveCount(0);
    });

    test('출제자, 마감 전·답변 없음: 등록한 해설, 제출 현황, 켜진 문제 수정하기', async ({ page }) => {
        await resetFakes(fakes(quiz({ mine: true })));
        await signIn(page);
        await page.goto(QUIZ);
        await expectQuizScreen(page);
        await expect(page.getByText('등록한 해설', { exact: true })).toBeVisible();
        await expect(page.getByText('가짜 해설 본문')).toBeVisible();
        await expect(page.getByRole('heading', { name: '제출 현황' })).toBeVisible();
        await expect(page.getByRole('heading', { name: '답변 작성' })).toHaveCount(0);
        await expect(editButton(page)).toBeVisible();
        await expect(editButton(page)).toBeEnabled();
    });

    test('출제자, 마감 후: 수정 버튼 없음, 멤버 답변', async ({ page }) => {
        await resetFakes(fakes(quiz({ mine: true, expired: true })));
        await signIn(page);
        await page.goto(QUIZ);
        await expectQuizScreen(page);
        await expect(page.getByText('등록한 해설', { exact: true })).toBeVisible();
        await expect(page.getByRole('heading', { name: '멤버 답변', level: 2 })).toBeVisible();
        await expect(page.getByText('다른 멤버의 가짜 답변').first()).toBeVisible();
        await expect(editButton(page)).toHaveCount(0);
        await expect(lockedEditButton(page)).toHaveCount(0);
    });

    test('출제자, 마감 전·답변 있음: 수정 버튼이 꺼져 있다("풀이자가 있어 수정 불가")', async ({ page }) => {
        await resetFakes(fakes(quiz({ mine: true, hasAnswers: true })));
        await signIn(page);
        await page.goto(QUIZ);
        await expectQuizScreen(page);
        await expect(page.getByText('등록한 해설', { exact: true })).toBeVisible();
        await expect(editButton(page)).toHaveCount(0);
        await expect(lockedEditButton(page)).toBeVisible();
        await expect(lockedEditButton(page)).toBeDisabled();
    });

    test('출제자가 보는 중에 마감되면 새로고침 없이 문제 수정하기가 사라진다', async ({ page }) => {
        await resetFakes(fakes(quiz({ mine: true, expiresIn: 5_000 })));
        await signIn(page);
        await page.goto(QUIZ);
        await expectQuizScreen(page);
        await expect(editButton(page)).toBeVisible();
        await expect(editButton(page)).toHaveCount(0, { timeout: 15_000 });
    });
    // 이슈 #158 5단계: 문제 화면이 AppShell 안으로 들어가 design-tokens.spec.ts 5절("딥스 풀이")은 "새 포커스 표시 없음"으로 본다.
});

// ─────────────────────────────────────────────────────────────
// 이슈 #158 5단계: 취소 → "문제로 돌아가기", 확인 → "수정 내용 저장하기", 옛 머리 "딥스 수정하기" 없음
test.describe('3. 수정하기는 같은 주소에서 수정 화면으로 바뀌고, 저장·문제로 돌아가기를 하면 같은 주소의 문제 화면이다', () => {
    const mine = quiz({ mine: true });

    async function openEdit(page: Page, search = '') {
        await resetFakes(fakes(mine));
        await signIn(page);
        await page.goto(QUIZ + search);
        await expectQuizScreen(page);
        const before = page.url();
        await editButton(page).click();
        await expectEditScreen(page);
        expect(page.url(), '수정 화면으로 바뀌어도 주소는 그대로').toBe(before);
        return before;
    }

    test('수정 화면: 주소 그대로, 기존 값이 채워지고 스터디 나가기 없음', async ({ page }) => {
        const old = watchOld(page);
        await openEdit(page);
        await expect(exitButton(page)).toHaveCount(0);
        expect(old).toEqual([]);
    });

    test('문제로 돌아가기를 누르면 같은 주소의 문제 화면', async ({ page }) => {
        const old = watchOld(page);
        const url = await openEdit(page);
        await backControl(page, '문제로 돌아가기').click();
        await expectQuizScreen(page);
        expect(page.url()).toBe(url);
        await expect(editButton(page)).toBeVisible();
        expect(old).toEqual([]);
        const { calls } = await readFakes();
        expect(calls.filter((c) => c.method === 'PATCH')).toEqual([]);
    });

    test('수정 화면에는 옛 머리("딥스 수정하기")가 없고, 문제로 돌아가기는 같은 주소다', async ({ page }) => {
        const old = watchOld(page);
        const url = await openEdit(page);
        await expect(page.getByText('딥스 수정하기')).toHaveCount(0);
        await expect(page.getByRole('link', { name: '딥스 수정하기' })).toHaveCount(0);
        await backControl(page, '문제로 돌아가기').click();
        await expectQuizScreen(page);
        expect(page.url()).toBe(url);
        expect(old).toEqual([]);
    });

    test('저장하면 PATCH 후 같은 주소의 문제 화면에 바뀐 내용이 보인다', async ({ page }) => {
        const old = watchOld(page);
        const url = await openEdit(page);
        const newTitle = '가짜 문제: 수정한 제목';
        await titleInput(page).fill(newTitle);
        // 저장 뒤 백엔드가 돌려줄 문제를 바꿔 둔다(호출 기록도 여기서 비운다).
        const saved = { ...mine, title: newTitle };
        await resetFakes(
            fakes(saved, { mutations: { [`PATCH /studies/${S}/deeps/${Q}`]: { id: Q } } }),
        );
        await page.getByRole('button', { name: '수정 내용 저장하기', exact: true }).click();
        await expectQuizScreen(page, newTitle);
        expect(page.url()).toBe(url);
        expect(old).toEqual([]);
        const { calls } = await readFakes();
        const patches = calls.filter((c) => c.method === 'PATCH');
        expect(patches.map((c) => c.path)).toEqual([`/studies/${S}/deeps/${Q}`]);
        expect((patches[0].body as { title: string }).title).toBe(newTitle);
    });

    test('쿼리가 있는 주소에서도 주소는 그대로', async ({ page }) => {
        const url = await openEdit(page, '?from=link&a=1');
        await backControl(page, '문제로 돌아가기').click();
        await expectQuizScreen(page);
        expect(page.url()).toBe(url);
    });
});

// ─────────────────────────────────────────────────────────────
test.describe('3-1. 기존 수정 가능 규칙(답변 있음·마감·남의 문제면 수정 불가)이 유지된다', () => {
    // 6단계: 답변 있음은 버튼이 꺼져 있다(누를 수 없음). 마감·남의 문제는 버튼이 없다.
    for (const [name, options] of [
        ['답변 있음', { mine: true, hasAnswers: true }],
        ['마감', { mine: true, expired: true }],
        ['남의 문제', { mine: false }],
    ] as const) {
        test(`${name}: 새 주소와 옛 수정 주소 어디서도 수정 폼이 열리지 않는다`, async ({ page }) => {
            await resetFakes(fakes(quiz(options)));
            await signIn(page);
            await page.goto(QUIZ);
            await expectQuizScreen(page);
            await expect(editButton(page)).toHaveCount(0);
            if (name === '답변 있음') {
                await expect(lockedEditButton(page)).toBeDisabled();
                await lockedEditButton(page).click({ force: true });
                await page.waitForTimeout(1_000);
                await expect(titleInput(page)).toHaveCount(0);
            } else {
                await expect(lockedEditButton(page)).toHaveCount(0);
            }
            await page.goto(`/deepsCreator/${S}/${Q}`);
            await expectQuizScreen(page);
            await expect(titleInput(page)).toHaveCount(0);
            const { calls } = await readFakes();
            expect(calls.filter((c) => c.method === 'PATCH')).toEqual([]);
        });
    }

    test('화면을 연 뒤 답변이 생겼으면 수정하기를 눌러도 수정 폼이 열리지 않는다', async ({ page }) => {
        await resetFakes(fakes(quiz({ mine: true })));
        await signIn(page);
        await page.goto(QUIZ);
        await expectQuizScreen(page);
        await expect(editButton(page)).toBeVisible();
        await resetFakes(fakes(quiz({ mine: true, hasAnswers: true })));
        await editButton(page).click();
        // 5단계: 대화상자 없이 빈 상태 문구(quiz-form.spec.ts 28). 여기서는 폼이 열리지 않는 것만 본다.
        await page.waitForTimeout(1_500);
        await expect(titleInput(page)).toHaveCount(0);
        const { calls } = await readFakes();
        expect(calls.filter((c) => c.method === 'PATCH')).toEqual([]);
    });
});

// ─────────────────────────────────────────────────────────────
test.describe('4. 옛 주소는 쿼리를 그대로 가지고 새 주소로 이동한다', () => {
    const pairs = [
        [`/deepsCreator/${S}`, CREATE],
        [`/deepsCreator/${S}/${Q}`, QUIZ],
        [`/deepsDetail/${S}/${Q}`, QUIZ],
        // 다른 ID도 그대로 옮긴다.
        ['/deepsCreator/study-2', '/study/study-2/create-quiz'],
        ['/deepsCreator/study-2/deeps-9', '/study/study-2/quiz/deeps-9'],
        ['/deepsDetail/study-2/deeps-9', '/study/study-2/quiz/deeps-9'],
    ] as const;
    const searches = [
        '',
        '?a=1',
        '?a=1&b=2',
        '?tag=a&tag=b',
        '?q=a%26b%3Dc&name=%ED%95%9C%EA%B8%80',
        '?next=%2F%2Fexternal.test',
    ];

    for (const [from, to] of pairs) {
        for (const search of searches) {
            test(`서버 응답: ${from}${search} → ${to}`, async ({ request }) => {
                const res = await request.get(`${APP_URL}${from}${search}`, {
                    headers: { Cookie: 'refresh_token=refresh-e2e' },
                    maxRedirects: 0,
                });
                expect(res.status(), '리다이렉트 상태').toBeGreaterThanOrEqual(300);
                expect(res.status()).toBeLessThan(400);
                const location = new URL(res.headers().location ?? '', APP_URL);
                expect(location.pathname).toBe(to);
                expect([...location.searchParams]).toEqual([...new URLSearchParams(search)]);
            });
        }
    }

    for (const [from, to] of pairs.slice(0, 3)) {
        for (const search of ['', '?tag=a&tag=b', '?q=a%26b%3Dc&name=%ED%95%9C%EA%B8%80']) {
            test(`브라우저: ${from}${search} → ${to}`, async ({ page, blockedUrls }) => {
                await resetFakes(fakes(quiz({ mine: true })));
                await signIn(page);
                await page.goto(`${from}${search}`);
                await expect(page).toHaveURL((url) => url.origin === BROWSER_URL && url.pathname === to);
                expect([...new URL(page.url()).searchParams]).toEqual([...new URLSearchParams(search)]);
                if (to === CREATE) await expectCreateScreen(page);
                else await expectQuizScreen(page);
                expect(blockedUrls.filter((u) => u.includes('external'))).toEqual([]);
            });
        }
    }
});

// ─────────────────────────────────────────────────────────────
test.describe('5. 앱 안의 이동은 옛 주소를 거치지 않는다', () => {
    test('스터디 페이지 문제 카드 → 문제 화면, 브라우저 뒤로 가기 → 스터디', async ({ page }) => {
        await signIn(page);
        const old = watchOld(page);
        await page.goto(`/study/${S}`);
        // 카드는 서버 HTML에 먼저 보이지만 앱 준비 전 클릭은 사라진다(CI). 이동할 때까지 다시 누른다.
        await clickUntilUrl(page, page.getByText(quiz().title), `${BROWSER_URL}${QUIZ}`);
        await expectQuizScreen(page);
        await page.goBack();
        await expect(page).toHaveURL(`${BROWSER_URL}/study/${S}`);
        expect(old).toEqual([]);
    });

    // 이슈 #158 3단계: 출제 버튼은 개요 배너의 "문제 출제하기"(링크 또는 버튼)
    test('스터디 페이지 문제 출제하기 → 출제 화면', async ({ page }) => {
        await signIn(page);
        const old = watchOld(page);
        await page.goto(`/study/${S}`);
        const create = page
            .getByRole('link', { name: '문제 출제하기', exact: true })
            .or(page.getByRole('button', { name: '문제 출제하기', exact: true }))
            .first();
        await clickUntilUrl(page, create, `${BROWSER_URL}${CREATE}`);
        await expectCreateScreen(page);
        expect(old).toEqual([]);
    });

    // 이슈 #158 5단계: 출제 후에는 그 스터디 페이지로 replace 이동한다.
    test('출제 후 그 스터디 페이지로 간다', async ({ page }) => {
        const title = '가짜 문제: 새로 낸 문제';
        await resetFakes(fakes(quiz(), { mutations: { [`POST /studies/${S}/deeps`]: { id: 'deeps-new', title } } }));
        await signIn(page);
        const old = watchOld(page);
        await page.goto(CREATE);
        await expectCreateScreen(page);
        await expect
            .poll(() => titleInput(page).evaluate((el) => Object.keys(el).some((k) => k.startsWith('__react'))), { timeout: 20_000 })
            .toBe(true);
        // 이슈 #170: 새 문제의 처음 유형은 객관식이라 보기·정답 없이는 출제할 수 없다. 글 답변 문제로 낸다.
        await page
            .getByRole('button', { name: '주관식', exact: true })
            .or(page.getByRole('radio', { name: '주관식', exact: true }))
            .first()
            .click();
        await titleInput(page).fill(title);
        const editors = page.locator('[contenteditable="true"]');
        await editors.nth(0).click();
        await page.keyboard.type('가짜 본문');
        // 마감 날짜: 한국 시간 내일(범위 안)
        const tomorrow = new Date(Date.now() + 9 * HOUR + 24 * HOUR).toISOString().slice(0, 10);
        await pickDeadline(page, tomorrow);
        await editors.nth(1).click();
        await page.keyboard.type('가짜 해설');
        const submit = page.getByRole('button', { name: '문제 출제하기', exact: true });
        await expect(submit).toBeEnabled();
        await submit.click();
        await expect(page).toHaveURL(`${BROWSER_URL}/study/${S}`);
        await expect(page.getByRole('heading', { name: study.title, level: 1 })).toBeVisible();
        expect(old).toEqual([]);
        const { calls } = await readFakes();
        expect(calls.filter((c) => c.method === 'POST').map((c) => c.path)).toEqual([`/studies/${S}/deeps`]);
    });

    test('출제 화면에 취소 버튼이 없다', async ({ page }) => {
        await signIn(page);
        await page.goto(CREATE);
        await expectCreateScreen(page);
        await expect(page.getByRole('button', { name: '취소', exact: true })).toHaveCount(0);
        await expect(page.getByRole('link', { name: '딥스 생성하기' })).toHaveCount(0);
    });

    test('스터디 → 출제 화면 → 이전 화면 → 스터디', async ({ page }) => {
        await signIn(page);
        const old = watchOld(page);
        await page.goto(`/study/${S}`);
        const create = page
            .getByRole('link', { name: '문제 출제하기', exact: true })
            .or(page.getByRole('button', { name: '문제 출제하기', exact: true }))
            .first();
        await clickUntilUrl(page, create, `${BROWSER_URL}${CREATE}`);
        await expectCreateScreen(page);
        await clickUntilUrl(page, backControl(page, '이전 화면'), `${BROWSER_URL}/study/${S}`);
        expect(old).toEqual([]);
    });

    // 이슈 #158 6단계: 머리 화살표 대신 "이전 화면" 버튼. 기록이 있으면 앞 화면, 없으면 /study/{s}.
    for (const who of ['풀이자', '출제자'] as const) {
        test(`문제 화면 이전 화면: 스터디에서 들어왔으면 스터디로(${who})`, async ({ page }) => {
            await resetFakes(fakes(quiz({ mine: who === '출제자' })));
            await signIn(page);
            const old = watchOld(page);
            await page.goto(`/study/${S}`);
            await clickUntilUrl(page, page.getByText(quiz().title), `${BROWSER_URL}${QUIZ}`);
            await expectQuizScreen(page);
            await clickUntilUrl(page, backControl(page, '이전 화면'), `${BROWSER_URL}/study/${S}`);
            expect(old).toEqual([]);
        });

        test(`문제 화면 이전 화면: 새 탭에서 바로 열었으면 /study/{s}(${who})`, async ({ page, context }) => {
            await resetFakes(fakes(quiz({ mine: who === '출제자' })));
            await signIn(page);
            // page.goto로 연 페이지는 about:blank가 기록에 남는다. 새 탭은 window.open(noopener)으로 연다.
            const [tab] = await Promise.all([
                context.waitForEvent('page'),
                page.evaluate((url) => void window.open(url, '_blank', 'noopener,noreferrer'), `${BROWSER_URL}${QUIZ}`),
            ]);
            const old = watchOld(tab);
            await expectQuizScreen(tab);
            expect(await tab.evaluate(() => history.length), '기록 없음').toBe(1);
            await clickUntilUrl(tab, backControl(tab, '이전 화면'), `${BROWSER_URL}/study/${S}`);
            expect(old).toEqual([]);
        });
    }
    // 수정 취소·수정 화면 뒤로 가기는 3절이 같은 기록(watchOld)으로 본다.
});

// ─────────────────────────────────────────────────────────────
test.describe('6. 로그인하지 않고 새 주소를 열면 /login', () => {
    for (const path of [CREATE, QUIZ, `${QUIZ}?a=1`]) {
        test(path, async ({ page }) => {
            await page.goto(path);
            await expect(page).toHaveURL((url) => url.origin === BROWSER_URL && url.pathname === '/login');
            await expect(titleInput(page)).toHaveCount(0);
        });
    }
});

// ─────────────────────────────────────────────────────────────
test.describe('7. 없는 주소는 404 화면', () => {
    const missing = [
        '/none',
        '/none/deep',
        '/study/study-1/none',
        `/study/${S}/quiz`,
        `/study/${S}/create-quiz/extra`,
        `${QUIZ}/extra`,
    ];

    async function homeTarget(page: Page): Promise<Locator> {
        const target = page
            .getByRole('button', { name: '홈으로 돌아가기', exact: true })
            .or(page.getByRole('link', { name: '홈으로 돌아가기', exact: true }));
        await expect(target).toHaveCount(1);
        return target;
    }

    async function expectNotFound(page: Page) {
        await expect(page.getByText('404', { exact: true })).toBeVisible();
        await expect(page.getByText('페이지를 찾을 수 없어요', { exact: true })).toBeVisible();
        await expect(await homeTarget(page)).toBeVisible();
        // 헤더·사이드바 없음
        await expect(page.getByRole('banner')).toHaveCount(0);
        await expect(page.getByRole('navigation')).toHaveCount(0);
        await expect(page.getByRole('link', { name: 'Deeps', exact: true })).toHaveCount(0);
    }

    for (const path of missing) {
        for (const isSignedIn of [true, false]) {
            const who = isSignedIn ? '로그인' : '비로그인';
            test(`상태 404와 화면(${who}): ${path}`, async ({ page, request }) => {
                const res = await request.get(APP_URL + path, {
                    headers: isSignedIn ? { Cookie: 'refresh_token=refresh-e2e' } : undefined,
                    maxRedirects: 0,
                });
                expect(res.status()).toBe(404);

                if (isSignedIn) await signIn(page);
                const nav = await page.goto(path);
                expect(nav?.status()).toBe(404);
                await expect(page).toHaveURL(`${BROWSER_URL}${path}`);
                await expectNotFound(page);
            });
        }
    }

    test('로그인 상태에서 "홈으로 돌아가기"를 누르면 /(홈)', async ({ page }) => {
        await signIn(page);
        await page.goto('/none');
        await (await homeTarget(page)).click();
        await expect(page).toHaveURL(`${BROWSER_URL}/`);
        await expect(page.getByText(study.title).first()).toBeVisible();
    });

    test('비로그인에서 "홈으로 돌아가기"를 누르면 /로 간다(이어서 /login)', async ({ page }) => {
        await page.goto('/none');
        const toRoot = page.waitForRequest((r) => {
            const u = new URL(r.url());
            return u.origin === BROWSER_URL && u.pathname === '/';
        });
        await (await homeTarget(page)).click();
        await toRoot;
        await expect(page).toHaveURL((url) => url.origin === BROWSER_URL && ['/', '/login'].includes(url.pathname));
    });

    for (const isSignedIn of [true, false]) {
        test(`키보드(Tab·Enter)로 "홈으로 돌아가기"를 쓴다(${isSignedIn ? '로그인' : '비로그인'})`, async ({ page }) => {
            if (isSignedIn) await signIn(page);
            await page.goto('/none');
            const target = await homeTarget(page);
            let reached = false;
            for (let i = 0; i < 10 && !reached; i++) {
                await page.keyboard.press('Tab');
                reached = await target.evaluate((el) => el === document.activeElement);
            }
            expect(reached, 'Tab으로 닿는다').toBe(true);
            const toRoot = page.waitForRequest((r) => {
                const u = new URL(r.url());
                return u.origin === BROWSER_URL && u.pathname === '/';
            });
            await page.keyboard.press('Enter');
            await toRoot;
            if (isSignedIn) await expect(page).toHaveURL(`${BROWSER_URL}/`);
        });
    }

    for (const width of [320, 360, 768, 1280]) {
        test(`${width}px에서 가로 스크롤이 없다`, async ({ page }) => {
            await page.setViewportSize({ width, height: 800 });
            await page.goto('/none');
            await expectNotFound(page);
            const m = await page.evaluate(() => ({
                doc: document.documentElement.scrollWidth,
                body: document.body.scrollWidth,
            }));
            expect(m.doc, '문서 scrollWidth').toBeLessThanOrEqual(width);
            expect(m.body, 'body scrollWidth').toBeLessThanOrEqual(width);
        });
    }

    test('의미 토큰 색만 쓰고 main-* 를 쓰지 않는다', async ({ page }) => {
        await page.setViewportSize({ width: 1280, height: 800 });
        await page.emulateMedia({ reducedMotion: 'reduce' });
        await page.goto('/none');
        await expectNotFound(page);
        await page.mouse.move(0, 0);
        // 토큰 값은 design-tokens.spec.ts와 같다(PM 결정 2026-12-01: Figma Make 원본 값, 팀장이 정한 토큰 값).
        const tokens: Record<string, string> = {
            primary: '#10B981',
            'primary-strong': '#047857',
            'primary-hover': '#059669',
            'primary-subtle': '#ECFDF5',
            canvas: '#F8FAFC',
            surface: '#FFFFFF',
            inverse: '#0F172A',
            foreground: '#0F172A',
            'foreground-strong': '#020617',
            'foreground-body': '#1E293B',
            'foreground-label': '#334155',
            'foreground-muted': '#64748B',
            'foreground-subtle': '#94A3B8',
            'foreground-placeholder': '#CBD5E1',
            border: '#E2E8F0',
            'border-input': '#E2E8F0',
            success: '#047857',
            error: '#E11D48',
            'error-hover': '#BE123C',
            focus: '#059669',
            'primary-border': '#D1FAE5',
            'primary-soft': '#A7F3D0',
            'foreground-secondary': '#475569',
            'border-strong': '#CBD5E1',
            'surface-muted': '#F1F5F9',
            'error-subtle': '#FFF1F2',
            'hint-subtle': '#FFFBEB',
            'hint-border': '#FDE68A',
            'hint-strong': '#92400E',
            // 이슈 #158 8단계 새 토큰(팀장 결정 2026-12-04)
            'hint-ink': '#78350F',
            'primary-ink': '#064E3B',
            'primary-deep': '#065F46',
            'error-soft': '#FFE4E6',
        };
        const rgb = (hex: string) => {
            const n = parseInt(hex.slice(1), 16);
            return `${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255}`;
        };
        const allowed = [...new Set(Object.values(tokens).map(rgb))];
        const primary = ['primary', 'primary-strong', 'primary-hover'].map((k) => rgb(tokens[k]));

        const used = await page.evaluate(() => {
            const out: { el: string; prop: string; value: string }[] = [];
            const classes: string[] = [];
            const visible = (el: Element) => {
                const r = el.getBoundingClientRect();
                const s = getComputedStyle(el);
                return r.width > 0 && r.height > 0 && s.visibility !== 'hidden' && s.display !== 'none' && Number(s.opacity) > 0;
            };
            for (const el of document.body.querySelectorAll('*')) {
                if (['SCRIPT', 'STYLE', 'TEMPLATE', 'NOSCRIPT'].includes(el.tagName)) continue;
                const cls = el.getAttribute('class') ?? '';
                if (/(^|[\s:])(?:[a-z-]+-)?main-\d+/.test(cls)) classes.push(cls);
                if (!visible(el)) continue;
                const s = getComputedStyle(el);
                const name = `${el.tagName.toLowerCase()} ${(el.textContent ?? '').trim().slice(0, 20)}`;
                const ownText = [...el.childNodes].some((n) => n.nodeType === 3 && n.textContent?.trim());
                if (ownText) out.push({ el: name, prop: 'color', value: s.color });
                out.push({ el: name, prop: 'background-color', value: s.backgroundColor });
                for (const side of ['top', 'right', 'bottom', 'left']) {
                    if (s.getPropertyValue(`border-${side}-style`) !== 'none' && parseFloat(s.getPropertyValue(`border-${side}-width`)) > 0) {
                        out.push({ el: name, prop: `border-${side}-color`, value: s.getPropertyValue(`border-${side}-color`) });
                    }
                }
            }
            return { out, classes };
        });
        expect(used.classes, 'class에 main-* 가 없다').toEqual([]);
        const channels = (v: string) => v.match(/^rgba?\((\d+), (\d+), (\d+)(?:, ([\d.]+))?\)$/);
        const bad = used.out.filter(({ value }) => {
            const m = channels(value);
            if (!m) return true;
            if (m[4] !== undefined && Number(m[4]) === 0) return false; // 투명
            return !allowed.includes(`${m[1]}, ${m[2]}, ${m[3]}`);
        });
        expect(bad, '토큰이 아닌 색').toEqual([]);

        const target = await homeTarget(page);
        const look = await target.evaluate((el) => {
            const s = getComputedStyle(el);
            return [s.backgroundColor, s.color];
        });
        const isPrimary = look.some((v) => {
            const m = channels(v);
            return m && (m[4] === undefined || Number(m[4]) > 0) && primary.includes(`${m[1]}, ${m[2]}, ${m[3]}`);
        });
        expect(isPrimary, `"홈으로 돌아가기"의 배경 또는 글자가 primary 계열: ${look.join(' / ')}`).toBe(true);
        // 기본 버튼은 primary 배경·흰 글자(팀장 지시 2026-12-01, PM 결정 "Figma Make 원본 그대로").
        expect(look, '"홈으로 돌아가기" [배경, 글자]').toEqual([`rgb(${rgb(tokens.primary)})`, `rgb(${rgb(tokens.surface)})`]);
    });
});

// ─────────────────────────────────────────────────────────────
test.describe('8. 새 주소의 출제·문제 화면에 "스터디 나가기"가 없다', () => {
    test('출제 화면', async ({ page }) => {
        await signIn(page);
        await page.goto(CREATE);
        await expectCreateScreen(page);
        await expect(exitButton(page)).toHaveCount(0);
        await expect(page.getByText('스터디 나가기')).toHaveCount(0);
    });

    for (const [name, options] of [
        ['풀이자 마감 전', {}],
        ['풀이자 마감 후', { expired: true }],
        ['출제자 마감 전', { mine: true }],
        ['출제자 마감 후', { mine: true, expired: true }],
    ] as const) {
        test(`문제 화면: ${name}`, async ({ page }) => {
            await resetFakes(fakes(quiz(options)));
            await signIn(page);
            await page.goto(QUIZ);
            await expectQuizScreen(page);
            await expect(exitButton(page)).toHaveCount(0);
            await expect(page.getByText('스터디 나가기')).toHaveCount(0);
        });
    }
    // 수정 화면은 3절에서 본다.
});
