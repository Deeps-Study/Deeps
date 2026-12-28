// 이슈 #158 5단계: 문제 출제·수정 화면 인수 테스트(구현 전에 완료 조건만 보고 씀)
//
// 근거: docs/stage5-frontend.md("정한 것" 질문 1~10, 완료 조건 30개), docs/decisions.md(2026-12-02 5단계 질문 확정),
// 백엔드 이슈 deeps-server #37(본문 deadline YYYY-MM-DD, 진행 중이 아닌 스터디 출제 403).
// 가짜 백엔드는 deepsBackend를 켜서 출제·수정 규칙(범위·권한·403 문구)을 흉내 낸다(support/fake-servers.mjs).
//
// 날짜: "한국 시간 오늘"은 서버·브라우저 어느 쪽에서 계산해도 같도록 실제 시계를 쓴다(브라우저 시계를 고정하지 않는다).
// 테스트 안에서 그때그때 한국 시간 오늘을 계산하고, 스터디 기간·마감 시각도 그 날짜 기준으로 만든다.
// (한국 시간 자정을 걸쳐 실행되는 테스트 하나는 틀릴 수 있다.)
//
// QA가 정한 해석(팀장 확인 필요):
// - 입력은 라벨 이름으로 찾는다: "문제 제목"·"문제 내용"·"힌트"·"마감 날짜"·"해설"(필수 * 는 읽히지 않아 이름에 없다).
//   편집기는 라벨에 연결된 요소가 편집 영역(contenteditable) 자체여야 한다.
// - 편집기 placeholder는 편집 영역 안의 data-placeholder(tiptap) 또는 ::before 글자로 본다.
// - "이전 화면"·"문제로 돌아가기"는 버튼 또는 링크(이름 정확히).
// - 마감 날짜 오류는 입력 뒤 포커스를 옮겨(Tab) 본다. "도움말 자리에"는 오류가 입력의 설명(aria-describedby)이고
//   오류가 보이는 동안 도움말 글이 보이지 않는 것으로 본다.
// - 실패 문구 "버튼 바로 위"는 role="alert"의 아래 끝이 버튼 위 끝보다 위이고 그 사이가 48px 이하인 것으로 본다.
// - "본문 폭이 920px을 넘지 않는다"는 1920px 화면에서 h1·카드·"문제 출제하기" 버튼(w-full) 폭이 모두 920 이하인 것으로 본다.
// - 불러오는 동안(24)은 가짜 백엔드의 문제 상세 응답을 늦춰 만든다. 그 사이 aria-busy="true" 영역과 sr-only "불러오는 중"이 있다.
// - 수정 불가(28)는 화면을 연 뒤 가짜 백엔드의 문제 상세를 바꿔 만든다(수정하기를 누르면 최신 정보를 읽는다).
// - BFF의 기본 문구는 한국어(한글 포함, 영어 "Failed" 아님)로 본다. 화면 문구는 질문 7 그대로다.
// - 이슈 #172: 마감 날짜는 input[type=date] 대신 스터디 만들기와 같은 달력으로 고른다(support/deadline.ts). 범위는 지금 규칙
//   (한국 시간 오늘 ~ min(오늘+6일, 스터디 종료일)) 그대로이고, 범위 밖 날짜 칸은 고를 수 없다(꺼짐). 직접 입력이 없어
//   10번(범위 밖 직접 입력 오류)은 "범위 밖 칸은 눌러도 바뀌지 않는다"로 바꿨다. 칸의 값은 보이는 날짜 글로 본다.
//   required는 버튼에 줄 수 없어 마감 날짜는 라벨(legend)의 * 표시만 본다.
// - 30번(배너 → 출제 화면, 옛 주소 이동)은 study-page.spec.ts 12절과 quiz-routes.spec.ts 4·5절이 본다.
import type { Locator, Page } from '@playwright/test';
import { test, expect } from './support/browser';
import { BACKEND_URL, BROWSER_URL } from './support/env';
import { patchFakes, readFakes, resetFakes, type FakeState } from './support/fakes';
import { clickUntilVisible } from './support/home';
import { anyShown, control, dateRe, member, signIn } from './support/study';
import { dayCell, deadlineField, deadlineText, isDayBlocked, openDeadlineCalendar, pickDeadline, showMonth } from './support/deadline';

const S = 'study-1';
const Q = 'deeps-1';
const STUDY = `/study/${S}`;
const CREATE = `${STUDY}/create-quiz`;
const QUIZ = `${STUDY}/quiz/${Q}`;
const STUDY_TITLE = '가짜 출제 스터디';

// ─── 문구(docs/stage5-frontend.md) ─────────────────────────────
const CREATE_HEADING = '문제 출제하기';
const SUBMIT = '문제 출제하기';
const EDIT_HEADING = '문제 수정하기';
const SAVE = '수정 내용 저장하기';
const BACK = '이전 화면';
const BACK_TO_QUIZ = '문제로 돌아가기';
const TITLE_PH = '핵심이 잘 드러나는 제목을 입력하세요.';
const HINT_PH = '풀이의 방향을 알려주세요.';
const DESC_PH = '마크다운 문법을 사용할 수 있어요.';
const SOL_PH = '마감 후 공개될 정답 풀이를 작성하세요.';
const DEADLINE_HELP = '선택한 날짜의 자정(24:00)에 자동으로 마감됩니다.';
const CREATED_TOAST = '문제를 출제했어요.';
const UPDATED_TOAST = '문제를 수정했어요.';
const CREATE_FAILED = '문제를 출제하지 못했어요. 잠시 후 다시 시도해 주세요.';
const UPDATE_FAILED = '문제를 수정하지 못했어요. 잠시 후 다시 시도해 주세요.';
const NOT_MEMBER = '스터디 멤버만 문제를 출제할 수 있어요.';
const NOT_MINE = '출제자만 문제를 수정할 수 있어요.';
const HAS_ANSWERS = '한 명이라도 문제를 풀기 시작하면 문제를 수정할 수 없어요.';
const EXPIRED = '마감된 문제는 수정할 수 없어요.';
const BEFORE_START = '스터디가 시작되면 문제를 출제할 수 있어요.';
const ENDED = '종료된 스터디에서는 문제를 출제할 수 없어요.';
const SESSION_EXPIRED = '로그인 세션이 만료되었어요';
// 이슈 #170(3-2)부터 출제 화면에 유형 버튼 "객관식"이 생겨 옛 글 목록에서 뺐다.
const FORBIDDEN_WORDS = ['딥스', '제한 시간', '1 시간', '직접 입력', '취소', '확인', '코인', '현상금'];

// ─── 날짜(한국 시간) ───────────────────────────────────────────
const DAY = 24 * 60 * 60 * 1000;
const KST = 9 * 60 * 60 * 1000;
/** 시각의 한국 시간 날짜 YYYY-MM-DD */
const kstDate = (ms = Date.now()) => new Date(ms + KST).toISOString().slice(0, 10);
const addDays = (iso: string, n: number) => new Date(Date.parse(`${iso}T00:00:00Z`) + n * DAY).toISOString().slice(0, 10);
/** 고른 날짜의 마감 시각(질문 2): 한국 시간 23:59:59.999 */
const deadlineAt = (iso: string) => new Date(`${iso}T23:59:59.999+09:00`).toISOString();

// ─── 가짜 데이터 ───────────────────────────────────────────────
type StudyStatus = 'BEFORE_START' | 'IN_PROGRESS' | 'ENDED';

function studyDetail(status: StudyStatus = 'IN_PROGRESS', endDate?: string) {
    const today = kstDate();
    const periods: Record<StudyStatus, [string, string]> = {
        BEFORE_START: [addDays(today, 3), addDays(today, 60)],
        IN_PROGRESS: [addDays(today, -10), addDays(today, 30)],
        ENDED: [addDays(today, -60), addDays(today, -1)],
    };
    const [startDate, defaultEnd] = periods[status];
    return {
        id: S,
        title: STUDY_TITLE,
        description: '',
        rule: '',
        status,
        startDate,
        endDate: endDate ?? defaultEnd,
        currentMemberCount: 2,
        maxMemberCount: 10,
        tags: ['fake'],
        hasPassword: false,
        hostId: 'user-2',
        isHost: false,
    };
}

interface QuizOptions {
    mine?: boolean;
    hasAnswers?: boolean;
    /** 마감 시각(ISO). 기본은 한국 시간 오늘+2일 23:59:59.999 */
    expiredAt?: string;
    title?: string;
}

const ORIGINAL = {
    title: '가짜 문제: 원래 제목',
    description: '가짜 원래 본문',
    hint: '가짜 원래 힌트',
    solution: '가짜 원래 해설',
};

/** 문제 상세 응답(백엔드 getDeepsDetail 모양) */
function quiz({ mine = true, hasAnswers = false, expiredAt, title = ORIGINAL.title }: QuizOptions = {}) {
    const end = expiredAt ?? deadlineAt(addDays(kstDate(), 2));
    return {
        id: Q,
        title,
        description: `<p>${ORIGINAL.description}</p>`,
        durationSeconds: 3 * 24 * 60 * 60,
        createdAt: new Date(Date.now() - 60 * 60 * 1000).toISOString(),
        expiredAt: end,
        hint: ORIGINAL.hint,
        myAnswerStatus: 'NOT_SUBMITTED',
        isCreatedByMe: mine,
        hasAnswers,
        creator: { nickname: mine ? 'tester' : '가짜출제자' },
        explanation: `<p>${ORIGINAL.solution}</p>`,
    };
}

function listItem(q: ReturnType<typeof quiz>) {
    return {
        id: q.id,
        title: q.title,
        creator: { nickname: q.creator.nickname, profileImageUrl: '' },
        createdAt: q.createdAt,
        expiredAt: q.expiredAt,
        isSubmitted: false,
        isCreator: q.isCreatedByMe,
        submittedCount: 0,
    };
}

interface FakeOptions {
    status?: StudyStatus;
    endDate?: string;
    quizzes?: ReturnType<typeof quiz>[];
    extra?: Partial<FakeState>;
}

function fakes({ status = 'IN_PROGRESS', endDate, quizzes = [], extra = {} }: FakeOptions = {}): Partial<FakeState> {
    const detail = studyDetail(status, endDate);
    const responses: Record<string, unknown> = {
        [`/studies/${S}`]: detail,
        [`/studies/${S}/preview`]: detail,
        [`/studies/${S}/members`]: [
            member({ id: 'user-1', nickname: 'tester', isHost: false, likes: 3 }),
            member({ id: 'user-2', nickname: '가짜방장', isHost: true, likes: 5 }),
        ],
        [`/studies/${S}/deeps`]: quizzes.map(listItem),
    };
    const failures: FakeState['failures'] = {};
    for (const q of quizzes) {
        responses[`/studies/${S}/deeps/${q.id}`] = q;
        responses[`/studies/${S}/deeps/${q.id}/answers`] = [];
        failures[`/studies/${S}/deeps/${q.id}/answers/me`] = 404;
    }
    return {
        redis: { 'token:refresh-e2e': 'access-e2e' },
        accessTokens: ['access-e2e'],
        studies: [detail],
        user: {
            id: 'user-1',
            nickname: 'tester',
            image: null,
            accounts: [{ provider: 'google', email: 'tester@example.com' }],
            attendance: [],
        },
        responses,
        failures,
        deepsBackend: true,
        ...extra,
    };
}

const nest = (status: number, message?: string) => ({
    status,
    body:
        message === undefined
            ? { statusCode: status }
            : { statusCode: status, message, error: status === 403 ? 'Forbidden' : 'Bad Request' },
});

const POST_KEY = `POST /studies/${S}/deeps`;
const PATCH_KEY = `PATCH /studies/${S}/deeps/${Q}`;
const IMAGE_KEY = `POST /studies/${S}/deeps/images`;
const FAKE_IMAGE_URL = `${BACKEND_URL}/fake-images/qa-1.png`;
/** 1x1 PNG(가짜 이미지) */
const PNG = Buffer.from(
    'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==',
    'base64',
);

// ─── 찾기 도우미 ───────────────────────────────────────────────
/** 라벨 이름으로 찾는다(필수 * 가 라벨 글자에 섞여도 찾고, 이름은 따로 toHaveAccessibleName으로 본다). */
const byLabel = (page: Page, name: string) => page.getByLabel(new RegExp(`^\\s*${name}\\s*\\*?\\s*$`));
const titleInput = (page: Page) => byLabel(page, '문제 제목');
const descEditor = (page: Page) => byLabel(page, '문제 내용');
// 이슈 #178(3-5): 힌트 칸이 여러 개(최대 3)가 되어 첫 칸 이름이 "힌트 1"이다(묶음 이름 "힌트 (최대 3개)").
// 옛 백엔드 상세(hints 없음)로 연 수정 화면도 첫 칸이다. 힌트 묶음 검사는 late-hints.spec.ts.
const hintInput = (page: Page) => page.getByLabel(/^\s*힌트( 1)?\s*\*?\s*$/);
/** 이슈 #172: 마감 날짜 칸은 달력을 여는 칸(support/deadline.ts) */
const deadlineInput = deadlineField;
const solEditor = (page: Page) => byLabel(page, '해설');
const submitButton = (page: Page) => page.getByRole('button', { name: SUBMIT, exact: true });
const saveButton = (page: Page) => page.getByRole('button', { name: SAVE, exact: true });
// 이슈 #158 6단계: 문제 화면의 수정 버튼 이름은 "문제 수정하기"(docs/stage6-frontend.md)
const editButton = (page: Page) => page.getByRole('button', { name: '문제 수정하기', exact: true });
const h1 = (page: Page, name: string) => page.getByRole('heading', { level: 1, name, exact: true });
/** 편집기 틀: 편집 영역에서 위로 올라가며 버튼(도구 줄)이 처음 들어오는 조상 */
const editorFrame = (editor: Locator) => editor.locator('xpath=ancestor::*[.//button][1]');

/** 보이는 글자(innerText)를 공백 하나로 모은다. */
const visibleText = (locator: Locator) =>
    locator.first().evaluate((el) => (el as HTMLElement).innerText.replace(/\s+/g, ' ').trim());

async function box(locator: Locator) {
    const b = await locator.boundingBox();
    if (!b) throw new Error('요소 위치를 읽지 못함');
    return b;
}

/** 요소에 React가 붙었는지(하이드레이션 전 입력이 되돌려지는 것을 피한다) */
async function waitHydrated(locator: Locator) {
    await expect
        .poll(() => locator.first().evaluate((el) => Object.keys(el).some((k) => k.startsWith('__react'))), {
            message: '하이드레이션',
            timeout: 20_000,
        })
        .toBe(true);
}

async function expectToast(page: Page, text: string) {
    await expect
        .poll(() => anyShown(page.getByText(text, { exact: true })), { message: `토스트 "${text}"`, timeout: 10_000 })
        .toBe(true);
}

/** 라벨 요소(label[for] 또는 aria-labelledby)의 위치와 * 표시 */
function labelInfo(control: Locator) {
    return control.first().evaluate((el) => {
        const ids = (el.getAttribute('aria-labelledby') ?? '').split(/\s+/).filter(Boolean);
        const labels = [
            ...Array.from((el as HTMLInputElement).labels ?? []),
            ...ids.map((id) => document.getElementById(id)).filter((e): e is HTMLElement => Boolean(e)),
            // 이슈 #172: 달력 칸은 fieldset legend가 이름일 수 있다.
            ...Array.from(el.closest('fieldset')?.querySelectorAll(':scope > legend') ?? []),
        ];
        const label = labels[0];
        if (!label) return null;
        const stars: boolean[] = [];
        const walker = document.createTreeWalker(label, NodeFilter.SHOW_TEXT);
        for (let n = walker.nextNode(); n; n = walker.nextNode()) {
            if (n.textContent?.includes('*')) stars.push(Boolean(n.parentElement?.closest('[aria-hidden="true"]')));
        }
        return { top: label.getBoundingClientRect().top, stars };
    });
}

/** 편집 영역 안의 placeholder 글(data-placeholder 속성 또는 ::before 글자) */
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

/** 편집기에 글을 쓴다(replace면 있던 글을 모두 지운 뒤). */
async function typeInEditor(page: Page, editor: Locator, text: string, replace = false) {
    await editor.click();
    if (replace) {
        await page.keyboard.press('ControlOrMeta+a');
        await page.keyboard.press('Backspace');
    }
    if (text) await page.keyboard.type(text);
}

interface FormInput {
    title?: string;
    description?: string;
    hint?: string;
    /** null이면 마감 날짜를 고르지 않는다 */
    deadline?: string | null;
    solution?: string;
}

/**
 * 이슈 #170(3-2): 새 문제의 처음 유형은 객관식이라 보기·정답 없이는 출제할 수 없다.
 * 이 파일의 시험은 글 답변 문제 기준이므로 유형 버튼 "주관식"이 있으면 먼저 고른다(유형 검사는 quiz-types.spec.ts).
 */
async function chooseSubjective(page: Page) {
    const subjective = page
        .getByRole('button', { name: '주관식', exact: true })
        .or(page.getByRole('radio', { name: '주관식', exact: true }));
    if ((await subjective.count()) > 0) await subjective.first().click();
}

/** 이슈 #170: 출제·수정 본문의 유형 키. 주관식은 type "SUBJECTIVE"(없어도 됨)와 빈 gradingGuide(없어도 됨)만 허용 */
function expectSubjectiveTypeKeys(body: Record<string, unknown>) {
    expect([undefined, 'SUBJECTIVE'], 'type').toContain(body.type);
    expect([undefined, ''], 'gradingGuide').toContain(body.gradingGuide);
    for (const key of ['choices', 'correctChoiceIndexes', 'correctOx', 'codeTemplate']) expect(body, key).not.toHaveProperty(key);
}
const withoutTypeKeys = (body: Record<string, unknown>) => Object.keys(body).filter((k) => k !== 'type' && k !== 'gradingGuide');

/** 출제 화면의 다섯 칸을 채운다(제출하지 않는다). */
async function fillForm(page: Page, input: FormInput = {}) {
    const {
        title = '가짜 새 문제',
        description = '가짜 새 본문',
        hint = '',
        deadline = addDays(kstDate(), 2),
        solution = '가짜 새 해설',
    } = input;
    await chooseSubjective(page);
    await titleInput(page).fill(title);
    await typeInEditor(page, descEditor(page), description);
    if (hint) await hintInput(page).fill(hint);
    if (deadline) await pickDeadline(page, deadline);
    await typeInEditor(page, solEditor(page), solution);
}

/** 브라우저가 보낸 BFF 요청을 센다. */
function countRequests(page: Page, method: string, pathname: string) {
    const seen: string[] = [];
    page.on('request', (r) => {
        if (r.method() === method && new URL(r.url()).pathname === pathname) seen.push(r.url());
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

/** 출제 화면을 연다(가짜 상태를 먼저 만든다). */
async function openCreate(page: Page, options: FakeOptions = {}) {
    await resetFakes(fakes(options));
    await signIn(page);
    await page.goto(CREATE);
    await expect(h1(page, CREATE_HEADING)).toBeVisible();
    await waitHydrated(titleInput(page));
    await expect(descEditor(page)).toBeVisible();
}

/** 문제 화면을 열고 수정하기를 눌러 수정 화면으로 바꾼다. */
async function openEdit(page: Page, q = quiz(), extra: Partial<FakeState> = {}) {
    await resetFakes(fakes({ quizzes: [q], extra }));
    await signIn(page);
    await page.goto(QUIZ);
    await expect(h1(page, q.title)).toBeVisible();
    await clickUntilVisible(editButton(page), h1(page, EDIT_HEADING));
    await waitHydrated(titleInput(page));
    await expect(titleInput(page)).toHaveValue(q.title);
}

/** 실패 문구(role=alert)가 버튼 바로 위에 있는지 */
async function expectAlertAbove(page: Page, button: Locator, text: string) {
    const alert = page.getByRole('alert').filter({ hasText: text }).filter({ visible: true });
    await expect(alert).toHaveCount(1);
    await expect(alert).toHaveText(text);
    const a = await box(alert);
    const b = await box(button);
    expect(a.y + a.height, '버튼보다 위').toBeLessThanOrEqual(b.y + 1);
    expect(b.y - (a.y + a.height), '버튼 바로 위(48px 이내)').toBeLessThanOrEqual(48);
}

/** 문서의 class에 main-* 가 있는 요소 */
const mainClasses = (page: Page) =>
    page.evaluate(() =>
        [...document.body.querySelectorAll('*')]
            .map((el) => el.getAttribute('class') ?? '')
            .filter((cls) => /(^|[\s:])(?:[a-z-]+-)?main-\d+/.test(cls)),
    );

// ═════════════════════════════════════════════════════════════
// 출제 화면
// ═════════════════════════════════════════════════════════════
test.describe('1. 출제 화면 구성: AppShell, 이전 화면, h1, 다섯 칸 순서, 버튼', () => {
    test('헤더·사이드바 안에 이전 화면 → h1 → 문제 제목·문제 내용·힌트·마감 날짜·해설 → 문제 출제하기', async ({ page }) => {
        await page.setViewportSize({ width: 1280, height: 900 });
        await openCreate(page);
        await expect(page).toHaveURL(`${BROWSER_URL}${CREATE}`);
        // AppShell: 헤더(banner)와 메뉴 "홈"이 든 내비게이션
        await expect(page.getByRole('banner')).toBeVisible();
        await expect(
            page.getByRole('navigation').filter({ has: page.getByRole('link', { name: '홈', exact: true }) }).filter({ visible: true }),
        ).toHaveCount(1);

        const back = control(page, BACK).first();
        await expect(back).toBeVisible();
        await expect(submitButton(page)).toBeVisible();
        const tops: [string, number][] = [
            ['이전 화면', (await box(back)).y],
            ['h1', (await box(h1(page, CREATE_HEADING))).y],
        ];
        for (const [name, field] of [
            ['문제 제목', titleInput(page)],
            ['문제 내용', descEditor(page)],
            ['힌트', hintInput(page)],
            ['마감 날짜', deadlineInput(page)],
            ['해설', solEditor(page)],
        ] as const) {
            await expect(field, name).toHaveCount(1);
            const info = await labelInfo(field);
            expect(info, `${name} 라벨 요소`).not.toBeNull();
            tops.push([name, info?.top ?? Number.NaN]);
        }
        tops.push(['문제 출제하기', (await box(submitButton(page))).y]);
        const order = [...tops].sort((a, b) => a[1] - b[1]).map(([n]) => n);
        expect(order).toEqual(tops.map(([n]) => n));
        // 편집기는 둘(문제 내용·해설)
        await expect(page.locator('[contenteditable="true"]')).toHaveCount(2);
    });
});

test.describe('2. 옛 글이 없다', () => {
    test('"딥스"·"제한 시간"·"1 시간"·"직접 입력"·"취소"·"확인"·"코인"·"현상금"이 보이지 않는다', async ({ page }) => {
        await openCreate(page);
        // #178 조건 25: 힌트 도움말 "풀이자가 힌트를 열람하면 1코인이 차감됩니다."의 "코인"은 새 문구라 뺀다(팀장 결정 A)
        // #217(3-13) 코인 현상금 카드의 새 문구(제목·설명·잔액 부족·베팅 문장·안내 3줄)도 뺀다(팀장 확정 A). 그 밖의 "코인"·"현상금"은 여전히 없어야 한다.
        const BOUNTY_TEXTS: (string | RegExp)[] = [
            '코인 현상금 모드',
            '객관식과 O/X 문제에서만 사용할 수 있어요.',
            '코인이 부족해요.',
            /내 코인\s*\d+\s*개를 현상금으로 걸어요/g,
            /·\s*풀이자는 참여할 때 입장료 1코인을 냅니다\./g,
            /·\s*정답자는 출제자가 건\s*\d+\s*코인을 균등 분배받습니다\./g,
            /·\s*출제자는 입장료를 받고, 정답자가 없으면 베팅 코인을 회수합니다\./g,
        ];
        let text = (await visibleText(page.locator('body'))).replace('풀이자가 힌트를 열람하면 1코인이 차감됩니다.', '');
        for (const t of BOUNTY_TEXTS) text = typeof t === 'string' ? text.split(t).join('') : text.replace(t, '');
        for (const word of FORBIDDEN_WORDS) expect(text, `"${word}"`).not.toContain(word);
        await expect(page.getByRole('button', { name: '취소', exact: true })).toHaveCount(0);
        await expect(page.getByRole('button', { name: '확인', exact: true })).toHaveCount(0);
    });
});

test.describe('3. 라벨로 찾기와 placeholder', () => {
    test('다섯 칸의 접근 가능한 이름과 placeholder', async ({ page }) => {
        await openCreate(page);
        await expect(titleInput(page)).toHaveAccessibleName('문제 제목');
        await expect(descEditor(page)).toHaveAccessibleName('문제 내용');
        await expect(hintInput(page)).toHaveAccessibleName('힌트 1');
        // 이슈 #172: 달력 칸은 이름 "마감 날짜"(fieldset legend 또는 label)로 찾는다.
        await expect(deadlineInput(page)).toHaveCount(1);
        await expect(page.getByRole('group', { name: /^\s*마감 날짜/ }).or(page.getByLabel(/^\s*마감 날짜\s*\*?\s*$/)).first()).toBeVisible();
        await expect(solEditor(page)).toHaveAccessibleName('해설');
        await expect(titleInput(page)).toHaveAttribute('placeholder', TITLE_PH);
        await expect(hintInput(page)).toHaveAttribute('placeholder', HINT_PH);
        // 편집기는 라벨에 연결된 요소가 편집 영역 자체다.
        await expect(descEditor(page)).toHaveAttribute('contenteditable', 'true');
        await expect(solEditor(page)).toHaveAttribute('contenteditable', 'true');
        expect(await editorPlaceholder(descEditor(page)), '문제 내용 placeholder').toContain(DESC_PH);
        expect(await editorPlaceholder(solEditor(page)), '해설 placeholder').toContain(SOL_PH);
    });

    test('힌트는 한 줄 입력(input)이다', async ({ page }) => {
        await openCreate(page);
        expect(await hintInput(page).evaluate((el) => el.tagName)).toBe('INPUT');
    });
});

test.describe('4. 필수 표시', () => {
    test('제목은 required, 편집기는 aria-required, 힌트는 필수 아님. 라벨의 * 는 aria-hidden(마감 날짜 포함)', async ({ page }) => {
        await openCreate(page);
        await expect(titleInput(page)).toHaveAttribute('required', '');
        await expect(descEditor(page)).toHaveAttribute('aria-required', 'true');
        await expect(solEditor(page)).toHaveAttribute('aria-required', 'true');
        await expect(hintInput(page)).not.toHaveAttribute('required');
        expect(await hintInput(page).getAttribute('aria-required')).not.toBe('true');

        for (const [name, field] of [
            ['문제 제목', titleInput(page)],
            ['문제 내용', descEditor(page)],
            ['마감 날짜', deadlineInput(page)],
            ['해설', solEditor(page)],
        ] as const) {
            const info = await labelInfo(field);
            expect(info?.stars.length, `${name} 라벨에 *`).toBeGreaterThan(0);
            expect(info?.stars.every(Boolean), `${name} 라벨의 * 는 aria-hidden 안`).toBe(true);
        }
        const hint = await labelInfo(hintInput(page));
        expect(hint?.stars, '힌트 라벨에 * 없음').toEqual([]);
    });
});

test.describe('5. 마감 날짜 달력(#172)과 도움말', () => {
    test('date 입력이 없고, 도움말이 칸의 설명(aria-describedby)이다', async ({ page }) => {
        await openCreate(page);
        await expect(page.locator('input[type="date"]'), 'date 입력 없음').toHaveCount(0);
        await expect(page.getByText(DEADLINE_HELP, { exact: true })).toBeVisible();
        await expect(deadlineInput(page)).toHaveAccessibleDescription(DEADLINE_HELP);
    });

    test('칸을 누르면 스터디 만들기와 같은 달력(이전 달·다음 달, "YYYY년 M월 D일" 칸)이 열리고, 날짜 하나만 골라 칸에 보인다', async ({ page }) => {
        await openCreate(page);
        const today = kstDate();
        await openDeadlineCalendar(page);
        await expect(page.getByRole('button', { name: '이전 달', exact: true }).filter({ visible: true })).toHaveCount(1);
        await expect(dayCell(page, today)).toBeVisible();
        await pickDeadline(page, addDays(today, 1));
        await pickDeadline(page, addDays(today, 3));
        const shown = await deadlineText(page);
        expect(shown, '날짜 하나만(기간 아님)').not.toMatch(dateRe(addDays(today, 1)));
        expect(shown, '기간 표시 "~" 없음').not.toContain('~');
        await fillForm(page, { deadline: null });
        await submitButton(page).click();
        await expectToast(page, CREATED_TOAST);
        const posts = await backendCalls('POST', `/studies/${S}/deeps`);
        expect((posts[0].body as Record<string, unknown>).deadline, '본문 deadline은 YYYY-MM-DD 그대로').toBe(addDays(today, 3));
    });

    test('키보드만으로 열고 고른다(Enter로 열기, 날짜 칸에서 Enter)', async ({ page }) => {
        await openCreate(page);
        const target = addDays(kstDate(), 2);
        await deadlineInput(page).focus();
        await page.keyboard.press('Enter');
        await expect(page.getByRole('button', { name: '다음 달', exact: true }).filter({ visible: true })).toBeVisible();
        await showMonth(page, target);
        // 달력 칸은 Tab 순서에 있어야 한다: 앞 요소에서 Tab으로 도착
        await dayCell(page, target).focus();
        await page.keyboard.press('Shift+Tab');
        await page.keyboard.press('Tab');
        await expect(dayCell(page, target), 'Tab으로 날짜 칸에 도착').toBeFocused();
        await page.keyboard.press('Enter');
        await expect.poll(() => deadlineText(page)).toMatch(dateRe(target));
    });
});

test.describe('6. 마감 날짜 범위(질문 1): 한국 시간 오늘 ~ min(오늘+6일, 스터디 종료일), 범위 밖 칸은 고를 수 없다', () => {
    async function expectRange(page: Page, first: string, last: string) {
        expect(await isDayBlocked(page, addDays(first, -1)), `${addDays(first, -1)}(어제) 고를 수 없음`).toBe(true);
        expect(await isDayBlocked(page, first), `${first}(오늘) 고를 수 있음`).toBe(false);
        expect(await isDayBlocked(page, last), `${last}(끝 날짜) 고를 수 있음`).toBe(false);
        expect(await isDayBlocked(page, addDays(last, 1)), `${addDays(last, 1)}(끝 다음 날) 고를 수 없음`).toBe(true);
    }

    test('종료일이 멀면 끝 날짜는 오늘+6일', async ({ page }) => {
        await openCreate(page);
        const today = kstDate();
        await expectRange(page, today, addDays(today, 6));
    });

    test('종료일이 오늘+3일이면 끝 날짜는 종료일', async ({ page }) => {
        const end = addDays(kstDate(), 3);
        await openCreate(page, { endDate: end });
        await expectRange(page, kstDate(), end);
    });

    test('종료일이 오늘이면 오늘만', async ({ page }) => {
        const today = kstDate();
        await openCreate(page, { endDate: today });
        await expectRange(page, today, today);
    });

    // 브라우저 시간대가 한국이 아니어도 한국 시간 날짜다. 두 시간대 중 적어도 하나는 언제 돌려도 한국 날짜와 다르다
    // (Pago Pago UTC-11은 한국 20시 전, Kiritimati UTC+14는 한국 19시 이후에 날짜가 다르다).
    for (const timezoneId of ['Pacific/Pago_Pago', 'Pacific/Kiritimati']) {
        test.describe(`브라우저 시간대 ${timezoneId}`, () => {
            test.use({ timezoneId });
            test('범위는 한국 시간 오늘부터', async ({ page }) => {
                await openCreate(page);
                const today = kstDate();
                await expectRange(page, today, addDays(today, 6));
                await fillForm(page, { deadline: today });
                await expect(submitButton(page)).toBeEnabled();
            });
        });
    }
});

test.describe('7. 제목 40자(질문 8)', () => {
    test('40자를 넘겨 입력되지 않고 "N/40"이 보인다', async ({ page }) => {
        await openCreate(page);
        await expect(page.getByText('0/40', { exact: true })).toBeVisible();
        await titleInput(page).click();
        await page.keyboard.type('가'.repeat(45));
        await expect(titleInput(page)).toHaveValue('가'.repeat(40));
        await expect(page.getByText('40/40', { exact: true })).toBeVisible();
    });
});

test.describe('8. 버튼 활성 조건', () => {
    test('처음 꺼져 있고, 네 필수 칸을 채우면 켜지며(힌트 없어도), 하나라도 비우면 다시 꺼진다', async ({ page }) => {
        await openCreate(page);
        await expect(submitButton(page)).toBeDisabled();
        await fillForm(page);
        await expect(submitButton(page)).toBeEnabled();

        // 제목
        await titleInput(page).fill('');
        await expect(submitButton(page), '제목 없음').toBeDisabled();
        await titleInput(page).fill('   ');
        await expect(submitButton(page), '제목 공백만').toBeDisabled();
        await titleInput(page).fill('가짜 새 문제');
        await expect(submitButton(page)).toBeEnabled();
        // 마감 날짜(#172: 달력은 지울 수 없어 고르기 전 상태는 아래 따로 본다)
        // 해설
        await typeInEditor(page, solEditor(page), '', true);
        await expect(submitButton(page), '해설 없음').toBeDisabled();
        await typeInEditor(page, solEditor(page), '가짜 해설');
        await expect(submitButton(page)).toBeEnabled();
        // 문제 내용
        await typeInEditor(page, descEditor(page), '', true);
        await expect(submitButton(page), '문제 내용 없음').toBeDisabled();
    });

    test('마감 날짜를 고르기 전에는 꺼져 있고, 고르면 켜진다', async ({ page }) => {
        await openCreate(page);
        await fillForm(page, { deadline: null });
        await expect(submitButton(page), '마감 날짜 없음').toBeDisabled();
        await pickDeadline(page, addDays(kstDate(), 1));
        await expect(submitButton(page)).toBeEnabled();
    });

    test('오늘과 끝 날짜(오늘+6일)는 범위 안이라 켜진다', async ({ page }) => {
        await openCreate(page);
        await fillForm(page, { deadline: kstDate() });
        await expect(submitButton(page)).toBeEnabled();
        await pickDeadline(page, addDays(kstDate(), 6));
        await expect(submitButton(page)).toBeEnabled();
    });
});

test.describe('9. 편집기의 빈 내용과 이미지', () => {
    for (const [name, editor] of [
        ['문제 내용', descEditor],
        ['해설', solEditor],
    ] as const) {
        test(`${name}: 글을 쓰고 모두 지우면 빈 것으로 보아 꺼진다(줄바꿈·공백만 남아도)`, async ({ page }) => {
            await openCreate(page);
            await fillForm(page);
            await expect(submitButton(page)).toBeEnabled();
            await typeInEditor(page, editor(page), '', true);
            await expect(submitButton(page), '모두 지움').toBeDisabled();
            await page.keyboard.press('Enter');
            await page.keyboard.type('   ');
            await page.keyboard.press('Enter');
            await expect(submitButton(page), '빈 문단·공백만').toBeDisabled();
        });
    }

    test('문제 내용에 이미지만 있으면 채운 것으로 본다', async ({ page }) => {
        await openCreate(page, { extra: { mutations: { [IMAGE_KEY]: { url: FAKE_IMAGE_URL } } } });
        await fillForm(page, { description: '' });
        await expect(submitButton(page), '문제 내용 없음').toBeDisabled();
        await attachImage(page, descEditor(page));
        await expect(descEditor(page).locator(`img[src="${FAKE_IMAGE_URL}"]`)).toHaveCount(1);
        await expect(submitButton(page), '이미지만').toBeEnabled();
    });
});

/** 편집기 도구 줄의 이미지 첨부로 가짜 PNG를 올린다. */
async function attachImage(page: Page, editor: Locator) {
    await editor.click();
    const imageButton = editorFrame(editor).getByRole('button', { name: /이미지/ });
    await expect(imageButton).toHaveCount(1);
    const [chooser] = await Promise.all([page.waitForEvent('filechooser'), imageButton.click()]);
    await chooser.setFiles({ name: 'qa-fake.png', mimeType: 'image/png', buffer: PNG });
}

test.describe('10. 범위 밖 날짜 칸은 눌러도 바뀌지 않는다(#172, 직접 입력 없음)', () => {
    for (const [name, offset] of [
        ['어제', -1],
        ['끝 날짜 다음 날(오늘+7일)', 7],
    ] as const) {
        test(`${name}: 칸이 꺼져 있고 눌러도 고른 날짜·버튼 상태가 그대로`, async ({ page }) => {
            await openCreate(page);
            const today = kstDate();
            const chosen = addDays(today, 1);
            await fillForm(page, { deadline: chosen });
            await expect(submitButton(page)).toBeEnabled();
            const outside = addDays(today, offset);
            expect(await isDayBlocked(page, outside), `${outside} 고를 수 없음`).toBe(true);
            if ((await dayCell(page, outside).count()) > 0) await dayCell(page, outside).click({ force: true });
            await expect.poll(() => deadlineText(page)).toMatch(dateRe(chosen));
            expect(await deadlineText(page)).not.toMatch(dateRe(outside));
            await expect(submitButton(page)).toBeEnabled();
        });
    }

    test('종료일이 가까우면 종료일 다음 날부터 고를 수 없다', async ({ page }) => {
        const today = kstDate();
        const end = addDays(today, 2);
        await openCreate(page, { endDate: end });
        expect(await isDayBlocked(page, end)).toBe(false);
        expect(await isDayBlocked(page, addDays(today, 3))).toBe(true);
    });
});

test.describe('11. 편집기 도구 버튼', () => {
    for (const [name, editor] of [
        ['문제 내용', descEditor],
        ['해설', solEditor],
    ] as const) {
        test(`${name}: 도구 버튼은 모두 이름이 있고, "굵게"를 누르면 aria-pressed="true"`, async ({ page }) => {
            await openCreate(page);
            const frame = editorFrame(editor(page));
            const buttons = frame.getByRole('button');
            expect(await buttons.count(), '도구 버튼').toBeGreaterThan(0);
            for (let i = 0; i < (await buttons.count()); i++) {
                await expect(buttons.nth(i), `도구 버튼 ${i + 1}`).toHaveAccessibleName(/\S/);
            }
            for (const tool of ['굵게', '기울임', '코드 블록', '링크']) {
                await expect(frame.getByRole('button', { name: tool, exact: true }), tool).toHaveCount(1);
            }
            const bold = frame.getByRole('button', { name: '굵게', exact: true });
            expect(await bold.getAttribute('aria-pressed'), '처음에는 눌리지 않음').not.toBe('true');
            await typeInEditor(page, editor(page), '가짜 굵은 글');
            await page.keyboard.press('ControlOrMeta+a');
            await bold.click();
            await expect(bold).toHaveAttribute('aria-pressed', 'true');
            await expect(editor(page).locator('strong, b')).toHaveCount(1);
        });
    }
});

test.describe('12. 이미지 첨부', () => {
    test('이미지 업로드 API를 한 번 부르고 본문에 이미지를 넣는다', async ({ page }) => {
        await openCreate(page, { extra: { mutations: { [IMAGE_KEY]: { url: FAKE_IMAGE_URL } } } });
        const sent = countRequests(page, 'POST', `/api/studies/${S}/deeps/images`);
        await attachImage(page, descEditor(page));
        await expect(descEditor(page).locator(`img[src="${FAKE_IMAGE_URL}"]`)).toHaveCount(1);
        await page.waitForTimeout(500);
        expect(sent).toHaveLength(1);
        expect(await backendCalls('POST', `/studies/${S}/deeps/images`)).toHaveLength(1);
    });
});

test.describe('13. 출제 요청 본문', () => {
    // #178: 힌트는 hints(문자열 배열, 앞뒤 공백 뺌)로 보낸다. 옛 hint 필드는 보내지 않는다.
    test('POST 한 번, title(앞뒤 공백 뺌)·description·deadline·hints(앞뒤 공백 뺌)·solution만, durationSeconds 없음', async ({ page }) => {
        await openCreate(page);
        const deadline = addDays(kstDate(), 4);
        const sent = countRequests(page, 'POST', `/api/studies/${S}/deeps`);
        await fillForm(page, {
            title: '  가짜 공백 제목  ',
            description: '가짜 본문 글',
            hint: '  가짜 힌트 글  ',
            deadline,
            solution: '가짜 해설 글',
        });
        await submitButton(page).click();
        await expectToast(page, CREATED_TOAST);
        expect(sent).toHaveLength(1);
        const posts = await backendCalls('POST', `/studies/${S}/deeps`);
        expect(posts).toHaveLength(1);
        const body = posts[0].body as Record<string, unknown>;
        expect(withoutTypeKeys(body).sort()).toEqual(['deadline', 'description', 'hints', 'solution', 'title']);
        expectSubjectiveTypeKeys(body);
        expect(body.title).toBe('가짜 공백 제목');
        expect(body.hints).toEqual(['가짜 힌트 글']);
        expect(body.deadline).toBe(deadline);
        expect(body.description).toMatch(/<p>.*가짜 본문 글.*<\/p>/);
        expect(body.solution).toMatch(/<p>.*가짜 해설 글.*<\/p>/);
        expect(body).not.toHaveProperty('durationSeconds');
        expect(posts[0].authorization).toBe('Bearer access-e2e');
    });
});

test.describe('14. 보내는 중', () => {
    test('버튼이 꺼지고, 빠르게 두 번 눌러도 POST는 한 번', async ({ page }) => {
        await openCreate(page);
        const sent = countRequests(page, 'POST', `/api/studies/${S}/deeps`);
        const { held, release } = await holdRequests(page, 'POST', `/api/studies/${S}/deeps`);
        await fillForm(page);
        await submitButton(page).scrollIntoViewIfNeeded();
        const b = await box(submitButton(page));
        await page.mouse.dblclick(b.x + b.width / 2, b.y + b.height / 2);
        await expect.poll(() => held.length).toBe(1);
        await expect(submitButton(page)).toBeDisabled();
        await page.mouse.click(b.x + b.width / 2, b.y + b.height / 2);
        await page.waitForTimeout(500);
        expect(sent, '보내는 중 다시 눌러도').toHaveLength(1);
        release();
        await expectToast(page, CREATED_TOAST);
        expect(sent).toHaveLength(1);
        expect(await backendCalls('POST', `/studies/${S}/deeps`)).toHaveLength(1);
    });
});

test.describe('15. 출제 성공', () => {
    test('스터디 페이지로 가고 Toast, 새 문제가 목록에 보인다. 뒤로 가기는 출제 화면을 열기 전 화면', async ({ page }) => {
        await resetFakes(fakes());
        await signIn(page);
        await page.goto('/mypage');
        await expect(page.getByRole('button', { name: '로그아웃' })).toBeVisible();
        await page.goto(CREATE);
        await expect(h1(page, CREATE_HEADING)).toBeVisible();
        await waitHydrated(titleInput(page));
        await fillForm(page, { title: '가짜 새로 낸 문제' });
        await submitButton(page).click();
        await expect(page).toHaveURL(`${BROWSER_URL}${STUDY}`);
        await expectToast(page, CREATED_TOAST);
        await expect(page.getByRole('heading', { level: 1, name: STUDY_TITLE })).toBeVisible();
        await expect(page.getByText('가짜 새로 낸 문제', { exact: true }).filter({ visible: true }).first()).toBeVisible();

        await page.goBack();
        await expect(page).toHaveURL(`${BROWSER_URL}/mypage`);
    });
});

test.describe('16. 출제 실패', () => {
    const MESSAGE = '가짜 400: 마감 날짜를 확인해 주세요.';

    test('백엔드 message가 버튼 바로 위 role="alert"에 보이고, 입력값이 남고 버튼이 다시 켜진다', async ({ page }) => {
        await openCreate(page, { extra: { errors: { [POST_KEY]: nest(400, MESSAGE) } } });
        const deadline = addDays(kstDate(), 3);
        await fillForm(page, { title: '가짜 실패 제목', description: '가짜 실패 본문', hint: '가짜 실패 힌트', deadline, solution: '가짜 실패 해설' });
        await submitButton(page).click();
        await expectAlertAbove(page, submitButton(page), MESSAGE);
        await expect(submitButton(page)).toBeEnabled();
        await expect(titleInput(page)).toHaveValue('가짜 실패 제목');
        await expect(hintInput(page)).toHaveValue('가짜 실패 힌트');
        await expect.poll(() => deadlineText(page)).toMatch(dateRe(deadline));
        await expect(descEditor(page)).toContainText('가짜 실패 본문');
        await expect(solEditor(page)).toContainText('가짜 실패 해설');
        await expect(page).toHaveURL(`${BROWSER_URL}${CREATE}`);
        await expect(page.getByText(CREATED_TOAST, { exact: true })).toHaveCount(0);
    });

    test('message가 없으면 기본 문구', async ({ page }) => {
        await openCreate(page, { extra: { errors: { [POST_KEY]: nest(500) } } });
        await fillForm(page);
        await submitButton(page).click();
        await expectAlertAbove(page, submitButton(page), CREATE_FAILED);
        await expect(submitButton(page)).toBeEnabled();
    });

    test('다시 누르면 문구를 지우고 다시 보낸다', async ({ page }) => {
        await openCreate(page, { extra: { errors: { [POST_KEY]: nest(400, MESSAGE) } } });
        await fillForm(page);
        await submitButton(page).click();
        await expectAlertAbove(page, submitButton(page), MESSAGE);
        await patchFakes({ errors: { [POST_KEY]: null } });
        const { held, release } = await holdRequests(page, 'POST', `/api/studies/${S}/deeps`);
        await submitButton(page).click();
        await expect.poll(() => held.length).toBe(1);
        await expect(page.getByText(MESSAGE), '보내는 동안 이전 문구 없음').toHaveCount(0);
        release();
        await expect(page).toHaveURL(`${BROWSER_URL}${STUDY}`);
        await expectToast(page, CREATED_TOAST);
        expect(await backendCalls('POST', `/studies/${S}/deeps`)).toHaveLength(2);
    });

    test('화면을 연 뒤 스터디가 종료되면 백엔드 403 문구가 보인다', async ({ page }) => {
        await openCreate(page);
        await fillForm(page);
        await patchFakes({ responses: { [`/studies/${S}`]: studyDetail('ENDED') } });
        await submitButton(page).click();
        await expectAlertAbove(page, submitButton(page), '종료된 스터디에는 문제를 출제할 수 없습니다.');
        await expect(submitButton(page)).toBeEnabled();
    });

    test('세션이 끝났으면(401) 기존 세션 만료 처리', async ({ page }) => {
        await openCreate(page);
        await fillForm(page);
        await patchFakes({ redis: { 'token:refresh-e2e': null }, accessTokens: [], refreshTokens: {}, rejectStatus: 401 });
        await submitButton(page).click();
        await expect(page.getByText(SESSION_EXPIRED).filter({ visible: true }).first()).toBeVisible();
    });
});

test.describe('17. 이전 화면', () => {
    test('앞 화면이 있으면 그 화면으로(마이페이지 → 출제 → 이전 화면 = 마이페이지)', async ({ page }) => {
        await resetFakes(fakes());
        await signIn(page);
        await page.goto('/mypage');
        await expect(page.getByRole('button', { name: '로그아웃' })).toBeVisible();
        await page.goto(CREATE);
        await expect(h1(page, CREATE_HEADING)).toBeVisible();
        await expect(async () => {
            if (new URL(page.url()).pathname !== '/mypage') {
                await control(page, BACK).first().click({ timeout: 3_000 }).catch(() => undefined);
            }
            await expect(page).toHaveURL(`${BROWSER_URL}/mypage`, { timeout: 3_000 });
        }).toPass({ timeout: 20_000 });
        expect((await backendCalls('POST', `/studies/${S}/deeps`)).length).toBe(0);
    });

    test('새 탭에서 바로 열었으면 /study/{s}', async ({ page, context }) => {
        // page.goto로 연 페이지는 about:blank가 기록에 남아 history.length가 2다. 새 탭은 window.open(noopener)으로 연다.
        await resetFakes(fakes());
        await signIn(page);
        const [tab] = await Promise.all([
            context.waitForEvent('page'),
            page.evaluate((url) => void window.open(url, '_blank', 'noopener,noreferrer'), `${BROWSER_URL}${CREATE}`),
        ]);
        await expect(h1(tab, CREATE_HEADING)).toBeVisible();
        expect(await tab.evaluate(() => history.length), '기록 없음').toBe(1);
        await expect(async () => {
            if (new URL(tab.url()).pathname !== STUDY) {
                await control(tab, BACK).first().click({ timeout: 3_000 }).catch(() => undefined);
            }
            await expect(tab).toHaveURL(`${BROWSER_URL}${STUDY}`, { timeout: 3_000 });
        }).toPass({ timeout: 20_000 });
        await expect(tab.getByRole('heading', { level: 1, name: STUDY_TITLE })).toBeVisible();
    });
});

test.describe('18·19. 진행 중이 아닌 스터디', () => {
    for (const [status, message] of [
        ['BEFORE_START', BEFORE_START],
        ['ENDED', ENDED],
    ] as const) {
        test(`${status === 'ENDED' ? '종료' : '시작 전'}: 입력 칸과 버튼 없이 "${message}", POST 없음`, async ({ page }) => {
            await resetFakes(fakes({ status }));
            await signIn(page);
            await page.goto(CREATE);
            await expect(page.getByText(message, { exact: true })).toBeVisible();
            await page.waitForTimeout(1_000);
            await expect(submitButton(page)).toHaveCount(0);
            await expect(titleInput(page)).toHaveCount(0);
            await expect(deadlineInput(page)).toHaveCount(0);
            await expect(page.locator('input[type="date"]')).toHaveCount(0);
            await expect(page.locator('[contenteditable="true"]')).toHaveCount(0);
            const { calls } = await readFakes();
            expect(calls.filter((c) => c.method === 'POST' && c.path.startsWith(`/studies/${S}/deeps`))).toEqual([]);
        });
    }
});

test.describe('20. 멤버 아님(403)·없는 스터디(404)', () => {
    test('상세 403이면 폼 없이 "스터디 멤버만 문제를 출제할 수 있어요."와 이전 화면', async ({ page }) => {
        await resetFakes(
            fakes({ extra: { errors: { [`GET /studies/${S}`]: nest(403, '스터디 멤버만 이용할 수 있습니다.') } } }),
        );
        await signIn(page);
        await page.goto(CREATE);
        await expect(page.getByText(NOT_MEMBER, { exact: true })).toBeVisible();
        await expect(control(page, BACK).first()).toBeVisible();
        await expect(submitButton(page)).toHaveCount(0);
        await expect(titleInput(page)).toHaveCount(0);
        await expect(page.locator('[contenteditable="true"]')).toHaveCount(0);
    });

    test('상세 404면 404 화면("페이지를 찾을 수 없어요")', async ({ page }) => {
        await resetFakes(fakes({ extra: { errors: { [`GET /studies/${S}`]: nest(404, '스터디를 찾을 수 없습니다.') } } }));
        await signIn(page);
        const res = await page.goto(CREATE);
        expect(res?.status()).toBe(404);
        await expect(page.getByText('페이지를 찾을 수 없어요', { exact: true })).toBeVisible();
        await expect(submitButton(page)).toHaveCount(0);
        await expect(titleInput(page)).toHaveCount(0);
    });
});

test.describe('21. 폭', () => {
    test('320px에서 출제 화면에 가로 스크롤이 없다', async ({ page }) => {
        await page.setViewportSize({ width: 320, height: 800 });
        await openCreate(page);
        await fillForm(page, { title: '가'.repeat(40) });
        const m = await page.evaluate(() => ({ doc: document.documentElement.scrollWidth, body: document.body.scrollWidth }));
        expect(m.doc).toBeLessThanOrEqual(320);
        expect(m.body).toBeLessThanOrEqual(320);
    });

    test('320px에서 수정 화면에 가로 스크롤이 없다', async ({ page }) => {
        await page.setViewportSize({ width: 320, height: 800 });
        await openEdit(page);
        const m = await page.evaluate(() => ({ doc: document.documentElement.scrollWidth, body: document.body.scrollWidth }));
        expect(m.doc).toBeLessThanOrEqual(320);
        expect(m.body).toBeLessThanOrEqual(320);
    });

    test('1920px에서 h1·카드·버튼 폭이 920px 이하', async ({ page }) => {
        await page.setViewportSize({ width: 1920, height: 1000 });
        await openCreate(page);
        // 이슈 #172: date 입력이 없어져 카드는 제목 칸에서 위로 올라가 편집기와 "마감 날짜" 칸(fieldset legend 또는 label)이
        // 처음 함께 들어오는 조상으로 찾는다.
        const card = titleInput(page).locator(
            'xpath=ancestor::*[.//*[@contenteditable="true"] and (.//fieldset[legend[contains(normalize-space(.), "마감 날짜")]] or .//label[contains(normalize-space(.), "마감 날짜")])][1]',
        );
        await expect(card, '카드').toHaveCount(1);
        for (const [name, el] of [
            ['h1', h1(page, CREATE_HEADING)],
            ['카드', card],
            ['문제 출제하기 버튼', submitButton(page)],
        ] as const) {
            const b = await box(el);
            expect(b.width, name).toBeLessThanOrEqual(920);
        }
        expect((await box(submitButton(page))).width, '버튼은 본문 폭(w-full)').toBeGreaterThan(600);
    });
});

test.describe('22. main-* class 없음', () => {
    test('출제 화면', async ({ page }) => {
        await openCreate(page);
        expect(await mainClasses(page)).toEqual([]);
    });

    test('수정 화면', async ({ page }) => {
        await openEdit(page);
        expect(await mainClasses(page)).toEqual([]);
    });
});

// ═════════════════════════════════════════════════════════════
// 수정 화면
// ═════════════════════════════════════════════════════════════
test.describe('23. 수정 화면 구성과 채워진 값', () => {
    test('주소 그대로, 문제로 돌아가기·h1·저장 버튼, 다섯 칸에 지금 값', async ({ page }) => {
        const q = quiz();
        await openEdit(page, q);
        await expect(page).toHaveURL(`${BROWSER_URL}${QUIZ}`);
        await expect(control(page, BACK_TO_QUIZ).first()).toBeVisible();
        await expect(h1(page, EDIT_HEADING)).toBeVisible();
        await expect(saveButton(page)).toBeVisible();
        await expect(submitButton(page)).toHaveCount(0);
        await expect(titleInput(page)).toHaveValue(ORIGINAL.title);
        await expect(descEditor(page)).toContainText(ORIGINAL.description);
        await expect(hintInput(page)).toHaveValue(ORIGINAL.hint);
        await expect.poll(() => deadlineText(page), '저장된 마감 날짜').toMatch(dateRe(addDays(kstDate(), 2)));
        await expect(solEditor(page)).toContainText(ORIGINAL.solution);
        // AppShell(질문 5)과 옛 글 없음
        await expect(page.getByRole('banner')).toBeVisible();
        const text = await visibleText(page.locator('body'));
        for (const word of ['딥스', '1 시간', '직접 입력', '취소', '확인']) expect(text, `"${word}"`).not.toContain(word);
    });

    test('옛 시간 길이 문제: 마감 시각의 한국 시간 날짜가 채워진다(UTC 날짜 아님)', async ({ page }) => {
        // 한국 시간 내일 00:30 = UTC 오늘 15:30
        const tomorrow = addDays(kstDate(), 1);
        const expiredAt = new Date(`${tomorrow}T00:30:00+09:00`).toISOString();
        expect(expiredAt.slice(0, 10), '가정: UTC 날짜는 다르다').not.toBe(tomorrow);
        await openEdit(page, quiz({ expiredAt }));
        await expect.poll(() => deadlineText(page)).toMatch(dateRe(tomorrow));
    });
});

test.describe('24. 수정 화면 불러오는 중', () => {
    test('aria-busy="true" 영역과 "불러오는 중"이 보이고, 다 읽으면 폼', async ({ page }) => {
        const q = quiz();
        await resetFakes(fakes({ quizzes: [q] }));
        await signIn(page);
        await page.goto(QUIZ);
        await expect(h1(page, q.title)).toBeVisible();
        await waitHydrated(editButton(page));
        await patchFakes({ delays: { [`GET /studies/${S}/deeps/${Q}`]: 3_000 } });
        await editButton(page).click();
        const busy = page.locator('[aria-busy="true"]').filter({ visible: true });
        await expect(busy.first()).toBeVisible({ timeout: 2_500 });
        await expect(busy.first().getByText('불러오는 중')).toHaveCount(1);
        await patchFakes({ delays: { [`GET /studies/${S}/deeps/${Q}`]: null } });
        await expect(h1(page, EDIT_HEADING)).toBeVisible({ timeout: 10_000 });
        await expect(titleInput(page)).toHaveValue(q.title);
    });
});

test.describe('25. 문제로 돌아가기', () => {
    test('주소 그대로 문제 화면으로 돌아가고 PATCH가 없다', async ({ page }) => {
        const sent = countRequests(page, 'PATCH', `/api/studies/${S}/deeps/${Q}`);
        await openEdit(page);
        await titleInput(page).fill('가짜 저장하지 않을 제목');
        await control(page, BACK_TO_QUIZ).first().click();
        await expect(h1(page, ORIGINAL.title)).toBeVisible();
        await expect(page).toHaveURL(`${BROWSER_URL}${QUIZ}`);
        await expect(titleInput(page)).toHaveCount(0);
        await expect(editButton(page)).toBeVisible();
        expect(sent).toEqual([]);
        expect(await backendCalls('PATCH', `/studies/${S}/deeps/${Q}`)).toEqual([]);
    });
});

test.describe('26. 수정 요청 본문', () => {
    // #178 조건 32: 이 파일의 가짜 상세는 hints가 없는 옛 응답이라 수정 화면은 hint 한 칸으로 보낸다.
    test('PATCH 한 번, 본문 모양은 출제와 같고 마감 날짜를 건드리지 않으면 채워져 있던 날짜', async ({ page }) => {
        const sent = countRequests(page, 'PATCH', `/api/studies/${S}/deeps/${Q}`);
        await openEdit(page);
        await titleInput(page).fill('  가짜 수정 제목  ');
        await hintInput(page).fill('  가짜 수정 힌트  ');
        await saveButton(page).click();
        await expectToast(page, UPDATED_TOAST);
        expect(sent).toHaveLength(1);
        const patches = await backendCalls('PATCH', `/studies/${S}/deeps/${Q}`);
        expect(patches).toHaveLength(1);
        const body = patches[0].body as Record<string, unknown>;
        expect(withoutTypeKeys(body).sort()).toEqual(['deadline', 'description', 'hint', 'solution', 'title']);
        expectSubjectiveTypeKeys(body);
        expect(body.title).toBe('가짜 수정 제목');
        expect(body.hint).toBe('가짜 수정 힌트');
        expect(body.deadline).toBe(addDays(kstDate(), 2));
        expect(body.description).toContain(ORIGINAL.description);
        expect(body.solution).toContain(ORIGINAL.solution);
        expect(body).not.toHaveProperty('durationSeconds');
    });

    test('옛 시간 길이 문제도 마감 날짜를 건드리지 않으면 그 한국 시간 날짜를 보낸다', async ({ page }) => {
        const tomorrow = addDays(kstDate(), 1);
        await openEdit(page, quiz({ expiredAt: new Date(`${tomorrow}T00:30:00+09:00`).toISOString() }));
        await titleInput(page).fill('가짜 수정 제목');
        await saveButton(page).click();
        await expectToast(page, UPDATED_TOAST);
        const patches = await backendCalls('PATCH', `/studies/${S}/deeps/${Q}`);
        expect(patches).toHaveLength(1);
        expect((patches[0].body as Record<string, unknown>).deadline).toBe(tomorrow);
    });

    test('마감 날짜와 편집기 내용을 바꾸면 바꾼 값을 보낸다', async ({ page }) => {
        await openEdit(page);
        const deadline = addDays(kstDate(), 5);
        await pickDeadline(page, deadline);
        await typeInEditor(page, descEditor(page), '가짜 바꾼 본문', true);
        await typeInEditor(page, solEditor(page), '가짜 바꾼 해설', true);
        await saveButton(page).click();
        await expectToast(page, UPDATED_TOAST);
        const patches = await backendCalls('PATCH', `/studies/${S}/deeps/${Q}`);
        expect(patches).toHaveLength(1);
        const body = patches[0].body as Record<string, string>;
        expect(body.deadline).toBe(deadline);
        expect(body.description).toContain('가짜 바꾼 본문');
        expect(body.description).not.toContain(ORIGINAL.description);
        expect(body.solution).toContain('가짜 바꾼 해설');
        expect(body.solution).not.toContain(ORIGINAL.solution);
    });
});

test.describe('27. 수정 성공', () => {
    test('주소 그대로 문제 화면에 바뀐 제목과 Toast', async ({ page }) => {
        await openEdit(page);
        await titleInput(page).fill('가짜 바뀐 제목');
        await saveButton(page).click();
        await expect(h1(page, '가짜 바뀐 제목')).toBeVisible();
        await expect(page).toHaveURL(`${BROWSER_URL}${QUIZ}`);
        await expectToast(page, UPDATED_TOAST);
        await expect(titleInput(page)).toHaveCount(0);
        await expect(h1(page, EDIT_HEADING)).toHaveCount(0);
    });

    test('수정 중 보내는 동안 버튼이 꺼지고 두 번 눌러도 PATCH는 한 번', async ({ page }) => {
        await openEdit(page);
        const sent = countRequests(page, 'PATCH', `/api/studies/${S}/deeps/${Q}`);
        const { held, release } = await holdRequests(page, 'PATCH', `/api/studies/${S}/deeps/${Q}`);
        await titleInput(page).fill('가짜 두 번 제목');
        await saveButton(page).scrollIntoViewIfNeeded();
        const b = await box(saveButton(page));
        await page.mouse.dblclick(b.x + b.width / 2, b.y + b.height / 2);
        await expect.poll(() => held.length).toBe(1);
        await expect(saveButton(page)).toBeDisabled();
        await page.waitForTimeout(500);
        expect(sent).toHaveLength(1);
        release();
        await expectToast(page, UPDATED_TOAST);
        expect(await backendCalls('PATCH', `/studies/${S}/deeps/${Q}`)).toHaveLength(1);
    });
});

test.describe('28. 수정하기를 누른 뒤 최신 정보로 수정할 수 없으면', () => {
    const past = () => new Date(Date.now() - 60 * 60 * 1000).toISOString();
    for (const c of [
        { name: '남의 문제', change: () => ({ isCreatedByMe: false, creator: { nickname: '가짜출제자' } }), message: NOT_MINE },
        { name: '답변 있음', change: () => ({ hasAnswers: true }), message: HAS_ANSWERS },
        { name: '마감', change: () => ({ expiredAt: past() }), message: EXPIRED },
    ]) {
        test(`${c.name}: 폼 없이 "${c.message}"와 문제로 돌아가기, 대화상자 없음, PATCH 없음`, async ({ page }) => {
            const q = quiz();
            await resetFakes(fakes({ quizzes: [q] }));
            await signIn(page);
            await page.goto(QUIZ);
            await expect(h1(page, q.title)).toBeVisible();
            await expect(editButton(page)).toBeVisible();
            await patchFakes({ responses: { [`/studies/${S}/deeps/${Q}`]: { ...q, ...c.change() } } });
            await clickUntilVisible(editButton(page), page.getByText(c.message, { exact: true }));
            await page.waitForTimeout(800);
            await expect(page.getByText(c.message, { exact: true })).toBeVisible();
            await expect(control(page, BACK_TO_QUIZ).first()).toBeVisible();
            await expect(page.getByRole('dialog')).toHaveCount(0);
            await expect(page.getByRole('alertdialog')).toHaveCount(0);
            await expect(page.getByText('접근 불가')).toHaveCount(0);
            await expect(titleInput(page)).toHaveCount(0);
            await expect(saveButton(page)).toHaveCount(0);
            await expect(page).toHaveURL(`${BROWSER_URL}${QUIZ}`);
            expect(await backendCalls('PATCH', `/studies/${S}/deeps/${Q}`)).toEqual([]);
        });
    }
});

test.describe('29. 수정 실패', () => {
    const MESSAGE = '이미 답변이 제출된 딥스는 수정할 수 없습니다.';

    test('백엔드 message가 버튼 바로 위 role="alert"에 보이고, 입력값이 남고 버튼이 다시 켜진다', async ({ page }) => {
        await openEdit(page, quiz(), { errors: { [PATCH_KEY]: nest(403, MESSAGE) } });
        await titleInput(page).fill('가짜 실패한 수정 제목');
        await saveButton(page).click();
        await expectAlertAbove(page, saveButton(page), MESSAGE);
        await expect(saveButton(page)).toBeEnabled();
        await expect(titleInput(page)).toHaveValue('가짜 실패한 수정 제목');
        await expect(h1(page, EDIT_HEADING)).toBeVisible();
        await expect(page.getByText(UPDATED_TOAST, { exact: true })).toHaveCount(0);
    });

    test('message가 없으면 수정용 기본 문구', async ({ page }) => {
        await openEdit(page, quiz(), { errors: { [PATCH_KEY]: nest(500) } });
        await titleInput(page).fill('가짜 실패한 수정 제목');
        await saveButton(page).click();
        await expectAlertAbove(page, saveButton(page), UPDATE_FAILED);
        await expect(saveButton(page)).toBeEnabled();
    });
});

// ═════════════════════════════════════════════════════════════
// BFF(전송 경로)
// ═════════════════════════════════════════════════════════════
test.describe('BFF: 출제·수정 경로는 본문을 그대로 보내고 실패를 그대로 넘긴다', () => {
    const cookie = { Cookie: 'refresh_token=refresh-e2e' };
    const body = () => ({
        title: '가짜 제목',
        description: '<p>가짜 본문</p>',
        deadline: addDays(kstDate(), 1),
        hint: '',
        solution: '<p>가짜 해설</p>',
    });
    const routes = [
        { method: 'POST', url: `/api/studies/${S}/deeps`, key: POST_KEY, fallback: CREATE_FAILED },
        { method: 'PATCH', url: `/api/studies/${S}/deeps/${Q}`, key: PATCH_KEY, fallback: UPDATE_FAILED },
    ];

    for (const r of routes) {
        test(`${r.method} ${r.url}: 백엔드에 같은 본문`, async ({ request }) => {
            await resetFakes(fakes({ quizzes: [quiz()] }));
            const data = body();
            const res = await request.fetch(r.url, { method: r.method, data, headers: cookie });
            expect(res.status()).toBeLessThan(300);
            const calls = (await readFakes()).calls.filter((c) => `${c.method} ${c.path}` === r.key);
            expect(calls).toHaveLength(1);
            expect(calls[0].body).toEqual(data);
        });

        for (const status of [400, 403, 404]) {
            test(`${r.method} ${r.url}: 백엔드 ${status}의 상태와 message를 그대로`, async ({ request }) => {
                const message = `가짜 ${status} 메시지`;
                await resetFakes(fakes({ quizzes: [quiz()], extra: { errors: { [r.key]: nest(status, message) } } }));
                const res = await request.fetch(r.url, { method: r.method, data: body(), headers: cookie });
                expect(res.status()).toBe(status);
                expect((await res.json()).message).toBe(message);
            });
        }

        test(`${r.method} ${r.url}: message가 없으면 같은 상태와 한국어 기본 문구`, async ({ request }) => {
            await resetFakes(fakes({ quizzes: [quiz()], extra: { errors: { [r.key]: nest(500) } } }));
            const res = await request.fetch(r.url, { method: r.method, data: body(), headers: cookie });
            expect(res.status()).toBe(500);
            const { message } = await res.json();
            expect(message).toMatch(/[가-힣]/);
            expect(message).not.toMatch(/Failed/i);
        });
    }
});
