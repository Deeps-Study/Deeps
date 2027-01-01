// 이슈 #170(개편 3차 3-2): 문제 유형(객관식·O/X·주관식·코드)·정답 지정·객관식/O·X 자동 채점 결과 표시 인수 테스트
// (구현 전에 완료 조건만 보고 씀)
//
// 근거: 이슈 #170 완료 조건 1~24, 백엔드 deeps-server#45(팀장 전달 2026-12-09 API 모양), docs/stage3-2-design.md,
// docs/decisions.md 12-09(출제 안내 문구, 마감 뒤 미제출 풀이자에게도 보기·정답 표시, 출제자 "등록한 정답" 상자,
// 풀이 코드 입력칸은 밝은 입력칸, 채점 대기 글자색 hint-strong) 및 planner 팀장 결정 1~8.
//
// 가짜 백엔드: quizTypes를 켜면 유형 필드·공개 규칙·자동 채점을 흉내 낸다. 요청·응답 모양은 support/quiz-shape.mjs
// 한 곳에 있다(백엔드 필드 이름이 바뀌면 그 파일만 고친다). 공개 시점은 마감 + 2초다(제출·수정이 막히는 시각).
// 시간: 앱 서버·가짜 백엔드·브라우저 모두 실제 시계다(quiz-page.spec.ts와 같음). 목록(20)만 study-page처럼 브라우저 시계를 고정한다.
//
// QA가 정한 해석(팀장 확인 필요):
// - 이름은 디자인 안을 따른다: 유형 버튼 "객관식"·"O/X"·"주관식"·"코드 입력", 보기 입력 "N번 보기", 정답 체크 상자 "N번 정답",
//   삭제 "N번 보기 삭제", "보기 추가", 출제 O/X 정답 "정답 O"·"정답 X", 풀이 O/X "O"·"X", "채점 키워드 가이드", "기본 템플릿 코드".
//   유형 버튼·O/X 버튼은 button(aria-pressed) 또는 radio(aria-checked/checked) 어느 쪽이어도 된다.
// - "선택됨"은 aria-pressed="true", aria-checked="true", aria-selected="true", input.checked 중 하나다.
// - 비운 선택 칸(가이드·템플릿)은 본문에 없거나 빈 글("")이면 된다. 주관식 출제 본문의 type은 "SUBJECTIVE"이거나 없어도 된다.
// - 객관식 보기 글머리(조건 A로 1~5 숫자)는 보기 입력(숨긴 radio/checkbox)을 감싼 label의 보이는 글이 번호로 시작하는 것으로 본다.
// - 결과 배지는 보이는 글 "정답"/"오답"/"채점 대기"(정확히 그 글인 요소)다. 내 답변 카드의 배지는 h2 "내 답변"과 같은 줄이다.
// - 객관식·O/X "정답 보기와 내가 고른 보기가 구분": 조건 B·C에 따라 색 + 보조기기 글("정답"·"내 선택")로 본다.
// - 목록 아이콘: 정답 행은 확인(lucide check 계열), 오답 행은 엑스(lucide x 계열) svg class로 본다.
// - 16 "응답 어디에도": 브라우저가 받은 앱 응답(HTML·RSC·/api JSON) 글에 값이 든 정답·결과 필드, CORRECT/INCORRECT/PENDING,
//   출제자 전용 가이드 글이 없다. 화면은 script를 뺀 글(숨긴 글 포함)에 결과 배지 글이 없다("복수 정답" 배지는 뺀다).
// - 기존 문제(유형 필드 없음)는 가짜 백엔드 quizTypes를 끈 상태(옛 응답 모양)로 만든다.
//
// PM 화면 확인 피드백으로 바뀐 완료 조건(팀장 결정 2026-12-12, 되돌릴 수 있음). 아래가 위의 디자인 안 해석보다 앞선다.
// A) 출제 뒤 모든 곳(풀이 보기, 내 답변 결과, 멤버 답변, 제출 현황, 출제자 "등록한 정답")의 객관식 보기 글머리는 A~E가 아니라 1~5 숫자다.
// B) 객관식·O/X 결과 목록에서 "내 선택" 칩을 없앤다. 고른 보기는 색(테두리·배경)으로만 구분하고, 보조기기에는 숨김 글
//    (예: sr-only "내 선택")이나 aria 속성으로 알린다.
// C) 객관식·O/X "정답" 칩도 없앤다(출제자 "등록한 정답"·결과 목록, 풀이자 마감 뒤 결과 목록). 색 + 보조기기용 "정답".
// D) 객관식·O/X는 마감 전에도 자동 채점 안내가 보인다. 출제자 관리 카드 "마감되면 시스템이 정답 기준으로 자동 채점해요.",
//    풀이자 답변 영역 "마감 후 정답 기준으로 자동 채점돼요.". 주관식·코드에는 없다. 마감 뒤 문구는 그대로.
// E) 오답 결과 배지에서 ✕ 아이콘을 없앤다(글 "오답"만, 출제자는 "자동 채점 · 오답"). 정답 배지 ✓는 그대로.
//    스터디 목록 오답 행의 ✕ 아이콘(20)은 그대로.
// 위 조건의 QA 해석:
// - "보이는 글"은 sr-only처럼 잘라 숨긴 글(1px 이하·overflow hidden, clip rect(0…), clip-path inset(50%))을 뺀 글이다.
//   "보조기기 글"은 aria-hidden 밖의 글(숨김 글 포함)과 aria-label이다.
// - "색으로 구분"은 줄(객관식 li, O/X 칸)의 배경·테두리·그림자·외곽선 계산값이 표시 없는 줄과 다른 것으로 본다.
// - 숫자 글머리는 줄의 보이는 글이 보기 번호(1부터)로 시작하는 것, 결과 카드 보이는 글에 따로 선 A~E 글자가 없는 것으로 본다.
// - 마감 전 안내(D)는 마감 뒤에는 보이지 않는 것으로 본다.
// - 결과 배지의 아이콘 유무(E)는 글이 정확히 "오답"(또는 "자동 채점 · 오답")인 요소 안의 svg로 본다.
//
// 이슈 #175(3-3 화면 확인 반영, 팀장 결정 2026-12-13)로 바뀐 곳. 아래가 위보다 앞선다.
// - 조건 1: "정답" 결과 배지에서도 ✓ 아이콘을 없앤다(17·18의 "정답 배지 ✓ 그대로"를 "아이콘 없음"으로). 목록 행 아이콘(20)은 그대로.
// - 조건 4: 객관식·O/X 출제자 제출 현황은 보기 중심 새 모양(docs/figma/submissions-v2.txt). 옛 모양(답변마다 항목,
//   [자동 채점 · 정답/오답])을 기대하던 19·22를 새 모양으로 바꿨다. 새 모양 자세한 검사는 quiz-grading.spec.ts "#175-4"와
//   support/submissions.ts에 있다.
import type { Locator, Page, Response } from '@playwright/test';
import { test, expect } from './support/browser';
import { BROWSER_URL } from './support/env';
import { readFakes, resetFakes, type FakeAnswer, type FakeState } from './support/fakes';
import { clickUntilVisible } from './support/home';
import { member, openStudy, sectionOf, signIn, studyFakes, tab, type FakeQuiz } from './support/study';
import { F, TYPE, listItemFields, quizTypeRaw } from './support/quiz-shape.mjs';
import { pickDeadline } from './support/deadline';
import { expectChoiceCard, expectCorrectMark, expectNotListShape, expectOxCard, expectSubmissionsHead, SUBMISSIONS_DESC } from './support/submissions';

test.use({ actionTimeout: 5_000 });

const S = 'study-1';
const Q = 'deeps-1';
const STUDY = `/study/${S}`;
const CREATE = `${STUDY}/create-quiz`;
const QUIZ = `${STUDY}/quiz/${Q}`;

// ─── 문구 ──────────────────────────────────────────────────────
const AREA = '문제 유형 및 정답';
const TYPES = ['객관식', 'O/X', '주관식', '코드 입력'] as const;
type TypeButton = (typeof TYPES)[number];
const TAGS = ['객관식', 'O/X', '주관식', '코드'];
const ADD_CHOICE = '보기 추가';
const MULTI = '복수 정답';
const GUIDE = '채점 키워드 가이드';
const TEMPLATE = '기본 템플릿 코드';
const CREATE_HEADING = '문제 출제하기';
const CREATE_SUBMIT = '문제 출제하기';
const EDIT_HEADING = '문제 수정하기';
const SAVE = '수정 내용 저장하기';
const CREATED_TOAST = '문제를 출제했어요.';
const UPDATED_TOAST = '문제를 수정했어요.';
const ANSWER_SUBMIT = '답변 제출하기';
const EDIT_ANSWER = '답변 수정하기';
const SUBMITTED_TOAST = '답변을 제출했어요.';
const UPDATED_ANSWER_TOAST = '답변을 수정했어요.';
const WRITE_HEADING = '답변 작성';
const MY_HEADING = '내 답변';
const MEMBERS_HEADING = '멤버 답변';
const SUBMISSIONS_HEADING = '제출 현황';
const MANAGE_HEADING = '출제자 관리';
const ENDED_BOX = '풀이 기간 종료';
const AUTO_GRADED_NOTE = '미채점 답안은 시스템이 정답 기준으로 자동 채점했습니다.';
const CLOSED = '마감된 문제';
const NO_MY_ANSWER = '제출한 답변이 없어요.';
const CORRECT = '정답';
const INCORRECT = '오답';
const PENDING = '채점 대기';
const MY_PICK = '내 선택';
const SOLVER_AUTO_NOTE = '마감 후 정답 기준으로 자동 채점돼요.';
const CREATOR_AUTO_NOTE = '마감되면 시스템이 정답 기준으로 자동 채점해요.';

// ─── 시간 ──────────────────────────────────────────────────────
const SEC = 1000;
const MIN = 60 * SEC;
const HOUR = 60 * MIN;
const DAY = 24 * HOUR;
const KST = 9 * HOUR;
const kstDate = (ms = Date.now()) => new Date(ms + KST).toISOString().slice(0, 10);
const addDays = (iso: string, n: number) => new Date(Date.parse(`${iso}T00:00:00Z`) + n * DAY).toISOString().slice(0, 10);

// ─── 가짜 데이터 ───────────────────────────────────────────────
const TITLE = '가짜 유형 문제: 이벤트 루프';
const CREATOR = '가짜출제자';
const ME = { id: 'user-1', nickname: 'tester' };
const SOLUTION = '가짜 유형 해설 글';
/** 출제자에게만 가야 하는 글(16에서 응답·화면에 없어야 한다) */
const GUIDE_SECRET = '가짜비밀가이드 마이크로태스크 키워드';
const CHOICES = ['가짜 보기 콜 스택', '가짜 보기 마이크로태스크 큐', '가짜 보기 매크로태스크 큐', '가짜 보기 렌더 큐'];
const CODE_TEMPLATE = 'function fakeSolve(input) {\n  return input;\n}';

type QuizType = keyof typeof TYPE;

interface QuizOptions {
    type?: QuizType | null;
    mine?: boolean;
    /** 지금부터 마감까지(ms). 음수면 이미 마감 */
    expiresIn?: number;
    choices?: string[];
    correct?: number[];
    ox?: boolean | null;
    guide?: string | null;
    template?: string | null;
    hasAnswers?: boolean;
}

/** 문제 상세 원본. 유형 원본(정답 포함)을 넣고, 가짜 백엔드가 공개 규칙대로 가린다. type null이면 유형 필드가 없다. */
function quiz({
    type = 'MULTIPLE_CHOICE',
    mine = false,
    expiresIn = 2 * HOUR,
    choices = CHOICES,
    correct = [1],
    ox = true,
    guide = GUIDE_SECRET,
    template = CODE_TEMPLATE,
    hasAnswers = false,
}: QuizOptions = {}) {
    const expiredAt = Date.now() + expiresIn;
    return {
        id: Q,
        title: TITLE,
        description: '<p>가짜 유형 문제 본문</p>',
        durationSeconds: 3 * 24 * 60 * 60,
        createdAt: new Date(expiredAt - 3 * DAY).toISOString(),
        expiredAt: new Date(expiredAt).toISOString(),
        hint: '가짜 유형 힌트',
        myAnswerStatus: 'NOT_SUBMITTED',
        isCreatedByMe: mine,
        hasAnswers,
        creator: { nickname: mine ? ME.nickname : CREATOR, profileImageUrl: '' },
        explanation: `<p>${SOLUTION}</p>`,
        ...(type ? quizTypeRaw({ type, choices, correct, ox, guide, template }) : {}),
    };
}
type Quiz = ReturnType<typeof quiz>;
const expired = (o: QuizOptions = {}) => quiz({ expiresIn: -HOUR, ...o });

interface AnswerOptions {
    id: string;
    authorId: string;
    nickname: string;
    content: string;
    picked?: number[];
    ox?: boolean | null;
    minutesAgo?: number;
}

function answer({ id, authorId, nickname, content, picked = [], ox = null, minutesAgo = 10 }: AnswerOptions): FakeAnswer {
    return {
        answerId: id,
        authorId,
        author: { nickname, image: '' },
        content,
        likedBy: [],
        createdAt: new Date(Date.now() - minutesAgo * MIN).toISOString(),
        [F.selectedChoiceIndexes]: picked,
        [F.selectedOx]: ox,
    };
}
/** 객관식 답변(content는 고른 보기 글을 번호 순 '\n'으로) */
const mcAnswer = (id: string, authorId: string, nickname: string, picked: number[], minutesAgo = 10) =>
    answer({ id, authorId, nickname, picked, content: [...picked].sort().map((i) => CHOICES[i]).join('\n'), minutesAgo });
const oxAnswer = (id: string, authorId: string, nickname: string, ox: boolean, minutesAgo = 10) =>
    answer({ id, authorId, nickname, ox, content: ox ? 'O' : 'X', minutesAgo });
const textAnswer = (id: string, authorId: string, nickname: string, text: string, minutesAgo = 10) =>
    answer({ id, authorId, nickname, content: `<p>${text}</p>`, minutesAgo });

function studyDetail() {
    const today = kstDate();
    return {
        id: S,
        title: '가짜 유형 스터디',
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

function listItem(q: Quiz, submitted: boolean) {
    return {
        id: q.id,
        title: q.title,
        creator: q.creator,
        createdAt: q.createdAt,
        expiredAt: q.expiredAt,
        isSubmitted: submitted,
        isCreator: q.isCreatedByMe,
        submittedCount: submitted ? 1 : 0,
    };
}

interface FakeOptions {
    q?: Quiz | null;
    answers?: FakeAnswer[];
    /** 유형 흉내(기본 켬). 끄면 옛 백엔드 응답 모양(21) */
    quizTypes?: boolean;
    extra?: Partial<FakeState>;
}

function fakes({ q = quiz(), answers = [], quizTypes = true, extra = {} }: FakeOptions = {}): Partial<FakeState> {
    const detail = studyDetail();
    const responses: Record<string, unknown> = {
        [`/studies/${S}`]: detail,
        [`/studies/${S}/preview`]: detail,
        [`/studies/${S}/members`]: [
            member({ id: ME.id, nickname: ME.nickname, isHost: false, likes: 3 }),
            member({ id: 'user-2', nickname: CREATOR, isHost: true, likes: 5 }),
            member({ id: 'user-3', nickname: '다른멤버가', isHost: false, likes: 1 }),
            member({ id: 'user-4', nickname: '다른멤버나', isHost: false, likes: 2 }),
        ],
        [`/studies/${S}/deeps`]: q ? [listItem(q, answers.some((a) => a.authorId === ME.id))] : [],
    };
    if (q) responses[`/studies/${S}/deeps/${q.id}`] = { ...q, hasAnswers: q.hasAnswers || answers.length > 0 };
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
        responses,
        answersBackend: true,
        deepsBackend: true,
        quizTypes,
        answers: q ? { [q.id]: answers } : {},
        ...extra,
    };
}

// ─── 찾기 도우미 ───────────────────────────────────────────────
const byLabel = (page: Page, name: string) => page.getByLabel(new RegExp(`^\\s*${name}\\s*\\*?\\s*$`));
const titleInput = (page: Page) => byLabel(page, '문제 제목');
const descEditor = (page: Page) => byLabel(page, '문제 내용');
const solEditor = (page: Page) => byLabel(page, '해설');
const createButton = (page: Page) => page.getByRole('button', { name: CREATE_SUBMIT, exact: true });
const saveButton = (page: Page) => page.getByRole('button', { name: SAVE, exact: true });
const answerSubmit = (page: Page) => page.getByRole('button', { name: ANSWER_SUBMIT, exact: true });
const h1 = (page: Page, name = TITLE) => page.getByRole('heading', { level: 1, name, exact: true });
const h2 = (page: Page, name: string) => page.getByRole('heading', { level: 2, name, exact: true }).filter({ visible: true });
const text = (scope: Page | Locator, t: string) => scope.getByText(t, { exact: true }).filter({ visible: true });
const editors = (page: Page) => page.locator('[contenteditable="true"]');

/** 이름이 정확히 같은 button 또는 radio */
const pick = (scope: Page | Locator, name: string) =>
    scope.getByRole('button', { name, exact: true }).or(scope.getByRole('radio', { name, exact: true }));
const typeButton = (page: Page, name: TypeButton) => pick(page, name);
const choiceInput = (page: Page, n: number) => page.getByRole('textbox', { name: `${n}번 보기`, exact: true });
const choiceInputs = (page: Page) => page.getByRole('textbox', { name: /^\d번 보기$/ });
const correctBox = (page: Page, n: number) => page.getByRole('checkbox', { name: `${n}번 정답`, exact: true });
const deleteChoice = (page: Page, n: number) => page.getByRole('button', { name: `${n}번 보기 삭제`, exact: true });
const deleteButtons = (page: Page) => page.getByRole('button', { name: /^\d번 보기 삭제$/ });
const addChoice = (page: Page) => page.getByRole('button', { name: ADD_CHOICE, exact: true });
const guideInput = (page: Page) => page.getByRole('textbox', { name: new RegExp(`^\\s*${GUIDE}`) });
const templateInput = (page: Page) => page.getByRole('textbox', { name: new RegExp(`^\\s*${TEMPLATE}`) });
/** 풀이 객관식 보기 입력(숨긴 radio/checkbox). 이름에 보기 글이 든다. */
const option = (page: Page, choice: string) =>
    page.getByRole('radio', { name: new RegExp(escape(choice)) }).or(page.getByRole('checkbox', { name: new RegExp(escape(choice)) }));
/** 풀이 코드 입력칸: textarea 중 보이는 것 */
const codeInput = (page: Page) => page.locator('textarea').filter({ visible: true });

/** 제목(h2·h3)에서 위로 올라가 처음 만나는 Card(class "card" 또는 section) */
const cardOf = (page: Page, heading: string) =>
    page
        .getByRole('heading', { name: heading, exact: true })
        .filter({ visible: true })
        .first()
        .locator(`xpath=ancestor::*[self::section or contains(concat(' ', normalize-space(@class), ' '), ' card ')][1]`);

/** Card 안에서 닉네임 글에서 위로 올라가 contentText가 처음 함께 들어오는 조상 */
const itemOf = (card: Locator, nickname: string, contentText: string) =>
    card
        .getByText(nickname, { exact: true })
        .first()
        .locator(`xpath=ancestor::*[contains(normalize-space(.), "${contentText}")][1]`);

/** 보기 글이 든 목록 항목(li). 결과 카드의 보기 줄 */
const lineOf = (scope: Locator, choice: string) =>
    scope.getByText(choice, { exact: false }).filter({ visible: true }).first().locator('xpath=ancestor::li[1]');

/** O/X 결과 칸: 글이 정확히 "O"/"X"인 요소의 부모 */
const oxCellOf = (scope: Locator, letter: 'O' | 'X') =>
    scope.getByText(letter, { exact: true }).filter({ visible: true }).first().locator('xpath=..');

/** 눈에 보이는 글(sr-only처럼 잘라 숨긴 글·display none·aria 무관) */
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

/** 보조기기 글: aria-hidden 밖의 글(숨김 글 포함)과 aria-label·aria-describedby 글 */
const a11yText = (locator: Locator) =>
    locator.first().evaluate((root) => {
        const out: string[] = [];
        const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
        for (let n = walker.nextNode(); n; n = walker.nextNode()) {
            if (n.parentElement?.closest('[aria-hidden="true"]')) continue;
            out.push(n.textContent ?? '');
        }
        for (const el of [root, ...root.querySelectorAll('*')]) {
            out.push(el.getAttribute('aria-label') ?? '');
            for (const id of (el.getAttribute('aria-describedby') ?? '').split(/\s+/).filter(Boolean)) {
                out.push(document.getElementById(id)?.textContent ?? '');
            }
        }
        return out.join(' ').replace(/\s+/g, ' ').trim();
    });

/** 줄의 색 표시(배경·테두리·그림자·외곽선 계산값) */
const toneOf = (locator: Locator) =>
    locator.first().evaluate((el) => {
        const st = getComputedStyle(el);
        return [st.backgroundColor, st.borderTopColor, st.boxShadow, st.outlineStyle === 'none' ? '' : st.outlineColor].join('|');
    });

/** 조건 B·C: 줄에 "정답"·"내 선택" 칩이 보이지 않고, 보조기기 글로만 알린다 */
async function expectMarks(line: Locator, name: string, { correct, mine }: { correct: boolean; mine: boolean }) {
    await expect(line, name).toBeVisible();
    const visual = await visualText(line);
    expect(visual, `${name} 보이는 "정답" 칩 없음`).not.toMatch(/(^|\s)정답($|\s)/);
    expect(visual, `${name} 보이는 "내 선택" 칩 없음`).not.toContain(MY_PICK);
    const a11y = await a11yText(line);
    if (correct) expect(a11y, `${name} 보조기기 "정답"`).toContain(CORRECT);
    else expect(a11y, `${name} 보조기기 "정답" 없음`).not.toMatch(/(^|\s)정답($|\s|,)/);
    if (mine) expect(a11y, `${name} 보조기기 "내 선택"`).toContain(MY_PICK);
    else expect(a11y, `${name} 보조기기 "내 선택" 없음`).not.toContain(MY_PICK);
}

/** 조건 A: 줄의 보이는 글이 보기 번호(1부터)로 시작한다 */
async function expectNumbered(line: Locator, index: number) {
    expect(await visualText(line), `${index + 1}번 글머리`).toMatch(new RegExp(`^${index + 1}(?!\\d)`));
}

/** 조건 A: 보이는 글에 따로 선 A~E 글자(옛 글머리·"정답 B, C" 요약)가 없다 */
async function expectNoLetters(scope: Locator, name: string) {
    expect(await visualText(scope), `${name}에 A~E 글머리 없음`).not.toMatch(/(^|[\s,·])[A-E](?=$|[\s,·])/);
}

/** 조건 E: 글이 정확히 pattern인 요소들 안에 svg가 있는지(요소마다) */
const iconsIn = (scope: Locator, pattern: RegExp) =>
    scope.first().evaluate(
        (root, src) => {
            const re = new RegExp(src);
            return [root, ...root.querySelectorAll('*')]
                .filter((el) => re.test((el.textContent ?? '').replace(/\s+/g, ' ').trim()))
                .map((el) => el.querySelector('svg') !== null);
        },
        pattern.source,
    );

function escape(s: string) {
    return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

const visibleText = (locator: Locator) =>
    locator.first().evaluate((el) => (el as HTMLElement).innerText.replace(/\s+/g, ' ').trim());

/** 선택 상태(aria-pressed·aria-checked·aria-selected·checked) */
const isSelected = (locator: Locator) =>
    locator
        .first()
        .evaluate(
            (el) =>
                el.getAttribute('aria-pressed') === 'true' ||
                el.getAttribute('aria-checked') === 'true' ||
                el.getAttribute('aria-selected') === 'true' ||
                (el instanceof HTMLInputElement && el.checked),
        );

async function selectedTypes(page: Page) {
    const out: string[] = [];
    for (const name of TYPES) if (await isSelected(typeButton(page, name))) out.push(name);
    return out;
}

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
    await expect(page.getByText(t, { exact: true }).first()).toBeAttached({ timeout: 10_000 });
}

async function typeInEditor(page: Page, editor: Locator, t: string, replace = false) {
    await editor.click();
    if (replace) {
        await page.keyboard.press('ControlOrMeta+a');
        await page.keyboard.press('Backspace');
    }
    if (t) await page.keyboard.type(t);
}

const backendCalls = async (method: string, p: string) =>
    (await readFakes()).calls.filter((c) => c.method === method && c.path === p);
const lastBody = async (method: string, p: string) => {
    const calls = await backendCalls(method, p);
    expect(calls, `${method} ${p} 한 번`).toHaveLength(1);
    return calls[0].body as Record<string, unknown>;
};

/** 가로로 넘치지 않는다(문서 폭 ≤ 화면 폭) */
const pageOverflow = (page: Page) =>
    page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);

// ─── 화면 열기 ─────────────────────────────────────────────────
async function openCreate(page: Page, options: FakeOptions = {}) {
    await resetFakes(fakes({ q: null, ...options }));
    await signIn(page);
    await page.goto(CREATE);
    await expect(h1(page, CREATE_HEADING)).toBeVisible();
    await waitHydrated(titleInput(page));
    await expect(descEditor(page)).toBeVisible();
}

/** 유형과 관계없는 네 칸(제목·문제 내용·마감 날짜·해설)을 채운다 */
async function fillBase(page: Page, title = '가짜 새 유형 문제') {
    await titleInput(page).fill(title);
    await typeInEditor(page, descEditor(page), '가짜 새 본문');
    await pickDeadline(page, addDays(kstDate(), 2));
    await typeInEditor(page, solEditor(page), '가짜 새 해설');
}

async function chooseType(page: Page, name: TypeButton) {
    await typeButton(page, name).click();
    await expect.poll(() => selectedTypes(page)).toEqual([name]);
}

async function open(page: Page, options: FakeOptions = {}) {
    await resetFakes(fakes(options));
    await signIn(page);
    const res = await page.goto(QUIZ);
    expect(res?.status(), '서버 상태 코드').toBe(200);
    await expect(h1(page)).toBeVisible();
    await waitHydrated(h1(page));
    return res;
}

/** 출제자로 문제 화면을 열고 "문제 수정하기"를 눌러 수정 화면으로 */
async function openEdit(page: Page, q: Quiz, quizTypes = true) {
    await open(page, { q, quizTypes });
    await clickUntilVisible(page.getByRole('button', { name: EDIT_HEADING, exact: true }), h1(page, EDIT_HEADING));
    await waitHydrated(titleInput(page));
    await expect(titleInput(page)).toHaveValue(TITLE);
}

/** 풀이 화면에서 객관식 보기를 고른다(보기 글을 누른다) */
async function choose(page: Page, choice: string) {
    await page.getByText(choice, { exact: true }).filter({ visible: true }).first().click();
}

// ═════════════════════════════════════════════════════════════
// 출제·수정
// ═════════════════════════════════════════════════════════════
test.describe('1. "문제 유형 및 정답" 영역과 유형 버튼 네 개', () => {
    test('영역 제목과 필수 표시, 버튼 네 개, 처음은 객관식 하나만 선택, 누르면 그 하나만 선택', async ({ page }) => {
        await openCreate(page);
        await expect(page.getByText(new RegExp(`^\\s*${AREA}\\s*\\*\\s*$`)).filter({ visible: true }).first()).toBeVisible();
        for (const name of TYPES) await expect(typeButton(page, name), name).toHaveCount(1);
        expect(await selectedTypes(page), '처음 선택').toEqual(['객관식']);
        for (const name of ['O/X', '주관식', '코드 입력', '객관식'] as const) {
            await typeButton(page, name).click();
            await expect.poll(() => selectedTypes(page), `${name} 누른 뒤`).toEqual([name]);
        }
        // 선택된 것을 다시 눌러도 선택이 풀리지 않는다(늘 하나)
        await typeButton(page, '객관식').click();
        await expect.poll(() => selectedTypes(page)).toEqual(['객관식']);
    });
});

test.describe('2. 객관식 보기 2~5개와 정답 체크 상자', () => {
    test('보기 2개로 시작, "보기 추가"로 5개까지, 5개면 추가 불가, 삭제로 2개까지, 2개면 삭제 불가', async ({ page }) => {
        await openCreate(page);
        await expect(choiceInputs(page)).toHaveCount(2);
        for (const n of [1, 2]) await expect(choiceInput(page, n)).toHaveValue('');
        for (const n of [2, 3, 4]) {
            await expect(addChoice(page)).toBeEnabled();
            await addChoice(page).click();
            await expect(choiceInputs(page)).toHaveCount(n + 1);
        }
        await expect(choiceInput(page, 5)).toBeVisible();
        await expect(addChoice(page), '5개면 보기 추가 불가').toBeDisabled();
        await expect(deleteButtons(page)).toHaveCount(5);
        for (const n of [5, 4, 3]) {
            await expect(deleteChoice(page, n)).toBeEnabled();
            await deleteChoice(page, n).click();
            await expect(choiceInputs(page)).toHaveCount(n - 1);
        }
        await expect(addChoice(page)).toBeEnabled();
        const left = deleteButtons(page);
        const count = await left.count();
        expect(count, '2개일 때 삭제 버튼은 없거나 꺼져 있다').toBeLessThanOrEqual(2);
        for (let i = 0; i < count; i += 1) await expect(left.nth(i)).toBeDisabled();
    });

    test('보기마다 왼쪽에 "N번 정답" 체크 상자, 여러 개 지정할 수 있다', async ({ page }) => {
        await openCreate(page);
        await addChoice(page).click();
        for (const n of [1, 2, 3]) {
            await expect(correctBox(page, n), `${n}번 정답`).toHaveCount(1);
            const c = await box(correctBox(page, n));
            const i = await box(choiceInput(page, n));
            expect(c.x + c.width, `${n}번 체크 상자는 보기 입력 왼쪽`).toBeLessThanOrEqual(i.x + 1);
            expect(Math.abs(c.y + c.height / 2 - (i.y + i.height / 2)), `${n}번 같은 줄`).toBeLessThan(i.height);
        }
        await correctBox(page, 1).check();
        await correctBox(page, 3).check();
        await expect(correctBox(page, 1)).toBeChecked();
        await expect(correctBox(page, 3)).toBeChecked();
        await expect(correctBox(page, 2)).not.toBeChecked();
    });
});

test.describe('3. 정답이 2개 이상이면 [복수 정답] 배지', () => {
    test('하나면 없고, 둘이면 보이고, 다시 하나면 사라진다', async ({ page }) => {
        await openCreate(page);
        await correctBox(page, 1).check();
        await expect(text(page, MULTI)).toHaveCount(0);
        await correctBox(page, 2).check();
        await expect(text(page, MULTI)).toHaveCount(1);
        await correctBox(page, 1).uncheck();
        await expect(text(page, MULTI)).toHaveCount(0);
    });
});

test.describe('4. 객관식은 정답 없음·빈 보기면 출제할 수 없다', () => {
    test('정답 없음 → 꺼짐, 빈 보기·공백 보기 → 꺼짐, 모두 채우고 정답 지정 → 켜짐', async ({ page }) => {
        await openCreate(page);
        await fillBase(page);
        await choiceInput(page, 1).fill('가짜 보기 하나');
        await choiceInput(page, 2).fill('가짜 보기 둘');
        await expect(createButton(page), '정답 없음').toBeDisabled();
        await correctBox(page, 2).check();
        await expect(createButton(page)).toBeEnabled();
        await choiceInput(page, 1).fill('');
        await expect(createButton(page), '빈 보기').toBeDisabled();
        await choiceInput(page, 1).fill('   ');
        await expect(createButton(page), '공백만 있는 보기').toBeDisabled();
        await choiceInput(page, 1).fill('가짜 보기 하나');
        await expect(createButton(page)).toBeEnabled();
        await addChoice(page).click();
        await expect(createButton(page), '새로 추가한 빈 보기').toBeDisabled();
        await choiceInput(page, 3).fill('가짜 보기 셋');
        await expect(createButton(page)).toBeEnabled();
        await correctBox(page, 2).uncheck();
        await expect(createButton(page), '정답을 다시 뺌').toBeDisabled();
    });
});

test.describe('5. O/X는 정답 하나를 골라야 출제할 수 있다', () => {
    test('고르기 전 꺼짐, "정답 O"를 고르면 켜짐, O·X 중 하나만 선택', async ({ page }) => {
        await openCreate(page);
        await fillBase(page);
        await chooseType(page, 'O/X');
        await expect(pick(page, '정답 O')).toHaveCount(1);
        await expect(pick(page, '정답 X')).toHaveCount(1);
        expect(await isSelected(pick(page, '정답 O'))).toBe(false);
        expect(await isSelected(pick(page, '정답 X'))).toBe(false);
        await expect(createButton(page), '정답 고르기 전').toBeDisabled();
        await pick(page, '정답 O').click();
        await expect.poll(() => isSelected(pick(page, '정답 O'))).toBe(true);
        await expect(createButton(page)).toBeEnabled();
        await pick(page, '정답 X').click();
        await expect.poll(() => isSelected(pick(page, '정답 X'))).toBe(true);
        expect(await isSelected(pick(page, '정답 O')), 'X를 고르면 O는 풀림').toBe(false);
        await expect(createButton(page)).toBeEnabled();
    });
});

test.describe('6. 주관식 "채점 키워드 가이드"(선택), 코드 "기본 템플릿 코드"(선택, 고정폭)', () => {
    test('주관식: 가이드 입력이 있고 비워도 출제할 수 있다', async ({ page }) => {
        await openCreate(page);
        await fillBase(page);
        await chooseType(page, '주관식');
        await expect(guideInput(page)).toBeVisible();
        await expect(guideInput(page)).toHaveValue('');
        await expect(templateInput(page)).toHaveCount(0);
        await expect(choiceInputs(page)).toHaveCount(0);
        await expect(createButton(page), '가이드 없어도').toBeEnabled();
    });

    test('코드: 템플릿 입력이 고정폭 글꼴이고 비워도 출제할 수 있다', async ({ page }) => {
        await openCreate(page);
        await fillBase(page);
        await chooseType(page, '코드 입력');
        await expect(templateInput(page)).toBeVisible();
        await expect(guideInput(page)).toHaveCount(0);
        await expect(choiceInputs(page)).toHaveCount(0);
        const font = await templateInput(page).evaluate((el) => getComputedStyle(el).fontFamily);
        expect(font, '고정폭 글꼴').toMatch(/mono|courier|consolas|menlo|monaco/i);
        await expect(createButton(page), '템플릿 없어도').toBeEnabled();
    });
});

const MC_ONLY = [F.choices, F.correctChoiceIndexes];
const OTHER_THAN: Record<string, string[]> = {
    MULTIPLE_CHOICE: [F.correctOx, F.gradingGuide, F.codeTemplate],
    OX: [F.choices, F.correctChoiceIndexes, F.gradingGuide, F.codeTemplate],
    SUBJECTIVE: [F.choices, F.correctChoiceIndexes, F.correctOx, F.codeTemplate],
    CODE: [F.choices, F.correctChoiceIndexes, F.correctOx, F.gradingGuide],
};
// #178(3-5): 새 출제는 힌트를 hints(배열)로 보낸다. 옛 상세로 연 수정은 hint.
const BASE_KEYS = ['deadline', 'description', 'hint', 'hints', 'solution', 'title'];

/** 출제·수정 본문: 기본 다섯 칸 + 고른 유형의 키만 */
function expectTypeBody(body: Record<string, unknown>, type: QuizType, allowed: string[]) {
    expect(body[F.type], 'type').toBe(TYPE[type]);
    for (const key of OTHER_THAN[type]) expect(body, `다른 유형 필드 ${key} 없음`).not.toHaveProperty(key);
    const extra = Object.keys(body).filter((k) => !BASE_KEYS.includes(k) && k !== F.type && !allowed.includes(k));
    expect(extra, '그 밖의 키 없음').toEqual([]);
}

test.describe('7. 출제 요청에는 고른 유형의 값만', () => {
    test('객관식: type·choices(앞뒤 공백 뺌)·correctChoiceIndexes(0부터)만', async ({ page }) => {
        await openCreate(page);
        await fillBase(page);
        await addChoice(page).click();
        await choiceInput(page, 1).fill('가짜 보기 하나');
        await choiceInput(page, 2).fill('  가짜 보기 둘  ');
        await choiceInput(page, 3).fill('가짜 보기 셋');
        await correctBox(page, 2).check();
        await correctBox(page, 3).check();
        await createButton(page).click();
        await expectToast(page, CREATED_TOAST);
        const body = await lastBody('POST', `/studies/${S}/deeps`);
        expectTypeBody(body, 'MULTIPLE_CHOICE', MC_ONLY);
        expect(body[F.choices]).toEqual(['가짜 보기 하나', '가짜 보기 둘', '가짜 보기 셋']);
        expect([...(body[F.correctChoiceIndexes] as number[])].sort()).toEqual([1, 2]);
    });

    test('객관식: 가운데 보기를 지우면 정답 번호가 남은 보기 기준으로 다시 매겨진다', async ({ page }) => {
        await openCreate(page);
        await fillBase(page);
        await addChoice(page).click();
        await choiceInput(page, 1).fill('가짜 첫 보기');
        await choiceInput(page, 2).fill('가짜 지울 보기');
        await choiceInput(page, 3).fill('가짜 정답 보기');
        await correctBox(page, 3).check();
        await deleteChoice(page, 2).click();
        await expect(choiceInputs(page)).toHaveCount(2);
        await expect(choiceInput(page, 2)).toHaveValue('가짜 정답 보기');
        await expect(correctBox(page, 2)).toBeChecked();
        await expect(correctBox(page, 1)).not.toBeChecked();
        await createButton(page).click();
        await expectToast(page, CREATED_TOAST);
        const body = await lastBody('POST', `/studies/${S}/deeps`);
        expect(body[F.choices]).toEqual(['가짜 첫 보기', '가짜 정답 보기']);
        expect(body[F.correctChoiceIndexes]).toEqual([1]);
    });

    test('O/X: type·correctOx만(X면 false)', async ({ page }) => {
        await openCreate(page);
        await fillBase(page);
        await chooseType(page, 'O/X');
        await pick(page, '정답 X').click();
        await createButton(page).click();
        await expectToast(page, CREATED_TOAST);
        const body = await lastBody('POST', `/studies/${S}/deeps`);
        expectTypeBody(body, 'OX', [F.correctOx]);
        expect(body[F.correctOx]).toBe(false);
    });

    test('주관식: type·gradingGuide만, 코드: type·codeTemplate만', async ({ page }) => {
        await openCreate(page);
        await fillBase(page);
        await chooseType(page, '주관식');
        await guideInput(page).fill('가짜 가이드 키워드');
        await createButton(page).click();
        await expectToast(page, CREATED_TOAST);
        const body = await lastBody('POST', `/studies/${S}/deeps`);
        expectTypeBody(body, 'SUBJECTIVE', [F.gradingGuide]);
        expect(body[F.gradingGuide]).toBe('가짜 가이드 키워드');

        await openCreate(page);
        await fillBase(page);
        await chooseType(page, '코드 입력');
        await templateInput(page).fill('const fakeTemplate = 1;');
        await createButton(page).click();
        await expectToast(page, CREATED_TOAST);
        const code = await lastBody('POST', `/studies/${S}/deeps`);
        expectTypeBody(code, 'CODE', [F.codeTemplate]);
        expect(code[F.codeTemplate]).toBe('const fakeTemplate = 1;');
    });

    test('비운 가이드·템플릿은 보내지 않거나 빈 글', async ({ page }) => {
        await openCreate(page);
        await fillBase(page);
        await chooseType(page, '코드 입력');
        await createButton(page).click();
        await expectToast(page, CREATED_TOAST);
        const body = await lastBody('POST', `/studies/${S}/deeps`);
        expectTypeBody(body, 'CODE', [F.codeTemplate]);
        expect([undefined, '']).toContain(body[F.codeTemplate]);
    });

    test('유형을 바꿨다가 돌아오면 입력하던 값이 남아 있고, 보낼 때는 마지막 유형 값만', async ({ page }) => {
        await openCreate(page);
        await fillBase(page);
        await choiceInput(page, 1).fill('가짜 남을 보기 하나');
        await choiceInput(page, 2).fill('가짜 남을 보기 둘');
        await correctBox(page, 2).check();
        await chooseType(page, 'O/X');
        await pick(page, '정답 O').click();
        await chooseType(page, '주관식');
        await guideInput(page).fill('가짜 남을 가이드');
        await chooseType(page, '코드 입력');
        await templateInput(page).fill('const fakeKeep = 1;');

        await chooseType(page, '객관식');
        await expect(choiceInput(page, 1)).toHaveValue('가짜 남을 보기 하나');
        await expect(choiceInput(page, 2)).toHaveValue('가짜 남을 보기 둘');
        await expect(correctBox(page, 2)).toBeChecked();
        await chooseType(page, 'O/X');
        await expect.poll(() => isSelected(pick(page, '정답 O'))).toBe(true);
        await chooseType(page, '주관식');
        await expect(guideInput(page)).toHaveValue('가짜 남을 가이드');
        await chooseType(page, '코드 입력');
        await expect(templateInput(page)).toHaveValue('const fakeKeep = 1;');

        await chooseType(page, 'O/X');
        await createButton(page).click();
        await expectToast(page, CREATED_TOAST);
        const body = await lastBody('POST', `/studies/${S}/deeps`);
        expectTypeBody(body, 'OX', [F.correctOx]);
        expect(body[F.correctOx]).toBe(true);
    });
});

test.describe('8. 수정 화면에 저장된 값이 채워져 있다', () => {
    test('객관식: 보기·정답 체크·복수 정답', async ({ page }) => {
        await openEdit(page, quiz({ mine: true, choices: CHOICES.slice(0, 3), correct: [0, 2] }));
        expect(await selectedTypes(page)).toEqual(['객관식']);
        await expect(choiceInputs(page)).toHaveCount(3);
        for (const [i, c] of CHOICES.slice(0, 3).entries()) await expect(choiceInput(page, i + 1)).toHaveValue(c);
        await expect(correctBox(page, 1)).toBeChecked();
        await expect(correctBox(page, 2)).not.toBeChecked();
        await expect(correctBox(page, 3)).toBeChecked();
        await expect(text(page, MULTI)).toHaveCount(1);
    });

    test('O/X: 저장된 정답이 선택', async ({ page }) => {
        await openEdit(page, quiz({ type: 'OX', mine: true, ox: false }));
        expect(await selectedTypes(page)).toEqual(['O/X']);
        await expect.poll(() => isSelected(pick(page, '정답 X'))).toBe(true);
        expect(await isSelected(pick(page, '정답 O'))).toBe(false);
    });

    test('주관식: 가이드, 코드: 템플릿', async ({ page }) => {
        await openEdit(page, quiz({ type: 'SUBJECTIVE', mine: true, guide: '가짜 저장된 가이드' }));
        expect(await selectedTypes(page)).toEqual(['주관식']);
        await expect(guideInput(page)).toHaveValue('가짜 저장된 가이드');

        await openEdit(page, quiz({ type: 'CODE', mine: true, template: CODE_TEMPLATE }));
        expect(await selectedTypes(page)).toEqual(['코드 입력']);
        await expect(templateInput(page)).toHaveValue(CODE_TEMPLATE);
    });

    test('유형이 없는 기존 문제는 주관식으로 선택', async ({ page }) => {
        await openEdit(page, quiz({ type: null, mine: true }), false);
        expect(await selectedTypes(page)).toEqual(['주관식']);
        await expect(guideInput(page)).toHaveValue('');
    });

    test('수정 저장 본문도 고른 유형의 값만(객관식 정답 바꾸기)', async ({ page }) => {
        await openEdit(page, quiz({ mine: true, choices: CHOICES.slice(0, 2), correct: [0] }));
        await correctBox(page, 1).uncheck();
        await correctBox(page, 2).check();
        await saveButton(page).click();
        await expectToast(page, UPDATED_TOAST);
        const body = await lastBody('PATCH', `/studies/${S}/deeps/${Q}`);
        expectTypeBody(body, 'MULTIPLE_CHOICE', MC_ONLY);
        expect(body[F.choices]).toEqual(CHOICES.slice(0, 2));
        expect(body[F.correctChoiceIndexes]).toEqual([1]);
    });

    test('답변이 있으면 수정할 수 없다(지금 규칙)', async ({ page }) => {
        await open(page, { q: quiz({ mine: true }), answers: [mcAnswer('a-1', 'user-3', '다른멤버가', [1])] });
        const locked = cardOf(page, MANAGE_HEADING).getByRole('button', { name: '풀이자가 있어 수정 불가', exact: true });
        await expect(locked).toBeDisabled();
        await expect(page.getByRole('button', { name: EDIT_HEADING, exact: true })).toHaveCount(0);
    });
});

// ═════════════════════════════════════════════════════════════
// 풀이(마감 전)
// ═════════════════════════════════════════════════════════════
/** 제목 위 태그: 보이는 정확한 글이고 h1보다 위 */
async function expectTagAbove(page: Page, tag: string) {
    const el = text(page, tag).first();
    await expect(el, `태그 ${tag}`).toBeVisible();
    expect((await box(el)).y, `${tag}는 제목 위`).toBeLessThan((await box(h1(page))).y);
}

test.describe('9. 제목 위 유형 태그와 [복수 정답] 배지', () => {
    for (const [type, tag] of [
        ['MULTIPLE_CHOICE', '객관식'],
        ['OX', 'O/X'],
        ['SUBJECTIVE', '주관식'],
        ['CODE', '코드'],
    ] as const) {
        test(`${tag}`, async ({ page }) => {
            await open(page, { q: quiz({ type }) });
            await expectTagAbove(page, tag);
            for (const other of TAGS.filter((t) => t !== tag)) await expect(text(problemArea(page), other), `${other} 없음`).toHaveCount(0);
            await expect(text(page, MULTI), '복수 정답 아님').toHaveCount(0);
        });
    }

    test('복수 정답 객관식이면 [복수 정답] 배지도 제목 위', async ({ page }) => {
        await open(page, { q: quiz({ correct: [1, 2] }) });
        await expectTagAbove(page, '객관식');
        await expectTagAbove(page, MULTI);
    });
});

/** 문제 h1이 든 영역(h1 위 태그까지 들어오는 가장 가까운 조상) */
const problemArea = (page: Page) => h1(page).locator('xpath=ancestor::*[.//time or .//*[normalize-space(.)="마감된 문제"]][1]');

test.describe('10. 객관식 풀이: 1~5 번호 보기(조건 A), 하나/여러 개 고르기, 골라야 제출', () => {
    test('정답 하나: 보기 넷이 1~4, 하나만 고를 수 있고, 고르기 전 제출 불가, 본문 { selectedChoiceIndexes }', async ({ page }) => {
        await open(page, { q: quiz({ correct: [1] }) });
        await expect(editors(page), '편집기 없음').toHaveCount(0);
        for (const [i, c] of CHOICES.entries()) {
            const o = option(page, c);
            await expect(o, c).toHaveCount(1);
            const label = await o.evaluate((el) => ((el.closest('label') ?? el.parentElement) as HTMLElement).innerText.trim());
            expect(label, `${c} 앞 표시`).toMatch(new RegExp(`^${i + 1}(?!\\d)`));
        }
        await expect(answerSubmit(page), '고르기 전').toBeDisabled();
        await choose(page, CHOICES[0]);
        await expect(option(page, CHOICES[0])).toBeChecked();
        await choose(page, CHOICES[2]);
        await expect(option(page, CHOICES[2])).toBeChecked();
        await expect(option(page, CHOICES[0]), '하나만').not.toBeChecked();
        await expect(answerSubmit(page)).toBeEnabled();
        await answerSubmit(page).click();
        await expectToast(page, SUBMITTED_TOAST);
        const body = await lastBody('POST', `/studies/${S}/deeps/${Q}/answers`);
        expect(body).toEqual({ [F.selectedChoiceIndexes]: [2] });
    });

    test('복수 정답: 여러 개를 고를 수 있고, 모두 풀면 제출 불가', async ({ page }) => {
        await open(page, { q: quiz({ correct: [1, 2] }) });
        await expect(answerSubmit(page)).toBeDisabled();
        await choose(page, CHOICES[1]);
        await choose(page, CHOICES[3]);
        await expect(option(page, CHOICES[1])).toBeChecked();
        await expect(option(page, CHOICES[3])).toBeChecked();
        await expect(answerSubmit(page)).toBeEnabled();
        await choose(page, CHOICES[1]);
        await choose(page, CHOICES[3]);
        await expect(option(page, CHOICES[1])).not.toBeChecked();
        await expect(answerSubmit(page), '모두 풂').toBeDisabled();
        await choose(page, CHOICES[0]);
        await choose(page, CHOICES[2]);
        await answerSubmit(page).click();
        await expectToast(page, SUBMITTED_TOAST);
        const body = await lastBody('POST', `/studies/${S}/deeps/${Q}/answers`);
        expect(Object.keys(body)).toEqual([F.selectedChoiceIndexes]);
        expect([...(body[F.selectedChoiceIndexes] as number[])].sort()).toEqual([0, 2]);
    });

    test('보기 다섯이면 5까지', async ({ page }) => {
        const five = [...CHOICES, '가짜 보기 다섯째'];
        await open(page, { q: quiz({ choices: five, correct: [4] }) });
        const label = await option(page, five[4]).evaluate((el) => ((el.closest('label') ?? el.parentElement) as HTMLElement).innerText.trim());
        expect(label).toMatch(/^5(?!\d)/);
    });
});

test.describe('11. O/X 풀이: 큰 O·X 버튼, 눌림 상태, 골라야 제출', () => {
    test('고르기 전 제출 불가, O를 누르면 O만 눌림, 본문 { selectedOx: true }', async ({ page }) => {
        await open(page, { q: quiz({ type: 'OX' }) });
        const o = pick(page, 'O');
        const x = pick(page, 'X');
        await expect(o).toHaveCount(1);
        await expect(x).toHaveCount(1);
        expect(await isSelected(o)).toBe(false);
        expect(await isSelected(x)).toBe(false);
        await expect(answerSubmit(page)).toBeDisabled();
        await x.click();
        await expect.poll(() => isSelected(x)).toBe(true);
        await o.click();
        await expect.poll(() => isSelected(o)).toBe(true);
        expect(await isSelected(x), 'O를 고르면 X는 풀림').toBe(false);
        const ob = await box(o);
        expect(ob.height, '큰 버튼(44px 이상)').toBeGreaterThanOrEqual(44);
        await answerSubmit(page).click();
        await expectToast(page, SUBMITTED_TOAST);
        expect(await lastBody('POST', `/studies/${S}/deeps/${Q}/answers`)).toEqual({ [F.selectedOx]: true });
    });
});

test.describe('12. 주관식 풀이는 지금 답변 편집기 그대로', () => {
    test('"답변 작성" 편집기, 본문 { content }', async ({ page }) => {
        await open(page, { q: quiz({ type: 'SUBJECTIVE' }) });
        await expect(editors(page)).toHaveCount(1);
        await expect(page.getByLabel(WRITE_HEADING, { exact: true })).toHaveCount(1);
        await expect(option(page, CHOICES[0])).toHaveCount(0);
        await typeInEditor(page, editors(page), '가짜 주관식 답');
        await answerSubmit(page).click();
        await expectToast(page, SUBMITTED_TOAST);
        const body = await lastBody('POST', `/studies/${S}/deeps/${Q}/answers`);
        expect(Object.keys(body)).toEqual([F.content]);
        expect(body[F.content]).toContain('가짜 주관식 답');
    });
});

test.describe('13. 코드 풀이: 템플릿이 채워진 고정폭 입력칸, Tab은 다음 요소로', () => {
    test('템플릿 값, 고정폭, Tab을 눌러도 글이 그대로이고 포커스가 나간다, 본문 { content }', async ({ page }) => {
        await open(page, { q: quiz({ type: 'CODE', template: CODE_TEMPLATE }) });
        await expect(editors(page), '편집기 없음').toHaveCount(0);
        const input = codeInput(page);
        await expect(input).toHaveCount(1);
        await expect(input).toHaveValue(CODE_TEMPLATE);
        const font = await input.evaluate((el) => getComputedStyle(el).fontFamily);
        expect(font).toMatch(/mono|courier|consolas|menlo|monaco/i);
        await input.focus();
        await page.keyboard.press('End');
        await page.keyboard.press('Tab');
        await expect(input).not.toBeFocused();
        await expect(input, '들여쓰기 안 됨').toHaveValue(CODE_TEMPLATE);
        await input.focus();
        await page.keyboard.press('ControlOrMeta+End');
        await page.keyboard.type('\n// 가짜 풀이');
        await answerSubmit(page).click();
        await expectToast(page, SUBMITTED_TOAST);
        const body = await lastBody('POST', `/studies/${S}/deeps/${Q}/answers`);
        expect(Object.keys(body)).toEqual([F.content]);
        expect(body[F.content]).toBe(`${CODE_TEMPLATE}\n// 가짜 풀이`);
    });
});

test.describe('14. 제출한 뒤 다시 들어오면 고른 것·쓴 것이 그대로, 수정도 된다', () => {
    test('객관식: 내 답변에 고른 보기, 수정하기를 누르면 그 보기가 선택, 바꿔 저장하면 PATCH { selectedChoiceIndexes }', async ({ page }) => {
        await open(page, { q: quiz({ correct: [1] }), answers: [mcAnswer('a-me', ME.id, ME.nickname, [3], 30)] });
        const mine = cardOf(page, MY_HEADING);
        await expect(mine.getByText(CHOICES[3]).first()).toBeVisible();
        await clickUntilVisible(page.getByRole('button', { name: EDIT_ANSWER, exact: true }), option(page, CHOICES[0]));
        await expect(option(page, CHOICES[3])).toBeChecked();
        await choose(page, CHOICES[0]);
        await answerSubmit(page).click();
        await expectToast(page, UPDATED_ANSWER_TOAST);
        expect(await lastBody('PATCH', `/studies/${S}/deeps/${Q}/answers/me`)).toEqual({ [F.selectedChoiceIndexes]: [0] });
        await page.reload();
        await expect(cardOf(page, MY_HEADING).getByText(CHOICES[0]).first()).toBeVisible();
    });

    test('O/X: 제출 뒤 새로 열어도 고른 O/X가 보이고 수정하기에서 눌려 있다', async ({ page }) => {
        await open(page, { q: quiz({ type: 'OX' }) });
        await pick(page, 'X').click();
        await answerSubmit(page).click();
        await expectToast(page, SUBMITTED_TOAST);
        await page.reload();
        await expect(h2(page, MY_HEADING)).toBeVisible();
        await waitHydrated(h1(page));
        expect(await visibleText(cardOf(page, MY_HEADING))).toMatch(/(^|\s)X(\s|$)/);
        await clickUntilVisible(page.getByRole('button', { name: EDIT_ANSWER, exact: true }), pick(page, 'O'));
        await expect.poll(() => isSelected(pick(page, 'X'))).toBe(true);
        expect(await isSelected(pick(page, 'O'))).toBe(false);
    });

    test('코드: 제출한 코드가 보이고 수정하기에서 채워져 있다', async ({ page }) => {
        const code = 'const fakeSubmitted = 42;';
        await open(page, { q: quiz({ type: 'CODE' }), answers: [answer({ id: 'a-me', authorId: ME.id, nickname: ME.nickname, content: code })] });
        await expect(cardOf(page, MY_HEADING).getByText(code).first()).toBeVisible();
        await clickUntilVisible(page.getByRole('button', { name: EDIT_ANSWER, exact: true }), codeInput(page));
        await expect(codeInput(page)).toHaveValue(code);
    });
});

test.describe('15. 마감 순간 고른 것이 있고 제출하지 않았으면 한 번 자동 제출', () => {
    test('객관식: 고른 보기를 POST 한 번, 공개 뒤 결과 배지가 새로고침 없이 보인다', async ({ page }) => {
        test.setTimeout(60_000);
        await open(page, { q: quiz({ correct: [1], expiresIn: 15 * SEC }) });
        await page.evaluate(() => ((window as unknown as { __qaMark: number }).__qaMark = 1));
        await choose(page, CHOICES[1]);
        await expect(text(page, CLOSED)).toHaveCount(1, { timeout: 25_000 });
        await expect(text(myHeaderRow(page), CORRECT), '결과 배지').toHaveCount(1, { timeout: 10_000 });
        await page.waitForTimeout(2_000);
        expect(await lastBody('POST', `/studies/${S}/deeps/${Q}/answers`)).toEqual({ [F.selectedChoiceIndexes]: [1] });
        expect(await backendCalls('PATCH', `/studies/${S}/deeps/${Q}/answers/me`)).toEqual([]);
        expect(await page.evaluate(() => (window as unknown as { __qaMark?: number }).__qaMark), '새로고침 없음').toBe(1);
    });

    test('O/X: 고른 것을 POST 한 번', async ({ page }) => {
        test.setTimeout(60_000);
        await open(page, { q: quiz({ type: 'OX', ox: true, expiresIn: 12 * SEC }) });
        await pick(page, 'X').click();
        await expect(text(page, CLOSED)).toHaveCount(1, { timeout: 25_000 });
        await expect(text(myHeaderRow(page), INCORRECT)).toHaveCount(1, { timeout: 10_000 });
        await page.waitForTimeout(2_000);
        expect(await lastBody('POST', `/studies/${S}/deeps/${Q}/answers`)).toEqual({ [F.selectedOx]: false });
    });

    test('코드: 템플릿을 고친 글을 POST 한 번, "채점 대기"', async ({ page }) => {
        test.setTimeout(60_000);
        await open(page, { q: quiz({ type: 'CODE', expiresIn: 12 * SEC }) });
        await codeInput(page).focus();
        await page.keyboard.press('ControlOrMeta+End');
        await page.keyboard.type('\n// 가짜 자동 제출');
        await expect(text(page, CLOSED)).toHaveCount(1, { timeout: 25_000 });
        await expect(text(myHeaderRow(page), PENDING)).toHaveCount(1, { timeout: 10_000 });
        await page.waitForTimeout(2_000);
        const body = await lastBody('POST', `/studies/${S}/deeps/${Q}/answers`);
        expect(body).toEqual({ [F.content]: `${CODE_TEMPLATE}\n// 가짜 자동 제출` });
    });

    test('객관식에서 아무것도 고르지 않았으면 요청이 없다', async ({ page }) => {
        test.setTimeout(60_000);
        await open(page, { q: quiz({ expiresIn: 10 * SEC }) });
        await expect(text(page, CLOSED)).toHaveCount(1, { timeout: 25_000 });
        await page.waitForTimeout(3_000);
        expect(await backendCalls('POST', `/studies/${S}/deeps/${Q}/answers`)).toEqual([]);
        expect(await backendCalls('PATCH', `/studies/${S}/deeps/${Q}/answers/me`)).toEqual([]);
    });
});

// ─── 16 ─────────────────────────────────────────────────────────
const LEAKS: [string, RegExp][] = [
    ['정답 보기 값', /correctChoiceIndexes\\*"\s*:\s*\[/],
    ['O/X 정답 값', /correctOx\\*"\s*:\s*(true|false)/],
    ['결과 값', /(myResult|[^A-Za-z]result)\\*"\s*:\s*\\*"/],
    ['결과 글', /\b(CORRECT|INCORRECT|PENDING)\b/],
    ['자동 채점 표시', /gradedBy\\*"\s*:\s*\\*"/],
    ['출제자 가이드', new RegExp(GUIDE_SECRET)],
];

/** 브라우저가 받은 앱 응답(HTML·RSC·JSON) 글을 모은다 */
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

/** script·style을 뺀 문서 글(숨긴 글 포함) */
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

async function expectNoLeak(page: Page, read: () => Promise<{ url: string; body: string }[]>) {
    const got = await read();
    expect(got.length, '응답을 모음').toBeGreaterThan(0);
    for (const { url, body } of got) {
        for (const [name, re] of LEAKS) expect(body, `${url}에 ${name}`).not.toMatch(re);
    }
    // 조건 D의 마감 전 안내 문구는 결과가 아니므로 뺀다.
    const dom = (await domText(page)).replaceAll(MULTI, '').replaceAll(SOLVER_AUTO_NOTE, '').replaceAll(CREATOR_AUTO_NOTE, '');
    expect(dom, '화면에 결과 배지 글').not.toMatch(/(^|[\s·[(])(정답|오답|채점 대기)($|[\s·\])])/);
    expect(dom, '화면에 자동 채점').not.toContain('자동 채점');
    expect(dom, '화면에 가이드').not.toContain(GUIDE_SECRET);
}

test.describe('16. 마감 전 풀이자 화면과 응답 어디에도 정답·결과가 없다', () => {
    test('객관식(복수 정답) 제출한 풀이자: 열기·새로 열기·수정 화면', async ({ page }) => {
        const read = collectAppResponses(page);
        await open(page, {
            q: quiz({ correct: [1, 2] }),
            answers: [mcAnswer('a-me', ME.id, ME.nickname, [1], 30), mcAnswer('a-1', 'user-3', '다른멤버가', [1, 2])],
        });
        await expect(h2(page, MY_HEADING)).toBeVisible();
        await page.reload();
        await expect(h2(page, MY_HEADING)).toBeVisible();
        await waitHydrated(h1(page));
        await clickUntilVisible(page.getByRole('button', { name: EDIT_ANSWER, exact: true }), option(page, CHOICES[0]));
        await page.waitForTimeout(1_000);
        await expectNoLeak(page, read);
    });

    test('O/X 미제출 풀이자: 열기, 골라 제출하기', async ({ page }) => {
        const read = collectAppResponses(page);
        await open(page, { q: quiz({ type: 'OX', ox: true }), answers: [oxAnswer('a-1', 'user-3', '다른멤버가', true)] });
        await pick(page, 'O').click();
        await answerSubmit(page).click();
        await expectToast(page, SUBMITTED_TOAST);
        await page.waitForTimeout(1_000);
        await expectNoLeak(page, read);
    });

    test('주관식 풀이자: 출제자 가이드가 없다', async ({ page }) => {
        const read = collectAppResponses(page);
        await open(page, { q: quiz({ type: 'SUBJECTIVE', guide: GUIDE_SECRET }) });
        await page.waitForTimeout(1_000);
        await expectNoLeak(page, read);
    });

    test('출제자(마감 전): 결과 값·결과 배지가 없다(등록한 정답은 보여도 된다)', async ({ page }) => {
        const read = collectAppResponses(page);
        await open(page, {
            q: quiz({ mine: true, correct: [1] }),
            answers: [mcAnswer('a-1', 'user-3', '다른멤버가', [1]), mcAnswer('a-2', 'user-4', '다른멤버나', [0])],
        });
        await expect(cardOf(page, SUBMISSIONS_HEADING).getByText('다른멤버나', { exact: true }).first()).toBeVisible();
        await page.waitForTimeout(1_000);
        const got = await read();
        for (const { url, body } of got) {
            for (const [name, re] of LEAKS.filter(([n]) => ['결과 값', '결과 글', '자동 채점 표시'].includes(n))) {
                expect(body, `${url}에 ${name}`).not.toMatch(re);
            }
        }
        const submissions = await visibleText(cardOf(page, SUBMISSIONS_HEADING));
        expect(submissions).not.toMatch(/오답|채점 대기|자동 채점/);
    });
});

// ═════════════════════════════════════════════════════════════
// 결과(마감 뒤)
// ═════════════════════════════════════════════════════════════
/** h2 "내 답변"이 든 줄(배지가 같은 줄에 있다) */
const myHeaderRow = (page: Page) => h2(page, MY_HEADING).first().locator('xpath=..');

test.describe('17. 풀이자 내 답변 카드', () => {
    test('객관식 오답: "오답"(✕ 없음), 번호 글머리, 정답·고른 보기는 색과 보조기기 글로만(칩 없음)', async ({ page }) => {
        await open(page, {
            q: expired({ correct: [1, 2] }),
            answers: [mcAnswer('a-me', ME.id, ME.nickname, [1], 90), mcAnswer('a-1', 'user-3', '다른멤버가', [1, 2], 80)],
        });
        const row = myHeaderRow(page);
        await expect(text(row, INCORRECT)).toHaveCount(1);
        await expect(text(row, CORRECT)).toHaveCount(0);
        const badges = await iconsIn(row, /^오답$/);
        expect(badges.length, '오답 배지').toBeGreaterThan(0);
        expect(badges, '오답 배지에 ✕ 아이콘 없음(조건 E)').not.toContain(true);
        const card = cardOf(page, MY_HEADING);
        await expectMarks(lineOf(card, CHOICES[1]), '2번(정답·내 선택)', { correct: true, mine: true });
        await expectMarks(lineOf(card, CHOICES[2]), '3번(정답)', { correct: true, mine: false });
        await expectMarks(lineOf(card, CHOICES[0]), '1번(표시 없음)', { correct: false, mine: false });
        const plain = await toneOf(lineOf(card, CHOICES[0]));
        expect(await toneOf(lineOf(card, CHOICES[1])), '정답·고른 줄 색').not.toBe(plain);
        expect(await toneOf(lineOf(card, CHOICES[2])), '정답 줄 색').not.toBe(plain);
        for (const [i, c] of CHOICES.entries()) await expectNumbered(lineOf(card, c), i);
        await expectNoLetters(card, '내 답변 카드');
    });

    test('객관식 오답에서 정답이 아닌 보기를 고르면 그 줄도 색으로 구분(칩 없음)', async ({ page }) => {
        await open(page, { q: expired({ correct: [1] }), answers: [mcAnswer('a-me', ME.id, ME.nickname, [3], 90)] });
        const card = cardOf(page, MY_HEADING);
        await expectMarks(lineOf(card, CHOICES[3]), '4번(내 선택·오답)', { correct: false, mine: true });
        await expectMarks(lineOf(card, CHOICES[1]), '2번(정답)', { correct: true, mine: false });
        const plain = await toneOf(lineOf(card, CHOICES[0]));
        expect(await toneOf(lineOf(card, CHOICES[3])), '고른 오답 줄 색').not.toBe(plain);
        expect(await toneOf(lineOf(card, CHOICES[3])), '고른 오답 줄과 정답 줄 색이 다르다').not.toBe(await toneOf(lineOf(card, CHOICES[1])));
    });

    test('객관식 정답: "정답" 배지', async ({ page }) => {
        await open(page, { q: expired({ correct: [3] }), answers: [mcAnswer('a-me', ME.id, ME.nickname, [3], 90)] });
        await expect(text(myHeaderRow(page), CORRECT)).toHaveCount(1);
        await expect(text(myHeaderRow(page), INCORRECT)).toHaveCount(0);
        const badges = await iconsIn(myHeaderRow(page), /^정답$/);
        expect(badges.length, '정답 배지').toBeGreaterThan(0);
        expect(badges, '정답 배지 ✓ 없음(#175 조건 1)').not.toContain(true);
        await expectMarks(lineOf(cardOf(page, MY_HEADING), CHOICES[3]), '4번(정답·내 선택)', { correct: true, mine: true });
    });

    test('O/X: 배지, 정답·고른 칸은 색과 보조기기 글로만(칩 없음), 오답 배지 ✕ 없음', async ({ page }) => {
        await open(page, { q: expired({ type: 'OX', ox: true }), answers: [oxAnswer('a-me', ME.id, ME.nickname, false, 90)] });
        await expect(text(myHeaderRow(page), INCORRECT)).toHaveCount(1);
        expect(await iconsIn(myHeaderRow(page), /^오답$/), '오답 배지 ✕ 없음').not.toContain(true);
        let card = cardOf(page, MY_HEADING);
        await expectMarks(oxCellOf(card, 'O'), 'O(정답)', { correct: true, mine: false });
        await expectMarks(oxCellOf(card, 'X'), 'X(내 선택)', { correct: false, mine: true });
        expect(await toneOf(oxCellOf(card, 'O')), 'O·X 칸 색이 다르다').not.toBe(await toneOf(oxCellOf(card, 'X')));

        await open(page, { q: expired({ type: 'OX', ox: false }), answers: [oxAnswer('a-me', ME.id, ME.nickname, false, 90)] });
        await expect(text(myHeaderRow(page), CORRECT)).toHaveCount(1);
        card = cardOf(page, MY_HEADING);
        await expectMarks(oxCellOf(card, 'X'), 'X(정답·내 선택)', { correct: true, mine: true });
        await expectMarks(oxCellOf(card, 'O'), 'O(표시 없음)', { correct: false, mine: false });
        expect(await toneOf(oxCellOf(card, 'X')), 'X 칸 색').not.toBe(await toneOf(oxCellOf(card, 'O')));
    });

    for (const type of ['SUBJECTIVE', 'CODE'] as const) {
        test(`${type === 'CODE' ? '코드' : '주관식'}: "채점 대기"`, async ({ page }) => {
            await open(page, { q: expired({ type }), answers: [textAnswer('a-me', ME.id, ME.nickname, '가짜 내 글 답변', 90)] });
            await expect(text(myHeaderRow(page), PENDING)).toHaveCount(1);
            await expect(text(myHeaderRow(page), CORRECT)).toHaveCount(0);
            await expect(text(myHeaderRow(page), INCORRECT)).toHaveCount(0);
        });
    }

    test('제출하지 않은 객관식: "제출한 답변이 없어요."와 정답 보기 표시(결정 12-09), 결과 배지 없음', async ({ page }) => {
        await open(page, { q: expired({ correct: [2] }), answers: [mcAnswer('a-1', 'user-3', '다른멤버가', [2], 80)] });
        const card = cardOf(page, MY_HEADING);
        await expect(text(card, NO_MY_ANSWER)).toHaveCount(1);
        await expectMarks(lineOf(card, CHOICES[2]), '3번(정답)', { correct: true, mine: false });
        await expectMarks(lineOf(card, CHOICES[0]), '1번(표시 없음)', { correct: false, mine: false });
        expect(await toneOf(lineOf(card, CHOICES[2])), '정답 줄 색').not.toBe(await toneOf(lineOf(card, CHOICES[0])));
        await expectNumbered(lineOf(card, CHOICES[2]), 2);
        await expect(text(myHeaderRow(page), INCORRECT)).toHaveCount(0);
    });

    test('제출한 풀이자가 보는 중에 마감되면(공개는 2초 뒤) 새로고침 없이 결과·해설', async ({ page }) => {
        test.setTimeout(60_000);
        await open(page, {
            q: quiz({ type: 'OX', ox: true, expiresIn: 12 * SEC }),
            answers: [oxAnswer('a-me', ME.id, ME.nickname, true, 30), oxAnswer('a-1', 'user-3', '다른멤버가', false, 20)],
        });
        await page.evaluate(() => ((window as unknown as { __qaMark: number }).__qaMark = 1));
        await expect(text(page, CLOSED)).toHaveCount(1, { timeout: 25_000 });
        await expect(text(myHeaderRow(page), CORRECT)).toHaveCount(1, { timeout: 10_000 });
        await expect(page.getByText(SOLUTION).first()).toBeVisible({ timeout: 10_000 });
        const members = cardOf(page, MEMBERS_HEADING);
        await expect(text(itemOf(members, '다른멤버가', INCORRECT), INCORRECT)).toHaveCount(1, { timeout: 10_000 });
        expect(await page.evaluate(() => (window as unknown as { __qaMark?: number }).__qaMark), '새로고침 없음').toBe(1);
    });
});

test.describe('18. 멤버 답변 카드: 결과 배지와 고른 보기·O/X', () => {
    test('객관식: 항목마다 "정답"/"오답"(✕ 없음)과 번호 글머리의 고른 보기 글', async ({ page }) => {
        await open(page, {
            q: expired({ correct: [1] }),
            answers: [
                mcAnswer('a-me', ME.id, ME.nickname, [1], 90),
                mcAnswer('a-1', 'user-3', '다른멤버가', [1], 80),
                mcAnswer('a-2', 'user-4', '다른멤버나', [3], 70),
            ],
        });
        const card = cardOf(page, MEMBERS_HEADING);
        const a = itemOf(card, '다른멤버가', CHOICES[1]);
        const b = itemOf(card, '다른멤버나', CHOICES[3]);
        await expect(text(a, CORRECT)).toHaveCount(1);
        await expect(text(a, INCORRECT)).toHaveCount(0);
        await expect(text(b, INCORRECT)).toHaveCount(1);
        await expect(text(b, CORRECT)).toHaveCount(0);
        await expect(a).toContainText(CHOICES[1]);
        await expect(b).toContainText(CHOICES[3]);
        await expect(text(itemOf(card, ME.nickname, CHOICES[1]), CORRECT), '맨 위 내 답변 항목도').toHaveCount(1);
        // 조건 A: 고른 보기 글머리는 번호
        await expectNumbered(lineOf(a, CHOICES[1]), 1);
        await expectNumbered(lineOf(b, CHOICES[3]), 3);
        await expectNoLetters(card, '멤버 답변 카드');
        // 조건 E: 오답 배지 ✕ 없음. #175 조건 1: 정답 배지 ✓도 없음
        const wrong = await iconsIn(b, /^오답$/);
        expect(wrong.length, '오답 배지').toBeGreaterThan(0);
        expect(wrong, '오답 배지 ✕ 없음').not.toContain(true);
        expect(await iconsIn(a, /^정답$/), '정답 배지 ✓ 없음(#175 조건 1)').not.toContain(true);
    });

    test('O/X: 항목마다 배지와 고른 O/X', async ({ page }) => {
        await open(page, {
            q: expired({ type: 'OX', ox: false }),
            answers: [oxAnswer('a-1', 'user-3', '다른멤버가', false, 80), oxAnswer('a-2', 'user-4', '다른멤버나', true, 70)],
        });
        const card = cardOf(page, MEMBERS_HEADING);
        const a = itemOf(card, '다른멤버가', CORRECT);
        const b = itemOf(card, '다른멤버나', INCORRECT);
        await expect(text(a, CORRECT)).toHaveCount(1);
        await expect(text(b, INCORRECT)).toHaveCount(1);
        expect(await visibleText(a)).toMatch(/(^|\s)X(\s|$)/);
        expect(await visibleText(b)).toMatch(/(^|\s)O(\s|$)/);
    });

    test('주관식: 항목마다 "채점 대기"', async ({ page }) => {
        await open(page, {
            q: expired({ type: 'SUBJECTIVE' }),
            answers: [textAnswer('a-1', 'user-3', '다른멤버가', '가짜 멤버 글 가', 80)],
        });
        const item = itemOf(cardOf(page, MEMBERS_HEADING), '다른멤버가', '가짜 멤버 글 가');
        await expect(text(item, PENDING)).toHaveCount(1);
    });
});

test.describe('19. 출제자 제출 현황과 관리 카드', () => {
    // #175 조건 4: 객관식·O/X는 보기 중심 새 모양. 마감 전에는 정답 표시 없음.
    test('마감 전: 객관식은 보기마다 고른 멤버(번호 글머리), O/X는 O·X 카드', async ({ page }) => {
        await open(page, {
            q: quiz({ mine: true, correct: [1] }),
            answers: [mcAnswer('a-1', 'user-3', '다른멤버가', [1]), mcAnswer('a-2', 'user-4', '다른멤버나', [0, 3])],
        });
        const card = cardOf(page, SUBMISSIONS_HEADING);
        await expectSubmissionsHead(card, 2);
        const first = await expectChoiceCard(card, CHOICES[0], ['다른멤버나'], ['다른멤버가']);
        const second = await expectChoiceCard(card, CHOICES[1], ['다른멤버가'], ['다른멤버나']);
        await expectChoiceCard(card, CHOICES[2], []);
        await expectChoiceCard(card, CHOICES[3], ['다른멤버나'], ['다른멤버가']);
        // 조건 A: 보기 글머리는 번호
        await expectNumbered(first, 0);
        await expectNumbered(second, 1);
        await expectNoLetters(card, '제출 현황');
        await expectCorrectMark(second, '마감 전 정답 보기', false);
        await expectNotListShape(card);

        await open(page, { q: quiz({ type: 'OX', mine: true }), answers: [oxAnswer('a-1', 'user-3', '다른멤버가', false)] });
        const ox = cardOf(page, SUBMISSIONS_HEADING);
        await expectOxCard(ox, 'O', [], 1, ['다른멤버가']);
        await expectOxCard(ox, 'X', ['다른멤버가'], 1);
    });

    test('마감 뒤 객관식: 정답 보기에만 녹색과 "정답"(아이콘 없음), "풀이 기간 종료"와 자동 채점 안내', async ({ page }) => {
        await open(page, {
            q: expired({ mine: true, correct: [1] }),
            answers: [mcAnswer('a-1', 'user-3', '다른멤버가', [1], 80), mcAnswer('a-2', 'user-4', '다른멤버나', [2], 70)],
        });
        const card = cardOf(page, SUBMISSIONS_HEADING);
        await expectCorrectMark(await expectChoiceCard(card, CHOICES[1], ['다른멤버가']), '정답 보기', true);
        await expectCorrectMark(await expectChoiceCard(card, CHOICES[2], ['다른멤버나']), '오답 보기', false);
        await expectNumbered(await expectChoiceCard(card, CHOICES[2], ['다른멤버나']), 2);
        await expectNotListShape(card);
        const manage = cardOf(page, MANAGE_HEADING);
        await expect(text(manage, ENDED_BOX)).toHaveCount(1);
        await expect(text(manage, AUTO_GRADED_NOTE)).toHaveCount(1);
        await expect(text(manage, CREATOR_AUTO_NOTE), '마감 전 안내는 마감 뒤 없음').toHaveCount(0);
    });

    test('마감 뒤 O/X: 정답 카드에 녹색과 "정답", 자동 채점 안내', async ({ page }) => {
        await open(page, { q: expired({ type: 'OX', mine: true, ox: true }), answers: [oxAnswer('a-1', 'user-3', '다른멤버가', true, 80)] });
        const card = cardOf(page, SUBMISSIONS_HEADING);
        await expectCorrectMark(await expectOxCard(card, 'O', ['다른멤버가'], 1), 'O(정답)', true);
        await expectCorrectMark(await expectOxCard(card, 'X', [], 1), 'X', false);
        await expect(text(cardOf(page, MANAGE_HEADING), AUTO_GRADED_NOTE)).toHaveCount(1);
    });

    // 공개 시점이 마감 + 2초라, 마감 순간 다시 읽은 답변 목록에는 결과가 아직 없다(출제자도 공개 전 result null).
    test('출제자가 보는 중에 마감되면(공개는 2초 뒤) 새로고침 없이 정답 보기에 "정답"', async ({ page }) => {
        test.setTimeout(60_000);
        await open(page, { q: quiz({ mine: true, correct: [1], expiresIn: 12 * SEC }), answers: [mcAnswer('a-1', 'user-3', '다른멤버가', [1])] });
        const card = cardOf(page, SUBMISSIONS_HEADING);
        await expectCorrectMark(await expectChoiceCard(card, CHOICES[1], ['다른멤버가']), '마감 전', false);
        await page.evaluate(() => ((window as unknown as { __qaMark: number }).__qaMark = 1));
        await expect(text(page, CLOSED)).toHaveCount(1, { timeout: 25_000 });
        await expect(text(cardOf(page, MANAGE_HEADING), ENDED_BOX)).toHaveCount(1);
        await expect(text(choiceCardOf(page, CHOICES[1], '다른멤버가'), CORRECT)).toHaveCount(1, { timeout: 10_000 });
        await expectCorrectMark(choiceCardOf(page, CHOICES[1], '다른멤버가'), '마감 뒤', true);
        expect(await page.evaluate(() => (window as unknown as { __qaMark?: number }).__qaMark), '새로고침 없음').toBe(1);
    });

    for (const type of ['SUBJECTIVE', 'CODE'] as const) {
        test(`마감 뒤 ${type === 'CODE' ? '코드' : '주관식'}: "채점 대기", 자동 채점 안내 없음`, async ({ page }) => {
            await open(page, { q: expired({ type, mine: true }), answers: [textAnswer('a-1', 'user-3', '다른멤버가', '가짜 제출 글', 80)] });
            const card = cardOf(page, SUBMISSIONS_HEADING);
            await expect(text(itemOf(card, '다른멤버가', '가짜 제출 글'), PENDING)).toHaveCount(1);
            expect(await visibleText(card)).not.toContain('자동 채점');
            const manage = cardOf(page, MANAGE_HEADING);
            await expect(text(manage, ENDED_BOX)).toHaveCount(1);
            await expect(text(manage, AUTO_GRADED_NOTE)).toHaveCount(0);
        });
    }
});

/** 제출 현황 객관식 보기 카드(#175, support/submissions.ts choiceCard) */
const choiceCardOf = (page: Page, choice: string, anchor: string) =>
    cardOf(page, SUBMISSIONS_HEADING).getByText(choice, { exact: true }).filter({ visible: true }).first().locator(`xpath=ancestor::*[contains(normalize-space(.), "${anchor}")][1]`);

// ─── 조건 C: 출제자 "등록한 정답" ───────────────────────────────
/** 출제자 문제 영역의 "등록한 정답" 상자(제목 글에서 contains가 처음 함께 들어오는 조상) */
const ownAnswerBox = (page: Page, contains: string) =>
    page
        .getByText('등록한 정답', { exact: true })
        .filter({ visible: true })
        .first()
        .locator(`xpath=ancestor::*[contains(normalize-space(.), "${contains}")][1]`);

test.describe('C. 출제자 "등록한 정답": 정답 칩 없이 색과 보조기기 글, 번호 글머리', () => {
    test('객관식(복수 정답)', async ({ page }) => {
        await open(page, { q: quiz({ mine: true, correct: [1, 2] }) });
        const box = ownAnswerBox(page, CHOICES[0]);
        await expect(box).toBeVisible();
        await expectMarks(lineOf(box, CHOICES[1]), '2번(정답)', { correct: true, mine: false });
        await expectMarks(lineOf(box, CHOICES[2]), '3번(정답)', { correct: true, mine: false });
        await expectMarks(lineOf(box, CHOICES[0]), '1번', { correct: false, mine: false });
        const plain = await toneOf(lineOf(box, CHOICES[0]));
        expect(await toneOf(lineOf(box, CHOICES[1])), '정답 줄 색').not.toBe(plain);
        for (const [i, c] of CHOICES.entries()) await expectNumbered(lineOf(box, c), i);
        await expectNoLetters(box, '등록한 정답');
    });

    test('O/X', async ({ page }) => {
        await open(page, { q: quiz({ type: 'OX', mine: true, ox: false }) });
        const box = ownAnswerBox(page, 'X');
        await expect(box).toBeVisible();
        await expectMarks(oxCellOf(box, 'X'), 'X(정답)', { correct: true, mine: false });
        await expectMarks(oxCellOf(box, 'O'), 'O', { correct: false, mine: false });
        expect(await toneOf(oxCellOf(box, 'X')), '정답 칸 색').not.toBe(await toneOf(oxCellOf(box, 'O')));
    });

    test('마감 뒤에도 같다', async ({ page }) => {
        await open(page, { q: expired({ mine: true, correct: [3] }), answers: [mcAnswer('a-1', 'user-3', '다른멤버가', [3], 80)] });
        const box = ownAnswerBox(page, CHOICES[0]);
        await expectMarks(lineOf(box, CHOICES[3]), '4번(정답)', { correct: true, mine: false });
        await expectNumbered(lineOf(box, CHOICES[3]), 3);
    });
});

// ─── 조건 D: 마감 전 자동 채점 안내 ────────────────────────────
test.describe('D. 객관식·O/X는 마감 전에도 자동 채점 안내', () => {
    for (const type of ['MULTIPLE_CHOICE', 'OX'] as const) {
        const name = type === 'OX' ? 'O/X' : '객관식';
        test(`${name} 풀이자(마감 전): 답변 영역에 "${SOLVER_AUTO_NOTE}"`, async ({ page }) => {
            await open(page, { q: quiz({ type }) });
            const note = text(page, SOLVER_AUTO_NOTE);
            await expect(note).toHaveCount(1);
            expect((await box(note)).y, '답변 작성 제목 아래').toBeGreaterThan((await box(h2(page, WRITE_HEADING))).y);
            expect((await box(note)).y, '제출 버튼 위').toBeLessThan((await box(answerSubmit(page))).y);
            await expect(text(page, CREATOR_AUTO_NOTE)).toHaveCount(0);
        });

        test(`${name} 풀이자(제출함, 마감 전)에도 안내`, async ({ page }) => {
            const mine = type === 'OX' ? oxAnswer('a-me', ME.id, ME.nickname, true, 30) : mcAnswer('a-me', ME.id, ME.nickname, [1], 30);
            await open(page, { q: quiz({ type }), answers: [mine] });
            await expect(h2(page, MY_HEADING)).toBeVisible();
            await expect(text(page, SOLVER_AUTO_NOTE)).toHaveCount(1);
        });

        test(`${name} 출제자(마감 전): 관리 카드에 "${CREATOR_AUTO_NOTE}"`, async ({ page }) => {
            await open(page, { q: quiz({ type, mine: true }) });
            const manage = cardOf(page, MANAGE_HEADING);
            await expect(text(manage, CREATOR_AUTO_NOTE)).toHaveCount(1);
            await expect(text(manage, AUTO_GRADED_NOTE), '마감 뒤 문구는 아직 없음').toHaveCount(0);
            await expect(text(page, SOLVER_AUTO_NOTE)).toHaveCount(0);
        });

        test(`${name} 마감 뒤: 마감 전 안내는 없고 풀이자 답변 영역에도 없다`, async ({ page }) => {
            const mine = type === 'OX' ? oxAnswer('a-me', ME.id, ME.nickname, true, 90) : mcAnswer('a-me', ME.id, ME.nickname, [1], 90);
            await open(page, { q: expired({ type }), answers: [mine] });
            await expect(h2(page, MY_HEADING)).toBeVisible();
            await expect(text(page, SOLVER_AUTO_NOTE)).toHaveCount(0);
            await expect(text(page, CREATOR_AUTO_NOTE)).toHaveCount(0);
        });
    }

    for (const type of ['SUBJECTIVE', 'CODE'] as const) {
        test(`${type === 'CODE' ? '코드' : '주관식'}: 풀이자·출제자 모두 안내 없음`, async ({ page }) => {
            await open(page, { q: quiz({ type }) });
            await expect(answerSubmit(page)).toBeVisible();
            await expect(text(page, SOLVER_AUTO_NOTE)).toHaveCount(0);
            await expect(text(page, CREATOR_AUTO_NOTE)).toHaveCount(0);
            await open(page, { q: quiz({ type, mine: true }) });
            await expect(cardOf(page, MANAGE_HEADING)).toBeVisible();
            expect(await visibleText(cardOf(page, MANAGE_HEADING))).not.toContain('자동 채점');
        });
    }
});

// ─── 20 ─────────────────────────────────────────────────────────
// 목록은 study-page.spec.ts처럼 브라우저 시계를 2030-03-15 10:00(KST)에 고정한다.
interface ListQuiz extends FakeQuiz {
    type: QuizType;
    myResult: 'CORRECT' | 'INCORRECT' | 'PENDING' | null;
}
const L = {
    mcOpen: { id: 'l-1', title: '가짜 목록 객관식 진행', creator: '출제자가', expiredAt: '2030-03-16T09:00:00.000Z', isSubmitted: false, isCreator: false, type: 'MULTIPLE_CHOICE', myResult: null },
    oxOpen: { id: 'l-2', title: '가짜 목록 오엑스 진행', creator: '출제자나', expiredAt: '2030-03-16T10:00:00.000Z', isSubmitted: true, isCreator: false, type: 'OX', myResult: null },
    codeOpen: { id: 'l-3', title: '가짜 목록 코드 진행', creator: 'tester', expiredAt: '2030-03-16T11:00:00.000Z', isSubmitted: false, isCreator: true, type: 'CODE', myResult: null },
    subOpen: { id: 'l-4', title: '가짜 목록 주관식 진행', creator: '출제자다', expiredAt: '2030-03-16T12:00:00.000Z', isSubmitted: false, isCreator: false, type: 'SUBJECTIVE', myResult: null },
    correct: { id: 'l-5', title: '가짜 목록 맞힌 문제', creator: '출제자라', expiredAt: '2030-03-12T09:00:00.000Z', isSubmitted: true, isCreator: false, type: 'MULTIPLE_CHOICE', myResult: 'CORRECT' },
    wrong: { id: 'l-6', title: '가짜 목록 틀린 문제', creator: '출제자마', expiredAt: '2030-03-11T09:00:00.000Z', isSubmitted: true, isCreator: false, type: 'OX', myResult: 'INCORRECT' },
    pending: { id: 'l-7', title: '가짜 목록 대기 문제', creator: '출제자바', expiredAt: '2030-03-10T09:00:00.000Z', isSubmitted: true, isCreator: false, type: 'SUBJECTIVE', myResult: 'PENDING' },
    skipped: { id: 'l-8', title: '가짜 목록 안 푼 문제', creator: '출제자사', expiredAt: '2030-03-09T09:00:00.000Z', isSubmitted: false, isCreator: false, type: 'CODE', myResult: null },
    mine: { id: 'l-9', title: '가짜 목록 내가 낸 지난', creator: 'tester', expiredAt: '2030-03-08T09:00:00.000Z', isSubmitted: false, isCreator: true, type: 'MULTIPLE_CHOICE', myResult: null },
} satisfies Record<string, ListQuiz>;
const LIST: ListQuiz[] = Object.values(L);
const TAG_OF: Record<QuizType, string> = { MULTIPLE_CHOICE: '객관식', OX: 'O/X', SUBJECTIVE: '주관식', CODE: '코드' };
// #215(3-12f): 내 문제 행 상태 칸은 "제출 N명"(가짜 submittedCount 0). 옛 "내가 낸 문제"는 어느 행에도 없어야 한다.
const MINE_STATUS = '제출 0명';
const LIST_BADGES = ['미제출', '제출 완료', '내가 낸 문제', '제출함', '미풀이', '정답', '오답', '채점 대기', MINE_STATUS];

function listFakes(quizTypes = true): Partial<FakeState> {
    const base = studyFakes({ quizzes: LIST });
    const key = `/studies/${S}/deeps`;
    const items = (base.responses?.[key] as Record<string, unknown>[]).map((item) => {
        const q = LIST.find((x) => x.id === item.id);
        return quizTypes && q ? { ...item, ...listItemFields(q.type, q.myResult) } : item;
    });
    return { ...base, responses: { ...base.responses, [key]: items } };
}

/** 문제 행: 제목에서 위로 올라가 출제자 자리 글(내 문제는 "내가 출제한 문제", #215)과 배지 글이 처음 함께 들어오는 조상 */
const rowOf = (scope: Locator, q: FakeQuiz) =>
    scope
        .getByText(q.title, { exact: true })
        .first()
        .locator(
            `xpath=ancestor::*[(contains(normalize-space(.), "${q.creator}")${q.isCreator ? ' or contains(normalize-space(.), "내가 출제한 문제")' : ''}) and (${LIST_BADGES.map((b) => `contains(normalize-space(.), "${b}")`).join(' or ')})][1]`,
        );

const svgClasses = (row: Locator) =>
    row.first().evaluate((el) => [...el.querySelectorAll('svg')].map((s) => s.getAttribute('class') ?? ''));
const CHECK_ICON = /\blucide-(check|circle-check|check-circle|circle-check-big|check-circle-2)\b/;
const X_ICON = /\blucide-(x|circle-x|x-circle)\b/;

async function expectRow(scope: Locator, q: ListQuiz, badge: string) {
    const row = rowOf(scope, q);
    await expect(row, `${q.title} 행`).toBeVisible();
    await expect(text(row, TAG_OF[q.type]), `${q.title} 유형 태그`).toHaveCount(1);
    await expect(text(row, badge), `${q.title} 배지 ${badge}`).toHaveCount(1);
    for (const other of LIST_BADGES.filter((b) => b !== badge)) {
        await expect(text(row, other), `${q.title}에 ${other} 없음`).toHaveCount(0);
    }
    return row;
}

test.describe('20. 문제 목록: 유형 태그와 마감 전후 배지', () => {
    const ONGOING_HEADING = '진행 중인 문제';
    const PAST_HEADING = '지난 문제';
    const ongoingCases: [ListQuiz, string][] = [
        [L.mcOpen, '미제출'],
        [L.oxOpen, '제출 완료'],
        [L.codeOpen, MINE_STATUS],
        [L.subOpen, '미제출'],
    ];

    test('개요: 진행 중 행마다 유형 태그, 배지는 지금 그대로', async ({ page }) => {
        await resetFakes(listFakes());
        await openStudy(page);
        const section = sectionOf(page, ONGOING_HEADING, L.mcOpen.title);
        for (const [q, badge] of ongoingCases) await expectRow(section, q, badge);
    });

    test('문제 탭: 진행 중 태그·배지, 지난 문제는 정답/오답/채점 대기/미풀이/내가 낸 문제와 아이콘', async ({ page }) => {
        await resetFakes(listFakes());
        await openStudy(page, `?tab=${encodeURIComponent('문제')}`);
        await expect(tab(page, '문제')).toHaveCount(1);
        const ongoing = sectionOf(page, ONGOING_HEADING, L.mcOpen.title);
        for (const [q, badge] of ongoingCases) await expectRow(ongoing, q, badge);
        const past = sectionOf(page, PAST_HEADING, L.correct.title);
        const correct = await expectRow(past, L.correct, CORRECT);
        const wrong = await expectRow(past, L.wrong, INCORRECT);
        await expectRow(past, L.pending, PENDING);
        await expectRow(past, L.skipped, '미풀이');
        await expectRow(past, L.mine, MINE_STATUS);
        const c = await svgClasses(correct);
        expect(c.some((cls) => CHECK_ICON.test(cls)), `정답 행 확인 아이콘: ${JSON.stringify(c)}`).toBe(true);
        expect(c.some((cls) => X_ICON.test(cls)), '정답 행에 엑스 없음').toBe(false);
        const w = await svgClasses(wrong);
        expect(w.some((cls) => X_ICON.test(cls)), `오답 행 엑스 아이콘: ${JSON.stringify(w)}`).toBe(true);
        expect(w.some((cls) => CHECK_ICON.test(cls)), '오답 행에 확인 없음').toBe(false);
    });
});

// ═════════════════════════════════════════════════════════════
// 호환·공통
// ═════════════════════════════════════════════════════════════
test.describe('21. 응답에 유형·결과 필드가 없으면 지금처럼', () => {
    test('풀이(마감 전): 유형 태그 없이 답변 편집기, 본문 { content }', async ({ page }) => {
        await open(page, { q: quiz({ type: null }), quizTypes: false });
        for (const tag of [...TAGS, MULTI]) await expect(text(problemArea(page), tag), tag).toHaveCount(0);
        await expect(editors(page)).toHaveCount(1);
        await typeInEditor(page, editors(page), '가짜 옛 문제 답');
        await answerSubmit(page).click();
        await expectToast(page, SUBMITTED_TOAST);
        const body = await lastBody('POST', `/studies/${S}/deeps/${Q}/answers`);
        expect(Object.keys(body)).toEqual([F.content]);
    });

    test('마감 뒤: 결과 배지 없이 내 답변·멤버 답변·해설', async ({ page }) => {
        await open(page, {
            q: expired({ type: null }),
            quizTypes: false,
            answers: [textAnswer('a-me', ME.id, ME.nickname, '가짜 옛 내 답', 90), textAnswer('a-1', 'user-3', '다른멤버가', '가짜 옛 멤버 답', 80)],
        });
        await expect(cardOf(page, MY_HEADING).getByText('가짜 옛 내 답')).toBeVisible();
        await expect(cardOf(page, MEMBERS_HEADING).getByText('가짜 옛 멤버 답')).toBeVisible();
        await expect(page.getByText(SOLUTION).first()).toBeVisible();
        const all = await visibleText(page.locator('body'));
        expect(all).not.toMatch(/(^|\s)(정답|오답|채점 대기)(\s|$)/);
        expect(all).not.toContain('자동 채점');
    });

    test('출제자 마감 뒤: 자동 채점 표시·안내 없이 "풀이 기간 종료"', async ({ page }) => {
        await open(page, { q: expired({ type: null, mine: true }), quizTypes: false, answers: [textAnswer('a-1', 'user-3', '다른멤버가', '가짜 옛 제출', 80)] });
        const manage = cardOf(page, MANAGE_HEADING);
        await expect(text(manage, ENDED_BOX)).toHaveCount(1);
        await expect(text(manage, AUTO_GRADED_NOTE)).toHaveCount(0);
        expect(await visibleText(cardOf(page, SUBMISSIONS_HEADING))).not.toMatch(/채점|정답|오답/);
    });

    test('목록: 유형 태그 없이 지난 문제는 "제출함"/"미풀이"', async ({ page }) => {
        await resetFakes(listFakes(false));
        await openStudy(page, `?tab=${encodeURIComponent('문제')}`);
        const past = sectionOf(page, '지난 문제', L.correct.title);
        const row = rowOf(past, L.correct);
        await expect(text(row, '제출함')).toHaveCount(1);
        await expect(text(rowOf(past, L.skipped), '미풀이')).toHaveCount(1);
        for (const q of [L.correct, L.wrong, L.pending, L.skipped]) {
            for (const tag of TAGS) await expect(text(rowOf(past, q), tag), `${q.title} ${tag} 없음`).toHaveCount(0);
            for (const b of [CORRECT, INCORRECT, PENDING]) await expect(text(rowOf(past, q), b), `${q.title} ${b} 없음`).toHaveCount(0);
        }
    });

    test('기존 문제 수정: 주관식으로 보내고 다른 유형 필드가 없다', async ({ page }) => {
        await openEdit(page, quiz({ type: null, mine: true }), false);
        await saveButton(page).click();
        await expectToast(page, UPDATED_TOAST);
        const body = await lastBody('PATCH', `/studies/${S}/deeps/${Q}`);
        expect([undefined, 'SUBJECTIVE']).toContain(body[F.type]);
        for (const key of OTHER_THAN.SUBJECTIVE) expect(body, key).not.toHaveProperty(key);
        expect([undefined, '']).toContain(body[F.gradingGuide]);
    });
});

test.describe('22. 폭 320px에서 가로로 넘치지 않고, 출제 화면 920px 배치는 그대로', () => {
    test('출제: 객관식 보기 5개(긴 글)·O/X·주관식·코드', async ({ page }) => {
        await page.setViewportSize({ width: 320, height: 800 });
        await openCreate(page);
        for (let i = 0; i < 3; i += 1) await addChoice(page).click();
        for (let n = 1; n <= 5; n += 1) await choiceInput(page, n).fill('가짜긴보기'.repeat(12));
        await correctBox(page, 1).check();
        await correctBox(page, 2).check();
        expect(await pageOverflow(page), '객관식').toBeLessThanOrEqual(0);
        for (let n = 1; n <= 5; n += 1) {
            const b = await box(choiceInput(page, n));
            expect(b.x + b.width, `${n}번 보기 오른쪽 끝`).toBeLessThanOrEqual(320);
            const d = await box(deleteChoice(page, n));
            expect(d.x + d.width, `${n}번 삭제 오른쪽 끝`).toBeLessThanOrEqual(320);
        }
        for (const name of ['O/X', '주관식', '코드 입력'] as const) {
            await chooseType(page, name);
            expect(await pageOverflow(page), name).toBeLessThanOrEqual(0);
            const t = await box(typeButton(page, name));
            expect(t.x + t.width, `${name} 버튼`).toBeLessThanOrEqual(320);
        }
        await templateInput(page).fill('const fakeVeryLongLine = "' + 'x'.repeat(200) + '";');
        expect(await pageOverflow(page), '긴 템플릿 줄').toBeLessThanOrEqual(0);
    });

    test('풀이: 객관식 긴 보기, O/X, 코드 입력칸', async ({ page }) => {
        await page.setViewportSize({ width: 320, height: 800 });
        const long = ['가짜아주긴보기글'.repeat(15), ...CHOICES.slice(1)];
        await open(page, { q: quiz({ choices: long, correct: [0, 1] }) });
        await expect(option(page, long[0]), '보기가 그려짐').toHaveCount(1);
        expect(await pageOverflow(page), '객관식').toBeLessThanOrEqual(0);
        await open(page, { q: quiz({ type: 'OX' }) });
        await expect(pick(page, 'O'), 'O/X 버튼이 그려짐').toHaveCount(1);
        expect(await pageOverflow(page), 'O/X').toBeLessThanOrEqual(0);
        await open(page, { q: quiz({ type: 'CODE', template: 'const fakeWide = "' + 'y'.repeat(200) + '";' }) });
        await expect(codeInput(page), '코드 입력칸이 그려짐').toHaveCount(1);
        expect(await pageOverflow(page), '코드').toBeLessThanOrEqual(0);
    });

    test('결과: 풀이자 객관식·출제자 제출 현황', async ({ page }) => {
        await page.setViewportSize({ width: 320, height: 800 });
        const long = ['가짜아주긴결과보기'.repeat(15), ...CHOICES.slice(1)];
        await open(page, {
            q: expired({ choices: long, correct: [0, 1] }),
            answers: [mcAnswer('a-me', ME.id, ME.nickname, [0], 90), mcAnswer('a-1', 'user-3', '다른멤버가', [0, 1], 80)],
        });
        await expect(text(myHeaderRow(page), INCORRECT)).toHaveCount(1);
        expect(await pageOverflow(page), '풀이자 결과').toBeLessThanOrEqual(0);
        await open(page, { q: expired({ mine: true, correct: [1] }), answers: [mcAnswer('a-1', 'user-3', '다른멤버가', [1], 80)] });
        await expect(text(cardOf(page, SUBMISSIONS_HEADING), SUBMISSIONS_DESC), '새 모양(#175)').toHaveCount(1);
        await expect(text(cardOf(page, SUBMISSIONS_HEADING), CORRECT)).toHaveCount(1);
        expect(await pageOverflow(page), '출제자 결과').toBeLessThanOrEqual(0);
    });

    test('1920px 출제 화면: 유형 영역도 920px 칸 안, 제목 입력과 같은 왼쪽', async ({ page }) => {
        await page.setViewportSize({ width: 1920, height: 1000 });
        await openCreate(page);
        const area = typeButton(page, '객관식').locator('xpath=ancestor::*[.//*[@aria-label="1번 정답" or @name]][1]');
        const title = await box(titleInput(page));
        const submit = await box(createButton(page));
        expect(submit.width, '출제 버튼 폭').toBeLessThanOrEqual(920);
        const a = await box(area);
        expect(a.width, '유형 영역 폭').toBeLessThanOrEqual(920);
        expect(a.x, '유형 영역은 본문 칸 안').toBeGreaterThanOrEqual(submit.x - 1);
        expect(a.x + a.width, '유형 영역 오른쪽 끝').toBeLessThanOrEqual(submit.x + submit.width + 1);
        expect(title.x).toBeGreaterThanOrEqual(submit.x - 1);
    });
});

test.describe('23. 키보드만으로 고르기와 "N번 정답" 이름', () => {
    test('출제: Tab으로 유형 버튼에 가서 Enter·Space로 고르고, 체크 상자는 Space, O/X 정답은 Enter', async ({ page }) => {
        await openCreate(page);
        // Tab 순서에 있는지: 앞 요소에서 Tab으로 도착
        await typeButton(page, '객관식').focus();
        await page.keyboard.press('Shift+Tab');
        await page.keyboard.press('Tab');
        await expect(typeButton(page, '객관식')).toBeFocused();
        await typeButton(page, 'O/X').focus();
        await page.keyboard.press('Enter');
        await expect.poll(() => selectedTypes(page), 'Enter로 O/X').toEqual(['O/X']);
        await pick(page, '정답 X').focus();
        await page.keyboard.press('Enter');
        await expect.poll(() => isSelected(pick(page, '정답 X')), 'Enter로 정답 X').toBe(true);
        await pick(page, '정답 O').focus();
        await page.keyboard.press('Space');
        await expect.poll(() => isSelected(pick(page, '정답 O')), 'Space로 정답 O').toBe(true);
        await typeButton(page, '객관식').focus();
        await page.keyboard.press('Space');
        await expect.poll(() => selectedTypes(page), 'Space로 객관식').toEqual(['객관식']);
        // 보기 입력에서 Shift+Tab이면 그 보기의 정답 체크 상자
        await choiceInput(page, 1).focus();
        await page.keyboard.press('Shift+Tab');
        await expect(correctBox(page, 1)).toBeFocused();
        await page.keyboard.press('Space');
        await expect(correctBox(page, 1)).toBeChecked();
        for (const n of [1, 2]) await expect(correctBox(page, n)).toHaveAccessibleName(`${n}번 정답`);
    });

    test('풀이: 객관식 보기는 Space, O/X는 Enter·Space', async ({ page }) => {
        await open(page, { q: quiz({ correct: [1, 2] }) });
        await option(page, CHOICES[1]).focus();
        await page.keyboard.press('Space');
        await expect(option(page, CHOICES[1])).toBeChecked();
        await page.keyboard.press('Tab');
        await expect(option(page, CHOICES[2]), '다음 보기로 Tab').toBeFocused();
        await page.keyboard.press('Space');
        await expect(option(page, CHOICES[2])).toBeChecked();

        await open(page, { q: quiz({ type: 'OX' }) });
        await pick(page, 'O').focus();
        await page.keyboard.press('Enter');
        await expect.poll(() => isSelected(pick(page, 'O'))).toBe(true);
        await page.keyboard.press('Tab');
        await expect(pick(page, 'X')).toBeFocused();
        await page.keyboard.press('Space');
        await expect.poll(() => isSelected(pick(page, 'X'))).toBe(true);
    });
});

// 24(전체 검사·CI)는 npm run check와 CI 결과로 본다.
