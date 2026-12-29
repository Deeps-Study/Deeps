// 이슈 #217(개편 3차 3-13): 코인 현상금 화면 인수 테스트(구현 전에 이슈 완료 조건과 백엔드 API 모양만 보고 씀).
//
// 근거: 이슈 #217 본문(화면·완료 조건 1~19), 백엔드 deeps-server#83 "API" 절(모양은 support/bounty-shape.mjs 한 곳),
// docs/decisions.md 2026-12-28 첫 줄(팀장 확정):
//   2) 참여 네트워크·5xx 실패: 서버 문구가 있으면 그것, 없으면 "참여하지 못했어요. 잠시 후 다시 시도해 주세요."
//   3) 수정 화면: 같은 카드가 켜짐+비활성, "출제한 뒤에는 현상금을 바꿀 수 없어요.", 주관식·코드 유형 버튼 비활성, 현상금 아닌 문제는 카드 없음
//   4) 유형이 객관식·O/X가 아닐 때는 "코인이 부족해요."를 보이지 않음
// 디자인 문서(docs/stage3-13-design.md)는 참고만 했다. 클래스 이름·색 같은 구현 세부는 시험하지 않는다.
//
// 가짜 백엔드: bountyApi를 켜면 출제 bounty(베팅 차감·409)·수정 제한·참여(POST …/bounty/join)·참여 전 답변 403을 흉내 낸다.
// 상세·목록의 bounty는 테스트가 응답에 넣은 값을 그대로 준다(가짜는 한 사람 기준).
// 시간: 문제 화면은 앱 서버·가짜 백엔드·브라우저 모두 실제 시계(quiz-types.spec.ts와 같음), 목록은 support/study.ts처럼 브라우저 시계 고정.
//
// QA가 정한 해석(팀장 확인 필요):
// 1. 토글 = 이름이 "코인 현상금 모드"인 role=switch(또는 checkbox). 켜짐은 checked, 누를 수 없음은 disabled.
// 2. 현상금 카드 = "코인 현상금 모드" 글에서 위로 올라가 토글과 베팅 문장("…현상금으로 걸어요")을 함께 품은 첫 조상.
//    별 버튼 = 그 카드 안의 button 5개(토글은 switch라 빠짐, DOM 순서 = 난이도 1~5).
//    "누를 수 없는 별" = disabled 또는 aria-disabled="true"이고, 강제로 눌러도 베팅 문장이 바뀌지 않는다.
//    "채워진 별" = svg(안 도형)의 계산된 fill이 none·투명이 아닌 것. 고른 난이도 = 채워진 별 개수(이슈 "선택한 난이도까지 채움").
// 3. "유형 칸 아래" = 카드 제목이 유형 버튼 넷과 보기 입력칸보다 아래이고 출제 버튼보다 위.
// 4. 헤더 코인 배지 = 헤더(banner)의 /mypage 링크 접근 이름 "보유 N 코인"(streak-badges.spec.ts와 같음).
// 5. 배너 = "코인 현상금 문제" 글에서 위로 설명 문장과 버튼("1코인 내고 참여하기"/"참여 완료")을 함께 품은 첫 조상.
//    "누를 수 없음" = disabled 또는 aria-disabled="true"이고, 강제로 눌러도 참여 요청이 없다.
// 6. "BFF를 거쳐" = 백엔드가 받은 참여 요청에 세션의 access token(Bearer)이 붙어 있다(브라우저는 백엔드에 직접 갈 수 없다).
// 7. 답변 입력을 "쓸 수 없음" = 객관식 보기 입력(radio·checkbox)과 O/X 버튼, [답변 제출하기]가 disabled(또는 aria-disabled)다.
// 8. 태그 줄 별 = role=img, 이름 "난이도 5점 중 N", 안의 채운 별 N개. 태그 순서는 유형 태그 → 별 → "상금 N코인" → "참여 N명"(1280px 한 줄에서 왼→오).
// 9. 결과 한 줄은 태그 줄(별 묶음) 아래·제목(h1) 위. "상금을 받은 사람" = myPrize가 1 이상, "출제자·정답자 없음" = 출제자이고 winnerCount 0.
// 10. 목록 "아이콘 칸" = 행 안에서 폭 34~38px 정사각형인 첫 요소(stage3-12f.spec.ts와 같음), Skull = lucide skull 경로("…1.56-3.25 8 8 0 1 0-11.12 0…")가 든 svg.
//     "칸 색 그대로" = 같은 문제를 bounty 없이 그린 행의 아이콘 칸과 배경·테두리·글자색 계산값이 같다.
// 11. 잘림·겹침(18) = 문서 가로 넘침 없음, 요소가 화면 폭 안, 글 요소가 말줄임으로 잘리지 않음(scrollWidth ≤ clientWidth),
//     같은 묶음 안 요소끼리 사각형이 겹치지 않음.
// 12. 수정 화면(17)의 "현상금 정보가 보임" = 카드 안 채운 별이 난이도 수이고 베팅 액수(2×난이도)가 글로 보인다. 누를 수 있는 별 버튼은 없다.
import type { Locator, Page } from '@playwright/test';
import { test, expect } from './support/browser';
import { BACKEND_URL, BROWSER_URL } from './support/env';
import { patchFakes, readFakes, resetFakes, type FakeAnswer, type FakeCoinTransaction, type FakeState } from './support/fakes';
import { F, quizTypeRaw } from './support/quiz-shape.mjs';
import { questState } from './support/coin-shape.mjs';
import { REASON_LABEL, detailBounty, joinPath, listBounty } from './support/bounty-shape.mjs';
import { pickDeadline } from './support/deadline';
import { clickUntilVisible } from './support/home';
import { ONGOING, PAST, S as LIST_S, member, openStudy, quizRow, sectionOf, studyFakes, type FakeQuiz } from './support/study';

test.use({ actionTimeout: 5_000 });

const S = 'study-1';
const Q = 'deeps-1';
const STUDY = `/study/${S}`;
const CREATE = `${STUDY}/create-quiz`;
const QUIZ = `${STUDY}/quiz/${Q}`;
const DETAIL_PATH = `/studies/${S}/deeps/${Q}`;
const JOIN_PATH = joinPath(S, Q);
const JOIN_KEY = `POST ${JOIN_PATH}`;

// ─── 문구(이슈 #217) ───────────────────────────────────────────
const CARD_TITLE = '코인 현상금 모드';
const CARD_DESC = '객관식과 O/X 문제에서만 사용할 수 있어요.';
const betSentence = (bet: number) => `내 코인 ${bet}개를 현상금으로 걸어요`;
const GUIDE_1 = '· 풀이자는 참여할 때 입장료 1코인을 냅니다.';
const guide2 = (bet: number) => `· 정답자는 출제자가 건 ${bet}코인을 균등 분배받습니다.`;
const GUIDE_3 = '· 출제자는 입장료를 받고, 정답자가 없으면 베팅 코인을 회수합니다.';
const LOW = '코인이 부족해요.';
const EDIT_LOCKED = '출제한 뒤에는 현상금을 바꿀 수 없어요.';
const BANNER_TITLE = '코인 현상금 문제';
const BANNER_DESC = '참여 시 1코인을 내며 정답자는 상금을 균등 분배받아요.';
const JOIN = '1코인 내고 참여하기';
const JOINED = '참여 완료';
const LOCK_NOTE = '1코인을 내고 참여하면 답변을 작성할 수 있어요.';
const JOIN_FAILED = '참여하지 못했어요. 잠시 후 다시 시도해 주세요.';
const NEED_JOIN = '현상금 문제는 참여한 뒤 답변할 수 있어요.';
const NO_CREATOR = '출제자가 없는 문제라 참여할 수 없어요.';
const starsName = (n: number) => `난이도 5점 중 ${n}`;
const prizeTag = (n: number) => `상금 ${n}코인`;
const joinTag = (n: number) => `참여 ${n}명`;
const gotPrize = (n: number) => `상금 ${n}코인을 받았어요.`;
const refundedLine = (n: number) => `정답자가 없어 ${n}코인을 돌려받았어요.`;
const splitLine = (n: number) => `정답자 ${n}명에게 상금이 나뉘었어요.`;
const NO_WINNER = '정답자가 없었어요.';
const RESULT_RE = /상금 \d+코인을 받았어요\.|정답자가 없어 \d+코인을 돌려받았어요\.|정답자 \d+명에게 상금이 나뉘었어요\.|정답자가 없었어요\./;
const LIST_META = '코인 현상금';
const TYPES = ['객관식', 'O/X', '주관식', '코드 입력'] as const;
type TypeButton = (typeof TYPES)[number];
const CREATE_HEADING = '문제 출제하기';
const CREATE_SUBMIT = '문제 출제하기';
const EDIT_HEADING = '문제 수정하기';
const SAVE = '수정 내용 저장하기';
/** 출제 성공 토스트: 보상이 있으면 "문제를 출제해 N코인을 받았어요."(coins.spec.ts), 없으면 "문제를 출제했어요." */
const CREATED_TOAST = /^\s*문제를 출제(했어요\.|해 \d+코인을 받았어요\.)/;
const UPDATED_TOAST = '문제를 수정했어요.';
const ANSWER_SUBMIT = '답변 제출하기';
/** 답변 성공 토스트: 보상이 있으면 "답변을 작성해 N코인을 받았어요." */
const SUBMITTED_TOAST = /^\s*답변을 (제출했어요\.|작성해 \d+코인을 받았어요\.)/;
const LATE_TITLE = '마감된 문제예요';
const HISTORY_TITLE = '코인 내역';

// ─── 시간 ──────────────────────────────────────────────────────
const MIN = 60_000;
const HOUR = 60 * MIN;
const DAY = 24 * HOUR;
const KST = 9 * HOUR;
const kstDate = (ms = Date.now()) => new Date(ms + KST).toISOString().slice(0, 10);
const addDays = (iso: string, n: number) => new Date(Date.parse(`${iso}T00:00:00Z`) + n * DAY).toISOString().slice(0, 10);

// ─── 가짜 데이터 ───────────────────────────────────────────────
const ME = { id: 'user-1', nickname: '풀이자 (테스트)' };
const CREATOR = { id: 'user-2', nickname: '출제자 (테스트)' };
const TITLE = '현상금 문제 (테스트): 이벤트 루프';
const CHOICES = ['콜 스택 (테스트)', '마이크로태스크 큐 (테스트)', '매크로태스크 큐 (테스트)'];
/** 상세 응답에서 bounty 칸 자체를 뺄 때 */
const NO_FIELD = Symbol('bounty 칸 없음');
type BountyValue = ReturnType<typeof detailBounty> | null | typeof NO_FIELD;

interface QuizOptions {
    type?: 'MULTIPLE_CHOICE' | 'OX';
    mine?: boolean;
    /** 지금부터 마감까지(ms). 음수면 이미 마감 */
    expiresIn?: number;
    bounty?: BountyValue;
}

function quiz({ type = 'MULTIPLE_CHOICE', mine = false, expiresIn = 2 * HOUR, bounty = detailBounty() }: QuizOptions = {}) {
    const expiredAt = Date.now() + expiresIn;
    return {
        id: Q,
        title: TITLE,
        description: '<p>현상금 문제 본문 (테스트)</p>',
        durationSeconds: 3 * 24 * 60 * 60,
        createdAt: new Date(expiredAt - 3 * DAY).toISOString(),
        expiredAt: new Date(expiredAt).toISOString(),
        hint: null as string | null,
        myAnswerStatus: 'NOT_SUBMITTED',
        isCreatedByMe: mine,
        hasAnswers: false,
        creator: { nickname: mine ? ME.nickname : CREATOR.nickname, profileImageUrl: '' },
        explanation: '<p>현상금 해설 (테스트)</p>',
        ...quizTypeRaw({ type, choices: CHOICES, correct: [1], ox: true }),
        ...(bounty === NO_FIELD ? {} : { bounty }),
    };
}
type Quiz = ReturnType<typeof quiz>;

function myAnswer(picked: number): FakeAnswer {
    return {
        answerId: 'a-me',
        authorId: ME.id,
        author: { nickname: ME.nickname, image: '' },
        content: CHOICES[picked],
        likedBy: [],
        createdAt: new Date(Date.now() - 3 * HOUR).toISOString(),
        [F.selectedChoiceIndexes]: [picked],
        [F.selectedOx]: null,
    };
}

function studyDetail() {
    const today = kstDate();
    return {
        id: S,
        title: '현상금 스터디 (테스트)',
        description: '',
        rule: '',
        status: 'IN_PROGRESS',
        startDate: addDays(today, -10),
        endDate: addDays(today, 30),
        currentMemberCount: 3,
        maxMemberCount: 10,
        tags: ['test'],
        hasPassword: false,
        hostId: CREATOR.id,
        isHost: false,
    };
}

interface FakeOptions {
    q?: Quiz | null;
    /** 내 잔액. null이면 내 정보에 coinBalance 칸이 없다(잔액을 못 읽음) */
    balance?: number | null;
    answers?: FakeAnswer[];
    lateHints?: boolean;
    bountyApi?: boolean;
    quests?: ReturnType<typeof questState>;
    tx?: FakeCoinTransaction[];
    extra?: Partial<FakeState>;
}

function fakes({ q = quiz(), balance = 20, answers = [], lateHints = false, bountyApi = true, quests = questState({ create: 5, solve: 5 }), tx = [], extra = {} }: FakeOptions = {}): Partial<FakeState> {
    const detail = studyDetail();
    const responses: Record<string, unknown> = {
        [`/studies/${S}`]: detail,
        [`/studies/${S}/preview`]: detail,
        [`/studies/${S}/members`]: [
            member({ id: ME.id, nickname: ME.nickname, isHost: false, likes: 3 }),
            member({ id: CREATOR.id, nickname: CREATOR.nickname, isHost: true, likes: 5 }),
            member({ id: 'user-3', nickname: '다른 멤버 (테스트)', isHost: false, likes: 1 }),
        ],
        [`/studies/${S}/deeps`]: q
            ? [
                  {
                      id: q.id,
                      title: q.title,
                      creator: q.creator,
                      createdAt: q.createdAt,
                      expiredAt: q.expiredAt,
                      isSubmitted: answers.some((a) => a.authorId === ME.id),
                      isCreator: q.isCreatedByMe,
                      submittedCount: answers.length,
                      type: (q as Record<string, unknown>)[F.type],
                      myResult: null,
                  },
              ]
            : [],
    };
    if (q) responses[DETAIL_PATH] = { ...q, hasAnswers: answers.length > 0 };
    const user: Record<string, unknown> = {
        id: ME.id,
        nickname: ME.nickname,
        image: null,
        accounts: [{ provider: 'google', email: 'tester@example.com' }],
        attendance: [],
    };
    if (balance !== null) user.coinBalance = balance;
    return {
        redis: { 'token:refresh-e2e': 'access-e2e' },
        accessTokens: ['access-e2e'],
        studies: [detail],
        user,
        responses,
        answersBackend: true,
        deepsBackend: true,
        quizTypes: true,
        usersBackend: true,
        coins: true,
        quests,
        coinTransactions: tx,
        lateHints,
        hints: q ? { [q.id]: [] } : {},
        bountyApi,
        answers: q ? { [q.id]: answers } : {},
        ...extra,
    };
}

const nest = (status: number, message?: string) => ({
    status,
    body: message === undefined ? { statusCode: status } : { statusCode: status, message, error: 'Error' },
});

// ─── 찾기 도우미 ───────────────────────────────────────────────
const signIn = (page: Page) => page.context().addCookies([{ name: 'refresh_token', value: 'refresh-e2e', url: BROWSER_URL }]);
const escapeRe = (t: string) => t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const text = (scope: Page | Locator, t: string) => scope.getByText(t, { exact: true }).filter({ visible: true });
/** 공백 자리에 줄바꿈·태그가 와도 같은 글로 본다 */
const loose = (scope: Page | Locator, t: string) =>
    scope.getByText(new RegExp(`^\\s*${escapeRe(t).replace(/ /g, '\\s*')}\\s*$`)).filter({ visible: true });
const h1 = (page: Page, name = TITLE) => page.getByRole('heading', { level: 1, name, exact: true });
const byLabel = (page: Page, name: string) => page.getByLabel(new RegExp(`^\\s*${name}\\s*\\*?\\s*$`));
const titleInput = (page: Page) => byLabel(page, '문제 제목');
const descEditor = (page: Page) => byLabel(page, '문제 내용');
const solEditor = (page: Page) => byLabel(page, '해설');
const pick = (scope: Page | Locator, name: string) =>
    scope.getByRole('button', { name, exact: true }).or(scope.getByRole('radio', { name, exact: true }));
const typeButton = (page: Page, name: TypeButton) => pick(page, name);
const choiceInput = (page: Page, n: number) => page.getByRole('textbox', { name: `${n}번 보기`, exact: true });
const correctBox = (page: Page, n: number) => page.getByRole('checkbox', { name: `${n}번 정답`, exact: true });
const createButton = (page: Page) => page.getByRole('button', { name: CREATE_SUBMIT, exact: true });
const saveButton = (page: Page) => page.getByRole('button', { name: SAVE, exact: true });
const answerSubmit = (page: Page) => page.getByRole('button', { name: ANSWER_SUBMIT, exact: true });
const profileLink = (page: Page) => page.getByRole('banner').locator('a[href="/mypage"]').filter({ visible: true });
const lateDialog = (page: Page) => page.getByRole('dialog', { name: LATE_TITLE, exact: true });

/** 해석 1: 토글 */
const toggle = (page: Page) =>
    page.getByRole('switch', { name: CARD_TITLE, exact: true }).or(page.getByRole('checkbox', { name: CARD_TITLE, exact: true }));
/** 해석 2: 켜진 현상금 카드(토글과 베팅 문장을 함께 품은 첫 조상) */
const bountyCard = (page: Page) =>
    text(page, CARD_TITLE)
        .first()
        .locator('xpath=ancestor::*[.//*[@role="switch" or @role="checkbox" or @type="checkbox"] and contains(normalize-space(.), "현상금으로 걸어요")][1]');
const starButtons = (page: Page) => bountyCard(page).getByRole('button');
/** 객관식 풀이 보기 입력(숨긴 radio/checkbox). 이름에 보기 글이 든다 */
const option = (page: Page, choice: string) =>
    page.getByRole('radio', { name: new RegExp(escapeRe(choice)) }).or(page.getByRole('checkbox', { name: new RegExp(escapeRe(choice)) }));
const joinButton = (page: Page) => page.getByRole('button', { name: JOIN, exact: true });
/** 해석 5: 배너 */
const bannerOf = (page: Page) =>
    page
        .getByText(BANNER_TITLE, { exact: true })
        .first()
        .locator(`xpath=ancestor::*[contains(normalize-space(.), "참여 시 1코인") and (contains(normalize-space(.), "${JOIN}") or contains(normalize-space(.), "${JOINED}"))][1]`);
const starsTag = (page: Page, n: number) => page.getByRole('img', { name: starsName(n), exact: true }).filter({ visible: true });

async function waitHydrated(locator: Locator) {
    await expect
        .poll(() => locator.first().evaluate((el) => Object.keys(el).some((k) => k.startsWith('__react'))), { message: '하이드레이션', timeout: 20_000 })
        .toBe(true);
}
async function rect(locator: Locator) {
    const b = await locator.first().boundingBox();
    if (!b) throw new Error('요소 위치를 읽지 못함');
    return b;
}
const backendCalls = async (method: string, p: string) => (await readFakes()).calls.filter((c) => c.method === method && c.path === p);
const joinCalls = () => backendCalls('POST', JOIN_PATH);
const headerBalance = (page: Page, n: number) =>
    expect(profileLink(page), `헤더 코인 배지 ${n}`).toHaveAccessibleName(new RegExp(`보유 ${n.toLocaleString('ko-KR')} 코인`), { timeout: 10_000 });
async function expectToast(page: Page, t: string | RegExp) {
    await expect(page.getByText(t, typeof t === 'string' ? { exact: true } : undefined).first(), `토스트 ${t}`).toBeAttached({ timeout: 10_000 });
}
async function typeInEditor(page: Page, editor: Locator, t: string) {
    await editor.click();
    await page.keyboard.type(t);
}
/** 누를 수 없음(disabled 또는 aria-disabled="true") */
const isOff = (locator: Locator) =>
    locator.first().evaluate((el) => (el as HTMLButtonElement).disabled === true || el.getAttribute('aria-disabled') === 'true');

/** 해석 2·8: 채운 별 개수(svg 안 첫 도형의 계산된 fill) */
const filledStars = (scope: Locator) =>
    scope.first().evaluate((root) => {
        const solid = (c: string) => {
            if (!c || c === 'none' || c === 'transparent') return false;
            const m = c.match(/^rgba\(([^)]+)\)$/);
            return !(m && Number(m[1].split(',').pop()) <= 0.05);
        };
        return Array.from(root.querySelectorAll('svg')).filter((svg) => {
            const shape = svg.querySelector('path, polygon, circle, rect') ?? svg;
            return solid(getComputedStyle(shape).fill);
        }).length;
    });
const filledInButtons = (buttons: Locator) =>
    buttons.evaluateAll((els) =>
        els.map((root) => {
            const svg = root.querySelector('svg');
            if (!svg) return false;
            const shape = svg.querySelector('path, polygon, circle, rect') ?? svg;
            const c = getComputedStyle(shape).fill;
            if (!c || c === 'none' || c === 'transparent') return false;
            const m = c.match(/^rgba\(([^)]+)\)$/);
            return !(m && Number(m[1].split(',').pop()) <= 0.05);
        }),
    );

/** 문서 가로 넘침(px) */
const pageOverflow = (page: Page) => page.evaluate(() => Math.max(document.documentElement.scrollWidth, document.body.scrollWidth) - window.innerWidth);

/** 해석 11: 묶음 요소들이 화면 폭 안이고, 말줄임으로 잘리지 않고, 서로 겹치지 않는다 */
async function expectLaidOut(page: Page, items: [string, Locator][], where: string) {
    const width = page.viewportSize()!.width;
    const boxes: [string, { x: number; y: number; width: number; height: number }][] = [];
    for (const [name, loc] of items) {
        await expect(loc.first(), `${where} ${name} 보임`).toBeVisible();
        const b = await rect(loc);
        expect(b.x, `${where} ${name} 왼쪽이 화면 안`).toBeGreaterThanOrEqual(-0.5);
        expect(b.x + b.width, `${where} ${name} 오른쪽이 화면(${width}px) 안`).toBeLessThanOrEqual(width + 0.5);
        // 버튼·토글은 누르는 영역(가상 요소)이 밖으로 나올 수 있어 글 잘림 검사에서 뺀다
        const cut = await loc.first().evaluate((el) => (el.matches('button, input, [role="switch"], [role="checkbox"]') ? 0 : el.scrollWidth - el.clientWidth));
        expect(cut, `${where} ${name} 글이 잘리지 않음(scrollWidth-clientWidth)`).toBeLessThanOrEqual(1);
        boxes.push([name, b]);
    }
    for (let i = 0; i < boxes.length; i += 1) {
        for (let j = i + 1; j < boxes.length; j += 1) {
            const [an, a] = boxes[i];
            const [bn, b] = boxes[j];
            const ox = Math.min(a.x + a.width, b.x + b.width) - Math.max(a.x, b.x);
            const oy = Math.min(a.y + a.height, b.y + b.height) - Math.max(a.y, b.y);
            expect(ox > 1 && oy > 1, `${where} ${an}·${bn} 겹치지 않음 ${JSON.stringify({ a, b })}`).toBe(false);
        }
    }
    expect(await pageOverflow(page), `${where} 문서 가로 넘침 없음`).toBeLessThanOrEqual(0);
}

// ─── 화면 열기 ─────────────────────────────────────────────────
async function openCreate(page: Page, o: FakeOptions = {}, width = 1280) {
    await resetFakes(fakes({ q: null, ...o }));
    await page.setViewportSize({ width, height: 900 });
    await signIn(page);
    await page.goto(CREATE);
    await expect(h1(page, CREATE_HEADING)).toBeVisible();
    await waitHydrated(titleInput(page));
    await expect(descEditor(page)).toBeVisible();
}

async function fillBase(page: Page, title = '새 현상금 문제 (테스트)') {
    await titleInput(page).fill(title);
    await typeInEditor(page, descEditor(page), '새 본문 (테스트)');
    await pickDeadline(page, addDays(kstDate(), 2));
    await typeInEditor(page, solEditor(page), '새 해설 (테스트)');
}
async function fillChoices(page: Page) {
    await choiceInput(page, 1).fill('보기 하나 (테스트)');
    await choiceInput(page, 2).fill('보기 둘 (테스트)');
    await correctBox(page, 2).check();
}
async function chooseType(page: Page, name: TypeButton) {
    await typeButton(page, name).click();
}
/** 토글을 켜고 카드가 펼쳐질 때까지 기다린다 */
async function turnOn(page: Page) {
    const t = toggle(page);
    await waitHydrated(t);
    await t.click();
    await expect(t).toBeChecked();
    await expect(loose(page, betSentence(4)).or(loose(page, betSentence(2)))).toHaveCount(1);
}
async function expectSentence(page: Page, bet: number, where: string) {
    await expect(loose(page, betSentence(bet)), `${where} "${betSentence(bet)}"`).toHaveCount(1);
    await expect(loose(page, guide2(bet)), `${where} "${guide2(bet)}"`).toHaveCount(1);
}
async function expectDifficulty(page: Page, n: number, where: string) {
    await expectSentence(page, 2 * n, where);
    await expect.poll(() => filledInButtons(starButtons(page)), { message: `${where} 별 1~${n} 채움` }).toEqual([1, 2, 3, 4, 5].map((i) => i <= n));
}

async function openQuiz(page: Page, o: FakeOptions = {}, width = 1280) {
    await resetFakes(fakes(o));
    await page.setViewportSize({ width, height: 900 });
    await signIn(page);
    await page.goto(QUIZ);
    await expect(h1(page)).toBeVisible({ timeout: 15_000 });
    await waitHydrated(h1(page));
}

async function expectLocked(page: Page, where: string, type: 'MULTIPLE_CHOICE' | 'OX' = 'MULTIPLE_CHOICE') {
    await expect(loose(page, LOCK_NOTE), `${where} 안내 "${LOCK_NOTE}"`).toHaveCount(1);
    if (type === 'MULTIPLE_CHOICE') {
        for (const c of CHOICES) {
            const o = option(page, c);
            await expect(o, `${where} 보기 "${c}" 입력`).toHaveCount(1);
            expect(await isOff(o), `${where} 보기 "${c}" 쓸 수 없음`).toBe(true);
        }
    } else {
        for (const l of ['O', 'X']) expect(await isOff(pick(page, l)), `${where} ${l} 쓸 수 없음`).toBe(true);
    }
    await expect(answerSubmit(page), `${where} [답변 제출하기]`).toHaveCount(1);
    expect(await isOff(answerSubmit(page)), `${where} [답변 제출하기] 쓸 수 없음`).toBe(true);
}
async function expectWritable(page: Page, where: string) {
    await expect(loose(page, LOCK_NOTE), `${where} 안내 없음`).toHaveCount(0);
    for (const c of CHOICES) {
        await expect(option(page, c)).toHaveCount(1);
        expect(await isOff(option(page, c)), `${where} 보기 "${c}" 쓸 수 있음`).toBe(false);
    }
}

// ═════════════════════════════════════════════════════════════
// 0. 가짜 백엔드 계약(bounty-shape.mjs 흉내가 API 절과 같은지)
// ═════════════════════════════════════════════════════════════
test.describe('0. 가짜 백엔드 계약(현상금 API 흉내)', () => {
    const call = async (method: string, p: string, body?: unknown) => {
        const res = await fetch(`${BACKEND_URL}${p}`, {
            method,
            headers: { authorization: 'Bearer access-e2e', 'content-type': 'application/json' },
            body: body === undefined ? undefined : JSON.stringify(body),
        });
        return { status: res.status, body: (await res.json().catch(() => null)) as Record<string, unknown> | null };
    };
    const base = (extra: Record<string, unknown> = {}) => ({
        title: '계약 (테스트)',
        description: '<p>본문</p>',
        solution: '<p>해설</p>',
        deadline: addDays(kstDate(), 2),
        type: 'MULTIPLE_CHOICE',
        choices: ['하나', '둘'],
        correctChoiceIndexes: [0],
        ...extra,
    });

    test('출제: bounty 있으면 베팅 차감·응답 bounty, 주관식 400, 난이도 6 400, 잔액 부족 409, 꺼지면 400', async () => {
        await resetFakes(fakes({ q: null, balance: 10 }));
        const ok = await call('POST', `/studies/${S}/deeps`, base({ bounty: { difficulty: 3 } }));
        expect(ok.status).toBe(201);
        expect(ok.body?.bounty).toEqual({ difficulty: 3, prize: 6 });
        expect((ok.body?.coinReward as { balance: number }).balance, '10 + 출제 1 − 베팅 6').toBe(5);
        expect((await call('POST', `/studies/${S}/deeps`, { ...base({ bounty: { difficulty: 1 } }), type: 'SUBJECTIVE', choices: undefined, correctChoiceIndexes: undefined })).status).toBe(400);
        expect((await call('POST', `/studies/${S}/deeps`, base({ bounty: { difficulty: 6 } }))).status).toBe(400);
        const low = await call('POST', `/studies/${S}/deeps`, base({ bounty: { difficulty: 5 } }));
        expect(low.status).toBe(409);
        expect(low.body?.message).toBe(LOW);
        await resetFakes(fakes({ q: null, balance: 10, bountyApi: false }));
        expect((await call('POST', `/studies/${S}/deeps`, base({ bounty: { difficulty: 1 } }))).status, '옛 백엔드는 모르는 필드 400').toBe(400);
    });

    test('참여: 200 → 잔액 −1·참여 수 +1, 다시 보내면 charged 0, 잔액 0이면 409, 참여 전 답변 403·참여 뒤 201', async () => {
        await resetFakes(fakes({ balance: 1 }));
        expect((await call('POST', `/studies/${S}/deeps/${Q}/answers`, { selectedChoiceIndexes: [1] })).body?.message).toBe(NEED_JOIN);
        const first = await call('POST', JOIN_PATH);
        expect(first).toEqual({ status: 200, body: { joined: true, charged: 1, balance: 0, participantCount: 3 } });
        expect((await call('POST', JOIN_PATH)).body).toEqual({ joined: true, charged: 0, balance: 0, participantCount: 3 });
        expect(((await call('GET', DETAIL_PATH)).body?.bounty as { joined: boolean }).joined).toBe(true);
        expect((await call('POST', `/studies/${S}/deeps/${Q}/answers`, { selectedChoiceIndexes: [1] })).status).toBe(201);
        await resetFakes(fakes({ balance: 0 }));
        expect(await call('POST', JOIN_PATH)).toMatchObject({ status: 409, body: { message: LOW } });
        await resetFakes(fakes({ q: quiz({ mine: true }) }));
        expect((await call('POST', JOIN_PATH)).status, '출제자 403').toBe(403);
    });
});

// ═════════════════════════════════════════════════════════════
// 1~4. 출제 화면 카드·토글·별
// ═════════════════════════════════════════════════════════════
test.describe('1. 출제 화면 "코인 현상금 모드" 카드', () => {
    test('유형 칸 아래에 제목·설명이 보이고, 객관식·O/X에서만 토글을 켤 수 있다', async ({ page }) => {
        await openCreate(page);
        const title = text(page, CARD_TITLE);
        await expect(title, '카드 제목').toHaveCount(1);
        await expect(loose(page, CARD_DESC), '설명').toHaveCount(1);
        const t = await rect(title);
        for (const name of TYPES) {
            const b = await rect(typeButton(page, name));
            expect(t.y, `카드는 유형 버튼 "${name}" 아래`).toBeGreaterThanOrEqual(b.y + b.height - 1);
        }
        const lastChoice = await rect(choiceInput(page, 2));
        expect(t.y, '카드는 보기 입력칸 아래(유형 칸 전체 아래)').toBeGreaterThanOrEqual(lastChoice.y + lastChoice.height - 1);
        expect(t.y, '카드는 출제 버튼 위').toBeLessThan((await rect(createButton(page))).y);
        const sw = toggle(page);
        await expect(sw, '토글 하나').toHaveCount(1);
        await expect(sw, '처음은 꺼짐').not.toBeChecked();
        for (const [name, enabled] of [
            ['객관식', true],
            ['O/X', true],
            ['주관식', false],
            ['코드 입력', false],
            ['객관식', true],
        ] as const) {
            await chooseType(page, name);
            if (enabled) await expect(sw, `${name}: 켤 수 있음`).toBeEnabled();
            else await expect(sw, `${name}: 켤 수 없음`).toBeDisabled();
            await expect(loose(page, CARD_DESC), `${name}: 설명 그대로`).toHaveCount(1);
        }
    });

    test('O/X에서도 켜면 상자가 열린다', async ({ page }) => {
        await openCreate(page);
        await chooseType(page, 'O/X');
        await turnOn(page);
        await expectDifficulty(page, 2, 'O/X 켬');
    });
});

test.describe('2. 켠 채 주관식·코드로 바꾸면 꺼지고 비활성, 돌아와도 자동으로 켜지지 않음', () => {
    for (const other of ['주관식', '코드 입력'] as const) {
        test(`객관식에서 켬 → ${other} → 꺼짐·비활성·상자 없음 → 객관식: 꺼진 채 켤 수 있음`, async ({ page }) => {
            await openCreate(page);
            await turnOn(page);
            await chooseType(page, other);
            const sw = toggle(page);
            await expect(sw, `${other}: 꺼짐`).not.toBeChecked();
            await expect(sw, `${other}: 비활성`).toBeDisabled();
            await expect(page.getByText(/현상금으로 걸어요/).filter({ visible: true }), `${other}: 상자 없음`).toHaveCount(0);
            await chooseType(page, '객관식');
            await expect(sw, '객관식으로 돌아와도 꺼짐').not.toBeChecked();
            await expect(sw).toBeEnabled();
            await page.waitForTimeout(300);
            await expect(sw, '0.3초 뒤에도 꺼짐').not.toBeChecked();
            await expect(page.getByText(/현상금으로 걸어요/).filter({ visible: true })).toHaveCount(0);
        });
    }

    test('O/X에서 켬 → 객관식: 켜진 채 그대로(둘 다 되는 유형)', async ({ page }) => {
        await openCreate(page);
        await chooseType(page, 'O/X');
        await turnOn(page);
        await chooseType(page, '객관식');
        await expect(toggle(page)).toBeChecked();
        await expectDifficulty(page, 2, 'O/X → 객관식');
    });
});

test.describe('3. 켜면 기본 난이도 2, 베팅 문장·안내 3줄, 별 N → 2N', () => {
    test('기본 2 → "내 코인 4개를 현상금으로 걸어요"와 안내 3줄, 별 1~5를 누르면 2·4·6·8·10', async ({ page }) => {
        await openCreate(page, { balance: 20 });
        await turnOn(page);
        await expect(starButtons(page), '별 버튼 5개').toHaveCount(5);
        await expectDifficulty(page, 2, '기본');
        await expect(loose(page, GUIDE_1), '안내 1').toHaveCount(1);
        await expect(loose(page, GUIDE_3), '안내 3').toHaveCount(1);
        // 순서: 베팅 문장 → 별 → 안내 3줄
        const s = await rect(loose(page, betSentence(4)));
        const st = await rect(starButtons(page).first());
        const g1 = await rect(loose(page, GUIDE_1));
        const g2 = await rect(loose(page, guide2(4)));
        const g3 = await rect(loose(page, GUIDE_3));
        expect(s.y + s.height, '문장 아래 별').toBeLessThanOrEqual(st.y + 1);
        expect(st.y + st.height, '별 아래 안내').toBeLessThanOrEqual(g1.y + 1);
        expect(g1.y, '안내 1 → 2').toBeLessThan(g2.y);
        expect(g2.y, '안내 2 → 3').toBeLessThan(g3.y);
        for (const n of [5, 1, 3, 4, 2]) {
            await starButtons(page).nth(n - 1).click();
            await expectDifficulty(page, n, `별 ${n}`);
        }
    });

    test('끄면 상자가 사라지고 다시 켜면 다시 열린다', async ({ page }) => {
        await openCreate(page, { balance: 20 });
        await turnOn(page);
        await toggle(page).click();
        await expect(toggle(page)).not.toBeChecked();
        await expect(page.getByText(/현상금으로 걸어요/).filter({ visible: true })).toHaveCount(0);
        await expect(loose(page, GUIDE_1)).toHaveCount(0);
        await toggle(page).click();
        await expect(toggle(page)).toBeChecked();
        await expect(loose(page, GUIDE_1)).toHaveCount(1);
    });
});

test.describe('4. 보유 코인에 따른 제한', () => {
    test('보유 5: 별 1·2만 고를 수 있고 3~5는 누를 수 없으며 "코인이 부족해요."', async ({ page }) => {
        await openCreate(page, { balance: 5 });
        await turnOn(page);
        await expectDifficulty(page, 2, '보유 5 켬');
        const stars = starButtons(page);
        for (const n of [1, 2]) expect(await isOff(stars.nth(n - 1)), `별 ${n} 고를 수 있음`).toBe(false);
        for (const n of [3, 4, 5]) expect(await isOff(stars.nth(n - 1)), `별 ${n} 누를 수 없음`).toBe(true);
        await expect(text(page, LOW).first(), '"코인이 부족해요."').toBeVisible();
        for (const n of [4, 3, 5]) await stars.nth(n - 1).click({ force: true });
        await page.waitForTimeout(300);
        await expectDifficulty(page, 2, '못 고르는 별을 눌러도 그대로');
        await stars.nth(0).click();
        await expectDifficulty(page, 1, '별 1');
    });

    test('보유 3: 켤 때 난이도 1(걸 수 있는 가장 높은 난이도)', async ({ page }) => {
        await openCreate(page, { balance: 3 });
        const t = toggle(page);
        await waitHydrated(t);
        await t.click();
        await expect(t).toBeChecked();
        await expectDifficulty(page, 1, '보유 3 켬');
        expect(await isOff(starButtons(page).nth(1)), '별 2(4코인) 누를 수 없음').toBe(true);
        await expect(text(page, LOW).first()).toBeVisible();
    });

    test('보유 1: 토글을 켤 수 없고 "코인이 부족해요."', async ({ page }) => {
        await openCreate(page, { balance: 1 });
        const t = toggle(page);
        await waitHydrated(t);
        await expect(t).toBeDisabled();
        await expect(text(page, LOW).first()).toBeVisible();
        await t.click({ force: true });
        await page.waitForTimeout(300);
        await expect(t).not.toBeChecked();
        await expect(page.getByText(/현상금으로 걸어요/).filter({ visible: true })).toHaveCount(0);
    });

    test('보유 1이어도 유형이 주관식·코드면 "코인이 부족해요."를 보이지 않는다(팀장 확정 4)', async ({ page }) => {
        await openCreate(page, { balance: 1 });
        await expect(text(page, LOW).first()).toBeVisible();
        for (const name of ['주관식', '코드 입력'] as const) {
            await chooseType(page, name);
            await expect(toggle(page)).toBeDisabled();
            await expect(text(page, LOW), `${name}: 문구 없음`).toHaveCount(0);
            await expect(loose(page, CARD_DESC)).toHaveCount(1);
        }
        await chooseType(page, 'O/X');
        await expect(text(page, LOW).first(), 'O/X로 돌아오면 다시 보임').toBeVisible();
    });

    test('잔액을 못 읽으면(내 정보에 잔액 없음) 모두 고를 수 있다', async ({ page }) => {
        await openCreate(page, { balance: null });
        await turnOn(page);
        await expectDifficulty(page, 2, '잔액 모름 켬');
        for (let n = 1; n <= 5; n += 1) expect(await isOff(starButtons(page).nth(n - 1)), `별 ${n}`).toBe(false);
        await starButtons(page).nth(4).click();
        await expectDifficulty(page, 5, '별 5');
        await expect(text(page, LOW)).toHaveCount(0);
    });
});

// ═════════════════════════════════════════════════════════════
// 5~6. 출제 요청·응답
// ═════════════════════════════════════════════════════════════
const createBody = async () => {
    const calls = await backendCalls('POST', `/studies/${S}/deeps`);
    expect(calls, '출제 요청 한 번').toHaveLength(1);
    return calls[0].body as Record<string, unknown>;
};

test.describe('5. 출제 본문의 bounty', () => {
    test('객관식 켜고 별 3 → 본문 bounty: { difficulty: 3 }', async ({ page }) => {
        await openCreate(page, { balance: 20 });
        await fillBase(page);
        await fillChoices(page);
        await turnOn(page);
        await starButtons(page).nth(2).click();
        await expectDifficulty(page, 3, '별 3');
        await createButton(page).click();
        await expectToast(page, CREATED_TOAST);
        expect((await createBody()).bounty).toEqual({ difficulty: 3 });
    });

    test('O/X 켜고 기본 → 본문 bounty: { difficulty: 2 }', async ({ page }) => {
        await openCreate(page, { balance: 20 });
        await fillBase(page);
        await chooseType(page, 'O/X');
        await pick(page, '정답 O').click();
        await turnOn(page);
        await createButton(page).click();
        await expectToast(page, CREATED_TOAST);
        expect((await createBody()).bounty).toEqual({ difficulty: 2 });
    });

    for (const [name, steps] of [
        ['한 번도 켜지 않음', async (_page: Page) => {}],
        ['켰다가 끔', async (page: Page) => {
            await turnOn(page);
            await toggle(page).click();
            await expect(toggle(page)).not.toBeChecked();
        }],
    ] as const) {
        test(`객관식 ${name} → 본문에 bounty 없음`, async ({ page }) => {
            await openCreate(page, { balance: 20 });
            await fillBase(page);
            await fillChoices(page);
            await steps(page);
            await createButton(page).click();
            await expectToast(page, CREATED_TOAST);
            expect(await createBody()).not.toHaveProperty('bounty');
        });
    }

    test('켠 채 주관식으로 바꿔 출제 → 본문에 bounty 없음', async ({ page }) => {
        await openCreate(page, { balance: 20 });
        await fillBase(page);
        await turnOn(page);
        await chooseType(page, '주관식');
        await createButton(page).click();
        await expectToast(page, CREATED_TOAST);
        const body = await createBody();
        expect(body).not.toHaveProperty('bounty');
        expect(body.type).toBe('SUBJECTIVE');
    });
});

test.describe('6. 출제 응답: 409면 문구·입력 유지, 성공이면 헤더 잔액 = 응답 잔액', () => {
    test('409 "코인이 부족해요." → 문구가 보이고 제목·보기·현상금 상자가 그대로, 같은 화면', async ({ page }) => {
        await openCreate(page, { balance: 20, extra: { errors: { [`POST /studies/${S}/deeps`]: nest(409, LOW) } } });
        await fillBase(page, '지워지면 안 되는 제목 (테스트)');
        await fillChoices(page);
        await turnOn(page);
        await starButtons(page).nth(3).click();
        await createButton(page).click();
        await expect(text(page, LOW).first(), '409 문구').toBeVisible({ timeout: 10_000 });
        await expect(h1(page, CREATE_HEADING), '출제 화면 그대로').toBeVisible();
        await expect(titleInput(page)).toHaveValue('지워지면 안 되는 제목 (테스트)');
        await expect(choiceInput(page, 1)).toHaveValue('보기 하나 (테스트)');
        await expect(correctBox(page, 2)).toBeChecked();
        await expect(toggle(page)).toBeChecked();
        await expectDifficulty(page, 4, '409 뒤');
        await headerBalance(page, 20);
    });

    test('성공: 헤더 코인 배지가 응답 잔액(20 + 출제 1 − 베팅 6 = 15)이 된다', async ({ page }) => {
        await openCreate(page, { balance: 20 });
        await headerBalance(page, 20);
        await fillBase(page);
        await fillChoices(page);
        await turnOn(page);
        await starButtons(page).nth(2).click();
        await createButton(page).click();
        await expectToast(page, CREATED_TOAST);
        const calls = await backendCalls('POST', `/studies/${S}/deeps`);
        expect(calls).toHaveLength(1);
        await headerBalance(page, 15);
    });
});

// ═════════════════════════════════════════════════════════════
// 7~13. 문제 화면
// ═════════════════════════════════════════════════════════════
test.describe('7. 상세 bounty → 태그 줄, 없으면 태그·배너 없음', () => {
    test('난이도 3·상금 6·참여 2: 유형 태그 → 별(이름 "난이도 5점 중 3", 3개 채움) → "상금 6코인" → "참여 2명", 제목 위', async ({ page }) => {
        await openQuiz(page, { q: quiz({ bounty: detailBounty({ difficulty: 3, participantCount: 2 }) }) });
        const stars = starsTag(page, 3);
        await expect(stars, '별 묶음 이름').toHaveCount(1);
        expect(await filledStars(stars), '채운 별 3개').toBe(3);
        expect(await stars.evaluate((el) => el.querySelectorAll('svg').length), '별 5개').toBe(5);
        const typeTag = text(page, '객관식').first();
        const prize = text(page, prizeTag(6));
        const joined = text(page, joinTag(2));
        await expect(prize).toHaveCount(1);
        await expect(joined).toHaveCount(1);
        const [ty, st, pr, jo, h] = [await rect(typeTag), await rect(stars), await rect(prize), await rect(joined), await rect(h1(page))];
        const mid = (b: { y: number; height: number }) => b.y + b.height / 2;
        for (const [n, b] of [['별', st], ['상금', pr], ['참여', jo]] as const) {
            expect(Math.abs(mid(b) - mid(ty)), `${n}는 유형 태그와 같은 줄(1280px)`).toBeLessThanOrEqual(8);
            expect(b.y + b.height, `${n}는 제목 위`).toBeLessThanOrEqual(h.y + 1);
        }
        expect(ty.x, '유형 → 별').toBeLessThan(st.x);
        expect(st.x, '별 → 상금').toBeLessThan(pr.x);
        expect(pr.x, '상금 → 참여').toBeLessThan(jo.x);
    });

    for (const d of [1, 5]) {
        test(`난이도 ${d}: 별 이름 "${starsName(d)}", 채운 별 ${d}개, "상금 ${2 * d}코인"`, async ({ page }) => {
            await openQuiz(page, { q: quiz({ bounty: detailBounty({ difficulty: d, participantCount: 0 }) }) });
            await expect(starsTag(page, d)).toHaveCount(1);
            expect(await filledStars(starsTag(page, d))).toBe(d);
            await expect(text(page, prizeTag(2 * d))).toHaveCount(1);
            await expect(text(page, joinTag(0))).toHaveCount(1);
        });
    }

    for (const [name, bounty] of [
        ['bounty: null', null],
        ['bounty 칸 없음(옛 백엔드)', NO_FIELD],
    ] as const) {
        test(`${name}: 별·상금·참여 태그와 배너가 없고 답변을 바로 쓸 수 있다`, async ({ page }) => {
            await openQuiz(page, { q: quiz({ bounty }), bountyApi: bounty !== NO_FIELD });
            await expect(text(page, '객관식').first(), '유형 태그는 그대로').toBeVisible();
            await expect(page.getByRole('img', { name: /^난이도 5점 중/ }), '별 없음').toHaveCount(0);
            await expect(page.getByText(/^\s*상금 \d+코인\s*$/), '상금 없음').toHaveCount(0);
            await expect(page.getByText(/^\s*참여 \d+명\s*$/), '참여 없음').toHaveCount(0);
            await expect(text(page, BANNER_TITLE), '배너 없음').toHaveCount(0);
            await expect(joinButton(page)).toHaveCount(0);
            await expectWritable(page, name);
            await expect(page.getByText(RESULT_RE)).toHaveCount(0);
        });
    }
});

test.describe('8. 풀이자·마감 전·미참여: 배너와 참여 버튼, 답변 잠김', () => {
    test('객관식: 배너 제목·설명·"1코인 내고 참여하기", 답변 위 안내, 보기·제출 쓸 수 없음, 눌러도 요청 없음', async ({ page }) => {
        await openQuiz(page);
        const banner = bannerOf(page);
        await expect(banner, '배너').toHaveCount(1);
        await expect(text(banner, BANNER_TITLE)).toBeVisible();
        await expect(loose(banner, BANNER_DESC)).toBeVisible();
        await expect(joinButton(page)).toHaveCount(1);
        expect(await isOff(joinButton(page)), '참여 버튼은 누를 수 있음(잔액 20)').toBe(false);
        expect((await rect(banner)).y + 1, '배너는 본문 위쪽(제목보다 먼저 시작)').toBeLessThanOrEqual((await rect(h1(page))).y + (await rect(h1(page))).height);
        await expectLocked(page, '미참여');
        // 안내는 답변 입력 위
        expect((await rect(loose(page, LOCK_NOTE))).y, '안내는 보기 위').toBeLessThan((await rect(page.getByText(CHOICES[0], { exact: true }).filter({ visible: true }))).y);
        await page.getByText(CHOICES[1], { exact: true }).filter({ visible: true }).first().click({ force: true });
        await answerSubmit(page).click({ force: true });
        await page.waitForTimeout(500);
        expect(await backendCalls('POST', `/studies/${S}/deeps/${Q}/answers`), '답변 요청 없음').toEqual([]);
        expect(await joinCalls(), '참여 요청 없음').toEqual([]);
    });

    test('O/X: O·X 버튼과 제출이 잠기고 안내가 보인다', async ({ page }) => {
        await openQuiz(page, { q: quiz({ type: 'OX' }) });
        await expect(bannerOf(page)).toHaveCount(1);
        await expectLocked(page, 'O/X 미참여', 'OX');
    });
});

test.describe('9. 참여하기: BFF로 한 번, 성공하면 참여 완료·참여 수 +1·헤더 잔액·답변 가능, 처리 중 다시 못 누름', () => {
    test('참여 → "참여 완료"·"참여 3명"·헤더 6·안내 사라짐 → 답변 제출 성공', async ({ page }) => {
        await openQuiz(page, { balance: 7 });
        await headerBalance(page, 7);
        await expect(text(page, joinTag(2))).toHaveCount(1);
        const join = joinButton(page);
        await waitHydrated(join);
        await join.click();
        await expect(text(bannerOf(page), JOINED), '"참여 완료"').toBeVisible({ timeout: 10_000 });
        await expect(joinButton(page), '참여 버튼 사라짐').toHaveCount(0);
        await expect(text(page, joinTag(3)), '참여 수 +1').toHaveCount(1);
        await expect(text(page, joinTag(2))).toHaveCount(0);
        await headerBalance(page, 6);
        const calls = await joinCalls();
        expect(calls, '참여 요청 한 번').toHaveLength(1);
        expect(calls[0].authorization, 'BFF가 세션 토큰을 붙여 보냄').toBe('Bearer access-e2e');
        await expectWritable(page, '참여 뒤');
        await page.getByText(CHOICES[1], { exact: true }).filter({ visible: true }).first().click();
        await expect(answerSubmit(page)).toBeEnabled();
        await answerSubmit(page).click();
        await expectToast(page, SUBMITTED_TOAST);
        const answers = (await readFakes()).answers[Q] ?? [];
        expect(answers.some((a) => a.authorId === ME.id), '답변이 저장됨').toBe(true);
    });

    test('처리 중(응답 1.5초)에는 버튼을 다시 누를 수 없고 요청은 한 번', async ({ page }) => {
        await openQuiz(page, { balance: 7, extra: { delays: { [JOIN_KEY]: 1_500 } } });
        const join = joinButton(page);
        await waitHydrated(join);
        await join.evaluate((el) => el.setAttribute('data-qa-join', '1'));
        const marked = page.locator('[data-qa-join="1"]');
        await join.click();
        await expect
            .poll(async () => (await marked.count()) === 0 || (await isOff(marked)), { message: '처리 중 누를 수 없음(사라졌거나 꺼짐)', timeout: 700 })
            .toBe(true);
        for (let i = 0; i < 2; i += 1) if ((await marked.count()) > 0) await marked.click({ force: true, timeout: 1_000 }).catch(() => undefined);
        await expect(text(bannerOf(page), JOINED)).toBeVisible({ timeout: 10_000 });
        await page.waitForTimeout(500);
        expect(await joinCalls(), '요청 한 번').toHaveLength(1);
        await headerBalance(page, 6);
    });

    test('빠르게 두 번 눌러도 요청은 한 번', async ({ page }) => {
        await openQuiz(page, { balance: 7, extra: { delays: { [JOIN_KEY]: 800 } } });
        const join = joinButton(page);
        await waitHydrated(join);
        await join.dblclick();
        await expect(text(bannerOf(page), JOINED)).toBeVisible({ timeout: 10_000 });
        await page.waitForTimeout(500);
        expect(await joinCalls()).toHaveLength(1);
    });
});

test.describe('10. 잔액 0·409·403·실패', () => {
    test('잔액 0: 참여 버튼을 누를 수 없고 "코인이 부족해요.", 눌러도 요청 없음', async ({ page }) => {
        await openQuiz(page, { balance: 0 });
        const join = joinButton(page);
        await expect(join).toHaveCount(1);
        expect(await isOff(join), '누를 수 없음').toBe(true);
        await expect(text(bannerOf(page), LOW), '배너 안 "코인이 부족해요."').toBeVisible();
        await join.click({ force: true });
        await page.waitForTimeout(500);
        expect(await joinCalls()).toEqual([]);
        await expect(text(page, JOINED)).toHaveCount(0);
        await expectLocked(page, '잔액 0');
    });

    test('서버 409: "코인이 부족해요."가 보이고 참여 상태·참여 수·헤더 잔액이 그대로', async ({ page }) => {
        await openQuiz(page, { balance: 5, extra: { errors: { [JOIN_KEY]: nest(409, LOW) } } });
        const join = joinButton(page);
        await waitHydrated(join);
        await join.click();
        await expect(text(bannerOf(page), LOW)).toBeVisible({ timeout: 10_000 });
        await expect(text(page, JOINED)).toHaveCount(0);
        await expect(text(page, joinTag(2))).toHaveCount(1);
        await headerBalance(page, 5);
        await expectLocked(page, '409 뒤');
    });

    test('서버 403: 서버 문구가 보이고 참여 상태가 바뀌지 않는다', async ({ page }) => {
        await openQuiz(page, { extra: { errors: { [JOIN_KEY]: nest(403, NO_CREATOR) } } });
        const join = joinButton(page);
        await waitHydrated(join);
        await join.click();
        await expect(text(page, NO_CREATOR).first()).toBeVisible({ timeout: 10_000 });
        await expect(text(page, JOINED)).toHaveCount(0);
        await expect(text(page, joinTag(2))).toHaveCount(1);
        await expectLocked(page, '403 뒤');
    });

    test('네트워크 끊김: "참여하지 못했어요. 잠시 후 다시 시도해 주세요.", 다시 눌러 성공할 수 있다(팀장 확정 2)', async ({ page }) => {
        await openQuiz(page, { balance: 7, extra: { failures: { [JOIN_PATH]: 'drop' } } });
        const join = joinButton(page);
        await waitHydrated(join);
        await join.click();
        await expect(text(page, JOIN_FAILED).first()).toBeVisible({ timeout: 10_000 });
        await expect(text(page, JOINED)).toHaveCount(0);
        await headerBalance(page, 7);
        await patchFakes({ failures: { [JOIN_PATH]: null } });
        await expect(joinButton(page)).toBeEnabled();
        await joinButton(page).click();
        await expect(text(bannerOf(page), JOINED)).toBeVisible({ timeout: 10_000 });
        await headerBalance(page, 6);
    });

    test('서버 500(문구 없음): "참여하지 못했어요. 잠시 후 다시 시도해 주세요."', async ({ page }) => {
        await openQuiz(page, { extra: { errors: { [JOIN_KEY]: nest(500) } } });
        const join = joinButton(page);
        await waitHydrated(join);
        await join.click();
        await expect(text(page, JOIN_FAILED).first()).toBeVisible({ timeout: 10_000 });
        await expect(text(page, JOINED)).toHaveCount(0);
    });

    test('서버 503(문구 있음): 서버 문구가 보인다(팀장 확정 2)', async ({ page }) => {
        const msg = '현상금 참여를 잠시 쉬고 있어요. (테스트)';
        await openQuiz(page, { extra: { errors: { [JOIN_KEY]: nest(503, msg) } } });
        const join = joinButton(page);
        await waitHydrated(join);
        await join.click();
        await expect(text(page, msg).first()).toBeVisible({ timeout: 10_000 });
        await expect(text(page, JOINED)).toHaveCount(0);
    });
});

test.describe('11. 이미 참여(joined: true)로 열면 처음부터 참여 완료', () => {
    test('"참여 완료", 참여 버튼·안내 없음, 답변을 쓸 수 있다', async ({ page }) => {
        await openQuiz(page, { q: quiz({ bounty: detailBounty({ joined: true, participantCount: 4 }) }) });
        await expect(text(bannerOf(page), JOINED)).toBeVisible();
        await expect(joinButton(page)).toHaveCount(0);
        await expect(text(page, joinTag(4))).toHaveCount(1);
        await expectWritable(page, '참여한 채 열기');
        await page.getByText(CHOICES[2], { exact: true }).filter({ visible: true }).first().click();
        await expect(answerSubmit(page)).toBeEnabled();
    });
});

test.describe('12. 출제자 시점·마감 뒤에는 배너 없음, 마감 모달은 그대로', () => {
    test('출제자: 배너·참여 버튼이 없고 태그 줄은 보인다', async ({ page }) => {
        await openQuiz(page, { q: quiz({ mine: true }) });
        await expect(starsTag(page, 3)).toHaveCount(1);
        await expect(text(page, BANNER_TITLE)).toHaveCount(0);
        await expect(joinButton(page)).toHaveCount(0);
        await expect(loose(page, LOCK_NOTE)).toHaveCount(0);
    });

    test('마감 뒤 미제출 풀이자: 배너 없이 지금의 마감 모달이 뜬다', async ({ page }) => {
        await openQuiz(page, { q: quiz({ expiresIn: -HOUR }), lateHints: true });
        await expect(lateDialog(page), '마감 모달').toBeVisible({ timeout: 10_000 });
        await expect(text(page, BANNER_TITLE)).toHaveCount(0);
        await expect(joinButton(page)).toHaveCount(0);
        await expect(starsTag(page, 3), '태그 줄은 그대로').toHaveCount(1);
    });

    test('마감 뒤(마감 후 풀기 흉내 없음): 배너·안내 없음', async ({ page }) => {
        await openQuiz(page, { q: quiz({ expiresIn: -HOUR }) });
        await expect(text(page, BANNER_TITLE)).toHaveCount(0);
        await expect(joinButton(page)).toHaveCount(0);
        await expect(loose(page, LOCK_NOTE)).toHaveCount(0);
    });
});

test.describe('13. 정산 결과 한 줄', () => {
    const cases: [string, QuizOptions, FakeAnswer[], string][] = [
        ['상금을 받은 사람', { bounty: detailBounty({ difficulty: 3, joined: true, settled: true, winnerCount: 3, myPrize: 2, refunded: false }) }, [myAnswer(1)], gotPrize(2)],
        ['출제자, 정답자 없음', { mine: true, bounty: detailBounty({ difficulty: 5, settled: true, winnerCount: 0, myPrize: null, refunded: true }) }, [], refundedLine(10)],
        ['출제자, 정답자 2명', { mine: true, bounty: detailBounty({ difficulty: 3, settled: true, winnerCount: 2, myPrize: null, refunded: false }) }, [], splitLine(2)],
        ['참여했지만 오답, 정답자 3명', { bounty: detailBounty({ difficulty: 3, joined: true, settled: true, winnerCount: 3, myPrize: null, refunded: false }) }, [myAnswer(0)], splitLine(3)],
        ['참여했지만 오답, 정답자 0명', { bounty: detailBounty({ difficulty: 3, joined: true, settled: true, winnerCount: 0, myPrize: null, refunded: true }) }, [myAnswer(0)], NO_WINNER],
        ['참여하지 않은 사람, 정답자 1명', { bounty: detailBounty({ difficulty: 2, settled: true, winnerCount: 1, myPrize: null, refunded: false }) }, [], splitLine(1)],
    ];
    for (const [who, q, answers, line] of cases) {
        test(`${who}: "${line}"(태그 줄 아래·제목 위)`, async ({ page }) => {
            await openQuiz(page, { q: quiz({ expiresIn: -HOUR, ...q }), answers });
            const el = loose(page, line);
            await expect(el, line).toHaveCount(1, { timeout: 10_000 });
            await expect(page.getByText(RESULT_RE).filter({ visible: true }), '결과 줄은 하나').toHaveCount(1);
            const d = (q.bounty as ReturnType<typeof detailBounty>).difficulty;
            const [r, tag, h] = [await rect(el), await rect(starsTag(page, d)), await rect(h1(page))];
            expect(r.y, '태그 줄 아래').toBeGreaterThanOrEqual(tag.y + tag.height - 1);
            expect(r.y + r.height, '제목 위').toBeLessThanOrEqual(h.y + 1);
        });
    }

    for (const [name, bounty] of [
        ['정산 전(settled: false)', detailBounty({ settled: false })],
        ['정산 칸 없음', { difficulty: 3, prize: 6, participantCount: 2, joined: false } as unknown as ReturnType<typeof detailBounty>],
    ] as const) {
        test(`${name}: 결과 줄이 없다`, async ({ page }) => {
            await openQuiz(page, { q: quiz({ expiresIn: -HOUR, bounty }) });
            await expect(starsTag(page, 3)).toHaveCount(1);
            await page.waitForTimeout(300);
            await expect(page.getByText(RESULT_RE)).toHaveCount(0);
        });
    }
});

// ═════════════════════════════════════════════════════════════
// 14. 문제 목록 행
// ═════════════════════════════════════════════════════════════
const ONGOING_HEADING = '진행 중인 문제';
const PAST_HEADING = '지난 문제';
const ONGOING_TITLES = Object.values(ONGOING).map((q) => q.title);
const PAST_TITLES = Object.values(PAST).map((q) => q.title);

/** 목록 응답 행에 bounty를 넣는다. 값이 undefined면 칸 없음 */
function listFakes(bounties: Record<string, unknown>): Partial<FakeState> {
    const base = studyFakes();
    const key = `/studies/${LIST_S}/deeps`;
    const items = (base.responses?.[key] as Record<string, unknown>[]).map((item) =>
        String(item.id) in bounties ? { ...item, bounty: bounties[String(item.id)] } : item,
    );
    return { ...base, responses: { ...base.responses, [key]: items } };
}

interface IconCell {
    bg: string;
    border: string;
    color: string;
    skull: boolean;
}
/** 해석 10: 행 안 34~38px 정사각형 칸과 그 안 Skull 여부, 행 전체 Skull 수 */
const rowIcon = (row: Locator) =>
    row.first().evaluate((el) => {
        const isSkull = (svg: Element) => Array.from(svg.querySelectorAll('path')).some((p) => (p.getAttribute('d') ?? '').includes('1.56-3.25 8 8 0 1 0-11.12 0'));
        const cell = [el, ...Array.from(el.querySelectorAll('*'))].find((e) => {
            const r = e.getBoundingClientRect();
            return r.width >= 34 && r.width <= 38 && Math.abs(r.width - r.height) < 1;
        });
        const skulls = Array.from(el.querySelectorAll('svg')).filter(isSkull).length;
        if (!cell) return { cell: null as IconCell | null, skulls };
        const s = getComputedStyle(cell);
        return {
            cell: { bg: s.backgroundColor, border: s.borderTopColor, color: s.color, skull: Array.from(cell.querySelectorAll('svg')).some(isSkull) },
            skulls,
        };
    });
const rowText = (row: Locator) => row.first().evaluate((el) => (el as HTMLElement).innerText.replace(/\s+/g, ' ').trim());
const metaRe = (q: FakeQuiz) => new RegExp(`${escapeRe(q.isCreator ? '내가 출제한 문제' : q.creator)}\\s*·\\s*${LIST_META}`);

test.describe('14. 목록 행: bounty가 있으면 Skull·" · 코인 현상금", 없으면 지금 행 그대로', () => {
    const withBounty: FakeQuiz[] = [ONGOING.a, ONGOING.c, ONGOING.d];
    const bounties: Record<string, unknown> = {
        [ONGOING.a.id]: listBounty({ difficulty: 3, participantCount: 2 }),
        [ONGOING.c.id]: listBounty({ difficulty: 1, participantCount: 5 }),
        [ONGOING.d.id]: listBounty({ difficulty: 5, participantCount: 0 }),
        [ONGOING.b.id]: null,
        [PAST.one.id]: listBounty({ difficulty: 2, participantCount: 1 }),
    };

    test('진행 중: 미제출·제출 완료·내 문제 행에 Skull과 메타 끝 " · 코인 현상금", null·칸 없음 행은 없음, 칸 색은 그대로', async ({ page }) => {
        // 먼저 bounty 없는 화면의 칸 색을 잰다
        await resetFakes(studyFakes());
        await page.setViewportSize({ width: 1280, height: 900 });
        await openStudy(page);
        let section = sectionOf(page, ONGOING_HEADING, ONGOING.a.title);
        const before: Record<string, IconCell | null> = {};
        for (const q of withBounty) {
            const row = quizRow(section, q);
            await expect(row, `${q.title} 행`).toBeVisible({ timeout: 10_000 });
            before[q.id] = (await rowIcon(row)).cell;
        }
        await resetFakes(listFakes(bounties));
        await openStudy(page);
        section = sectionOf(page, ONGOING_HEADING, ONGOING.a.title);
        for (const q of withBounty) {
            const row = quizRow(section, q);
            await expect(row, `${q.title} 행`).toBeVisible({ timeout: 10_000 });
            const shown = await rowText(row);
            expect(shown, `${q.title} 메타 끝 " · ${LIST_META}"`).toMatch(metaRe(q));
            expect(shown.split(LIST_META).length - 1, `${q.title} "${LIST_META}" 한 번`).toBe(1);
            const icon = await rowIcon(row);
            expect(icon.cell, `${q.title} 아이콘 칸`).not.toBeNull();
            expect(icon.cell!.skull, `${q.title} 아이콘 칸 안 Skull`).toBe(true);
            const was = before[q.id];
            if (was) {
                expect(icon.cell!.bg, `${q.title} 칸 바탕 그대로`).toBe(was.bg);
                expect(icon.cell!.border, `${q.title} 칸 테두리 그대로`).toBe(was.border);
                expect(icon.cell!.color, `${q.title} 칸 글자색 그대로`).toBe(was.color);
            }
        }
        for (const q of [ONGOING.b]) {
            const row = quizRow(section, q);
            await expect(row).toBeVisible();
            expect(await rowText(row), `${q.title}(null) 현상금 표시 없음`).not.toContain(LIST_META);
            expect((await rowIcon(row)).skulls, `${q.title}(null) Skull 없음`).toBe(0);
        }
    });

    test('지난 문제: bounty 행만 Skull·" · 코인 현상금", 칸 없는 행은 그대로', async ({ page }) => {
        await resetFakes(listFakes(bounties));
        await page.setViewportSize({ width: 1280, height: 900 });
        await openStudy(page, `?tab=${encodeURIComponent('문제')}`);
        const past = sectionOf(page, PAST_HEADING, PAST.one.title);
        await expect(past).toBeVisible({ timeout: 15_000 });
        const one = quizRow(past, PAST.one);
        await expect(one).toBeVisible({ timeout: 10_000 });
        expect(await rowText(one)).toMatch(metaRe(PAST.one));
        expect((await rowIcon(one)).cell?.skull, '지난 현상금 행 Skull').toBe(true);
        for (const q of [PAST.two, PAST.three]) {
            const row = quizRow(past, q);
            await expect(row).toBeVisible();
            expect(await rowText(row), `${q.title} 현상금 표시 없음`).not.toContain(LIST_META);
            expect((await rowIcon(row)).skulls, `${q.title} Skull 없음`).toBe(0);
        }
        void PAST_TITLES;
        void ONGOING_TITLES;
    });

    test('320px: " · 코인 현상금"이 행 안에 보이고 가로 넘침이 없다', async ({ page }) => {
        await resetFakes(listFakes(bounties));
        await page.setViewportSize({ width: 320, height: 800 });
        await openStudy(page);
        const section = sectionOf(page, ONGOING_HEADING, ONGOING.a.title);
        for (const q of withBounty) {
            const row = quizRow(section, q);
            await expect(row).toBeVisible({ timeout: 10_000 });
            const meta = row.getByText(new RegExp(LIST_META)).filter({ visible: true }).last();
            await expect(meta, `${q.title} 메타`).toBeVisible();
            const [m, r] = [await rect(meta), await rect(row)];
            expect(m.x + m.width, `${q.title} 메타가 행 안`).toBeLessThanOrEqual(r.x + r.width + 0.5);
            expect(await rowText(row)).toMatch(metaRe(q));
        }
        expect(await pageOverflow(page)).toBeLessThanOrEqual(0);
    });
});

// ═════════════════════════════════════════════════════════════
// 16. 코인 내역 라벨
// ═════════════════════════════════════════════════════════════
test.describe('16. 코인 내역: 현상금 이유 5종 라벨, 모르는 이유는 지금처럼', () => {
    test('현상금 걸기 −4 / 현상금 참여 −1 / 현상금 입장료 +1 / 현상금 상금 +5 / 현상금 회수 +4, 모르는 이유 +2 "코인 받음"·−3 "코인 사용"', async ({ page }) => {
        const at = (m: number) => new Date(Date.now() - m * MIN).toISOString();
        const tx: FakeCoinTransaction[] = [
            { id: 'tx-1', amount: -4, balanceAfter: 16, reason: 'BOUNTY_BET', createdAt: at(70) },
            { id: 'tx-2', amount: -1, balanceAfter: 15, reason: 'BOUNTY_ENTRY', createdAt: at(60) },
            { id: 'tx-3', amount: 1, balanceAfter: 16, reason: 'BOUNTY_ENTRY_INCOME', createdAt: at(50) },
            { id: 'tx-4', amount: 5, balanceAfter: 21, reason: 'BOUNTY_PRIZE', createdAt: at(40) },
            { id: 'tx-5', amount: 4, balanceAfter: 25, reason: 'BOUNTY_REFUND', createdAt: at(30) },
            { id: 'tx-6', amount: 2, balanceAfter: 27, reason: 'SOMETHING_NEW_PLUS', createdAt: at(20) },
            { id: 'tx-7', amount: -3, balanceAfter: 24, reason: 'SOMETHING_NEW_MINUS', createdAt: at(10) },
        ];
        await resetFakes({ ...fakes({ q: null, balance: 24, tx }), streakApi: true });
        await page.setViewportSize({ width: 1280, height: 900 });
        await signIn(page);
        await page.goto('/mypage');
        const title = page.getByRole('heading', { name: HISTORY_TITLE, exact: true }).filter({ visible: true });
        await expect(title).toBeVisible({ timeout: 15_000 });
        const card = title.first().locator('xpath=ancestor::*[.//li][1]');
        const rows = card.locator('li').filter({ visible: true });
        await expect(rows).toHaveCount(7, { timeout: 10_000 });
        const want: [string, RegExp][] = [
            ['코인 사용', /[−-]3(?!\d)/],
            ['코인 받음', /\+2(?!\d)/],
            [REASON_LABEL.BOUNTY_REFUND, /\+4(?!\d)/],
            [REASON_LABEL.BOUNTY_PRIZE, /\+5(?!\d)/],
            [REASON_LABEL.BOUNTY_ENTRY_INCOME, /\+1(?!\d)/],
            [REASON_LABEL.BOUNTY_ENTRY, /[−-]1(?!\d)/],
            [REASON_LABEL.BOUNTY_BET, /[−-]4(?!\d)/],
        ];
        for (const [i, [label, amount]] of want.entries()) {
            const shown = await rows.nth(i).evaluate((el) => (el as HTMLElement).innerText.replace(/\s+/g, ' ').trim());
            expect(shown, `${i + 1}번 줄 "${label}"`).toContain(label);
            expect(shown, `${i + 1}번 줄 증감`).toMatch(amount);
        }
        for (const label of Object.values(REASON_LABEL)) await expect(card.getByText(label, { exact: true }), `"${label}" 한 줄`).toHaveCount(1);
        await expect(card.getByText('코인 받음', { exact: true }), '모르는 이유 + 만 "코인 받음"').toHaveCount(1);
        await expect(card.getByText('코인 사용', { exact: true }), '모르는 이유 − 만 "코인 사용"').toHaveCount(1);
    });
});

// ═════════════════════════════════════════════════════════════
// 17. 수정 화면
// ═════════════════════════════════════════════════════════════
async function openEdit(page: Page, q: Quiz) {
    await openQuiz(page, { q });
    await clickUntilVisible(page.getByRole('button', { name: EDIT_HEADING, exact: true }), h1(page, EDIT_HEADING));
    await waitHydrated(titleInput(page));
    await expect(titleInput(page)).toHaveValue(TITLE);
}

test.describe('17. 수정 화면: 현상금은 보이기만 하고 바꿀 수 없음', () => {
    test('현상금 문제(난이도 3): 토글 켜짐·비활성, 안내 문구, 별 3 채움·6코인, 누를 별 없음, 주관식·코드 비활성, 저장 본문에 bounty 없음', async ({ page }) => {
        await openEdit(page, quiz({ mine: true, bounty: detailBounty({ difficulty: 3, participantCount: 0 }) }));
        const sw = toggle(page);
        await expect(sw, '토글').toHaveCount(1);
        await expect(sw, '켜짐').toBeChecked();
        await expect(sw, '비활성').toBeDisabled();
        await expect(loose(page, EDIT_LOCKED), `"${EDIT_LOCKED}"`).toHaveCount(1);
        const card = text(page, CARD_TITLE).first().locator('xpath=ancestor::*[contains(normalize-space(.), "출제한 뒤에는") and count(.//*[local-name()="svg"]) >= 5][1]');
        await expect(card).toHaveCount(1);
        expect(await filledStars(card), '채운 별 3개').toBe(3);
        expect(await card.evaluate((el) => /(^|\D)6\s*(개|코인)/.test((el as HTMLElement).innerText)), '베팅 6코인이 글로 보임').toBe(true);
        const clickable = await card.getByRole('button').evaluateAll((els) =>
            els.filter((el) => !(el as HTMLButtonElement).disabled && el.getAttribute('aria-disabled') !== 'true').length,
        );
        expect(clickable, '누를 수 있는 별 버튼 없음').toBe(0);
        for (const name of ['주관식', '코드 입력'] as const) await expect(typeButton(page, name), `${name} 비활성`).toBeDisabled();
        for (const name of ['객관식', 'O/X'] as const) await expect(typeButton(page, name), `${name} 사용 가능`).toBeEnabled();
        await sw.click({ force: true });
        await expect(sw, '눌러도 켜짐 그대로').toBeChecked();
        await titleInput(page).fill(`${TITLE} 고침`);
        await saveButton(page).click();
        await expectToast(page, UPDATED_TOAST);
        const calls = await backendCalls('PATCH', DETAIL_PATH);
        expect(calls).toHaveLength(1);
        expect(calls[0].body as Record<string, unknown>).not.toHaveProperty('bounty');
    });

    test('현상금 문제를 O/X로는 바꿀 수 있다(객관식↔O/X)', async ({ page }) => {
        await openEdit(page, quiz({ mine: true, bounty: detailBounty({ difficulty: 2, participantCount: 0 }) }));
        await typeButton(page, 'O/X').click();
        await pick(page, '정답 X').click();
        await expect(toggle(page)).toBeChecked();
        await saveButton(page).click();
        await expectToast(page, UPDATED_TOAST);
        const body = (await backendCalls('PATCH', DETAIL_PATH))[0].body as Record<string, unknown>;
        expect(body.type).toBe('OX');
        expect(body).not.toHaveProperty('bounty');
    });

    test('현상금이 아닌 문제의 수정 화면에는 카드가 없다(팀장 확정 3)', async ({ page }) => {
        await openEdit(page, quiz({ mine: true, bounty: null }));
        await expect(text(page, CARD_TITLE)).toHaveCount(0);
        await expect(toggle(page)).toHaveCount(0);
        await expect(typeButton(page, '주관식')).toBeEnabled();
    });
});

// ═════════════════════════════════════════════════════════════
// 18. 320px·1280px 잘림·겹침, 키보드
// ═════════════════════════════════════════════════════════════
test.describe('18. 320px·1280px 잘림·겹침 없음, 키보드 조작', () => {
    for (const width of [320, 1280]) {
        test(`${width}px 출제 카드(켜짐, 보유 5): 제목·설명·토글·문장·별 5개·안내 3줄·부족 문구`, async ({ page }) => {
            await openCreate(page, { balance: 5 }, width);
            await turnOn(page);
            const stars = starButtons(page);
            await expect(stars).toHaveCount(5);
            await expectLaidOut(
                page,
                [
                    ['제목', text(page, CARD_TITLE)],
                    ['토글', toggle(page)],
                    ['문장', loose(page, betSentence(4))],
                    ...[0, 1, 2, 3, 4].map((i) => [`별 ${i + 1}`, stars.nth(i)] as [string, Locator]),
                    ['안내 1', loose(page, GUIDE_1)],
                    ['안내 2', loose(page, guide2(4))],
                    ['안내 3', loose(page, GUIDE_3)],
                ],
                `${width}px 출제 카드`,
            );
            await expectLaidOut(page, [['설명', loose(page, CARD_DESC)], ['토글', toggle(page)]], `${width}px 카드 윗줄`);
            await expect(text(page, LOW).first()).toBeVisible();
            const low = await rect(text(page, LOW).first());
            expect(low.x + low.width, `${width}px 부족 문구 화면 안`).toBeLessThanOrEqual(width + 0.5);
            for (let i = 0; i < 5; i += 1) {
                const b = await rect(stars.nth(i));
                expect(Math.min(b.width, b.height), `${width}px 별 ${i + 1} 누르는 크기 24px 이상`).toBeGreaterThanOrEqual(24);
            }
        });

        test(`${width}px 배너·태그 줄(참여 전, 잔액 0)`, async ({ page }) => {
            await openQuiz(page, { balance: 0 }, width);
            const banner = bannerOf(page);
            await expect(banner).toHaveCount(1);
            await expectLaidOut(
                page,
                [
                    ['배너 제목', text(banner, BANNER_TITLE)],
                    ['배너 설명', loose(banner, BANNER_DESC)],
                    ['참여 버튼', joinButton(page)],
                    ['부족 문구', text(banner, LOW)],
                ],
                `${width}px 배너`,
            );
            const br = await rect(banner);
            expect(br.x + br.width, `${width}px 배너 화면 안`).toBeLessThanOrEqual(width + 0.5);
            await expectLaidOut(
                page,
                [
                    ['유형 태그', text(page, '객관식').first()],
                    ['별', starsTag(page, 3)],
                    ['상금', text(page, prizeTag(6))],
                    ['참여', text(page, joinTag(2))],
                ],
                `${width}px 태그 줄`,
            );
        });

        test(`${width}px 참여 완료 배너·결과 줄(정산, 돌려받음)`, async ({ page }) => {
            await openQuiz(page, { q: quiz({ mine: true, expiresIn: -HOUR, bounty: detailBounty({ difficulty: 5, settled: true, winnerCount: 0, refunded: true }) }) }, width);
            const line = loose(page, refundedLine(10));
            await expect(line).toHaveCount(1, { timeout: 10_000 });
            await expectLaidOut(
                page,
                [
                    ['유형 태그', text(page, '객관식').first()],
                    ['별', starsTag(page, 5)],
                    ['상금', text(page, prizeTag(10))],
                    ['참여', text(page, joinTag(2))],
                ],
                `${width}px 태그 줄(정산)`,
            );
            await expectLaidOut(page, [['결과 줄', line], ['제목', h1(page)]], `${width}px 결과 줄`);
        });

        test(`${width}px 참여 완료 배너`, async ({ page }) => {
            await openQuiz(page, { q: quiz({ bounty: detailBounty({ joined: true }) }) }, width);
            const banner = bannerOf(page);
            await expectLaidOut(page, [['배너 제목', text(banner, BANNER_TITLE)], ['배너 설명', loose(banner, BANNER_DESC)], ['참여 완료', text(banner, JOINED)]], `${width}px 참여 완료 배너`);
        });
    }

    test('키보드: Tab으로 토글에 닿아 Space로 켜고, Tab으로 별에 닿아 Enter·Space로 고른다', async ({ page }) => {
        await openCreate(page, { balance: 20 });
        await typeButton(page, '객관식').focus();
        let reached = false;
        for (let i = 0; i < 15 && !reached; i += 1) {
            await page.keyboard.press('Tab');
            reached = await toggle(page).evaluate((el) => el === document.activeElement);
        }
        expect(reached, 'Tab으로 토글에 닿음').toBe(true);
        await page.keyboard.press('Space');
        await expect(toggle(page)).toBeChecked();
        await expectDifficulty(page, 2, '키보드로 켬');
        let onStar = false;
        for (let i = 0; i < 4 && !onStar; i += 1) {
            await page.keyboard.press('Tab');
            onStar = await starButtons(page).evaluateAll((els) => els.some((e) => e === document.activeElement));
        }
        expect(onStar, 'Tab으로 별 버튼에 닿음').toBe(true);
        await starButtons(page).nth(3).focus();
        await page.keyboard.press('Enter');
        await expectDifficulty(page, 4, 'Enter로 별 4');
        await starButtons(page).nth(0).focus();
        await page.keyboard.press('Space');
        await expectDifficulty(page, 1, 'Space로 별 1');
        await toggle(page).focus();
        await page.keyboard.press('Space');
        await expect(toggle(page), 'Space로 끔').not.toBeChecked();
    });

    test('키보드: Tab으로 참여 버튼에 닿아 Enter로 참여한다', async ({ page }) => {
        await openQuiz(page, { balance: 7 });
        const join = joinButton(page);
        await waitHydrated(join);
        await h1(page).evaluate((el) => {
            (el as HTMLElement).tabIndex = -1;
            (el as HTMLElement).focus();
        });
        let reached = false;
        for (let i = 0; i < 25 && !reached; i += 1) {
            await page.keyboard.press('Tab');
            reached = await join.evaluate((el) => el === document.activeElement).catch(() => false);
        }
        if (!reached) {
            // 배너가 제목보다 앞이면 문서 처음부터 다시 센다
            await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur());
            await page.locator('body').evaluate((el) => (el as HTMLElement).focus());
            for (let i = 0; i < 40 && !reached; i += 1) {
                await page.keyboard.press('Tab');
                reached = await join.evaluate((el) => el === document.activeElement).catch(() => false);
            }
        }
        expect(reached, 'Tab으로 참여 버튼에 닿음').toBe(true);
        await page.keyboard.press('Enter');
        await expect(text(bannerOf(page), JOINED)).toBeVisible({ timeout: 10_000 });
        expect(await joinCalls()).toHaveLength(1);
    });
});
