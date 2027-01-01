// 이슈 #158 6단계: 문제 화면(풀이·답변·해설·출제자 관리) 인수 테스트(구현 전에 완료 조건만 보고 씀)
//
// 근거: docs/stage6-frontend.md("정한 것" 질문 1~5, 완료 조건 42개, 상태별 절), docs/decisions.md(2026-12-02 6단계 질문 확정),
// 백엔드 deeps-server #39(answers/me에 recommendCount, 답변 목록은 제출 순).
// 가짜 백엔드는 answersBackend를 켜서 문제 상세·답변·추천 규칙을 흉내 낸다(support/fake-servers.mjs):
// 해설은 마감 후·출제자에게만, 다른 답변 목록은 본인 답변을 빼고 제출 순, 출제자 아니면 마감 30초 전부터(그 전 403),
// 30초 이내면 마감 순간까지 붙잡음, 제출·수정은 마감 + 2초까지, 추천은 마감 뒤·자기 답변 불가.
//
// 시간: 앱 서버·가짜 백엔드·브라우저 모두 실제 시계를 쓴다(서버가 상세를 먼저 읽어 브라우저 시계만 고정할 수 없다).
// 마감 전환(5·25·26·41)은 몇 초 뒤 마감되는 가짜 문제로 본다.
//
// QA가 정한 해석(팀장 확인 필요):
// - 화면 글 "N일 HH:MM"·"HH:MM:SS"는 실제 시계라 초가 흐른다. 분 단위까지 맞고 초는 몇십 초 안쪽 범위로 본다.
// - 타이머의 "읽기 이름"은 <time>의 aria-label(또는 aria-labelledby 글)이다. "live 알림 없음"은 타이머와 조상에
//   aria-live="polite|assertive"·role="status|alert|log"가 없는 것으로 본다.
// - 문제 Card·aside 위치(6)는 문제 h1이 든 그리드 칸과, 그 칸의 형제 <aside>로 찾는다. "본문 폭 1400px"은 그 그리드 폭이다.
// - Card 찾기: 제목(h2·h3)에서 위로 올라가 처음 만나는 class "card" 요소 또는 <section>.
// - 힌트·해설 상자 제목("힌트"·"공식 해설"·"등록한 힌트"·"등록한 해설")은 제목 요소가 아니어도 되고 글로 찾는다.
// - "네트워크 요청이 없다"(13·22)는 BFF(/api/) 요청과 가짜 백엔드 기록이 늘지 않는 것으로 본다.
// - 새로고침 없음(5·26·41)은 열 때 window에 둔 표시가 남아 있는 것으로 본다.
// - 질문 2 "값이 없으면 수를 숨긴다"는 내 답변 항목에 "추천 숫자"·"undefined"·"NaN"이 보이지 않는 것으로 본다("내 답변" 표시는 남는다).
// - 질문 4 수정 중 편집기는 이름을 가정하지 않고 화면의 유일한 편집 영역(contenteditable)으로 찾는다.
// - "버튼 바로 위" 실패 문구는 출제 화면(quiz-form.spec.ts)과 같게 alert 아래 끝이 버튼 위 끝보다 위, 그 사이 48px 이하.
// - 불러오기 실패(10·24·34)는 백엔드 message 없는 500으로 만든다(화면 문구와 BFF 기본 문구가 같다).
// - 8의 404 화면은 문구("페이지를 찾을 수 없어요")와 HTTP 404만 본다(헤더·사이드바 유무는 보지 않는다. 출제 화면 20과 같다).
// - 마감 직후 멤버 답변·제출 현황의 "내 답변"은 aside "내 답변" Card 안에서 찾는다(멤버 답변 맨 위에도 같은 글이 있다).
import type { Locator, Page } from '@playwright/test';
import { test, expect } from './support/browser';
import { APP_URL, BACKEND_URL, BROWSER_URL } from './support/env';
import { patchFakes, readFakes, resetFakes, type FakeAnswer, type FakeState } from './support/fakes';
import { clickUntilVisible } from './support/home';
import { clickUntilUrl } from './support/hydration';
import { anyShown, member, signIn } from './support/study';

const S = 'study-1';
const Q = 'deeps-1';
const STUDY = `/study/${S}`;
const QUIZ = `${STUDY}/quiz/${Q}`;
const STUDY_TITLE = '가짜 풀이 스터디';

// ─── 문구(docs/stage6-frontend.md 질문 3) ──────────────────────
const BACK = '이전 화면';
const CLOSED = '마감된 문제';
const HINT_SHOW = '힌트 보기';
const HINT_HIDE = '힌트 닫기';
const WRITE_HEADING = '답변 작성';
const MY_HEADING = '내 답변';
const EDITOR_PH = '답변을 작성하세요.';
const SUBMIT = '답변 제출하기';
const EDIT_ANSWER = '답변 수정하기';
const CANCEL = '취소';
const NOTICE = '마감 후 다른 멤버의 답변과 해설이 공개돼요.';
const SUBMITTED_TOAST = '답변을 제출했어요.';
const UPDATED_TOAST = '답변을 수정했어요.';
const SOLUTION_TITLE = '공식 해설';
const MEMBERS_HEADING = '멤버 답변';
const MEMBERS_SUB = '답변별 추천을 확인하세요.';
const MANAGE_HEADING = '출제자 관리';
const EDIT_QUIZ = '문제 수정하기';
const EDIT_LOCKED = '풀이자가 있어 수정 불가';
const HAS_ANSWERS = '한 명이라도 문제를 풀기 시작하면 문제를 수정할 수 없어요.';
const ENDED_BOX = '풀이 기간 종료';
const SUBMISSIONS_HEADING = '제출 현황';
const OWN_HINT = '등록한 힌트';
const OWN_SOLUTION = '등록한 해설';
const SUBMIT_FAILED = '답변을 제출하지 못했어요. 잠시 후 다시 시도해 주세요.';
const UPDATE_FAILED = '답변을 수정하지 못했어요. 잠시 후 다시 시도해 주세요.';
const LIKE_FAILED = '추천하지 못했어요. 잠시 후 다시 시도해 주세요.';
const QUIZ_LOAD_FAILED = '문제를 불러오지 못했어요.';
const ANSWERS_LOAD_FAILED = '답변을 불러오지 못했어요.';
const MY_LOAD_FAILED = '내 답변을 불러오지 못했어요.';
const RETRY = '다시 시도';
const NOT_MEMBER = '스터디 멤버만 문제를 볼 수 있어요.';
const NO_MY_ANSWER = '제출한 답변이 없어요.';
const NO_SUBMISSIONS = '아직 제출한 사람이 없어요.';
const NO_ANSWERS = '아직 제출된 답변이 없어요.';
/** 2026-12-03 결정 2부터 제출 현황에 더는 나오지 않아야 하는 글 */
const IMAGE_ONLY = '(이미지)';
/** 제출 현황 접힌 항목(2026-12-03 결정 1·2) */
const SUB_EXPAND = '펼쳐 보기';
const SUB_COLLAPSE = '접기';
const imageCount = (n: number) => `이미지 ${n}장`;
const EXPAND = '펼치기';
const COLLAPSE = '접기';
const NOT_FOUND = '페이지를 찾을 수 없어요';
const SESSION_EXPIRED = '로그인 세션이 만료되었어요';
// 이슈 #170(3-2): 이 파일의 가짜 문제는 유형 필드가 없는 옛 응답 모양(quizTypes 끔)이다. 완료 조건 21에 따라
// 유형 태그·결과 배지가 없어야 하므로 "객관식"·"채점"은 그대로 둔다(유형이 있는 문제는 quiz-types.spec.ts).
const FORBIDDEN_WORDS = [
    '딥스',
    '제한 시간',
    '남은 시간',
    '출제자 설명',
    '나의 풀이',
    '나의 답변',
    '다른 멤버들의 답변',
    '코인',
    '현상금',
    '객관식',
    '채점',
    '댓글',
    '화면 예시',
];

// ─── 시간 ──────────────────────────────────────────────────────
const SEC = 1000;
const MIN = 60 * SEC;
const HOUR = 60 * MIN;
const DAY = 24 * HOUR;
const KST = 9 * HOUR;
const kstDate = (ms = Date.now()) => new Date(ms + KST).toISOString().slice(0, 10);
const addDays = (iso: string, n: number) => new Date(Date.parse(`${iso}T00:00:00Z`) + n * DAY).toISOString().slice(0, 10);

// ─── 가짜 데이터 ───────────────────────────────────────────────
const TITLE = '가짜 문제: 이진 탐색을 설명하세요';
const BODY = '가짜 문제 본문 첫 문단';
const CODE = 'const fakeCode = 1;';
const HINT = '가짜 힌트 글: 반씩 나눠 보세요';
const SOLUTION = '가짜 공식 해설 글';
const CREATOR = '가짜출제자';
const ME = { id: 'user-1', nickname: 'tester' };

function studyDetail() {
    const today = kstDate();
    return {
        id: S,
        title: STUDY_TITLE,
        description: '',
        rule: '',
        status: 'IN_PROGRESS',
        startDate: addDays(today, -10),
        endDate: addDays(today, 30),
        currentMemberCount: 5,
        maxMemberCount: 10,
        tags: ['fake'],
        hasPassword: false,
        hostId: 'user-2',
        isHost: false,
    };
}

interface QuizOptions {
    mine?: boolean;
    /** 지금부터 마감까지(ms). 음수면 이미 마감 */
    expiresIn?: number;
    hint?: string | null;
}

/** 문제 상세 원본(백엔드 getDeepsDetail 모양). explanation은 해설 원본이고, 가짜 백엔드가 공개 규칙대로 가린다. */
function quiz({ mine = false, expiresIn = 2 * HOUR, hint = HINT }: QuizOptions = {}) {
    const expiredAt = Date.now() + expiresIn;
    return {
        id: Q,
        title: TITLE,
        description: `<p>${BODY}</p><pre><code>${CODE}</code></pre>`,
        durationSeconds: 3 * 24 * 60 * 60,
        createdAt: new Date(expiredAt - 3 * DAY).toISOString(),
        expiredAt: new Date(expiredAt).toISOString(),
        hint,
        myAnswerStatus: 'NOT_SUBMITTED',
        isCreatedByMe: mine,
        hasAnswers: false,
        creator: { nickname: mine ? ME.nickname : CREATOR, profileImageUrl: '' },
        explanation: `<p>${SOLUTION}</p>`,
    };
}
const expired = (o: QuizOptions = {}) => quiz({ expiresIn: -HOUR, ...o });

function answer(
    answerId: string,
    authorId: string,
    nickname: string,
    content: string,
    likedBy: string[],
    minutesAgo: number,
): FakeAnswer {
    return {
        answerId,
        authorId,
        author: { nickname, image: '' },
        content,
        likedBy,
        createdAt: new Date(Date.now() - minutesAgo * MIN).toISOString(),
    };
}

const MY_TEXT = '가짜 내 답변 내용';
const A_TEXT = '가짜 다른 답변 가의 내용';
const B_TEXT = '가짜 다른 답변 나의 내용';
/** 내 답변(추천 3) */
const myAnswer = (likedBy = ['user-2', 'user-3', 'user-4']) =>
    answer('answer-mine', ME.id, ME.nickname, `<p>${MY_TEXT}</p>`, likedBy, 30);
/** 다른 멤버 답변. 제출 순: 나(B) → 가(A). 닉네임 가나다순과 반대다. */
const answerA = (likedBy: string[] = ['user-4']) =>
    answer('answer-a', 'user-3', '다른멤버가', `<p>${A_TEXT}</p>`, likedBy, 10);
const answerB = (likedBy: string[] = []) => answer('answer-b', 'user-4', '다른멤버나', `<p>${B_TEXT}</p>`, likedBy, 50);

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

interface FakeOptions {
    q?: ReturnType<typeof quiz>;
    answers?: FakeAnswer[];
    extra?: Partial<FakeState>;
}

function fakes({ q = quiz(), answers = [], extra = {} }: FakeOptions = {}): Partial<FakeState> {
    const detail = studyDetail();
    return {
        redis: { 'token:refresh-e2e': 'access-e2e' },
        accessTokens: ['access-e2e'],
        studies: [detail],
        user: {
            id: ME.id,
            nickname: ME.nickname,
            image: null,
            accounts: [{ provider: 'google', email: 'tester@example.com' }],
            attendance: [],
        },
        responses: {
            [`/studies/${S}`]: detail,
            [`/studies/${S}/preview`]: detail,
            [`/studies/${S}/members`]: [
                member({ id: ME.id, nickname: ME.nickname, isHost: false, likes: 3 }),
                member({ id: 'user-2', nickname: CREATOR, isHost: true, likes: 5 }),
                member({ id: 'user-3', nickname: '다른멤버가', isHost: false, likes: 1 }),
                member({ id: 'user-4', nickname: '다른멤버나', isHost: false, likes: 2 }),
            ],
            [`/studies/${S}/deeps`]: [listItem(q)],
            [`/studies/${S}/deeps/${q.id}`]: q,
        },
        answersBackend: true,
        answers: { [q.id]: answers },
        ...extra,
    };
}

const nest = (status: number, message?: string) => ({
    status,
    body: message === undefined ? { statusCode: status } : { statusCode: status, message, error: 'Error' },
});

const DETAIL_KEY = `GET /studies/${S}/deeps/${Q}`;
const LIST_KEY = `GET /studies/${S}/deeps/${Q}/answers`;
const MY_KEY = `GET /studies/${S}/deeps/${Q}/answers/me`;
const POST_KEY = `POST /studies/${S}/deeps/${Q}/answers`;
const PATCH_KEY = `PATCH /studies/${S}/deeps/${Q}/answers/me`;
const likeKey = (a: string) => `POST /studies/${S}/deeps/${Q}/answers/${a}/like`;
const IMAGE_KEY = `POST /studies/${S}/deeps/images`;
const FAKE_IMAGE_URL = `${BACKEND_URL}/fake-images/qa-answer.png`;
const PNG = Buffer.from(
    'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==',
    'base64',
);
const API = `/api/studies/${S}/deeps/${Q}`;

// ─── 찾기 도우미 ───────────────────────────────────────────────
const h1 = (page: Page, name = TITLE) => page.getByRole('heading', { level: 1, name, exact: true });
const button = (scope: Page | Locator, name: string | RegExp) =>
    scope.getByRole('button', { name, exact: typeof name === 'string' }).filter({ visible: true });
const text = (scope: Page | Locator, t: string) => scope.getByText(t, { exact: true }).filter({ visible: true });
const editors = (page: Page) => page.locator('[contenteditable="true"]');
const answerEditor = (page: Page) => page.getByLabel(WRITE_HEADING, { exact: true });
const submitButton = (page: Page) => page.getByRole('button', { name: SUBMIT, exact: true });
const hintToggle = (page: Page) => page.getByRole('button', { name: /^힌트 (보기|닫기)$/ });
const recommendButtons = (scope: Page | Locator) => scope.getByRole('button', { name: /^추천\s*\d+$/ });
const timer = (page: Page) =>
    page.locator('time').filter({ visible: true }).filter({ hasText: /^\s*(\d{2}:\d{2}:\d{2}|\d+일 \d{2}:\d{2})\s*$/ });

/** 제목(h2·h3)에서 위로 올라가 처음 만나는 Card(class "card" 또는 section) */
const cardOf = (page: Page, heading: string) =>
    page
        .getByRole('heading', { name: heading, exact: true })
        .filter({ visible: true })
        .first()
        .locator(`xpath=ancestor::*[self::section or contains(concat(' ', normalize-space(@class), ' '), ' card ')][1]`);

/** 문제 h1이 든 그리드 칸(형제로 aside가 있는 가장 가까운 조상) */
const problemCard = (page: Page) =>
    h1(page).locator('xpath=ancestor::*[following-sibling::aside or preceding-sibling::aside][1]');
const quizAside = (page: Page) => problemCard(page).locator('xpath=(following-sibling::aside | preceding-sibling::aside)[1]');

/** 멤버 답변 Card 안에서 닉네임으로 항목을 찾는다(닉네임과 본문 글이 처음 함께 들어오는 조상). */
const memberItem = (card: Locator, nickname: string, contentText: string) =>
    card
        .getByText(nickname, { exact: true })
        .first()
        .locator(`xpath=ancestor::*[contains(normalize-space(.), "${contentText}")][1]`);

const visibleText = (locator: Locator) =>
    locator.first().evaluate((el) => (el as HTMLElement).innerText.replace(/\s+/g, ' ').trim());

async function box(locator: Locator) {
    const b = await locator.first().boundingBox();
    if (!b) throw new Error('요소 위치를 읽지 못함');
    return b;
}

async function waitHydrated(locator: Locator) {
    await expect
        .poll(() => locator.first().evaluate((el) => Object.keys(el).some((k) => k.startsWith('__react'))), {
            message: '하이드레이션',
            timeout: 20_000,
        })
        .toBe(true);
}

async function expectToast(page: Page, t: string) {
    await expect
        .poll(() => anyShown(page.getByText(t, { exact: true })), { message: `토스트 "${t}"`, timeout: 10_000 })
        .toBe(true);
}

async function expectAlertAbove(page: Page, target: Locator, t: string) {
    const alert = page.getByRole('alert').filter({ hasText: t }).filter({ visible: true });
    await expect(alert).toHaveCount(1);
    await expect(alert).toHaveText(t);
    const a = await box(alert);
    const b = await box(target);
    expect(a.y + a.height, '버튼보다 위').toBeLessThanOrEqual(b.y + 1);
    expect(b.y - (a.y + a.height), '버튼 바로 위(48px 이내)').toBeLessThanOrEqual(48);
}

/** 편집기에 글을 쓴다(replace면 있던 글을 모두 지운 뒤). */
async function typeInEditor(page: Page, editor: Locator, t: string, replace = false) {
    await editor.click();
    if (replace) {
        await page.keyboard.press('ControlOrMeta+a');
        await page.keyboard.press('Backspace');
    }
    if (t) await page.keyboard.type(t);
}

/** 편집 영역 안의 placeholder 글(data-placeholder 등 속성 또는 ::before 글자) */
function editorPlaceholder(editor: Locator) {
    return editor.first().evaluate((root) => {
        const out: string[] = [];
        for (const el of [root, ...root.querySelectorAll('*')]) {
            for (const attr of ['data-placeholder', 'aria-placeholder', 'placeholder']) {
                const v = el.getAttribute(attr);
                if (v) out.push(v);
            }
            const before = getComputedStyle(el, '::before').content;
            if (before && before !== 'none' && before !== 'normal') out.push(before.replace(/^"|"$/g, ''));
        }
        return out;
    });
}

/** 브라우저가 보낸 요청을 센다(pathname 정확히). */
function countRequests(page: Page, method: string, pathname: string) {
    const seen: string[] = [];
    page.on('request', (r) => {
        if (r.method() === method && new URL(r.url()).pathname === pathname) seen.push(r.url());
    });
    return seen;
}

/** /api/ 로 가는 모든 요청 */
function apiRequests(page: Page) {
    const seen: string[] = [];
    page.on('request', (r) => {
        const u = new URL(r.url());
        if (u.origin === BROWSER_URL && u.pathname.startsWith('/api/')) seen.push(`${r.method()} ${u.pathname}`);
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

const backendCalls = async (method: string, p: string) =>
    (await readFakes()).calls.filter((c) => c.method === method && c.path === p);

/** 새로고침 확인용 표시 */
const mark = (page: Page) => page.evaluate(() => ((window as unknown as { __qaMark: number }).__qaMark = 1));
const isMarked = (page: Page) => page.evaluate(() => (window as unknown as { __qaMark?: number }).__qaMark === 1);

/** 문서의 class에 main-* 가 있는 요소 */
const mainClasses = (page: Page) =>
    page.evaluate(() =>
        [...document.body.querySelectorAll('*')]
            .map((el) => el.getAttribute('class') ?? '')
            .filter((cls) => /(^|[\s:])(?:[a-z-]+-)?main-\d+/.test(cls)),
    );

const OLD = /^\/(deepsCreator|deepsDetail)(\/|$)/i;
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

/** 가짜 상태를 만들고 문제 화면을 연다. */
async function open(page: Page, options: FakeOptions = {}) {
    await resetFakes(fakes(options));
    await signIn(page);
    const res = await page.goto(QUIZ);
    expect(res?.status(), '서버 상태 코드').toBe(200);
    await expect(h1(page)).toBeVisible();
    return res;
}

/** 편집 중 상태로 연다: 미제출이면 편집기, 제출함이면 "답변 수정하기"를 눌러 편집기 */
async function openEditing(page: Page, submitted: boolean, expiresIn = 2 * HOUR) {
    await open(page, { q: quiz({ expiresIn }), answers: submitted ? [myAnswer()] : [] });
    if (submitted) {
        await waitHydrated(button(page, EDIT_ANSWER));
        await clickUntilVisible(button(page, EDIT_ANSWER), editors(page).first());
    }
    await expect(editors(page)).toHaveCount(1);
    // 편집 영역은 ProseMirror가 그려 React 속성이 없다. 하이드레이션은 h1로 본다.
    await waitHydrated(h1(page));
}

const STATES = [
    { name: '풀이자 마감 전', q: () => quiz(), answers: () => [] as FakeAnswer[] },
    { name: '풀이자 마감 후', q: () => expired(), answers: () => [myAnswer(), answerA(), answerB()] },
    { name: '출제자 마감 전', q: () => quiz({ mine: true }), answers: () => [answerA(), answerB()] },
    { name: '출제자 마감 후', q: () => expired({ mine: true }), answers: () => [answerA(), answerB()] },
] as const;

// ═════════════════════════════════════════════════════════════
// 틀·공통
// ═════════════════════════════════════════════════════════════
test.describe('1. AppShell 안에 이전 화면, 타이머 또는 "마감된 문제", h1, 본문, 출제자(질문 1)', () => {
    test('마감 전: 헤더·사이드바, 이전 화면, 타이머, h1, 본문, h1 아래 "출제자 {닉네임}"', async ({ page }) => {
        await page.setViewportSize({ width: 1280, height: 900 });
        await open(page);
        // AppShell 헤더(로고 "Deeps"가 든 banner). 화면 안 다른 header와 구분한다.
        await expect(page.getByRole('banner').filter({ hasText: 'Deeps' }).first()).toBeVisible();
        await expect(
            page.getByRole('navigation').filter({ has: page.getByRole('link', { name: '홈', exact: true }) }).filter({ visible: true }),
        ).toHaveCount(1);
        await expect(button(page, BACK)).toHaveCount(1);
        await expect(timer(page)).toHaveCount(1);
        await expect(text(page, CLOSED)).toHaveCount(0);
        await expect(problemCard(page).getByText(BODY)).toBeVisible();
        await expect(problemCard(page).getByText(CODE)).toBeVisible();
        const by = text(page, `출제자 ${CREATOR}`);
        await expect(by).toHaveCount(1);
        expect((await box(by)).y, '출제자는 h1 아래').toBeGreaterThan((await box(h1(page))).y);
    });

    test('마감 후: 타이머 대신 "마감된 문제"', async ({ page }) => {
        await open(page, { q: expired() });
        await expect(text(page, CLOSED)).toHaveCount(1);
        await expect(timer(page)).toHaveCount(0);
        await expect(button(page, BACK)).toHaveCount(1);
        await expect(problemCard(page).getByText(BODY)).toBeVisible();
    });

    test('내가 낸 문제면 "출제자 tester"', async ({ page }) => {
        await open(page, { q: quiz({ mine: true }) });
        await expect(text(page, `출제자 ${ME.nickname}`)).toHaveCount(1);
    });
});

test.describe('2. 옛 글이 없다', () => {
    for (const s of STATES) {
        test(`${s.name}: ${FORBIDDEN_WORDS.join('·')} 글이 보이지 않는다`, async ({ page }) => {
            await open(page, { q: s.q(), answers: s.answers() });
            await page.waitForTimeout(1_000);
            const toggle = hintToggle(page);
            if ((await toggle.count()) > 0) await toggle.click();
            const all = await visibleText(page.locator('body'));
            for (const word of FORBIDDEN_WORDS) expect(all, `"${word}"`).not.toContain(word);
        });
    }
});

test.describe('3. 이전 화면: 이름 있는 버튼 하나, 기록이 있으면 앞 화면, 없으면 /study/{s}', () => {
    for (const who of ['풀이자', '출제자'] as const) {
        const mine = who === '출제자';

        test(`${who}: 이름이 "이전 화면"인 버튼이 하나이고, 이름 없는 버튼이 없다`, async ({ page }) => {
            await open(page, { q: quiz({ mine }) });
            await expect(page.getByRole('button', { name: BACK, exact: true })).toHaveCount(1);
            await expect(page.getByRole('link', { name: BACK, exact: true })).toHaveCount(0);
            const unnamed = await page.getByRole('button').filter({ visible: true }).evaluateAll((els) =>
                els
                    .filter((el) => !(el.getAttribute('aria-label') ?? '').trim() && !(el.textContent ?? '').trim() && !el.getAttribute('aria-labelledby') && !el.getAttribute('title'))
                    .map((el) => el.outerHTML.slice(0, 120)),
            );
            expect(unnamed, '이름 없는 버튼').toEqual([]);
        });

        test(`${who}: 스터디 페이지에서 들어왔으면 이전 화면 → 스터디 페이지, 옛 주소 없음`, async ({ page }) => {
            await resetFakes(fakes({ q: quiz({ mine }) }));
            await signIn(page);
            const old = watchOld(page);
            await page.goto(STUDY);
            await clickUntilUrl(page, page.getByText(TITLE).first(), `${BROWSER_URL}${QUIZ}`);
            await expect(h1(page)).toBeVisible();
            await clickUntilUrl(page, button(page, BACK).first(), `${BROWSER_URL}${STUDY}`);
            await expect(page.getByRole('heading', { level: 1, name: STUDY_TITLE })).toBeVisible();
            expect(old).toEqual([]);
        });

        // 스터디 페이지에서 들어온 경우만 보면 "늘 /study/{s}로 이동"과 구분되지 않는다. 다른 앞 화면으로도 본다.
        test(`${who}: 앞 화면이 마이페이지면 이전 화면 → 마이페이지`, async ({ page }) => {
            await resetFakes(fakes({ q: quiz({ mine }) }));
            await signIn(page);
            await page.goto('/mypage');
            await expect(page.getByRole('button', { name: '로그아웃' })).toBeVisible();
            await page.goto(QUIZ);
            await expect(h1(page)).toBeVisible();
            await clickUntilUrl(page, button(page, BACK).first(), `${BROWSER_URL}/mypage`);
        });

        test(`${who}: 새 탭에서 바로 열었으면 이전 화면 → /study/{s}`, async ({ page, context }) => {
            // page.goto로 연 페이지는 about:blank가 기록에 남는다. 새 탭은 window.open(noopener)으로 연다.
            await resetFakes(fakes({ q: quiz({ mine }) }));
            await signIn(page);
            const [tab] = await Promise.all([
                context.waitForEvent('page'),
                page.evaluate((url) => void window.open(url, '_blank', 'noopener,noreferrer'), `${BROWSER_URL}${QUIZ}`),
            ]);
            const old = watchOld(tab);
            await expect(h1(tab)).toBeVisible();
            expect(await tab.evaluate(() => history.length), '기록 없음').toBe(1);
            await clickUntilUrl(tab, button(tab, BACK).first(), `${BROWSER_URL}${STUDY}`);
            await expect(tab.getByRole('heading', { level: 1, name: STUDY_TITLE })).toBeVisible();
            expect(old).toEqual([]);
        });
    }
});

test.describe('4. 타이머 형식과 읽기 이름', () => {
    /** <time>의 읽기 이름(aria-label 또는 aria-labelledby 글) */
    const readName = (t: Locator) =>
        t.first().evaluate((el) => {
            const ids = (el.getAttribute('aria-labelledby') ?? '').split(/\s+/).filter(Boolean);
            if (ids.length) return ids.map((id) => document.getElementById(id)?.textContent ?? '').join(' ').trim();
            return (el.getAttribute('aria-label') ?? '').trim();
        });
    const noLive = (t: Locator) =>
        t.first().evaluate((el) => {
            const found: string[] = [];
            for (let e: Element | null = el; e; e = e.parentElement) {
                const live = e.getAttribute('aria-live');
                const role = e.getAttribute('role');
                if (live === 'polite' || live === 'assertive') found.push(`aria-live=${live}`);
                if (role && ['status', 'alert', 'log'].includes(role)) found.push(`role=${role}`);
            }
            return found;
        });

    test('1일 미만이면 "HH:MM:SS", 읽기 이름은 "…남음"', async ({ page }) => {
        await open(page, { q: quiz({ expiresIn: 2 * HOUR + 18 * MIN + 55 * SEC }) });
        const t = timer(page);
        await expect(t).toHaveCount(1);
        await expect(t).toHaveText(/^\s*02:18:[0-5]\d\s*$/);
        expect(await readName(t)).toMatch(/남음$/);
        expect(await noLive(t), 'live 알림 없음').toEqual([]);
    });

    test('1일 이상이면 "N일 HH:MM", 읽기 이름은 "…남음"', async ({ page }) => {
        await open(page, { q: quiz({ expiresIn: DAY + 6 * HOUR + 18 * MIN + 50 * SEC }) });
        const t = timer(page);
        await expect(t).toHaveCount(1);
        await expect(t).toHaveText(/^\s*1일 06:18\s*$/);
        expect(await readName(t)).toMatch(/남음$/);
        expect(await noLive(t), 'live 알림 없음').toEqual([]);
    });
});

test.describe('5. 보는 동안 마감되면 새로고침 없이 "마감된 문제"', () => {
    test('타이머 자리에 "마감된 문제"', async ({ page }) => {
        test.setTimeout(60_000);
        await open(page, { q: quiz({ expiresIn: 8 * SEC }) });
        await expect(timer(page)).toHaveCount(1);
        await mark(page);
        await expect(text(page, CLOSED)).toHaveCount(1, { timeout: 20_000 });
        await expect(timer(page)).toHaveCount(0);
        expect(await isMarked(page), '새로고침 없음').toBe(true);
    });
});

test.describe('6. 배치와 폭', () => {
    test('1024px 이상: 문제 Card 왼쪽, aside 오른쪽', async ({ page }) => {
        await page.setViewportSize({ width: 1024, height: 900 });
        await open(page);
        const card = await box(problemCard(page));
        const aside = await box(quizAside(page));
        expect(aside.x, 'aside가 오른쪽').toBeGreaterThanOrEqual(card.x + card.width - 1);
        expect(aside.y, '나란히(aside 위 끝이 Card 안 높이)').toBeLessThan(card.y + card.height);
    });

    test('1023px 이하: 문제 Card 아래에 aside', async ({ page }) => {
        await page.setViewportSize({ width: 1023, height: 900 });
        await open(page);
        const card = await box(problemCard(page));
        const aside = await box(quizAside(page));
        expect(aside.y, 'aside가 아래').toBeGreaterThanOrEqual(card.y + card.height - 1);
    });

    test('1920px: 본문 폭이 1400px을 넘지 않는다(마감 후 멤버 답변 Card 포함)', async ({ page }) => {
        await page.setViewportSize({ width: 1920, height: 1000 });
        await open(page, { q: expired(), answers: [myAnswer(), answerA(), answerB()] });
        const grid = problemCard(page).locator('xpath=..');
        expect((await box(grid)).width, '그리드').toBeLessThanOrEqual(1400);
        await expect(cardOf(page, MEMBERS_HEADING)).toBeVisible();
        expect((await box(cardOf(page, MEMBERS_HEADING))).width, '멤버 답변 Card').toBeLessThanOrEqual(1400);
    });

    for (const s of STATES) {
        test(`320px에서 가로 스크롤이 없다: ${s.name}`, async ({ page }) => {
            await page.setViewportSize({ width: 320, height: 800 });
            await open(page, { q: s.q(), answers: s.answers() });
            await page.waitForTimeout(800);
            const m = await page.evaluate(() => ({ doc: document.documentElement.scrollWidth, body: document.body.scrollWidth }));
            expect(m.doc).toBeLessThanOrEqual(320);
            expect(m.body).toBeLessThanOrEqual(320);
        });
    }
});

// ─── 6-1. 그리드 비율(docs/decisions.md 2026-12-03 PM 화면 확인 후속 3) ─────
// QA 해석: 왼쪽 칸 = 문제 h1이 든 그리드 칸의 폭, 오른쪽 칸 = 그리드 폭 - 왼쪽 칸 - column-gap(계산값).
// aside 상자는 안쪽 여백·음수 여백이 있을 수 있어 직접 재지 않는다. 오른쪽 비율 .95/2 = 0.475, 허용 ±0.01(옛 비율 0.425는 밖).
// 1920px에서 그리드는 가장 넓다(PAGE_WRAP 1400px에 안쪽 여백이 들어 실제 1336px, 그래서 폭을 고정값으로 보지 않는다).
// 거기서 오른쪽 칸은 (그리드 - gap) × 0.475 ±6px, 풀이자 답변 편집기(도구 줄이 든 틀)는 새 오른쪽 칸에서 80px 이상 좁지 않다
// (옛 비율이면 오른쪽 칸 자체가 새 칸보다 약 66px 좁아 이 기준을 넘지 못한다).
async function gridColumns(page: Page) {
    const card = problemCard(page);
    const grid = card.locator('xpath=..');
    const gridW = (await box(grid)).width;
    const left = (await box(card)).width;
    const gap = await grid.evaluate((g) => parseFloat(getComputedStyle(g).columnGap) || 0);
    return { gridW, left, gap, right: gridW - left - gap };
}

test.describe('6-1. 그리드 비율 왼쪽 1.05 : 오른쪽 .95', () => {
    for (const s of STATES) {
        test(`1440x900 ${s.name}: 오른쪽 칸이 두 칸 합의 47.5%(±1%)`, async ({ page }) => {
            await page.setViewportSize({ width: 1440, height: 900 });
            await open(page, { q: s.q(), answers: s.answers() });
            const c = await gridColumns(page);
            const ratio = c.right / (c.left + c.right);
            expect(ratio, `오른쪽 비율(${JSON.stringify(c)})`).toBeGreaterThanOrEqual(0.465);
            expect(ratio, `오른쪽 비율(${JSON.stringify(c)})`).toBeLessThanOrEqual(0.485);
        });
    }

    test('1920x1000 풀이자 마감 전: 가장 넓은 그리드에서 오른쪽 칸 (그리드 - gap) × 0.475, 답변 편집기가 그만큼 넓다', async ({ page }) => {
        await page.setViewportSize({ width: 1920, height: 1000 });
        await open(page, { q: quiz() });
        const c = await gridColumns(page);
        expect(c.gridW, '그리드 폭').toBeLessThanOrEqual(1400);
        const want = (c.gridW - c.gap) * 0.475;
        expect(Math.abs(c.right - want), `오른쪽 칸(${JSON.stringify(c)})`).toBeLessThanOrEqual(6);
        const frame = editors(page).first().locator('xpath=ancestor::*[.//button][1]');
        await expect(frame).toBeVisible();
        expect((await box(frame)).width, `답변 편집기 틀 폭(오른쪽 칸 기준 ${want})`).toBeGreaterThanOrEqual(want - 80);
    });
});

test.describe('7. main-* class 없음', () => {
    for (const s of STATES) {
        test(s.name, async ({ page }) => {
            await open(page, { q: s.q(), answers: s.answers() });
            await page.waitForTimeout(800);
            expect(await mainClasses(page)).toEqual([]);
        });
    }
});

test.describe('8. 상세 404면 HTTP 404와 404 화면', () => {
    const cases: { name: string; errors: FakeState['errors'] }[] = [
        { name: '없는 문제', errors: { [DETAIL_KEY]: nest(404, '존재하지 않는 딥스입니다.') } },
        {
            name: '없는 스터디',
            errors: {
                [DETAIL_KEY]: nest(404, '존재하지 않는 스터디입니다.'),
                [`GET /studies/${S}`]: nest(404, '존재하지 않는 스터디입니다.'),
            },
        },
        {
            name: '아카이브된 스터디',
            errors: {
                [DETAIL_KEY]: nest(404, '존재하지 않는 스터디입니다.'),
                [`GET /studies/${S}`]: nest(404, '존재하지 않는 스터디입니다.'),
            },
        },
    ];
    for (const c of cases) {
        test(c.name, async ({ page, request }) => {
            await resetFakes(fakes({ extra: { errors: c.errors } }));
            const res = await request.get(APP_URL + QUIZ, { headers: { Cookie: 'refresh_token=refresh-e2e' }, maxRedirects: 0 });
            expect(res.status(), '서버 응답').toBe(404);
            await signIn(page);
            const nav = await page.goto(QUIZ);
            expect(nav?.status()).toBe(404);
            await expect(page.getByText(NOT_FOUND, { exact: true })).toBeVisible();
            await expect(h1(page)).toHaveCount(0);
            await expect(editors(page)).toHaveCount(0);
        });
    }
});

test.describe('9. 멤버 아님(상세 403)', () => {
    test('문제 제목·본문 없이 안내 문구와 이전 화면, 답변 요청 없음', async ({ page }) => {
        await resetFakes(fakes({ extra: { errors: { [DETAIL_KEY]: nest(403, '스터디 멤버만 이용할 수 있습니다.') } } }));
        await signIn(page);
        const api = apiRequests(page);
        await page.goto(QUIZ);
        await expect(text(page, NOT_MEMBER)).toHaveCount(1);
        await expect(button(page, BACK)).toHaveCount(1);
        await page.waitForTimeout(1_500);
        await expect(page.getByText(TITLE)).toHaveCount(0);
        await expect(page.getByText(BODY)).toHaveCount(0);
        await expect(editors(page)).toHaveCount(0);
        expect(api.filter((r) => r.includes('/answers')), 'BFF 답변 요청').toEqual([]);
        const { calls } = await readFakes();
        expect(calls.filter((c) => c.path.includes('/answers')).map((c) => `${c.method} ${c.path}`), '백엔드 답변 요청').toEqual([]);
    });
});

test.describe('10. 상세가 그 밖의 이유로 실패', () => {
    test('"문제를 불러오지 못했어요."와 다시 시도, 누르면 다시 읽어 문제 화면', async ({ page }) => {
        await resetFakes(fakes({ extra: { errors: { [DETAIL_KEY]: nest(500) } } }));
        await signIn(page);
        await page.goto(QUIZ);
        await expect(text(page, QUIZ_LOAD_FAILED)).toHaveCount(1);
        await expect(button(page, RETRY)).toHaveCount(1);
        await expect(h1(page)).toHaveCount(0);
        const before = (await backendCalls('GET', `/studies/${S}/deeps/${Q}`)).length;
        await patchFakes({ errors: { [DETAIL_KEY]: null } });
        await clickUntilVisible(button(page, RETRY), h1(page));
        await expect(problemCard(page).getByText(BODY)).toBeVisible();
        expect((await backendCalls('GET', `/studies/${S}/deeps/${Q}`)).length, '상세를 다시 읽음').toBeGreaterThan(before);
    });
});

test.describe('11. 불러오는 동안', () => {
    // 팀장 결정(2026-12-02): 상세를 1초까지 기다려 상태 코드를 정하고, 늦으면 Suspense Skeleton을 먼저 보낸다.
    // 1초보다 늦은 404는 HTTP 200이 될 수 있다(알려진 한계). 화면은 404 화면이어야 한다.
    test('1초보다 늦게 온 404도 404 화면이고 문제 내용이 없다', async ({ page }) => {
        await resetFakes(
            fakes({ extra: { errors: { [DETAIL_KEY]: nest(404, '존재하지 않는 딥스입니다.') }, delays: { [DETAIL_KEY]: 2_000 } } }),
        );
        await signIn(page);
        await page.goto(QUIZ, { waitUntil: 'commit' });
        await expect(page.getByText(NOT_FOUND, { exact: true })).toBeVisible({ timeout: 15_000 });
        await expect(h1(page)).toHaveCount(0);
        await expect(editors(page)).toHaveCount(0);
        await expect(page.locator('[aria-busy="true"]').filter({ visible: true })).toHaveCount(0);
    });

    test('1초 안에 온 404는 HTTP 404', async ({ request }) => {
        await resetFakes(
            fakes({ extra: { errors: { [DETAIL_KEY]: nest(404, '존재하지 않는 딥스입니다.') }, delays: { [DETAIL_KEY]: 600 } } }),
        );
        const res = await request.get(APP_URL + QUIZ, { headers: { Cookie: 'refresh_token=refresh-e2e' }, maxRedirects: 0 });
        expect(res.status()).toBe(404);
    });

    test('늦게 온 403·500도 각 화면으로 바뀐다(Skeleton에 머물지 않음)', async ({ page }) => {
        for (const [error, message] of [
            [nest(403, '스터디 멤버만 이용할 수 있습니다.'), NOT_MEMBER],
            [nest(500), QUIZ_LOAD_FAILED],
        ] as const) {
            await resetFakes(fakes({ extra: { errors: { [DETAIL_KEY]: error }, delays: { [DETAIL_KEY]: 2_000 } } }));
            await signIn(page);
            await page.goto(QUIZ, { waitUntil: 'commit' });
            await expect(page.getByText(message, { exact: true })).toBeVisible({ timeout: 15_000 });
            await expect(page.locator('[aria-busy="true"]').filter({ visible: true })).toHaveCount(0);
        }
    });

    test('aria-busy="true" 영역(빈 화면 아님)', async ({ page }) => {
        await resetFakes(fakes({ extra: { delays: { [DETAIL_KEY]: 4_000 } } }));
        await signIn(page);
        await page.goto(QUIZ, { waitUntil: 'commit' });
        const busy = page.locator('[aria-busy="true"]').filter({ visible: true });
        await expect(busy.first()).toBeVisible({ timeout: 3_500 });
        await expect(h1(page)).toBeVisible({ timeout: 15_000 });
    });
});

// ═════════════════════════════════════════════════════════════
// 풀이자, 마감 전
// ═════════════════════════════════════════════════════════════
test.describe('12·13·14. 힌트 Card', () => {
    test('12. 힌트가 있으면 "힌트"와 "힌트 보기"(aria-expanded=false), 힌트 글은 DOM에 없다', async ({ page }) => {
        await open(page);
        await expect(text(quizAside(page), '힌트')).toHaveCount(1);
        await expect(button(page, HINT_SHOW)).toHaveCount(1);
        await expect(button(page, HINT_SHOW)).toHaveAttribute('aria-expanded', 'false');
        await expect(page.getByText(HINT)).toHaveCount(0);
    });

    test('13. 누르면 힌트 글·"힌트 닫기"·aria-expanded=true·aria-controls, 다시 누르면 사라짐. 요청 없음', async ({ page }) => {
        await open(page);
        const toggle = hintToggle(page);
        await waitHydrated(toggle);
        await page.waitForTimeout(500);
        const api = apiRequests(page);
        const callsBefore = (await readFakes()).calls.length;
        await toggle.click();
        await expect(page.getByText(HINT)).toBeVisible();
        await expect(toggle).toHaveAccessibleName(HINT_HIDE);
        await expect(toggle).toHaveAttribute('aria-expanded', 'true');
        const controls = await toggle.getAttribute('aria-controls');
        expect(controls, 'aria-controls').toBeTruthy();
        await expect(page.locator(`[id="${controls}"]`)).toContainText(HINT);
        await toggle.click();
        await expect(page.getByText(HINT)).toBeHidden();
        await expect(toggle).toHaveAccessibleName(HINT_SHOW);
        await expect(toggle).toHaveAttribute('aria-expanded', 'false');
        await page.waitForTimeout(500);
        expect(api, 'BFF 요청 없음').toEqual([]);
        expect((await readFakes()).calls.length, '백엔드 요청 없음').toBe(callsBefore);
    });

    test('14. 힌트가 없으면 "힌트 보기"와 힌트 Card가 없다', async ({ page }) => {
        await open(page, { q: quiz({ hint: null }) });
        await page.waitForTimeout(800);
        await expect(hintToggle(page)).toHaveCount(0);
        await expect(text(page, '힌트')).toHaveCount(0);
    });
});

test.describe('15. 마감 전 풀이자에게는 해설·멤버 답변·추천이 없고 답변 목록을 읽지 않는다', () => {
    test('"공식 해설"·해설 글·"멤버 답변"·추천 버튼 없음, GET answers 없음', async ({ page }) => {
        const sent = countRequests(page, 'GET', `${API}/answers`);
        await open(page, { answers: [answerA(), answerB()] });
        await page.waitForTimeout(3_000);
        await expect(page.getByText(SOLUTION_TITLE)).toHaveCount(0);
        await expect(page.getByText(SOLUTION)).toHaveCount(0);
        await expect(page.getByRole('heading', { name: MEMBERS_HEADING })).toHaveCount(0);
        await expect(page.getByText(A_TEXT)).toHaveCount(0);
        await expect(recommendButtons(page)).toHaveCount(0);
        expect(sent, 'BFF GET answers').toEqual([]);
        expect(await backendCalls('GET', `/studies/${S}/deeps/${Q}/answers`), '백엔드 GET answers').toEqual([]);
    });
});

test.describe('16·17. 미제출 답변 Card', () => {
    test('16. h2 "답변 작성", 이름 연결된 편집 영역(placeholder, aria-required), 꺼진 제출 버튼, 아래 안내 글', async ({ page }) => {
        await open(page);
        await expect(page.getByRole('heading', { level: 2, name: WRITE_HEADING, exact: true })).toBeVisible();
        const editor = answerEditor(page);
        await expect(editor).toHaveCount(1);
        await expect(editor).toHaveAttribute('contenteditable', 'true');
        await expect(editor).toHaveAttribute('aria-required', 'true');
        expect(await editorPlaceholder(editor)).toContain(EDITOR_PH);
        await expect(submitButton(page)).toBeVisible();
        await expect(submitButton(page)).toBeDisabled();
        const notice = text(page, NOTICE);
        await expect(notice).toHaveCount(1);
        expect((await box(notice)).y, '안내 글은 답변 Card 아래').toBeGreaterThan((await box(submitButton(page))).y);
    });

    test('17. 글을 쓰면 켜지고 모두 지우면(공백·빈 줄만 남아도) 꺼진다', async ({ page }) => {
        await openEditing(page, false);
        await typeInEditor(page, editors(page), '가짜 글');
        await expect(submitButton(page)).toBeEnabled();
        await typeInEditor(page, editors(page), '', true);
        await expect(submitButton(page), '모두 지움').toBeDisabled();
        await page.keyboard.press('Enter');
        await page.keyboard.type('   ');
        await expect(submitButton(page), '공백·빈 줄만').toBeDisabled();
    });

    test('17. 이미지만 있어도 켜진다', async ({ page }) => {
        await resetFakes(fakes({ extra: { mutations: { [IMAGE_KEY]: { url: FAKE_IMAGE_URL } } } }));
        await signIn(page);
        await page.goto(QUIZ);
        await expect(editors(page)).toHaveCount(1);
        // 편집 영역은 ProseMirror가 그려 React 속성이 없다. 하이드레이션은 h1로 본다.
        await waitHydrated(h1(page));
        await editors(page).click();
        const imageButton = editors(page)
            .locator('xpath=ancestor::*[.//button][1]')
            .getByRole('button', { name: /이미지/ });
        await expect(imageButton).toHaveCount(1);
        const [chooser] = await Promise.all([page.waitForEvent('filechooser'), imageButton.click()]);
        await chooser.setFiles({ name: 'qa-fake.png', mimeType: 'image/png', buffer: PNG });
        await expect(editors(page).locator(`img[src="${FAKE_IMAGE_URL}"]`)).toHaveCount(1);
        await expect(submitButton(page)).toBeEnabled();
    });
});

test.describe('18·19. 제출', () => {
    test('18. POST 한 번, 본문 { content }, 보내는 중 꺼짐, 두 번 눌러도 한 번', async ({ page }) => {
        await openEditing(page, false);
        const sent = countRequests(page, 'POST', `${API}/answers`);
        const { held, release } = await holdRequests(page, 'POST', `${API}/answers`);
        await typeInEditor(page, editors(page), '가짜 제출 답변');
        await submitButton(page).scrollIntoViewIfNeeded();
        const b = await box(submitButton(page));
        await page.mouse.dblclick(b.x + b.width / 2, b.y + b.height / 2);
        await expect.poll(() => held.length).toBe(1);
        await expect(submitButton(page)).toBeDisabled();
        await page.waitForTimeout(500);
        expect(sent).toHaveLength(1);
        release();
        await expectToast(page, SUBMITTED_TOAST);
        const posts = await backendCalls('POST', `/studies/${S}/deeps/${Q}/answers`);
        expect(posts).toHaveLength(1);
        const body = posts[0].body as Record<string, unknown>;
        expect(Object.keys(body)).toEqual(['content']);
        expect(body.content).toContain('가짜 제출 답변');
        expect(await backendCalls('PATCH', `/studies/${S}/deeps/${Q}/answers/me`)).toEqual([]);
    });

    test('19. 성공하면 Toast, h2 "내 답변" + 쓴 내용 + "답변 수정하기", 편집 영역 없음', async ({ page }) => {
        await openEditing(page, false);
        await typeInEditor(page, editors(page), '가짜 성공 답변');
        await submitButton(page).click();
        await expectToast(page, SUBMITTED_TOAST);
        await expect(page.getByRole('heading', { level: 2, name: MY_HEADING, exact: true })).toBeVisible();
        await expect(cardOf(page, MY_HEADING).getByText('가짜 성공 답변')).toBeVisible();
        await expect(button(page, EDIT_ANSWER)).toHaveCount(1);
        await expect(editors(page)).toHaveCount(0);
        await expect(page.getByRole('heading', { name: WRITE_HEADING })).toHaveCount(0);
    });
});

test.describe('20·21·22. 제출한 문제', () => {
    test('20. 열면 GET answers/me의 내용이 h2 "내 답변" 아래, "답변 수정하기"', async ({ page }) => {
        await open(page, { answers: [myAnswer()] });
        const heading = page.getByRole('heading', { level: 2, name: MY_HEADING, exact: true });
        await expect(heading).toBeVisible();
        const content = cardOf(page, MY_HEADING).getByText(MY_TEXT);
        await expect(content).toBeVisible();
        expect((await box(content)).y, '제목 아래').toBeGreaterThan((await box(heading)).y);
        await expect(button(page, EDIT_ANSWER)).toHaveCount(1);
        await expect(editors(page)).toHaveCount(0);
        expect((await backendCalls('GET', `/studies/${S}/deeps/${Q}/answers/me`)).length).toBeGreaterThan(0);
    });

    test('21. 수정하기: 지금 답변이 채워지고, 고쳐 제출하면 PATCH 한 번, Toast와 바뀐 내용', async ({ page }) => {
        await openEditing(page, true);
        await expect(editors(page)).toContainText(MY_TEXT);
        const sent = countRequests(page, 'PATCH', `${API}/answers/me`);
        await typeInEditor(page, editors(page), '가짜 고친 답변', true);
        await submitButton(page).click();
        await expectToast(page, UPDATED_TOAST);
        await expect(cardOf(page, MY_HEADING).getByText('가짜 고친 답변')).toBeVisible();
        await expect(page.getByText(MY_TEXT)).toHaveCount(0);
        await expect(editors(page)).toHaveCount(0);
        expect(sent).toHaveLength(1);
        const patches = await backendCalls('PATCH', `/studies/${S}/deeps/${Q}/answers/me`);
        expect(patches).toHaveLength(1);
        expect(Object.keys(patches[0].body as object)).toEqual(['content']);
        expect((patches[0].body as { content: string }).content).toContain('가짜 고친 답변');
        expect(await backendCalls('POST', `/studies/${S}/deeps/${Q}/answers`)).toEqual([]);
    });

    test('22. 수정 중 "취소"를 누르면 요청 없이 이전 답변 보기로', async ({ page }) => {
        await openEditing(page, true);
        const api = apiRequests(page);
        await typeInEditor(page, editors(page), '가짜 버릴 글', true);
        await button(page, CANCEL).click();
        await expect(editors(page)).toHaveCount(0);
        await expect(cardOf(page, MY_HEADING).getByText(MY_TEXT)).toBeVisible();
        await expect(page.getByText('가짜 버릴 글')).toHaveCount(0);
        await expect(button(page, EDIT_ANSWER)).toHaveCount(1);
        await page.waitForTimeout(500);
        expect(api.filter((r) => !r.startsWith('GET')), 'BFF 요청 없음').toEqual([]);
        expect(await backendCalls('PATCH', `/studies/${S}/deeps/${Q}/answers/me`)).toEqual([]);
        expect(await backendCalls('POST', `/studies/${S}/deeps/${Q}/answers`)).toEqual([]);
    });

    test('22. 첫 작성(미제출)에는 "취소"가 없다', async ({ page }) => {
        await openEditing(page, false);
        await typeInEditor(page, editors(page), '가짜 글');
        await expect(button(page, CANCEL)).toHaveCount(0);
    });
});

test.describe('23. 제출·수정 실패', () => {
    for (const c of [
        { name: '제출', submitted: false, key: POST_KEY, fallback: SUBMIT_FAILED, message: '제한 시간이 지나 답변을 제출할 수 없습니다.' },
        { name: '수정', submitted: true, key: PATCH_KEY, fallback: UPDATE_FAILED, message: '제한 시간이 지나 답변을 수정할 수 없습니다.' },
    ]) {
        test(`${c.name}: 백엔드 message가 버튼 바로 위 role="alert", 내용 남고 버튼 다시 켜짐`, async ({ page }) => {
            await openEditing(page, c.submitted);
            await patchFakes({ errors: { [c.key]: nest(403, c.message) } });
            await typeInEditor(page, editors(page), '가짜 실패할 답변', true);
            await submitButton(page).click();
            await expectAlertAbove(page, submitButton(page), c.message);
            await expect(editors(page)).toContainText('가짜 실패할 답변');
            await expect(submitButton(page)).toBeEnabled();
            await expect(page.getByText(c.submitted ? UPDATED_TOAST : SUBMITTED_TOAST, { exact: true })).toHaveCount(0);
        });

        test(`${c.name}: message가 없으면 기본 문구`, async ({ page }) => {
            await openEditing(page, c.submitted);
            await patchFakes({ errors: { [c.key]: nest(500) } });
            await typeInEditor(page, editors(page), '가짜 실패할 답변', true);
            await submitButton(page).click();
            await expectAlertAbove(page, submitButton(page), c.fallback);
            await expect(editors(page)).toContainText('가짜 실패할 답변');
            await expect(submitButton(page)).toBeEnabled();
        });
    }
});

test.describe('24. 내 답변을 읽지 못하면', () => {
    test('답변 Card에 오류 문구와 다시 시도, 빈 편집기 없음. 다시 시도하면 내 답변', async ({ page }) => {
        await resetFakes(fakes({ answers: [myAnswer()], extra: { errors: { [MY_KEY]: nest(500) } } }));
        await signIn(page);
        await page.goto(QUIZ);
        await expect(h1(page)).toBeVisible();
        await expect(text(page, MY_LOAD_FAILED)).toHaveCount(1);
        await expect(button(page, RETRY)).toHaveCount(1);
        await expect(editors(page)).toHaveCount(0);
        await expect(submitButton(page)).toHaveCount(0);
        await patchFakes({ errors: { [MY_KEY]: null } });
        await clickUntilVisible(button(page, RETRY), page.getByText(MY_TEXT));
        await expect(button(page, EDIT_ANSWER)).toHaveCount(1);
        await expect(text(page, MY_LOAD_FAILED)).toHaveCount(0);
    });
});

// ═════════════════════════════════════════════════════════════
// 마감 순간(풀이자)
// ═════════════════════════════════════════════════════════════
test.describe('25. 편집 중 마감되면 한 번 자동 제출', () => {
    test('미제출: 편집기 글을 POST 한 번, "내 답변"으로 보인다', async ({ page }) => {
        test.setTimeout(60_000);
        await openEditing(page, false, 15 * SEC);
        await typeInEditor(page, editors(page), '가짜 자동 제출 답변');
        await expect(text(page, CLOSED)).toHaveCount(1, { timeout: 25_000 });
        await expect(cardOf(page, MY_HEADING).getByText('가짜 자동 제출 답변')).toBeVisible({ timeout: 10_000 });
        await page.waitForTimeout(3_000);
        const posts = await backendCalls('POST', `/studies/${S}/deeps/${Q}/answers`);
        expect(posts).toHaveLength(1);
        expect((posts[0].body as { content: string }).content).toContain('가짜 자동 제출 답변');
        expect(await backendCalls('PATCH', `/studies/${S}/deeps/${Q}/answers/me`)).toEqual([]);
    });

    test('제출함(수정 중): 편집기 글을 PATCH 한 번, "내 답변"으로 보인다', async ({ page }) => {
        test.setTimeout(60_000);
        await openEditing(page, true, 15 * SEC);
        await typeInEditor(page, editors(page), '가짜 자동 수정 답변', true);
        await expect(text(page, CLOSED)).toHaveCount(1, { timeout: 25_000 });
        await expect(cardOf(page, MY_HEADING).getByText('가짜 자동 수정 답변')).toBeVisible({ timeout: 10_000 });
        await page.waitForTimeout(3_000);
        const patches = await backendCalls('PATCH', `/studies/${S}/deeps/${Q}/answers/me`);
        expect(patches).toHaveLength(1);
        expect((patches[0].body as { content: string }).content).toContain('가짜 자동 수정 답변');
        expect(await backendCalls('POST', `/studies/${S}/deeps/${Q}/answers`)).toEqual([]);
    });

    test('편집기가 비어 있으면 요청이 없다', async ({ page }) => {
        test.setTimeout(60_000);
        await openEditing(page, false, 10 * SEC);
        await expect(text(page, CLOSED)).toHaveCount(1, { timeout: 25_000 });
        await page.waitForTimeout(3_000);
        expect(await backendCalls('POST', `/studies/${S}/deeps/${Q}/answers`)).toEqual([]);
        expect(await backendCalls('PATCH', `/studies/${S}/deeps/${Q}/answers/me`)).toEqual([]);
    });
});

test.describe('26. 보는 동안 마감되면(풀이자) 새로고침 없이 바뀐다', () => {
    test('편집 영역·힌트 보기·안내 글이 사라지고 힌트·공식 해설 상자와 멤버 답변 Card가 나타난다', async ({ page }) => {
        test.setTimeout(60_000);
        await open(page, { q: quiz({ expiresIn: 12 * SEC }), answers: [answerA(), answerB()] });
        await expect(editors(page)).toHaveCount(1);
        await expect(button(page, HINT_SHOW)).toHaveCount(1);
        await expect(text(page, NOTICE)).toHaveCount(1);
        await mark(page);
        await expect(text(page, CLOSED)).toHaveCount(1, { timeout: 25_000 });
        await expect(editors(page)).toHaveCount(0);
        await expect(hintToggle(page)).toHaveCount(0);
        await expect(text(page, NOTICE)).toHaveCount(0);
        const card = problemCard(page);
        await expect(text(card, SOLUTION_TITLE)).toHaveCount(1, { timeout: 10_000 });
        await expect(card.getByText(SOLUTION)).toBeVisible();
        await expect(text(card, '힌트')).toHaveCount(1);
        await expect(card.getByText(HINT)).toBeVisible();
        await expect(page.getByRole('heading', { level: 2, name: MEMBERS_HEADING, exact: true })).toBeVisible({ timeout: 10_000 });
        await expect(cardOf(page, MEMBERS_HEADING).getByText(A_TEXT)).toBeVisible();
        await expect(cardOf(page, MEMBERS_HEADING).getByText(B_TEXT)).toBeVisible();
        expect(await isMarked(page), '새로고침 없음').toBe(true);
    });
});

// ═════════════════════════════════════════════════════════════
// 풀이자, 마감 후
// ═════════════════════════════════════════════════════════════
test.describe('27. 문제 Card 아래 힌트·공식 해설 상자', () => {
    test('힌트가 있으면 "힌트" 상자와 "공식 해설" 상자, "힌트 보기" 없음', async ({ page }) => {
        await open(page, { q: expired(), answers: [answerA()] });
        const card = problemCard(page);
        await expect(text(card, '힌트')).toHaveCount(1);
        await expect(card.getByText(HINT)).toBeVisible();
        await expect(text(card, SOLUTION_TITLE)).toHaveCount(1);
        await expect(card.getByText(SOLUTION)).toBeVisible();
        expect((await box(card.getByText(HINT))).y, '본문 아래').toBeGreaterThan((await box(card.getByText(BODY))).y);
        await expect(hintToggle(page)).toHaveCount(0);
    });

    test('힌트가 없으면 "힌트" 상자 없이 "공식 해설"만', async ({ page }) => {
        await open(page, { q: expired({ hint: null }), answers: [answerA()] });
        const card = problemCard(page);
        await expect(text(card, SOLUTION_TITLE)).toHaveCount(1);
        await expect(text(page, '힌트')).toHaveCount(0);
    });
});

test.describe('28. aside 내 답변(마감 후)', () => {
    test('제출했으면 h2 "내 답변"과 내용, 편집 영역·"답변 수정하기" 없음', async ({ page }) => {
        await open(page, { q: expired(), answers: [myAnswer(), answerA()] });
        await expect(page.getByRole('heading', { level: 2, name: MY_HEADING, exact: true })).toBeVisible();
        await expect(cardOf(page, MY_HEADING).getByText(MY_TEXT)).toBeVisible();
        await expect(editors(page)).toHaveCount(0);
        await expect(page.getByRole('button', { name: EDIT_ANSWER })).toHaveCount(0);
        await expect(submitButton(page)).toHaveCount(0);
    });

    test('제출하지 않았으면 "제출한 답변이 없어요."', async ({ page }) => {
        await open(page, { q: expired(), answers: [answerA()] });
        await expect(page.getByRole('heading', { level: 2, name: MY_HEADING, exact: true })).toBeVisible();
        await expect(cardOf(page, MY_HEADING).getByText(NO_MY_ANSWER, { exact: true })).toBeVisible();
        await expect(editors(page)).toHaveCount(0);
    });
});

test.describe('29. 멤버 답변 Card(풀이자): 다른 멤버 답변, 내 답변은 맨 위·추천 버튼 대신 글(질문 2)', () => {
    test('닉네임·본문, 보조 글, 순서는 내 답변 → 백엔드 순서, 내 답변은 "내 답변" 표시와 "추천 3" 글', async ({ page }) => {
        await open(page, { q: expired(), answers: [myAnswer(), answerA(), answerB()] });
        const card = cardOf(page, MEMBERS_HEADING);
        await expect(card).toBeVisible();
        await expect(text(card, MEMBERS_SUB)).toHaveCount(1);
        const mine = memberItem(card, ME.nickname, MY_TEXT);
        const a = memberItem(card, '다른멤버가', A_TEXT);
        const b = memberItem(card, '다른멤버나', B_TEXT);
        for (const [name, item, t] of [
            ['내 답변', mine, MY_TEXT],
            ['가', a, A_TEXT],
            ['나', b, B_TEXT],
        ] as const) {
            await expect(item, name).toBeVisible();
            await expect(item.getByText(t)).toBeVisible();
        }
        const ys = [(await box(mine)).y, (await box(b)).y, (await box(a)).y];
        expect(ys, '내 답변 → 나(먼저 제출) → 가').toEqual([...ys].sort((x, y) => x - y));
        await expect(text(mine, MY_HEADING)).toHaveCount(1);
        // #190(3-9): 내 답변 항목의 버튼은 내 프로필 하나뿐(추천 버튼 없음)
        await expect(mine.getByRole('button')).toHaveCount(1);
        await expect(button(mine, `${ME.nickname} 프로필 보기`)).toHaveCount(1);
        await expect(mine.getByText(/추천\s*3/)).toBeVisible();
        await expect(recommendButtons(a)).toHaveCount(1);
        await expect(recommendButtons(b)).toHaveCount(1);
        await expect(recommendButtons(card)).toHaveCount(2);
    });

    test('answers/me에 recommendCount가 없으면(배포 전 백엔드) 수를 숨긴다', async ({ page }) => {
        await open(page, { q: expired(), answers: [myAnswer(), answerA()], extra: { myRecommendCount: false } });
        const card = cardOf(page, MEMBERS_HEADING);
        const mine = memberItem(card, ME.nickname, MY_TEXT);
        await expect(mine).toBeVisible();
        await expect(text(mine, MY_HEADING)).toHaveCount(1);
        // #190(3-9): 내 답변 항목의 버튼은 내 프로필 하나뿐(추천 버튼 없음)
        await expect(mine.getByRole('button')).toHaveCount(1);
        await expect(button(mine, `${ME.nickname} 프로필 보기`)).toHaveCount(1);
        const t = await visibleText(mine);
        expect(t).not.toMatch(/추천\s*\d/);
        expect(t).not.toMatch(/undefined|NaN|null/);
        expect((await box(mine)).y, '그래도 맨 위').toBeLessThan((await box(memberItem(card, '다른멤버가', A_TEXT))).y);
    });

    test('제출하지 않았으면 내 답변 항목이 없다', async ({ page }) => {
        await open(page, { q: expired(), answers: [answerA(), answerB()] });
        const card = cardOf(page, MEMBERS_HEADING);
        await expect(card.getByText(A_TEXT)).toBeVisible();
        await expect(text(card, MY_HEADING)).toHaveCount(0);
        await expect(text(card, ME.nickname)).toHaveCount(0);
    });
});

// ═════════════════════════════════════════════════════════════
// 추천(마감 후, 풀이자·출제자 공통)
// ═════════════════════════════════════════════════════════════
test.describe('30. 추천 버튼과 눌림 상태', () => {
    for (const who of ['풀이자', '출제자'] as const) {
        test(`${who}: 답변마다 "추천 N", 추천한 답변은 aria-pressed=true, 아니면 false`, async ({ page }) => {
            await open(page, {
                q: expired({ mine: who === '출제자' }),
                answers: [answerA(['user-4', ME.id]), answerB([])],
            });
            const card = cardOf(page, MEMBERS_HEADING);
            const a = recommendButtons(memberItem(card, '다른멤버가', A_TEXT));
            const b = recommendButtons(memberItem(card, '다른멤버나', B_TEXT));
            await expect(a).toHaveAccessibleName('추천 2');
            await expect(a).toHaveAttribute('aria-pressed', 'true');
            await expect(b).toHaveAccessibleName('추천 0');
            await expect(b).toHaveAttribute('aria-pressed', 'false');
        });
    }
});

test.describe('31. 추천 누르기', () => {
    test('바로 눌림·N+1, 요청 중 꺼져 두 번 눌러도 한 번, 응답의 수로 맞춤. 다시 누르면 해제·N−1', async ({ page }) => {
        await open(page, { q: expired(), answers: [answerA(['user-4']), answerB()] });
        const card = cardOf(page, MEMBERS_HEADING);
        const like = recommendButtons(memberItem(card, '다른멤버가', A_TEXT));
        await expect(like).toHaveAccessibleName('추천 1');
        await waitHydrated(like);
        const path = `${API}/answers/answer-a/like`;
        const sent = countRequests(page, 'POST', path);
        const { held, release } = await holdRequests(page, 'POST', path);
        await like.scrollIntoViewIfNeeded();
        const bb = await box(like);
        await page.mouse.dblclick(bb.x + bb.width / 2, bb.y + bb.height / 2);
        await expect.poll(() => held.length).toBe(1);
        await expect(like).toHaveAttribute('aria-pressed', 'true');
        await expect(like).toHaveAccessibleName('추천 2');
        await expect(like).toBeDisabled();
        await page.waitForTimeout(500);
        expect(sent, '요청 한 번').toHaveLength(1);
        // 그 사이 다른 멤버도 추천했다: 응답 수는 3
        await patchFakes({ answers: { [Q]: [answerA(['user-4', 'user-5']), answerB()] } });
        release();
        await expect(like).toHaveAccessibleName('추천 3');
        await expect(like).toHaveAttribute('aria-pressed', 'true');
        await expect(like).toBeEnabled();
        expect(await backendCalls('POST', `/studies/${S}/deeps/${Q}/answers/answer-a/like`)).toHaveLength(1);

        await like.click();
        await expect(like).toHaveAttribute('aria-pressed', 'false');
        await expect(like).toHaveAccessibleName('추천 2');
        await expect.poll(async () => (await backendCalls('POST', `/studies/${S}/deeps/${Q}/answers/answer-a/like`)).length).toBe(2);
        await page.waitForTimeout(500);
        await expect(like).toHaveAccessibleName('추천 2');
    });
});

test.describe('32. 추천 실패', () => {
    test('눌림·수가 되돌아가고 "추천하지 못했어요. …"가 role="alert"', async ({ page }) => {
        await open(page, { q: expired(), answers: [answerA(['user-4']), answerB()] });
        const card = cardOf(page, MEMBERS_HEADING);
        const like = recommendButtons(memberItem(card, '다른멤버가', A_TEXT));
        await waitHydrated(like);
        await patchFakes({ errors: { [likeKey('answer-a')]: nest(500) } });
        await like.click();
        await expect(page.getByRole('alert').filter({ hasText: LIKE_FAILED }).filter({ visible: true })).toHaveCount(1);
        await expect(like).toHaveAccessibleName('추천 1');
        await expect(like).toHaveAttribute('aria-pressed', 'false');
        await expect(like).toBeEnabled();
    });

    test('세션이 끝났으면(401) 기존 세션 만료 처리', async ({ page }) => {
        await open(page, { q: expired(), answers: [answerA(), answerB()] });
        const like = recommendButtons(memberItem(cardOf(page, MEMBERS_HEADING), '다른멤버가', A_TEXT));
        await waitHydrated(like);
        await patchFakes({ redis: { 'token:refresh-e2e': null }, accessTokens: [], refreshTokens: {}, rejectStatus: 401 });
        await like.click();
        await expect(page.getByText(SESSION_EXPIRED).filter({ visible: true }).first()).toBeVisible();
    });
});

test.describe('33·34·35. 멤버 답변 Card 상태', () => {
    for (const who of ['풀이자', '출제자'] as const) {
        test(`33. ${who}: 답변이 하나도 없으면 "아직 제출된 답변이 없어요."`, async ({ page }) => {
            await open(page, { q: expired({ mine: who === '출제자' }), answers: [] });
            await expect(cardOf(page, MEMBERS_HEADING).getByText(NO_ANSWERS, { exact: true })).toBeVisible();
        });
    }

    test('34. 목록을 읽지 못하면 Card 안 오류 문구와 다시 시도, 누르면 다시 읽는다', async ({ page }) => {
        await resetFakes(fakes({ q: expired(), answers: [answerA()], extra: { errors: { [LIST_KEY]: nest(500) } } }));
        await signIn(page);
        await page.goto(QUIZ);
        const card = cardOf(page, MEMBERS_HEADING);
        await expect(text(card, ANSWERS_LOAD_FAILED)).toHaveCount(1);
        await expect(button(card, RETRY)).toHaveCount(1);
        await patchFakes({ errors: { [LIST_KEY]: null } });
        await clickUntilVisible(button(card, RETRY), card.getByText(A_TEXT));
        await expect(text(card, ANSWERS_LOAD_FAILED)).toHaveCount(0);
    });

    test('35. 긴 답변의 펼침 버튼은 "펼치기"/"접기"와 aria-expanded', async ({ page }) => {
        const long = Array.from({ length: 40 }, (_, i) => `<p>가짜 긴 답변 ${i + 1}번째 줄</p>`).join('');
        await open(page, {
            q: expired(),
            answers: [answer('answer-long', 'user-3', '다른멤버가', long, [], 10)],
        });
        const item = memberItem(cardOf(page, MEMBERS_HEADING), '다른멤버가', '가짜 긴 답변 1번째 줄');
        const toggle = item.getByRole('button', { name: /^(펼치기|접기)$/ });
        await expect(toggle).toHaveCount(1);
        await expect(toggle).toHaveAccessibleName(EXPAND);
        await expect(toggle).toHaveAttribute('aria-expanded', 'false');
        await waitHydrated(toggle);
        await toggle.click();
        await expect(toggle).toHaveAccessibleName(COLLAPSE);
        await expect(toggle).toHaveAttribute('aria-expanded', 'true');
        await toggle.click();
        await expect(toggle).toHaveAccessibleName(EXPAND);
        await expect(toggle).toHaveAttribute('aria-expanded', 'false');
    });
});

// ═════════════════════════════════════════════════════════════
// 출제자, 마감 전
// ═════════════════════════════════════════════════════════════
test.describe('36. 출제자 마감 전: 등록한 힌트·해설, 편집·힌트 보기·추천 없음', () => {
    test('힌트가 있으면 "등록한 힌트"와 "등록한 해설"', async ({ page }) => {
        await open(page, { q: quiz({ mine: true }), answers: [answerA()] });
        const card = problemCard(page);
        await expect(text(card, OWN_HINT)).toHaveCount(1);
        await expect(card.getByText(HINT)).toBeVisible();
        await expect(text(card, OWN_SOLUTION)).toHaveCount(1);
        await expect(card.getByText(SOLUTION)).toBeVisible();
        await expect(editors(page)).toHaveCount(0);
        await expect(hintToggle(page)).toHaveCount(0);
        await expect(recommendButtons(page)).toHaveCount(0);
        await expect(page.getByRole('heading', { name: WRITE_HEADING })).toHaveCount(0);
    });

    test('힌트가 없으면 "등록한 해설"만', async ({ page }) => {
        await open(page, { q: quiz({ mine: true, hint: null }) });
        await expect(text(problemCard(page), OWN_SOLUTION)).toHaveCount(1);
        await expect(text(page, OWN_HINT)).toHaveCount(0);
    });
});

test.describe('37·38. 출제자 관리', () => {
    test('37. 답변이 없으면 "마감 전 · 풀이자 0명", "문제 수정하기"가 켜져 있고 누르면 주소 그대로 수정 화면', async ({ page }) => {
        await open(page, { q: quiz({ mine: true }) });
        const manage = cardOf(page, MANAGE_HEADING);
        await expect(manage.getByText(/^\s*마감 전\s*·\s*풀이자 0명\s*$/)).toBeVisible();
        const edit = button(manage, EDIT_QUIZ);
        await expect(edit).toHaveCount(1);
        await expect(edit).toBeEnabled();
        await waitHydrated(edit);
        await clickUntilVisible(edit, page.getByRole('heading', { level: 1, name: EDIT_QUIZ, exact: true }));
        await expect(page).toHaveURL(`${BROWSER_URL}${QUIZ}`);
    });

    test('37. N은 제출 현황 항목 수', async ({ page }) => {
        await open(page, { q: quiz({ mine: true }), answers: [answerA(), answerB()] });
        await expect(cardOf(page, MANAGE_HEADING).getByText(/^\s*마감 전\s*·\s*풀이자 2명\s*$/)).toBeVisible();
    });

    test('38. 답변이 있으면 꺼진 "풀이자가 있어 수정 불가", 수정 불가 문구가 설명으로 연결, 눌러도 안 열림', async ({ page }) => {
        await open(page, { q: quiz({ mine: true }), answers: [answerA()] });
        const manage = cardOf(page, MANAGE_HEADING);
        const locked = manage.getByRole('button', { name: EDIT_LOCKED, exact: true });
        await expect(locked).toHaveCount(1);
        await expect(locked).toBeDisabled();
        await expect(text(manage, HAS_ANSWERS)).toHaveCount(1);
        await expect(locked).toHaveAccessibleDescription(HAS_ANSWERS);
        await expect(page.getByRole('button', { name: EDIT_QUIZ, exact: true })).toHaveCount(0);
        await locked.click({ force: true });
        await page.waitForTimeout(1_000);
        await expect(page.getByRole('heading', { level: 1, name: EDIT_QUIZ })).toHaveCount(0);
        await expect(h1(page)).toBeVisible();
    });
});

test.describe('39. 제출 현황', () => {
    // 2026-12-03 결정 2: 이미지만 있는 답변은 "(이미지)" 대신 썸네일과 "이미지 N장"(39-2절에서 자세히 본다)
    test('제출한 멤버마다 닉네임과 태그 없는 미리보기, 이미지만이면 썸네일과 "이미지 1장"("(이미지)" 없음). 배지·정답·오답 없음', async ({
        page,
    }) => {
        await routeFakeImage(page);
        const rich = answer('answer-rich', 'user-3', '다른멤버가', '<p>가짜 <strong>굵은</strong> 미리보기</p>', [], 20);
        const image = answer('answer-img', 'user-4', '다른멤버나', `<p><img src="${FAKE_IMAGE_URL}"></p>`, [], 10);
        await open(page, { q: quiz({ mine: true }), answers: [rich, image] });
        const card = cardOf(page, SUBMISSIONS_HEADING);
        await expect(text(card, '다른멤버가')).toHaveCount(1);
        await expect(text(card, '다른멤버나')).toHaveCount(1);
        await expect(card.getByText('가짜 굵은 미리보기')).toBeVisible();
        await expect(text(card, IMAGE_ONLY)).toHaveCount(0);
        await expect(text(card, imageCount(1))).toHaveCount(1);
        await expect(card.locator(`img[src="${FAKE_IMAGE_URL}"]`).filter({ visible: true })).toHaveCount(1);
        const all = await visibleText(card);
        expect(all).not.toMatch(/<\/?(p|strong|img)/);
        for (const word of ['정답', '오답', '채점 대기', '채점']) expect(all, `"${word}"`).not.toContain(word);
        await expect(card.getByRole('button', { name: /정답|오답/ })).toHaveCount(0);
    });

    test('없으면 "아직 제출한 사람이 없어요."', async ({ page }) => {
        await open(page, { q: quiz({ mine: true }) });
        await expect(cardOf(page, SUBMISSIONS_HEADING).getByText(NO_SUBMISSIONS, { exact: true })).toBeVisible();
    });

    test('목록을 읽지 못하면 Card 안 오류 문구와 다시 시도, 관리 Card는 "마감 전"만', async ({ page }) => {
        await resetFakes(fakes({ q: quiz({ mine: true }), answers: [answerA()], extra: { errors: { [LIST_KEY]: nest(500) } } }));
        await signIn(page);
        await page.goto(QUIZ);
        const card = cardOf(page, SUBMISSIONS_HEADING);
        await expect(text(card, ANSWERS_LOAD_FAILED)).toHaveCount(1);
        await expect(button(card, RETRY)).toHaveCount(1);
        const manage = cardOf(page, MANAGE_HEADING);
        await expect(manage.getByText(/^\s*마감 전\s*$/)).toBeVisible();
        expect(await visibleText(manage)).not.toContain('풀이자 ');
        await patchFakes({ errors: { [LIST_KEY]: null } });
        await clickUntilVisible(button(card, RETRY), text(card, '다른멤버가'));
    });
});

// ─── 39-1. 제출 현황 항목 펼치기(docs/decisions.md 2026-12-02 PM 화면 확인 6번) ─────
// QA 해석:
// - 항목 버튼은 제출 현황 Card 안의 aria-expanded가 있는 버튼이고, 접근 가능한 이름에 닉네임이 들어가는 것으로 찾는다.
// - "답변 전체가 보인다"는 aria-controls가 가리키는 요소 안에 이미지(src 일치, 실제로 불러옴)·마지막 문단이 보이고,
//   overflow hidden·clip 조상에 잘리지 않는 것으로 본다(안쪽 스크롤은 허용).
// - 펼쳤을 때 미리보기가 남는지는 보지 않는다(조건에 없음). 접히면 전체 내용(이미지)은 Card에서 보이지 않아야 한다.
// - 가짜 이미지는 page.route로 1x1 PNG를 돌려준다(가짜 백엔드는 이미지를 주지 않는다).
const LONG_SUB_LINES = 30;
const longSubmission = () =>
    answer(
        'answer-long',
        'user-3',
        '다른멤버가',
        Array.from({ length: LONG_SUB_LINES }, (_, i) => `<p>가짜 긴 제출 ${i + 1}번째 줄</p>`).join(''),
        [],
        20,
    );
const imageSubmission = () =>
    answer('answer-img', 'user-4', '다른멤버나', `<p><img src="${FAKE_IMAGE_URL}"></p>`, [], 10);

const submissionToggles = (card: Locator) =>
    card.locator('button[aria-expanded], [role="button"][aria-expanded]').filter({ visible: true });
const submissionToggle = (card: Locator, nickname: string) =>
    card.getByRole('button', { name: new RegExp(nickname) }).filter({ visible: true });

/** 버튼의 aria-controls가 가리키는 요소(첫 id) */
async function controlledRegion(page: Page, toggle: Locator) {
    const ids = await toggle.getAttribute('aria-controls');
    expect(ids, 'aria-controls').toBeTruthy();
    const id = (ids ?? '').trim().split(/\s+/)[0];
    return page.locator(`[id="${id}"]`);
}

/**
 * 요소가 overflow hidden·clip 조상에 잘리지 않는다(화면 안으로 스크롤한 뒤).
 * scrollIntoView는 overflow hidden 상자도 스크립트로 스크롤하므로(사용자는 못 스크롤함),
 * hidden 조상은 스크롤이 0일 때의 위치로 본다.
 */
async function expectNotClipped(locator: Locator, what: string) {
    await locator.scrollIntoViewIfNeeded();
    const clippedBy = await locator.evaluate((el) => {
        const r = el.getBoundingClientRect();
        for (let a = el.parentElement; a && a !== document.documentElement; a = a.parentElement) {
            const s = getComputedStyle(a);
            const hides = (v: string) => v === 'hidden' || v === 'clip';
            if (!hides(s.overflowX) && !hides(s.overflowY)) continue;
            const b = a.getBoundingClientRect();
            const top = r.top + a.scrollTop;
            const bottom = r.bottom + a.scrollTop;
            const left = r.left + a.scrollLeft;
            const right = r.right + a.scrollLeft;
            if (top < b.top - 1 || bottom > b.bottom + 1 || left < b.left - 1 || right > b.right + 1)
                return `${a.tagName.toLowerCase()}.${a.className}`;
        }
        return null;
    });
    expect(clippedBy, `${what}이 잘리지 않음`).toBeNull();
}

/** 두 번째 가짜 이미지(첫 이미지와 구분) */
const FAKE_IMAGE_URL_2 = `${BACKEND_URL}/fake-images/qa-answer-2.png`;
/**
 * 가짜 이미지는 400x300 SVG로 준다(1x1이면 썸네일과 원래 크기를 크기로 가를 수 없다).
 * 주소 끝이 .png여도 img는 Content-Type으로 그린다.
 */
const FAKE_SVG = (fill: string) =>
    `<svg xmlns="http://www.w3.org/2000/svg" width="400" height="300"><rect width="400" height="300" fill="${fill}"/></svg>`;
async function routeFakeImage(page: Page) {
    await page.route(FAKE_IMAGE_URL, (route) =>
        route.fulfill({ status: 200, contentType: 'image/svg+xml', body: FAKE_SVG('#88aaff') }),
    );
    await page.route(FAKE_IMAGE_URL_2, (route) =>
        route.fulfill({ status: 200, contentType: 'image/svg+xml', body: FAKE_SVG('#ffaa88') }),
    );
}

/** 항목: 토글 버튼의 조상 중 aria-expanded 요소를 하나만 품은 가장 바깥 것(항목이 둘 이상일 때만 쓴다) */
const submissionItem = (toggle: Locator) =>
    toggle.locator('xpath=ancestor::*[count(descendant::*[@aria-expanded])=1][last()]');

/** 썸네일 "작다"의 기준(px): 원래 크기(400x300)나 Card 폭으로 그린 이미지와 가른다 */
const THUMB_MAX = 96;

/** 접힌 항목: 첫 이미지 썸네일(작게) 하나와 "이미지 N장", "(이미지)" 없음, 원래 크기 이미지 없음 */
async function expectCollapsedImages(item: Locator, firstSrc: string, n: number) {
    await expect(text(item, IMAGE_ONLY)).toHaveCount(0);
    await expect(text(item, imageCount(n))).toHaveCount(1);
    const imgs = item.locator('img').filter({ visible: true });
    await expect(imgs, '보이는 이미지는 썸네일 하나').toHaveCount(1);
    await expect(imgs).toHaveAttribute('src', firstSrc);
    const b = await box(imgs);
    expect(b.width, '썸네일 폭').toBeLessThanOrEqual(THUMB_MAX);
    expect(b.height, '썸네일 높이').toBeLessThanOrEqual(THUMB_MAX);
    expect(b.width * b.height, '썸네일이 보이는 크기').toBeGreaterThan(16 * 16 - 1);
}

/** 펼친 항목: 썸네일·"이미지 N장"이 사라지고, 보이는 이미지는 모두 aria-controls 요소 안의 원래 이미지 */
async function expectExpandedImages(page: Page, toggle: Locator, srcs: string[]) {
    const item = submissionItem(toggle);
    await expect(item.getByText(/^이미지 \d+장$/).filter({ visible: true })).toHaveCount(0);
    const region = await controlledRegion(page, toggle);
    for (const src of srcs) {
        const img = region.locator(`img[src="${src}"]`);
        await expect(img).toHaveCount(1);
        await expect(img).toBeVisible();
        expect((await box(img)).width, '펼친 이미지는 썸네일보다 크다').toBeGreaterThan(THUMB_MAX);
    }
    const outside = await item.locator('img').evaluateAll(
        (els, regionId) =>
            els.filter((el) => {
                const r = el.getBoundingClientRect();
                return r.width > 0 && r.height > 0 && !el.closest(`[id="${regionId}"]`);
            }).length,
        (await toggle.getAttribute('aria-controls'))?.trim().split(/\s+/)[0] ?? '',
    );
    expect(outside, '펼치면 썸네일이 없다').toBe(0);
}

/** 접힌 글 미리보기: 보이는 줄이 2줄이고(넘치는 글이 잘림), 말줄임(line-clamp·text-overflow 또는 "…")이 있다 */
async function expectTwoLinePreview(item: Locator, firstWords: string) {
    const preview = item.getByText(new RegExp(firstWords)).filter({ visible: true }).first();
    await expect(preview).toBeVisible();
    const m = await preview.evaluate((el) => {
        const er = el.getBoundingClientRect();
        // 잘라 보이는 상자: 자기 또는 overflow가 visible이 아닌 가장 가까운 조상(버튼 안까지)
        let clipEl: Element = el;
        for (let a: Element | null = el; a && a.tagName !== 'BUTTON' && a.tagName !== 'LI'; a = a.parentElement) {
            const s = getComputedStyle(a);
            if (s.overflowY !== 'visible') {
                clipEl = a;
                break;
            }
        }
        const cr = clipEl.getBoundingClientRect();
        const range = document.createRange();
        range.selectNodeContents(el);
        const tops = new Set<number>();
        let hiddenLines = 0;
        for (const r of range.getClientRects()) {
            if (r.width < 1 || r.height < 1) continue;
            if (r.top >= cr.top - 1 && r.bottom <= cr.bottom + 1) tops.add(Math.round(r.top));
            else hiddenLines++;
        }
        const ellipsisStyle = (() => {
            for (let a: Element | null = el; a && a.tagName !== 'LI'; a = a.parentElement) {
                const s = getComputedStyle(a) as CSSStyleDeclaration & { webkitLineClamp?: string };
                if ((s.webkitLineClamp && s.webkitLineClamp !== 'none') || s.textOverflow === 'ellipsis') return true;
            }
            return false;
        })();
        return {
            visibleLines: tops.size,
            hiddenLines,
            ellipsis: ellipsisStyle || /…|\.\.\.$/.test((el as HTMLElement).innerText.trim()),
            height: er.height,
        };
    });
    expect(m.visibleLines, '보이는 미리보기 줄 수').toBe(2);
    expect(m.hiddenLines, '넘치는 글은 잘림').toBeGreaterThan(0);
    expect(m.ellipsis, '말줄임').toBe(true);
}

/** 버튼 안에 "펼쳐 보기"/"접기" 글과 화살표(보이는 svg) */
async function expectToggleLabel(toggle: Locator, expanded: boolean) {
    await expect(text(toggle, expanded ? SUB_COLLAPSE : SUB_EXPAND)).toHaveCount(1);
    await expect(text(toggle, expanded ? SUB_EXPAND : SUB_COLLAPSE)).toHaveCount(0);
    await expect(toggle.locator('svg').filter({ visible: true }), '화살표').not.toHaveCount(0);
}

async function expectImageShown(region: Locator) {
    const img = region.locator(`img[src="${FAKE_IMAGE_URL}"]`);
    await expect(img).toHaveCount(1);
    await expect(img).toBeVisible();
    await expect.poll(() => img.evaluate((el) => (el as HTMLImageElement).naturalWidth), { message: '이미지 불러옴' }).toBeGreaterThan(0);
    await expectNotClipped(img, '이미지');
}

test.describe('39-1. 제출 현황 항목 펼치기', () => {
    for (const when of ['마감 전', '마감 후'] as const) {
        const q = () => (when === '마감 전' ? quiz({ mine: true }) : expired({ mine: true }));

        test(`${when}: 항목은 닉네임 이름의 aria-expanded=false 버튼, 미리보기가 보이고 전체 내용은 없다`, async ({ page }) => {
            await routeFakeImage(page);
            await open(page, { q: q(), answers: [longSubmission(), imageSubmission()] });
            const card = cardOf(page, SUBMISSIONS_HEADING);
            await expect(submissionToggles(card)).toHaveCount(2);
            for (const nickname of ['다른멤버가', '다른멤버나']) {
                const t = submissionToggle(card, nickname);
                await expect(t, `${nickname} 버튼`).toHaveCount(1);
                await expect(t).toHaveAccessibleName(new RegExp(nickname));
                await expect(t).toHaveAttribute('aria-expanded', 'false');
            }
            // 2026-12-03 결정 2: "(이미지)" 대신 썸네일과 "이미지 1장"(원래 크기 이미지는 없음)
            await expectCollapsedImages(submissionItem(submissionToggle(card, '다른멤버나')), FAKE_IMAGE_URL, 1);
            await expect(card.getByText(/가짜 긴 제출 1번째 줄/).first()).toBeVisible();
        });

        test(`${when}: 이미지 답변을 누르면 aria-expanded=true, aria-controls 요소 안에 그 이미지. 다시 누르면 접히고 썸네일과 "이미지 1장"`, async ({
            page,
        }) => {
            await routeFakeImage(page);
            await open(page, { q: q(), answers: [longSubmission(), imageSubmission()] });
            const card = cardOf(page, SUBMISSIONS_HEADING);
            const t = submissionToggle(card, '다른멤버나');
            await expect(t).toHaveCount(1);
            await waitHydrated(t);
            await t.click();
            await expect(t).toHaveAttribute('aria-expanded', 'true');
            const region = await controlledRegion(page, t);
            await expect(region).toHaveCount(1);
            await expectImageShown(region);
            // 접기
            await t.click();
            await expect(t).toHaveAttribute('aria-expanded', 'false');
            await expectCollapsedImages(submissionItem(t), FAKE_IMAGE_URL, 1);
        });

        test(`${when}: 긴 글 답변을 누르면 aria-controls 요소 안에 전체 글(마지막 줄까지 잘리지 않음)`, async ({ page }) => {
            await routeFakeImage(page);
            await open(page, { q: q(), answers: [longSubmission(), imageSubmission()] });
            const card = cardOf(page, SUBMISSIONS_HEADING);
            const t = submissionToggle(card, '다른멤버가');
            await expect(t).toHaveCount(1);
            await waitHydrated(t);
            await t.click();
            await expect(t).toHaveAttribute('aria-expanded', 'true');
            const region = await controlledRegion(page, t);
            await expect(region).toHaveCount(1);
            const shown = await visibleText(region);
            for (let i = 1; i <= LONG_SUB_LINES; i++) expect(shown, `${i}번째 줄`).toContain(`가짜 긴 제출 ${i}번째 줄`);
            const last = region.getByText(`가짜 긴 제출 ${LONG_SUB_LINES}번째 줄`, { exact: true });
            await expect(last).toBeVisible();
            await expectNotClipped(last, '마지막 줄');
            expect(shown).not.toMatch(/<\/?p>/);
        });

        test(`${when}: 두 항목은 따로 펼친다(하나를 펼쳐도 다른 하나는 접힌 그대로)`, async ({ page }) => {
            await routeFakeImage(page);
            await open(page, { q: q(), answers: [longSubmission(), imageSubmission()] });
            const card = cardOf(page, SUBMISSIONS_HEADING);
            const img = submissionToggle(card, '다른멤버나');
            const long = submissionToggle(card, '다른멤버가');
            await expect(img).toHaveCount(1);
            await expect(long).toHaveCount(1);
            await waitHydrated(img);
            await img.click();
            await expect(img).toHaveAttribute('aria-expanded', 'true');
            await page.waitForTimeout(300);
            await expect(long).toHaveAttribute('aria-expanded', 'false');
            await expect(card.getByText(`가짜 긴 제출 ${LONG_SUB_LINES}번째 줄`, { exact: true }).filter({ visible: true })).toHaveCount(0);
            await long.click();
            await expect(long).toHaveAttribute('aria-expanded', 'true');
            await expect(img).toHaveAttribute('aria-expanded', 'true');
            await expectImageShown(await controlledRegion(page, img));
            await expect((await controlledRegion(page, long)).getByText(`가짜 긴 제출 ${LONG_SUB_LINES}번째 줄`, { exact: true })).toBeVisible();
            // 하나만 접기
            await img.click();
            await expect(img).toHaveAttribute('aria-expanded', 'false');
            await expect(long).toHaveAttribute('aria-expanded', 'true');
            await expectCollapsedImages(submissionItem(img), FAKE_IMAGE_URL, 1);
        });
    }

    for (const s of STATES.filter((x) => x.name.startsWith('풀이자'))) {
        test(`${s.name}: 풀이자 화면에는 제출 현황이 없다`, async ({ page }) => {
            await open(page, { q: s.q(), answers: [...s.answers(), imageSubmission()] });
            await expect(page.getByRole('heading', { name: SUBMISSIONS_HEADING })).toHaveCount(0);
            await expect(text(page, SUBMISSIONS_HEADING)).toHaveCount(0);
        });
    }
});

// ─── 39-2. 접힌 항목 미리보기(docs/decisions.md 2026-12-03 PM 화면 확인 후속 1·2) ─────
// QA 해석:
// - "2줄"은 미리보기 글 요소에서 잘라 보이는 상자 안에 들어오는 줄(글자 범위의 줄 위치)이 2개이고, 상자 밖으로 넘친 줄이 있는 것으로 본다.
// - 말줄임은 미리보기 글 요소나 그 조상(항목 안)의 line-clamp·text-overflow: ellipsis, 또는 글 끝 "…"로 본다.
// - "펼쳐 보기"/"접기"는 버튼 안의 보이는 글(정확히 일치), 화살표는 버튼 안의 보이는 svg로 본다.
// - 썸네일은 항목 안의 보이는 img 하나로, src가 답변 첫 img의 src이고 가로·세로 96px 이하(16x16 이상)다.
//   원래 이미지는 400x300 SVG라 원래 크기나 Card 폭으로 그리면 96px을 넘는다.
// - 펼치면 항목 안에 "이미지 N장"이 보이지 않고, 보이는 img는 모두 aria-controls 요소 안에 있다(썸네일 없음).
const mixedSubmission = () =>
    answer(
        'answer-mix',
        'user-5',
        '다른멤버다',
        `<p>가짜 글과 그림 답변</p><p><img src="${FAKE_IMAGE_URL_2}"></p><p>가짜 둘째 문단</p><p><img src="${FAKE_IMAGE_URL}"></p>`,
        [],
        5,
    );

test.describe('39-2. 제출 현황 접힌 항목: 2줄 미리보기, "펼쳐 보기"/"접기", 썸네일과 "이미지 N장"', () => {
    const subs = () => [longSubmission(), imageSubmission(), mixedSubmission()];

    for (const when of ['마감 전', '마감 후'] as const) {
        const q = () => (when === '마감 전' ? quiz({ mine: true }) : expired({ mine: true }));

        test(`${when}: 긴 글 미리보기는 2줄이고 넘치면 말줄임, 모든 항목 버튼 안에 "펼쳐 보기"와 화살표`, async ({ page }) => {
            await routeFakeImage(page);
            await open(page, { q: q(), answers: subs() });
            const card = cardOf(page, SUBMISSIONS_HEADING);
            await expect(submissionToggles(card)).toHaveCount(3);
            const long = submissionToggle(card, '다른멤버가');
            await expectTwoLinePreview(submissionItem(long), '가짜 긴 제출 1번째 줄');
            for (const nickname of ['다른멤버가', '다른멤버나', '다른멤버다']) {
                await expectToggleLabel(submissionToggle(card, nickname), false);
            }
        });

        test(`${when}: 이미지가 있으면 첫 이미지 썸네일과 "이미지 N장", 글도 있으면 글 미리보기와 함께, "(이미지)" 없음`, async ({ page }) => {
            await routeFakeImage(page);
            await open(page, { q: q(), answers: subs() });
            const card = cardOf(page, SUBMISSIONS_HEADING);
            await expect(text(card, IMAGE_ONLY)).toHaveCount(0);
            // 이미지만
            await expectCollapsedImages(submissionItem(submissionToggle(card, '다른멤버나')), FAKE_IMAGE_URL, 1);
            // 글 + 이미지 2장(첫 이미지는 두 번째 가짜 이미지)
            const mixItem = submissionItem(submissionToggle(card, '다른멤버다'));
            await expectCollapsedImages(mixItem, FAKE_IMAGE_URL_2, 2);
            await expect(mixItem.getByText(/가짜 글과 그림 답변/).filter({ visible: true }).first()).toBeVisible();
            // 글만: 썸네일·"이미지 N장" 없음
            const longItem = submissionItem(submissionToggle(card, '다른멤버가'));
            await expect(longItem.locator('img').filter({ visible: true })).toHaveCount(0);
            await expect(longItem.getByText(/^이미지 \d+장$/).filter({ visible: true })).toHaveCount(0);
        });
    }

    test('펼치면 "접기", 썸네일·"이미지 N장"이 사라지고 이미지 모두와 글 전체, 다시 접으면 "펼쳐 보기"와 썸네일', async ({ page }) => {
        await routeFakeImage(page);
        await open(page, { q: quiz({ mine: true }), answers: subs() });
        const card = cardOf(page, SUBMISSIONS_HEADING);
        const t = submissionToggle(card, '다른멤버다');
        await expect(t).toHaveCount(1);
        await waitHydrated(t);
        await t.click();
        await expect(t).toHaveAttribute('aria-expanded', 'true');
        await expectToggleLabel(t, true);
        await expectExpandedImages(page, t, [FAKE_IMAGE_URL_2, FAKE_IMAGE_URL]);
        const region = await controlledRegion(page, t);
        await expect(region.getByText('가짜 둘째 문단', { exact: true })).toBeVisible();
        // 다른 항목은 그대로 접힘
        await expectToggleLabel(submissionToggle(card, '다른멤버나'), false);
        await expectCollapsedImages(submissionItem(submissionToggle(card, '다른멤버나')), FAKE_IMAGE_URL, 1);
        // 다시 접기
        await t.click();
        await expect(t).toHaveAttribute('aria-expanded', 'false');
        await expectToggleLabel(t, false);
        await expectCollapsedImages(submissionItem(t), FAKE_IMAGE_URL_2, 2);
    });

    // QA 추가 경계 사례: 미리보기 글은 화면에 보이는 글과 같게 이어 붙인다.
    // 단어 중간의 서식(<strong>·<em>)에는 공백을 넣지 않고, 문단·줄바꿈 사이는 공백 하나로 본다.
    test('미리보기 글: 인라인 서식 사이에 공백이 생기지 않고, 문단·줄바꿈 사이는 공백 하나', async ({ page }) => {
        const styled = answer(
            'answer-styled',
            'user-3',
            '다른멤버가',
            '<p>가짜굵<strong>은글</strong>입니다</p><p>둘째<em>문단</em><br>셋째줄</p>',
            [],
            20,
        );
        await routeFakeImage(page);
        await open(page, { q: quiz({ mine: true }), answers: [styled, imageSubmission()] });
        const card = cardOf(page, SUBMISSIONS_HEADING);
        const item = submissionItem(submissionToggle(card, '다른멤버가'));
        const preview = item.getByText(/가짜굵/).filter({ visible: true }).first();
        await expect(preview).toBeVisible();
        expect(await visibleText(preview)).toBe('가짜굵은글입니다 둘째문단 셋째줄');
    });

    test('긴 글 답변도 펼치면 "접기", 다시 접으면 2줄 미리보기', async ({ page }) => {
        await routeFakeImage(page);
        await open(page, { q: quiz({ mine: true }), answers: subs() });
        const card = cardOf(page, SUBMISSIONS_HEADING);
        const t = submissionToggle(card, '다른멤버가');
        await expect(t).toHaveCount(1);
        await waitHydrated(t);
        await t.click();
        await expect(t).toHaveAttribute('aria-expanded', 'true');
        await expectToggleLabel(t, true);
        await t.click();
        await expect(t).toHaveAttribute('aria-expanded', 'false');
        await expectToggleLabel(t, false);
        await expectTwoLinePreview(submissionItem(t), '가짜 긴 제출 1번째 줄');
    });
});

// ═════════════════════════════════════════════════════════════
// 출제자, 마감 후
// ═════════════════════════════════════════════════════════════
test.describe('40. 출제자 마감 후', () => {
    test('수정 버튼·"마감 전 · 풀이자" 없음, "풀이 기간 종료", 제출 현황과 멤버 답변(추천 버튼)', async ({ page }) => {
        await open(page, { q: expired({ mine: true }), answers: [answerA(), answerB()] });
        const manage = cardOf(page, MANAGE_HEADING);
        await expect(manage).toBeVisible();
        await expect(text(manage, ENDED_BOX)).toHaveCount(1);
        await expect(page.getByRole('button', { name: EDIT_QUIZ })).toHaveCount(0);
        await expect(page.getByRole('button', { name: EDIT_LOCKED })).toHaveCount(0);
        await expect(page.getByText(/마감 전\s*·\s*풀이자/)).toHaveCount(0);
        await expect(cardOf(page, SUBMISSIONS_HEADING)).toBeVisible();
        const members = cardOf(page, MEMBERS_HEADING);
        await expect(members.getByText(A_TEXT)).toBeVisible();
        await expect(members.getByText(B_TEXT)).toBeVisible();
        await expect(recommendButtons(members)).toHaveCount(2);
        await expect(text(problemCard(page), OWN_SOLUTION)).toHaveCount(1);
    });
});

test.describe('41. 출제자가 보는 중에 마감되면', () => {
    test('새로고침 없이 수정 버튼이 사라지고 "풀이 기간 종료"와 멤버 답변 Card, GET answers 한 번 더', async ({ page }) => {
        test.setTimeout(60_000);
        await open(page, { q: quiz({ mine: true, expiresIn: 12 * SEC }) });
        const manage = cardOf(page, MANAGE_HEADING);
        await expect(button(manage, EDIT_QUIZ)).toHaveCount(1);
        await expect.poll(async () => (await backendCalls('GET', `/studies/${S}/deeps/${Q}/answers`)).length).toBe(1);
        await mark(page);
        // 마감 직전에 들어온 답변
        await patchFakes({ answers: { [Q]: [answerB()] } });
        await expect(text(page, CLOSED)).toHaveCount(1, { timeout: 25_000 });
        await expect(page.getByRole('button', { name: EDIT_QUIZ })).toHaveCount(0);
        await expect(text(manage, ENDED_BOX)).toHaveCount(1);
        const members = cardOf(page, MEMBERS_HEADING);
        await expect(members.getByText(B_TEXT)).toBeVisible({ timeout: 10_000 });
        await page.waitForTimeout(3_000);
        expect((await backendCalls('GET', `/studies/${S}/deeps/${Q}/answers`)).length, 'GET answers 한 번 더').toBe(2);
        expect(await isMarked(page), '새로고침 없음').toBe(true);
    });
});

// ═════════════════════════════════════════════════════════════
// BFF
// ═════════════════════════════════════════════════════════════
test.describe('42. BFF: 백엔드 message가 없으면 한국어 기본 문구, 상태 코드는 그대로', () => {
    const cookie = { Cookie: 'refresh_token=refresh-e2e' };
    const routes = [
        { method: 'GET', url: API, key: DETAIL_KEY, fallback: QUIZ_LOAD_FAILED },
        { method: 'GET', url: `${API}/answers`, key: LIST_KEY, fallback: ANSWERS_LOAD_FAILED },
        { method: 'GET', url: `${API}/answers/me`, key: MY_KEY, fallback: MY_LOAD_FAILED },
        { method: 'POST', url: `${API}/answers`, key: POST_KEY, fallback: SUBMIT_FAILED },
        { method: 'PATCH', url: `${API}/answers/me`, key: PATCH_KEY, fallback: UPDATE_FAILED },
        { method: 'POST', url: `${API}/answers/answer-a/like`, key: likeKey('answer-a'), fallback: LIKE_FAILED },
    ];
    const data = (method: string) => (method === 'GET' ? undefined : { content: '<p>가짜 답변</p>' });

    for (const r of routes) {
        for (const status of [500, 503]) {
            test(`${r.method} ${r.url}: 백엔드 ${status}(message 없음) → ${status}와 "${r.fallback}"`, async ({ request }) => {
                await resetFakes(fakes({ q: expired(), answers: [answerA()], extra: { errors: { [r.key]: nest(status) } } }));
                const res = await request.fetch(r.url, { method: r.method, data: data(r.method), headers: cookie });
                expect(res.status()).toBe(status);
                expect((await res.json()).message).toBe(r.fallback);
            });
        }

        test(`${r.method} ${r.url}: 백엔드 403 message는 상태와 함께 그대로`, async ({ request }) => {
            const message = '가짜 403 메시지';
            await resetFakes(fakes({ q: expired(), answers: [answerA()], extra: { errors: { [r.key]: nest(403, message) } } }));
            const res = await request.fetch(r.url, { method: r.method, data: data(r.method), headers: cookie });
            expect(res.status()).toBe(403);
            expect((await res.json()).message).toBe(message);
        });
    }

    test('GET answers/me: 내 답변이 없으면 백엔드 404를 그대로', async ({ request }) => {
        await resetFakes(fakes({ q: expired(), answers: [answerA()] }));
        const res = await request.get(`${API}/answers/me`, { headers: cookie });
        expect(res.status()).toBe(404);
        expect((await res.json()).message).toBe('아직 제출한 답변이 없습니다.');
    });

    test('GET answers/me: recommendCount를 그대로 전달한다', async ({ request }) => {
        await resetFakes(fakes({ q: expired(), answers: [myAnswer()] }));
        const res = await request.get(`${API}/answers/me`, { headers: cookie });
        expect(res.status()).toBe(200);
        expect(await res.json()).toMatchObject({ answerId: 'answer-mine', recommendCount: 3 });
    });
});
