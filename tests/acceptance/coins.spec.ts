// 이슈 #176(개편 3차 3-4): 보유 코인 배지·출제/답변 보상 토스트·월간 퀘스트 카드·사이드바 안내·코인 내역·탈퇴 안내 인수 테스트
// (구현 전에 완료 조건만 보고 씀)
//
// 근거: 이슈 #176 완료 조건 1~27, docs/stage3-4-design.md(팀장 결정 A 1~7), docs/decisions.md 12-14
// (PM: 퀘스트 진행 수는 원장으로 셈, 내역은 날짜·이유·증감만, 출제자 자기 문제 답변은 백엔드 403),
// 백엔드 API 모양(deeps-server#50, 팀장 전달 2026-12-14). 요청·응답 모양은 support/coin-shape.mjs 한 곳에 있다.
//
// 가짜 백엔드: coins를 켜면 출제·첫 답변 응답에 coinReward를 넣고 잔액(user.coinBalance)·퀘스트·내역을 늘린다.
// 끄면 보상 필드가 없고 퀘스트·내역 경로는 404(옛 백엔드). 시간은 앱 서버·가짜 백엔드·브라우저 모두 실제 시계다
// (17만 브라우저 시계를 바꿔 프론트가 월을 계산하지 않는지 본다).
//
// 조건별 절: 1~5 보유 코인, 6~11 보상, 12~17 퀘스트, 18~22 내역, 23 탈퇴, 24 auth-matrix.spec.ts(퀘스트·내역 행),
// 25 넘침, 26 대비, 27 전체 검사(이 파일 밖).
//
// QA가 정한 해석(팀장 확인 필요):
// 1. 배지는 "동전 아이콘(svg) + 보이는 글 'N 코인'"인 가장 안쪽 요소다. 보이는 글은 sr-only·aria와 관계없이 그려진 글이다.
//    "원본 위치·크기"(2)는 프로필 카드 안, 이메일 아래, 한 줄(높이 40px 이하)로 본다. 헤더(1)는 프로필 링크 안, 닉네임 오른쪽(넓은 폭).
// 2. 보조기기 이름(4)은 헤더 프로필 링크의 접근 가능한 이름에 닉네임·"보유"·숫자·"코인"이 모두 드는 것이다
//    (디자인 안 "tester, 보유 24 코인", 이슈 예 "김딥스, 보유 코인 24개" 둘 다 통과). 잔액이 없으면 닉네임만이어도 된다.
// 3. 천 단위 쉼표(5)는 ko-KR 표기 "1,234,567 코인"이다.
// 4. "내 정보를 못 읽으면"(3)은 GET /users/me가 500인 홈 화면이다. 배지가 없고 로고·홈은 그대로다.
//    지금도 이때 헤더 프로필 링크가 없으므로(구현 전 실행으로 확인) 링크 유무는 보지 않는다.
// 5. 토스트(6~9)는 role="status" 요소의 보이는 글로 본다. 두 문장은 디자인 안 2-1 글을 공백 하나(또는 줄바꿈)로 잇는다.
//    두 문장 토스트가 보이는 시간(9)은 3.5~6초, 한 문장 보상 토스트는 지금처럼 3.4초 이하(팀장 결정 A: 두 문장만 4초)로 본다.
// 6. "새로고침 없이"(10)는 window에 둔 표시가 남는 것이다. 카드 진행 수(10)는 스터디 화면에서 문제로 들어가 답변한 뒤
//    뒤로 가기로 돌아왔을 때 새 값인 것으로 본다(출제·풀이 화면에는 카드가 없다, 디자인 안 3-6).
// 7. 퀘스트 카드(12)는 제목 "월간 퀘스트"(heading)에서 위로 올라가 처음 만나는 테두리·둥근 모서리 요소다.
//    단계 점은 카드 안 role="img"이고 이름이 "{L}회 달성 · {L}코인 지급, 받음|아직 받지 않음"이다(디자인 안 3-3, 이슈 13의 예와 같음).
//    채운 점은 svg가 있고 숫자 글이 없으며 테두리가 초록 계열, 남은 점은 숫자 L이 보이고 테두리가 회색 계열(채도 낮음)이다.
// 8. 툴팁(13)은 카드 안 보이는 글 "{L}회 달성 · {L}코인 지급"이다. 키보드는 Tab으로 점에 가서 본다. Esc로 숨는다(팀장 결정 A).
// 9. 도움말(14)은 이름 "월간 퀘스트 도움말" 버튼, aria-expanded false→true, aria-controls가 가리키는 상자가 보이고 "1·3·5"가 든다.
// 10. 사이드바 안내(15)는 디자인 안 4-3 글 그대로, 사이드바 "홈" 링크보다 아래다. 사이드바 접기 버튼은 main 밖의
//     aria-expanded 버튼이다(카드 도움말 버튼과 구분).
// 11. 로딩(16)은 GET /users/me/quests를 4초 붙잡는 동안 aria-busy="true"이고 높이 100px 이상인 요소가 보이는 것이다.
//     실패는 500, "백엔드에 없음"은 404(coins 끔). 오류 모달 = 보이는 dialog·alertdialog.
// 12. 내역 줄(18)은 카드 안 li다. 줄의 보이는 글에 이유·"YYYY.MM.DD HH:mm"(KST)·"+N"이 모두 든다.
//     "더 보기"(19) 뒤 포커스는 새로 붙은 첫 줄(또는 그 안)로 간다(팀장 결정 A). 두 번째 요청은 cursor = 앞 쪽 마지막 id다.
// 13. 내역 401(21)은 첫 쪽을 본 뒤 세션을 끊고 "더 보기"를 누르면 "로그인 세션이 만료되었어요"가 보이는 것이다.
// 14. 다른 사용자 이름·문제 제목(22)은 가짜 내역 항목에 일부러 넣은 필드(nickname·deepsTitle 등)가 화면에 없는 것이다.
// 15. 대비(26)는 글자색과 위로 겹친 배경색(반투명은 합성, 끝은 흰색)으로 잰다. 모두 4.5 이상(작은 글).
//     같은 aside의 추천 랭킹 설명 글도 4.5 이상(팀장 결정 A, 대비 보정 묶음)이다.
import type { Locator, Page } from '@playwright/test';
import { test, expect } from './support/browser';
import { BROWSER_URL } from './support/env';
import { patchFakes, readFakes, resetFakes, type FakeCoinTransaction, type FakeQuests, type FakeState } from './support/fakes';
import { clickUntilVisible } from './support/home';
import { clickUntilUrl } from './support/hydration';
import { member } from './support/study';
import { quizTypeRaw } from './support/quiz-shape.mjs';
import { questState } from './support/coin-shape.mjs';
import { pickDeadline } from './support/deadline';
import { contrastRatio, toSrgb } from './support/color';

// ─── 문구(이슈 #176, 디자인 안) ────────────────────────────────
const CREATED_TOAST = '문제를 출제했어요.';
const UPDATED_TOAST = '문제를 수정했어요.';
const SUBMITTED_TOAST = '답변을 제출했어요.';
const UPDATED_ANSWER_TOAST = '답변을 수정했어요.';
const CREATE_REWARD = '문제를 출제해 1코인을 받았어요.';
const ANSWER_REWARD = '답변을 작성해 1코인을 받았어요.';
const questReward = (level: number, amount: number) => `월간 퀘스트 ${level}회 달성으로 ${amount}코인도 받았어요.`;
const QUEST_TITLE = '월간 퀘스트';
const QUEST_RESET = '매월 1일 00:00 초기화';
const QUEST_HELP = '월간 퀘스트 도움말';
const CREATE_ROW = '문제 출제';
const SOLVE_ROW = '문제 풀기';
const dotName = (level: number, got: boolean) => `${level}회 달성 · ${level}코인 지급, ${got ? '받음' : '아직 받지 않음'}`;
const tipText = (level: number) => `${level}회 달성 · ${level}코인 지급`;
const SIDEBAR_NOTES: Record<number, string> = {
    0: '문제 1개만 더 풀면 1코인을 받을 수 있어요.',
    1: '문제 2개만 더 풀면 3코인을 받을 수 있어요.',
    2: '문제 1개만 더 풀면 3코인을 받을 수 있어요.',
    3: '문제 2개만 더 풀면 5코인을 받을 수 있어요.',
    4: '문제 1개만 더 풀면 5코인을 받을 수 있어요.',
    5: '이번 달 풀기 퀘스트를 모두 채웠어요.',
};
const HISTORY_TITLE = '코인 내역';
const HISTORY_EMPTY = '아직 코인 내역이 없어요. 문제를 내거나 답변을 작성하면 코인을 받아요.';
const HISTORY_FAILED = '코인 내역을 불러오지 못했어요.';
const HISTORY_MORE_FAILED = '코인 내역을 더 불러오지 못했어요.';
const MORE = '더 보기';
const RETRY = '다시 시도';
const ACCOUNT_HEADING = '계정 관리';
const WITHDRAW = '회원 탈퇴';
const DIALOG_TITLE = '정말 탈퇴하시겠어요?';
const DIALOG_DESC = '탈퇴하면 출석 기록과 계정 정보가 모두 삭제되고 복구할 수 없습니다.';
const DIALOG_COIN_NOTE = '남은 코인, 코인 내역, 구매한 컬러·테마는 함께 사라지고 환불되지 않아요.';
const SESSION_EXPIRED = '로그인 세션이 만료되었어요';
const RANKING_HEADING = '추천 랭킹';
const RANKING_DESC = '내 답변에 받은 추천 수 기준';
const REASONS = {
    DEEPS_CREATED: '문제 출제',
    ANSWER_SUBMITTED: '답변 작성',
    QUEST_CREATE: (n: number) => `월간 퀘스트 · 문제 출제 ${n}회 달성`,
    QUEST_SOLVE: (n: number) => `월간 퀘스트 · 문제 풀기 ${n}회 달성`,
};

// ─── 시간·경로 ─────────────────────────────────────────────────
const SEC = 1000;
const MIN = 60 * SEC;
const HOUR = 60 * MIN;
const DAY = 24 * HOUR;
const KST = 9 * HOUR;
const kstDate = (ms = Date.now()) => new Date(ms + KST).toISOString().slice(0, 10);
const addDays = (iso: string, n: number) => new Date(Date.parse(`${iso}T00:00:00Z`) + n * DAY).toISOString().slice(0, 10);
/** 'YYYY.MM.DD HH:mm'(KST) */
const kstStamp = (iso: string) => {
    const d = new Date(Date.parse(iso) + KST).toISOString();
    return `${d.slice(0, 4)}.${d.slice(5, 7)}.${d.slice(8, 10)} ${d.slice(11, 16)}`;
};

const S = 'study-1';
const Q = 'deeps-1';
const STUDY = `/study/${S}`;
const CREATE = `${STUDY}/create-quiz`;
const QUIZ = `${STUDY}/quiz/${Q}`;
const TX_PATH = '/users/me/coin-transactions';
const QUESTS_PATH = '/users/me/quests';

// ─── 가짜 데이터 ───────────────────────────────────────────────
const ME = { id: 'user-1', nickname: 'tester', email: 'tester@example.com' };
const LONG_NICK = 'tester가나다라마바';
const STUDY_TITLE = '가짜 코인 스터디';
const TITLE = '가짜 코인 문제: 이벤트 루프';
const CREATOR = '가짜출제자';
const OTHER_TITLE = '가짜남의문제제목비밀';
const OTHER_NICK = '가짜다른사람닉';

interface QuizOptions {
    mine?: boolean;
    expiresIn?: number;
}

/** O/X 문제(유형 흉내 켬). 남의 문제면 풀이 화면에서 O/X를 골라 낸다. */
function quiz({ mine = false, expiresIn = 2 * HOUR }: QuizOptions = {}) {
    const expiredAt = Date.now() + expiresIn;
    return {
        id: Q,
        title: TITLE,
        description: '<p>가짜 코인 문제 본문</p>',
        durationSeconds: 3 * 24 * 60 * 60,
        createdAt: new Date(expiredAt - 3 * DAY).toISOString(),
        expiredAt: new Date(expiredAt).toISOString(),
        hint: '가짜 코인 힌트',
        myAnswerStatus: 'NOT_SUBMITTED',
        isCreatedByMe: mine,
        hasAnswers: false,
        creator: { nickname: mine ? ME.nickname : CREATOR, profileImageUrl: '' },
        explanation: '<p>가짜 코인 해설</p>',
        ...quizTypeRaw({ type: 'OX', choices: [], correct: [], ox: true, guide: null, template: null }),
    };
}
type Quiz = ReturnType<typeof quiz>;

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
        currentMemberCount: 3,
        maxMemberCount: 10,
        tags: ['fake'],
        hasPassword: false,
        hostId: 'user-2',
        isHost: false,
    };
}

interface FakeOptions {
    /** 내 정보의 coinBalance. undefined면 필드 없음 */
    balance?: number | null;
    nickname?: string;
    quests?: FakeQuests | null;
    tx?: FakeCoinTransaction[];
    /** 코인 흉내(기본 켬). 끄면 보상 필드 없음·퀘스트/내역 404 */
    coins?: boolean;
    q?: Quiz | null;
    extra?: Partial<FakeState>;
}

function fakes(options: FakeOptions = {}): Partial<FakeState> {
    // balance: undefined(필드 없음)를 기본값 24와 구분한다
    const balance = 'balance' in options ? options.balance : 24;
    return fakesWith(balance, options);
}

function fakesWith(balance: number | null | undefined, { nickname = ME.nickname, quests = questState({ create: 2, solve: 4 }), tx = [], coins = true, q = quiz(), extra = {} }: FakeOptions): Partial<FakeState> {
    const detail = studyDetail();
    const responses: Record<string, unknown> = {
        [`/studies/${S}`]: detail,
        [`/studies/${S}/preview`]: detail,
        [`/studies/${S}/members`]: [
            member({ id: ME.id, nickname, isHost: false, likes: 3 }),
            member({ id: 'user-2', nickname: CREATOR, isHost: true, likes: 5 }),
            member({ id: 'user-3', nickname: '다른멤버가', isHost: false, likes: 1 }),
        ],
        [`/studies/${S}/deeps`]: q
            ? [
                  {
                      id: q.id,
                      title: q.title,
                      creator: q.creator,
                      createdAt: q.createdAt,
                      expiredAt: q.expiredAt,
                      isSubmitted: false,
                      isCreator: q.isCreatedByMe,
                      submittedCount: 0,
                      type: 'OX',
                      myResult: null,
                  },
              ]
            : [],
    };
    if (q) responses[`/studies/${S}/deeps/${q.id}`] = q;
    const user: Record<string, unknown> = {
        id: ME.id,
        nickname,
        image: null,
        accounts: [{ provider: 'google', email: ME.email }],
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
        takenNicknames: [nickname],
        answers: q ? { [q.id]: [] } : {},
        coins,
        quests,
        coinTransactions: tx,
        ...extra,
    };
}

/** 내역 n개: 1번이 가장 새것(지금 기준 i분 전). 이유는 네 가지를 돈다. */
function txList(n: number, base = Date.parse('2026-12-14T04:05:00Z')): FakeCoinTransaction[] {
    const reasons = ['DEEPS_CREATED', 'ANSWER_SUBMITTED', 'QUEST_CREATE', 'QUEST_SOLVE'];
    const out: FakeCoinTransaction[] = [];
    let balance = 200;
    for (let i = 1; i <= n; i += 1) {
        const reason = reasons[(i - 1) % reasons.length];
        const amount = reason.startsWith('QUEST') ? [1, 3, 5][i % 3] : 1;
        out.push({ id: `tx-${i}`, amount, balanceAfter: balance, reason, createdAt: new Date(base - (i - 1) * MIN).toISOString() });
        balance -= amount;
    }
    return out;
}

function reasonText(t: FakeCoinTransaction) {
    if (t.reason === 'QUEST_CREATE') return REASONS.QUEST_CREATE(t.amount);
    if (t.reason === 'QUEST_SOLVE') return REASONS.QUEST_SOLVE(t.amount);
    return REASONS[t.reason as 'DEEPS_CREATED' | 'ANSWER_SUBMITTED'];
}

// ─── 찾기 도우미 ───────────────────────────────────────────────
const banner = (page: Page) => page.getByRole('banner');
const profileLink = (page: Page) => banner(page).locator('a[href="/mypage"]').filter({ visible: true });
const text = (scope: Page | Locator, t: string) => scope.getByText(t, { exact: true }).filter({ visible: true });
/** #215(3-12f): 사이드바 안내 문장. 문서 1-3절대로 "…풀면" 뒤에 줄바꿈(<br>)이 들어가 공백이 글에서 빠져도 같은 문장으로 본다 */
const noteText = (scope: Page | Locator, t: string) =>
    scope.getByText(new RegExp(`^\\s*${t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/ /g, '\\s*')}\\s*$`)).filter({ visible: true });
const heading = (page: Page, name: string) => page.getByRole('heading', { name, exact: true }).filter({ visible: true });
const button = (scope: Page | Locator, name: string) => scope.getByRole('button', { name, exact: true }).filter({ visible: true });
const studyH1 = (page: Page) => page.getByRole('heading', { level: 1, name: STUDY_TITLE, exact: true });
const quizH1 = (page: Page) => page.getByRole('heading', { level: 1, name: TITLE, exact: true });
const pick = (scope: Page | Locator, name: string) =>
    scope.getByRole('button', { name, exact: true }).or(scope.getByRole('radio', { name, exact: true }));
const answerSubmit = (page: Page) => page.getByRole('button', { name: '답변 제출하기', exact: true });
const dialogs = (page: Page) => page.getByRole('dialog').or(page.getByRole('alertdialog')).filter({ visible: true });
/** 사이드바 접기·펼치기(좁은 폭은 메뉴) 버튼: main 밖의 aria-expanded 버튼 */
const sidebarToggle = (page: Page) => page.locator('xpath=//button[@aria-expanded][not(ancestor::main)]').filter({ visible: true }).first();

async function waitHydrated(locator: Locator) {
    await expect
        .poll(() => locator.first().evaluate((el) => Object.keys(el).some((k) => k.startsWith('__react'))), {
            message: '하이드레이션',
            timeout: 20_000,
        })
        .toBe(true);
}

/** 그려진 글(sr-only처럼 잘라 숨긴 글·display none·visibility hidden 제외) */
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

let markSeq = 0;
/**
 * 해석 1: scope 안에서 svg를 품고 그려진 글이 정확히 label인 가장 안쪽 요소(배지)에 표시를 달고 찾는다. 없으면 null.
 */
async function findBadge(scope: Locator, label: string): Promise<Locator | null> {
    const key = `qa-badge-${++markSeq}`;
    const found = await scope.first().evaluate(
        (root, { label, key }) => {
            const hidden = (start: Element | null, stop: Element) => {
                for (let e = start; e; e = e.parentElement) {
                    const st = getComputedStyle(e);
                    if (st.display === 'none' || st.visibility === 'hidden') return true;
                    const r = e.getBoundingClientRect();
                    if (st.overflow === 'hidden' && r.width <= 1 && r.height <= 1) return true;
                    if (/rect\(0(px)?,? 0(px)?,? 0(px)?,? 0(px)?\)/.test(st.clip) || /inset\(50%\)/.test(st.clipPath)) return true;
                    if (e === stop) break;
                }
                return false;
            };
            const shown = (el: Element) => {
                const out: string[] = [];
                const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
                for (let n = walker.nextNode(); n; n = walker.nextNode()) if (!hidden(n.parentElement, el)) out.push(n.textContent ?? '');
                return out.join(' ').replace(/\s+/g, ' ').trim();
            };
            const all = [root, ...root.querySelectorAll('*')].filter(
                (el) => !(el instanceof SVGElement) && el.querySelector('svg') && shown(el) === label && !hidden(el, document.body),
            );
            const inner = all.filter((el) => !all.some((o) => o !== el && el.contains(o)));
            if (!inner.length) return false;
            inner[0].setAttribute('data-qa-badge', key);
            return true;
        },
        { label, key },
    );
    return found ? scope.page().locator(`[data-qa-badge="${key}"]`) : null;
}

async function expectBadge(scope: Locator, label: string, message = `배지 "${label}"`): Promise<Locator> {
    let badge: Locator | null = null;
    await expect
        .poll(
            async () => {
                badge = await findBadge(scope, label);
                return badge !== null;
            },
            { message, timeout: 10_000 },
        )
        .toBe(true);
    return badge as unknown as Locator;
}

/** 배지가 없다: 그려진 글에 "코인"이 없다 */
async function expectNoBadge(scope: Locator) {
    expect(await visualText(scope), '배지 없음').not.toMatch(/코인/);
}

async function rect(locator: Locator) {
    const b = await locator.first().boundingBox();
    if (!b) throw new Error('요소 위치를 읽지 못함');
    return b;
}

let cardSeq = 0;
/** 해석 7: 제목에서 위로 올라가 처음 만나는, 테두리와 둥근 모서리가 있는 요소 */
async function cardOf(page: Page, title: Locator): Promise<Locator> {
    const key = `qa-coin-card-${++cardSeq}`;
    await expect(title.first()).toBeVisible({ timeout: 10_000 });
    await title.first().evaluate((el, key) => {
        for (let e = el.parentElement; e && e !== document.body; e = e.parentElement) {
            const s = getComputedStyle(e);
            if (parseFloat(s.borderTopWidth) > 0 && parseFloat(s.borderTopLeftRadius) > 0) {
                e.setAttribute('data-qa-card', key);
                return;
            }
        }
        throw new Error('Card(테두리·둥근 모서리가 있는 조상)를 찾지 못함');
    }, key);
    return page.locator(`[data-qa-card="${key}"]`);
}
const questCard = (page: Page) => cardOf(page, heading(page, QUEST_TITLE));
const historyCard = (page: Page) => cardOf(page, heading(page, HISTORY_TITLE));

/** 퀘스트 한 줄(라벨 글에서 위로 올라가 "N/5회"와 단계 점(role="img")이 처음 함께 들어오는 조상) */
const questRow = (card: Locator, label: string) =>
    card
        .getByText(label, { exact: true })
        .first()
        .locator('xpath=ancestor::*[contains(normalize-space(.), "/5회") and .//*[@role="img"]][1]');
const dots = (scope: Locator) => scope.getByRole('img', { name: /^\d회 달성 · \d코인 지급, / });

/** 문서 가로 넘침(px). 0 이하면 넘치지 않는다 */
const pageOverflow = (page: Page) =>
    page.evaluate(() => Math.max(document.documentElement.scrollWidth, document.body.scrollWidth) - window.innerWidth);

/** 요소가 안쪽 글을 잘라 숨기지 않고(scrollWidth ≤ clientWidth), 화면 오른쪽을 넘지 않는다 */
async function expectNotClipped(locator: Locator, name: string) {
    const m = await locator.first().evaluate((el) => {
        const r = el.getBoundingClientRect();
        return { scroll: el.scrollWidth, client: el.clientWidth, right: r.right, left: r.left, vw: window.innerWidth };
    });
    expect(m.scroll, `${name} 안쪽 넘침`).toBeLessThanOrEqual(m.client + 1);
    expect(m.left, `${name} 왼쪽`).toBeGreaterThanOrEqual(-0.5);
    expect(m.right, `${name} 오른쪽`).toBeLessThanOrEqual(m.vw + 0.5);
}

/** 글이 한 줄인지: 안의 글 조각이 그려진 줄(top) 수 */
const lineCount = (locator: Locator) =>
    locator.first().evaluate((el) => {
        const tops = new Set<number>();
        const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
        for (let n = walker.nextNode(); n; n = walker.nextNode()) {
            if (!(n.textContent ?? '').trim()) continue;
            const range = document.createRange();
            range.selectNodeContents(n);
            for (const r of range.getClientRects()) if (r.width > 1 && r.height > 1) tops.add(Math.round(r.top + r.height / 2));
        }
        // sr-only 글은 1px 상자라 위에서 빠진다
        return tops.size;
    });

/** 해석 15: 글자색과 겹친 배경(바깥→안 순서) */
async function contrastOf(locator: Locator): Promise<number> {
    const { color, layers } = await locator.first().evaluate((el) => {
        const layers: string[] = [];
        for (let e: Element | null = el; e; e = e.parentElement) {
            const bg = getComputedStyle(e).backgroundColor;
            layers.push(bg);
        }
        return { color: getComputedStyle(el).color, layers: layers.reverse() };
    });
    let [r, g, b] = [255, 255, 255];
    for (const layer of layers) {
        const [lr, lg, lb, la] = toSrgb(layer);
        if (la <= 0) continue;
        [r, g, b] = [lr * la + r * (1 - la), lg * la + g * (1 - la), lb * la + b * (1 - la)];
    }
    const [cr, cg, cb, ca] = toSrgb(color);
    const fg = `rgb(${cr * ca + r * (1 - ca)}, ${cg * ca + g * (1 - ca)}, ${cb * ca + b * (1 - ca)})`;
    return contrastRatio(fg, `rgb(${r}, ${g}, ${b})`);
}

/** 테두리 색의 채도(최대-최소 채널) */
const borderOf = (locator: Locator) => locator.first().evaluate((el) => getComputedStyle(el).borderTopColor);
const chroma = (value: string) => {
    const [r, g, b] = toSrgb(value);
    return Math.max(r, g, b) - Math.min(r, g, b);
};
const isGreenish = (value: string) => {
    const [r, g, b] = toSrgb(value);
    return g > r + 30 && g >= b;
};

async function backendCalls(method: string, path: string) {
    return (await readFakes()).calls.filter((c) => c.method === method && c.path === path);
}

/** 해석 5: role="status" 요소들의 그려진 글 */
const statusTexts = (page: Page) =>
    page.getByRole('status').evaluateAll((els) =>
        els.map((el) => (el as HTMLElement).innerText.replace(/\s+/g, ' ').trim()).filter(Boolean),
    );

async function expectToastText(page: Page, expected: string, timeout = 10_000) {
    await expect
        .poll(() => statusTexts(page), { message: `토스트 "${expected}"`, timeout, intervals: [100] })
        .toContain(expected);
}

/** 글이 든 role="status" 요소가 보인 시각·사라진 시각을 기록한다(9 보이는 시간) */
async function watchToast(page: Page, needle: string) {
    await page.evaluate((needle) => {
        const w = window as unknown as { __qaToast: { first: number | null; last: number | null } };
        w.__qaToast = { first: null, last: null };
        const shown = () =>
            [...document.querySelectorAll('[role="status"]')].some((el) => {
                if (!(el as HTMLElement).innerText.includes(needle)) return false;
                const r = el.getBoundingClientRect();
                if (r.width < 1 || r.height < 1) return false;
                for (let e: Element | null = el; e; e = e.parentElement) if (parseFloat(getComputedStyle(e).opacity) < 0.5) return false;
                return true;
            });
        const tick = () => {
            const now = performance.now();
            if (shown()) {
                if (w.__qaToast.first === null) w.__qaToast.first = now;
                w.__qaToast.last = now;
            }
        };
        setInterval(tick, 50);
    }, needle);
}
const toastSpan = (page: Page) =>
    page.evaluate(() => {
        const t = (window as unknown as { __qaToast: { first: number | null; last: number | null } }).__qaToast;
        return t.first === null || t.last === null ? null : t.last - t.first;
    });

const signIn = (page: Page) =>
    page.context().addCookies([{ name: 'refresh_token', value: 'refresh-e2e', url: BROWSER_URL }]);

const markWindow = (page: Page) => page.evaluate(() => ((window as unknown as { __qaMark: number }).__qaMark = 1));
const marked = (page: Page) => page.evaluate(() => (window as unknown as { __qaMark?: number }).__qaMark ?? null);

// ─── 화면 열기 ─────────────────────────────────────────────────
interface Screen {
    name: string;
    path: string;
    ready: (page: Page) => Promise<void>;
}
const SCREENS: Screen[] = [
    { name: '홈', path: '/', ready: async (page) => void (await expect(page.getByText(STUDY_TITLE).first()).toBeVisible()) },
    { name: '스터디', path: STUDY, ready: async (page) => void (await expect(studyH1(page)).toBeVisible()) },
    { name: '문제', path: QUIZ, ready: async (page) => void (await expect(quizH1(page)).toBeVisible()) },
    {
        name: '출제',
        path: CREATE,
        ready: async (page) => void (await expect(page.getByRole('heading', { level: 1, name: '문제 출제하기', exact: true })).toBeVisible()),
    },
    { name: '마이페이지', path: '/mypage', ready: async (page) => void (await expect(page.getByRole('heading', { level: 1, name: '마이페이지' })).toBeVisible()) },
];
function screen(name: string): Screen {
    const found = SCREENS.find((s) => s.name === name);
    if (!found) throw new Error(`화면 없음: ${name}`);
    return found;
}

async function openScreen(page: Page, target: Screen, options: FakeOptions = {}, width = 1280, height = 900) {
    await resetFakes(fakes(options));
    await page.setViewportSize({ width, height });
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await signIn(page);
    await page.goto(target.path);
    await target.ready(page);
}

const openStudy = (page: Page, options: FakeOptions = {}, width = 1280) => openScreen(page, screen('스터디'), options, width);
const openMypage = (page: Page, options: FakeOptions = {}, width = 1280) => openScreen(page, screen('마이페이지'), options, width);

// 출제 화면 칸
const byLabel = (page: Page, name: string) => page.getByLabel(new RegExp(`^\\s*${name}\\s*\\*?\\s*$`));
async function typeInEditor(page: Page, editor: Locator, t: string) {
    await editor.click();
    await page.keyboard.type(t);
}

/** 출제 화면에서 O/X 문제를 채워 낸다 */
async function createOxQuiz(page: Page) {
    await waitHydrated(byLabel(page, '문제 제목'));
    await byLabel(page, '문제 제목').fill('가짜 코인 새 문제');
    await typeInEditor(page, byLabel(page, '문제 내용'), '가짜 새 본문');
    await pickDeadline(page, addDays(kstDate(), 2));
    await typeInEditor(page, byLabel(page, '해설'), '가짜 새 해설');
    await pick(page, 'O/X').click();
    await pick(page, '정답 O').click();
    await page.getByRole('button', { name: '문제 출제하기', exact: true }).click();
}

/** 풀이 화면에서 O를 골라 낸다 */
async function answerO(page: Page) {
    await waitHydrated(quizH1(page));
    await pick(page, 'O').click();
    await answerSubmit(page).click();
}

// ═════════════════════════════════════════════════════════════
// 보유 코인 표시(1~5)
// ═════════════════════════════════════════════════════════════
test.describe('1. 헤더 프로필 링크 안, 닉네임 옆에 "동전 아이콘 + N 코인" 배지(모든 화면)', () => {
    for (const target of SCREENS) {
        for (const width of [1280, 360]) {
            test(`${target.name}(${width}px)`, async ({ page }) => {
                await openScreen(page, target, { balance: 24 }, width);
                const link = profileLink(page);
                await expect(link).toHaveCount(1);
                const badge = await expectBadge(link, '24 코인');
                await expect(badge).toBeVisible();
                const icon = badge.locator('svg').first();
                const ib = await rect(icon);
                expect(ib.width, '아이콘 폭').toBeGreaterThan(4);
                if (width >= 640) {
                    const nick = text(link, ME.nickname);
                    await expect(nick).toBeVisible();
                    expect((await rect(badge)).x, '배지는 닉네임 오른쪽').toBeGreaterThanOrEqual((await rect(nick)).x + (await rect(nick)).width - 1);
                }
            });
        }
    }
});

test.describe('2. 마이페이지 프로필 카드의 이메일 아래에 같은 배지', () => {
    for (const width of [1280, 360]) {
        test(`${width}px`, async ({ page }) => {
            await openMypage(page, { balance: 24 }, width);
            const email = text(page, ME.email);
            const profile = await cardOf(page, email);
            const badge = await expectBadge(profile, '24 코인');
            const eb = await rect(email);
            const bb = await rect(badge);
            expect(bb.y, '이메일 아래').toBeGreaterThanOrEqual(eb.y + eb.height - 1);
            expect(bb.height, '한 줄 크기').toBeLessThanOrEqual(40);
            expect(await lineCount(badge), '한 줄').toBe(1);
            const pb = await rect(profile);
            expect(bb.x, '카드 안').toBeGreaterThanOrEqual(pb.x);
            expect(bb.x + bb.width, '카드 안').toBeLessThanOrEqual(pb.x + pb.width + 0.5);
        });
    }
});

test.describe('3. 잔액은 GET /users/me의 coinBalance. 없거나 못 읽으면 배지만 숨김', () => {
    test('coinBalance 값(7)이 그대로 보인다', async ({ page }) => {
        await openScreen(page, screen('홈'), { balance: 7 });
        await expectBadge(profileLink(page), '7 코인');
    });

    test('coinBalance 필드가 없으면 헤더·마이페이지에 배지가 없고 나머지는 그대로', async ({ page }) => {
        await openMypage(page, { balance: undefined });
        const link = profileLink(page);
        await expect(link).toHaveCount(1);
        await expect(text(link, ME.nickname)).toBeVisible();
        await expect(banner(page).getByRole('link', { name: 'Deeps', exact: true })).toBeVisible();
        await expectNoBadge(link);
        const profile = await cardOf(page, text(page, ME.email));
        await expectNoBadge(profile);
        await expect(heading(page, ACCOUNT_HEADING)).toBeVisible();
        await expect(dialogs(page)).toHaveCount(0);
    });

    test('coinBalance가 null이면 배지가 없다', async ({ page }) => {
        await openScreen(page, screen('홈'), { balance: null });
        await expect(profileLink(page)).toHaveCount(1);
        await expectNoBadge(profileLink(page));
    });

    // 지금(구현 전)도 내 정보를 못 읽으면 헤더 프로필 링크가 없다. "나머지 헤더 그대로"는 그 모양 그대로로 본다(링크 유무는 보지 않는다).
    test('내 정보(GET /users/me)가 500이면 배지가 없고 로고·홈은 그대로, 오류 모달 없음', async ({ page }) => {
        await openScreen(page, screen('홈'), {
            extra: { errors: { 'GET /users/me': { status: 500, body: { statusCode: 500 } } } },
        });
        await page.waitForLoadState('networkidle');
        await expect(banner(page).getByRole('link', { name: 'Deeps', exact: true })).toBeVisible();
        await expectNoBadge(banner(page));
        await expect(dialogs(page)).toHaveCount(0);
    });
});

test.describe('4. 헤더 링크 이름에 닉네임과 보유 코인', () => {
    for (const width of [1280, 360]) {
        test(`${width}px`, async ({ page }) => {
            await openScreen(page, screen('스터디'), { balance: 24 }, width);
            const link = profileLink(page);
            await expectBadge(link, '24 코인');
            await expect(link).toHaveAccessibleName(/tester/);
            await expect(link).not.toHaveAccessibleName('tester');
            await expect(link).toHaveAccessibleName(/보유/);
            await expect(link).toHaveAccessibleName(/24/);
            await expect(link).toHaveAccessibleName(/코인/);
        });
    }
});

test.describe('5. 0은 "0 코인", 큰 수는 천 단위 쉼표이고 헤더가 넘치지 않는다', () => {
    test('0 코인(헤더·프로필 카드)', async ({ page }) => {
        await openMypage(page, { balance: 0 });
        await expectBadge(profileLink(page), '0 코인');
        await expectBadge(await cardOf(page, text(page, ME.email)), '0 코인');
        await expect(profileLink(page)).toHaveAccessibleName(/0/);
    });

    for (const width of [1280, 360]) {
        test(`1,234,567 코인(${width}px), 한 줄, 넘침 없음`, async ({ page }) => {
            await openMypage(page, { balance: 1234567 }, width);
            const badge = await expectBadge(profileLink(page), '1,234,567 코인');
            expect(await lineCount(badge), '한 줄').toBe(1);
            await expectNotClipped(badge, '헤더 배지');
            expect(await pageOverflow(page), '가로 넘침').toBeLessThanOrEqual(0);
            await expectBadge(await cardOf(page, text(page, ME.email)), '1,234,567 코인');
            await expect(profileLink(page)).toHaveAccessibleName(/1,?234,?567/);
        });
    }
});

// ═════════════════════════════════════════════════════════════
// 출제·답변 보상(6~11)
// ═════════════════════════════════════════════════════════════
test.describe('6·9·10. 출제 보상 토스트와 헤더 숫자', () => {
    test('출제 보상만: "문제를 출제해 1코인을 받았어요.", 헤더 24 -> 25, 새로고침 없음', async ({ page }) => {
        await openScreen(page, screen('출제'), { balance: 24, q: null, quests: questState({ create: 1, solve: 0 }) });
        await expectBadge(profileLink(page), '24 코인');
        await markWindow(page);
        await createOxQuiz(page);
        await expectToastText(page, CREATE_REWARD);
        expect(await statusTexts(page), '옛 글 아님').not.toContain(CREATED_TOAST);
        await expectBadge(profileLink(page), '25 코인', '헤더 새 잔액');
        expect(await marked(page), '새로고침 없음').toBe(1);
        const posts = await backendCalls('POST', `/studies/${S}/deeps`);
        expect(posts).toHaveLength(1);
    });

    test('이번 달 첫 출제(퀘스트 1회): 두 문장 토스트, 헤더 0 -> 2, 4초 안팎 보임', async ({ page }) => {
        await openScreen(page, screen('출제'), { balance: 0, q: null, quests: null });
        await expectBadge(profileLink(page), '0 코인');
        await markWindow(page);
        await watchToast(page, CREATE_REWARD);
        await createOxQuiz(page);
        const both = `${CREATE_REWARD} ${questReward(1, 1)}`;
        await expectToastText(page, both);
        await expectBadge(profileLink(page), '2 코인', '헤더 새 잔액');
        expect(await marked(page), '새로고침 없음').toBe(1);
        await page.waitForTimeout(7_000);
        const span = await toastSpan(page);
        expect(span, '두 문장 토스트가 보인 시간(ms)').not.toBeNull();
        expect(span ?? 0).toBeGreaterThanOrEqual(3_500);
        expect(span ?? 0).toBeLessThanOrEqual(6_000);
    });

    test('한 문장 보상 토스트는 지금처럼 짧다(3.4초 이하)', async ({ page }) => {
        await openScreen(page, screen('출제'), { balance: 24, q: null, quests: questState({ create: 1, solve: 0 }) });
        await watchToast(page, CREATE_REWARD);
        await createOxQuiz(page);
        await expectToastText(page, CREATE_REWARD);
        await page.waitForTimeout(6_000);
        const span = await toastSpan(page);
        expect(span, '한 문장 토스트가 보인 시간(ms)').not.toBeNull();
        expect(span ?? Infinity).toBeLessThanOrEqual(3_400);
    });

    test('출제 3회째(퀘스트 3회): "월간 퀘스트 3회 달성으로 3코인도 받았어요." 헤더 10 -> 14', async ({ page }) => {
        await openScreen(page, screen('출제'), { balance: 10, q: null, quests: questState({ create: 2, solve: 0 }) });
        await createOxQuiz(page);
        await expectToastText(page, `${CREATE_REWARD} ${questReward(3, 3)}`);
        await expectBadge(profileLink(page), '14 코인');
    });
});

test.describe('7·9·10. 첫 답변 보상 토스트와 헤더 숫자', () => {
    test('답변 보상만: "답변을 작성해 1코인을 받았어요.", 헤더 24 -> 25', async ({ page }) => {
        await openScreen(page, screen('문제'), { balance: 24, quests: questState({ create: 0, solve: 1 }) });
        await expectBadge(profileLink(page), '24 코인');
        await markWindow(page);
        await answerO(page);
        await expectToastText(page, ANSWER_REWARD);
        expect(await statusTexts(page), '옛 글 아님').not.toContain(SUBMITTED_TOAST);
        await expectBadge(profileLink(page), '25 코인');
        expect(await marked(page)).toBe(1);
    });

    test('풀기 5회째(퀘스트 5회): 두 문장, 헤더 30 -> 36', async ({ page }) => {
        await openScreen(page, screen('문제'), { balance: 30, quests: questState({ create: 0, solve: 4 }) });
        await answerO(page);
        await expectToastText(page, `${ANSWER_REWARD} ${questReward(5, 5)}`);
        await expectBadge(profileLink(page), '36 코인');
    });

    test('마감 순간 자동 제출도 "답변을 작성해 1코인을 받았어요."와 새 잔액', async ({ page }) => {
        test.setTimeout(60_000);
        await openScreen(page, screen('문제'), { balance: 24, q: quiz({ expiresIn: 12 * SEC }), quests: questState({ create: 0, solve: 1 }) });
        await waitHydrated(quizH1(page));
        await pick(page, 'O').click();
        await expectToastText(page, ANSWER_REWARD, 25_000);
        await expectBadge(profileLink(page), '25 코인');
        expect(await backendCalls('POST', `/studies/${S}/deeps/${Q}/answers`)).toHaveLength(1);
    });

    test('스터디 화면에서 들어가 답변하고 뒤로 오면 카드·사이드바 안내가 새 진행 수(풀기 2 -> 3)', async ({ page }) => {
        await openStudy(page, { balance: 10, quests: questState({ create: 0, solve: 2 }) });
        const card = await questCard(page);
        await expect(text(questRow(card, SOLVE_ROW), '2/5회')).toBeVisible();
        await expect(noteText(page, SIDEBAR_NOTES[2])).toBeVisible();
        await markWindow(page);
        await clickUntilUrl(page, page.getByText(TITLE, { exact: true }).first(), `${BROWSER_URL}${QUIZ}`);
        await answerO(page);
        await expectToastText(page, `${ANSWER_REWARD} ${questReward(3, 3)}`);
        await expectBadge(profileLink(page), '14 코인');
        // 문제 화면에 사이드바 안내가 있으면 그것도 새 값이어야 한다
        if (await noteText(page, SIDEBAR_NOTES[2]).count()) {
            await expect(noteText(page, SIDEBAR_NOTES[3]), '문제 화면 사이드바 안내').toBeVisible();
        }
        await page.goBack();
        await expect(studyH1(page)).toBeVisible();
        const again = await questCard(page);
        await expect(text(questRow(again, SOLVE_ROW), '3/5회')).toBeVisible();
        await expect(noteText(page, SIDEBAR_NOTES[3])).toBeVisible();
        await expectBadge(profileLink(page), '14 코인');
        expect(await marked(page), '새로고침 없음').toBe(1);
    });
});

test.describe('8. 문제 수정·답변 수정은 토스트가 지금 그대로이고 잔액이 그대로', () => {
    test('답변을 낸 뒤 고치면 "답변을 수정했어요.", 헤더 25 그대로', async ({ page }) => {
        await openScreen(page, screen('문제'), { balance: 24, quests: questState({ create: 0, solve: 1 }) });
        await answerO(page);
        await expectToastText(page, ANSWER_REWARD);
        await expectBadge(profileLink(page), '25 코인');
        await clickUntilVisible(page.getByRole('button', { name: '답변 수정하기', exact: true }), pick(page, 'X'));
        await pick(page, 'X').click();
        await answerSubmit(page).click();
        await expectToastText(page, UPDATED_ANSWER_TOAST);
        await page.waitForTimeout(1_000);
        const texts = await statusTexts(page);
        expect(texts.join(' '), '수정에는 보상 글 없음').not.toMatch(/코인/);
        await expectBadge(profileLink(page), '25 코인');
        expect((await readFakes()).user, '가짜 잔액 그대로').toMatchObject({ coinBalance: 25 });
    });

    test('내 문제를 고치면 "문제를 수정했어요.", 헤더 24 그대로', async ({ page }) => {
        await openScreen(page, screen('문제'), { balance: 24, q: quiz({ mine: true }) });
        await expectBadge(profileLink(page), '24 코인');
        await waitHydrated(quizH1(page));
        await clickUntilVisible(
            page.getByRole('button', { name: '문제 수정하기', exact: true }),
            page.getByRole('heading', { level: 1, name: '문제 수정하기', exact: true }),
        );
        await waitHydrated(byLabel(page, '문제 제목'));
        await byLabel(page, '문제 제목').fill(`${TITLE} 고침`);
        await page.getByRole('button', { name: '수정 내용 저장하기', exact: true }).click();
        await expectToastText(page, UPDATED_TOAST);
        await page.waitForTimeout(1_000);
        expect((await statusTexts(page)).join(' '), '수정에는 보상 글 없음').not.toMatch(/코인/);
        await expectBadge(profileLink(page), '24 코인');
    });
});

test.describe('11. 응답에 보상 정보가 없으면(옛 백엔드) 토스트·배지가 지금 그대로', () => {
    test('출제: "문제를 출제했어요.", 배지 3 그대로', async ({ page }) => {
        await openScreen(page, screen('출제'), { balance: 3, coins: false, q: null });
        await expectBadge(profileLink(page), '3 코인');
        await createOxQuiz(page);
        await expectToastText(page, CREATED_TOAST);
        await page.waitForTimeout(1_000);
        expect((await statusTexts(page)).join(' ')).not.toMatch(/코인/);
        await expectBadge(profileLink(page), '3 코인');
        await expect(dialogs(page)).toHaveCount(0);
    });

    test('답변: "답변을 제출했어요.", 배지 3 그대로', async ({ page }) => {
        await openScreen(page, screen('문제'), { balance: 3, coins: false });
        await answerO(page);
        await expectToastText(page, SUBMITTED_TOAST);
        await page.waitForTimeout(1_000);
        expect((await statusTexts(page)).join(' ')).not.toMatch(/코인/);
        await expectBadge(profileLink(page), '3 코인');
        await expect(dialogs(page)).toHaveCount(0);
    });

    test('잔액 필드도 없는 옛 백엔드: 출제 토스트 그대로, 배지 없음', async ({ page }) => {
        await openScreen(page, screen('출제'), { balance: undefined, coins: false, q: null });
        await createOxQuiz(page);
        await expectToastText(page, CREATED_TOAST);
        await expectNoBadge(banner(page));
    });
});

// ═════════════════════════════════════════════════════════════
// 월간 퀘스트 카드(12~17)
// ═════════════════════════════════════════════════════════════
test.describe('12. 스터디 aside 맨 위·마이페이지 aside(프로필 아래)의 "월간 퀘스트" 카드', () => {
    test('스터디: 추천 랭킹 위, 같은 열, 제목·도움말·초기화 글·두 줄 N/5회', async ({ page }) => {
        await openStudy(page, { quests: questState({ create: 2, solve: 4 }) });
        const card = await questCard(page);
        const ranking = heading(page, RANKING_HEADING);
        await expect(ranking).toBeVisible();
        const cb = await rect(card);
        const rb = await rect(ranking);
        expect(cb.y + cb.height, '추천 랭킹 위').toBeLessThanOrEqual(rb.y);
        expect(rb.x, '같은 열').toBeGreaterThanOrEqual(cb.x - 1);
        expect(rb.x, '같은 열').toBeLessThanOrEqual(cb.x + cb.width);
        await expect(button(card, QUEST_HELP)).toHaveCount(1);
        await expect(text(card, QUEST_RESET)).toBeVisible();
        await expect(text(questRow(card, CREATE_ROW), '2/5회')).toBeVisible();
        await expect(text(questRow(card, SOLVE_ROW), '4/5회')).toBeVisible();
    });

    test('마이페이지: 프로필 카드 아래, 같은 열', async ({ page }) => {
        await openMypage(page, { quests: questState({ create: 1, solve: 0 }) });
        const card = await questCard(page);
        const profile = await cardOf(page, text(page, ME.email));
        const pb = await rect(profile);
        const cb = await rect(card);
        expect(cb.y, '프로필 카드 아래').toBeGreaterThanOrEqual(pb.y + pb.height - 1);
        expect(Math.abs(cb.x - pb.x), '같은 왼쪽').toBeLessThanOrEqual(1);
        await expect(text(questRow(card, CREATE_ROW), '1/5회')).toBeVisible();
        await expect(text(questRow(card, SOLVE_ROW), '0/5회')).toBeVisible();
    });

    test('5회를 넘으면 "5/5회"', async ({ page }) => {
        await openStudy(page, { quests: questState({ create: 9, solve: 5 }) });
        const card = await questCard(page);
        await expect(text(questRow(card, CREATE_ROW), '5/5회')).toBeVisible();
        await expect(text(questRow(card, SOLVE_ROW), '5/5회')).toBeVisible();
        expect(await visualText(card)).not.toContain('9/5회');
    });

    test('단계 점: 채운 단계는 확인 아이콘·초록 테두리, 남은 단계는 숫자·회색', async ({ page }) => {
        await openStudy(page, { quests: questState({ create: 3, solve: 0 }) });
        const card = await questCard(page);
        await expect(dots(card)).toHaveCount(6);
        const create = questRow(card, CREATE_ROW);
        for (const [level, got] of [
            [1, true],
            [3, true],
            [5, false],
        ] as const) {
            const dot = create.getByRole('img', { name: dotName(level, got), exact: true });
            await expect(dot, `출제 ${level}`).toHaveCount(1);
            const shown = await visualText(dot);
            if (got) {
                await expect(dot.locator('svg'), `출제 ${level} 확인 아이콘`).toHaveCount(1);
                expect(shown, `출제 ${level} 숫자 없음`).not.toMatch(/\d/);
                expect(isGreenish(await borderOf(dot)), `출제 ${level} 강조색 ${await borderOf(dot)}`).toBe(true);
            } else {
                expect(shown, `출제 ${level} 숫자`).toBe(String(level));
                expect(chroma(await borderOf(dot)), `출제 ${level} 회색 ${await borderOf(dot)}`).toBeLessThanOrEqual(40);
            }
        }
        const solve = questRow(card, SOLVE_ROW);
        for (const level of [1, 3, 5]) {
            await expect(solve.getByRole('img', { name: dotName(level, false), exact: true }), `풀기 ${level}`).toHaveCount(1);
        }
    });

    for (const target of ['홈', '문제', '출제']) {
        test(`${target} 화면에는 카드가 없다`, async ({ page }) => {
            await openScreen(page, screen(target), {});
            await page.waitForLoadState('networkidle');
            await expect(page.getByRole('heading', { name: QUEST_TITLE, exact: true })).toHaveCount(0);
        });
    }
});

test.describe('13. 단계 점 안내는 마우스·키보드 포커스로 보이고, 보조기기는 달성 여부를 읽는다', () => {
    test('마우스를 올리면 "1회 달성 · 1코인 지급"이 보이고, 떼면 사라진다', async ({ page }) => {
        await openStudy(page, { quests: questState({ create: 1, solve: 0 }) });
        const card = await questCard(page);
        const dot = questRow(card, CREATE_ROW).getByRole('img', { name: dotName(1, true), exact: true });
        await expect(text(card, tipText(1))).toHaveCount(0);
        await dot.hover();
        await expect(text(card, tipText(1))).toBeVisible();
        await page.mouse.move(0, 0);
        await expect(text(card, tipText(1))).toHaveCount(0);
    });

    test('Tab으로 점에 가면 안내가 보이고, Esc로 숨는다', async ({ page }) => {
        await openStudy(page, { quests: questState({ create: 1, solve: 0 }) });
        const card = await questCard(page);
        await waitHydrated(button(card, QUEST_HELP));
        // 순차 포커스 시작점을 카드의 초기화 글로 둔다
        await text(card, QUEST_RESET).click();
        const order: string[] = [];
        for (let i = 0; i < 8; i += 1) {
            await page.keyboard.press('Tab');
            const label = await page.evaluate(() => document.activeElement?.getAttribute('aria-label') ?? document.activeElement?.textContent ?? '');
            order.push(label.trim());
            if (label === dotName(1, true)) break;
        }
        expect(order, 'Tab으로 첫 단계 점에 간다').toContain(dotName(1, true));
        await expect(text(card, tipText(1)), '키보드 포커스 안내').toBeVisible();
        await page.keyboard.press('Escape');
        await expect(text(card, tipText(1)), 'Esc로 숨김').toHaveCount(0);
        // 다음 점으로 가면 그 점의 안내가 보인다
        await page.keyboard.press('Tab');
        await expect(text(card, tipText(3))).toBeVisible();
    });

    test('단계 점 6개 모두 Tab으로 갈 수 있다(tabindex 0)', async ({ page }) => {
        await openStudy(page, { quests: questState({ create: 2, solve: 5 }) });
        const card = await questCard(page);
        const all = dots(card);
        await expect(all).toHaveCount(6);
        for (let i = 0; i < 6; i += 1) await expect(all.nth(i)).toHaveAttribute('tabindex', '0');
        const names = await all.evaluateAll((els) => els.map((el) => el.getAttribute('aria-label')));
        expect(names).toEqual([dotName(1, true), dotName(3, false), dotName(5, false), dotName(1, true), dotName(3, true), dotName(5, true)]);
    });
});

test.describe('14. 도움말 아이콘은 Tab으로 가고 카드 안 설명 상자를 연다(aria-expanded)', () => {
    test('Tab -> Enter로 열고 다시 Enter로 닫는다', async ({ page }) => {
        await openStudy(page);
        const card = await questCard(page);
        const help = button(card, QUEST_HELP);
        await waitHydrated(help);
        await expect(help).toHaveAttribute('aria-expanded', 'false');
        const controls = await help.getAttribute('aria-controls');
        expect(controls, 'aria-controls').toBeTruthy();
        const box = page.locator(`[id="${controls}"]`);
        await text(card, QUEST_TITLE).click();
        let focused = false;
        for (let i = 0; i < 4 && !focused; i += 1) {
            await page.keyboard.press('Tab');
            focused = await help.evaluate((el) => el === document.activeElement);
        }
        expect(focused, 'Tab으로 도움말 버튼에 간다').toBe(true);
        await page.keyboard.press('Enter');
        await expect(help).toHaveAttribute('aria-expanded', 'true');
        await expect(box).toBeVisible();
        const boxText = await visualText(box);
        expect(boxText).toContain('1·3·5');
        expect(boxText).toContain('코인');
        // 설명 상자는 카드 안
        expect(await card.evaluate((c, id) => c.contains(document.getElementById(id ?? '')), controls)).toBe(true);
        await page.keyboard.press('Enter');
        await expect(help).toHaveAttribute('aria-expanded', 'false');
        await expect(box).toBeHidden();
    });
});

test.describe('15. 넓은 화면 펼친 사이드바 아래 퀘스트 안내(풀기 기준), 접힘·서랍에서는 숨김', () => {
    for (const solve of [0, 1, 2, 3, 4, 5, 8]) {
        const note = SIDEBAR_NOTES[Math.min(solve, 5)];
        test(`풀기 ${solve}회: "${note}"`, async ({ page }) => {
            await openStudy(page, { quests: questState({ create: 0, solve }) });
            const shown = noteText(page, note);
            await expect(shown).toBeVisible();
            await expect(shown).toHaveCount(1);
            const home = page.getByRole('link', { name: '홈', exact: true }).filter({ visible: true }).first();
            expect((await rect(shown)).y, '메뉴 아래').toBeGreaterThan((await rect(home)).y);
            expect(await shown.evaluate((el) => !el.closest('main')), '사이드바(본문 밖)').toBe(true);
        });
    }

    test('홈·마이페이지에서도 보인다', async ({ page }) => {
        for (const target of ['홈', '마이페이지']) {
            await openScreen(page, screen(target), { quests: questState({ create: 0, solve: 1 }) });
            await expect(noteText(page, SIDEBAR_NOTES[1]), target).toBeVisible();
        }
    });

    test('사이드바를 접으면 숨고 펼치면 다시 보인다', async ({ page }) => {
        await openStudy(page, { quests: questState({ create: 0, solve: 1 }) });
        await expect(noteText(page, SIDEBAR_NOTES[1])).toBeVisible();
        const toggle = sidebarToggle(page);
        await waitHydrated(toggle);
        await expect(toggle).toHaveAttribute('aria-expanded', 'true');
        await toggle.click();
        await expect(toggle).toHaveAttribute('aria-expanded', 'false');
        await expect(noteText(page, SIDEBAR_NOTES[1])).toHaveCount(0);
        await toggle.click();
        await expect(noteText(page, SIDEBAR_NOTES[1])).toBeVisible();
    });

    test('좁은 화면(1023px) 서랍에서는 숨김', async ({ page }) => {
        await openStudy(page, { quests: questState({ create: 0, solve: 1 }) }, 1023);
        const toggle = sidebarToggle(page);
        await waitHydrated(toggle);
        await clickUntilVisible(toggle, page.getByRole('dialog'));
        await expect(page.getByRole('dialog').getByRole('link', { name: '홈', exact: true })).toBeVisible();
        await expect(noteText(page, SIDEBAR_NOTES[1])).toHaveCount(0);
    });
});

test.describe('16. 퀘스트는 GET /api/users/me/quests로 읽고, 읽는 중 Skeleton, 실패·404면 카드·안내만 없다', () => {
    test('스터디·마이페이지를 열면 BFF가 백엔드 GET /users/me/quests를 부른다', async ({ page }) => {
        const bff: string[] = [];
        page.on('request', (r) => {
            const u = new URL(r.url());
            if (u.pathname === '/api/users/me/quests') bff.push(r.method());
        });
        await openStudy(page);
        await questCard(page);
        expect(bff, 'BFF 경로').toContain('GET');
        expect((await backendCalls('GET', QUESTS_PATH)).length).toBeGreaterThanOrEqual(1);
    });

    test('읽는 중에는 카드 자리에 aria-busy Skeleton, 다 읽으면 카드', async ({ page }) => {
        await resetFakes(fakes({ extra: { delays: { [`GET ${QUESTS_PATH}`]: 4_000 } } }));
        await page.setViewportSize({ width: 1280, height: 900 });
        await signIn(page);
        await page.goto(STUDY);
        await expect(studyH1(page)).toBeVisible();
        await expect(heading(page, QUEST_TITLE)).toHaveCount(0);
        const busy = page.locator('[aria-busy="true"]').filter({ visible: true });
        await expect
            .poll(async () => {
                const all = await busy.all();
                for (const b of all) {
                    const r = await b.boundingBox();
                    if (r && r.height >= 100) return true;
                }
                return false;
            }, { message: '높이 100px 이상인 aria-busy 자리', timeout: 3_000 })
            .toBe(true);
        await expect(heading(page, QUEST_TITLE)).toBeVisible({ timeout: 10_000 });
    });

    const failures: [string, Partial<FakeOptions>][] = [
        ['500', { extra: { errors: { [`GET ${QUESTS_PATH}`]: { status: 500, body: { statusCode: 500 } } } } }],
        ['404(백엔드에 없음)', { coins: false }],
    ];
    for (const [name, options] of failures) {
        test(`${name}: 스터디 화면은 그대로, 카드·안내·오류 모달 없음`, async ({ page }) => {
            await openStudy(page, { ...options, quests: questState({ create: 0, solve: 1 }) });
            await page.waitForLoadState('networkidle');
            await page.waitForTimeout(500);
            await expect(heading(page, RANKING_HEADING)).toBeVisible();
            await expect(page.getByRole('heading', { name: QUEST_TITLE, exact: true })).toHaveCount(0);
            await expect(noteText(page, SIDEBAR_NOTES[1])).toHaveCount(0);
            await expect(page.locator('[aria-busy="true"]').filter({ visible: true }), 'Skeleton이 남지 않음').toHaveCount(0);
            await expect(dialogs(page)).toHaveCount(0);
        });

        test(`${name}: 마이페이지는 그대로, 카드 없음`, async ({ page }) => {
            await openMypage(page, { ...options });
            await page.waitForLoadState('networkidle');
            await expect(heading(page, ACCOUNT_HEADING)).toBeVisible();
            await expect(text(page, ME.email)).toBeVisible();
            await expect(page.getByRole('heading', { name: QUEST_TITLE, exact: true })).toHaveCount(0);
            await expect(dialogs(page)).toHaveCount(0);
        });
    }
});

test.describe('17. 진행 수는 백엔드 값 그대로(프론트에서 월을 계산하지 않음)', () => {
    test('새 달 응답(0회)이면 0/5회부터', async ({ page }) => {
        await openStudy(page, { quests: questState({ create: 5, solve: 3 }) });
        const card = await questCard(page);
        await expect(text(questRow(card, CREATE_ROW), '5/5회')).toBeVisible();
        // 월이 바뀌어 백엔드가 0회를 준다
        await patchFakes({ quests: questState({ create: 0, solve: 0 }) });
        await page.reload();
        await expect(studyH1(page)).toBeVisible();
        const again = await questCard(page);
        await expect(text(questRow(again, CREATE_ROW), '0/5회')).toBeVisible();
        await expect(text(questRow(again, SOLVE_ROW), '0/5회')).toBeVisible();
        await expect(dots(again).filter({ has: page.locator('svg') })).toHaveCount(0);
    });

    test('브라우저 시계가 다음 달이어도 백엔드 값(3회)을 그대로 보인다', async ({ page }) => {
        const nextMonth = new Date(Date.now() + 40 * DAY);
        await page.clock.setFixedTime(nextMonth);
        await openStudy(page, { quests: questState({ create: 3, solve: 2 }) });
        const card = await questCard(page);
        await expect(text(questRow(card, CREATE_ROW), '3/5회')).toBeVisible();
        await expect(text(questRow(card, SOLVE_ROW), '2/5회')).toBeVisible();
    });
});

// ═════════════════════════════════════════════════════════════
// 코인 내역(18~22)
// ═════════════════════════════════════════════════════════════
const rows = (card: Locator) => card.locator('li').filter({ visible: true });

test.describe('18. 마이페이지 "코인 내역": 새것부터 날짜·이유·증감, 오른쪽 열 계정 관리 위', () => {
    test('자리: 계정 관리 카드 위, 같은 열', async ({ page }) => {
        await openMypage(page, { tx: txList(3) });
        const card = await historyCard(page);
        const account = await cardOf(page, heading(page, ACCOUNT_HEADING));
        const hb = await rect(card);
        const ab = await rect(account);
        expect(hb.y + hb.height, '계정 관리 위').toBeLessThanOrEqual(ab.y + 1);
        expect(Math.abs(hb.x - ab.x), '같은 왼쪽').toBeLessThanOrEqual(1);
        const profile = await cardOf(page, text(page, ME.email));
        expect(hb.x, '오른쪽 열(프로필 카드 오른쪽)').toBeGreaterThan((await rect(profile)).x + 10);
    });

    test('이유 네 가지와 "+N", KST "YYYY.MM.DD HH:mm"', async ({ page }) => {
        const tx: FakeCoinTransaction[] = [
            { id: 't-1', amount: 1, balanceAfter: 10, reason: 'DEEPS_CREATED', createdAt: '2026-12-14T04:05:00.000Z' },
            { id: 't-2', amount: 3, balanceAfter: 9, reason: 'QUEST_SOLVE', createdAt: '2026-12-13T23:59:00.000Z' },
            { id: 't-3', amount: 1, balanceAfter: 6, reason: 'ANSWER_SUBMITTED', createdAt: '2026-11-30T15:30:00.000Z' },
            { id: 't-4', amount: 5, balanceAfter: 5, reason: 'QUEST_CREATE', createdAt: '2026-11-30T14:59:00.000Z' },
        ];
        // 순서를 섞어 넣어도 새것부터 보인다
        await openMypage(page, { tx: [tx[2], tx[0], tx[3], tx[1]] });
        const card = await historyCard(page);
        await expect(rows(card)).toHaveCount(4);
        const expected = [
            ['문제 출제', '2026.12.14 13:05', '+1'],
            ['월간 퀘스트 · 문제 풀기 3회 달성', '2026.12.14 08:59', '+3'],
            ['답변 작성', '2026.12.01 00:30', '+1'],
            ['월간 퀘스트 · 문제 출제 5회 달성', '2026.11.30 23:59', '+5'],
        ];
        for (let i = 0; i < expected.length; i += 1) {
            const [reason, when, delta] = expected[i];
            const row = rows(card).nth(i);
            const shown = await visualText(row);
            expect(shown, `${i + 1}번 줄 이유`).toContain(reason);
            expect(shown, `${i + 1}번 줄 날짜`).toContain(when);
            expect(shown, `${i + 1}번 줄 증감(부호)`).toMatch(new RegExp(`(^|\\s)\\${delta}(\\s|$)`));
            expect(shown, `${i + 1}번 줄 잔액은 보이지 않음`).not.toMatch(/(^|\s)(10|9|6)(\s|$)/);
        }
        expect(kstStamp(tx[2].createdAt)).toBe('2026.12.01 00:30');
    });

    test('설명 글과 제목', async ({ page }) => {
        await openMypage(page, { tx: txList(1) });
        const card = await historyCard(page);
        await expect(text(card, '받은 코인과 쓴 코인을 최근 순서로 보여 줘요.')).toBeVisible();
    });
});

test.describe('19. 처음 20개, "더 보기"로 다음 20개, 다 보이면 버튼 없음', () => {
    test('45개: 20 -> 40 -> 45, 새것부터, cursor 요청, 포커스는 새 첫 줄', async ({ page }) => {
        const all = txList(45);
        await openMypage(page, { tx: all });
        const card = await historyCard(page);
        await expect(rows(card)).toHaveCount(20);
        const first = await backendCalls('GET', TX_PATH);
        expect(first.length, '첫 요청').toBeGreaterThanOrEqual(1);
        const q0 = new URLSearchParams(first[0].search);
        expect(q0.get('cursor') ?? '', '첫 요청에 cursor 없음').toBe('');
        if (q0.has('limit')) expect(q0.get('limit')).toBe('20');
        const more = button(card, MORE);
        await waitHydrated(more);
        await more.click();
        await expect(rows(card)).toHaveCount(40);
        const calls = await backendCalls('GET', TX_PATH);
        expect(new URLSearchParams(calls[calls.length - 1].search).get('cursor'), '두 번째 cursor').toBe('tx-20');
        await expect
            .poll(() => rows(card).nth(20).evaluate((el) => el === document.activeElement || el.contains(document.activeElement)), {
                message: '포커스는 새로 붙은 첫 줄',
            })
            .toBe(true);
        await button(card, MORE).click();
        await expect(rows(card)).toHaveCount(45);
        await expect(button(card, MORE), '다 보이면 버튼 없음').toHaveCount(0);
        // 줄 순서: 새것부터
        for (const i of [0, 19, 20, 39, 44]) {
            const shown = await visualText(rows(card).nth(i));
            expect(shown, `${i + 1}번 줄`).toContain(kstStamp(all[i].createdAt));
            expect(shown, `${i + 1}번 줄`).toContain(reasonText(all[i]));
        }
    });

    test('20개 이하면 버튼 없음', async ({ page }) => {
        await openMypage(page, { tx: txList(20) });
        const card = await historyCard(page);
        await expect(rows(card)).toHaveCount(20);
        await page.waitForLoadState('networkidle');
        await expect(button(card, MORE)).toHaveCount(0);
    });

    test('더 보기 실패: 오류 글, 보인 줄과 버튼은 남고 다시 누르면 이어진다', async ({ page }) => {
        await openMypage(page, { tx: txList(30) });
        const card = await historyCard(page);
        await expect(rows(card)).toHaveCount(20);
        await waitHydrated(button(card, MORE));
        await patchFakes({ errors: { [`GET ${TX_PATH}`]: { status: 500, body: { statusCode: 500 } } } });
        await button(card, MORE).click();
        await expect(text(card, HISTORY_MORE_FAILED)).toBeVisible();
        await expect(rows(card)).toHaveCount(20);
        await expect(dialogs(page)).toHaveCount(0);
        await patchFakes({ errors: { [`GET ${TX_PATH}`]: null } });
        await button(card, MORE).click();
        await expect(rows(card)).toHaveCount(30);
    });
});

test.describe('20. 내역이 없으면 안내 글', () => {
    test('빈 목록', async ({ page }) => {
        await openMypage(page, { tx: [] });
        const card = await historyCard(page);
        await expect(text(card, HISTORY_EMPTY)).toBeVisible();
        await expect(rows(card)).toHaveCount(0);
        await expect(button(card, MORE)).toHaveCount(0);
    });
});

test.describe('21. 내역을 못 읽으면 카드 안 오류 글·다시 시도, 나머지는 그대로. 401은 세션 만료 흐름', () => {
    for (const [name, options] of [
        ['500', { extra: { errors: { [`GET ${TX_PATH}`]: { status: 500, body: { statusCode: 500 } } } } }],
        ['404(백엔드에 없음)', { coins: false }],
    ] as [string, FakeOptions][]) {
        test(`${name}: 오류 글과 다시 시도`, async ({ page }) => {
            await openMypage(page, { tx: txList(3), ...options });
            const card = await historyCard(page);
            await expect(text(card, HISTORY_FAILED)).toBeVisible();
            await expect(button(card, RETRY)).toBeVisible();
            await expect(heading(page, ACCOUNT_HEADING)).toBeVisible();
            await expect(text(page, ME.email)).toBeVisible();
            await expect(dialogs(page)).toHaveCount(0);
        });
    }

    test('다시 시도로 읽힌다', async ({ page }) => {
        await openMypage(page, {
            tx: txList(3),
            extra: { errors: { [`GET ${TX_PATH}`]: { status: 500, body: { statusCode: 500 } } } },
        });
        const card = await historyCard(page);
        const retry = button(card, RETRY);
        await expect(retry).toBeVisible();
        await waitHydrated(retry);
        await patchFakes({ errors: { [`GET ${TX_PATH}`]: null } });
        await retry.click();
        await expect(rows(card)).toHaveCount(3);
        await expect(text(card, HISTORY_FAILED)).toHaveCount(0);
    });

    test('더 보기 중 세션이 끝나면(401) "로그인 세션이 만료되었어요"', async ({ page }) => {
        await openMypage(page, { tx: txList(30) });
        const card = await historyCard(page);
        await expect(rows(card)).toHaveCount(20);
        await waitHydrated(button(card, MORE));
        await patchFakes({ redis: { 'token:refresh-e2e': null }, accessTokens: [], refreshTokens: {}, rejectStatus: 401 });
        await button(card, MORE).click();
        await expect(page.getByText(SESSION_EXPIRED).filter({ visible: true }).first()).toBeVisible({ timeout: 10_000 });
    });
});

test.describe('22. 내역 줄에는 다른 사용자 이름·문제 제목이 없다', () => {
    test('응답에 대상 필드가 섞여 와도 보이지 않는다', async ({ page }) => {
        const tx = txList(2).map((t) => ({
            ...t,
            deepsTitle: OTHER_TITLE,
            title: OTHER_TITLE,
            nickname: OTHER_NICK,
            target: { nickname: OTHER_NICK, title: OTHER_TITLE },
        })) as FakeCoinTransaction[];
        await openMypage(page, { tx });
        const card = await historyCard(page);
        await expect(rows(card)).toHaveCount(2);
        const all = await card.evaluate((el) => el.textContent ?? '');
        expect(all).not.toContain(OTHER_TITLE);
        expect(all).not.toContain(OTHER_NICK);
    });
});

// ═════════════════════════════════════════════════════════════
// 탈퇴(23)
// ═════════════════════════════════════════════════════════════
test.describe('23. 탈퇴 확인 모달의 코인 안내', () => {
    test('글이 보이고 모달 설명으로도 읽힌다', async ({ page }) => {
        await openMypage(page);
        const trigger = button(page, WITHDRAW);
        await waitHydrated(trigger);
        const dialog = page.getByRole('dialog', { name: DIALOG_TITLE, exact: true }).or(page.getByRole('alertdialog', { name: DIALOG_TITLE, exact: true }));
        await clickUntilVisible(trigger, dialog);
        await expect(text(dialog, DIALOG_COIN_NOTE)).toBeVisible();
        await expect(text(dialog, DIALOG_DESC)).toBeVisible();
        await expect(dialog).toHaveAccessibleDescription(new RegExp(DIALOG_COIN_NOTE.replace(/[.]/g, '\\.')));
        await expect(dialog).toHaveAccessibleDescription(new RegExp(DIALOG_DESC.replace(/[.]/g, '\\.')));
    });
});

// ═════════════════════════════════════════════════════════════
// 24 BFF(로그인 없이 401) — 행렬은 auth-matrix.spec.ts
// ═════════════════════════════════════════════════════════════
test.describe('24. 새 BFF 경로: 로그인 없이 401, cursor·limit 전달', () => {
    for (const path of ['/api/users/me/quests', '/api/users/me/coin-transactions']) {
        test(`${path}: 쿠키 없이 401`, async ({ request }) => {
            await resetFakes(fakes());
            const res = await request.get(path, { timeout: 15_000 });
            expect(res.status()).toBe(401);
        });
    }

    test('내역 BFF는 cursor·limit을 백엔드에 넘기고 응답 모양을 그대로 준다', async ({ request }) => {
        await resetFakes(fakes({ tx: txList(30) }));
        const res = await request.get('/api/users/me/coin-transactions?cursor=tx-5&limit=3', {
            headers: { Cookie: 'refresh_token=refresh-e2e' },
            timeout: 15_000,
        });
        expect(res.status()).toBe(200);
        const body = await res.json();
        expect(body.items.map((t: { id: string }) => t.id)).toEqual(['tx-6', 'tx-7', 'tx-8']);
        expect(body.nextCursor).toBe('tx-8');
        const calls = await backendCalls('GET', TX_PATH);
        const q = new URLSearchParams(calls[calls.length - 1].search);
        expect(q.get('cursor')).toBe('tx-5');
        expect(q.get('limit')).toBe('3');
    });
});

// ═════════════════════════════════════════════════════════════
// 25 넘침
// ═════════════════════════════════════════════════════════════
test.describe('25. 좁은 폭·넓은 aside에서 헤더·퀘스트 카드·내역 카드가 넘치지 않는다', () => {
    const many = txList(5);
    for (const width of [320, 360, 640, 1024, 1280]) {
        test(`헤더(긴 닉네임·1,234,567 코인, ${width}px)`, async ({ page }) => {
            await openScreen(page, screen('홈'), { balance: 1234567, nickname: LONG_NICK }, width);
            const badge = await expectBadge(profileLink(page), '1,234,567 코인');
            expect(await lineCount(badge), '배지 한 줄').toBe(1);
            await expectNotClipped(badge, '헤더 배지');
            await expect(badge.locator('svg').first(), '아이콘').toBeVisible();
            expect(await pageOverflow(page), '가로 넘침').toBeLessThanOrEqual(0);
            // 헤더 한 줄: 로고·프로필 링크·배지가 헤더 상자 안
            const hb = await rect(banner(page));
            for (const [name, l] of [
                ['로고', banner(page).getByRole('link', { name: 'Deeps', exact: true })],
                ['프로필 링크', profileLink(page)],
                ['배지', badge],
            ] as [string, Locator][]) {
                const b = await rect(l);
                expect(b.y, `${name} 위`).toBeGreaterThanOrEqual(hb.y - 0.5);
                expect(b.y + b.height, `${name} 아래`).toBeLessThanOrEqual(hb.y + hb.height + 0.5);
                expect(b.x + b.width, `${name} 오른쪽`).toBeLessThanOrEqual(width + 0.5);
            }
            if (width < 640) {
                await expect(text(banner(page), LONG_NICK), '640px 미만 닉네임 숨김').toHaveCount(0);
            }
        });

        test(`스터디 퀘스트 카드(${width}px)`, async ({ page }) => {
            await openStudy(page, { quests: questState({ create: 3, solve: 5 }) }, width);
            const card = await questCard(page);
            await expectNotClipped(card, '퀘스트 카드');
            expect(await pageOverflow(page), '가로 넘침').toBeLessThanOrEqual(0);
        });

        test(`마이페이지 퀘스트·내역 카드(${width}px)`, async ({ page }) => {
            const long = many.map((t, i) => (i === 0 ? { ...t, reason: 'QUEST_SOLVE', amount: 5 } : t));
            await openMypage(page, { quests: questState({ create: 1, solve: 4 }), tx: long }, width);
            await expectNotClipped(await questCard(page), '퀘스트 카드');
            const card = await historyCard(page);
            await expect(rows(card)).toHaveCount(5);
            await expectNotClipped(card, '내역 카드');
            for (let i = 0; i < 5; i += 1) await expectNotClipped(rows(card).nth(i), `${i + 1}번 줄`);
            expect(await pageOverflow(page), '가로 넘침').toBeLessThanOrEqual(0);
        });
    }

    test('320px 퀘스트 툴팁이 카드 밖·화면 밖으로 나가지 않는다', async ({ page }) => {
        await openStudy(page, { quests: questState({ create: 1, solve: 0 }) }, 320);
        const card = await questCard(page);
        for (const level of [1, 5]) {
            const dot = questRow(card, CREATE_ROW).getByRole('img', { name: new RegExp(`^${level}회 달성`) });
            await dot.hover();
            const tip = text(card, tipText(level));
            await expect(tip).toBeVisible();
            const b = await rect(tip);
            expect(b.x, `${level} 툴팁 왼쪽`).toBeGreaterThanOrEqual(0);
            expect(b.x + b.width, `${level} 툴팁 오른쪽`).toBeLessThanOrEqual(320);
            await page.mouse.move(0, 0);
        }
    });
});

// ═════════════════════════════════════════════════════════════
// 26 대비
// ═════════════════════════════════════════════════════════════
test.describe('26. 새 글자·배지·단계 점의 대비 4.5:1 이상', () => {
    const expectContrast = async (locator: Locator, name: string) => {
        await expect(locator.first(), name).toBeVisible();
        const ratio = await contrastOf(locator);
        expect(ratio, `${name} 대비 ${ratio.toFixed(2)}`).toBeGreaterThanOrEqual(4.5);
    };

    test('헤더·프로필 카드 배지', async ({ page }) => {
        await openMypage(page, { balance: 24 });
        await expectContrast(await expectBadge(profileLink(page), '24 코인'), '헤더 배지');
        await expectContrast(await expectBadge(await cardOf(page, text(page, ME.email)), '24 코인'), '프로필 카드 배지');
    });

    test('퀘스트 카드 글·단계 점·툴팁·도움말, 사이드바 안내, 추천 랭킹 설명', async ({ page }) => {
        await openStudy(page, { quests: questState({ create: 1, solve: 2 }) });
        const card = await questCard(page);
        await expectContrast(text(card, QUEST_RESET), '초기화 글');
        await expectContrast(text(card, '1/5회'), '"1/5회"');
        await expectContrast(text(card, CREATE_ROW), '"문제 출제"');
        const got = questRow(card, CREATE_ROW).getByRole('img', { name: dotName(1, true), exact: true });
        const left = questRow(card, CREATE_ROW).getByRole('img', { name: dotName(3, false), exact: true });
        await expectContrast(got, '채운 점 아이콘');
        await expectContrast(left, '남은 점 숫자');
        await got.hover();
        await expectContrast(text(card, tipText(1)), '툴팁');
        await page.mouse.move(0, 0);
        const help = button(card, QUEST_HELP);
        await waitHydrated(help);
        await help.click();
        const id = await help.getAttribute('aria-controls');
        const box = page.locator(`[id="${id}"]`);
        await expect(box).toBeVisible();
        const boxText = box.locator('xpath=.//*[normalize-space(text())]').first();
        await expectContrast((await boxText.count()) ? boxText : box, '도움말 글');
        await expectContrast(noteText(page, SIDEBAR_NOTES[2]), '사이드바 안내 글');
        await expectContrast(text(page, RANKING_DESC), '추천 랭킹 설명 글');
    });

    test('내역 카드: 설명·이유·날짜·증감·빈 글·오류 글', async ({ page }) => {
        await openMypage(page, { tx: txList(2) });
        const card = await historyCard(page);
        await expectContrast(text(card, '받은 코인과 쓴 코인을 최근 순서로 보여 줘요.'), '설명 글');
        await expectContrast(text(card, '문제 출제'), '이유');
        await expectContrast(text(card, kstStamp(txList(1)[0].createdAt)), '날짜');
        await expectContrast(card.getByText(/^\+1/).filter({ visible: true }).first(), '증감');

        await openMypage(page, { tx: [] });
        await expectContrast(text(await historyCard(page), HISTORY_EMPTY), '빈 글');

        await openMypage(page, { extra: { errors: { [`GET ${TX_PATH}`]: { status: 500, body: { statusCode: 500 } } } } });
        await expectContrast(text(await historyCard(page), HISTORY_FAILED), '오류 글');
    });
});
