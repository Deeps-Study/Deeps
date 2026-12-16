// 이슈 #178(개편 3차 3-5): 마감 후 풀기(2코인)·힌트(힌트마다 1코인, 최대 3개) 인수 테스트(구현 전에 완료 조건만 보고 씀)
//
// 근거: 이슈 #178 완료 조건 1~36, docs/stage3-5-design.md(힌트 새 방향 반영본), docs/decisions.md 2026-12-14
// (힌트 PM 확정, 마감 모달 처음 포커스는 패널, 모달 안 문제 제목·보유 코인 배지, "정답을 확인한 문제라 답변을 제출할 수 없어요.",
// "마감 후 풀이" 꼬리표, 대비 판정에서 기존 공용 주 버튼 색 제외, 마감 뒤에도 산 사람에게 수정됨 유지, 힌트 1개면 원본 모양),
// 백엔드 API 모양 deeps-server#52 "API" 절과 팀장이 전한 최종 모양(2026-12-14). 요청·응답 모양은 support/late-hint-shape.mjs 한 곳에 있다.
//
// 가짜 백엔드: lateHints를 켜면 상세 hints·lateChoice, 공개 뒤 열람 자격(출제자·제출자·정답 보기 선택자) 밖이면 해설·정답·결과 가림,
// 멤버 답변·추천 403, 답변 항목 lateSolved, 마감 후 선택·힌트 구매(잔액 user.coinBalance, 거래 coinTransactions), 출제·수정 hints 규칙.
// 끄면 옛 백엔드(조건 32). 시간: 앱 서버·가짜 백엔드·브라우저 모두 실제 시계다. 공개 시점 = 마감 + 2초.
// 단어 단위 차이 계산(조건 20)은 vitest 단위 테스트 몫이라 여기서는 화면 표시(del·ins 덩어리, 숨은 글, 공백만 바뀐 글)만 본다.
// 실행 시간을 줄이려고 폭은 1280px 하나를 기본으로 하고, 넘침(34)만 320·1024px을 본다. 마감이 지나는 시험은 12·23 두 개다.
//
// QA가 정한 해석(팀장 확인 필요):
// 1. 마감 모달은 이름이 "마감된 문제예요"인 dialog다. 보유 코인 배지는 모달의 보이는 글에 "N 코인"(숫자 뒤 공백)이 있는 것으로 본다
//    (버튼 글 "2코인으로…"와 구분). 잔액을 모르게 하려면 GET /users/me를 500으로 한다.
// 2. "응답 어디에도 없다"(2)는 /api/ 응답 본문과 문서 HTML에 해설 글·멤버 답 글이 없고, 정답·결과 값이 null인 것이다.
//    "요청을 보내지 않는다"는 모달이 떠 있는 동안 브라우저가 …/answers·…/answers/me로 요청하지 않는 것이다.
// 3. 바깥 클릭은 화면 왼쪽 위(5,5) 클릭이다. "돌아갈 기록이 없음"은 window.open(noopener)로 연 새 탭이다(QA 메모리).
// 4. 꺼진 버튼은 aria-disabled="true"(또는 disabled)이고, 접근 가능한 설명에 이유 글이 든다. "Tab으로 갈 수 있다"는 Tab으로 포커스가 가는 것이다.
// 5. 패널 포커스(7)는 열린 직후 activeElement가 dialog 안이고 버튼·입력·링크가 아닌 것이다.
// 6. 힌트 Card(16)는 이름이 "힌트"로 시작하는 heading에서 위로 올라가 처음 만나는 테두리 있는 요소다. "aside 맨 위"는 "답변 작성" 제목보다 위다.
//    여러 개일 때 줄 제목 "힌트 N"은 heading(h3) 또는 글로 찾는다.
// 7. 꺼진 "1코인으로 보기" 모양(18)은 켜진 버튼과 배경색이 다른 것으로 본다(ring은 box-shadow라 그림자 유무로 보지 않는다).
// 8. 차이 표시(19)는 펼친 상자 안 del·ins 요소의 글(숨은 "삭제:"·"추가:" 뺀 글)로 본다. 숨은 글은 각 덩어리 textContent의 시작이다.
// 9. "마감 후 풀이" 꼬리표(14)는 닉네임 요소보다 오른쪽이고, 같은 줄에 결과 배지가 있으면 그보다 왼쪽이다.
// 10. 출제 화면 알림(24)은 aria-live 영역의 글이다("힌트 3을 추가했어요."·"힌트 2를 삭제했어요." 조사는 숫자 읽기대로).
// 11. 조건 32 "출제 화면도 한 칸으로 보낸다(hint)"는 옛 상세(hints 없음)로 연 수정 화면으로 본다. 새 출제는 늘 hints를 보낸다
//     (quiz-form.spec.ts 13·26도 이렇게 고침).
// 12. 응답에 잔액이 없으면(31) 구매 뒤 GET /users/me가 한 번 더 가고 헤더가 새 잔액이 되는 것으로 본다.
// 13. 헤더 잔액은 프로필 링크 이름 "…, 보유 N 코인"(3-4 구현)으로 본다.
import type { Locator, Page, Response } from '@playwright/test';
import { test, expect } from './support/browser';
import { BROWSER_URL } from './support/env';
import { patchFakes, readFakes, resetFakes, type FakeAnswer, type FakeHint, type FakeState } from './support/fakes';
import { clickUntilVisible } from './support/home';
import { clickUntilUrl } from './support/hydration';
import { member } from './support/study';
import { F, quizTypeRaw } from './support/quiz-shape.mjs';
import { questState } from './support/coin-shape.mjs';
import { fakeHint } from './support/late-hint-shape.mjs';
import { pickDeadline } from './support/deadline';
import { contrastRatio, toSrgb } from './support/color';
import { expectSessionExpiredOnTop } from './support/session-expired';

// ─── 문구 ──────────────────────────────────────────────────────
const LATE_TITLE = '마감된 문제예요';
const LATE_BODY = '직접 풀고 해설을 보거나, 풀이 없이 정답과 멤버 답변을 확인할 수 있어요.';
const SOLVE = '2코인으로 문제 풀기';
const VIEW = '정답 바로 보기';
const VIEW_NOTE = '정답을 보면 이 문제는 더 풀 수 없어요.';
const LOW = '코인이 부족해요.';
const CHOICE_FAILED = '선택하지 못했어요. 잠시 후 다시 시도해 주세요.';
const HINT_FAILED = '힌트를 열지 못했어요. 잠시 후 다시 시도해 주세요.';
const SOLVING_NOTE = '마감 후 풀이 중이에요. 제출하면 해설과 멤버 답변이 공개돼요.';
const SUBMITTED_NOTE = '제출 완료 · 해설과 멤버 답변이 공개되었습니다.';
const VIEW_ONLY = '정답 보기 전용';
const VIEW_ONLY_NOTE = '정답을 확인한 문제라 답변을 제출할 수 없어요.';
const NO_MY_ANSWER = '제출한 답변이 없어요.';
const LATE_TAG = '마감 후 풀이';
const WRITE_HEADING = '답변 작성';
const MY_HEADING = '내 답변';
const MEMBERS_HEADING = '멤버 답변';
const SUBMISSIONS_HEADING = '제출 현황';
const EDIT_ANSWER = '답변 수정하기';
const ANSWER_SUBMIT = '답변 제출하기';
const ANSWER_REWARD = '답변을 작성해 1코인을 받았어요.';
const BUY = '1코인으로 보기';
const CONFIRM_ONE = '힌트를 확인할까요?';
const confirmN = (n: number) => `${n}번 힌트를 확인할까요?`;
const CONFIRM_BODY = '보유 코인에서 1코인이 차감됩니다.';
const CANCEL = '취소';
const USE = '1코인 사용';
const BUSY = '처리하는 중…';
const MODIFIED = '수정됨';
const DIFF_OPEN = '바뀐 부분 보기';
const DIFF_CLOSE = '바뀐 부분 닫기';
const DIFF_TITLE = '구매한 때와 달라진 부분이에요.';
const SPACE_ONLY = '띄어쓰기나 줄바꿈만 바뀌었어요.';
const FREE_TITLE = '힌트 · 무료 공개';
const OWN_HINTS = '등록한 힌트';
const HINT_GROUP = /^\s*힌트\s*\(최대 3개\)/;
const HINT_ADD = '힌트 추가';
const HINT_MAX_NOTE = '힌트는 3개까지 넣을 수 있어요.';
const HINT_HELP = '풀이자가 힌트를 열람하면 1코인이 차감됩니다.';
const BOUGHT_NOTE = '풀이자가 구매한 힌트라 삭제할 수 없어요. 고치면 구매한 풀이자에게 수정됨으로 보여요.';
const BOUGHT_EMPTY = '구매한 힌트는 비울 수 없어요.';
const SESSION_EXPIRED = '로그인 세션이 만료되었어요';
const CORRECT = '정답';

// ─── 시간·경로 ─────────────────────────────────────────────────
const SEC = 1000;
const MIN = 60 * SEC;
const HOUR = 60 * MIN;
const DAY = 24 * HOUR;
const KST = 9 * HOUR;
const kstDate = (ms = Date.now()) => new Date(ms + KST).toISOString().slice(0, 10);
const addDays = (iso: string, n: number) => new Date(Date.parse(`${iso}T00:00:00Z`) + n * DAY).toISOString().slice(0, 10);

const S = 'study-1';
const Q = 'deeps-1';
const STUDY = `/study/${S}`;
const CREATE = `${STUDY}/create-quiz`;
const STUDY_QUIZ_TAB = `${STUDY}?tab=${encodeURIComponent('문제')}`;
const QUIZ = `${STUDY}/quiz/${Q}`;
const CHOICE_PATH = `/studies/${S}/deeps/${Q}/late-choice`;
const openPath = (h: string) => `/studies/${S}/deeps/${Q}/hints/${h}/open`;
const DETAIL_PATH = `/studies/${S}/deeps/${Q}`;

// ─── 가짜 데이터 ───────────────────────────────────────────────
const ME = { id: 'user-1', nickname: 'tester' };
const CREATOR = { id: 'user-2', nickname: '가짜출제자' };
const LATE_MEMBER = { id: 'user-3', nickname: '마감후멤버' };
const ONTIME_MEMBER = { id: 'user-4', nickname: '제때멤버' };
const TITLE = '가짜 3-5 문제: 이벤트 루프';
const SOLUTION = '가짜 3-5 해설 비밀 글';
const LATE_ANSWER_TEXT = '가짜 마감 후 풀이 답 글';
const ONTIME_ANSWER_TEXT = '가짜 제때 낸 답 글';
const CHOICES = ['가짜 보기 콜 스택', '가짜 보기 마이크로태스크 큐', '가짜 보기 매크로태스크 큐'];
const H = ['가짜 힌트 하나 비밀', '가짜 힌트 둘 비밀', '가짜 힌트 셋 비밀'];
const hintsOf = (n: number): FakeHint[] => H.slice(0, n).map((t, i) => fakeHint(`h${i + 1}`, t));

type QuizType = 'MULTIPLE_CHOICE' | 'OX' | 'SUBJECTIVE';

interface QuizOptions {
    type?: QuizType;
    mine?: boolean;
    /** 지금부터 마감까지(ms). 음수면 이미 마감 */
    expiresIn?: number;
}

function quiz({ type = 'OX', mine = false, expiresIn = -HOUR }: QuizOptions = {}) {
    const expiredAt = Date.now() + expiresIn;
    return {
        id: Q,
        title: TITLE,
        description: '<p>가짜 3-5 문제 본문</p>',
        durationSeconds: 3 * 24 * 60 * 60,
        createdAt: new Date(expiredAt - 3 * DAY).toISOString(),
        expiredAt: new Date(expiredAt).toISOString(),
        hint: null as string | null,
        myAnswerStatus: 'NOT_SUBMITTED',
        isCreatedByMe: mine,
        hasAnswers: false,
        creator: { nickname: mine ? ME.nickname : CREATOR.nickname, profileImageUrl: '' },
        explanation: `<p>${SOLUTION}</p>`,
        ...quizTypeRaw({ type, choices: CHOICES, correct: [1], ox: true, guide: null, template: null }),
    };
}
type Quiz = ReturnType<typeof quiz>;

function answer(who: { id: string; nickname: string }, content: string, extra: Partial<FakeAnswer> = {}, minutesAgo = 90): FakeAnswer {
    return {
        answerId: `a-${who.id}`,
        authorId: who.id,
        author: { nickname: who.nickname, image: '' },
        content: `<p>${content}</p>`,
        likedBy: [],
        createdAt: new Date(Date.now() - minutesAgo * MIN).toISOString(),
        [F.selectedChoiceIndexes]: [],
        [F.selectedOx]: null,
        ...extra,
    };
}
/** O/X 문제에 맞는 다른 멤버 답(O = 정답) */
const oxAnswer = (who: { id: string; nickname: string }, ox: boolean, minutesAgo = 90) =>
    answer(who, ox ? 'O' : 'X', { [F.selectedOx]: ox, content: ox ? 'O' : 'X' }, minutesAgo);

function studyDetail() {
    const today = kstDate();
    return {
        id: S,
        title: '가짜 3-5 스터디',
        description: '',
        rule: '',
        status: 'IN_PROGRESS',
        startDate: addDays(today, -40),
        endDate: addDays(today, 30),
        currentMemberCount: 4,
        maxMemberCount: 10,
        tags: ['fake'],
        hasPassword: false,
        hostId: CREATOR.id,
        isHost: false,
    };
}

interface FakeOptions {
    q?: Quiz | null;
    answers?: FakeAnswer[];
    /** 내 잔액. undefined면 필드 없음 */
    balance?: number;
    hints?: FakeHint[];
    /** 힌트 id -> 내가 산 판 번호 */
    bought?: Record<string, number>;
    /** 다른 사람이 산 힌트 id(출제자 hasBuyers) */
    othersBought?: string[];
    /** 내 선택 */
    choice?: 'SOLVE' | 'VIEW_ANSWER';
    /** 다른 사람 선택(lateSolved 계산) */
    otherChoices?: Record<string, 'SOLVE' | 'VIEW_ANSWER'>;
    lateHints?: boolean;
    extra?: Partial<FakeState>;
}

function fakes(o: FakeOptions = {}): Partial<FakeState> {
    const q = o.q === undefined ? quiz() : o.q;
    const balance = 'balance' in o ? o.balance : 24;
    const detail = studyDetail();
    const answers = o.answers ?? [];
    const responses: Record<string, unknown> = {
        [`/studies/${S}`]: detail,
        [`/studies/${S}/preview`]: detail,
        [`/studies/${S}/members`]: [
            member({ id: ME.id, nickname: ME.nickname, isHost: false, likes: 3 }),
            member({ id: CREATOR.id, nickname: CREATOR.nickname, isHost: true, likes: 5 }),
            member({ id: LATE_MEMBER.id, nickname: LATE_MEMBER.nickname, isHost: false, likes: 1 }),
            member({ id: ONTIME_MEMBER.id, nickname: ONTIME_MEMBER.nickname, isHost: false, likes: 2 }),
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
    const hints = o.hints ?? [];
    if (q) responses[DETAIL_PATH] = { ...q, hint: hints[0]?.versions.at(-1) ?? null, hasAnswers: answers.length > 0 };
    const purchases: Record<string, Record<string, number>> = {};
    for (const [h, rev] of Object.entries(o.bought ?? {})) purchases[h] = { ...(purchases[h] ?? {}), [ME.id]: rev };
    for (const h of o.othersBought ?? []) purchases[h] = { ...(purchases[h] ?? {}), [ONTIME_MEMBER.id]: 1 };
    const choices: Record<string, 'SOLVE' | 'VIEW_ANSWER'> = { ...(o.otherChoices ?? {}) };
    if (o.choice) choices[ME.id] = o.choice;
    const user: Record<string, unknown> = {
        id: ME.id,
        nickname: ME.nickname,
        image: null,
        accounts: [{ provider: 'google', email: 'tester@example.com' }],
        attendance: [],
    };
    if (balance !== undefined) user.coinBalance = balance;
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
        answers: q ? { [q.id]: answers } : {},
        lateHints: o.lateHints ?? true,
        hints: q ? { [q.id]: hints } : {},
        hintPurchases: purchases,
        lateChoices: q ? { [q.id]: choices } : {},
        ...o.extra,
    };
}

const nest = (status: number, message?: string) => ({
    status,
    body: message === undefined ? { statusCode: status } : { statusCode: status, message, error: 'Error' },
});

// ─── 찾기 도우미 ───────────────────────────────────────────────
const signIn = (page: Page) =>
    page.context().addCookies([{ name: 'refresh_token', value: 'refresh-e2e', url: BROWSER_URL }]);
const h1 = (page: Page, name = TITLE) => page.getByRole('heading', { level: 1, name, exact: true });
const text = (scope: Page | Locator, t: string) => scope.getByText(t, { exact: true }).filter({ visible: true });
const button = (scope: Page | Locator, name: string | RegExp) =>
    scope.getByRole('button', typeof name === 'string' ? { name, exact: true } : { name }).filter({ visible: true });
const heading = (scope: Page | Locator, name: string) => scope.getByRole('heading', { name, exact: true }).filter({ visible: true });
const lateDialog = (page: Page) => page.getByRole('dialog', { name: LATE_TITLE, exact: true });
const hintDialog = (page: Page) => page.getByRole('dialog', { name: /힌트를 확인할까요\?$/ });
const anyDialog = (page: Page) => page.getByRole('dialog').or(page.getByRole('alertdialog')).filter({ visible: true });
const profileLink = (page: Page) => page.getByRole('banner').locator('a[href="/mypage"]').filter({ visible: true });
const pick = (scope: Page | Locator, name: string) =>
    scope.getByRole('button', { name, exact: true }).or(scope.getByRole('radio', { name, exact: true }));
const buyButtons = (scope: Page | Locator) => scope.getByRole('button', { name: /1코인으로 보기$/ });
const recommendButtons = (scope: Page | Locator) => scope.getByRole('button', { name: /^추천\s*\d+$/ });
const hintField = (page: Page, n: number) => page.getByRole('textbox', { name: `힌트 ${n}`, exact: true });
const hintFields = (page: Page) => page.getByRole('textbox', { name: /^힌트 \d$/ });
const deleteHint = (page: Page, n: number) => page.getByRole('button', { name: `힌트 ${n} 삭제`, exact: true });
const addHint = (page: Page) => page.getByRole('button', { name: HINT_ADD, exact: true });
const byLabel = (page: Page, name: string) => page.getByLabel(new RegExp(`^\\s*${name}\\s*\\*?\\s*$`));

async function waitHydrated(locator: Locator) {
    await expect
        .poll(() => locator.first().evaluate((el) => Object.keys(el).some((k) => k.startsWith('__react'))), {
            message: '하이드레이션',
            timeout: 20_000,
        })
        .toBe(true);
}

/** 꺼짐: disabled 또는 aria-disabled="true" */
const isOff = (locator: Locator) =>
    locator.first().evaluate((el) => (el as HTMLButtonElement).disabled || el.getAttribute('aria-disabled') === 'true');

/** 접근 가능한 설명(aria-describedby 글) */
const described = (locator: Locator) =>
    locator.first().evaluate((el) =>
        (el.getAttribute('aria-describedby') ?? '')
            .split(/\s+/)
            .filter(Boolean)
            .map((id) => document.getElementById(id)?.textContent ?? '')
            .join(' ')
            .replace(/\s+/g, ' ')
            .trim(),
    );

/** 그려진 글(sr-only·display none 제외) */
const visualText = (locator: Locator) =>
    locator.first().evaluate((root) => {
        const hidden = (start: Element | null) => {
            for (let e = start; e; e = e.parentElement) {
                const st = getComputedStyle(e);
                if (st.display === 'none' || st.visibility === 'hidden') return true;
                const r = e.getBoundingClientRect();
                if (st.overflow === 'hidden' && r.width <= 1 && r.height <= 1) return true;
                if (/rect\(0(px)?,? 0(px)?,? 0(px)?,? 0(px)?\)/.test(st.clip) || /inset\(50%\)/.test(st.clipPath)) return true;
                if (e === root) break;
            }
            return false;
        };
        const out: string[] = [];
        const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
        for (let n = walker.nextNode(); n; n = walker.nextNode()) if (!hidden(n.parentElement)) out.push(n.textContent ?? '');
        return out.join(' ').replace(/\s+/g, ' ').trim();
    });

/** activeElement 요약 */
const active = (page: Page) =>
    page.evaluate(() => {
        const el = document.activeElement as HTMLElement | null;
        return {
            tag: el?.tagName ?? '',
            role: el?.getAttribute('role') ?? '',
            text: (el?.innerText ?? '').replace(/\s+/g, ' ').trim(),
            label: el?.getAttribute('aria-label') ?? '',
            inDialog: Boolean(el?.closest('[role="dialog"],[role="alertdialog"]')),
        };
    });

/** 지금 포커스가 locator(또는 그 안)에 있는지 */
const focusedIn = (locator: Locator) =>
    locator.first().evaluate((el) => el === document.activeElement || el.contains(document.activeElement));

let markSeq = 0;
/** 글에서 위로 올라가 처음 만나는 테두리(또는 배경색) 있는 상자에 표시를 달고 찾는다 */
async function boxOf(page: Page, anchor: Locator, kind: 'border' | 'background' = 'border'): Promise<Locator> {
    const key = `qa-late-box-${++markSeq}`;
    await expect(anchor.first()).toBeVisible({ timeout: 10_000 });
    await anchor.first().evaluate(
        (el, { key, kind }) => {
            for (let e = el.parentElement; e && e !== document.body; e = e.parentElement) {
                const s = getComputedStyle(e);
                const hit =
                    kind === 'border'
                        ? parseFloat(s.borderTopWidth) > 0 && parseFloat(s.borderTopLeftRadius) > 0
                        : !/rgba\(0, 0, 0, 0\)|transparent/.test(s.backgroundColor) && parseFloat(s.borderTopLeftRadius) > 0;
                if (hit) {
                    e.setAttribute('data-qa-box', key);
                    return;
                }
            }
            throw new Error('상자를 찾지 못함');
        },
        { key, kind },
    );
    return page.locator(`[data-qa-box="${key}"]`);
}
/** 마감 전 aside 힌트 Card */
const hintCard = (page: Page) => boxOf(page, page.getByRole('heading', { name: /^힌트(\s*\d개)?(\s*수정됨)?$/ }).filter({ visible: true }));
/** 마감 뒤 "힌트 · 무료 공개" 상자 */
const freeBox = (page: Page) => boxOf(page, text(page, FREE_TITLE), 'background');
/** 카드: 제목(h2·h3)에서 위로 처음 만나는 section 또는 class "card" */
const cardOf = (page: Page, name: string) =>
    heading(page, name)
        .first()
        .locator(`xpath=ancestor::*[self::section or contains(concat(' ', normalize-space(@class), ' '), ' card ')][1]`);

async function rect(locator: Locator) {
    const b = await locator.first().boundingBox();
    if (!b) throw new Error('요소 위치를 읽지 못함');
    return b;
}

/** 헤더 프로필 링크 이름의 보유 코인 */
async function expectHeaderBalance(page: Page, n: number) {
    await expect(profileLink(page)).toHaveAccessibleName(new RegExp(`보유 ${n.toLocaleString('ko-KR')} 코인`), { timeout: 10_000 });
}

const backendCalls = async (method: string, p: string) => (await readFakes()).calls.filter((c) => c.method === method && c.path === p);

/** 브라우저가 보낸 요청 경로를 모은다 */
function watchRequests(page: Page) {
    const seen: string[] = [];
    page.on('request', (r) => {
        const u = new URL(r.url());
        if (u.pathname.startsWith('/api/')) seen.push(`${r.method()} ${u.pathname}`);
    });
    return seen;
}

/** /api/ 응답 본문을 모은다 */
function watchResponses(page: Page) {
    const bodies: string[] = [];
    page.on('response', async (r: Response) => {
        if (!new URL(r.url()).pathname.startsWith('/api/')) return;
        try {
            bodies.push(await r.text());
        } catch {
            // 리다이렉트 등 본문 없음
        }
    });
    return bodies;
}

async function statusTexts(page: Page) {
    return page.getByRole('status').evaluateAll((els) => els.map((el) => (el as HTMLElement).innerText.replace(/\s+/g, ' ').trim()));
}

/** 해석 15 대비 */
async function contrastOf(locator: Locator): Promise<number> {
    const { color, layers } = await locator.first().evaluate((el) => {
        const layers: string[] = [];
        for (let e: Element | null = el; e; e = e.parentElement) layers.push(getComputedStyle(e).backgroundColor);
        return { color: getComputedStyle(el).color, layers: layers.reverse() };
    });
    let [r, g, b] = [255, 255, 255];
    for (const layer of layers) {
        const [lr, lg, lb, la] = toSrgb(layer);
        if (la <= 0) continue;
        [r, g, b] = [lr * la + r * (1 - la), lg * la + g * (1 - la), lb * la + b * (1 - la)];
    }
    const [cr, cg, cb, ca] = toSrgb(color);
    return contrastRatio(`rgb(${cr * ca + r * (1 - ca)}, ${cg * ca + g * (1 - ca)}, ${cb * ca + b * (1 - ca)})`, `rgb(${r}, ${g}, ${b})`);
}
async function expectContrast(locator: Locator, name: string) {
    await expect(locator.first(), name).toBeVisible();
    const ratio = await contrastOf(locator);
    expect(ratio, `${name} 대비 ${ratio.toFixed(2)}`).toBeGreaterThanOrEqual(4.5);
}

const pageOverflow = (page: Page) =>
    page.evaluate(() => Math.max(document.documentElement.scrollWidth, document.body.scrollWidth) - window.innerWidth);
async function expectInside(locator: Locator, width: number, name: string) {
    const n = await locator.count();
    for (let i = 0; i < n; i += 1) {
        const item = locator.nth(i);
        if (!(await item.isVisible())) continue;
        const b = await rect(item);
        expect(b.x, `${name} ${i + 1} 왼쪽`).toBeGreaterThanOrEqual(-0.5);
        expect(b.x + b.width, `${name} ${i + 1} 오른쪽`).toBeLessThanOrEqual(width + 0.5);
    }
}

// ─── 화면 열기 ─────────────────────────────────────────────────
async function open(page: Page, o: FakeOptions = {}, width = 1280) {
    await resetFakes(fakes(o));
    await page.setViewportSize({ width, height: 900 });
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await signIn(page);
    await page.goto(QUIZ);
    await expect(h1(page)).toBeAttached({ timeout: 15_000 });
    await waitHydrated(h1(page));
}

/** 마감 모달이 뜬 화면 */
async function openLate(page: Page, o: FakeOptions = {}, width = 1280) {
    await open(page, o, width);
    await expect(lateDialog(page)).toBeVisible({ timeout: 10_000 });
    await waitHydrated(button(lateDialog(page), VIEW));
}

/** 마감 후 풀이 폼에서 O를 골라 낸다 */
async function submitO(page: Page) {
    await pick(page, 'O').click();
    await page.getByRole('button', { name: ANSWER_SUBMIT, exact: true }).click();
}

async function openCreate(page: Page, o: FakeOptions = {}, width = 1280) {
    await resetFakes(fakes({ q: null, ...o }));
    await page.setViewportSize({ width, height: 900 });
    await signIn(page);
    await page.goto(CREATE);
    await expect(h1(page, '문제 출제하기')).toBeVisible();
    await waitHydrated(byLabel(page, '문제 제목'));
}

/** 출제자로 마감 전 문제 수정 화면 */
async function openEdit(page: Page, o: FakeOptions = {}) {
    await open(page, { q: quiz({ mine: true, expiresIn: 2 * DAY }), ...o });
    await clickUntilVisible(page.getByRole('button', { name: '문제 수정하기', exact: true }), h1(page, '문제 수정하기'));
    await waitHydrated(byLabel(page, '문제 제목'));
}

// ═════════════════════════════════════════════════════════════
// 마감 후 풀기 모달(1~7, 13)
// ═════════════════════════════════════════════════════════════
test.describe('1·13. 공개 뒤 안 고른 미제출 멤버에게 "마감된 문제예요" 모달', () => {
    for (const [name, expiresIn] of [
        ['한 시간 전 마감', -HOUR],
        ['배포 전(30일 전) 마감', -30 * DAY],
    ] as const) {
        test(`${name}: 본문·버튼 순서·안내 설명 연결·문제 제목·보유 코인 배지`, async ({ page }) => {
            await openLate(page, { q: quiz({ expiresIn }), balance: 24 });
            const d = lateDialog(page);
            await expect(text(d, LATE_BODY)).toBeVisible();
            await expect(d).toHaveAccessibleDescription(new RegExp(LATE_BODY.replace(/[.]/g, '\\.')));
            const solve = button(d, SOLVE);
            const view = button(d, VIEW);
            await expect(solve).toBeVisible();
            await expect(view).toBeVisible();
            const sb = await rect(solve);
            const vb = await rect(view);
            expect(vb.y, '정답 바로 보기는 아래').toBeGreaterThanOrEqual(sb.y + sb.height - 1);
            const note = text(d, VIEW_NOTE);
            const nb = await rect(note);
            expect(nb.y, '안내는 정답 바로 보기 바로 아래').toBeGreaterThanOrEqual(vb.y + vb.height - 1);
            expect(await described(view)).toContain(VIEW_NOTE);
            const shown = await visualText(d);
            expect(shown, '문제 제목 한 줄').toContain(TITLE);
            expect(shown, '보유 코인 배지').toMatch(/(^|\s)24 코인/);
            await expect(d.locator('svg').first(), '배지 아이콘').toBeAttached();
        });
    }

    test('320px에서도 두 버튼이 위아래로 쌓인다', async ({ page }) => {
        await openLate(page, {}, 320);
        const d = lateDialog(page);
        const sb = await rect(button(d, SOLVE));
        const vb = await rect(button(d, VIEW));
        expect(vb.y).toBeGreaterThanOrEqual(sb.y + sb.height - 1);
    });

    test('잔액을 모르면(내 정보 500) 배지가 없다', async ({ page }) => {
        await openLate(page, { extra: { errors: { 'GET /users/me': nest(500) } } });
        expect(await visualText(lateDialog(page))).not.toMatch(/\d[\d,]* 코인/);
    });
});

test.describe('2. 모달이 떠 있는 동안 해설·정답·결과·멤버 답변이 화면·응답에 없고, 답변 요청도 없다', () => {
    test('객관식: 응답·HTML·화면 검사, 뒤에는 문제 Card와 "힌트 · 무료 공개"만', async ({ page }) => {
        const seen = watchRequests(page);
        const bodies = watchResponses(page);
        await openLate(page, {
            q: quiz({ type: 'MULTIPLE_CHOICE' }),
            hints: hintsOf(2),
            answers: [answer(ONTIME_MEMBER, ONTIME_ANSWER_TEXT, { [F.selectedChoiceIndexes]: [1] })],
        });
        await page.waitForLoadState('networkidle');
        await page.waitForTimeout(1_500);
        const all = bodies.join('\n');
        expect(all, '응답에 해설 없음').not.toContain(SOLUTION);
        expect(all, '응답에 멤버 답 없음').not.toContain(ONTIME_ANSWER_TEXT);
        expect(all, '응답에 정답 값 없음').not.toMatch(/"correctChoiceIndexes":\[/);
        expect(all, '응답에 결과 없음').not.toMatch(/"myResult":"(CORRECT|INCORRECT|PENDING)"/);
        const html = await page.content();
        expect(html).not.toContain(SOLUTION);
        expect(html).not.toContain(ONTIME_ANSWER_TEXT);
        const answerCalls = seen.filter((r) => /\/answers(\/me)?$/.test(r));
        expect(answerCalls, '답변·내 답변 요청 없음').toEqual([]);
        // 뒤 화면
        await expect(h1(page)).toBeAttached();
        await expect(page.getByText(FREE_TITLE, { exact: true })).toHaveCount(1);
        await expect(page.getByRole('heading', { name: WRITE_HEADING, exact: true })).toHaveCount(0);
        await expect(page.getByRole('heading', { name: MEMBERS_HEADING, exact: true })).toHaveCount(0);
        await expect(page.getByText('공식 해설', { exact: true })).toHaveCount(0);
        await expect(page.getByRole('button', { name: ANSWER_SUBMIT, exact: true })).toHaveCount(0);
    });
});

test.describe('3. 바깥 클릭·Esc는 이전 화면(기록 없으면 스터디), 선택 요청 없음', () => {
    test('스터디에서 들어와 Esc -> 스터디 화면, 요청·잔액 그대로', async ({ page }) => {
        await resetFakes(fakes());
        await page.setViewportSize({ width: 1280, height: 900 });
        await signIn(page);
        // 개요에는 진행 중 문제만 나오므로 문제 탭(목록)에서 들어온다
        await page.goto(STUDY_QUIZ_TAB);
        await clickUntilUrl(page, page.getByText(TITLE, { exact: true }).first(), `${BROWSER_URL}${QUIZ}`);
        await expect(lateDialog(page)).toBeVisible({ timeout: 10_000 });
        await waitHydrated(button(lateDialog(page), VIEW));
        await page.keyboard.press('Escape');
        await expect(page).toHaveURL(`${BROWSER_URL}${STUDY_QUIZ_TAB}`);
        expect(await backendCalls('POST', CHOICE_PATH)).toEqual([]);
        expect((await readFakes()).user).toMatchObject({ coinBalance: 24 });
    });

    test('바깥 클릭 -> 이전 화면', async ({ page }) => {
        await resetFakes(fakes());
        await page.setViewportSize({ width: 1280, height: 900 });
        await signIn(page);
        // 개요에는 진행 중 문제만 나오므로 문제 탭(목록)에서 들어온다
        await page.goto(STUDY_QUIZ_TAB);
        await clickUntilUrl(page, page.getByText(TITLE, { exact: true }).first(), `${BROWSER_URL}${QUIZ}`);
        await expect(lateDialog(page)).toBeVisible({ timeout: 10_000 });
        await waitHydrated(button(lateDialog(page), VIEW));
        await page.mouse.click(5, 5);
        await expect(page).toHaveURL(`${BROWSER_URL}${STUDY_QUIZ_TAB}`);
        expect(await backendCalls('POST', CHOICE_PATH)).toEqual([]);
    });

    test('기록 없는 새 탭에서 Esc -> 그 스터디 화면', async ({ page, context }) => {
        await resetFakes(fakes());
        await signIn(page);
        await page.goto(STUDY);
        const popupPromise = context.waitForEvent('page');
        await page.evaluate((u) => void window.open(u, '_blank', 'noopener,noreferrer'), `${BROWSER_URL}${QUIZ}`);
        const tab = await popupPromise;
        await tab.setViewportSize({ width: 1280, height: 900 });
        await expect(lateDialog(tab)).toBeVisible({ timeout: 15_000 });
        await waitHydrated(button(lateDialog(tab), VIEW));
        await tab.keyboard.press('Escape');
        await expect(tab).toHaveURL(`${BROWSER_URL}${STUDY}`);
        await tab.close();
    });

    test('요청 중에는 Esc·바깥 클릭을 무시한다', async ({ page }) => {
        await openLate(page, { extra: { delays: { [`POST ${CHOICE_PATH}`]: 2_500 } } });
        await button(lateDialog(page), VIEW).click();
        await page.keyboard.press('Escape');
        await page.mouse.click(5, 5);
        await expect(page).toHaveURL(`${BROWSER_URL}${QUIZ}`);
        await expect(heading(page, VIEW_ONLY)).toBeVisible({ timeout: 10_000 });
    });
});

test.describe('4. 잔액 2 미만이면 "2코인으로 문제 풀기" 꺼짐과 이유, 정답 바로 보기는 켜짐', () => {
    test('잔액 1: aria-disabled, "코인이 부족해요." 설명, Tab으로 감, 눌러도 요청 없음', async ({ page }) => {
        await openLate(page, { balance: 1 });
        const d = lateDialog(page);
        const solve = button(d, SOLVE);
        await expect.poll(() => isOff(solve)).toBe(true);
        await expect(text(d, LOW)).toBeVisible();
        expect(await described(solve)).toContain(LOW);
        const sb = await rect(solve);
        expect((await rect(text(d, LOW))).y, '바로 아래').toBeGreaterThanOrEqual(sb.y + sb.height - 1);
        expect(await isOff(button(d, VIEW))).toBe(false);
        let reached = false;
        for (let i = 0; i < 4 && !reached; i += 1) {
            await page.keyboard.press('Tab');
            reached = await focusedIn(solve);
        }
        expect(reached, '꺼진 버튼도 Tab으로 간다').toBe(true);
        await solve.click({ force: true });
        await page.waitForTimeout(500);
        expect(await backendCalls('POST', CHOICE_PATH)).toEqual([]);
    });

    test('잔액을 모르면 켜 두고 백엔드 응답을 따른다', async ({ page }) => {
        await openLate(page, { balance: 5, extra: { errors: { 'GET /users/me': nest(500) } } });
        const solve = button(lateDialog(page), SOLVE);
        expect(await isOff(solve)).toBe(false);
        await solve.click();
        await expect(heading(page, WRITE_HEADING)).toBeVisible({ timeout: 10_000 });
        expect(await backendCalls('POST', CHOICE_PATH)).toHaveLength(1);
    });
});

test.describe('5. "2코인으로 문제 풀기": 요청 한 번, 성공·실패', () => {
    test('성공: 빠르게 두 번 눌러도 요청 한 번, 요청 중 두 버튼 꺼짐, 폼·헤더 22·포커스 "답변 작성"', async ({ page }) => {
        await openLate(page, { balance: 24, extra: { delays: { [`POST ${CHOICE_PATH}`]: 1_500 } } });
        await expectHeaderBalance(page, 24);
        await page.evaluate(() => ((window as unknown as { __qaMark: number }).__qaMark = 1));
        const d = lateDialog(page);
        await button(d, SOLVE).dblclick();
        await expect.poll(() => isOff(button(d, VIEW)), { message: '요청 중 정답 바로 보기 꺼짐' }).toBe(true);
        await expect(lateDialog(page)).toHaveCount(0, { timeout: 10_000 });
        const calls = await backendCalls('POST', CHOICE_PATH);
        expect(calls).toHaveLength(1);
        expect(calls[0].body).toEqual({ choice: 'SOLVE' });
        await expect(heading(page, WRITE_HEADING)).toBeVisible();
        await expect(pick(page, 'O')).toHaveCount(1);
        await expectHeaderBalance(page, 22);
        await expect.poll(async () => (await active(page)).text, { message: '포커스는 "답변 작성"' }).toBe(WRITE_HEADING);
        expect(await page.evaluate(() => (window as unknown as { __qaMark?: number }).__qaMark), '새로고침 없음').toBe(1);
    });

    for (const [name, error, shown] of [
        ['500 message 없음', nest(500), CHOICE_FAILED],
        ['400 message 있음', nest(400, '가짜 백엔드 선택 오류'), '가짜 백엔드 선택 오류'],
    ] as const) {
        test(`실패(${name}): 모달 안 오류 글, 잔액·화면 그대로`, async ({ page }) => {
            await openLate(page, { extra: { errors: { [`POST ${CHOICE_PATH}`]: error } } });
            await button(lateDialog(page), SOLVE).click();
            await expect(text(lateDialog(page), shown)).toBeVisible();
            await expect(lateDialog(page)).toBeVisible();
            await expectHeaderBalance(page, 24);
            expect(await isOff(button(lateDialog(page), SOLVE))).toBe(false);
        });
    }

    test('409 "코인이 부족해요.": 그 문구와 버튼 꺼짐', async ({ page }) => {
        await openLate(page, { balance: 5, extra: { errors: { [`POST ${CHOICE_PATH}`]: nest(409, LOW) } } });
        const d = lateDialog(page);
        await button(d, SOLVE).click();
        await expect(text(d, LOW)).toBeVisible();
        await expect.poll(() => isOff(button(d, SOLVE))).toBe(true);
        expect(await described(button(d, SOLVE))).toContain(LOW);
    });

    test('409 이미 다른 선택: 상세를 다시 읽어 "정답 보기 전용" 화면', async ({ page }) => {
        await openLate(page);
        const before = (await backendCalls('GET', DETAIL_PATH)).length;
        await patchFakes({ lateChoices: { [Q]: { [ME.id]: 'VIEW_ANSWER' } } });
        await button(lateDialog(page), SOLVE).click();
        await expect(heading(page, VIEW_ONLY)).toBeVisible({ timeout: 10_000 });
        await expect(lateDialog(page)).toHaveCount(0);
        expect((await backendCalls('GET', DETAIL_PATH)).length).toBeGreaterThan(before);
        await expectHeaderBalance(page, 24);
    });

    test('401이면 세션 만료 흐름', async ({ page }) => {
        await openLate(page);
        await patchFakes({ redis: { 'token:refresh-e2e': null }, accessTokens: [], refreshTokens: {}, rejectStatus: 401 });
        await button(lateDialog(page), SOLVE).click();
        await expect(page.getByText(SESSION_EXPIRED).filter({ visible: true }).first()).toBeVisible({ timeout: 10_000 });
    });
});

test.describe('6. "정답 바로 보기": 해설·정답·멤버 답변, 코인 그대로', () => {
    test('성공: 모달 닫힘, 해설·멤버 답, 포커스 "정답 보기 전용", 잔액 24', async ({ page }) => {
        await openLate(page, { answers: [oxAnswer(ONTIME_MEMBER, true)] });
        await button(lateDialog(page), VIEW).click();
        await expect(lateDialog(page)).toHaveCount(0, { timeout: 10_000 });
        expect((await backendCalls('POST', CHOICE_PATH))[0].body).toEqual({ choice: 'VIEW_ANSWER' });
        await expect(text(page, SOLUTION)).toBeVisible({ timeout: 10_000 });
        await expect(heading(page, MEMBERS_HEADING)).toBeVisible();
        await expect(cardOf(page, MEMBERS_HEADING).getByText(ONTIME_MEMBER.nickname, { exact: true }).first()).toBeVisible();
        await expect.poll(async () => (await active(page)).text).toBe(VIEW_ONLY);
        await expectHeaderBalance(page, 24);
        expect((await readFakes()).user).toMatchObject({ coinBalance: 24 });
    });

    test('실패 500: 기본 문구', async ({ page }) => {
        await openLate(page, { extra: { errors: { [`POST ${CHOICE_PATH}`]: nest(500) } } });
        await button(lateDialog(page), VIEW).click();
        await expect(text(lateDialog(page), CHOICE_FAILED)).toBeVisible();
    });
});

test.describe('7. 모달 규격: 패널 포커스, Tab 가둠, 이름·설명, 키보드로 누름', () => {
    test('처음 포커스는 패널, Tab은 두 버튼만 돌고, Space로 정답 바로 보기', async ({ page }) => {
        await openLate(page);
        await expect.poll(async () => (await active(page)).inDialog, { message: '포커스가 모달 안' }).toBe(true);
        const first = await active(page);
        expect(['BUTTON', 'A', 'INPUT', 'TEXTAREA'], `처음 포커스 ${first.tag}`).not.toContain(first.tag);
        await expect(lateDialog(page)).toHaveAttribute('aria-modal', 'true');
        const labels: string[] = [];
        for (let i = 0; i < 5; i += 1) {
            await page.keyboard.press('Tab');
            const a = await active(page);
            expect(a.inDialog, `Tab ${i + 1}번째도 모달 안`).toBe(true);
            labels.push(a.text);
        }
        expect(new Set(labels)).toEqual(new Set([SOLVE, VIEW]));
        while ((await active(page)).text !== VIEW) await page.keyboard.press('Tab');
        await page.keyboard.press('Space');
        await expect(heading(page, VIEW_ONLY)).toBeVisible({ timeout: 10_000 });
    });

    test('Enter로 2코인으로 문제 풀기', async ({ page }) => {
        await openLate(page);
        await page.keyboard.press('Tab');
        while ((await active(page)).text !== SOLVE) await page.keyboard.press('Tab');
        await page.keyboard.press('Enter');
        await expect(heading(page, WRITE_HEADING)).toBeVisible({ timeout: 10_000 });
    });

    test('들어오자마자 Enter를 눌러도 선택 요청이 가지 않는다', async ({ page }) => {
        await openLate(page);
        await page.keyboard.press('Enter');
        await page.waitForTimeout(800);
        expect(await backendCalls('POST', CHOICE_PATH)).toEqual([]);
        await expect(lateDialog(page)).toBeVisible();
    });

    test('다른 모달(힌트 확인)은 지금처럼 첫 버튼 [취소]에 포커스', async ({ page }) => {
        await open(page, { q: quiz({ expiresIn: 2 * HOUR }), hints: hintsOf(1) });
        await clickUntilVisible(buyButtons(page).first(), hintDialog(page));
        await expect.poll(async () => (await active(page)).text).toBe(CANCEL);
    });
});

// ═════════════════════════════════════════════════════════════
// 고른 뒤 화면(8~12)
// ═════════════════════════════════════════════════════════════
test.describe('8. 2코인 고른 뒤 제출 전: 모달 없이 폼, 안내, 해설·멤버 답 없음, 추가 차감 없음', () => {
    test('다시 들어와도 같은 화면', async ({ page }) => {
        await open(page, { choice: 'SOLVE', balance: 22, hints: hintsOf(1), answers: [oxAnswer(ONTIME_MEMBER, true)] });
        await expect(heading(page, WRITE_HEADING)).toBeVisible();
        await expect(lateDialog(page)).toHaveCount(0);
        const note = text(page, SOLVING_NOTE);
        await expect(note).toBeVisible();
        const hb = await rect(heading(page, WRITE_HEADING));
        expect((await rect(note)).y, '"답변 작성" 아래').toBeGreaterThan(hb.y);
        await expect(page.getByText(SOLUTION)).toHaveCount(0);
        await expect(page.getByRole('heading', { name: MEMBERS_HEADING, exact: true })).toHaveCount(0);
        await expect(text(page, FREE_TITLE)).toBeVisible();
        await expect(text(page, H[0])).toBeVisible();
        expect(await visualText(page.locator('body')), '마감 시간 표시 없음').not.toMatch(/\b\d{2}:\d{2}:\d{2}\b/);
        await page.reload();
        await expect(heading(page, WRITE_HEADING)).toBeVisible({ timeout: 15_000 });
        await expect(lateDialog(page)).toHaveCount(0);
        expect(await backendCalls('POST', CHOICE_PATH)).toEqual([]);
        await expectHeaderBalance(page, 22);
    });
});

test.describe('9. 마감 후 풀이를 제출하면 결과·해설·멤버 답변 공개', () => {
    test('제출 완료 글·포커스 "내 답변"·결과·보상 토스트·잔액 23·수정 버튼 없음, 다시 들어오면 글 없음', async ({ page }) => {
        await open(page, {
            choice: 'SOLVE',
            balance: 22,
            answers: [oxAnswer(ONTIME_MEMBER, true)],
            // 이번 달 풀이 1단계(1회)를 이미 받아 이번 제출은 답변 보상 1코인만(퀘스트 보상이 섞이지 않게)
            extra: { coins: true, quests: questState({ solve: 1 }) },
        });
        await page.evaluate(() => ((window as unknown as { __qaMark: number }).__qaMark = 1));
        await submitO(page);
        const mine = cardOf(page, MY_HEADING);
        await expect(text(mine, SUBMITTED_NOTE)).toBeVisible({ timeout: 10_000 });
        const hb = await rect(heading(page, MY_HEADING));
        expect((await rect(text(mine, SUBMITTED_NOTE))).y).toBeGreaterThan(hb.y);
        await expect.poll(async () => (await active(page)).text).toBe(MY_HEADING);
        await expect(text(mine, CORRECT)).toBeVisible();
        await expect(text(page, SOLUTION)).toBeVisible({ timeout: 10_000 });
        await expect(cardOf(page, MEMBERS_HEADING).getByText(ONTIME_MEMBER.nickname, { exact: true }).first()).toBeVisible();
        await expect.poll(() => statusTexts(page), { timeout: 10_000 }).toContain(ANSWER_REWARD);
        await expectHeaderBalance(page, 23);
        await expect(page.getByRole('button', { name: EDIT_ANSWER, exact: true })).toHaveCount(0);
        expect(await page.evaluate(() => (window as unknown as { __qaMark?: number }).__qaMark), '새로고침 없음').toBe(1);
        await page.reload();
        await expect(heading(page, MY_HEADING)).toBeVisible({ timeout: 15_000 });
        await expect(page.getByText(SUBMITTED_NOTE)).toHaveCount(0);
        await expect(page.getByRole('button', { name: EDIT_ANSWER, exact: true })).toHaveCount(0);
    });

    test('주관식은 "채점 대기"', async ({ page }) => {
        await open(page, { q: quiz({ type: 'SUBJECTIVE' }), choice: 'SOLVE' });
        const editor = page.getByLabel(WRITE_HEADING, { exact: true });
        await editor.click();
        await page.keyboard.type('가짜 마감 후 주관식 답');
        await page.getByRole('button', { name: ANSWER_SUBMIT, exact: true }).click();
        await expect(text(cardOf(page, MY_HEADING), '채점 대기')).toBeVisible({ timeout: 10_000 });
    });
});

test.describe('10. "정답 바로 보기"를 고른 멤버의 답변 영역', () => {
    test('객관식: 제목·안내, 폼·제출·결과 배지·"제출한 답변이 없어요." 없음, 보기 보임, 다시 들어와도 같음', async ({ page }) => {
        await open(page, { q: quiz({ type: 'MULTIPLE_CHOICE' }), choice: 'VIEW_ANSWER' });
        for (let round = 0; round < 2; round += 1) {
            await expect(heading(page, VIEW_ONLY)).toBeVisible({ timeout: 15_000 });
            await expect(lateDialog(page)).toHaveCount(0);
            const card = cardOf(page, VIEW_ONLY);
            await expect(text(card, VIEW_ONLY_NOTE)).toBeVisible();
            await expect(page.getByRole('button', { name: ANSWER_SUBMIT, exact: true })).toHaveCount(0);
            await expect(page.getByText(NO_MY_ANSWER, { exact: true })).toHaveCount(0);
            for (const c of CHOICES) await expect(card.getByText(c).first()).toBeVisible();
            expect(await visualText(card), '결과 배지 없음').not.toMatch(/(^|\s)(오답|채점 대기)(\s|$)/);
            await expect(text(page, SOLUTION)).toBeVisible();
            if (round === 0) await page.reload();
        }
    });

    test('주관식도 같은 안내', async ({ page }) => {
        await open(page, { q: quiz({ type: 'SUBJECTIVE' }), choice: 'VIEW_ANSWER' });
        await expect(text(cardOf(page, VIEW_ONLY), VIEW_ONLY_NOTE)).toBeVisible({ timeout: 15_000 });
        await expect(page.getByLabel(WRITE_HEADING, { exact: true })).toHaveCount(0);
    });
});

test.describe('11. 출제자·이미 제출한 멤버, 마감 전에는 모달이 없다', () => {
    const cases: [string, FakeOptions][] = [
        ['출제자(공개 뒤)', { q: quiz({ mine: true }) }],
        ['이미 제출한 멤버(공개 뒤)', { answers: [oxAnswer(ME, true, 200)] }],
        ['마감 전 미제출 멤버', { q: quiz({ expiresIn: 2 * HOUR }) }],
    ];
    for (const [name, o] of cases) {
        test(name, async ({ page }) => {
            await open(page, o);
            await page.waitForLoadState('networkidle');
            await page.waitForTimeout(800);
            await expect(lateDialog(page)).toHaveCount(0);
        });
    }
});

test.describe('12·23. 마감 전에 열어 둔 채 마감이 지나면', () => {
    test('고른 답이 있으면 자동 제출 뒤 모달 없이 공개 화면, 멤버 답변을 다시 읽음', async ({ page }) => {
        test.setTimeout(60_000);
        await open(page, { q: quiz({ expiresIn: 12 * SEC }), answers: [oxAnswer(ONTIME_MEMBER, true, 10)] });
        await pick(page, 'O').click();
        await expect(heading(page, MY_HEADING)).toBeVisible({ timeout: 30_000 });
        await expect(text(page, SOLUTION)).toBeVisible({ timeout: 10_000 });
        await expect(cardOf(page, MEMBERS_HEADING).getByText(ONTIME_MEMBER.nickname, { exact: true }).first()).toBeVisible({ timeout: 10_000 });
        await expect(lateDialog(page)).toHaveCount(0);
        const posts = await backendCalls('POST', `/studies/${S}/deeps/${Q}/answers`);
        expect(posts).toHaveLength(1);
    });

    test('답이 없으면 열린 힌트 확인 모달이 닫히고 공개 시점에 마감 모달, 뒤에 "힌트 · 무료 공개"', async ({ page }) => {
        test.setTimeout(60_000);
        await open(page, { q: quiz({ expiresIn: 12 * SEC }), hints: hintsOf(2) });
        await clickUntilVisible(buyButtons(page).first(), hintDialog(page));
        await expect(lateDialog(page)).toBeVisible({ timeout: 30_000 });
        await expect(hintDialog(page)).toHaveCount(0);
        await expect(page.getByText(FREE_TITLE, { exact: true })).toHaveCount(1);
        for (const t of H.slice(0, 2)) await expect(page.getByText(t)).toHaveCount(1);
        expect(await backendCalls('POST', openPath('h1'))).toEqual([]);
    });
});

test.describe('14. "마감 후 풀이" 꼬리표(lateSolved)', () => {
    async function expectTag(scope: Locator, nickname: string, has: boolean) {
        const nick = scope.getByText(nickname, { exact: true }).first();
        await expect(nick).toBeVisible({ timeout: 10_000 });
        const row = nick.locator(`xpath=ancestor::*[.//*[normalize-space(text())="${LATE_TAG}"] or self::li][1]`);
        const tag = row.getByText(LATE_TAG, { exact: true });
        if (!has) {
            await expect(nick.locator('xpath=ancestor::li[1]').getByText(LATE_TAG, { exact: true })).toHaveCount(0);
            return;
        }
        await expect(tag.first()).toBeVisible();
        const nb = await rect(nick);
        const tb = await rect(tag);
        expect(tb.x, '닉네임 뒤').toBeGreaterThanOrEqual(nb.x + nb.width - 1);
        const badge = row.getByText(/^(정답|오답|채점 대기)$/).filter({ visible: true });
        if (await badge.count()) {
            const bb = await rect(badge);
            if (Math.abs(bb.y - tb.y) < 12) expect(tb.x, '결과 배지 앞').toBeLessThan(bb.x);
        }
    }

    test('멤버 답변: 마감 후 풀이자만 꼬리표, 추천할 수 있다', async ({ page }) => {
        await open(page, {
            choice: 'VIEW_ANSWER',
            q: quiz({ type: 'SUBJECTIVE' }),
            answers: [answer(LATE_MEMBER, LATE_ANSWER_TEXT, {}, 30), answer(ONTIME_MEMBER, ONTIME_ANSWER_TEXT, {}, 120)],
            otherChoices: { [LATE_MEMBER.id]: 'SOLVE' },
        });
        const members = cardOf(page, MEMBERS_HEADING);
        await expectTag(members, LATE_MEMBER.nickname, true);
        await expectTag(members, ONTIME_MEMBER.nickname, false);
        const item = members.getByText(LATE_MEMBER.nickname, { exact: true }).first().locator(`xpath=ancestor::*[contains(normalize-space(.), "${LATE_ANSWER_TEXT}")][1]`);
        const like = recommendButtons(item).first();
        await waitHydrated(like);
        await like.click();
        await expect.poll(async () => (await backendCalls('POST', `/studies/${S}/deeps/${Q}/answers/a-${LATE_MEMBER.id}/like`)).length).toBe(1);
    });

    test('내 답변(마감 후 풀이자 본인)', async ({ page }) => {
        await open(page, { choice: 'SOLVE', answers: [oxAnswer(ME, true, 5)] });
        await expectTag(cardOf(page, MY_HEADING), ME.nickname, true);
    });

    test('출제자 제출 현황(주관식)', async ({ page }) => {
        await open(page, {
            q: quiz({ type: 'SUBJECTIVE', mine: true }),
            answers: [answer(LATE_MEMBER, LATE_ANSWER_TEXT, {}, 30), answer(ONTIME_MEMBER, ONTIME_ANSWER_TEXT, {}, 120)],
            otherChoices: { [LATE_MEMBER.id]: 'SOLVE' },
        });
        const card = cardOf(page, SUBMISSIONS_HEADING);
        await expectTag(card, LATE_MEMBER.nickname, true);
        await expectTag(card, ONTIME_MEMBER.nickname, false);
    });
});

// ═════════════════════════════════════════════════════════════
// 힌트(문제 화면, 15~23)
// ═════════════════════════════════════════════════════════════
test.describe('15·16. 마감 전 힌트 Card(aside 맨 위, Card 하나)', () => {
    test('힌트 1개, 안 삼: 번호 없는 "힌트", "1코인으로 보기", 글은 화면·응답에 없음', async ({ page }) => {
        const bodies = watchResponses(page);
        await open(page, { q: quiz({ expiresIn: 2 * HOUR }), hints: hintsOf(1) });
        const card = await hintCard(page);
        await expect(heading(card, '힌트')).toBeVisible();
        await expect(card.getByText(/^힌트 1$/)).toHaveCount(0);
        await expect(button(card, BUY)).toBeVisible();
        await expect(page.getByText(H[0])).toHaveCount(0);
        await page.waitForLoadState('networkidle');
        expect(bodies.join('\n')).not.toContain(H[0]);
        expect(await page.content()).not.toContain(H[0]);
        expect((await rect(card)).y, '"답변 작성" 위').toBeLessThan((await rect(heading(page, WRITE_HEADING))).y);
    });

    test('힌트 3개, 1번만 삼: "3개", 줄 "힌트 1~3", 1번 펼침(닫기 없음), 2·3번 버튼 이름, 다시 들어와도 같음', async ({ page }) => {
        await open(page, { q: quiz({ expiresIn: 2 * HOUR }), hints: hintsOf(3), bought: { h1: 1 } });
        for (let round = 0; round < 2; round += 1) {
            const card = await hintCard(page);
            expect(await visualText(card)).toMatch(/힌트\s*3개/);
            for (const n of [1, 2, 3]) await expect(card.getByText(new RegExp(`^\\s*힌트 ${n}\\s*$`)).first()).toBeVisible();
            await expect(text(card, H[0])).toBeVisible();
            await expect(card.getByRole('button', { name: /힌트 (닫기|숨기기)/ })).toHaveCount(0);
            await expect(page.getByText(H[1])).toHaveCount(0);
            await expect(page.getByText(H[2])).toHaveCount(0);
            await expect(card.getByRole('button', { name: `힌트 2 ${BUY}`, exact: true })).toHaveCount(1);
            await expect(card.getByRole('button', { name: `힌트 3 ${BUY}`, exact: true })).toHaveCount(1);
            await expect(buyButtons(card)).toHaveCount(2);
            // 힌트마다 Card를 따로 두지 않는다
            const cards = await page.getByRole('heading', { name: /^힌트/ }).filter({ visible: true }).count();
            expect(cards, '힌트 Card 제목은 하나(줄 제목은 h3 등)').toBeGreaterThanOrEqual(1);
            if (round === 0) {
                await page.reload();
                await expect(h1(page)).toBeVisible({ timeout: 15_000 });
            }
        }
        expect(await backendCalls('POST', openPath('h1'))).toEqual([]);
        await expectHeaderBalance(page, 24);
    });

    test('1번을 산 뒤 추가된 2번은 사지 않은 줄', async ({ page }) => {
        await open(page, { q: quiz({ expiresIn: 2 * HOUR }), hints: hintsOf(2), bought: { h1: 1 } });
        const card = await hintCard(page);
        await expect(text(card, H[0])).toBeVisible();
        await expect(card.getByRole('button', { name: `힌트 2 ${BUY}`, exact: true })).toHaveCount(1);
    });

    test('힌트가 없으면 힌트 자리가 없다', async ({ page }) => {
        await open(page, { q: quiz({ expiresIn: 2 * HOUR }), hints: [] });
        await page.waitForLoadState('networkidle');
        await expect(buyButtons(page)).toHaveCount(0);
        await expect(page.getByRole('heading', { name: /^힌트/ })).toHaveCount(0);
    });
});

test.describe('17. 힌트 확인 모달', () => {
    test('제목(1개/N번)·본문·버튼·처음 포커스 [취소], 취소·Esc·바깥 클릭은 닫고 포커스 복귀, 요청 없음', async ({ page }) => {
        await open(page, { q: quiz({ expiresIn: 2 * HOUR }), hints: hintsOf(3) });
        const buy2 = page.getByRole('button', { name: `힌트 2 ${BUY}`, exact: true });
        await waitHydrated(buy2);
        await clickUntilVisible(buy2, hintDialog(page));
        const d = hintDialog(page);
        await expect(d).toHaveAccessibleName(confirmN(2));
        await expect(text(d, CONFIRM_BODY)).toBeVisible();
        const cb = await rect(button(d, CANCEL));
        const ub = await rect(button(d, USE));
        expect(Math.abs(cb.y - ub.y), '나란히').toBeLessThan(4);
        expect(cb.x, '[취소] 왼쪽').toBeLessThan(ub.x);
        await expect.poll(async () => (await active(page)).text).toBe(CANCEL);
        await button(d, CANCEL).click();
        await expect(d).toHaveCount(0);
        await expect(buy2).toBeFocused();
        await expect.poll(() => focusedIn(buy2), { timeout: 1_000 }).toBe(true);
        await buy2.click();
        await expect(hintDialog(page)).toBeVisible();
        await page.keyboard.press('Escape');
        await expect(hintDialog(page)).toHaveCount(0);
        await expect(buy2).toBeFocused();
        await buy2.click();
        await expect(hintDialog(page)).toBeVisible();
        await page.mouse.click(5, 5);
        await expect(hintDialog(page)).toHaveCount(0);
        expect(await backendCalls('POST', openPath('h2'))).toEqual([]);
        await expectHeaderBalance(page, 24);
    });

    test('힌트 1개면 "힌트를 확인할까요?"', async ({ page }) => {
        await open(page, { q: quiz({ expiresIn: 2 * HOUR }), hints: hintsOf(1) });
        await clickUntilVisible(buyButtons(page).first(), hintDialog(page));
        await expect(hintDialog(page)).toHaveAccessibleName(CONFIRM_ONE);
    });

    test('[1코인 사용]: 요청 한 번, "처리하는 중…"·두 버튼 꺼짐·Esc 무시, 성공하면 글 펼침·헤더 23·포커스 힌트 글', async ({ page }) => {
        await open(page, { q: quiz({ expiresIn: 2 * HOUR }), hints: hintsOf(2), extra: { delays: { [`POST ${openPath('h2')}`]: 1_500 } } });
        const buy2 = page.getByRole('button', { name: `힌트 2 ${BUY}`, exact: true });
        await waitHydrated(buy2);
        await clickUntilVisible(buy2, hintDialog(page));
        const d = hintDialog(page);
        await button(d, USE).dblclick();
        await expect(d.getByRole('button', { name: BUSY, exact: true })).toBeVisible();
        expect(await isOff(d.getByRole('button', { name: CANCEL, exact: true }))).toBe(true);
        await page.keyboard.press('Escape');
        await expect(d).toBeVisible();
        await expect(hintDialog(page)).toHaveCount(0, { timeout: 10_000 });
        expect(await backendCalls('POST', openPath('h2'))).toHaveLength(1);
        await expect(text(page, H[1])).toBeVisible();
        await expect(page.getByText(H[0])).toHaveCount(0);
        await expectHeaderBalance(page, 23);
        await expect.poll(async () => (await active(page)).text).toContain(H[1]);
    });

    for (const [name, error, shown] of [
        ['500 message 없음', nest(500), HINT_FAILED],
        ['400 message 있음', nest(400, '가짜 힌트 오류'), '가짜 힌트 오류'],
    ] as const) {
        test(`실패(${name}): 모달 안 오류 글, 잔액 그대로`, async ({ page }) => {
            await open(page, { q: quiz({ expiresIn: 2 * HOUR }), hints: hintsOf(1), extra: { errors: { [`POST ${openPath('h1')}`]: error } } });
            await clickUntilVisible(buyButtons(page).first(), hintDialog(page));
            await button(hintDialog(page), USE).click();
            await expect(text(hintDialog(page), shown)).toBeVisible();
            await expectHeaderBalance(page, 24);
        });
    }

    test('그 힌트가 지워져 404면 상세를 다시 읽는다', async ({ page }) => {
        await open(page, { q: quiz({ expiresIn: 2 * HOUR }), hints: hintsOf(2) });
        const buy2 = page.getByRole('button', { name: `힌트 2 ${BUY}`, exact: true });
        await waitHydrated(buy2);
        await clickUntilVisible(buy2, hintDialog(page));
        const before = (await backendCalls('GET', DETAIL_PATH)).length;
        await patchFakes({ hints: { [Q]: hintsOf(1) } });
        await button(hintDialog(page), USE).click();
        await expect.poll(async () => (await backendCalls('GET', DETAIL_PATH)).length, { timeout: 10_000 }).toBeGreaterThan(before);
        await expect(page.getByRole('button', { name: `힌트 2 ${BUY}`, exact: true })).toHaveCount(0, { timeout: 10_000 });
    });

    test('401이면 세션 만료 흐름', async ({ page }) => {
        await open(page, { q: quiz({ expiresIn: 2 * HOUR }), hints: hintsOf(1) });
        await clickUntilVisible(buyButtons(page).first(), hintDialog(page));
        await patchFakes({ redis: { 'token:refresh-e2e': null }, accessTokens: [], refreshTokens: {}, rejectStatus: 401 });
        await button(hintDialog(page), USE).click();
        await expect(page.getByText(SESSION_EXPIRED).filter({ visible: true }).first()).toBeVisible({ timeout: 10_000 });
        // #190: 힌트 모달이 열려 있어도 안내가 맨 위에 보인다
        await expectSessionExpiredOnTop(page, hintDialog(page));
    });
});

test.describe('18. 잔액 1 미만이면 안 산 줄의 버튼이 모두 꺼지고 Card 맨 아래 "코인이 부족해요."', () => {
    test('잔액 0: 버튼 꺼짐·모양 바뀜·설명 연결, 산 줄은 그대로', async ({ page }) => {
        await open(page, { q: quiz({ expiresIn: 2 * HOUR }), hints: hintsOf(3), bought: { h1: 1 }, balance: 0 });
        const card = await hintCard(page);
        const buys = buyButtons(card);
        await expect(buys).toHaveCount(2);
        for (let i = 0; i < 2; i += 1) {
            await expect.poll(() => isOff(buys.nth(i))).toBe(true);
            expect(await described(buys.nth(i))).toContain(LOW);
        }
        const low = text(card, LOW);
        await expect(low).toBeVisible();
        const lb = await rect(low);
        const last = await rect(buys.nth(1));
        expect(lb.y, 'Card 맨 아래').toBeGreaterThan(last.y);
        await expect(text(card, H[0])).toBeVisible();
        await buys.first().click({ force: true });
        await page.waitForTimeout(500);
        await expect(hintDialog(page)).toHaveCount(0);
    });

    test('꺼진 버튼은 켜진 버튼과 바탕이 다르다', async ({ page }) => {
        await open(page, { q: quiz({ expiresIn: 2 * HOUR }), hints: hintsOf(1), balance: 5 });
        const onBg = await buyButtons(page).first().evaluate((el) => getComputedStyle(el).backgroundColor);
        await open(page, { q: quiz({ expiresIn: 2 * HOUR }), hints: hintsOf(1), balance: 0 });
        await expect.poll(() => isOff(buyButtons(page).first())).toBe(true);
        const offBg = await buyButtons(page).first().evaluate((el) => getComputedStyle(el).backgroundColor);
        expect(offBg, `켜짐 ${onBg} / 꺼짐 ${offBg}`).not.toBe(onBg);
    });

    test('409 "코인이 부족해요."를 받으면 같은 모양', async ({ page }) => {
        await open(page, { q: quiz({ expiresIn: 2 * HOUR }), hints: hintsOf(2), balance: 5, extra: { errors: { [`POST ${openPath('h1')}`]: nest(409, LOW) } } });
        const buy1 = page.getByRole('button', { name: `힌트 1 ${BUY}`, exact: true });
        await waitHydrated(buy1);
        await clickUntilVisible(buy1, hintDialog(page));
        await button(hintDialog(page), USE).click();
        await expect(text(hintDialog(page), LOW)).toBeVisible();
        await expect.poll(() => isOff(button(hintDialog(page), USE))).toBe(true);
        await button(hintDialog(page), CANCEL).click();
        const card = await hintCard(page);
        await expect(text(card, LOW)).toBeVisible();
        for (let i = 0; i < 2; i += 1) await expect.poll(() => isOff(buyButtons(card).nth(i))).toBe(true);
    });

    test('잔액을 모르면 버튼을 켜 둔다', async ({ page }) => {
        await open(page, { q: quiz({ expiresIn: 2 * HOUR }), hints: hintsOf(1), balance: 0, extra: { errors: { 'GET /users/me': nest(500) } } });
        await page.waitForLoadState('networkidle');
        expect(await isOff(buyButtons(page).first())).toBe(false);
    });
});

/** 차이 덩어리 글(숨은 "삭제:"·"추가:" 뺌)과 숨은 글이 붙었는지 */
const diffChunks = (box: Locator, tag: 'del' | 'ins') =>
    box.locator(tag).evaluateAll(
        (els, prefix) =>
            els.map((el) => {
                const all = (el.textContent ?? '').replace(/\s+/g, ' ').trim();
                return { prefixed: all.startsWith(prefix), text: all.replace(prefix, '').trim() };
            }),
        tag === 'del' ? '삭제:' : '추가:',
    );

test.describe('19. 산 힌트를 고쳤으면 "수정됨"과 "바뀐 부분 보기"', () => {
    const OLD = '가짜 힌트 첫째 둘째 셋째';
    const NEW = '가짜 힌트 첫째 바뀐 넷째 셋째 추가끝';

    test('여러 개: 줄 제목 옆 "수정됨", 처음 접힘, 펼치면 흰 상자·안내·del/ins 덩어리·버튼 글 바뀜, 줄마다 따로', async ({ page }) => {
        await open(page, {
            q: quiz({ expiresIn: 2 * HOUR }),
            hints: [fakeHint('h1', OLD, NEW), fakeHint('h2', '가짜 둘 앞', '가짜 둘 뒤'), fakeHint('h3', H[2])],
            bought: { h1: 1, h2: 1 },
        });
        const card = await hintCard(page);
        await expect(text(card, NEW)).toBeVisible();
        const toggles = card.getByRole('button', { name: new RegExp(`^(${DIFF_OPEN}|${DIFF_CLOSE})$`) });
        await expect(toggles).toHaveCount(2);
        expect(await card.getByText(MODIFIED, { exact: true }).count()).toBe(2);
        const t1 = toggles.nth(0);
        const t2 = toggles.nth(1);
        await expect(t1).toHaveAttribute('aria-expanded', 'false');
        await expect(text(card, DIFF_TITLE)).toHaveCount(0);
        await waitHydrated(t1);
        await t1.click();
        await expect(t1).toHaveAttribute('aria-expanded', 'true');
        await expect(t1).toHaveAccessibleName(DIFF_CLOSE);
        await expect(t2).toHaveAttribute('aria-expanded', 'false');
        const id = await t1.getAttribute('aria-controls');
        const box = id ? page.locator(`[id="${id}"]`) : card;
        await expect(text(box, DIFF_TITLE)).toBeVisible();
        const bg = await box.evaluate((el) => getComputedStyle(el).backgroundColor);
        expect(bg, '흰 상자').toMatch(/rgb\(255, 255, 255\)|#fff/i);
        const dels = await diffChunks(box, 'del');
        const inss = await diffChunks(box, 'ins');
        expect(dels.map((d) => d.text)).toEqual(['둘째']);
        expect(inss.map((d) => d.text)).toEqual(['바뀐 넷째', '추가끝']);
        expect([...dels, ...inss].every((d) => d.prefixed), '숨은 "삭제:"·"추가:"').toBe(true);
        const order = await box.evaluate((el) => [...el.querySelectorAll('del, ins')].map((e) => e.tagName.toLowerCase()));
        expect(order.slice(0, 2), '같은 자리: 삭제 다음 추가').toEqual(['del', 'ins']);
        const delStyle = await box.locator('del').first().evaluate((el) => getComputedStyle(el).textDecorationLine);
        const insStyle = await box.locator('ins').first().evaluate((el) => getComputedStyle(el).textDecorationLine);
        expect(delStyle).toContain('line-through');
        expect(insStyle).toContain('underline');
        await t1.click();
        await expect(t1).toHaveAttribute('aria-expanded', 'false');
    });

    test('띄어쓰기·줄바꿈만 바뀌었으면 안내 글', async ({ page }) => {
        await open(page, { q: quiz({ expiresIn: 2 * HOUR }), hints: [fakeHint('h1', '가짜 힌트  첫째\n둘째', '가짜 힌트 첫째 둘째')], bought: { h1: 1 } });
        const card = await hintCard(page);
        await expect(card.getByText(MODIFIED, { exact: true })).toHaveCount(1);
        const toggle = button(card, DIFF_OPEN);
        await waitHydrated(toggle);
        await toggle.click();
        await expect(text(card, SPACE_ONLY)).toBeVisible();
        await expect(card.locator('del, ins')).toHaveCount(0);
    });

    test('힌트 1개: "힌트" 옆 "수정됨"', async ({ page }) => {
        await open(page, { q: quiz({ expiresIn: 2 * HOUR }), hints: [fakeHint('h1', OLD, NEW)], bought: { h1: 1 } });
        const card = await hintCard(page);
        const title = card.getByRole('heading', { name: /^힌트/ }).first();
        await expect(title).toHaveAccessibleName(/^힌트\s*수정됨$/);
    });

    test('purchasedContent가 없으면 "수정됨"만', async ({ page }) => {
        // 백엔드가 산 시점 글을 주지 않는 경우: 산 판(1판) 글을 null로 두면 가짜가 modified true·purchasedContent null을 준다.
        // (문제 상세는 SSR이 백엔드에서 바로 읽어 page.route로는 바꿀 수 없다)
        await open(page, { q: quiz({ expiresIn: 2 * HOUR }), hints: [fakeHint('h1', null, NEW)], bought: { h1: 1 } });
        const card = await hintCard(page);
        await expect(card.getByText(MODIFIED, { exact: true })).toHaveCount(1);
        await expect(card.getByRole('button', { name: DIFF_OPEN })).toHaveCount(0);
    });

    test('처음 사는 사람(최신 판으로 삼)·modified false에게는 없다', async ({ page }) => {
        await open(page, { q: quiz({ expiresIn: 2 * HOUR }), hints: [fakeHint('h1', OLD, NEW)], bought: { h1: 2 } });
        const card = await hintCard(page);
        await expect(text(card, NEW)).toBeVisible();
        await expect(card.getByText(MODIFIED, { exact: true })).toHaveCount(0);
        await expect(card.getByRole('button', { name: DIFF_OPEN })).toHaveCount(0);
    });
});

test.describe('21. 마감 뒤 "힌트 · 무료 공개" 상자 하나', () => {
    test('여러 개: aside Card·구매 버튼 없음, 상자 안 "힌트 1~3", 산 사람의 수정됨 유지, 안 산 힌트는 최신 글만', async ({ page }) => {
        await open(page, {
            choice: 'VIEW_ANSWER',
            hints: [fakeHint('h1', '가짜 옛 글 하나', H[0]), fakeHint('h2', '가짜 옛 글 둘', H[1]), fakeHint('h3', H[2])],
            bought: { h1: 1 },
        });
        const box = await freeBox(page);
        await expect(text(box, FREE_TITLE)).toBeVisible();
        for (const n of [1, 2, 3]) await expect(box.getByText(new RegExp(`^\\s*힌트 ${n}\\s*(수정됨)?\\s*$`)).first()).toBeVisible();
        for (const t of H) await expect(text(box, t)).toBeVisible();
        await expect(buyButtons(page)).toHaveCount(0);
        expect(await box.getByText(MODIFIED, { exact: true }).count(), '산 1번만 수정됨').toBe(1);
        await expect(box.getByRole('button', { name: DIFF_OPEN })).toHaveCount(1);
        await expect(page.getByText('가짜 옛 글 둘')).toHaveCount(0);
        // 문제 Card 아래
        expect((await rect(box)).y).toBeGreaterThan((await rect(h1(page))).y);
    });

    const screens: [string, FakeOptions][] = [
        ['모달 뒤', {}],
        ['마감 후 풀이 중', { choice: 'SOLVE' }],
        ['제출 뒤', { answers: [oxAnswer(ME, true, 200)] }],
        ['정답 보기 전용', { choice: 'VIEW_ANSWER' }],
    ];
    for (const [name, o] of screens) {
        test(`힌트 1개(${name}): 번호 없는 상자`, async ({ page }) => {
            await open(page, { hints: hintsOf(1), ...o });
            const box = await freeBox(page);
            await expect(text(box, H[0])).toBeVisible();
            await expect(box.getByText(/^\s*힌트 1\s*$/)).toHaveCount(0);
            await expect(buyButtons(page)).toHaveCount(0);
        });
    }
});

test.describe('22. 출제자 "등록한 힌트"', () => {
    test('모든 힌트, "힌트 1·2·3", 구매·수정됨·차이 없음', async ({ page }) => {
        await open(page, { q: quiz({ mine: true, expiresIn: 2 * HOUR }), hints: [fakeHint('h1', '가짜 옛 글', H[0]), ...hintsOf(3).slice(1)], othersBought: ['h1'] });
        await expect(text(page, OWN_HINTS)).toBeVisible();
        for (const t of H) await expect(text(page, t)).toBeVisible();
        for (const n of [1, 2, 3]) await expect(page.getByText(new RegExp(`^\\s*힌트 ${n}\\s*$`)).first()).toBeVisible();
        await expect(buyButtons(page)).toHaveCount(0);
        await expect(page.getByText(MODIFIED, { exact: true })).toHaveCount(0);
        await expect(page.getByRole('button', { name: DIFF_OPEN })).toHaveCount(0);
    });
});

// ═════════════════════════════════════════════════════════════
// 출제·수정 화면 힌트(24~29)
// ═════════════════════════════════════════════════════════════
test.describe('24·25. 출제 화면 힌트 칸 0~3개', () => {
    test('묶음 이름·도움말 설명, 빈 칸 하나, 1000자, 추가 3개까지·꺼짐 이유, 추가 포커스·알림', async ({ page }) => {
        await openCreate(page);
        const group = page.getByRole('group', { name: HINT_GROUP });
        await expect(group).toHaveCount(1);
        await expect(group).toHaveAccessibleDescription(new RegExp(HINT_HELP.replace(/[.]/g, '\\.')));
        await expect(text(page, HINT_HELP)).toBeVisible();
        await expect(hintFields(page)).toHaveCount(1);
        await expect(hintField(page, 1)).toHaveValue('');
        await expect(hintField(page, 1)).toHaveAttribute('maxlength', '1000');
        await expect(deleteHint(page, 1)).toHaveCount(1);
        const add = addHint(page);
        await add.click();
        await expect(hintField(page, 2)).toBeFocused();
        await add.click();
        await expect(hintField(page, 3)).toBeFocused();
        await expect(page.locator('[aria-live]').filter({ hasText: /힌트 3을 추가했어요\./ })).toHaveCount(1);
        await expect.poll(() => isOff(add)).toBe(true);
        await expect(text(page, HINT_MAX_NOTE)).toBeVisible();
        expect(await described(add)).toContain(HINT_MAX_NOTE);
        for (const n of [1, 2, 3]) {
            await expect(hintField(page, n)).toHaveAttribute('maxlength', '1000');
            await expect(deleteHint(page, n)).toHaveCount(1);
        }
        await add.click({ force: true });
        await expect(hintFields(page)).toHaveCount(3);
    });

    test('삭제: 확인 없이 지우고 포커스는 같은 자리 다음 칸 → 이전 칸 → "힌트 추가", 알림', async ({ page }) => {
        await openCreate(page);
        await addHint(page).click();
        await addHint(page).click();
        await hintField(page, 1).fill('가짜 하나');
        await hintField(page, 2).fill('가짜 둘');
        await hintField(page, 3).fill('가짜 셋');
        await deleteHint(page, 2).click();
        await expect(anyDialog(page)).toHaveCount(0);
        await expect(hintFields(page)).toHaveCount(2);
        await expect(hintField(page, 2)).toHaveValue('가짜 셋');
        await expect(hintField(page, 2)).toBeFocused();
        await expect(page.locator('[aria-live]').filter({ hasText: /힌트 2를 삭제했어요\./ })).toHaveCount(1);
        await deleteHint(page, 2).click();
        await expect(hintField(page, 1)).toBeFocused();
        await deleteHint(page, 1).click();
        await expect(hintFields(page)).toHaveCount(0);
        await expect(addHint(page)).toBeFocused();
    });
});

test.describe('26. 저장할 때 빈 칸은 보내지 않는다', () => {
    test('출제: 공백 칸 빼고 hints 순서대로(앞뒤 공백 뺌)', async ({ page }) => {
        await openCreate(page);
        await page.getByRole('button', { name: '주관식', exact: true }).or(page.getByRole('radio', { name: '주관식', exact: true })).first().click();
        await byLabel(page, '문제 제목').fill('가짜 힌트 문제');
        await byLabel(page, '문제 내용').click();
        await page.keyboard.type('가짜 본문');
        await pickDeadline(page, addDays(kstDate(), 2));
        await byLabel(page, '해설').click();
        await page.keyboard.type('가짜 해설');
        await addHint(page).click();
        await addHint(page).click();
        await hintField(page, 1).fill('  가짜 첫 힌트  ');
        await hintField(page, 2).fill('   ');
        await hintField(page, 3).fill('가짜 셋째 힌트');
        await page.getByRole('button', { name: '문제 출제하기', exact: true }).click();
        await expect.poll(async () => (await backendCalls('POST', `/studies/${S}/deeps`)).length, { timeout: 10_000 }).toBe(1);
        const body = (await backendCalls('POST', `/studies/${S}/deeps`))[0].body as Record<string, unknown>;
        expect(body.hints).toEqual(['가짜 첫 힌트', '가짜 셋째 힌트']);
        expect(body).not.toHaveProperty('hint');
    });

    test('수정: 안 산 기존 힌트를 비우거나 지우면 빠지고, 새 힌트는 id 없이 뒤에', async ({ page }) => {
        await openEdit(page, { hints: hintsOf(3) });
        await expect(hintFields(page)).toHaveCount(3);
        await hintField(page, 1).fill('');
        await deleteHint(page, 2).click();
        await addHint(page).click();
        await hintField(page, 3).fill('가짜 새 힌트');
        await page.getByRole('button', { name: '수정 내용 저장하기', exact: true }).click();
        await expect.poll(async () => (await backendCalls('PATCH', DETAIL_PATH)).length, { timeout: 10_000 }).toBe(1);
        const body = (await backendCalls('PATCH', DETAIL_PATH))[0].body as Record<string, unknown>;
        const sent = body.hints as { id?: string | null; content: string }[];
        expect(sent).toHaveLength(2);
        expect(sent[0]).toEqual({ id: 'h3', content: H[2] });
        expect(sent[1].content).toBe('가짜 새 힌트');
        expect(sent[1].id ?? null, '새 힌트는 id 없음(또는 null)').toBeNull();
        expect((await readFakes()).hints[Q].map((h) => h.versions.at(-1))).toEqual([H[2], '가짜 새 힌트']);
    });
});

test.describe('27. 수정 화면: 누가 산 힌트(hasBuyers)', () => {
    test('삭제 버튼 없음·자물쇠 안내가 설명, 산 사람 수 없음, 비우고 저장하면 막힘', async ({ page }) => {
        await openEdit(page, { hints: hintsOf(2), othersBought: ['h1'] });
        await expect(deleteHint(page, 1)).toHaveCount(0);
        await expect(deleteHint(page, 2)).toHaveCount(1);
        await expect(text(page, BOUGHT_NOTE)).toBeVisible();
        expect(await described(hintField(page, 1))).toContain(BOUGHT_NOTE);
        const noteColor = await text(page, BOUGHT_NOTE).evaluate((el) => getComputedStyle(el).color);
        const [r, g, b] = toSrgb(noteColor);
        expect(r > g + 60 && r > b + 60, `빨강 아님 ${noteColor}`).toBe(false);
        expect(await visualText(page.getByRole('group', { name: HINT_GROUP })), '산 사람 수 없음').not.toMatch(/\d+\s*명/);
        await hintField(page, 1).fill('   ');
        await page.getByRole('button', { name: '수정 내용 저장하기', exact: true }).click();
        await expect(text(page, BOUGHT_EMPTY)).toBeVisible();
        await expect(hintField(page, 1)).toHaveAttribute('aria-invalid', 'true');
        await expect(hintField(page, 1)).toBeFocused();
        await page.waitForTimeout(500);
        expect(await backendCalls('PATCH', DETAIL_PATH)).toEqual([]);
        const nb = await rect(text(page, BOUGHT_NOTE));
        expect((await rect(text(page, BOUGHT_EMPTY))).y, '안내 아래').toBeGreaterThan(nb.y);
    });

    test('내용은 고칠 수 있다(id와 새 글)', async ({ page }) => {
        await openEdit(page, { hints: hintsOf(1), othersBought: ['h1'] });
        await hintField(page, 1).fill('가짜 고친 힌트');
        await page.getByRole('button', { name: '수정 내용 저장하기', exact: true }).click();
        await expect.poll(async () => (await backendCalls('PATCH', DETAIL_PATH)).length, { timeout: 10_000 }).toBe(1);
        expect(((await backendCalls('PATCH', DETAIL_PATH))[0].body as Record<string, unknown>).hints).toEqual([{ id: 'h1', content: '가짜 고친 힌트' }]);
    });
});

test.describe('28·29. 저장 거부와 기존 힌트', () => {
    test('저장 사이에 누가 사서 409: 백엔드 message, 입력 유지', async ({ page }) => {
        await openEdit(page, { hints: hintsOf(2) });
        await deleteHint(page, 2).click();
        await hintField(page, 1).fill('가짜 유지할 글');
        await patchFakes({ hintPurchases: { h2: { [ONTIME_MEMBER.id]: 1 } } });
        await page.getByRole('button', { name: '수정 내용 저장하기', exact: true }).click();
        await expect(page.getByText('풀이자가 구매한 힌트는 삭제할 수 없습니다.').filter({ visible: true }).first()).toBeVisible({ timeout: 10_000 });
        await expect(hintField(page, 1)).toHaveValue('가짜 유지할 글');
    });

    test('기존 문제(힌트 한 칸, 이전 뒤)는 첫 칸', async ({ page }) => {
        await openEdit(page, { hints: [fakeHint('h-old', '가짜 기존 힌트')] });
        await expect(hintFields(page)).toHaveCount(1);
        await expect(hintField(page, 1)).toHaveValue('가짜 기존 힌트');
    });
});

// ═════════════════════════════════════════════════════════════
// 코인 표시(30·31)
// ═════════════════════════════════════════════════════════════
test.describe('30. 코인 내역 새 이유 글', () => {
    test('"힌트 열람" −1, "마감 후 풀기" −2, 문제 제목 없음', async ({ page }) => {
        await resetFakes(
            fakes({
                extra: {
                    coins: true,
                    coinTransactions: [
                        { id: 't-1', amount: -1, balanceAfter: 21, reason: 'HINT_OPEN', createdAt: '2026-12-14T04:05:00.000Z' },
                        { id: 't-2', amount: -2, balanceAfter: 22, reason: 'LATE_SOLVE', createdAt: '2026-12-14T03:05:00.000Z' },
                    ],
                },
            }),
        );
        await page.setViewportSize({ width: 1280, height: 900 });
        await signIn(page);
        await page.goto('/mypage');
        const card = cardOf(page, '코인 내역');
        const rows = card.locator('li').filter({ visible: true });
        await expect(rows).toHaveCount(2, { timeout: 10_000 });
        const r1 = await visualText(rows.nth(0));
        const r2 = await visualText(rows.nth(1));
        expect(r1).toContain('힌트 열람');
        expect(r1).toMatch(/(^|\s)[−-]1(\s|$)/);
        expect(r1).not.toMatch(/힌트 \d/);
        expect(r2).toContain('마감 후 풀기');
        expect(r2).toMatch(/(^|\s)[−-]2(\s|$)/);
        expect(await card.textContent()).not.toContain(TITLE);
    });
});

test.describe('31. 응답에 잔액이 없으면 내 정보를 다시 읽는다', () => {
    test('힌트 구매 뒤 GET /users/me 한 번 더, 헤더 23', async ({ page }) => {
        await open(page, { q: quiz({ expiresIn: 2 * HOUR }), hints: hintsOf(1), extra: { lateOmitBalance: true } });
        await expectHeaderBalance(page, 24);
        const before = (await backendCalls('GET', '/users/me')).length;
        await clickUntilVisible(buyButtons(page).first(), hintDialog(page));
        await button(hintDialog(page), USE).click();
        await expect(text(page, H[0])).toBeVisible({ timeout: 10_000 });
        await expect.poll(async () => (await backendCalls('GET', '/users/me')).length).toBeGreaterThan(before);
        await expectHeaderBalance(page, 23);
    });

    test('마감 후 선택 뒤에도 같다(헤더 22)', async ({ page }) => {
        await openLate(page, { extra: { lateOmitBalance: true } });
        await button(lateDialog(page), SOLVE).click();
        await expect(heading(page, WRITE_HEADING)).toBeVisible({ timeout: 10_000 });
        await expectHeaderBalance(page, 22);
    });
});

// ═════════════════════════════════════════════════════════════
// 호환·공통(32~35)
// ═════════════════════════════════════════════════════════════
test.describe('32. 옛 백엔드(새 필드 없음)는 지금처럼', () => {
    test('공개 뒤 미제출: 모달 없이 해설·멤버 답, 꼬리표 없음', async ({ page }) => {
        await open(page, { lateHints: false, answers: [oxAnswer(ONTIME_MEMBER, true)] });
        await page.waitForLoadState('networkidle');
        await expect(lateDialog(page)).toHaveCount(0);
        await expect(text(page, SOLUTION)).toBeVisible({ timeout: 10_000 });
        await expect(page.getByText(LATE_TAG, { exact: true })).toHaveCount(0);
    });

    test('마감 전: hint 한 칸을 무료로(구매 버튼 없음)', async ({ page }) => {
        await open(page, { lateHints: false, q: quiz({ expiresIn: 2 * HOUR }), hints: hintsOf(1) });
        await page.waitForLoadState('networkidle');
        await expect(buyButtons(page)).toHaveCount(0);
        const show = page.getByRole('button', { name: /^힌트 (보기|닫기)$/ });
        if (await show.count()) await show.first().click();
        await expect(text(page, H[0])).toBeVisible();
    });

    test('수정 화면: hints 없는 상세는 hint 한 칸으로 보낸다', async ({ page }) => {
        await openEdit(page, { lateHints: false, hints: hintsOf(1) });
        await expect(hintFields(page)).toHaveCount(1);
        await expect(hintField(page, 1)).toHaveValue(H[0]);
        await hintField(page, 1).fill('가짜 옛 방식 힌트');
        await page.getByRole('button', { name: '수정 내용 저장하기', exact: true }).click();
        await expect.poll(async () => (await backendCalls('PATCH', DETAIL_PATH)).length, { timeout: 10_000 }).toBe(1);
        const body = (await backendCalls('PATCH', DETAIL_PATH))[0].body as Record<string, unknown>;
        expect(body.hint).toBe('가짜 옛 방식 힌트');
        expect(body).not.toHaveProperty('hints');
    });
});

test.describe('33. 새 BFF 경로(행렬은 auth-matrix.spec.ts)', () => {
    const cookie = { Cookie: 'refresh_token=refresh-e2e' };
    for (const url of [`/api/studies/${S}/deeps/${Q}/late-choice`, `/api/studies/${S}/deeps/${Q}/hints/h1/open`]) {
        test(`${url}: 쿠키 없이 401`, async ({ request }) => {
            await resetFakes(fakes());
            const res = await request.post(url, { data: { choice: 'SOLVE' }, timeout: 15_000 });
            expect(res.status()).toBe(401);
        });
    }

    test('선택: 본문 그대로, 409 상태·message 전달', async ({ request }) => {
        await resetFakes(fakes({ balance: 1 }));
        const res = await request.post(`/api/studies/${S}/deeps/${Q}/late-choice`, { headers: cookie, data: { choice: 'SOLVE' }, timeout: 15_000 });
        expect(res.status()).toBe(409);
        expect((await res.json()).message).toBe(LOW);
        expect((await backendCalls('POST', CHOICE_PATH))[0].body).toEqual({ choice: 'SOLVE' });
    });

    test('구매: 응답 그대로(200 hint·charged·balance)', async ({ request }) => {
        await resetFakes(fakes({ q: quiz({ expiresIn: 2 * HOUR }), hints: hintsOf(1) }));
        const res = await request.post(`/api/studies/${S}/deeps/${Q}/hints/h1/open`, { headers: cookie, timeout: 15_000 });
        expect(res.status()).toBe(200);
        const body = await res.json();
        expect(body).toMatchObject({ charged: 1, balance: 23, hint: { id: 'h1', content: H[0], purchased: true } });
    });

    test('출제 BFF는 hints를 그대로 넘긴다', async ({ request }) => {
        await resetFakes(fakes({ q: null }));
        const data = {
            title: '가짜 제목',
            description: '<p>가짜 본문</p>',
            deadline: addDays(kstDate(), 1),
            hints: ['가짜 하나', '가짜 둘'],
            solution: '<p>가짜 해설</p>',
            type: 'SUBJECTIVE',
        };
        const res = await request.post(`/api/studies/${S}/deeps`, { headers: cookie, data, timeout: 15_000 });
        expect(res.ok(), `상태 ${res.status()}`).toBe(true);
        expect(((await backendCalls('POST', `/studies/${S}/deeps`))[0].body as Record<string, unknown>).hints).toEqual(data.hints);
    });
});

test.describe('34. 320px·1024px에서 넘치지 않는다', () => {
    for (const width of [320, 1024]) {
        test(`${width}px: 마감 모달·힌트 Card(3개, 수정됨, 펼친 차이, 부족 안내)·확인 모달`, async ({ page }) => {
            await openLate(page, { balance: 1 }, width);
            await expectInside(lateDialog(page).getByRole('button'), width, '마감 모달 버튼');
            await expectInside(text(lateDialog(page), LOW), width, '부족 안내');
            expect(await pageOverflow(page)).toBeLessThanOrEqual(0);

            await open(page, {
                q: quiz({ expiresIn: 2 * HOUR }),
                hints: [fakeHint('h1', '가짜 힌트 첫째 둘째 셋째', '가짜 힌트 첫째 아주긴바뀐단어하나 셋째 끝에더한말'), ...hintsOf(3).slice(1)],
                bought: { h1: 1 },
                balance: 0,
            }, width);
            const card = await hintCard(page);
            await button(card, DIFF_OPEN).click();
            await expect(text(card, DIFF_TITLE)).toBeVisible();
            await expectInside(card.getByRole('button'), width, '힌트 Card 버튼');
            await expectInside(card, width, '힌트 Card');
            await expectInside(text(card, LOW), width, '부족 안내');
            expect(await pageOverflow(page)).toBeLessThanOrEqual(0);
        });

        test(`${width}px: 출제 화면 힌트 칸 3개·추가·삭제`, async ({ page }) => {
            await openCreate(page, {}, width);
            await addHint(page).click();
            await addHint(page).click();
            await expectInside(hintFields(page), width, '힌트 칸');
            await expectInside(page.getByRole('button', { name: /^힌트 \d 삭제$/ }), width, '삭제 버튼');
            await expectInside(addHint(page), width, '힌트 추가');
            expect(await pageOverflow(page)).toBeLessThanOrEqual(0);
        });
    }
});

test.describe('35. 새 글자·버튼의 대비 4.5:1 이상', () => {
    test('마감 모달: 본문·안내·제목 줄·부족 안내·꺼진 주 버튼 글', async ({ page }) => {
        await openLate(page, { balance: 1 });
        const d = lateDialog(page);
        await expectContrast(text(d, LATE_BODY), '본문');
        await expectContrast(text(d, VIEW_NOTE), '되돌릴 수 없음 안내');
        await expectContrast(text(d, LOW), '코인이 부족해요.');
        await expectContrast(button(d, SOLVE), '꺼진 주 버튼');
        await expectContrast(button(d, VIEW), '정답 바로 보기');
    });

    test('힌트 Card: 꺼진 버튼·부족 안내·수정됨·펼친 차이 del/ins', async ({ page }) => {
        await open(page, {
            q: quiz({ expiresIn: 2 * HOUR }),
            hints: [fakeHint('h1', '가짜 힌트 첫째 둘째', '가짜 힌트 첫째 바뀐말'), ...hintsOf(2).slice(1)],
            bought: { h1: 1 },
            balance: 0,
        });
        const card = await hintCard(page);
        await expectContrast(buyButtons(card).first(), '꺼진 1코인으로 보기');
        await expectContrast(text(card, LOW), '부족 안내');
        await expectContrast(card.getByText(MODIFIED, { exact: true }), '수정됨');
        await expectContrast(button(card, DIFF_OPEN), '바뀐 부분 보기');
        await button(card, DIFF_OPEN).click();
        await expectContrast(text(card, DIFF_TITLE), '차이 안내');
        await expectContrast(card.locator('del').first(), '삭제 글');
        await expectContrast(card.locator('ins').first(), '추가 글');
    });

    test('마감 후 풀이 중 안내·제출 완료 글·꼬리표·정답 보기 전용 안내', async ({ page }) => {
        await open(page, { choice: 'SOLVE' });
        await expectContrast(text(page, SOLVING_NOTE), '마감 후 풀이 중');
        await submitO(page);
        await expectContrast(text(page, SUBMITTED_NOTE), '제출 완료');
        await expectContrast(cardOf(page, MY_HEADING).getByText(LATE_TAG, { exact: true }), '마감 후 풀이 꼬리표');
        await open(page, { choice: 'VIEW_ANSWER', hints: hintsOf(1) });
        await expectContrast(text(page, VIEW_ONLY_NOTE), '정답 보기 전용 안내');
        await expectContrast(text(page, FREE_TITLE), '힌트 · 무료 공개');
    });

    test('출제 화면: 꺼진 힌트 추가·이유·도움말·자물쇠 안내', async ({ page }) => {
        await openEdit(page, { hints: hintsOf(3), othersBought: ['h1'] });
        await expectContrast(addHint(page), '꺼진 힌트 추가');
        await expectContrast(text(page, HINT_MAX_NOTE), '3개 이유');
        await expectContrast(text(page, HINT_HELP), '도움말');
        await expectContrast(text(page, BOUGHT_NOTE), '자물쇠 안내');
    });
});
