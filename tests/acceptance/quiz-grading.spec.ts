// 이슈 #173(개편 3차 3-3): 주관식·코드 출제자 채점(정답/오답)과 결과 표시 인수 테스트
// (구현 전에 완료 조건만 보고 씀)
//
// 근거: 이슈 #173 완료 조건 1~23, 백엔드 deeps-server#48(채점 API·공개 규칙), 3-2 인수 테스트(quiz-types.spec.ts).
// 팀장 결정(2026-12-13, 되돌릴 수 있음): 채점 취소 없음, 출제자 채점 배지 글은 "정답"/"오답"(앞말 없음), 문구는 이슈 그대로,
// 주관식·코드 답을 고치면 채점이 지워짐, 409면 문구를 보이고 제출 현황을 다시 읽음.
//
// 가짜 백엔드: answersBackend + quizTypes. 채점 요청·응답·공개 규칙은 support/quiz-shape.mjs(gradeAnswer·memberAnswerFields·
// afterAnswerEdit) 한 곳에 있다. 공개 시점은 마감 + 2초. 시간은 앱 서버·가짜 백엔드·브라우저 모두 실제 시계다(목록 18만 고정).
//
// 조건 → 테스트
//  1·2  출제자 제출 현황: 주관식·코드 항목마다 "정답"·"오답" 버튼(마감 전·뒤), 객관식·O/X에는 없음. 안 한 항목은 "채점 대기"·둘 다 안 눌림
//  3    누르면 PUT …/grade { result, answerUpdatedAt }. 배지가 바뀌고 aria-pressed="true"
//  4    다른 버튼으로 바꾸기, 눌린 버튼 다시 누르면 그대로
//  5    채점 버튼은 펼치기 버튼 밖, 눌러도 펼침(aria-expanded)이 그대로
//  6    Tab으로 가고 Enter·Space로 누른다. 이름에 닉네임
//  7    요청 중 두 버튼 누를 수 없음, 두 번 눌러도 요청 한 번
//  8    실패: 이전 결과 그대로, 항목 안 오류 문구(백엔드 message 또는 기본 문구), 401은 세션 만료 흐름
//  9    409: 문구 + 제출 현황 다시 읽기(고친 답, 채점 대기), 다시 채점하면 새 수정 시각으로
//  10   새로고침 뒤 그대로
//  11   마감 전에도 출제자 배지에 채점 결과, "자동 채점 ·" 없음
//  12·13 출제자 관리 카드 안내(마감 전·뒤)
//  14   풀이자 마감 전: 응답·화면 어디에도 결과 없음
//  15   풀이자 마감 전 주관식·코드 내 답변 카드 안내(객관식 안내와 같은 자리·모양), 마감 뒤 없음
//  16·17 풀이자 공개 뒤 내 답변·멤버 답변 배지(✓는 정답만, 앞말 없음)
//  18   문제 목록 지난 문제 행 배지·아이콘이 출제자 채점 반영
//  19   열어 둔 화면이 공개 시점을 지나면 출제자가 한 채점이 보임
//  20   브라우저는 BFF /api/…/answers/:answerId/grade로 보낸다(로그인·상태 전달은 auth-matrix.spec.ts)
//  21   백엔드에 채점 API가 없으면(404) 오류 문구만, 화면은 그대로
//  22   320px·1024px에서 제출 현황 항목이 넘치지 않음
//  23   전체 검사(npm run check)·CI로 확인(이 파일 밖)
//  #175 3-3 화면 확인 반영(이슈 #175 조건 1~5, 팀장 결정 2026-12-13·docs/figma/submissions-v2.txt). 이 파일 끝 "#175-N" 묶음
//   1   "정답" 결과 배지 ✓ 없음(위 11·16·17의 아이콘 기대를 바꿈, 목록 행 아이콘은 18 그대로)
//   2   채점 버튼: 정답 ✓·오답 ✕ 아이콘 늘, 한쪽 눌리면 다른 쪽은 중립 회색, 안 눌림은 둘 다 연한 색(지금 그대로)
//   3   "답안이 수정되었어요": 채점된 적 있는 답이 고쳐져 결과가 빈 항목, 출제자에게만(가짜 백엔드 regradeNeeded)
//   4   객관식·O/X 제출 현황 보기 중심 새 모양(support/submissions.ts). 옛 모양 기대(11 객관식)를 바꿈
//   5   전체 검사·CI(이 파일 밖)
//   #175 QA 해석
//   - 버튼 아이콘은 lucide 클래스로 본다(정답 lucide-check 계열, 오답 lucide-x 계열). 목록 테스트(18)와 같은 기준.
//   - "진한 색으로 채움": 바탕 밝기(상대 휘도) 0.3 이하이고 정답은 녹색 쪽, 오답은 빨강 쪽. 글자는 밝음(휘도 0.7 이상).
//   - "연한 색": 바탕 휘도 0.7 이상이고 정답은 녹색 쪽, 오답은 빨강 쪽(지금 그대로).
//   - "색 없는 회색(중립)": 바탕·글자 모두 녹색 쪽(g > r+4, g ≥ b)도 빨강 쪽(r > g+8, r > b+8)도 아니다. 회색 계열 토큰(slate)은 중립으로 본다.
//     읽을 수 있게 중립 버튼 글자 대비 4.5 이상도 본다.
//   - "답안이 수정되었어요"가 "채점 대기 배지 옆": 같은 항목(li) 안에서 배지와 세로로 겹치는 줄에 있다(넓은 화면 기준).
//   - 새 모양의 O/X 두 칸: 두 카드의 윗변이 같고(±2px) X 카드가 O 카드 오른쪽에 있다. 320px에서도 같다.
//   - 긴 닉네임 말줄임: 닉네임 글 요소가 카드 안에 있고, 넘치면 text-overflow: ellipsis다.
//  E    팀장 결정 12-13(docs/decisions.md): 겹친 요청(409 다시 읽기·공개 시점 다시 읽기가 그사이 한 채점을 덮지 않음),
//       409 뒤 Skeleton 없이 바꿔 넣고 문구·포커스 유지, updatedAt 없는 옛 응답은 요청 없이 기본 문구, 404는 늘 기본 문구
//
// QA가 정한 해석(팀장 확인 필요):
// - 제출 현황 항목은 닉네임 글에서 위로 처음 만나는 li다(3-2 O/X 테스트와 같음).
// - 채점 버튼은 role=button이고 접근 이름이 닉네임과 "답변"을 담고 "정답"(또는 "오답")으로 끝난다
//   (예 "김딥스 답변 정답". 끝에 "으로 채점"·"처리"가 붙어도 된다). 이름에 "펼쳐"·"접기"가 든 버튼은 펼치기 버튼으로 본다.
// - 결과 배지는 항목 안에서 글이 정확히 "정답"/"오답"/"채점 대기"인 가장 안쪽 보이는 요소 중, 글이 "정답"·"오답"뿐인 버튼(채점 버튼) 밖의 것이다.
// - "눌림 상태"는 aria-pressed다. "누를 수 없음"은 disabled 또는 aria-disabled="true"다.
// - 펼침 상태는 항목 안 [aria-expanded] 요소의 값이다(지금 펼치기 버튼).
// - 오류 문구 "그 항목 안에"는 항목(li) 글에 문구가 든 것으로 본다. 409 문구는 화면 어디든 보이면 된다.
// - 12의 "즉시 표시" 안내는 관리 카드 글에 "즉시"가 없는 것으로 본다. 12의 안내는 객관식·O/X 관리 카드에는 없다고 본다.
// - 15 "같은 자리·모양": 제출한 풀이자 화면에서 객관식 안내와 주관식·코드 안내가 둘 다 내 답변 카드 안에 있고,
//   글 요소의 색·크기·굵기와 감싼 요소의 배경·테두리 색이 같다.
// - 18: 개요는 진행 중 문제만 보이므로 지난 문제 행은 문제 탭 "지난 문제"에서 본다.
// - 21: 백엔드 404에 message가 없으면 기본 문구를 본다. Nest 기본 404("Cannot PUT …")는 기본 문구나 그 message 중 하나면 된다(팀장 질문).

import type { Locator, Page, Response } from '@playwright/test';
import { test, expect } from './support/browser';
import { BROWSER_URL } from './support/env';
import { patchFakes, readFakes, resetFakes, type FakeAnswer, type FakeState } from './support/fakes';
import { member, openStudy, sectionOf, studyFakes, signIn, tab, type FakeQuiz } from './support/study';
import { F, GRADE_MESSAGES, TYPE, gradePath, listItemFields, quizTypeRaw } from './support/quiz-shape.mjs';
import {
    NO_PICKERS,
    expectChoiceCard,
    expectCorrectMark,
    expectNotListShape,
    expectOxCard,
    expectSubmissionsHead,
    memberName,
    submissionsCard,
} from './support/submissions';

// ─── 값 ───────────────────────────────────────────────────────
const S = 'study-1';
const Q = 'deeps-1';
const QUIZ = `/study/${S}/quiz/${Q}`;

const MY_HEADING = '내 답변';
const MEMBERS_HEADING = '멤버 답변';
const SUBMISSIONS_HEADING = '제출 현황';
const MANAGE_HEADING = '출제자 관리';
const ENDED_BOX = '풀이 기간 종료';
const CLOSED = '마감된 문제';
const EDIT_ANSWER = '답변 수정하기';
const CORRECT = '정답';
const INCORRECT = '오답';
const PENDING = '채점 대기';
const BADGE_TEXTS = [CORRECT, INCORRECT, PENDING];
const AUTO_GRADED_NOTE = '미채점 답안은 시스템이 정답 기준으로 자동 채점했습니다.';
const SOLVER_AUTO_NOTE = '마감 후 정답 기준으로 자동 채점돼요.';
const CREATOR_AUTO_NOTE = '마감되면 시스템이 정답 기준으로 자동 채점해요.';
const SESSION_EXPIRED = '로그인 세션이 만료되었어요';

// #173 문구(이슈 그대로)
const GRADE_FAILED = '채점하지 못했어요. 잠시 후 다시 시도해 주세요.';
const GRADE_CONFLICT = '답변이 수정되었어요. 다시 확인한 뒤 채점해 주세요.';
const CREATOR_PUBLISH_NOTE = '채점 결과는 마감 후 풀이자에게 공개돼요.';
const ENDED_PENDING_NOTE = '채점하지 않은 답안은 채점 대기로 남아요. 마감 뒤에도 채점할 수 있어요.';
const SOLVER_GRADE_NOTE = '출제자가 채점한 결과는 마감 후 공개돼요.';

const SEC = 1000;
const MIN = 60 * SEC;
const HOUR = 60 * MIN;
const DAY = 24 * HOUR;
const KST = 9 * HOUR;
const kstDate = (ms = Date.now()) => new Date(ms + KST).toISOString().slice(0, 10);
const addDays = (iso: string, n: number) => new Date(Date.parse(`${iso}T00:00:00Z`) + n * DAY).toISOString().slice(0, 10);

const TITLE = '가짜 채점 문제: 클로저';
const CREATOR = '가짜출제자';
const ME = { id: 'user-1', nickname: 'tester' };
const A_NICK = '다른멤버가';
const B_NICK = '다른멤버나';
const A_TEXT = '가짜 채점 답 가';
const B_TEXT = '가짜 채점 답 나';
const CHOICES = ['가짜 채점 보기 하나', '가짜 채점 보기 둘', '가짜 채점 보기 셋'];

type QuizType = keyof typeof TYPE;
type Result = 'CORRECT' | 'INCORRECT' | null;

// ─── 가짜 데이터 ─────────────────────────────────────────────
interface QuizOptions {
    type?: QuizType;
    mine?: boolean;
    expiresIn?: number;
    /** 객관식 정답 번호(0부터), O/X 정답(#175) */
    correct?: number[];
    ox?: boolean;
}

function quiz({ type = 'SUBJECTIVE', mine = false, expiresIn = 2 * HOUR, correct = [1], ox = true }: QuizOptions = {}) {
    const expiredAt = Date.now() + expiresIn;
    return {
        id: Q,
        title: TITLE,
        description: '<p>가짜 채점 문제 본문</p>',
        durationSeconds: 3 * 24 * 60 * 60,
        createdAt: new Date(expiredAt - 3 * DAY).toISOString(),
        expiredAt: new Date(expiredAt).toISOString(),
        hint: '가짜 채점 힌트',
        myAnswerStatus: 'NOT_SUBMITTED',
        isCreatedByMe: mine,
        hasAnswers: false,
        creator: { nickname: mine ? ME.nickname : CREATOR, profileImageUrl: '' },
        explanation: '<p>가짜 채점 해설</p>',
        ...quizTypeRaw({ type, choices: CHOICES, correct, ox, guide: '가짜 가이드', template: 'fake()' }),
    };
}
type Quiz = ReturnType<typeof quiz>;
const expired = (o: QuizOptions = {}) => quiz({ expiresIn: -HOUR, ...o });

/** 주관식·코드 답변. result를 주면 출제자가 채점한 상태. updatedAt은 제출보다 1분 뒤(제출 시각과 다르게) */
function textAnswer(id: string, authorId: string, nickname: string, text: string, result: Result = null, minutesAgo = 30): FakeAnswer {
    const createdAt = Date.now() - minutesAgo * MIN;
    return {
        answerId: id,
        authorId,
        author: { nickname, image: '' },
        content: `<p>${text}</p>`,
        likedBy: [],
        createdAt: new Date(createdAt).toISOString(),
        updatedAt: new Date(createdAt + MIN).toISOString(),
        [F.selectedChoiceIndexes]: [],
        [F.selectedOx]: null,
        result,
        gradedBy: result ? 'AUTHOR' : null,
        gradedAt: result ? new Date(createdAt + 2 * MIN).toISOString() : null,
    };
}
const mcAnswer = (id: string, authorId: string, nickname: string, picked: number[]): FakeAnswer => ({
    answerId: id,
    authorId,
    author: { nickname, image: '' },
    content: picked.map((i) => CHOICES[i]).join('\n'),
    likedBy: [],
    createdAt: new Date(Date.now() - 30 * MIN).toISOString(),
    [F.selectedChoiceIndexes]: picked,
    [F.selectedOx]: null,
});
const oxAnswer = (id: string, authorId: string, nickname: string, ox: boolean): FakeAnswer => ({
    answerId: id,
    authorId,
    author: { nickname, image: '' },
    content: ox ? 'O' : 'X',
    likedBy: [],
    createdAt: new Date(Date.now() - 30 * MIN).toISOString(),
    [F.selectedChoiceIndexes]: [],
    [F.selectedOx]: ox,
});

function studyDetail() {
    const today = kstDate();
    return {
        id: S,
        title: '가짜 채점 스터디',
        description: '',
        rule: '',
        status: 'IN_PROGRESS',
        startDate: addDays(today, -10),
        endDate: addDays(today, 30),
        currentMemberCount: 4,
        maxMemberCount: 10,
        tags: ['fake'],
        hasPassword: false,
        hostId: 'user-2',
        isHost: false,
    };
}

interface FakeOptions {
    q?: Quiz;
    answers?: FakeAnswer[];
    extra?: Partial<FakeState>;
}

function fakes({ q = quiz(), answers = [], extra = {} }: FakeOptions = {}): Partial<FakeState> {
    const detail = studyDetail();
    const submitted = answers.some((a) => a.authorId === ME.id);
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
                member({ id: 'user-3', nickname: A_NICK, isHost: false, likes: 1 }),
                member({ id: 'user-4', nickname: B_NICK, isHost: false, likes: 2 }),
            ],
            [`/studies/${S}/deeps`]: [
                {
                    id: q.id,
                    title: q.title,
                    creator: q.creator,
                    createdAt: q.createdAt,
                    expiredAt: q.expiredAt,
                    isSubmitted: submitted,
                    isCreator: q.isCreatedByMe,
                    submittedCount: answers.length,
                    ...listItemFields((q as unknown as { type: QuizType }).type, null),
                },
            ],
            [`/studies/${S}/deeps/${q.id}`]: { ...q, hasAnswers: answers.length > 0 },
        },
        answersBackend: true,
        deepsBackend: true,
        quizTypes: true,
        answers: { [q.id]: answers },
        ...extra,
    };
}

// ─── 찾기 도우미 ───────────────────────────────────────────────
const h1 = (page: Page) => page.getByRole('heading', { level: 1, name: TITLE, exact: true });
const h2 = (page: Page, name: string) => page.getByRole('heading', { level: 2, name, exact: true }).filter({ visible: true });
const text = (scope: Page | Locator, t: string) => scope.getByText(t, { exact: true }).filter({ visible: true });

function escape(s: string) {
    return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/** 제목(h2·h3)에서 위로 올라가 처음 만나는 Card(class "card" 또는 section) */
const cardOf = (page: Page, heading: string) =>
    page
        .getByRole('heading', { name: heading, exact: true })
        .filter({ visible: true })
        .first()
        .locator(`xpath=ancestor::*[self::section or contains(concat(' ', normalize-space(@class), ' '), ' card ')][1]`);

/** 제출 현황 항목: 닉네임 글에서 위로 처음 만나는 li */
const submissionItem = (page: Page, nickname: string) =>
    cardOf(page, SUBMISSIONS_HEADING).getByText(nickname, { exact: true }).first().locator('xpath=ancestor::li[1]');

/** 멤버 답변 항목: 닉네임 글에서 위로 올라가 답 글이 처음 함께 들어오는 조상 */
const memberItem = (page: Page, nickname: string, contentText: string) =>
    cardOf(page, MEMBERS_HEADING)
        .getByText(nickname, { exact: true })
        .first()
        .locator(`xpath=ancestor::*[contains(normalize-space(.), "${contentText}")][1]`);

/** 내 답변 카드 머리 줄(h2 "내 답변"의 부모) */
const myHeaderRow = (page: Page) => h2(page, MY_HEADING).first().locator('xpath=..');

/** 채점 버튼(해석: 이름에 닉네임·"답변", 끝이 정답/오답) */
const gradeName = (nickname: string, which: string) =>
    new RegExp(`^(?!.*(펼쳐|접기)).*${escape(nickname)}.*답변.*${which}(\\s*(으로 채점|처리))?\\s*$`);
const gradeButton = (scope: Page | Locator, nickname: string, which: typeof CORRECT | typeof INCORRECT) =>
    scope.getByRole('button', { name: gradeName(nickname, which) });
const anyGradeButtons = (scope: Page | Locator) =>
    scope.getByRole('button', { name: /답변.*(정답|오답)(\s*(으로 채점|처리))?\s*$/ });

/** 항목 안 결과 배지 글(채점 버튼 밖, 가장 안쪽 보이는 요소) */
const badgesIn = (scope: Locator) =>
    scope.first().evaluate((root, names) => {
        const visible = (el: Element) => {
            for (let e: Element | null = el; e; e = e.parentElement) {
                const st = getComputedStyle(e);
                if (st.display === 'none' || st.visibility === 'hidden') return false;
                const r = e.getBoundingClientRect();
                if (st.overflow === 'hidden' && r.width <= 1 && r.height <= 1) return false;
                if (e === root) break;
            }
            return true;
        };
        const norm = (el: Element) => (el.textContent ?? '').replace(/\s+/g, ' ').trim();
        const out: string[] = [];
        for (const el of root.querySelectorAll('*')) {
            const t = norm(el);
            if (!names.includes(t)) continue;
            if ([...el.children].some((c) => norm(c) === t)) continue;
            const btn = el.closest('button');
            if (btn && root.contains(btn) && ['정답', '오답'].includes(norm(btn))) continue;
            if (!visible(el)) continue;
            out.push(t);
        }
        return out;
    }, BADGE_TEXTS);

/** 글이 정확히 pattern인 요소들 안에 svg가 있는지(요소마다, 채점 버튼 제외) */
const badgeIcons = (scope: Locator, label: string) =>
    scope.first().evaluate((root, t) => {
        const norm = (el: Element) => (el.textContent ?? '').replace(/\s+/g, ' ').trim();
        return [...root.querySelectorAll('*')]
            .filter((el) => norm(el) === t && !(el.closest('button') && ['정답', '오답'].includes(norm(el.closest('button') as Element))))
            .map((el) => el.querySelector('svg') !== null);
    }, label);

const visibleText = (locator: Locator) =>
    locator.first().evaluate((el) => (el as HTMLElement).innerText.replace(/\s+/g, ' ').trim());

async function waitHydrated(locator: Locator) {
    await expect
        .poll(() => locator.first().evaluate((el) => Object.keys(el).some((k) => k.startsWith('__react'))), {
            message: '하이드레이션',
            timeout: 20_000,
        })
        .toBe(true);
}

async function open(page: Page, options: FakeOptions = {}) {
    await resetFakes(fakes(options));
    await signIn(page);
    await page.goto(QUIZ);
    await expect(h1(page)).toBeVisible();
    await waitHydrated(h1(page));
}

const gradeKey = (answerId: string) => `PUT ${gradePath(S, Q, answerId)}`;
const gradeCalls = async (answerId: string) =>
    (await readFakes()).calls.filter((c) => c.method === 'PUT' && c.path === gradePath(S, Q, answerId));
const listCalls = async () =>
    (await readFakes()).calls.filter((c) => c.method === 'GET' && c.path === `/studies/${S}/deeps/${Q}/answers`).length;
const storedAnswer = async (answerId: string) =>
    ((await readFakes()).answers[Q] as FakeAnswer[]).find((a) => a.answerId === answerId);
const nest = (status: number, message?: string) => ({
    status,
    body: message === undefined ? {} : { statusCode: status, message, error: 'Error' },
});

/** 항목 상태: 배지와 두 버튼 눌림 */
async function expectGraded(page: Page, nickname: string, result: Result, name = nickname) {
    const item = submissionItem(page, nickname);
    const badge = result === 'CORRECT' ? CORRECT : result === 'INCORRECT' ? INCORRECT : PENDING;
    await expect.poll(() => badgesIn(item), `${name} 배지`).toEqual([badge]);
    await expect(gradeButton(item, nickname, CORRECT), `${name} 정답 눌림`).toHaveAttribute('aria-pressed', result === 'CORRECT' ? 'true' : 'false');
    await expect(gradeButton(item, nickname, INCORRECT), `${name} 오답 눌림`).toHaveAttribute('aria-pressed', result === 'INCORRECT' ? 'true' : 'false');
    expect(await visibleText(item), `${name} 자동 채점 앞말 없음`).not.toContain('자동 채점');
}

const TYPES_TEXT = ['SUBJECTIVE', 'CODE'] as const;
const typeName = (t: QuizType) => ({ SUBJECTIVE: '주관식', CODE: '코드', MULTIPLE_CHOICE: '객관식', OX: 'O/X' })[t];

// ═════════════════════════════════════════════════════════════
// 출제자 채점(제출 현황)
// ═════════════════════════════════════════════════════════════
test.describe('1·2. 주관식·코드 항목마다 "정답"·"오답" 버튼, 안 한 항목은 "채점 대기"', () => {
    for (const type of TYPES_TEXT) {
        for (const when of ['마감 전', '마감 뒤'] as const) {
            test(`${typeName(type)} ${when}: 항목마다 버튼 둘, 채점 대기, 둘 다 안 눌림`, async ({ page }) => {
                const q = when === '마감 전' ? quiz({ type, mine: true }) : expired({ type, mine: true });
                await open(page, { q, answers: [textAnswer('a-1', 'user-3', A_NICK, A_TEXT), textAnswer('a-2', 'user-4', B_NICK, B_TEXT)] });
                for (const nick of [A_NICK, B_NICK]) {
                    const item = submissionItem(page, nick);
                    await expect(gradeButton(item, nick, CORRECT), `${nick} 정답 버튼`).toHaveCount(1);
                    await expect(gradeButton(item, nick, INCORRECT), `${nick} 오답 버튼`).toHaveCount(1);
                    await expect(gradeButton(item, nick, CORRECT)).toBeVisible();
                    await expect(gradeButton(item, nick, INCORRECT)).toBeVisible();
                    await expectGraded(page, nick, null);
                }
            });
        }
    }

    for (const type of ['MULTIPLE_CHOICE', 'OX'] as const) {
        for (const when of ['마감 전', '마감 뒤'] as const) {
            test(`${typeName(type)} ${when}: 채점 버튼 없음`, async ({ page }) => {
                const q = when === '마감 전' ? quiz({ type, mine: true }) : expired({ type, mine: true });
                const answers = type === 'OX' ? [oxAnswer('a-1', 'user-3', A_NICK, true)] : [mcAnswer('a-1', 'user-3', A_NICK, [1])];
                await open(page, { q, answers });
                const card = cardOf(page, SUBMISSIONS_HEADING);
                await expect(card.getByText(A_NICK, { exact: true }).first()).toBeVisible();
                await expect(anyGradeButtons(page)).toHaveCount(0);
                await expect(card.locator('button[aria-pressed]')).toHaveCount(0);
            });
        }
    }
});

test.describe('3·20. 누르면 BFF로 채점 요청, 성공하면 배지와 aria-pressed', () => {
    for (const type of TYPES_TEXT) {
        test(`${typeName(type)}: "정답" → PUT { result: CORRECT, answerUpdatedAt }, 배지 "정답"·정답 눌림`, async ({ page }) => {
            const a = textAnswer('a-1', 'user-3', A_NICK, A_TEXT);
            await open(page, { q: quiz({ type, mine: true }), answers: [a, textAnswer('a-2', 'user-4', B_NICK, B_TEXT)] });
            const bff: string[] = [];
            page.on('request', (r) => {
                if (r.method() === 'PUT') bff.push(new URL(r.url()).pathname);
            });
            const item = submissionItem(page, A_NICK);
            await waitHydrated(gradeButton(item, A_NICK, CORRECT));
            await gradeButton(item, A_NICK, CORRECT).click();
            await expectGraded(page, A_NICK, 'CORRECT');
            await expectGraded(page, B_NICK, null, '다른 항목은 그대로');

            const calls = await gradeCalls('a-1');
            expect(calls, '채점 요청 한 번').toHaveLength(1);
            const body = calls[0].body as Record<string, unknown>;
            expect(Object.keys(body).sort(), '본문 키').toEqual(['answerUpdatedAt', 'result']);
            expect(body.result).toBe('CORRECT');
            expect(Date.parse(String(body.answerUpdatedAt)), 'answerUpdatedAt = 목록의 updatedAt(제출 시각 아님)').toBe(Date.parse(String(a.updatedAt)));
            // 조건 20: 브라우저는 BFF 경로로 보낸다
            expect(bff, 'BFF 채점 경로').toEqual([`/api/studies/${S}/deeps/${Q}/answers/a-1/grade`]);
            expect((await storedAnswer('a-1'))?.result).toBe('CORRECT');
        });
    }

    test('"오답" → result INCORRECT, 배지 "오답"(✕ 없음)·오답 눌림', async ({ page }) => {
        await open(page, { q: quiz({ mine: true }), answers: [textAnswer('a-1', 'user-3', A_NICK, A_TEXT)] });
        const item = submissionItem(page, A_NICK);
        await waitHydrated(gradeButton(item, A_NICK, INCORRECT));
        await gradeButton(item, A_NICK, INCORRECT).click();
        await expectGraded(page, A_NICK, 'INCORRECT');
        expect((await gradeCalls('a-1'))[0].body).toMatchObject({ result: 'INCORRECT' });
        const icons = await badgeIcons(item, INCORRECT);
        expect(icons.length, '오답 배지').toBeGreaterThan(0);
        expect(icons, '오답 배지 ✕ 없음(3-2 E)').not.toContain(true);
    });
});

test.describe('4. 다른 버튼으로 바꾸기, 눌린 버튼 다시 누르면 그대로(채점 취소 없음)', () => {
    test('정답으로 채점된 항목: "정답" 다시 → 그대로, "오답" → 오답으로 바뀜', async ({ page }) => {
        const a = textAnswer('a-1', 'user-3', A_NICK, A_TEXT, 'CORRECT');
        await open(page, { q: quiz({ mine: true }), answers: [a] });
        const item = submissionItem(page, A_NICK);
        await expectGraded(page, A_NICK, 'CORRECT');
        await waitHydrated(gradeButton(item, A_NICK, CORRECT));
        await gradeButton(item, A_NICK, CORRECT).click();
        await page.waitForTimeout(1_000);
        await expectGraded(page, A_NICK, 'CORRECT', '다시 눌러도');
        const kept = await storedAnswer('a-1');
        expect(kept?.result, '저장된 결과 그대로').toBe('CORRECT');
        expect(kept?.gradedAt, '채점 시각 그대로').toBe(a.gradedAt);

        await gradeButton(item, A_NICK, INCORRECT).click();
        await expectGraded(page, A_NICK, 'INCORRECT', '바꾼 뒤');
        expect((await storedAnswer('a-1'))?.result).toBe('INCORRECT');
        await gradeButton(item, A_NICK, CORRECT).click();
        await expectGraded(page, A_NICK, 'CORRECT', '다시 바꾼 뒤');
    });
});

test.describe('5. 채점 버튼은 펼치기 버튼 밖, 눌러도 펼침 상태 그대로', () => {
    for (const type of TYPES_TEXT) {
        test(`${typeName(type)}: 접힌 채 채점 → 접힘 그대로, 펼친 채 채점 → 펼침 그대로`, async ({ page }) => {
            await open(page, { q: quiz({ type, mine: true }), answers: [textAnswer('a-1', 'user-3', A_NICK, A_TEXT)] });
            const item = submissionItem(page, A_NICK);
            const toggle = item.locator('[aria-expanded]').first();
            await expect(toggle, '펼치기(aria-expanded)').toHaveCount(1);
            const ok = gradeButton(item, A_NICK, CORRECT);
            const no = gradeButton(item, A_NICK, INCORRECT);
            await waitHydrated(ok);
            for (const b of [ok, no]) {
                expect(await b.evaluate((el) => el.parentElement?.closest('button, [role="button"]') === null), '채점 버튼이 다른 버튼 안에 없음').toBe(true);
            }
            const before = await toggle.getAttribute('aria-expanded');
            await ok.click();
            await expectGraded(page, A_NICK, 'CORRECT');
            await expect(toggle, '채점 뒤 펼침 그대로').toHaveAttribute('aria-expanded', before ?? 'false');

            await toggle.click();
            const opened = before === 'true' ? 'false' : 'true';
            await expect(toggle).toHaveAttribute('aria-expanded', opened);
            await no.click();
            await expectGraded(page, A_NICK, 'INCORRECT');
            await expect(toggle, '바꾼 뒤에도 펼침 그대로').toHaveAttribute('aria-expanded', opened);
        });
    }
});

test.describe('6. 키보드와 버튼 이름', () => {
    test('Tab으로 "정답"에 가서 Enter, Tab으로 "오답"에 가서 Space', async ({ page }) => {
        await open(page, { q: quiz({ mine: true }), answers: [textAnswer('a-1', 'user-3', A_NICK, A_TEXT)] });
        const item = submissionItem(page, A_NICK);
        const ok = gradeButton(item, A_NICK, CORRECT);
        const no = gradeButton(item, A_NICK, INCORRECT);
        await waitHydrated(ok);
        await expect(ok, '이름에 닉네임').toHaveAccessibleName(gradeName(A_NICK, CORRECT));
        await expect(no, '이름에 닉네임').toHaveAccessibleName(gradeName(A_NICK, INCORRECT));

        // 항목의 펼치기 버튼(또는 첫 초점 요소)에서 Tab으로 간다
        await item.locator('button, [href], [tabindex]:not([tabindex="-1"])').first().focus();
        const tabTo = async (target: Locator, name: string) => {
            for (let i = 0; i < 6; i++) {
                if (await target.evaluate((el) => el === document.activeElement)) return;
                await page.keyboard.press('Tab');
            }
            await expect(target, `${name}에 Tab으로 감`).toBeFocused();
        };
        await tabTo(ok, '정답');
        await page.keyboard.press('Enter');
        await expectGraded(page, A_NICK, 'CORRECT', 'Enter');
        await tabTo(no, '오답');
        await page.keyboard.press('Space');
        await expectGraded(page, A_NICK, 'INCORRECT', 'Space');
        expect((await gradeCalls('a-1')).map((c) => (c.body as { result: string }).result)).toEqual(['CORRECT', 'INCORRECT']);
    });
});

test.describe('7. 요청 중에는 두 버튼을 누를 수 없고 요청은 한 번', () => {
    test('응답이 늦을 때: 두 버튼 누를 수 없음, 두 번 눌러도·다른 버튼을 눌러도 요청 한 번', async ({ page }) => {
        await open(page, {
            q: quiz({ mine: true }),
            answers: [textAnswer('a-1', 'user-3', A_NICK, A_TEXT)],
            extra: { delays: { [gradeKey('a-1')]: 2_000 } },
        });
        const item = submissionItem(page, A_NICK);
        const ok = gradeButton(item, A_NICK, CORRECT);
        const no = gradeButton(item, A_NICK, INCORRECT);
        await waitHydrated(ok);
        await ok.dblclick();
        await expect(ok, '요청 중 정답').toBeDisabled();
        await expect(no, '요청 중 오답').toBeDisabled();
        await no.click({ force: true, timeout: 1_000 }).catch(() => {});
        await expectGraded(page, A_NICK, 'CORRECT');
        await expect(ok).toBeEnabled();
        await expect(no).toBeEnabled();
        await page.waitForTimeout(500);
        expect(await gradeCalls('a-1'), '요청 한 번').toHaveLength(1);
    });
});

test.describe('8. 실패하면 이전 결과 그대로, 항목 안 오류 문구', () => {
    const cases: [string, { status: number; body: object }, string][] = [
        ['백엔드 message가 있으면 그 글', nest(403, GRADE_MESSAGES.notCreator), GRADE_MESSAGES.notCreator],
        ['message가 없으면 기본 문구(500)', nest(500), GRADE_FAILED],
    ];
    for (const [name, error, shown] of cases) {
        test(name, async ({ page }) => {
            await open(page, { q: quiz({ mine: true }), answers: [textAnswer('a-1', 'user-3', A_NICK, A_TEXT, 'CORRECT'), textAnswer('a-2', 'user-4', B_NICK, B_TEXT)] });
            const item = submissionItem(page, A_NICK);
            await waitHydrated(gradeButton(item, A_NICK, INCORRECT));
            await patchFakes({ errors: { [gradeKey('a-1')]: error } });
            await gradeButton(item, A_NICK, INCORRECT).click();
            await expect(item, '항목 안 오류 문구').toContainText(shown);
            await expectGraded(page, A_NICK, 'CORRECT', '이전 결과 그대로');
            expect(await visibleText(submissionItem(page, B_NICK)), '다른 항목에는 문구 없음').not.toContain(shown);
            await expect(gradeButton(item, A_NICK, INCORRECT), '다시 누를 수 있음').toBeEnabled();
            expect((await storedAnswer('a-1'))?.result).toBe('CORRECT');
        });
    }

    test('채점 안 한 항목이 실패하면 "채점 대기"·둘 다 안 눌림 그대로', async ({ page }) => {
        await open(page, { q: quiz({ mine: true }), answers: [textAnswer('a-1', 'user-3', A_NICK, A_TEXT)] });
        const item = submissionItem(page, A_NICK);
        await waitHydrated(gradeButton(item, A_NICK, CORRECT));
        await patchFakes({ errors: { [gradeKey('a-1')]: nest(500) } });
        await gradeButton(item, A_NICK, CORRECT).click();
        await expect(item).toContainText(GRADE_FAILED);
        await expectGraded(page, A_NICK, null);
    });

    test('401(세션 끝)이면 지금의 세션 만료 흐름', async ({ page }) => {
        await open(page, { q: quiz({ mine: true }), answers: [textAnswer('a-1', 'user-3', A_NICK, A_TEXT)] });
        const item = submissionItem(page, A_NICK);
        await waitHydrated(gradeButton(item, A_NICK, CORRECT));
        await patchFakes({ redis: { 'token:refresh-e2e': null }, accessTokens: [], refreshTokens: {}, rejectStatus: 401 });
        await gradeButton(item, A_NICK, CORRECT).click();
        await expect(page.getByText(SESSION_EXPIRED).filter({ visible: true }).first()).toBeVisible();
    });
});

test.describe('9. 그사이 답이 고쳐져 409면 문구와 제출 현황 다시 읽기', () => {
    test('409 → 문구, 고친 답·"채점 대기"로 다시 읽음, 다시 누르면 새 수정 시각으로 채점', async ({ page }) => {
        const a = textAnswer('a-1', 'user-3', A_NICK, A_TEXT, 'CORRECT');
        await open(page, { q: quiz({ mine: true }), answers: [a] });
        const item = submissionItem(page, A_NICK);
        await expectGraded(page, A_NICK, 'CORRECT');
        await waitHydrated(gradeButton(item, A_NICK, INCORRECT));

        // 풀이자가 답을 고쳤다(가짜 백엔드 규칙대로 채점이 지워지고 수정 시각이 바뀜)
        const editedAt = new Date().toISOString();
        await patchFakes({
            answers: { [Q]: [{ ...a, content: '<p>가짜 고친 답</p>', updatedAt: editedAt, result: null, gradedBy: null, gradedAt: null }] },
        });
        const listBefore = await listCalls();
        await gradeButton(item, A_NICK, INCORRECT).click();
        await expect(page.getByText(GRADE_CONFLICT).filter({ visible: true }).first(), '409 문구').toBeVisible();
        await expect.poll(listCalls, '제출 현황 다시 읽기').toBeGreaterThan(listBefore);
        await expect(submissionItem(page, A_NICK), '고친 답').toContainText('가짜 고친 답');
        await expectGraded(page, A_NICK, null, '다시 읽은 뒤 채점 대기');

        await gradeButton(submissionItem(page, A_NICK), A_NICK, CORRECT).click();
        await expectGraded(page, A_NICK, 'CORRECT', '다시 채점');
        const calls = await gradeCalls('a-1');
        expect(calls).toHaveLength(2);
        expect(calls[0].body).toMatchObject({ result: 'INCORRECT' });
        expect(Date.parse(String((calls[1].body as Record<string, unknown>).answerUpdatedAt)), '새 수정 시각').toBe(Date.parse(editedAt));
    });
});

test.describe('10. 다시 열거나 새로고침해도 그대로', () => {
    test('채점 → 새로고침 → 같은 배지·눌림, 다른 항목은 채점 대기', async ({ page }) => {
        await open(page, { q: quiz({ mine: true }), answers: [textAnswer('a-1', 'user-3', A_NICK, A_TEXT), textAnswer('a-2', 'user-4', B_NICK, B_TEXT)] });
        const item = submissionItem(page, A_NICK);
        await waitHydrated(gradeButton(item, A_NICK, INCORRECT));
        await gradeButton(item, A_NICK, INCORRECT).click();
        await expectGraded(page, A_NICK, 'INCORRECT');
        await page.reload();
        await expect(h1(page)).toBeVisible();
        await expectGraded(page, A_NICK, 'INCORRECT', '새로고침 뒤');
        await expectGraded(page, B_NICK, null, '새로고침 뒤 다른 항목');
        await page.goto(`/study/${S}`);
        await page.goto(QUIZ);
        await expectGraded(page, A_NICK, 'INCORRECT', '다시 연 뒤');
    });
});

test.describe('11. 출제자 배지는 마감 전에도 채점 결과, "자동 채점 ·" 없음', () => {
    for (const when of ['마감 전', '마감 뒤'] as const) {
        test(`${when}: 정답·오답·채점 대기가 저장된 대로`, async ({ page }) => {
            const q = when === '마감 전' ? quiz({ type: 'CODE', mine: true }) : expired({ type: 'CODE', mine: true });
            await open(page, {
                q,
                answers: [
                    textAnswer('a-1', 'user-3', A_NICK, A_TEXT, 'CORRECT'),
                    textAnswer('a-2', 'user-4', B_NICK, B_TEXT, 'INCORRECT'),
                    textAnswer('a-3', 'user-5', '다른멤버다', '가짜 채점 답 다'),
                ],
            });
            await expectGraded(page, A_NICK, 'CORRECT');
            await expectGraded(page, B_NICK, 'INCORRECT');
            await expectGraded(page, '다른멤버다', null);
            expect(await visibleText(cardOf(page, SUBMISSIONS_HEADING))).not.toContain('자동 채점');
            const icons = await badgeIcons(submissionItem(page, A_NICK), CORRECT);
            expect(icons.length, '정답 배지').toBeGreaterThan(0);
            expect(icons, '정답 배지 ✓ 없음(#175 조건 1)').not.toContain(true);
        });
    }

    test('객관식 마감 뒤는 보기 중심 새 모양의 정답 표시(#175 조건 4, 옛 [자동 채점 · 정답] 대신)', async ({ page }) => {
        await open(page, { q: expired({ type: 'MULTIPLE_CHOICE', mine: true }), answers: [mcAnswer('a-1', 'user-3', A_NICK, [1])] });
        const card = submissionsCard(page);
        await expectCorrectMark(await expectChoiceCard(card, CHOICES[1], [A_NICK]), '정답 보기', true);
        await expectNotListShape(card);
    });
});

// ═════════════════════════════════════════════════════════════
// 출제자 관리 안내
// ═════════════════════════════════════════════════════════════
test.describe('12·13. 출제자 관리 카드 안내', () => {
    for (const type of TYPES_TEXT) {
        test(`${typeName(type)} 마감 전: "${CREATOR_PUBLISH_NOTE}", 즉시 표시 안내 없음`, async ({ page }) => {
            await open(page, { q: quiz({ type, mine: true }), answers: [textAnswer('a-1', 'user-3', A_NICK, A_TEXT)] });
            const manage = cardOf(page, MANAGE_HEADING);
            await expect(text(manage, CREATOR_PUBLISH_NOTE)).toHaveCount(1);
            const all = await visibleText(manage);
            expect(all, '"즉시" 안내 없음').not.toContain('즉시');
            expect(all, '마감 뒤 안내는 아직 없음').not.toContain(ENDED_PENDING_NOTE);
            expect(all, '자동 채점 안내 없음').not.toContain('자동 채점');
        });

        test(`${typeName(type)} 마감 뒤: "풀이 기간 종료"에 "${ENDED_PENDING_NOTE}"`, async ({ page }) => {
            await open(page, { q: expired({ type, mine: true }), answers: [textAnswer('a-1', 'user-3', A_NICK, A_TEXT)] });
            const manage = cardOf(page, MANAGE_HEADING);
            await expect(text(manage, ENDED_BOX)).toHaveCount(1);
            const ended = manage
                .getByText(ENDED_BOX, { exact: true })
                .first()
                .locator(`xpath=ancestor::*[contains(normalize-space(.), "채점 대기로 남아요")][1]`);
            await expect(ended, '종료 상자 안 안내').toHaveCount(1);
            expect(await visibleText(ended), '종료 상자 안 안내').toContain(ENDED_PENDING_NOTE);
            const all = await visibleText(manage);
            expect(all, '마감 전 안내 없음').not.toContain(CREATOR_PUBLISH_NOTE);
            expect(all, '자동 채점 안내 없음').not.toContain(AUTO_GRADED_NOTE);
        });
    }

    for (const type of ['MULTIPLE_CHOICE', 'OX'] as const) {
        test(`${typeName(type)}: 3-2 안내 그대로, 주관식·코드 안내 없음`, async ({ page }) => {
            await open(page, { q: quiz({ type, mine: true }) });
            const before = await visibleText(cardOf(page, MANAGE_HEADING));
            expect(before).toContain(CREATOR_AUTO_NOTE);
            expect(before).not.toContain(CREATOR_PUBLISH_NOTE);
            await open(page, { q: expired({ type, mine: true }) });
            const after = await visibleText(cardOf(page, MANAGE_HEADING));
            expect(after).toContain(AUTO_GRADED_NOTE);
            expect(after).not.toContain(ENDED_PENDING_NOTE);
        });
    }
});

// ═════════════════════════════════════════════════════════════
// 풀이자
// ═════════════════════════════════════════════════════════════
const LEAKS: [string, RegExp][] = [
    ['결과 값', /(myResult|[^A-Za-z]result)\\*"\s*:\s*\\*"/],
    ['결과 글', /\b(CORRECT|INCORRECT|PENDING)\b/],
    ['채점자', /gradedBy\\*"\s*:\s*\\*"/],
    ['채점 시각', /gradedAt\\*"\s*:\s*\\*"/],
];

function collectAppResponses(page: Page) {
    const bodies: Promise<{ url: string; body: string }>[] = [];
    page.on('response', (r: Response) => {
        const u = new URL(r.url());
        if (u.origin !== BROWSER_URL) return;
        const type = r.headers()['content-type'] ?? '';
        if (!/json|html|x-component|text\/plain/.test(type)) return;
        bodies.push(
            r
                .text()
                .then((body) => ({ url: `${r.request().method()} ${u.pathname}${u.search}`, body }))
                .catch(() => ({ url: u.pathname, body: '' })),
        );
    });
    return async () => Promise.all(bodies);
}

/** script·style을 뺀 문서 글(숨긴 글 포함)과 aria-label */
const domText = (page: Page) =>
    page.evaluate(() => {
        const out: string[] = [];
        const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
        for (let n = walker.nextNode(); n; n = walker.nextNode()) {
            if (n.parentElement?.closest('script,style,template,noscript')) continue;
            out.push(n.textContent ?? '');
        }
        for (const el of document.body.querySelectorAll('[aria-label]')) out.push(el.getAttribute('aria-label') ?? '');
        return out.join(' ').replace(/\s+/g, ' ');
    });

test.describe('14. 마감 전 풀이자에게는 출제자 채점 결과가 어디에도 없다', () => {
    for (const type of TYPES_TEXT) {
        test(`${typeName(type)}: 정답으로 채점된 내 답 — 열기·새로 열기·수정 화면, 응답·화면에 결과 없음`, async ({ page }) => {
            const read = collectAppResponses(page);
            await open(page, {
                q: quiz({ type }),
                answers: [textAnswer('a-me', ME.id, ME.nickname, '가짜 내 답', 'CORRECT'), textAnswer('a-1', 'user-3', A_NICK, A_TEXT, 'INCORRECT')],
            });
            await expect(h2(page, MY_HEADING)).toBeVisible();
            await page.reload();
            await expect(h2(page, MY_HEADING)).toBeVisible();
            await waitHydrated(h1(page));
            await page.getByRole('button', { name: EDIT_ANSWER, exact: true }).click();
            await page.waitForTimeout(1_000);
            await page.goto(`/study/${S}?tab=${encodeURIComponent('문제')}`);
            await expect(page.getByText(TITLE).first()).toBeVisible();
            await page.waitForTimeout(1_000);

            const got = await read();
            expect(got.length, '응답을 모음').toBeGreaterThan(0);
            for (const { url, body } of got) for (const [name, re] of LEAKS) expect(body, `${url}에 ${name}`).not.toMatch(re);
            const dom = await domText(page);
            expect(dom, '목록 화면에 결과 배지 글').not.toMatch(/(^|[\s·[(])(정답|오답|채점 대기)($|[\s·\])])/);
        });

        test(`${typeName(type)}: 내 답변 카드 머리에 배지 없음(3-2 마감 전 모양)`, async ({ page }) => {
            await open(page, { q: quiz({ type }), answers: [textAnswer('a-me', ME.id, ME.nickname, '가짜 내 답', 'INCORRECT')] });
            await expect(h2(page, MY_HEADING)).toBeVisible();
            expect(await badgesIn(myHeaderRow(page))).toEqual([]);
            const dom = (await domText(page)).replaceAll(SOLVER_GRADE_NOTE, '');
            expect(dom, '화면에 결과 배지 글').not.toMatch(/(^|[\s·[(])(정답|오답|채점 대기)($|[\s·\])])/);
        });
    }
});

/** 안내 글 요소와 감싼 요소의 모양 */
const noteLook = (note: Locator) =>
    note.first().evaluate((el) => {
        const st = getComputedStyle(el);
        const p = el.parentElement ? getComputedStyle(el.parentElement) : st;
        return { color: st.color, fontSize: st.fontSize, fontWeight: st.fontWeight, bg: p.backgroundColor, border: p.borderTopColor };
    });

test.describe('15. 마감 전 주관식·코드 내 답변 카드 안내', () => {
    for (const type of TYPES_TEXT) {
        test(`${typeName(type)}: 제출한 풀이자 내 답변 카드에 "${SOLVER_GRADE_NOTE}"(객관식 안내와 같은 자리·모양)`, async ({ page }) => {
            await open(page, { q: quiz({ type: 'MULTIPLE_CHOICE' }), answers: [mcAnswer('a-me', ME.id, ME.nickname, [1])] });
            const mcNote = text(cardOf(page, MY_HEADING), SOLVER_AUTO_NOTE);
            await expect(mcNote, '객관식 안내가 내 답변 카드 안(기준)').toHaveCount(1);
            const want = await noteLook(mcNote);

            await open(page, { q: quiz({ type }), answers: [textAnswer('a-me', ME.id, ME.nickname, '가짜 내 답')] });
            const note = text(cardOf(page, MY_HEADING), SOLVER_GRADE_NOTE);
            await expect(note, '내 답변 카드 안').toHaveCount(1);
            expect(await noteLook(note), '객관식 안내와 같은 모양').toEqual(want);
            await expect(text(page, SOLVER_AUTO_NOTE), '자동 채점 안내는 없음').toHaveCount(0);
        });

        test(`${typeName(type)} 마감 뒤: 안내 없음`, async ({ page }) => {
            await open(page, { q: expired({ type }), answers: [textAnswer('a-me', ME.id, ME.nickname, '가짜 내 답', 'CORRECT', 90)] });
            await expect(h2(page, MY_HEADING)).toBeVisible();
            await expect(page.getByText(SOLVER_GRADE_NOTE)).toHaveCount(0);
        });
    }

    test('출제자 화면에는 풀이자 안내 없음', async ({ page }) => {
        await open(page, { q: quiz({ mine: true }), answers: [textAnswer('a-1', 'user-3', A_NICK, A_TEXT)] });
        await expect(cardOf(page, MANAGE_HEADING)).toBeVisible();
        await expect(page.getByText(SOLVER_GRADE_NOTE)).toHaveCount(0);
    });
});

test.describe('16·17. 공개 뒤 풀이자 내 답변·멤버 답변 배지', () => {
    const cases: [Result, string, boolean][] = [
        ['CORRECT', CORRECT, false], // #175 조건 1: 정답 배지 ✓ 없음
        ['INCORRECT', INCORRECT, false],
        [null, PENDING, false],
    ];
    for (const type of TYPES_TEXT) {
        for (const [result, badge, icon] of cases) {
            test(`${typeName(type)} 내 답 ${badge}: 내 답변 머리 "${badge}"(아이콘 ${icon ? '✓' : '없음'})`, async ({ page }) => {
                await open(page, { q: expired({ type }), answers: [textAnswer('a-me', ME.id, ME.nickname, '가짜 내 답', result, 90)] });
                const row = myHeaderRow(page);
                await expect.poll(() => badgesIn(row)).toEqual([badge]);
                const icons = await badgeIcons(row, badge);
                expect(icons.length).toBeGreaterThan(0);
                if (icon) expect(icons, '정답 ✓').toContain(true);
                else expect(icons, `${badge} 아이콘 없음`).not.toContain(true);
            });
        }

        test(`${typeName(type)} 멤버 답변: 항목마다 정답·오답·채점 대기, "자동 채점" 없음`, async ({ page }) => {
            await open(page, {
                q: expired({ type }),
                answers: [
                    textAnswer('a-me', ME.id, ME.nickname, '가짜 내 답', 'INCORRECT', 90),
                    textAnswer('a-1', 'user-3', A_NICK, A_TEXT, 'CORRECT', 80),
                    textAnswer('a-2', 'user-4', B_NICK, B_TEXT, 'INCORRECT', 70),
                    textAnswer('a-3', 'user-5', '다른멤버다', '가짜 채점 답 다', null, 60),
                ],
            });
            await expect.poll(() => badgesIn(memberItem(page, A_NICK, A_TEXT))).toEqual([CORRECT]);
            expect(await badgesIn(memberItem(page, B_NICK, B_TEXT))).toEqual([INCORRECT]);
            expect(await badgesIn(memberItem(page, '다른멤버다', '가짜 채점 답 다'))).toEqual([PENDING]);
            expect(await badgeIcons(memberItem(page, A_NICK, A_TEXT), CORRECT), '정답 ✓ 없음(#175 조건 1)').not.toContain(true);
            expect(await badgeIcons(memberItem(page, B_NICK, B_TEXT), INCORRECT), '오답 ✕ 없음').not.toContain(true);
            expect(await visibleText(cardOf(page, MEMBERS_HEADING))).not.toContain('자동 채점');
            await expect(anyGradeButtons(page), '풀이자에게 채점 버튼 없음').toHaveCount(0);
        });
    }
});

// ─── 18 목록 ─────────────────────────────────────────────────
interface ListQuiz extends FakeQuiz {
    type: QuizType;
    myResult: 'CORRECT' | 'INCORRECT' | 'PENDING' | null;
}
const L = {
    subCorrect: { id: 'g-1', title: '가짜 목록 주관식 맞음', creator: '출제자가', expiredAt: '2030-03-12T09:00:00.000Z', isSubmitted: true, isCreator: false, type: 'SUBJECTIVE', myResult: 'CORRECT' },
    codeWrong: { id: 'g-2', title: '가짜 목록 코드 틀림', creator: '출제자나', expiredAt: '2030-03-11T09:00:00.000Z', isSubmitted: true, isCreator: false, type: 'CODE', myResult: 'INCORRECT' },
    codePending: { id: 'g-3', title: '가짜 목록 코드 대기', creator: '출제자다', expiredAt: '2030-03-10T09:00:00.000Z', isSubmitted: true, isCreator: false, type: 'CODE', myResult: 'PENDING' },
    subWrong: { id: 'g-4', title: '가짜 목록 주관식 틀림', creator: '출제자라', expiredAt: '2030-03-09T09:00:00.000Z', isSubmitted: true, isCreator: false, type: 'SUBJECTIVE', myResult: 'INCORRECT' },
    open: { id: 'g-5', title: '가짜 목록 주관식 진행', creator: '출제자마', expiredAt: '2030-03-16T09:00:00.000Z', isSubmitted: true, isCreator: false, type: 'SUBJECTIVE', myResult: null },
} satisfies Record<string, ListQuiz>;
const LIST: ListQuiz[] = Object.values(L);
const LIST_BADGES = ['미제출', '제출 완료', '내가 낸 문제', '제출함', '미풀이', '정답', '오답', '채점 대기'];

function listFakes(): Partial<FakeState> {
    const base = studyFakes({ quizzes: LIST });
    const key = `/studies/${S}/deeps`;
    const items = (base.responses?.[key] as Record<string, unknown>[]).map((item) => {
        const q = LIST.find((x) => x.id === item.id) as ListQuiz;
        return { ...item, ...listItemFields(q.type, q.myResult) };
    });
    return { ...base, responses: { ...base.responses, [key]: items } };
}

const rowOf = (scope: Locator, q: FakeQuiz) =>
    scope
        .getByText(q.title, { exact: true })
        .first()
        .locator(
            `xpath=ancestor::*[contains(normalize-space(.), "${q.creator}") and (${LIST_BADGES.map((b) => `contains(normalize-space(.), "${b}")`).join(' or ')})][1]`,
        );
const svgClasses = (row: Locator) =>
    row.first().evaluate((el) => [...el.querySelectorAll('svg')].map((s) => s.getAttribute('class') ?? ''));
const CHECK_ICON = /\blucide-(check|circle-check|check-circle|circle-check-big|check-circle-2)\b/;
const X_ICON = /\blucide-(x|circle-x|x-circle)\b/;

test.describe('18. 문제 목록 지난 문제 행이 출제자 채점을 반영', () => {
    test('문제 탭 지난 문제: 주관식·코드 정답/오답/채점 대기와 아이콘(3-2 규칙)', async ({ page }) => {
        await resetFakes(listFakes());
        await openStudy(page, `?tab=${encodeURIComponent('문제')}`);
        await expect(tab(page, '문제')).toHaveCount(1);
        const past = sectionOf(page, '지난 문제', L.subCorrect.title);
        const want: [ListQuiz, string, 'check' | 'x' | null][] = [
            [L.subCorrect, CORRECT, 'check'],
            [L.codeWrong, INCORRECT, 'x'],
            [L.codePending, PENDING, 'check'], // 3-2 규칙: 제출한 지난 문제는 확인 아이콘, 오답만 엑스
            [L.subWrong, INCORRECT, 'x'],
        ];
        for (const [q, badge, icon] of want) {
            const row = rowOf(past, q);
            await expect(row, `${q.title} 행`).toBeVisible();
            await expect(text(row, badge), `${q.title} ${badge}`).toHaveCount(1);
            for (const other of LIST_BADGES.filter((b) => b !== badge)) await expect(text(row, other), `${q.title}에 ${other} 없음`).toHaveCount(0);
            const cls = await svgClasses(row);
            expect(cls.some((c) => CHECK_ICON.test(c)), `${q.title} 확인 아이콘 ${JSON.stringify(cls)}`).toBe(icon === 'check');
            expect(cls.some((c) => X_ICON.test(c)), `${q.title} 엑스 아이콘 ${JSON.stringify(cls)}`).toBe(icon === 'x');
        }
        const ongoing = sectionOf(page, '진행 중인 문제', L.open.title);
        await expect(text(rowOf(ongoing, L.open), '제출 완료'), '진행 중은 지금 그대로').toHaveCount(1);
    });
});

test.describe('19. 열어 둔 화면이 공개 시점을 지나면 출제자가 마감 전에 한 채점이 보인다', () => {
    for (const type of TYPES_TEXT) {
        test(`${typeName(type)}: 새로고침 없이 내 답변 "정답", 멤버 답변 "오답"·"채점 대기"`, async ({ page }) => {
            test.setTimeout(60_000);
            await open(page, {
                q: quiz({ type, expiresIn: 12 * SEC }),
                answers: [
                    textAnswer('a-me', ME.id, ME.nickname, '가짜 내 답', 'CORRECT', 5),
                    textAnswer('a-1', 'user-3', A_NICK, A_TEXT, 'INCORRECT', 4),
                    textAnswer('a-2', 'user-4', B_NICK, B_TEXT, null, 3),
                ],
            });
            await expect(h2(page, MY_HEADING)).toBeVisible();
            expect(await badgesIn(myHeaderRow(page)), '마감 전 배지 없음').toEqual([]);
            await page.evaluate(() => ((window as unknown as { __qaMark: number }).__qaMark = 1));
            await expect(text(page, CLOSED)).toHaveCount(1, { timeout: 25_000 });
            await expect.poll(() => badgesIn(myHeaderRow(page)), { timeout: 10_000 }).toEqual([CORRECT]);
            await expect.poll(() => badgesIn(memberItem(page, A_NICK, A_TEXT)), { timeout: 10_000 }).toEqual([INCORRECT]);
            expect(await badgesIn(memberItem(page, B_NICK, B_TEXT))).toEqual([PENDING]);
            expect(await page.evaluate(() => (window as unknown as { __qaMark?: number }).__qaMark), '새로고침 없음').toBe(1);
        });
    }
});

// ═════════════════════════════════════════════════════════════
// 공통
// ═════════════════════════════════════════════════════════════
test.describe('21. 백엔드에 채점 API가 없으면 오류 문구만', () => {
    const cases: [string, { status: number; body: object }][] = [
        ['404 본문 없음', nest(404)],
        ['Nest 기본 404', { status: 404, body: { statusCode: 404, message: `Cannot PUT ${gradePath(S, Q, 'a-1')}`, error: 'Not Found' } }],
    ];
    for (const [name, error] of cases) {
        test(name, async ({ page }) => {
            const errors: string[] = [];
            page.on('pageerror', (e) => errors.push(e.message));
            await open(page, {
                q: quiz({ mine: true }),
                answers: [textAnswer('a-1', 'user-3', A_NICK, A_TEXT)],
                extra: { errors: { [gradeKey('a-1')]: error } },
            });
            const item = submissionItem(page, A_NICK);
            await waitHydrated(gradeButton(item, A_NICK, CORRECT));
            await gradeButton(item, A_NICK, CORRECT).click();
            if (error.body && 'message' in error.body) {
                await expect(item).toContainText(new RegExp(`${escape(GRADE_FAILED)}|Cannot PUT`));
            } else {
                await expect(item).toContainText(GRADE_FAILED);
            }
            await expectGraded(page, A_NICK, null);
            await expect(h1(page), '화면 그대로').toBeVisible();
            await expect(cardOf(page, MANAGE_HEADING)).toBeVisible();
            expect(errors, '페이지 오류 없음').toEqual([]);
        });
    }
});

test.describe('22. 좁은 화면·넓은 화면 aside에서 제출 현황 항목이 넘치지 않는다', () => {
    const LONG = '가짜긴닉네임멤버열자';
    for (const width of [320, 1024]) {
        for (const type of TYPES_TEXT) {
            test(`${width}px ${typeName(type)}: 아바타·닉네임·배지·버튼이 항목·카드 안`, async ({ page }) => {
                await page.setViewportSize({ width, height: 900 });
                await open(page, {
                    q: expired({ type, mine: true }),
                    answers: [textAnswer('a-1', 'user-3', LONG, A_TEXT, 'INCORRECT'), textAnswer('a-2', 'user-4', B_NICK, B_TEXT)],
                });
                const item = submissionItem(page, LONG);
                await expect(gradeButton(item, LONG, CORRECT)).toBeVisible();
                await expect.poll(() => badgesIn(item)).toEqual([INCORRECT]);
                expect(
                    await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth),
                    '문서 가로 넘침',
                ).toBeLessThanOrEqual(0);
                const out = await item.evaluate((li) => {
                    const card = li.closest('section, .card') ?? (li.parentElement as Element);
                    const c = card.getBoundingClientRect();
                    const l = li.getBoundingClientRect();
                    const bad: string[] = [];
                    if (l.left < c.left - 1 || l.right > c.right + 1) bad.push(`항목이 카드 밖 ${l.left}-${l.right} / ${c.left}-${c.right}`);
                    if (c.right > document.documentElement.clientWidth + 1) bad.push(`카드가 화면 밖 ${c.right}`);
                    for (const el of li.querySelectorAll('button, img, svg, span, p')) {
                        const r = el.getBoundingClientRect();
                        if (r.width === 0 || r.height === 0) continue;
                        const st = getComputedStyle(el);
                        if (st.position === 'absolute' && r.width <= 1) continue;
                        if (r.left < l.left - 1 || r.right > l.right + 1) bad.push(`${el.tagName}「${(el.textContent ?? '').trim().slice(0, 20)}」 ${r.left}-${r.right} / ${l.left}-${l.right}`);
                    }
                    if (li.scrollWidth > li.clientWidth + 1) bad.push(`항목 scrollWidth ${li.scrollWidth} > ${li.clientWidth}`);
                    return bad;
                });
                expect(out, '항목 밖으로 나간 것').toEqual([]);
                for (const which of [CORRECT, INCORRECT] as const) {
                    const b = await gradeButton(item, LONG, which).boundingBox();
                    expect(b, `${which} 버튼 위치`).not.toBeNull();
                    expect((b?.x ?? Infinity) + (b?.width ?? 0), `${which} 버튼이 화면 안`).toBeLessThanOrEqual(width);
                }
            });
        }
    }
});

// ─── E. 팀장 결정 2026-12-13(디자인 질문 3·QA 질문 2, 검증 뒤 정식 테스트로) ───
// page.route로 앱 BFF 응답을 미리 받아 두고 붙잡아 "채점 전에 계산된 목록 응답이 채점 뒤에 도착"하는 순서를 만든다.
const ANS_PATH = `/api/studies/${S}/deeps/${Q}/answers`;

test.describe('E. 팀장 결정(12-13): 겹친 요청, 409 뒤 조용한 다시 읽기, 옛 응답, 404 문구', () => {
    test('겹친 요청(409 경로): 다시 읽기 응답이 늦게 와도 그사이 한 채점이 덮이지 않는다', async ({ page }) => {
        const a = textAnswer('a-1', 'user-3', A_NICK, A_TEXT, 'CORRECT');
        let n = 0;
        let release: () => void = () => {};
        const held = new Promise<void>((r) => (release = r));
        await page.route((u) => u.pathname === ANS_PATH, async (route) => {
            n += 1;
            if (n === 1) return route.continue();
            const resp = await route.fetch(); // 지금(B 채점 전) 계산된 응답
            await held;
            await route.fulfill({ response: resp });
        });
        const b = textAnswer('a-2', 'user-4', B_NICK, B_TEXT);
        await open(page, { q: quiz({ mine: true }), answers: [a, b] });
        await expectGraded(page, A_NICK, 'CORRECT');
        await patchFakes({ answers: { [Q]: [{ ...a, content: '<p>가짜 고친 답</p>', updatedAt: new Date().toISOString(), result: null, gradedBy: null, gradedAt: null }, b] } });
        await gradeButton(submissionItem(page, A_NICK), A_NICK, INCORRECT).click();
        await expect.poll(() => n).toBe(2);
        await gradeButton(submissionItem(page, B_NICK), B_NICK, CORRECT).click();
        await expectGraded(page, B_NICK, 'CORRECT', 'B 채점 성공');
        release();
        await expect(submissionItem(page, A_NICK)).toContainText('가짜 고친 답');
        await page.waitForTimeout(800);
        await expectGraded(page, B_NICK, 'CORRECT', '늦은 옛 응답 뒤에도 B 정답');
        await expectGraded(page, A_NICK, null, 'A는 서버 값(채점 대기)');
        await page.reload();
        await expectGraded(page, B_NICK, 'CORRECT', '새로고침');
    });

    test('겹친 요청(공개 시점 경로): 출제자 공개 시점 다시 읽기가 늦게 와도 그사이 한 채점이 덮이지 않는다', async ({ page }) => {
        test.setTimeout(60_000);
        let n = 0;
        let release: () => void = () => {};
        const held = new Promise<void>((r) => (release = r));
        await page.route((u) => u.pathname === ANS_PATH, async (route) => {
            n += 1;
            if (n === 1) return route.continue();
            const resp = await route.fetch();
            await held;
            await route.fulfill({ response: resp });
        });
        await open(page, { q: quiz({ mine: true, expiresIn: 12 * SEC }), answers: [textAnswer('a-1', 'user-3', A_NICK, A_TEXT)] });
        await expect(text(page, CLOSED)).toHaveCount(1, { timeout: 25_000 });
        await expect.poll(() => n, { timeout: 15_000 }).toBe(2);
        await gradeButton(submissionItem(page, A_NICK), A_NICK, INCORRECT).click();
        await expectGraded(page, A_NICK, 'INCORRECT', '채점 성공');
        release();
        await page.waitForTimeout(1_000);
        await expectGraded(page, A_NICK, 'INCORRECT', '늦은 공개 다시 읽기 뒤에도');
    });

    test('409 뒤 Skeleton 없이 바꿔 넣고 문구·포커스 유지(키보드)', async ({ page }) => {
        const a = textAnswer('a-1', 'user-3', A_NICK, A_TEXT, 'CORRECT');
        await open(page, { q: quiz({ mine: true }), answers: [a] });
        const card = cardOf(page, SUBMISSIONS_HEADING);
        await card.evaluate((el) => {
            (window as unknown as { __busy: number }).__busy = 0;
            new MutationObserver(() => {
                if (el.querySelector('[aria-busy="true"]')) (window as unknown as { __busy: number }).__busy += 1;
            }).observe(el, { subtree: true, childList: true, attributes: true });
        });
        await patchFakes({ answers: { [Q]: [{ ...a, content: '<p>가짜 고친 답</p>', updatedAt: new Date().toISOString(), result: null, gradedBy: null, gradedAt: null }] } });
        const no = gradeButton(submissionItem(page, A_NICK), A_NICK, INCORRECT);
        await waitHydrated(no);
        await no.focus();
        await page.keyboard.press('Enter');
        await expect(submissionItem(page, A_NICK)).toContainText('가짜 고친 답');
        await expect(submissionItem(page, A_NICK)).toContainText(GRADE_CONFLICT);
        await page.waitForTimeout(500);
        await expect(no, '포커스 유지').toBeFocused();
        await expect(submissionItem(page, A_NICK).getByRole('alert')).toContainText(GRADE_CONFLICT);
        expect(await page.evaluate(() => (window as unknown as { __busy: number }).__busy), 'Skeleton 안 보임').toBe(0);
        await expect(no).toHaveAttribute('aria-describedby', /.+/);
    });

    test('updatedAt 없는 옛 응답: 요청 없이 기본 문구', async ({ page }) => {
        await page.route((u) => u.pathname === ANS_PATH, async (route) => {
            const resp = await route.fetch();
            const data = (await resp.json()) as Record<string, unknown>[];
            await route.fulfill({ response: resp, json: data.map((d) => {
                const rest = { ...d };
                delete rest.updatedAt;
                return rest;
            }) });
        });
        await open(page, { q: quiz({ mine: true }), answers: [textAnswer('a-1', 'user-3', A_NICK, A_TEXT)] });
        const ok = gradeButton(submissionItem(page, A_NICK), A_NICK, CORRECT);
        await waitHydrated(ok);
        await ok.click();
        await expect(submissionItem(page, A_NICK)).toContainText(GRADE_FAILED);
        expect(await gradeCalls('a-1'), '요청 없음').toHaveLength(0);
        await expectGraded(page, A_NICK, null);
    });

    test('404(Nest 기본 message)면 기본 문구만, 내부 경로 글 없음', async ({ page }) => {
        await open(page, {
            q: quiz({ mine: true }),
            answers: [textAnswer('a-1', 'user-3', A_NICK, A_TEXT)],
            extra: { errors: { [gradeKey('a-1')]: { status: 404, body: { statusCode: 404, message: `Cannot PUT ${gradePath(S, Q, 'a-1')}`, error: 'Not Found' } } } },
        });
        const ok = gradeButton(submissionItem(page, A_NICK), A_NICK, CORRECT);
        await waitHydrated(ok);
        await ok.click();
        await expect(submissionItem(page, A_NICK)).toContainText(GRADE_FAILED);
        expect(await visibleText(submissionItem(page, A_NICK))).not.toContain('Cannot');
    });
});

// ═════════════════════════════════════════════════════════════
// #175 3-3 화면 확인 반영
// ═════════════════════════════════════════════════════════════
/** 버튼 바탕·글자 색, 휘도, 아이콘 class */
const buttonLook = (button: Locator) =>
    button.first().evaluate((el) => {
        const rgb = (s: string) => (s.match(/[\d.]+/g) ?? []).map(Number);
        const lum = ([r, g, b]: number[]) => {
            const f = (c: number) => {
                c /= 255;
                return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
            };
            return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b);
        };
        const st = getComputedStyle(el);
        const bg = rgb(st.backgroundColor);
        const fg = rgb(st.color);
        const lb = lum(bg);
        const lf = lum(fg);
        return {
            bg,
            fg,
            bgLum: lb,
            fgLum: lf,
            ratio: (Math.max(lb, lf) + 0.05) / (Math.min(lb, lf) + 0.05),
            icons: [...el.querySelectorAll('svg')].map((v) => v.getAttribute('class') ?? ''),
        };
    });
const greenish = ([r, g, b]: number[]) => g > r + 4 && g >= b;
const reddish = ([r, g, b]: number[]) => r > g + 8 && r > b + 8;
type Look = Awaited<ReturnType<typeof buttonLook>>;

function expectIcons(look: Look, which: 'CORRECT' | 'INCORRECT', name: string) {
    const want = which === 'CORRECT' ? CHECK_ICON : X_ICON;
    const other = which === 'CORRECT' ? X_ICON : CHECK_ICON;
    expect(look.icons.some((c) => want.test(c)), `${name} 아이콘 ${JSON.stringify(look.icons)}`).toBe(true);
    expect(look.icons.some((c) => other.test(c)), `${name} 다른 아이콘 없음`).toBe(false);
}
function expectHue(look: Look, which: 'CORRECT' | 'INCORRECT', name: string, part: 'bg' | 'fg' = 'bg') {
    const c = look[part];
    if (which === 'CORRECT') expect(greenish(c), `${name} 녹색 ${JSON.stringify(c)}`).toBe(true);
    else expect(reddish(c), `${name} 빨강 ${JSON.stringify(c)}`).toBe(true);
}
function expectFilled(look: Look, which: 'CORRECT' | 'INCORRECT', name: string) {
    expectHue(look, which, `${name} 진한 바탕`);
    expect(look.bgLum, `${name} 진한 바탕 휘도`).toBeLessThanOrEqual(0.3);
    expect(look.fgLum, `${name} 밝은 글자`).toBeGreaterThanOrEqual(0.7);
}
function expectLight(look: Look, which: 'CORRECT' | 'INCORRECT', name: string) {
    expectHue(look, which, `${name} 연한 바탕`);
    expect(look.bgLum, `${name} 연한 바탕 휘도`).toBeGreaterThanOrEqual(0.7);
}
function expectNeutral(look: Look, name: string) {
    for (const part of ['bg', 'fg'] as const) {
        const c = look[part];
        expect(greenish(c) || reddish(c), `${name} ${part} 중립 회색 ${JSON.stringify(c)}`).toBe(false);
    }
    expect(look.ratio, `${name} 글자 대비`).toBeGreaterThanOrEqual(4.5);
}

test.describe('#175-2. 채점 버튼 아이콘과 눌림·중립 색', () => {
    test('안 눌림: 정답 ✓·오답 ✕, 둘 다 연한 색', async ({ page }) => {
        await open(page, { q: quiz({ mine: true }), answers: [textAnswer('a-1', 'user-3', A_NICK, A_TEXT)] });
        const item = submissionItem(page, A_NICK);
        const ok = await buttonLook(gradeButton(item, A_NICK, CORRECT));
        const no = await buttonLook(gradeButton(item, A_NICK, INCORRECT));
        expectIcons(ok, 'CORRECT', '정답');
        expectIcons(no, 'INCORRECT', '오답');
        expectLight(ok, 'CORRECT', '정답');
        expectLight(no, 'INCORRECT', '오답');
    });

    test('정답 눌림: 정답은 진한 녹색 채움, 오답은 중립 회색, 아이콘 그대로 → 오답으로 바꾸면 반대', async ({ page }) => {
        await open(page, { q: quiz({ mine: true }), answers: [textAnswer('a-1', 'user-3', A_NICK, A_TEXT, 'CORRECT')] });
        const item = submissionItem(page, A_NICK);
        await expectGraded(page, A_NICK, 'CORRECT');
        let ok = await buttonLook(gradeButton(item, A_NICK, CORRECT));
        let no = await buttonLook(gradeButton(item, A_NICK, INCORRECT));
        expectFilled(ok, 'CORRECT', '눌린 정답');
        expectNeutral(no, '안 눌린 오답');
        expectIcons(ok, 'CORRECT', '눌린 정답');
        expectIcons(no, 'INCORRECT', '중립 오답');

        await waitHydrated(gradeButton(item, A_NICK, INCORRECT));
        await gradeButton(item, A_NICK, INCORRECT).click();
        await expectGraded(page, A_NICK, 'INCORRECT');
        await page.waitForTimeout(400); // 색 전환(transition) 끝
        ok = await buttonLook(gradeButton(item, A_NICK, CORRECT));
        no = await buttonLook(gradeButton(item, A_NICK, INCORRECT));
        expectFilled(no, 'INCORRECT', '눌린 오답');
        expectNeutral(ok, '안 눌린 정답');
        expectIcons(ok, 'CORRECT', '중립 정답');
        expectIcons(no, 'INCORRECT', '눌린 오답');
    });

    test('마감 뒤 오답으로 채점된 항목도 같은 규칙', async ({ page }) => {
        await open(page, { q: expired({ type: 'CODE', mine: true }), answers: [textAnswer('a-1', 'user-3', A_NICK, A_TEXT, 'INCORRECT')] });
        const item = submissionItem(page, A_NICK);
        await expectGraded(page, A_NICK, 'INCORRECT');
        expectFilled(await buttonLook(gradeButton(item, A_NICK, INCORRECT)), 'INCORRECT', '눌린 오답');
        expectNeutral(await buttonLook(gradeButton(item, A_NICK, CORRECT)), '안 눌린 정답');
    });
});

// ─── #175-3 ───
const REGRADE_NOTE = '답안이 수정되었어요';
/** 채점된 뒤 풀이자가 고쳐 결과가 지워진 답(gradedAt은 남음, 가짜 백엔드 regradeNeeded true) */
const editedAfterGrade = (id: string, authorId: string, nickname: string, t: string, minutesAgo = 30): FakeAnswer => ({
    ...textAnswer(id, authorId, nickname, t, null, minutesAgo),
    gradedAt: new Date(Date.now() - (minutesAgo - 2) * MIN).toISOString(),
});

test.describe('#175-3. "답안이 수정되었어요"', () => {
    for (const when of ['마감 전', '마감 뒤'] as const) {
        test(`${when}: 고쳐진 항목에만 "채점 대기" 옆에, 채점한 적 없는 항목·채점된 항목에는 없음`, async ({ page }) => {
            const q = when === '마감 전' ? quiz({ mine: true }) : expired({ mine: true });
            await open(page, {
                q,
                answers: [
                    editedAfterGrade('a-1', 'user-3', A_NICK, A_TEXT),
                    textAnswer('a-2', 'user-4', B_NICK, B_TEXT),
                    textAnswer('a-3', 'user-5', '다른멤버다', '가짜 채점 답 다', 'CORRECT'),
                ],
            });
            const a = submissionItem(page, A_NICK);
            await expectGraded(page, A_NICK, null);
            const note = a.getByText(REGRADE_NOTE).filter({ visible: true });
            await expect(note, '고쳐진 항목').toHaveCount(1);
            const n = await note.first().boundingBox();
            const badge = a.getByText(PENDING, { exact: true }).filter({ visible: true }).first();
            const b = await badge.boundingBox();
            expect(n && b && n.y < b.y + b.height && n.y + n.height > b.y, '"채점 대기" 배지와 같은 줄').toBe(true);
            await expect(submissionItem(page, B_NICK).getByText(REGRADE_NOTE), '채점한 적 없음').toHaveCount(0);
            await expect(submissionItem(page, '다른멤버다').getByText(REGRADE_NOTE), '채점된 항목').toHaveCount(0);
        });
    }

    test('다시 채점하면 사라지고, 새로고침해도 없다', async ({ page }) => {
        await open(page, { q: quiz({ mine: true }), answers: [editedAfterGrade('a-1', 'user-3', A_NICK, A_TEXT)] });
        const a = submissionItem(page, A_NICK);
        await expect(a.getByText(REGRADE_NOTE).filter({ visible: true })).toHaveCount(1);
        await waitHydrated(gradeButton(a, A_NICK, INCORRECT));
        await gradeButton(a, A_NICK, INCORRECT).click();
        await expectGraded(page, A_NICK, 'INCORRECT');
        await expect(a.getByText(REGRADE_NOTE), '다시 채점 뒤').toHaveCount(0);
        await page.reload();
        await expectGraded(page, A_NICK, 'INCORRECT', '새로고침 뒤');
        await expect(submissionItem(page, A_NICK).getByText(REGRADE_NOTE)).toHaveCount(0);
    });

    test('채점 → 풀이자가 고침 → 409로 다시 읽으면 보인다', async ({ page }) => {
        const a0 = textAnswer('a-1', 'user-3', A_NICK, A_TEXT);
        await open(page, { q: quiz({ mine: true }), answers: [a0] });
        const a = submissionItem(page, A_NICK);
        await waitHydrated(gradeButton(a, A_NICK, CORRECT));
        await gradeButton(a, A_NICK, CORRECT).click();
        await expectGraded(page, A_NICK, 'CORRECT');
        await expect(a.getByText(REGRADE_NOTE)).toHaveCount(0);
        // 풀이자가 고침(가짜 백엔드 규칙: result·gradedBy 지움, gradedAt 남김)
        const graded = await storedAnswer('a-1');
        await patchFakes({
            answers: { [Q]: [{ ...graded, content: '<p>가짜 고친 답</p>', updatedAt: new Date().toISOString(), result: null, gradedBy: null }] },
        });
        await gradeButton(a, A_NICK, INCORRECT).click();
        await expect(page.getByText(GRADE_CONFLICT).filter({ visible: true }).first()).toBeVisible();
        await expect(submissionItem(page, A_NICK)).toContainText('가짜 고친 답');
        await expectGraded(page, A_NICK, null, '다시 읽은 뒤');
        await expect(submissionItem(page, A_NICK).getByText(REGRADE_NOTE).filter({ visible: true })).toHaveCount(1);
    });

    test('풀이자(공개 뒤 멤버 답변)에게는 보이지 않는다', async ({ page }) => {
        const read = collectAppResponses(page);
        await open(page, {
            q: expired(),
            answers: [textAnswer('a-me', ME.id, ME.nickname, '가짜 내 답', 'CORRECT', 90), editedAfterGrade('a-1', 'user-3', A_NICK, A_TEXT, 80)],
        });
        await expect.poll(() => badgesIn(memberItem(page, A_NICK, A_TEXT))).toEqual([PENDING]);
        await expect(page.getByText(REGRADE_NOTE)).toHaveCount(0);
        await page.waitForTimeout(500);
        for (const { url, body } of await read()) expect(body, `${url}에 regradeNeeded true`).not.toMatch(/regradeNeeded\\*"\s*:\s*true/);
    });
});

// ─── #175-4 ───
const C_NICK = '다른멤버다';
const pageOverflowX = (page: Page) => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
/** 카드 안 아바타: img 또는 닉네임 첫 글자 글 */
async function expectAvatars(box: Locator, members: string[], name: string) {
    for (const m of members) {
        // 닉네임 요소와 그 부모 안에 img 또는 닉네임 첫 글자만 든 요소
        const has = await memberName(box, m)
            .first()
            .evaluate((el, first) =>
                [el, el.parentElement].some(
                    (host) => !!host && (host.querySelector('img') !== null || [...host.querySelectorAll('*')].some((c) => (c.textContent ?? '').trim() === first)),
                ),
            m[0]);
        expect(has, `${name} ${m} 아바타`).toBe(true);
    }
}

test.describe('#175-4. 객관식·O/X 제출 현황 보기 중심 새 모양', () => {
    test('O/X 마감 전: 머리, O·X 카드 나란히(N명 · P%, 선택한 멤버), 정답 표시 없음', async ({ page }) => {
        await open(page, {
            q: quiz({ type: 'OX', mine: true, ox: false }),
            answers: [oxAnswer('a-1', 'user-3', A_NICK, true), oxAnswer('a-2', 'user-4', B_NICK, false), oxAnswer('a-3', 'user-5', C_NICK, false)],
        });
        const card = submissionsCard(page);
        await expectSubmissionsHead(card, 3);
        const o = await expectOxCard(card, 'O', [A_NICK], 3, [B_NICK, C_NICK]);
        const x = await expectOxCard(card, 'X', [B_NICK, C_NICK], 3, [A_NICK]);
        await expectAvatars(o, [A_NICK], 'O');
        await expectAvatars(x, [B_NICK, C_NICK], 'X');
        const ob = await o.boundingBox();
        const xb = await x.boundingBox();
        expect(ob && xb && Math.abs(ob.y - xb.y) <= 2 && xb.x >= ob.x + ob.width - 1, `나란히 ${JSON.stringify([ob, xb])}`).toBe(true);
        await expectCorrectMark(o, 'O', false);
        await expectCorrectMark(x, 'X(정답이지만 마감 전)', false);
        await expect(card.getByText(CORRECT, { exact: true }), '마감 전 "정답" 글 없음').toHaveCount(0);
        await expectNotListShape(card);
    });

    test('O/X 마감 뒤: 정답 카드에만 녹색과 아이콘 없는 "정답"', async ({ page }) => {
        await open(page, {
            q: expired({ type: 'OX', mine: true, ox: false }),
            answers: [oxAnswer('a-1', 'user-3', A_NICK, true), oxAnswer('a-2', 'user-4', B_NICK, false), oxAnswer('a-3', 'user-5', C_NICK, false)],
        });
        const card = submissionsCard(page);
        await expectSubmissionsHead(card, 3);
        await expectCorrectMark(await expectOxCard(card, 'X', [B_NICK, C_NICK], 3), 'X(정답)', true);
        await expectCorrectMark(await expectOxCard(card, 'O', [A_NICK], 3), 'O', false);
        await expectNotListShape(card);
    });

    test('객관식 복수 선택 마감 전: 보기마다 카드(번호·글·N명)와 고른 멤버, 없으면 빈 글, 정답 표시 없음', async ({ page }) => {
        await open(page, {
            q: quiz({ type: 'MULTIPLE_CHOICE', mine: true, correct: [0, 1] }),
            answers: [mcAnswer('a-1', 'user-3', A_NICK, [0, 1]), mcAnswer('a-2', 'user-4', B_NICK, [1]), mcAnswer('a-3', 'user-5', C_NICK, [0])],
        });
        const card = submissionsCard(page);
        await expectSubmissionsHead(card, 3);
        const c0 = await expectChoiceCard(card, CHOICES[0], [A_NICK, C_NICK], [B_NICK]);
        const c1 = await expectChoiceCard(card, CHOICES[1], [A_NICK, B_NICK], [C_NICK]);
        const c2 = await expectChoiceCard(card, CHOICES[2], [], [A_NICK, B_NICK, C_NICK]);
        await expectAvatars(c0, [A_NICK, C_NICK], '1번');
        for (const [i, box] of [c0, c1, c2].entries()) {
            expect(await visibleText(box), `${i + 1}번 글머리`).toMatch(new RegExp(`^${i + 1}(?!\\d)`));
            await expectCorrectMark(box, `${i + 1}번(마감 전)`, false);
        }
        expect([await cardToneOf(c0), await cardToneOf(c1)], '마감 전 모든 보기 같은 색').toEqual([await cardToneOf(c2), await cardToneOf(c2)]);
        await expect(card.getByText(NO_PICKERS, { exact: true }).filter({ visible: true })).toHaveCount(1);
        await expectNotListShape(card);
    });

    test('객관식 복수 선택 마감 뒤: 정답 보기 둘에만 녹색과 "정답"', async ({ page }) => {
        await open(page, {
            q: expired({ type: 'MULTIPLE_CHOICE', mine: true, correct: [0, 1] }),
            answers: [mcAnswer('a-1', 'user-3', A_NICK, [0, 1]), mcAnswer('a-2', 'user-4', B_NICK, [1]), mcAnswer('a-3', 'user-5', C_NICK, [2])],
        });
        const card = submissionsCard(page);
        await expectCorrectMark(await expectChoiceCard(card, CHOICES[0], [A_NICK], [B_NICK, C_NICK]), '1번(정답)', true);
        await expectCorrectMark(await expectChoiceCard(card, CHOICES[1], [A_NICK, B_NICK], [C_NICK]), '2번(정답)', true);
        await expectCorrectMark(await expectChoiceCard(card, CHOICES[2], [C_NICK], [A_NICK, B_NICK]), '3번', false);
    });

    test('제출이 없으면 지금처럼 빈 상태, 채점 버튼·펼치기 없음', async ({ page }) => {
        await open(page, { q: quiz({ type: 'OX', mine: true }), answers: [] });
        const card = submissionsCard(page);
        await expect(card).toBeVisible();
        await expect(card.locator('[aria-expanded]')).toHaveCount(0);
        await expect(anyGradeButtons(page)).toHaveCount(0);
    });

    const LONG = '가짜아주아주긴닉네임멤버열다섯자';
    for (const width of [320, 1024]) {
        test(`${width}px: O/X 두 칸 유지, 객관식 보기 카드, 긴 닉네임 말줄임, 넘치지 않음`, async ({ page }) => {
            await page.setViewportSize({ width, height: 900 });
            await open(page, {
                q: expired({ type: 'OX', mine: true, ox: true }),
                answers: [oxAnswer('a-1', 'user-3', LONG, true), oxAnswer('a-2', 'user-4', B_NICK, false)],
            });
            let card = submissionsCard(page);
            const o = await expectOxCard(card, 'O', [LONG], 2);
            const x = await expectOxCard(card, 'X', [B_NICK], 2);
            const ob = await o.boundingBox();
            const xb = await x.boundingBox();
            expect(ob && xb && Math.abs(ob.y - xb.y) <= 2 && xb.x >= ob.x + ob.width - 1, `두 칸 ${JSON.stringify([ob, xb])}`).toBe(true);
            expect(await pageOverflowX(page), 'O/X 문서 넘침').toBeLessThanOrEqual(0);
            await expectInside(card, [o, x], LONG);

            await open(page, {
                q: expired({ type: 'MULTIPLE_CHOICE', mine: true, correct: [1] }),
                answers: [mcAnswer('a-1', 'user-3', LONG, [1]), mcAnswer('a-2', 'user-4', B_NICK, [0])],
            });
            card = submissionsCard(page);
            const c1 = await expectChoiceCard(card, CHOICES[1], [LONG]);
            expect(await pageOverflowX(page), '객관식 문서 넘침').toBeLessThanOrEqual(0);
            await expectInside(card, [c1], LONG);
        });
    }
});

const cardToneOf = (box: Locator) =>
    box.first().evaluate((el) => {
        const st = getComputedStyle(el);
        return `${st.backgroundColor}|${st.borderTopColor}`;
    });

/** 카드들이 제출 현황 Card 안에 있고, 긴 닉네임 글이 카드 안에서 말줄임(넘치면 ellipsis) */
async function expectInside(card: Locator, boxes: Locator[], longName: string) {
    const c = await card.boundingBox();
    for (const box of boxes) {
        const b = await box.boundingBox();
        expect(c && b && b.x >= c.x - 1 && b.x + b.width <= c.x + c.width + 1, `카드 안 ${JSON.stringify([b, c])}`).toBe(true);
    }
    const name = memberName(card, longName).first();
    const info = await name.evaluate((el) => ({
        overflowing: el.scrollWidth > el.clientWidth + 1,
        ellipsis: getComputedStyle(el).textOverflow === 'ellipsis',
    }));
    const nb = await name.boundingBox();
    expect(nb && c && nb.x + nb.width <= c.x + c.width + 1, '긴 닉네임이 Card 밖으로 나가지 않음').toBe(true);
    if (info.overflowing) expect(info.ellipsis, '넘치는 닉네임은 말줄임').toBe(true);
}
