// 이슈 #188(개편 3차 3-8): 내 학습(푼 문제·낸 문제 모아 보기, 나간 스터디 문제 읽기 전용 화면) 인수 테스트
// (구현 전에 완료 조건만 보고 씀).
//
// 근거: 이슈 #188 완료 조건 1~24와 회의록(designer 질문 1~10 팀장 결정 A), docs/decisions.md 2026-12-15(3-8 팀장 결정,
// PM 10-1 B·10-2 A), docs/stage3-8-design.md(파생 안), 백엔드 API 모양 deeps-server#60(PR #61).
// 요청·응답 모양은 support/my-learning-shape.mjs 한 곳에 있다.
//
// 가짜 백엔드: myLearning을 켜면 GET /users/me/learning(kind·커서·정렬)과 GET /users/me/learning/deeps/:id를 흉내 내고,
// 끄면 그 API가 없는 옛 백엔드(404)다. 목록 항목은 응답 꼴 그대로 넣는다(필드를 빼 옛 응답을 흉내 냄).
// 시계: 읽기 전용 화면은 서버가 먼저 읽어 그리므로(조건 11) 브라우저 시계를 고정하지 않는다. 날짜는 모두 실제 시계 기준으로
// 만들고, 기대 글도 같은 규칙(KST, 올해가 아니면 연도)으로 테스트 안에서 계산한다(QA 메모리: 서버 계산 "오늘"은 실제 시계).
// 조건 18(BFF)은 auth-matrix.spec.ts, 조건 20(3-7 그대로)은 study-solutions.spec.ts, 조건 24(전체 검사·CI)는 이 파일 밖이다.
// 메뉴가 둘이 된 것은 layout-nav.spec.ts 3절, 홈 본문의 "내 학습" 자리표시 없음은 home.spec.ts 4절도 함께 고쳤다.
//
// QA가 정한 해석(팀장 확인 필요):
// 1. 메뉴 "모양·크기가 홈과 같다"는 같은 상태(현재 메뉴끼리, 아닌 것끼리)에서 두 링크의 글자색·바탕·글자 크기·굵기·폭·높이·
//    안쪽 여백·모서리가 같고, 아이콘(svg)이 20×20·aria-hidden이며 아이콘 가로 중심이 같은 것이다. 아이콘은 홈 아이콘과 다른 그림이다.
//    접힘 이름 말풍선은 layout-nav와 같은 방법(글자가 실제로 그려지는지)으로 본다(홈 화면에서, 다른 "내 학습" 글이 없는 곳).
// 2. 탭 "모양이 스터디 탭과 같다"는 3-7 해석 1과 같다(선택끼리·선택 안 된 것끼리 글자색·바탕·크기·굵기·여백·아래 테두리·그림자).
//    팀장 결정 4로 스터디 탭의 선택 안 된 글도 바뀌므로 두 화면 모두 대비 4.5 이상을 함께 본다.
//    설명 한 줄 글은 디자인 안 1-1(팀장 질문 8 A 확정 문구) "스터디를 나가도 내가 풀거나 낸 문제를 다시 볼 수 있어요."다.
// 3. 목록은 main 안의 "li 안에 h3가 있는 ul" 하나이고, 카드는 그 ul 바로 아래 li다. 목록 이름 h2(sr-only, 결정 7)는
//    "푼 문제"/"낸 문제"이고 화면에는 그려지지 않는다(1px 이하 또는 clip).
// 4. "푼 문제" 요청은 kind가 없거나 빈 값이거나 answered다(백엔드는 셋을 같게 본다). "낸 문제"는 kind=created다.
// 5. 상태 라벨: 글이 정확히 라벨 글인 요소에서 위로 3단계 안에 처음 만나는 테두리 있는 요소가 라벨 상자다. "각진"은 모서리 반지름이
//    상자 높이의 절반보다 작은 것, "점선"은 그 상자의 border-style dashed, "아이콘 포함"은 상자 안 aria-hidden svg다.
//    "맨 위 줄"은 스터디 이름과 라벨이 같은 줄(세로로 겹침)이고 둘 다 결과 배지보다 위(아래 변 ≤ 배지 윗변)인 것이다.
//    라벨 글은 결정 5로 "종료"가 아니라 "종료됨"이다.
// 6. 링크 이름 순서(조건 7): 이름이 제목으로 시작하고, 그 뒤로 스터디 이름 → 상태 라벨 → 배지 → 유형 → 날짜가 이 차례로 나오며,
//    "·"는 이름에 없다(쉼표 등 다른 구분은 정하지 않음). hover·포커스는 3-7 해석 7과 같다.
// 7. "3-7 카드를 바탕으로"는 같은 실행에서 3-7 풀이 탭 카드와 카드 Card 틀(모서리·테두리·바탕·안쪽 여백), 제목 h3 글꼴·색,
//    메타 글꼴·색, "내 답변" 상자 바탕·모서리·여백, "정답" 배지 모양이 같은 것이다.
// 8. 메타·미리보기·더 보기·빈 상태·실패 상자의 모양과 동작은 3-7 해석 4·5·6·11과 같다(그 테스트를 이 화면 문구로 옮김).
// 9. 읽기 전용 화면(조건 11~17)
//    - "서버에서 먼저 읽는다"는 쿠키를 가진 요청으로 받은 첫 HTML에 문제 제목이 이미 들어 있는 것이다.
//    - "401이면 로그인으로"는 세션 없이 열 때와 그 경로가 백엔드 401일 때 모두 /login으로 가는 것이다.
//    - "없는 페이지(HTTP 404)"는 문서 응답 404와 "페이지를 찾을 수 없어요" 화면이다(quiz-routes 7절과 같은 화면).
//    - 출제일·마감일은 "{날짜} 출제"와 "{날짜}( HH:mm)? 마감" 글(KST)이 문제 칸에 보이는 것이다(디자인 6-3).
//    - 보기·O/X 표시는 3-2 해석 B·C와 같다: 줄의 보조기기 글에 "내 선택"(고른 줄)·"정답"(정답 줄, 받은 경우만)이 있고
//      표시 없는 줄과 색(바탕·테두리·그림자·외곽선)이 다르다. 보기가 두 번 그려지면 마지막(내 답변·등록한 정답 쪽)을 본다.
//    - 해설 상자는 "공식 해설" 글과 해설 내용이 보이는 것, 공개 전이면 둘 다 없고 "마감 후 해설이 공개돼요."가 보이는 것이다.
//    - 출제자 안내 문구는 결정(질문 7 A) "나간 스터디의 문제예요. 문제와 정답·해설만 볼 수 있어요."다.
//    - 조건 17 "그리지 않음"은 응답에 힌트·출제자 닉네임·다른 멤버 답변·추천 수·댓글을 넣어도 main 글에 그 값과 "힌트"·"멤버 답변"·
//      "댓글"·"추천"·"답변 작성"이 없고, 편집 칸(textarea·contenteditable)과 열린 모달이 없는 것이다.
//    - UUID가 아닌 주소(백엔드 400)도 없는 페이지(HTTP 404)다(팀장 결정 A).
// 10. 처음 읽기 실패·더 보기 실패·세션 만료는 3-7 해석 10·12와 같다. 백엔드 401 흐름은 "다시 시도"로 본다(탭 이동은 서버 렌더를 거쳐
//    /login으로 가므로, 3-7 16절과 같은 방법).
// 11. 결정 8(중립 알약 대비 보정)은 홈 "종료됨"·상세 모달 "비공개"·문제 화면 "마감된 문제" 글 대비 4.5 이상으로 본다.
import type { Locator, Page } from '@playwright/test';
import { test, expect } from './support/browser';
import { APP_URL, BROWSER_URL } from './support/env';
import { patchFakes, readFakes, resetFakes, type FakeLearningItem, type FakeMyAnswer, type FakeState } from './support/fakes';
import { S, STUDY_PATH, STUDY_TITLE, isTabSelected, openStudy, signIn, studyFakes, tab, tabQuery } from './support/study';
import { quizTypeRaw } from './support/quiz-shape.mjs';
import { uuid } from './support/comment-shape.mjs';
import { LEARNING_PATH, compareItems, decodeCursor, learningDeepsPath, learningDetail, learningPage } from './support/my-learning-shape.mjs';
import { contrastRatio, toSrgb } from './support/color';
import { clickUntilVisible } from './support/home';

// ─── 문구 ──────────────────────────────────────────────────────
const MENU = '내 학습';
const H1 = '내 학습';
const DESC = '스터디를 나가도 내가 풀거나 낸 문제를 다시 볼 수 있어요.';
const TAB_A = '푼 문제';
const TAB_C = '낸 문제';
const L_ING = '진행 중';
const L_BEFORE = '시작 전';
const L_ENDED = '종료됨';
const L_LEFT = '나간 스터디';
const LABELS = [L_ING, L_BEFORE, L_ENDED, L_LEFT];
const SUBMITTED = '제출 완료';
const CORRECT = '정답';
const INCORRECT = '오답';
const PENDING = '채점 대기';
const MINE = '내가 낸 문제';
const BADGES = [SUBMITTED, CORRECT, INCORRECT, PENDING, MINE];
const MY_ANSWER_LABEL = '내 답변';
const LATE = '마감 후 풀이';
const MORE = '더 보기';
const BUSY = '불러오는 중…';
const MORE_FAILED = '목록을 더 불러오지 못했어요. 잠시 후 다시 시도해 주세요.';
const EMPTY_A = '아직 푼 문제가 없어요.';
const EMPTY_C = '아직 낸 문제가 없어요.';
const EMPTY_2 = '참여 중인 스터디에서 문제를 풀거나 내 보세요.';
const EMPTY_LINK = '참여 중인 스터디';
const L_LOADING = '내 학습을 불러오는 중';
const L_FAILED = '내 학습 기록을 불러오지 못했어요.';
const RETRY = '다시 시도';
const SESSION_EXPIRED = '로그인 세션이 만료되었어요';
const BACK = '내 학습으로';
const NOTICE = '나간 스터디의 문제예요. 문제와 해설, 내 답변만 볼 수 있어요.';
const NOTICE_CREATOR = '나간 스터디의 문제예요. 문제와 정답·해설만 볼 수 있어요.';
const D_FAILED = '문제를 불러오지 못했어요.';
const NOT_REVEALED = '마감 후 해설이 공개돼요.';
const SOLUTION_TITLE = '공식 해설';
const MULTI = '복수 정답';
const MY_PICK = '내 선택';
const NOT_FOUND = '페이지를 찾을 수 없어요';
const TYPE_LABEL = { SUBJECTIVE: '주관식', CODE: '코드', MULTIPLE_CHOICE: '객관식', OX: 'O/X' } as const;

// ─── 시간(실제 시계, KST) ───────────────────────────────────────
const SEC = 1000;
const HOUR = 60 * 60 * SEC;
const DAY = 24 * HOUR;
const KST = 9 * HOUR;
const ago = (ms: number) => new Date(Date.now() - ms).toISOString();
const kst = (iso: string) => {
    const d = new Date(Date.parse(iso) + KST);
    return { y: d.getUTCFullYear(), m: d.getUTCMonth() + 1, d: d.getUTCDate() };
};
/** "{M}월 {D}일", KST 올해가 아니면 "{Y}년 " 앞에 */
const dateLabel = (iso: string) => {
    const t = kst(iso);
    const thisYear = kst(new Date().toISOString()).y;
    return `${t.y === thisYear ? '' : `${t.y}년 `}${t.m}월 ${t.d}일`;
};

// ─── 경로 ──────────────────────────────────────────────────────
const PAGE = '/my-learning';
const CREATED_Q = `?tab=${encodeURIComponent(TAB_C)}`;
const readOnlyPath = (deepsId: string) => `${PAGE}/${deepsId}`;
const quizPath = (deepsId: string, studyId = S) => `/study/${studyId}/quiz/${deepsId}`;
const LIST_KEY = `GET ${LEARNING_PATH}`;
const deepsKey = (deepsId: string) => `GET ${learningDeepsPath(deepsId)}`;

// ─── 가짜 데이터 ───────────────────────────────────────────────
const S_LEFT = 'study-left';
const S_BEFORE = 'study-before';
const S_ENDED = 'study-ended';
const S_ARCH = 'study-archived';
const T_LEFT = '가짜 나간 알고리즘 스터디';
const T_BEFORE = '가짜 시작 전 네트워크 스터디';
const T_ENDED = '가짜 종료된 운영체제 스터디';
const T_ARCH = '가짜 보관된 데이터베이스 스터디';
const LONG_STUDY = `가짜아주긴스터디이름${'자료구조와알고리즘'.repeat(6)}끝`;
const LONG_TITLE = `가짜 긴 제목 ${'스코프와 호이스팅과 실행 컨텍스트 '.repeat(8)}끝`;
const CODE_RAW = "\n\nconst tag = '<div>';\n  return tag;\n\n";
const CODE_SHOWN = "const tag = '<div>';\n  return tag;";

function answered(n: number, o: Partial<FakeLearningItem> & { title: string }): FakeLearningItem {
    return {
        deepsId: uuid(8000 + n),
        studyId: S,
        studyTitle: STUDY_TITLE,
        studyStatus: 'IN_PROGRESS',
        isMember: true,
        type: 'SUBJECTIVE',
        at: ago(n * HOUR),
        expiredAt: ago(n * HOUR - 2 * DAY),
        revealed: true,
        result: 'CORRECT',
        content: '<p>가짜 답</p>',
        lateSolved: false,
        ...o,
    };
}
/** 낸 문제 항목: 백엔드는 늘 result null, content null, lateSolved false */
function created(n: number, o: Partial<FakeLearningItem> & { title: string }): FakeLearningItem {
    return { ...answered(n, o), deepsId: uuid(8500 + n), result: null, content: null, lateSolved: false };
}
/** 응답에서 필드를 뺀다(옛 응답 흉내) */
const without = (item: FakeLearningItem, ...keys: (keyof FakeLearningItem)[]) => {
    const out = { ...item } as Record<string, unknown>;
    for (const k of keys) delete out[k];
    return out as unknown as FakeLearningItem;
};

// 푼 문제(처음 제출 최신순은 가짜 백엔드가 정한다)
const A1 = answered(1, { title: '가짜 클로저가 상태를 기억하는 이유', type: 'OX', content: 'O' });
const A2 = answered(2, { title: '가짜 나간 뒤 남은 객관식', studyId: S_LEFT, studyTitle: T_LEFT, isMember: false, type: 'MULTIPLE_CHOICE', revealed: false, result: null, content: '보기 가\n보기 나', expiredAt: new Date(Date.now() + DAY).toISOString() });
const A3 = answered(3, { title: '가짜 시작 전 스터디의 주관식', studyId: S_BEFORE, studyTitle: T_BEFORE, studyStatus: 'BEFORE_START', result: 'INCORRECT', content: '<p>가짜 주관식 <mark>표시</mark> 답</p><p>둘째 문단</p>', lateSolved: true });
const A4 = answered(4, { title: '가짜 종료 스터디의 코드', studyId: S_ENDED, studyTitle: T_ENDED, studyStatus: 'ENDED', type: 'CODE', result: 'PENDING', content: CODE_RAW });
const A5 = answered(5, { title: '가짜 보관된 스터디의 이미지 답', studyId: S_ARCH, studyTitle: T_ARCH, studyStatus: 'ENDED', isMember: false, content: '<p><img src="https://example.invalid/a.png"><img src="https://example.invalid/b.png"></p>' });
const A6 = without(answered(6, { title: '가짜 새 필드 없는 옛 항목', content: '<p>가짜 옛 답</p>' }), 'isMember', 'studyStatus', 'type', 'result');
const A7 = without(answered(7, { title: '가짜 상태 없는 멤버 항목', type: 'OX', content: 'X', result: 'INCORRECT' }), 'studyStatus');
const A8 = without(answered(8, { title: '가짜 상태 없는 나간 항목', studyId: S_LEFT, studyTitle: T_LEFT, isMember: false, type: 'OX', content: 'O' }), 'studyStatus');
const A9 = answered(9, { title: '가짜 빈 답변 항목', revealed: false, result: null, content: '<p></p>' });
const A10 = answered(10, { title: LONG_TITLE, studyId: S_LEFT, studyTitle: LONG_STUDY, isMember: false, studyStatus: 'ENDED', at: null, result: 'PENDING', content: `<p>${'가짜 긴 답변 글 '.repeat(40)}</p>` });
const BASE_A = [A5, A1, A9, A3, A10, A2, A7, A4, A6, A8];

// 낸 문제
const C1 = created(1, { title: '가짜 내가 낸 O/X', type: 'OX' });
const C2 = created(2, { title: '가짜 나간 스터디에 낸 객관식', studyId: S_LEFT, studyTitle: T_LEFT, isMember: false, studyStatus: 'ENDED', type: 'MULTIPLE_CHOICE' });
const C3 = without(created(3, { title: '가짜 날짜 없는 옛 출제', at: null }), 'type');
const BASE_C = [C3, C1, C2];

const ordered = (items: FakeLearningItem[]) => [...items].sort(compareItems);

const fillers = (n: number, kind: 'a' | 'c' = 'a', from = 100) =>
    Array.from({ length: n }, (_, i) => {
        const o = { title: `가짜 채움 문제 ${kind} ${String(from + i).padStart(3, '0')}`, type: 'OX' as const, content: kind === 'a' ? 'O' : null, at: ago(30 * DAY + i * HOUR) };
        return kind === 'a' ? answered(from + i, o) : created(from + i, o);
    });

// 읽기 전용 화면(문제 하나 응답)
const CHOICES = ['가짜 보기 콜 스택', '가짜 보기 마이크로태스크 큐', '가짜 보기 매크로태스크 큐'];
const EXPLAIN = '가짜 읽기 전용 해설 글';
const GUIDE = '가짜 채점 키워드 가이드 글';
const BODY = '가짜 읽기 전용 본문';
/** 응답에 있어도 그리지 않아야 하는 값(조건 17) */
const LEAK = { hint: '가짜힌트비밀글', creator: '가짜출제자닉', other: '가짜다른멤버', otherAnswer: '가짜남의답변글', comment: '가짜댓글글' };
const leakFields = {
    hint: LEAK.hint,
    hints: [{ id: 'h1', content: LEAK.hint }],
    creator: { nickname: LEAK.creator, profileImageUrl: '' },
    answers: [{ answerId: 'x', author: { nickname: LEAK.other }, content: LEAK.otherAnswer, recommendCount: 7 }],
    comments: [{ id: 'c', content: LEAK.comment, author: { nickname: LEAK.other } }],
    recommendCount: 7,
    commentCount: 3,
};
/** 마감(KST 00:30)은 UTC로 전날이라 서버·브라우저 시간대가 KST가 아니면 날짜가 틀린다 */
const kstHalfPast = (daysAgo: number) => {
    const t = kst(ago(daysAgo * DAY));
    return new Date(Date.UTC(t.y, t.m - 1, t.d, 0, 30) - KST).toISOString();
};
const R_MC = {
    ...learningDetail({
        deepsId: A2.deepsId,
        studyId: S_LEFT,
        studyTitle: T_LEFT,
        studyStatus: 'ENDED',
        isMember: false,
        title: '가짜 읽기 전용 객관식',
        description: `<p>${BODY} <strong>굵은 글</strong></p>`,
        type: 'MULTIPLE_CHOICE',
        choices: CHOICES,
        correct: [0, 2],
        createdAt: kstHalfPast(6),
        expiredAt: kstHalfPast(3),
        revealed: true,
        explanation: `<p>${EXPLAIN}</p>`,
        answer: { content: `${CHOICES[0]}\n${CHOICES[1]}`, selectedChoiceIndexes: [0, 1], submittedAt: ago(4 * DAY), result: 'INCORRECT', lateSolved: true },
    }),
    ...leakFields,
};
const R_OX_PRE = learningDetail({
    deepsId: uuid(8701),
    studyId: S_LEFT,
    studyTitle: T_LEFT,
    studyStatus: 'IN_PROGRESS',
    isMember: false,
    title: '가짜 공개 전에 나간 O/X',
    description: `<p>${BODY}</p>`,
    type: 'OX',
    ox: false,
    createdAt: ago(DAY),
    expiredAt: new Date(Date.now() + DAY).toISOString(),
    revealed: false,
    explanation: `<p>${EXPLAIN}</p>`,
    answer: { content: 'O', selectedOx: true, submittedAt: ago(HOUR), result: 'INCORRECT' },
});
const LONG_IDENT = `const ${'veryLongIdentifierName'.repeat(12)} = 1;`;
const R_CODE = learningDetail({
    deepsId: uuid(8702),
    studyId: S_ARCH,
    studyTitle: T_ARCH,
    studyStatus: 'ENDED',
    isMember: false,
    title: '가짜 보관된 스터디 코드 문제',
    description: `<p>${BODY}</p>`,
    type: 'CODE',
    template: 'function fakeTemplate() {}',
    createdAt: ago(9 * DAY),
    expiredAt: ago(6 * DAY),
    revealed: true,
    explanation: `<p>${EXPLAIN} ${'긴 해설 '.repeat(30)}</p>`,
    answer: { content: `${CODE_SHOWN}\n${LONG_IDENT}`, submittedAt: ago(7 * DAY), result: 'PENDING' },
});
const R_SUBJ = learningDetail({
    deepsId: uuid(8703),
    studyId: S_LEFT,
    studyTitle: T_LEFT,
    studyStatus: 'ENDED',
    isMember: false,
    title: '가짜 읽기 전용 주관식',
    description: `<p>${BODY}</p>`,
    type: 'SUBJECTIVE',
    guide: GUIDE,
    createdAt: ago(9 * DAY),
    expiredAt: ago(6 * DAY),
    revealed: true,
    explanation: `<p>${EXPLAIN}</p>`,
    answer: { content: '<p>가짜 내 주관식 <strong>강조 답</strong></p>', submittedAt: ago(7 * DAY), result: 'CORRECT' },
});
const R_CREATED = learningDetail({
    deepsId: C2.deepsId,
    studyId: S_LEFT,
    studyTitle: T_LEFT,
    studyStatus: 'ENDED',
    isMember: false,
    title: '가짜 내가 낸 주관식(나간 스터디)',
    description: `<p>${BODY}</p>`,
    type: 'SUBJECTIVE',
    guide: GUIDE,
    createdAt: ago(9 * DAY),
    expiredAt: new Date(Date.now() + DAY).toISOString(),
    revealed: false,
    explanation: `<p>${EXPLAIN}</p>`,
});
const R_CREATED_MC = learningDetail({
    deepsId: uuid(8704),
    studyId: S_ARCH,
    studyTitle: T_ARCH,
    studyStatus: 'ENDED',
    isMember: false,
    title: '가짜 내가 낸 객관식(보관된 스터디)',
    description: `<p>${BODY}</p>`,
    type: 'MULTIPLE_CHOICE',
    choices: CHOICES,
    correct: [1],
    createdAt: ago(9 * DAY),
    expiredAt: ago(6 * DAY),
    revealed: true,
    explanation: `<p>${EXPLAIN}</p>`,
});
/** 지금 멤버인 스터디의 문제(읽기 전용 화면이 지금 문제 화면으로 옮김) */
const R_MEMBER = learningDetail({
    deepsId: A1.deepsId,
    studyId: S,
    studyTitle: STUDY_TITLE,
    studyStatus: 'IN_PROGRESS',
    isMember: true,
    title: A1.title,
    description: `<p>${BODY}</p>`,
    type: 'OX',
    ox: true,
    createdAt: ago(4 * DAY),
    expiredAt: ago(DAY),
    revealed: true,
    explanation: `<p>${EXPLAIN}</p>`,
    answer: { content: 'O', selectedOx: true, submittedAt: ago(2 * DAY), result: 'CORRECT' },
});
const DETAILS: Record<string, unknown> = Object.fromEntries(
    [R_MC, R_OX_PRE, R_CODE, R_SUBJ, R_CREATED, R_CREATED_MC, R_MEMBER].map((d) => [d.deepsId, d]),
);

/** 지금 문제 화면이 열리도록(멤버 카드를 눌러 이동) A1의 문제 상세. 마감은 실제 시계로 하루 전 */
function memberQuizResponses() {
    const expiredAt = ago(DAY);
    return {
        responses: {
            [`/studies/${S}/deeps/${A1.deepsId}`]: {
                id: A1.deepsId,
                title: A1.title,
                description: `<p>${BODY}</p>`,
                durationSeconds: 3 * 24 * 60 * 60,
                createdAt: ago(4 * DAY),
                expiredAt,
                hint: null,
                myAnswerStatus: 'NOT_SUBMITTED',
                isCreatedByMe: false,
                hasAnswers: false,
                creator: { nickname: '방장멤버', profileImageUrl: '' },
                explanation: null,
                ...quizTypeRaw({ type: 'OX', ox: true }),
            },
            [`/studies/${S}/deeps/${A1.deepsId}/answers`]: [],
        },
        failures: { [`/studies/${S}/deeps/${A1.deepsId}/answers/me`]: 404 } as Record<string, number>,
    };
}

interface Opts {
    answered?: FakeLearningItem[];
    created?: FakeLearningItem[];
    /** false면 그 API가 없는 옛 백엔드(404) */
    on?: boolean;
    extra?: Partial<FakeState>;
}
function fakes(o: Opts = {}): Partial<FakeState> {
    const base = studyFakes();
    const member = memberQuizResponses();
    const { responses: extraResponses, ...rest } = o.extra ?? {};
    return {
        ...base,
        responses: { ...(base.responses ?? {}), ...member.responses, ...(extraResponses ?? {}) },
        failures: { ...(base.failures ?? {}), ...member.failures },
        myLearning: o.on ?? true,
        learning: { answered: o.answered ?? BASE_A, created: o.created ?? BASE_C },
        learningDeeps: DETAILS,
        ...rest,
    };
}

// ─── 찾기 도우미 ───────────────────────────────────────────────
const esc = (t: string) => t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const h1 = (page: Page) => page.getByRole('heading', { level: 1, name: H1, exact: true });
const h2 = (page: Page, name: string) => page.getByRole('heading', { level: 2, name, exact: true });
const list = (page: Page) => page.locator('main ul:has(> li h3)');
const cards = (page: Page) => list(page).locator(':scope > li');
const cardOf = (page: Page, item: { title: string }) =>
    cards(page).filter({ has: page.getByRole('heading', { level: 3, name: item.title, exact: true }) });
const titleOf = (page: Page, item: { title: string }) => cardOf(page, item).getByRole('heading', { level: 3, name: item.title, exact: true });
const linkOf = (page: Page, item: { title: string }) => cardOf(page, item).getByRole('link');
const text = (scope: Page | Locator, t: string) => scope.getByText(t, { exact: true }).filter({ visible: true });
const button = (scope: Page | Locator, name: string) => scope.getByRole('button', { name, exact: true }).filter({ visible: true });
const moreButton = (page: Page) => page.getByRole('button', { name: /^(더 보기|불러오는 중…)$/ });
const menuNavs = (page: Page) =>
    page.getByRole('navigation').filter({ has: page.getByRole('link', { name: '홈', exact: true }) }).filter({ visible: true });
const menuLink = (page: Page, name: string) => menuNavs(page).getByRole('link', { name, exact: true });
const toggles = (page: Page) => page.locator('button[aria-expanded]').filter({ visible: true });
const main = (page: Page) => page.locator('main').first();

const signedOut = () => patchFakes({ redis: { 'token:refresh-e2e': null }, accessTokens: [], refreshTokens: {}, rejectStatus: 401 });
const listCalls = async () => (await readFakes()).calls.filter((c) => c.method === 'GET' && c.path === LEARNING_PATH);
const kindOf = (search: string) => new URLSearchParams(search).get('kind');
const isAnsweredKind = (k: string | null) => k === null || k === '' || k === 'answered';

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

/** 보조기기 글: aria-hidden 밖의 글(숨김 글 포함)과 aria-label·aria-describedby 글 */
const a11yText = (locator: Locator) =>
    locator.first().evaluate((root) => {
        const out: string[] = [];
        const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
        for (let n = walker.nextNode(); n; n = walker.nextNode()) {
            if (n.parentElement?.closest('[aria-hidden="true"]')) continue;
            out.push(n.textContent ?? '');
        }
        for (const el of [root, ...Array.from(root.querySelectorAll('*'))]) {
            out.push(el.getAttribute('aria-label') ?? '');
            for (const id of (el.getAttribute('aria-describedby') ?? '').split(/\s+/).filter(Boolean)) out.push(document.getElementById(id)?.textContent ?? '');
        }
        return out.join(' ').replace(/\s+/g, ' ').trim();
    });

let markSeq = 0;
/** anchor에서 찾은 요소에 표시를 달아 다시 찾는다 */
async function mark(page: Page, anchor: Locator, find: (el: Element, arg: string) => Element | null, what: string, arg = ''): Promise<Locator> {
    const key = `qa-ml-${++markSeq}`;
    await expect(anchor.first(), what).toBeAttached({ timeout: 10_000 });
    const handle = await anchor.first().evaluateHandle(find, arg);
    const ok = await handle.evaluate((el, key) => {
        if (!(el instanceof Element)) return false;
        el.setAttribute('data-qa-ml', key);
        return true;
    }, key);
    expect(ok, `${what}을(를) 찾지 못함`).toBe(true);
    return page.locator(`[data-qa-ml="${key}"]`);
}

/** 카드 Card(li 안 또는 li, 제목 위로 처음 만나는 테두리 있는 흰 바탕) */
const cardBoxFrom = (page: Page, title: Locator, what: string) =>
    mark(
        page,
        title,
        (el) => {
            for (let e = el.parentElement; e; e = e.parentElement) {
                const s = getComputedStyle(e);
                if (parseFloat(s.borderTopWidth) > 0 && s.backgroundColor === 'rgb(255, 255, 255)') return e;
                if (e.tagName === 'LI') break;
            }
            return null;
        },
        what,
    );
const cardBox = (page: Page, item: { title: string }) => cardBoxFrom(page, titleOf(page, item), `카드 Card ${item.title}`);

/** 링크 안에서 그려진 글(공백 무시)이 기대 문자열과 같은 가장 작은 요소 */
const byVisual = (page: Page, scope: Locator, want: string, what: string) =>
    mark(
        page,
        scope,
        (root, want) => {
            const vis = (el: Element) => {
                const hidden = (start: Element | null) => {
                    for (let e = start; e; e = e.parentElement) {
                        const st = getComputedStyle(e);
                        if (st.display === 'none' || st.visibility === 'hidden') return true;
                        if (/rect\(0(px)?,? 0(px)?,? 0(px)?,? 0(px)?\)/.test(st.clip) || /inset\(50%\)/.test(st.clipPath)) return true;
                        const r = e.getBoundingClientRect();
                        if (st.overflow === 'hidden' && r.width <= 1 && r.height <= 1) return true;
                        if (e === el) break;
                    }
                    return false;
                };
                const out: string[] = [];
                const w = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
                for (let n = w.nextNode(); n; n = w.nextNode()) if (!hidden(n.parentElement)) out.push(n.textContent ?? '');
                return out.join('').replace(/\s+/g, '');
            };
            const target = want.replace(/\s+/g, '');
            let best: Element | null = null;
            for (const e of Array.from(root.querySelectorAll('*'))) if (vis(e) === target && (!best || best.contains(e))) best = e;
            return best;
        },
        what,
        want,
    );

/** 미리보기 상자(회색): "내 답변" 이름에서 위로 처음 만나는 바탕 칠한 요소 */
const previewBoxIn = (page: Page, card: Locator, what: string) =>
    mark(
        page,
        card.getByText(MY_ANSWER_LABEL, { exact: true }),
        (el) => {
            for (let e = el.parentElement; e && e.tagName !== 'LI'; e = e.parentElement) {
                const bg = getComputedStyle(e).backgroundColor;
                if (!/rgba\(0, 0, 0, 0\)|transparent/.test(bg)) return e;
            }
            return null;
        },
        what,
    );
const previewBox = (page: Page, item: { title: string }) => previewBoxIn(page, cardOf(page, item), `미리보기 상자 ${item.title}`);

async function rect(locator: Locator) {
    const b = await locator.first().boundingBox();
    if (!b) throw new Error('요소 위치를 읽지 못함');
    return b;
}
const colorOf = (locator: Locator) => locator.first().evaluate((el) => getComputedStyle(el).color);
const isGreen = (c: string) => {
    const [r, g, b] = toSrgb(c);
    return g > r + 40 && g >= b;
};
const sameRgb = (a: string, b: string) => {
    const x = toSrgb(a);
    const y = toSrgb(b);
    return Math.abs(x[0] - y[0]) <= 1 && Math.abs(x[1] - y[1]) <= 1 && Math.abs(x[2] - y[2]) <= 1 && Math.abs(x[3] - y[3]) <= 0.02;
};

/** 글자 대비(조상 배경을 겹쳐 계산) */
async function contrastOf(locator: Locator): Promise<number> {
    const { color, layers } = await locator.first().evaluate(async (el) => {
        await Promise.all(el.getAnimations({ subtree: false }).map((a) => a.finished.catch(() => undefined)));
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
    expect(ca, `색이 불투명해야 함(${color})`).toBeGreaterThan(0);
    return contrastRatio(`rgb(${cr * ca + r * (1 - ca)}, ${cg * ca + g * (1 - ca)}, ${cb * ca + b * (1 - ca)})`, `rgb(${r}, ${g}, ${b})`);
}
async function expectContrast(locator: Locator, name: string, min = 4.5) {
    await expect(locator.first(), name).toBeVisible();
    const ratio = await contrastOf(locator);
    expect(ratio, `${name} 대비 ${ratio.toFixed(2)}`).toBeGreaterThanOrEqual(min);
}

/** 배지 모양: 글 요소 색 + 바탕 칠한 가장 가까운 조상(자신 포함 4단계) */
const badgeLook = (locator: Locator) =>
    locator.first().evaluate((el) => {
        let bg = 'rgba(0, 0, 0, 0)';
        let pill: Element = el;
        for (let e: Element | null = el, i = 0; e && i < 4; e = e.parentElement, i += 1) {
            const c = getComputedStyle(e).backgroundColor;
            if (!/rgba\(0, 0, 0, 0\)|transparent/.test(c)) {
                bg = c;
                pill = e;
                break;
            }
        }
        const s = getComputedStyle(el);
        const p = getComputedStyle(pill);
        return { color: s.color, bg, fontSize: s.fontSize, fontWeight: s.fontWeight, radius: p.borderTopLeftRadius, svg: pill.querySelectorAll('svg').length };
    });

/** 해석 5: 상태 라벨 상자 */
const labelLook = (locator: Locator) =>
    locator.first().evaluate((el) => {
        let box: Element = el;
        for (let e: Element | null = el, i = 0; e && i < 4; e = e.parentElement, i += 1) {
            if (parseFloat(getComputedStyle(e).borderTopWidth) > 0) {
                box = e;
                break;
            }
        }
        const s = getComputedStyle(box);
        const r = box.getBoundingClientRect();
        const svgs = Array.from(box.querySelectorAll('svg'));
        return {
            border: parseFloat(s.borderTopWidth),
            style: s.borderTopStyle,
            radius: parseFloat(s.borderTopLeftRadius),
            height: r.height,
            svg: svgs.length,
            svgHidden: svgs.every((x) => x.getAttribute('aria-hidden') === 'true' || Boolean(x.closest('[aria-hidden="true"]'))),
            clipped: box.scrollWidth > box.clientWidth + 1,
            whiteSpace: getComputedStyle(el).whiteSpace,
        };
    });

/** 포커스가 locator에 있고 0.5초 뒤에도 남아 있다(QA 메모리: 늦은 빠짐) */
async function expectFocusStays(locator: Locator, name: string) {
    await expect(locator, name).toBeFocused({ timeout: 10_000 });
    await locator.page().waitForTimeout(500);
    await expect(locator, `${name}(0.5초 뒤)`).toBeFocused({ timeout: 100 });
}
async function pressOn(locator: Locator, key = 'Enter') {
    await locator.focus();
    await locator.page().keyboard.press(key);
}

const clampLook = (locator: Locator) =>
    locator.first().evaluate((el) => {
        const s = getComputedStyle(el);
        const lh = parseFloat(s.lineHeight) || parseFloat(s.fontSize) * 1.5;
        const r = el.getBoundingClientRect();
        return { height: r.height, lineHeight: lh, clipped: el.scrollHeight > el.clientHeight + 1 || el.scrollWidth > el.clientWidth + 1, clamp: s.webkitLineClamp, textOverflow: s.textOverflow };
    });
async function expectLineClamp(locator: Locator, name: string, lines: 1 | 2) {
    const c = await clampLook(locator);
    expect(c.height, `${name}: ${lines}줄 이하(${JSON.stringify(c)})`).toBeLessThanOrEqual(c.lineHeight * lines + 1);
    expect(c.clipped, `${name}: 내용이 잘림(${JSON.stringify(c)})`).toBe(true);
    expect(c.clamp === String(lines) || c.textOverflow === 'ellipsis', `${name}: 말줄임(${JSON.stringify(c)})`).toBe(true);
}

/** live 영역 글이 바뀔 때마다 기록(바깥 live 영역 안의 것은 빼고) */
const LIVE_LOG = () => {
    const w = window as unknown as { __qaLive: string[] };
    const seen = new WeakMap<Element, string>();
    w.__qaLive = [];
    const sel = '[role="status"],[role="alert"],output,[aria-live]';
    const scan = () => {
        for (const el of Array.from(document.querySelectorAll(sel))) {
            if (el.parentElement?.closest(sel)) continue;
            const t = (el.textContent ?? '').replace(/\s+/g, ' ').trim();
            if (seen.get(el) !== t) {
                seen.set(el, t);
                if (t) w.__qaLive.push(t);
            }
        }
    };
    new MutationObserver(scan).observe(document, { subtree: true, childList: true, characterData: true, attributes: true });
};
const liveCount = (page: Page, t: string) => page.evaluate((t) => (window as unknown as { __qaLive?: string[] }).__qaLive?.filter((x) => x === t).length ?? 0, t);

const squash = (t: string) => t.replace(/\s+/g, '');
const pageOverflow = (page: Page) => page.evaluate(() => Math.max(document.documentElement.scrollWidth, document.body.scrollWidth) - window.innerWidth);

/** 포커스 윤곽선과 링크 안 내용 사각형 */
const focusRing = (link: Locator) =>
    link.evaluate(async (el) => {
        await Promise.all(el.getAnimations().map((a) => a.finished.catch(() => undefined)));
        const s = getComputedStyle(el);
        const r = el.getBoundingClientRect();
        let [l, t, ri, b] = [Infinity, Infinity, -Infinity, -Infinity];
        for (const c of Array.from(el.querySelectorAll('*'))) {
            const x = c.getBoundingClientRect();
            const cs = getComputedStyle(c);
            if (x.width <= 1 || x.height <= 1 || /rect\(0/.test(cs.clip) || /inset\(50%\)/.test(cs.clipPath)) continue;
            [l, t, ri, b] = [Math.min(l, x.left), Math.min(t, x.top), Math.max(ri, x.right), Math.max(b, x.bottom)];
        }
        const off = parseFloat(s.outlineOffset) || 0;
        return { visible: el.matches(':focus-visible'), style: s.outlineStyle, width: s.outlineWidth, color: s.outlineColor, off, link: { l: r.left, t: r.top, r: r.right, b: r.bottom }, content: { l, t, r: ri, b } };
    });

/** 문서 안에서 실제로 그려지는 글자 text의 개수(layout-nav.spec.ts visibleTextCount와 같은 방법) */
function visibleTextCount(page: Page, wanted: string): Promise<number> {
    return page.evaluate((wanted) => {
        const clips = (s: CSSStyleDeclaration) => [s.overflowX, s.overflowY].some((v) => v !== 'visible') || s.clipPath !== 'none' || (s.clip && s.clip !== 'auto');
        const inside = (p: { x: number; y: number }, r: DOMRect) => p.x >= r.left && p.x <= r.right && p.y >= r.top && p.y <= r.bottom;
        const makesBlock = (s: CSSStyleDeclaration, forFixed: boolean) =>
            s.transform !== 'none' || s.perspective !== 'none' || s.filter !== 'none' || /paint|layout|strict|content/.test(s.contain) || /transform|perspective|filter/.test(s.willChange) || (!forFixed && s.position !== 'static');
        const containingBlock = (el: Element): Element | null => {
            const pos = getComputedStyle(el).position;
            if (pos === 'fixed' || pos === 'absolute') {
                for (let a = el.parentElement; a && a !== document.documentElement; a = a.parentElement) if (makesBlock(getComputedStyle(a), pos === 'fixed')) return a;
                return null;
            }
            return el.parentElement;
        };
        let count = 0;
        const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
        for (let n = walker.nextNode(); n; n = walker.nextNode()) {
            if (n.textContent?.trim() !== wanted) continue;
            const host = n.parentElement;
            if (!host) continue;
            const range = document.createRange();
            range.selectNodeContents(n);
            const r = range.getBoundingClientRect();
            if (r.width < 4 || r.height < 4) continue;
            const mid = { x: r.left + r.width / 2, y: r.top + r.height / 2 };
            if (mid.x < 0 || mid.y < 0 || mid.x > window.innerWidth || mid.y > window.innerHeight) continue;
            const hs = getComputedStyle(host);
            if (hs.visibility !== 'visible' || /rgba\(.*,\s*0\)$/.test(hs.color)) continue;
            let opacity = 1;
            for (let e: Element | null = host; e && e !== document.documentElement; e = e.parentElement) opacity *= Number(getComputedStyle(e).opacity);
            let ok = !(clips(hs) && !inside(mid, host.getBoundingClientRect()));
            for (let cur: Element | null = host; ok && cur && cur !== document.documentElement; ) {
                const cb = containingBlock(cur);
                if (!cb || cb === document.documentElement) break;
                const s = getComputedStyle(cb);
                if (s.display !== 'contents' && clips(s) && !inside(mid, cb.getBoundingClientRect())) ok = false;
                cur = cb;
            }
            if (ok && opacity > 0.5) count += 1;
        }
        return count;
    }, wanted);
}

// ─── 화면 열기 ─────────────────────────────────────────────────
async function open(page: Page, o: Opts = {}, { width = 1280, search = '' } = {}) {
    await resetFakes(fakes(o));
    await page.setViewportSize({ width, height: 900 });
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await signIn(page);
    await page.goto(`${PAGE}${search}`);
    await expect(h1(page)).toBeVisible({ timeout: 15_000 });
}
/** 목록을 열고 카드가 n개 보일 때까지 */
async function openCards(page: Page, o: Opts = {}, { width = 1280, search = '' } = {}) {
    await open(page, o, { width, search });
    const items = search === CREATED_Q ? (o.created ?? BASE_C) : (o.answered ?? BASE_A);
    await expect(cards(page)).toHaveCount(Math.min(items.length, 20), { timeout: 15_000 });
}
/** 탭을 눌러 주소가 바뀔 때까지(앱 준비 전 클릭이 사라지면 3초 뒤 다시 누름. 두 번 이동해 요청이 늘지 않게 기다린다) */
async function clickTab(page: Page, name: string) {
    const want = name === TAB_C ? TAB_C : null;
    const arrived = () => new URL(page.url()).pathname === PAGE && tabQuery(page) === want;
    await expect(async () => {
        if (!arrived()) await tab(page, name).click({ timeout: 3_000 });
        await expect.poll(arrived, { timeout: 3_000 }).toBe(true);
    }).toPass({ timeout: 15_000 });
}
/** 읽기 전용 화면 열기(브라우저 시계 실제) */
async function openReadOnly(page: Page, deepsId: string, { width = 1280, extra = {} as Partial<FakeState> } = {}) {
    await resetFakes(fakes({ extra }));
    await page.setViewportSize({ width, height: 900 });
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await signIn(page);
    return page.goto(readOnlyPath(deepsId));
}
const roTitle = (page: Page, title: string) => page.getByRole('heading', { level: 1, name: title, exact: true });

// ═════════════════════════════════════════════════════════════
// 1. 메뉴
// ═════════════════════════════════════════════════════════════
const NAV_PROPS = ['color', 'backgroundColor', 'fontSize', 'fontWeight', 'width', 'height', 'paddingLeft', 'paddingRight', 'borderTopLeftRadius'] as const;
const navLook = async (link: Locator) => {
    await link.page().mouse.move(5, 895);
    return link.first().evaluate(async (el, props) => {
        await Promise.all(el.getAnimations({ subtree: true }).map((a) => a.finished.catch(() => undefined)));
        const s = getComputedStyle(el) as unknown as Record<string, string>;
        const svg = el.querySelector('svg');
        const sr = svg ? svg.getBoundingClientRect() : null;
        return {
            style: Object.fromEntries(props.map((p) => [p, s[p]])),
            icon: svg && sr ? { w: Math.round(sr.width), h: Math.round(sr.height), hidden: svg.getAttribute('aria-hidden') === 'true' || Boolean(svg.closest('[aria-hidden="true"]')), cx: sr.left + sr.width / 2, shape: svg.innerHTML } : null,
        };
    }, NAV_PROPS as unknown as string[]);
};
async function setCollapsed(page: Page, collapsed: boolean) {
    await expect(toggles(page)).toHaveCount(1);
    const t = toggles(page).first();
    if ((await t.getAttribute('aria-expanded')) !== String(!collapsed)) await t.click();
    await expect(t).toHaveAttribute('aria-expanded', String(!collapsed));
    await page.mouse.move(5, 895);
    await page.evaluate(async () => {
        await new Promise((r) => requestAnimationFrame(() => r(undefined)));
        await Promise.all(document.getAnimations().map((a) => a.finished.catch(() => undefined)));
    });
}

test.describe('1. 메뉴 "내 학습": 홈·탐색 다음, 홈과 같은 모양, 현재 메뉴, 서랍에서 누르면 닫힘', () => {
    test('넓은 폭: 홈 → 탐색 → 내 학습 차례, 같은 상태끼리 모양·크기·아이콘 자리가 같고 아이콘은 다른 그림, 접힘 말풍선', async ({ page }) => {
        await resetFakes(fakes());
        await page.setViewportSize({ width: 1280, height: 900 });
        await page.emulateMedia({ reducedMotion: 'reduce' });
        await signIn(page);
        await page.goto('/');
        await expect(menuLink(page, MENU)).toHaveCount(1, { timeout: 15_000 });
        const names = await menuNavs(page).getByRole('link').evaluateAll((as) => as.map((a) => (a.textContent ?? '').trim() || a.getAttribute('aria-label')));
        expect(names, '메뉴 차례(#192: 사이에 탐색)').toEqual(['홈', '탐색', MENU]);
        await expect(menuLink(page, MENU)).toHaveAttribute('href', PAGE);
        // 홈에서: 홈 현재, 내 학습 아님
        await expect(menuLink(page, '홈')).toHaveAttribute('aria-current', 'page');
        await expect(menuLink(page, MENU)).not.toHaveAttribute('aria-current', 'page');
        const homeActive = await navLook(menuLink(page, '홈'));
        const learnIdle = await navLook(menuLink(page, MENU));
        // 펼침: 이름이 보인다, 접힘: 아이콘만 + 말풍선
        expect(await visibleTextCount(page, MENU), '펼침: 이름 보임').toBeGreaterThan(0);
        await setCollapsed(page, true);
        const homeC = await navLook(menuLink(page, '홈'));
        const learnC = await navLook(menuLink(page, MENU));
        expect(learnC.style.width, '접힘 폭 = 홈').toBe(homeC.style.width);
        expect(learnC.style.height, '접힘 높이 = 홈').toBe(homeC.style.height);
        expect(Math.abs((learnC.icon?.cx ?? 0) - (homeC.icon?.cx ?? 0)), '접힘 아이콘 가로 중심 = 홈').toBeLessThanOrEqual(1);
        await expect.poll(() => visibleTextCount(page, MENU), { message: '접힘: 이름 숨김' }).toBe(0);
        await menuLink(page, MENU).hover();
        await expect.poll(() => visibleTextCount(page, MENU), { message: '접힘 hover: 말풍선' }).toBeGreaterThan(0);
        await page.mouse.move(1270, 895);
        await expect.poll(() => visibleTextCount(page, MENU), { message: 'hover 떼면 숨김' }).toBe(0);
        await setCollapsed(page, false);

        // 내 학습에서: 내 학습 현재, 홈 아님
        await page.goto(PAGE);
        await expect(h1(page)).toBeVisible({ timeout: 15_000 });
        await expect(menuLink(page, MENU)).toHaveAttribute('aria-current', 'page');
        await expect(menuLink(page, '홈')).not.toHaveAttribute('aria-current', 'page');
        const learnActive = await navLook(menuLink(page, MENU));
        const homeIdle = await navLook(menuLink(page, '홈'));
        expect(learnActive.style, '현재 메뉴 모양 = 홈의 현재 모양').toEqual(homeActive.style);
        expect(learnIdle.style, '현재 아닌 모양 = 홈의 현재 아닌 모양').toEqual(homeIdle.style);
        for (const [look, name] of [[learnActive, '현재'], [learnIdle, '현재 아님']] as const) {
            expect(look.icon, `${name}: 아이콘 svg`).not.toBeNull();
            expect([look.icon?.w, look.icon?.h], `${name}: 아이콘 20×20`).toEqual([20, 20]);
            expect(look.icon?.hidden, `${name}: 아이콘 aria-hidden`).toBe(true);
            expect(Math.abs((look.icon?.cx ?? 0) - (homeIdle.icon?.cx ?? 0)), `${name}: 아이콘 가로 중심 = 홈`).toBeLessThanOrEqual(1);
        }
        expect(learnIdle.icon?.shape, '홈과 다른 아이콘').not.toBe(homeIdle.icon?.shape);
        await expectContrast(menuLink(page, MENU), '현재 메뉴 "내 학습"');
        await expectContrast(menuLink(page, '홈'), '현재 아닌 메뉴(같은 모양)');
    });

    test('읽기 전용 화면(/my-learning/[deepsId])에서도 "내 학습"이 현재 메뉴, 지금 문제 화면에서는 아님', async ({ page }) => {
        await openReadOnly(page, R_SUBJ.deepsId);
        await expect(roTitle(page, R_SUBJ.title)).toBeVisible({ timeout: 15_000 });
        await expect(menuLink(page, MENU)).toHaveAttribute('aria-current', 'page');
        await expect(menuLink(page, '홈')).not.toHaveAttribute('aria-current', 'page');
        await page.goto(quizPath(A1.deepsId));
        await expect(page.getByRole('heading', { level: 1, name: A1.title })).toBeVisible({ timeout: 15_000 });
        await expect(menuLink(page, MENU)).not.toHaveAttribute('aria-current', 'page');
    });

    test('좁은 폭(360px): 서랍에 홈 → 탐색 → 내 학습, 누르면 /my-learning으로 가고 서랍이 닫힌다', async ({ page }) => {
        await resetFakes(fakes());
        await page.setViewportSize({ width: 360, height: 800 });
        await page.emulateMedia({ reducedMotion: 'reduce' });
        await signIn(page);
        await page.goto(STUDY_PATH);
        await expect(page.getByRole('heading', { level: 1, name: STUDY_TITLE })).toBeVisible({ timeout: 15_000 });
        await expect(toggles(page)).toHaveCount(1);
        const menuButton = toggles(page).first();
        await clickUntilVisible(menuButton, menuLink(page, MENU));
        const names = await menuNavs(page).getByRole('link').evaluateAll((as) => as.map((a) => (a.textContent ?? '').trim() || a.getAttribute('aria-label')));
        expect(names, '서랍 메뉴 차례(#192: 사이에 탐색)').toEqual(['홈', '탐색', MENU]);
        const drawer = page.getByRole('dialog').filter({ has: page.getByRole('link', { name: MENU, exact: true }) });
        await expect(drawer, '"내 학습"이 서랍 dialog 안').toHaveCount(1);
        await menuLink(page, MENU).click();
        await expect(page).toHaveURL(`${BROWSER_URL}${PAGE}`, { timeout: 15_000 });
        await expect(h1(page)).toBeVisible({ timeout: 15_000 });
        await expect(page.getByRole('dialog').filter({ has: page.getByRole('link', { name: MENU, exact: true }) }), '서랍 닫힘').toHaveCount(0, { timeout: 5_000 });
        await expect(toggles(page).first()).toHaveAttribute('aria-expanded', 'false');
        await clickUntilVisible(toggles(page).first(), menuLink(page, MENU));
        await expect(menuLink(page, MENU), '서랍에서도 현재 메뉴').toHaveAttribute('aria-current', 'page');
    });
});

// ═════════════════════════════════════════════════════════════
// 2·3. 목록 화면 틀·탭·읽기
// ═════════════════════════════════════════════════════════════
const TAB_PROPS = ['color', 'backgroundColor', 'fontSize', 'fontWeight', 'paddingLeft', 'paddingRight', 'paddingTop', 'paddingBottom', 'borderBottomWidth', 'borderBottomColor', 'boxShadow', 'textDecorationLine'] as const;
const tabLook = async (locator: Locator) => {
    await locator.page().mouse.move(0, 0);
    return locator.first().evaluate(async (el, props) => {
        await Promise.all(el.getAnimations().map((a) => a.finished.catch(() => undefined)));
        const s = getComputedStyle(el) as unknown as Record<string, string>;
        return Object.fromEntries(props.map((p) => [p, s[p]]));
    }, TAB_PROPS as unknown as string[]);
};

test.describe('2. 목록 화면: 레이아웃 안 h1·설명, 탭 둘(주소·aria-current·스터디 탭과 같은 모양), 920px 한 단', () => {
    test('헤더·사이드바 안 h1 "내 학습"과 설명, 탭 푼 문제(기본)·낸 문제, 모르는 탭 값은 푼 문제', async ({ page }) => {
        await openCards(page);
        await expect(page.getByRole('banner').filter({ hasText: 'Deeps' }).first(), '헤더').toBeVisible();
        await expect(menuNavs(page), '사이드바 메뉴').toHaveCount(1);
        const desc = text(page, DESC);
        await expect(desc, '설명 한 줄').toHaveCount(1);
        expect((await rect(desc)).y, '설명은 h1 아래').toBeGreaterThan((await rect(h1(page))).y);
        await expectContrast(desc, '설명');
        // 탭
        const a = tab(page, TAB_A);
        const c = tab(page, TAB_C);
        await expect(a).toHaveCount(1);
        await expect(c).toHaveCount(1);
        expect((await rect(a)).x, '푼 문제가 먼저').toBeLessThan((await rect(c)).x);
        expect((await rect(a)).y, '탭은 설명 아래').toBeGreaterThan((await rect(desc)).y);
        await expect(a).toHaveAttribute('aria-current', 'page');
        expect(await isTabSelected(c)).toBe(false);
        expect(tabQuery(page), '기본 주소에는 tab 없음').toBeNull();
        // 목록 이름 h2는 sr-only
        await expect(h2(page, TAB_A)).toHaveCount(1);
        const hidden = await h2(page, TAB_A).evaluate((el) => {
            const r = el.getBoundingClientRect();
            const s = getComputedStyle(el);
            return (r.width <= 1 && r.height <= 1) || /rect\(0/.test(s.clip) || /inset\(50%\)/.test(s.clipPath);
        });
        expect(hidden, '목록 h2는 화면에 그리지 않음(sr-only)').toBe(true);
        // 920px 한 단: 목록 폭은 920 이하이고 오른쪽 aside가 없다
        const lb = await rect(list(page));
        expect(lb.width, `목록 폭 ${lb.width}`).toBeLessThanOrEqual(920);
        expect(lb.width, '한 단이라 충분히 넓음').toBeGreaterThan(700);
        expect(await main(page).locator('aside').filter({ visible: true }).count(), 'aside 없음').toBe(0);
        // 낸 문제로
        await clickTab(page, TAB_C);
        await expect(cards(page)).toHaveCount(BASE_C.length, { timeout: 15_000 });
        await expect(tab(page, TAB_C)).toHaveAttribute('aria-current', 'page');
        expect(await isTabSelected(tab(page, TAB_A))).toBe(false);
        await expect(h2(page, TAB_C)).toHaveCount(1);
        // 푼 문제 링크는 /my-learning(탭 값 없음)
        await clickTab(page, TAB_A);
        await expect(cards(page)).toHaveCount(BASE_A.length, { timeout: 15_000 });
        await expect(tab(page, TAB_A)).toHaveAttribute('aria-current', 'page');
        // 모르는 탭 값
        await page.goto(`${PAGE}?tab=${encodeURIComponent('모르는 탭')}`);
        await expect(tab(page, TAB_A)).toHaveAttribute('aria-current', 'page', { timeout: 15_000 });
        await expect(cards(page)).toHaveCount(BASE_A.length, { timeout: 15_000 });
        await expect(titleOf(page, A1)).toBeVisible();
    });

    test('탭 모양 = 스터디 탭(선택·선택 안 됨), 선택 안 된 탭 글은 두 화면 모두 대비 4.5 이상', async ({ page }) => {
        await resetFakes(fakes());
        await page.setViewportSize({ width: 1280, height: 900 });
        await openStudy(page);
        const studySelected = await tabLook(tab(page, '개요'));
        const studyIdle = await tabLook(tab(page, '문제'));
        await expectContrast(tab(page, '문제'), '스터디 탭 선택 안 됨(결정 4)');
        await page.goto(PAGE);
        await expect(cards(page)).toHaveCount(BASE_A.length, { timeout: 15_000 });
        expect(await tabLook(tab(page, TAB_A)), '선택된 탭 = 스터디 선택 탭').toEqual(studySelected);
        expect(await tabLook(tab(page, TAB_C)), '선택 안 된 탭 = 스터디 선택 안 된 탭').toEqual(studyIdle);
        await expectContrast(tab(page, TAB_A), '선택된 탭');
        await expectContrast(tab(page, TAB_C), '선택 안 된 탭');
        // 키보드 포커스 윤곽선이 보인다(Tailwind 4 outline-none 함정)
        await tab(page, TAB_A).focus();
        await page.keyboard.press('Tab');
        await expect(tab(page, TAB_C)).toBeFocused();
        const ring = await focusRing(tab(page, TAB_C));
        expect(ring.style, '탭 포커스 윤곽선 있음').not.toBe('none');
        expect(parseFloat(ring.width), '윤곽선 두께').toBeGreaterThanOrEqual(1);
    });
});

test.describe('3. 탭을 열 때 그 탭만 읽고, 다른 탭에 갔다 오면 처음 쪽부터 다시 읽는다', () => {
    test('푼 문제(kind answered) → 낸 문제(created) → 더 보기(커서) → 푼 문제 → 낸 문제: 처음 쪽', async ({ page }) => {
        // 시각이 Date.now() 기준이라 한 번만 만들어 가짜 백엔드와 기대 커서에 함께 쓴다
        const made = fillers(25, 'c');
        await openCards(page, { created: made });
        await page.waitForLoadState('networkidle');
        await page.waitForTimeout(800);
        const c1 = await listCalls();
        expect(c1, '처음에는 푼 문제 한 번').toHaveLength(1);
        expect(isAnsweredKind(kindOf(c1[0].search)), `푼 문제 kind(${c1[0].search})`).toBe(true);
        expect(new URLSearchParams(c1[0].search).get('cursor') ?? '', '첫 쪽은 커서 없음').toBe('');

        await clickTab(page, TAB_C);
        await expect(cards(page)).toHaveCount(20, { timeout: 15_000 });
        await pressOn(moreButton(page));
        await expect(cards(page)).toHaveCount(25, { timeout: 10_000 });
        const c2 = await listCalls();
        expect(c2.map((c) => kindOf(c.search)).slice(1), '낸 문제 두 번(created)').toEqual(['created', 'created']);
        expect(new URLSearchParams(c2[1].search).get('cursor') ?? '', '낸 문제 첫 쪽 커서 없음').toBe('');
        expect(new URLSearchParams(c2[2].search).get('cursor'), '더 보기는 응답 커서').toBe(learningPage(made, null, 20).nextCursor);

        await clickTab(page, TAB_A);
        await expect(cards(page)).toHaveCount(BASE_A.length, { timeout: 15_000 });
        await clickTab(page, TAB_C);
        await expect(cards(page)).toHaveCount(20, { timeout: 15_000 });
        await expect(moreButton(page)).toHaveText(MORE);
        await page.waitForLoadState('networkidle');
        await page.waitForTimeout(500);
        const c3 = await listCalls();
        expect(c3, `푼 문제 한 번 + 낸 문제 한 번 더(${c3.map((c) => c.search)})`).toHaveLength(5);
        expect(isAnsweredKind(kindOf(c3[3].search))).toBe(true);
        expect(kindOf(c3[4].search)).toBe('created');
        for (const call of c3.slice(3)) expect(new URLSearchParams(call.search).get('cursor') ?? '', '처음 쪽부터').toBe('');
    });
});

// ═════════════════════════════════════════════════════════════
// 4~7. 카드
// ═════════════════════════════════════════════════════════════
const labelOf = (item: FakeLearningItem) => {
    if (item.isMember === false) return L_LEFT;
    if (item.isMember === undefined) return null;
    return item.studyStatus === 'BEFORE_START' ? L_BEFORE : item.studyStatus === 'IN_PROGRESS' ? L_ING : item.studyStatus === 'ENDED' ? L_ENDED : null;
};
const answeredBadge = (item: FakeLearningItem) => (!item.revealed || !item.result ? SUBMITTED : item.result === 'CORRECT' ? CORRECT : item.result === 'INCORRECT' ? INCORRECT : PENDING);
const typeOf = (item: FakeLearningItem) => TYPE_LABEL[(item.type ?? 'SUBJECTIVE') as keyof typeof TYPE_LABEL];
const metaOf = (item: FakeLearningItem, verb: '제출' | '출제') =>
    [typeOf(item), item.at ? `${dateLabel(item.at)} ${verb}` : null, item.lateSolved ? LATE : null].filter(Boolean).join(' · ');

test.describe('4·6. 푼 문제 카드: 모든 스터디 상태, 맨 위 스터디 이름·상태 라벨, 배지·제목·메타·미리보기, 추천·댓글 없음', () => {
    test('처음 제출 최신순, 스터디 줄(이름 + 라벨 넷·옛 응답은 숨김), 라벨 모양(각진 테두리·시작 전 점선·나간 스터디 아이콘), 배지', async ({ page }) => {
        await openCards(page);
        const titles = await cards(page).evaluateAll((lis) => lis.map((li) => (li.querySelector('h3')?.textContent ?? '').trim()));
        expect(titles, '처음 제출 시각 최신순(시각 없으면 뒤)').toEqual(ordered(BASE_A).map((i) => i.title));

        for (const item of BASE_A) {
            const card = cardOf(page, item);
            await expect(card.getByRole('link'), `${item.title}: 링크 하나`).toHaveCount(1);
            await expect(card.getByRole('button'), `${item.title}: 버튼 없음(댓글 보기 등)`).toHaveCount(0);
            const vis = await visualText(card);
            expect(vis, `${item.title}: 추천 없음`).not.toMatch(/추천/);
            expect(vis, `${item.title}: 댓글 없음`).not.toMatch(/댓글/);
            // 배지(3-7 규칙)
            const badge = answeredBadge(item);
            await expect(text(card, badge), `${item.title}: 배지 ${badge}`).toHaveCount(1);
            for (const other of BADGES.filter((b) => b !== badge)) await expect(text(card, other), `${item.title}: ${other} 없음`).toHaveCount(0);
            // 스터디 줄
            const name = text(card, item.studyTitle);
            await expect(name, `${item.title}: 스터디 이름`).toHaveCount(1);
            const label = labelOf(item);
            for (const l of LABELS.filter((x) => x !== label)) await expect(text(card, l), `${item.title}: 라벨 ${l} 없음`).toHaveCount(0);
            const nb = await rect(name);
            const bb = await rect(text(card, badge));
            const tb = await rect(titleOf(page, item));
            expect(nb.y + nb.height, `${item.title}: 스터디 이름은 배지 위`).toBeLessThanOrEqual(bb.y + 1);
            expect(bb.y + bb.height, `${item.title}: 배지는 제목 위`).toBeLessThanOrEqual(tb.y + 1);
            if (!label) continue;
            const lab = text(card, label);
            await expect(lab, `${item.title}: 라벨 ${label}`).toHaveCount(1);
            const lr = await rect(lab);
            expect(lr.y < nb.y + nb.height && nb.y < lr.y + lr.height, `${item.title}: 이름과 라벨이 한 줄`).toBe(true);
            expect(lr.x, `${item.title}: 라벨은 이름 오른쪽`).toBeGreaterThanOrEqual(nb.x + Math.min(nb.width, 10));
            expect(lr.y + lr.height, `${item.title}: 라벨은 배지 위`).toBeLessThanOrEqual(bb.y + 1);
            const look = await labelLook(lab);
            expect(look.border, `${label}: 테두리`).toBeGreaterThan(0);
            expect(look.radius, `${label}: 각진 모서리(${JSON.stringify(look)})`).toBeLessThan(look.height / 2 - 1);
            expect(look.style, `${label}: 테두리 모양`).toBe(label === L_BEFORE ? 'dashed' : 'solid');
            if (label === L_LEFT) {
                expect(look.svg, '나간 스터디: 아이콘').toBeGreaterThanOrEqual(1);
                expect(look.svgHidden, '나간 스터디: 아이콘 aria-hidden').toBe(true);
            }
            const pill = await badgeLook(text(card, badge));
            expect(look.radius, `${label}: 결과 알약보다 각짐`).toBeLessThan(parseFloat(pill.radius));
        }
        // 결과 배지 톤(3-7과 같음)
        const tone = async (item: FakeLearningItem, badge: string) => toSrgb((await badgeLook(text(cardOf(page, item), badge))).bg);
        const [cr, cg] = await tone(A1, CORRECT);
        expect(cg, '정답은 녹색 쪽').toBeGreaterThan(cr);
        const [ir, ig, ib] = await tone(A3, INCORRECT);
        expect(ir > ig && ir > ib, '오답은 빨강 쪽').toBe(true);
        const [pr, pg, pb] = await tone(A4, PENDING);
        expect(pr > pb && pg > pb, '채점 대기는 주황·노랑이 아님(이슈 #211 3-12d 힌트 슬레이트: 파랑 ≥ 빨강)').toBe(false);
        // 이슈 #211 3-12d(완료 조건 10): 채점 대기 배지에 ring(hint-border #CBD5E1)이 있어 중립 회색 배지와 가른다
        const ring = await text(cardOf(page, A4), PENDING).first().evaluate((el) => getComputedStyle(el).boxShadow);
        expect(ring, '채점 대기 배지 ring(box-shadow)').toContain('rgb(203, 213, 225)');
    });

    test('제목 h3(긴 제목 두 줄 말줄임), 메타 "{유형} · {날짜} 제출"(+ "· 마감 후 풀이", 날짜 없으면 유형만), 미리보기(3-7 유형별 규칙)', async ({ page }) => {
        await page.addInitScript(() => ((window as unknown as { __qaXss: number }).__qaXss = 0));
        const xss = answered(60, { title: '가짜 위험한 코드 답', type: 'CODE', content: '<img src=x onerror="window.__qaXss=1">', at: ago(40 * DAY) });
        await openCards(page, { answered: [...BASE_A, xss] });
        await expectLineClamp(titleOf(page, A10), '긴 제목', 2);
        for (const item of BASE_A) {
            const want = metaOf(item, '제출');
            const meta = await byVisual(page, linkOf(page, item), want, `${item.title} 메타 "${want}"`);
            expect((await rect(meta)).y, `${item.title}: 메타는 제목 아래`).toBeGreaterThan((await rect(titleOf(page, item))).y);
            if (item.at) await expect(meta.locator('time'), `${item.title}: <time>`).toHaveCount(1);
        }
        const previews: [FakeLearningItem, string][] = [
            [A1, 'O'],
            [A2, '보기 가, 보기 나'],
            [A3, '가짜 주관식 표시 답'],
            [A4, CODE_SHOWN],
            [A5, '이미지 2장'],
            [A6, '가짜 옛 답'],
            [A7, 'X'],
        ];
        for (const [item, want] of previews) {
            const box = await previewBox(page, item);
            const bg = toSrgb(await box.evaluate((el) => getComputedStyle(el).backgroundColor));
            expect(bg[3] > 0 && bg[0] < 255 && Math.abs(bg[0] - bg[2]) < 20, `${item.title}: 회색 상자`).toBe(true);
            const body = box.getByText(want.split('\n')[0], { exact: false }).filter({ visible: true }).last();
            await expect(body, `${item.title}: 미리보기 "${want}"`).toBeVisible();
            if (item === A4) {
                const look = await body.evaluate((el) => ({ text: (el as HTMLElement).innerText, font: getComputedStyle(el).fontFamily, ws: getComputedStyle(el).whiteSpace }));
                expect(look.text, '코드: 원문 그대로(앞뒤 빈 줄만 뺌)').toBe(CODE_SHOWN);
                expect(look.font, '코드: 고정폭 글꼴').toMatch(/mono|courier|consolas|menlo/i);
                expect(['pre', 'pre-wrap', 'break-spaces'], '코드: 줄바꿈·들여쓰기 유지').toContain(look.ws);
            } else {
                expect((await visualText(box)).replace(MY_ANSWER_LABEL, '').trim(), `${item.title}: 글`).toContain(want);
            }
            await expect(cardOf(page, item).locator('mark, strong, em, img'), `${item.title}: 답변 HTML을 그리지 않음`).toHaveCount(0);
        }
        expect(await visualText(await previewBox(page, A3)), '주관식 둘째 문단도 글로').toContain('둘째 문단');
        await expect(cardOf(page, xss).getByText('<img src=x onerror="window.__qaXss=1">', { exact: true })).toBeVisible();
        expect(await page.evaluate(() => (window as unknown as { __qaXss: number }).__qaXss), '스크립트 실행 없음').toBe(0);
        await expect(cardOf(page, A9).getByText(MY_ANSWER_LABEL, { exact: true }), '빈 답변: 상자 없음').toHaveCount(0);
        await expectLineClamp((await previewBox(page, A10)).getByText(/가짜 긴 답변/).last(), '긴 미리보기', 2);
    });

    for (const [tz, why] of [
        ['Pacific/Pago_Pago', 'UTC-11: KST 1월 1일이 브라우저로는 전해'],
        ['Pacific/Kiritimati', 'UTC+14: KST 전해 12월 31일이 브라우저로는 새해'],
    ] as const) {
        test.describe(tz, () => {
            test.use({ timezoneId: tz });
            test(`날짜는 KST, KST 올해가 아니면 연도(${why})`, async ({ page }) => {
                const y = kst(new Date().toISOString()).y;
                const newYear = answered(40, { title: '가짜 새해 첫 답', type: 'OX', content: 'O', at: new Date(Date.UTC(y, 0, 1, 0, 30) - KST).toISOString() });
                const lastYear = answered(41, { title: '가짜 작년 마지막 답', type: 'OX', content: 'O', at: new Date(Date.UTC(y - 1, 11, 31, 23, 30) - KST).toISOString(), lateSolved: true });
                const madeLastYear = created(42, { title: '가짜 작년 마지막 출제', type: 'OX', at: new Date(Date.UTC(y - 1, 11, 31, 23, 30) - KST).toISOString() });
                await openCards(page, { answered: [newYear, lastYear], created: [madeLastYear] });
                await byVisual(page, linkOf(page, newYear), 'O/X · 1월 1일 제출', '새해 메타');
                await byVisual(page, linkOf(page, lastYear), `O/X · ${y - 1}년 12월 31일 제출 · ${LATE}`, '작년 메타');
                await clickTab(page, TAB_C);
                await expect(cards(page)).toHaveCount(1, { timeout: 15_000 });
                await byVisual(page, linkOf(page, madeLastYear), `O/X · ${y - 1}년 12월 31일 출제`, '작년 출제 메타');
            });
        });
    }
});

test.describe('5. 낸 문제 카드: 출제 최신순, "내가 낸 문제" 배지, "… 출제", 미리보기 없음', () => {
    test('모든 스터디 상태, 배지 톤은 "제출 완료"와 같음, 메타 출제, "마감 후 풀이"·"내 답변" 없음', async ({ page }) => {
        await openCards(page);
        const submittedLook = await badgeLook(text(cardOf(page, A2), SUBMITTED));
        await clickTab(page, TAB_C);
        await expect(cards(page)).toHaveCount(BASE_C.length, { timeout: 15_000 });
        const titles = await cards(page).evaluateAll((lis) => lis.map((li) => (li.querySelector('h3')?.textContent ?? '').trim()));
        expect(titles, '출제 시각 최신순(시각 없으면 뒤)').toEqual(ordered(BASE_C).map((i) => i.title));
        for (const item of BASE_C) {
            const card = cardOf(page, item);
            await expect(card.getByRole('link')).toHaveCount(1);
            await expect(text(card, MINE), `${item.title}: 내가 낸 문제`).toHaveCount(1);
            for (const other of BADGES.filter((b) => b !== MINE)) await expect(text(card, other), `${item.title}: ${other} 없음`).toHaveCount(0);
            const look = await badgeLook(text(card, MINE));
            expect(sameRgb(look.color, submittedLook.color) && sameRgb(look.bg, submittedLook.bg), `${item.title}: "제출 완료"와 같은 톤 ${JSON.stringify([look, submittedLook])}`).toBe(true);
            await byVisual(page, linkOf(page, item), metaOf(item, '출제'), `${item.title} 메타`);
            await expect(card.getByText(MY_ANSWER_LABEL, { exact: true }), `${item.title}: 미리보기 없음`).toHaveCount(0);
            expect(await visualText(card), `${item.title}: 마감 후 풀이 없음`).not.toContain(LATE);
            await expect(text(card, item.studyTitle)).toHaveCount(1);
            const label = labelOf(item);
            if (label) await expect(text(card, label)).toHaveCount(1);
        }
        await expect(linkOf(page, C1)).toHaveAttribute('href', quizPath(C1.deepsId));
        await expect(linkOf(page, C2)).toHaveAttribute('href', readOnlyPath(C2.deepsId));
    });
});

test.describe('6. 카드 틀은 3-7 풀이 탭 카드와 같다', () => {
    test('Card 틀·제목·메타·"내 답변" 상자·"정답" 배지 모양이 같은 실행의 3-7 카드와 같다', async ({ page }) => {
        const sol: FakeMyAnswer = {
            answerId: uuid(7001),
            deepsId: 'sol-1',
            title: '가짜 풀이 탭 비교 카드',
            type: 'OX',
            submittedAt: ago(DAY),
            revealed: true,
            result: 'CORRECT',
            recommendCount: 0,
            commentCount: 0,
            content: 'O',
            lateSolved: false,
        };
        await resetFakes({ ...fakes(), myAnswersList: true, myAnswers: { [S]: [sol] } });
        await page.setViewportSize({ width: 1280, height: 900 });
        await openStudy(page, `?tab=${encodeURIComponent('풀이')}`);
        const solList = page.getByRole('list', { name: '내가 제출한 풀이', exact: true });
        const solTitle = solList.getByRole('heading', { level: 3, name: sol.title, exact: true });
        await expect(solTitle).toBeVisible({ timeout: 15_000 });
        const solCard = solList.locator(':scope > li').first();
        const read = async (card: Locator, title: Locator, what: string) => {
            const box = await cardBoxFrom(page, title, `${what} Card`);
            const boxLook = await box.evaluate((e) => {
                const s = getComputedStyle(e);
                return { radius: s.borderTopLeftRadius, border: s.borderTopWidth, borderColor: s.borderTopColor, bg: s.backgroundColor, pad: [s.paddingTop, s.paddingLeft] };
            });
            const titleLook = await title.evaluate((e) => {
                const s = getComputedStyle(e);
                return { size: s.fontSize, weight: s.fontWeight, color: s.color, clamp: s.webkitLineClamp };
            });
            const metaLook = await card.locator('time').first().evaluate((e) => {
                const s = getComputedStyle(e);
                return { size: s.fontSize, color: s.color };
            });
            const prev = await previewBoxIn(page, card, `${what} 미리보기`);
            const prevLook = await prev.evaluate((e) => {
                const s = getComputedStyle(e);
                return { bg: s.backgroundColor, radius: s.borderTopLeftRadius, pad: [s.paddingTop, s.paddingLeft] };
            });
            const badge = await badgeLook(text(card, CORRECT));
            return { boxLook, titleLook, metaLook, prevLook, badge };
        };
        await page.mouse.move(0, 0);
        const want = await read(solCard, solTitle, '3-7');
        await page.goto(PAGE);
        await expect(cards(page)).toHaveCount(BASE_A.length, { timeout: 15_000 });
        await page.mouse.move(0, 0);
        const got = await read(cardOf(page, A1), titleOf(page, A1), '내 학습');
        expect(got, '3-7 카드와 같은 조각').toEqual(want);
    });
});

test.describe('7·19. 카드 링크: 멤버면 지금 문제 화면·아니면 읽기 전용, 이름 순서, hover·포커스, 옛 응답', () => {
    test('href(isMember true·없음 → 문제 화면, false → 읽기 전용), 이름 순서, 링크 안에 스터디 줄·배지·제목·메타·미리보기', async ({ page }) => {
        await openCards(page);
        for (const item of BASE_A) {
            const href = item.isMember === false ? readOnlyPath(item.deepsId) : quizPath(item.deepsId, item.studyId);
            await expect(linkOf(page, item), `${item.title}: href`).toHaveAttribute('href', href);
        }
        // 링크 이름 순서(해석 6). 계산된 접근 가능한 이름은 aria 스냅샷 첫 줄에서 읽는다
        for (const item of [A1, A2, A3, A4, A6, A8]) {
            const parts = [item.studyTitle, labelOf(item), answeredBadge(item), typeOf(item), item.at ? `${dateLabel(item.at)} 제출` : null].filter(Boolean) as string[];
            await expect(linkOf(page, item), `${item.title}: 이름은 제목으로 시작`).toHaveAccessibleName(new RegExp(`^${esc(item.title)}\\s`));
            const snap = await linkOf(page, item).ariaSnapshot();
            const normal = (/^- link "((?:[^"\\]|\\.)*)"/.exec(snap)?.[1] ?? '').replace(/\\"/g, '"').replace(/\s+/g, ' ');
            expect(normal.startsWith(item.title), `${item.title}: 스냅샷 이름(${snap.split('\n')[0]})`).toBe(true);
            let at = item.title.length;
            for (const p of parts) {
                const i = normal.indexOf(p, at);
                expect(i, `${item.title}: 이름에 "${p}"가 앞 조각 뒤에(${normal})`).toBeGreaterThanOrEqual(at);
                at = i + p.length;
            }
            await expect(linkOf(page, item), `${item.title}: 이름에 "·" 없음`).not.toHaveAccessibleName(/·/);
        }
        // 링크 하나 안에 모든 조각
        const link = linkOf(page, A2);
        for (const part of [T_LEFT, L_LEFT, SUBMITTED, A2.title, MY_ANSWER_LABEL]) await expect(text(link, part), `링크 안: ${part}`).toHaveCount(1);
        await expect(link.locator('time')).toHaveCount(1);
    });

    test('hover는 제목만 녹색, 키보드 포커스 윤곽선 2px·녹색·8px·카드 안, 멤버 카드를 누르면 지금 문제 화면("마감된 문제" 대비)', async ({ page }) => {
        await openCards(page);
        const first = ordered(BASE_A)[0];
        const second = ordered(BASE_A)[1];
        const link = linkOf(page, second);
        const title = titleOf(page, second);
        const bgs = () => link.evaluate((el) => [el, ...Array.from(el.querySelectorAll('*'))].map((e) => getComputedStyle(e).backgroundColor));
        await page.mouse.move(0, 0);
        const before = { color: await colorOf(title), bgs: await bgs(), name: await colorOf(text(cardOf(page, second), second.studyTitle)) };
        expect(isGreen(before.color), `hover 전 제목은 녹색 아님(${before.color})`).toBe(false);
        await link.hover({ position: { x: 20, y: 5 } });
        await expect.poll(async () => isGreen(await colorOf(title)), { message: 'hover 때 제목 녹색' }).toBe(true);
        await page.waitForTimeout(400);
        expect(await bgs(), '링크 영역 바탕 그대로').toEqual(before.bgs);
        expect(await colorOf(text(cardOf(page, second), second.studyTitle)), '스터디 이름 색 그대로').toBe(before.name);
        await page.mouse.move(0, 0);

        await linkOf(page, first).focus();
        await page.keyboard.press('Tab');
        await expect(link).toBeFocused();
        const ring = await focusRing(link);
        expect(ring.visible, ':focus-visible').toBe(true);
        expect(ring.style, '윤곽선 있음').not.toBe('none');
        expect(ring.width, '2px').toBe('2px');
        expect(isGreen(ring.color), `녹색(${ring.color})`).toBe(true);
        const inner = { l: ring.link.l - ring.off, t: ring.link.t - ring.off, r: ring.link.r + ring.off, b: ring.link.b + ring.off };
        const gaps = [ring.content.l - inner.l, ring.content.t - inner.t, inner.r - ring.content.r, inner.b - ring.content.b];
        for (const g of gaps) expect(Math.abs(g - 8), `내용에서 8px(${gaps.map((x) => x.toFixed(1))})`).toBeLessThanOrEqual(1.5);
        const box = await rect(await cardBox(page, second));
        const outer = { l: inner.l - 2, t: inner.t - 2, r: inner.r + 2, b: inner.b + 2 };
        expect(outer.l >= box.x && outer.t >= box.y && outer.r <= box.x + box.width && outer.b <= box.y + box.height, `윤곽선이 카드 안 ${JSON.stringify([outer, box])}`).toBe(true);
        expect(contrastRatio(ring.color, 'rgb(255, 255, 255)'), '윤곽선 대비 3 이상').toBeGreaterThanOrEqual(3);

        await linkOf(page, A1).click();
        await expect(page).toHaveURL(`${BROWSER_URL}${quizPath(A1.deepsId)}`, { timeout: 15_000 });
        await expect(page.getByRole('heading', { level: 1, name: A1.title })).toBeVisible({ timeout: 15_000 });
        // 결정 8: 중립 알약 "마감된 문제" 대비 보정
        await expectContrast(text(page, '마감된 문제'), '"마감된 문제" 알약(결정 8)');
    });

    test('나간 스터디 카드를 누르면 읽기 전용 화면, "내 학습으로"를 누르면 목록(푼 문제)', async ({ page }) => {
        await openCards(page);
        await linkOf(page, A2).click();
        await expect(page).toHaveURL(`${BROWSER_URL}${readOnlyPath(A2.deepsId)}`, { timeout: 15_000 });
        await expect(roTitle(page, R_MC.title)).toBeVisible({ timeout: 15_000 });
        await page.getByRole('link', { name: BACK, exact: true }).click();
        await expect(page).toHaveURL(`${BROWSER_URL}${PAGE}`, { timeout: 15_000 });
        await expect(tab(page, TAB_A)).toHaveAttribute('aria-current', 'page');
        await expect(cards(page)).toHaveCount(BASE_A.length, { timeout: 15_000 });
    });
});

// ═════════════════════════════════════════════════════════════
// 8~10. 더 보기·빈 상태·읽는 중·못 읽음
// ═════════════════════════════════════════════════════════════
test.describe('8. 더 보기(3-7 조건 12·13과 같음)', () => {
    test('20 → 40 → 45, 응답 커서 그대로·중복 없음, 폭 꽉 찬 보조 버튼, 요청 중 꺼짐·대비·두 번 눌러도 한 번, 새 첫 카드 링크로 포커스, 끝이면 없음', async ({ page }) => {
        const items = fillers(45);
        await openCards(page, { answered: items });
        const more = moreButton(page);
        await expect(more).toHaveText(MORE);
        await expect(more).toHaveAttribute('type', 'button');
        const lb = await rect(list(page));
        const mb = await rect(more);
        expect(Math.abs(mb.width - lb.width), `폭 꽉 참(${mb.width} vs ${lb.width})`).toBeLessThanOrEqual(1);
        expect(mb.y, '목록 아래').toBeGreaterThan(lb.y + lb.height - 1);
        await expectContrast(more, '켜진 더 보기');
        await patchFakes({ delays: { [LIST_KEY]: 2_000 } });
        await pressOn(more);
        await expect(more).toHaveText(BUSY);
        await expect(more).toHaveAttribute('aria-disabled', 'true');
        await expect(more).toBeFocused();
        const opacity = await more.evaluate((el) => {
            let o = 1;
            for (let e: Element | null = el; e; e = e.parentElement) o *= Number(getComputedStyle(e).opacity);
            return o;
        });
        expect(opacity, '흐리게 만들지 않음').toBe(1);
        await expectContrast(more, '꺼진 더 보기');
        await more.click({ force: true }).catch(() => undefined);
        await page.keyboard.press('Enter');
        await expect(cards(page)).toHaveCount(40, { timeout: 10_000 });
        await page.waitForTimeout(800);
        const calls = await listCalls();
        expect(calls, '두 번 눌러도 요청 한 번').toHaveLength(2);
        const page1 = learningPage(items, null, 20);
        expect(new URLSearchParams(calls[1].search).get('cursor'), '응답 커서 그대로').toBe(page1.nextCursor);
        expect(isAnsweredKind(kindOf(calls[1].search)), '같은 탭(kind)').toBe(true);
        await expectFocusStays(cards(page).nth(20).getByRole('link').first(), '새로 붙은 첫 카드 링크');
        await patchFakes({ delays: { [LIST_KEY]: null } });
        await pressOn(more);
        await expect(cards(page)).toHaveCount(45, { timeout: 10_000 });
        await expect(moreButton(page), '다 보이면 버튼 없음').toHaveCount(0);
        await expectFocusStays(cards(page).nth(40).getByRole('link').first(), '마지막 쪽 첫 카드 링크');
        const titles = await cards(page).evaluateAll((lis) => lis.map((li) => (li.querySelector('h3')?.textContent ?? '').trim()));
        expect(titles).toEqual(ordered(items).map((i) => i.title));
        const third = (await listCalls())[2];
        expect(new URLSearchParams(third.search).get('cursor'), '둘째 응답 커서 그대로').toBe(learningPage(items, decodeCursor(page1.nextCursor as string), 20).nextCursor);
    });

    test('실패: 카드 그대로, 버튼 위 role=alert(기본 문구·백엔드 message)·버튼 설명, 포커스는 버튼, 다시 누르면 지워짐(낸 문제 탭)', async ({ page }) => {
        await openCards(page, { created: fillers(30, 'c') }, { search: CREATED_Q });
        const more = moreButton(page);
        await patchFakes({ errors: { [LIST_KEY]: { status: 500, body: {} } } });
        await pressOn(more);
        const alert = page.getByRole('alert').filter({ hasText: MORE_FAILED });
        await expect(alert).toBeVisible({ timeout: 10_000 });
        await expect(cards(page), '이미 보인 카드 그대로').toHaveCount(20);
        expect((await rect(alert)).y, '버튼 위').toBeLessThan((await rect(more)).y);
        await expect(more).toHaveAccessibleDescription(MORE_FAILED);
        await expectFocusStays(more, '실패 뒤 포커스는 버튼');
        await expectContrast(alert, '더 보기 오류 문구');
        await patchFakes({ errors: { [LIST_KEY]: { status: 500, body: { statusCode: 500, message: '가짜 백엔드 목록 오류', error: 'Error' } } }, delays: { [LIST_KEY]: 1_500 } });
        await pressOn(more);
        await expect(more).toHaveText(BUSY);
        await expect(page.getByRole('alert').filter({ hasText: MORE_FAILED }), '다시 누르면 지워짐').toHaveCount(0);
        await expect(page.getByRole('alert').filter({ hasText: '가짜 백엔드 목록 오류' })).toBeVisible({ timeout: 10_000 });
        await expect(more).toHaveAccessibleDescription('가짜 백엔드 목록 오류');
        await patchFakes({ errors: { [LIST_KEY]: null }, delays: { [LIST_KEY]: null } });
        await pressOn(more);
        await expect(cards(page)).toHaveCount(30, { timeout: 10_000 });
        await expect(page.getByRole('alert').filter({ hasText: '가짜 백엔드 목록 오류' })).toHaveCount(0);
        const calls = await listCalls();
        expect(calls.slice(1).every((c) => kindOf(c.search) === 'created'), '더 보기도 낸 문제(kind created)').toBe(true);
    });
});

test.describe('9. 빈 상태', () => {
    test('푼 문제·낸 문제 점선 상자, "참여 중인 스터디"는 늘 밑줄 홈 링크', async ({ page }) => {
        await open(page, { answered: [], created: [] });
        for (const [first, name] of [[EMPTY_A, TAB_A], [EMPTY_C, TAB_C]] as const) {
            if (name === TAB_C) await clickTab(page, TAB_C);
            const f = text(page, first);
            await expect(f, `${name} 첫 줄`).toBeVisible({ timeout: 15_000 });
            const second = page.getByText(EMPTY_2.slice(EMPTY_LINK.length)).filter({ visible: true }).last();
            await expect(second).toBeVisible();
            const dashed = await f.evaluate((el, linkText) => {
                for (let e: Element | null = el; e; e = e.parentElement) if (getComputedStyle(e).borderTopStyle === 'dashed') return e.textContent?.includes(linkText) ?? false;
                return false;
            }, EMPTY_LINK);
            expect(dashed, '두 줄을 담은 점선 상자').toBe(true);
            await expect(cards(page)).toHaveCount(0);
            const box = await mark(page, f, (el) => {
                for (let e: Element | null = el; e; e = e.parentElement) if (getComputedStyle(e).borderTopStyle === 'dashed') return e;
                return null;
            }, '빈 상태 상자');
            expect(squash(await visualText(box)), '상자 글').toBe(squash(`${first}${EMPTY_2}`));
            const link = box.getByRole('link', { name: EMPTY_LINK, exact: true });
            await expect(link).toHaveCount(1);
            await expect(link).toHaveAttribute('href', '/');
            await page.mouse.move(0, 0);
            expect(await link.evaluate((el) => getComputedStyle(el).textDecorationLine), '늘 밑줄').toContain('underline');
            await expectContrast(f, `${name} 빈 상태 첫 줄`);
            await expectContrast(second, `${name} 빈 상태 둘째 줄`);
            await expectContrast(link, '"참여 중인 스터디" 링크');
        }
        await page.getByRole('link', { name: EMPTY_LINK, exact: true }).click();
        await expect(page).toHaveURL(`${BROWSER_URL}/`, { timeout: 15_000 });
    });
});

test.describe('10. 처음 읽는 중·처음 읽기 실패', () => {
    test('카드 틀 Skeleton 3개(aria-hidden), 늘 있는 role=status "내 학습을 불러오는 중" 한 번', async ({ page }) => {
        await page.addInitScript(LIVE_LOG);
        await open(page, { extra: { delays: { [LIST_KEY]: 3_000 } } });
        const section = h2(page, TAB_A).locator('xpath=ancestor::*[.//*[@role="status"] or .//output][1]');
        const listStatus = section.locator('[role="status"]:not(li [role="status"]), output:not(li output)');
        await expect(listStatus).toHaveText(L_LOADING);
        const sk = await section.evaluate((root) => {
            const found: Element[] = [];
            for (const e of Array.from(root.querySelectorAll('[aria-hidden="true"] *, [aria-hidden="true"]'))) {
                const s = getComputedStyle(e);
                if (parseFloat(s.borderTopWidth) > 0 && s.backgroundColor === 'rgb(255, 255, 255)' && !found.some((f) => f.contains(e))) found.push(e);
            }
            return found.map((e) => {
                const s = getComputedStyle(e);
                return { radius: s.borderTopLeftRadius, border: s.borderTopWidth, bg: s.backgroundColor, pad: s.paddingTop, text: (e.textContent ?? '').trim() };
            });
        });
        expect(sk, `Skeleton 카드 3개 ${JSON.stringify(sk)}`).toHaveLength(3);
        expect(sk.every((s) => s.text === ''), '글 없음').toBe(true);
        await expect(cards(page)).toHaveCount(BASE_A.length, { timeout: 15_000 });
        const real = await (await cardBox(page, A1)).evaluate((e) => {
            const s = getComputedStyle(e);
            return { radius: s.borderTopLeftRadius, border: s.borderTopWidth, bg: s.backgroundColor, pad: s.paddingTop, text: '' };
        });
        expect(sk[0], '카드와 같은 틀').toEqual(real);
        await expect(listStatus, '다 읽은 뒤에도 status 줄은 남는다').toHaveCount(1);
        await expect(listStatus).not.toHaveText(L_LOADING);
        expect(await liveCount(page, L_LOADING), '한 번 알림').toBe(1);
    });

    test('실패: 점선 상자 기본 문구·"다시 시도", 다시 시도 중 "불러오는 중…"·포커스, 성공하면 목록 h2로 포커스', async ({ page }) => {
        await open(page, { extra: { errors: { [LIST_KEY]: { status: 500, body: {} } } } });
        const failed = text(page, L_FAILED);
        await expect(failed).toBeVisible({ timeout: 15_000 });
        const box = await mark(page, failed, (el) => {
            for (let e: Element | null = el; e; e = e.parentElement) if (getComputedStyle(e).borderTopStyle === 'dashed') return e;
            return null;
        }, '실패 점선 상자');
        const retry = box.getByRole('button', { name: RETRY, exact: true });
        await expect(retry).toHaveCount(1);
        await expect(retry).toHaveAttribute('type', 'button');
        await expectContrast(failed, '실패 문구');
        expect((await rect(box)).y, '탭 아래').toBeGreaterThan((await rect(tab(page, TAB_A))).y);
        await patchFakes({ errors: { [LIST_KEY]: null }, delays: { [LIST_KEY]: 1_500 } });
        await pressOn(retry);
        const busy = box.getByRole('button', { name: BUSY, exact: true });
        await expect(busy).toHaveAttribute('aria-disabled', 'true');
        await expect(busy).toBeFocused();
        await expect(cards(page)).toHaveCount(BASE_A.length, { timeout: 10_000 });
        await expectFocusStays(h2(page, TAB_A), '성공 뒤 목록 h2');
    });

    test('백엔드 message를 보이고, 다시 시도가 실패하면 포커스는 버튼·실패 문구를 다시 알린다', async ({ page }) => {
        await page.addInitScript(LIVE_LOG);
        const msg = '가짜 백엔드 내 학습 오류';
        await open(page, { extra: { errors: { [LIST_KEY]: { status: 500, body: { statusCode: 500, message: msg, error: 'Error' } } } } });
        const failed = text(page, msg);
        await expect(failed).toBeVisible({ timeout: 15_000 });
        await expect(text(page, L_FAILED)).toHaveCount(0);
        await expect.poll(() => liveCount(page, msg), { message: '처음 실패 알림' }).toBeGreaterThanOrEqual(1);
        const before = await liveCount(page, msg);
        await patchFakes({ delays: { [LIST_KEY]: 800 } });
        const retry = button(page, RETRY);
        await pressOn(retry);
        await expect(button(page, BUSY)).toBeVisible();
        await expect(button(page, BUSY)).toHaveCount(0, { timeout: 10_000 });
        await expectFocusStays(retry, '다시 시도 실패 뒤 버튼');
        await expect.poll(() => liveCount(page, msg), { message: '실패 문구를 다시 알림' }).toBeGreaterThan(before);
    });

    test('백엔드에 API가 없어 404여도 같은 기본 문구(두 탭), 메뉴는 그대로', async ({ page }) => {
        await open(page, { on: false });
        await expect(text(page, L_FAILED)).toBeVisible({ timeout: 15_000 });
        expect(await visualText(page.locator('body'))).not.toContain('Cannot GET');
        await expect(menuLink(page, MENU)).toHaveAttribute('aria-current', 'page');
        await clickTab(page, TAB_C);
        await expect(text(page, L_FAILED)).toBeVisible({ timeout: 15_000 });
    });

    // 탭 이동은 서버 렌더를 거쳐(세션 없으면 /login) 클라이언트 목록 요청까지 가지 않는다(3-7 16절과 같은 방법).
    test('처음 읽기 목록 요청이 401이면(다시 시도) 세션 만료 흐름', async ({ page }) => {
        await open(page, { extra: { errors: { [LIST_KEY]: { status: 500, body: {} } } } });
        await expect(text(page, L_FAILED)).toBeVisible({ timeout: 15_000 });
        await signedOut();
        await patchFakes({ errors: { [LIST_KEY]: null } });
        await pressOn(button(page, RETRY));
        await expect(page.getByText(SESSION_EXPIRED).filter({ visible: true }).first()).toBeVisible({ timeout: 15_000 });
    });
});

// ═════════════════════════════════════════════════════════════
// 11~17. 읽기 전용 화면
// ═════════════════════════════════════════════════════════════
/** 보기 줄(li). 두 번 그리면 마지막(해석 9) */
const lineOf = (page: Page, choice: string) => main(page).getByText(choice, { exact: false }).filter({ visible: true }).last().locator('xpath=ancestor::li[1]');
const oxCellOf = (page: Page, letter: 'O' | 'X') => main(page).getByText(letter, { exact: true }).filter({ visible: true }).last().locator('xpath=..');
const toneOf = (locator: Locator) =>
    locator.first().evaluate((el) => {
        const st = getComputedStyle(el);
        return [st.backgroundColor, st.borderTopColor, st.boxShadow, st.outlineStyle === 'none' ? '' : st.outlineColor].join('|');
    });
async function expectMarks(line: Locator, name: string, { correct, mine }: { correct: boolean; mine: boolean }) {
    await expect(line, name).toBeVisible();
    const a11y = await a11yText(line);
    if (correct) expect(a11y, `${name} 보조기기 "정답"`).toMatch(/(^|\s|,)정답($|\s|,)/);
    else expect(a11y, `${name} 보조기기 "정답" 없음`).not.toMatch(/(^|\s|,)정답($|\s|,)/);
    if (mine) expect(a11y, `${name} 보조기기 "내 선택"`).toContain(MY_PICK);
    else expect(a11y, `${name} 보조기기 "내 선택" 없음`).not.toContain(MY_PICK);
}
const myAnswerSection = (page: Page) =>
    page.getByRole('heading', { level: 2, name: MY_ANSWER_LABEL, exact: true }).filter({ visible: true }).locator('xpath=ancestor::*[self::section or self::article][1]');

test.describe('11. 읽기 전용 화면: 서버에서 먼저 읽기, 401·404·지금 멤버·그 밖의 실패', () => {
    test('서버에서 먼저 읽어 첫 HTML에 제목이 있다(백엔드 문제 하나 요청)', async ({ request }) => {
        await resetFakes(fakes());
        const res = await request.get(`${APP_URL}${readOnlyPath(R_SUBJ.deepsId)}`, { headers: { Cookie: 'refresh_token=refresh-e2e' }, maxRedirects: 0 });
        expect(res.status()).toBe(200);
        expect(await res.text(), '첫 HTML에 문제 제목').toContain(R_SUBJ.title);
        const calls = (await readFakes()).calls.filter((c) => c.path === learningDeepsPath(R_SUBJ.deepsId));
        expect(calls.length, '백엔드 문제 하나 요청').toBeGreaterThanOrEqual(1);
    });

    test('세션 없음·백엔드 401이면 /login', async ({ page }) => {
        await resetFakes(fakes());
        await page.goto(readOnlyPath(R_SUBJ.deepsId));
        await expect(page).toHaveURL((u) => u.pathname === '/login', { timeout: 15_000 });
        await openReadOnly(page, R_SUBJ.deepsId, { extra: { errors: { [deepsKey(R_SUBJ.deepsId)]: { status: 401, body: { statusCode: 401, message: 'Unauthorized' } } } } });
        await expect(page).toHaveURL((u) => u.pathname === '/login', { timeout: 15_000 });
    });

    test('404(남의·없는 문제)와 문제 하나 API가 없는 백엔드(404)는 없는 페이지(HTTP 404)', async ({ page }) => {
        const missing = uuid(8999);
        const nav = await openReadOnly(page, missing);
        expect(nav?.status(), '없는 문제: 문서 404').toBe(404);
        await expect(page.getByText(NOT_FOUND, { exact: true })).toBeVisible({ timeout: 15_000 });
        await resetFakes(fakes({ on: false }));
        const nav2 = await page.goto(readOnlyPath(R_SUBJ.deepsId));
        expect(nav2?.status(), 'API 없음: 문서 404').toBe(404);
        await expect(page.getByText(NOT_FOUND, { exact: true })).toBeVisible({ timeout: 15_000 });
        await expect(page.getByText(R_SUBJ.title)).toHaveCount(0);
    });

    // 백엔드는 UUID가 아니면 400이지만, 화면은 없는 페이지로 본다(팀장 결정 A, 2026-12-16)
    test('UUID가 아닌 주소(/my-learning/abc)는 없는 페이지(HTTP 404)', async ({ page }) => {
        const nav = await openReadOnly(page, 'abc');
        expect(nav?.status(), '문서 404').toBe(404);
        await expect(page.getByText(NOT_FOUND, { exact: true })).toBeVisible({ timeout: 15_000 });
        await expect(page.getByText(D_FAILED, { exact: true })).toHaveCount(0);
    });

    test('응답이 지금 멤버면 지금 문제 화면으로 옮긴다(replace: 뒤로 가면 목록)', async ({ page }) => {
        await open(page);
        await page.goto(readOnlyPath(R_MEMBER.deepsId));
        await expect(page).toHaveURL(`${BROWSER_URL}${quizPath(R_MEMBER.deepsId)}`, { timeout: 15_000 });
        await expect(page.getByRole('heading', { level: 1, name: A1.title })).toBeVisible({ timeout: 15_000 });
        await expect(page.getByText(NOTICE)).toHaveCount(0);
        await page.goBack();
        await expect(page).toHaveURL(`${BROWSER_URL}${PAGE}`, { timeout: 15_000 });
    });

    test('그 밖의 실패(500): "문제를 불러오지 못했어요." + "다시 시도"(type=button), 고친 뒤 다시 시도하면 문제', async ({ page }) => {
        await openReadOnly(page, R_SUBJ.deepsId, { extra: { errors: { [deepsKey(R_SUBJ.deepsId)]: { status: 500, body: {} } } } });
        const failed = text(page, D_FAILED);
        await expect(failed).toBeVisible({ timeout: 15_000 });
        await expectContrast(failed, '읽기 전용 실패 문구');
        await expect(page.getByRole('link', { name: BACK, exact: true }), '"내 학습으로"는 그대로').toHaveAttribute('href', PAGE);
        const retry = button(page, RETRY);
        await expect(retry).toHaveAttribute('type', 'button');
        await patchFakes({ errors: { [deepsKey(R_SUBJ.deepsId)]: null } });
        await expect(async () => {
            if (!(await roTitle(page, R_SUBJ.title).isVisible())) await retry.click({ timeout: 3_000 }).catch(() => undefined);
            await expect(roTitle(page, R_SUBJ.title)).toBeVisible({ timeout: 3_000 });
        }).toPass({ timeout: 20_000 });
        await expect(failed).toHaveCount(0);
    });
});

test.describe('12~15·17. 읽기 전용 화면(답한 문제)', () => {
    test.use({ timezoneId: 'Pacific/Pago_Pago' });
    test('머리(내 학습으로·스터디 이름·나간 스터디·안내), 문제(h1·유형·복수 정답·출제/마감 KST·본문), 보기 표시, 내 답변(오답·제출일·마감 후 풀이), 해설, 없는 것', async ({ page }) => {
        await openReadOnly(page, R_MC.deepsId);
        const title = roTitle(page, R_MC.title);
        await expect(title).toBeVisible({ timeout: 15_000 });
        // 12 머리
        const back = page.getByRole('link', { name: BACK, exact: true });
        await expect(back).toHaveAttribute('href', PAGE);
        const name = text(main(page), T_LEFT);
        const label = text(main(page), L_LEFT);
        const notice = text(page, NOTICE);
        await expect(name).toHaveCount(1);
        await expect(label).toHaveCount(1);
        await expect(notice).toHaveCount(1);
        const [bb, nb, lb, ob, tb] = await Promise.all([back, name, label, notice, title].map((l) => rect(l)));
        expect(bb.y, '내 학습으로가 맨 위').toBeLessThan(nb.y);
        expect(nb.y, '스터디 줄 → 안내').toBeLessThan(ob.y);
        expect(lb.y < nb.y + nb.height && nb.y < lb.y + lb.height, '이름과 라벨 한 줄').toBe(true);
        expect(ob.y, '안내 → 문제 제목').toBeLessThan(tb.y);
        await expectContrast(notice, '안내 한 줄');
        await expectContrast(back, '"내 학습으로"');
        await expectContrast(label, '라벨 "나간 스터디"');
        // 13 문제
        const problem = title.locator('xpath=ancestor::*[self::article or self::section][1]');
        await expect(text(problem, '객관식'), '유형 태그').toHaveCount(1);
        await expect(text(problem, MULTI), '복수 정답 태그').toHaveCount(1);
        const pText = await visualText(problem);
        expect(pText, '출제일(KST)').toContain(`${dateLabel(R_MC.createdAt as string)} 출제`);
        expect(pText, `마감일(KST) ${pText}`).toMatch(new RegExp(`${esc(dateLabel(R_MC.expiredAt))}( \\d{2}:\\d{2})? 마감`));
        await expect(problem.locator('strong').filter({ hasText: '굵은 글' }), '본문은 보기 컴포넌트로(HTML)').toHaveCount(1);
        await expect(problem.getByText(BODY, { exact: false }).first()).toBeVisible();
        // 보기: 정답 [0,2], 내 선택 [0,1]
        const marks = [{ correct: true, mine: true }, { correct: false, mine: true }, { correct: true, mine: false }];
        for (let i = 0; i < CHOICES.length; i += 1) await expectMarks(lineOf(page, CHOICES[i]), `${i + 1}번 보기`, marks[i]);
        // 14 내 답변
        const mine = myAnswerSection(page);
        await expect(mine).toBeVisible();
        await expect(text(mine, INCORRECT), '결과 배지 오답').toHaveCount(1);
        const mText = await visualText(mine);
        expect(mText, '제출일(KST)').toContain(dateLabel(String(R_MC.myAnswer?.submittedAt)));
        expect(mText, '마감 후 풀이').toContain(LATE);
        await expect(mine.getByRole('button', { name: /수정|삭제|지우|고치|제출/ }), '고치기·지우기 없음').toHaveCount(0);
        // 15 해설
        await expect(text(page, SOLUTION_TITLE)).toHaveCount(1);
        await expect(main(page).getByText(EXPLAIN, { exact: false }).first()).toBeVisible();
        await expect(text(page, NOT_REVEALED)).toHaveCount(0);
        // 17 없는 것(응답에 있어도)
        const all = await main(page).evaluate((el) => (el as HTMLElement).innerText);
        for (const v of Object.values(LEAK)) expect(all, `응답의 ${v}를 그리지 않음`).not.toContain(v);
        for (const w of ['힌트', '멤버 답변', '댓글', '추천', '답변 작성', '출제자 ']) expect(all, `"${w}" 없음`).not.toContain(w);
        await expect(main(page).locator('textarea, [contenteditable="true"]'), '편집 칸 없음').toHaveCount(0);
        await expect(page.getByRole('dialog'), '모달 없음').toHaveCount(0);
    });

    test('공개 전에 나간 O/X: "제출 완료", 내 선택만 표시(정답 없음), "마감 후 해설이 공개돼요."', async ({ page }) => {
        await openReadOnly(page, R_OX_PRE.deepsId);
        await expect(roTitle(page, R_OX_PRE.title)).toBeVisible({ timeout: 15_000 });
        const mine = myAnswerSection(page);
        await expect(text(mine, SUBMITTED)).toHaveCount(1);
        for (const b of [CORRECT, INCORRECT, PENDING]) await expect(text(mine, b), `${b} 없음`).toHaveCount(0);
        await expectMarks(oxCellOf(page, 'O'), 'O(내 선택)', { correct: false, mine: true });
        await expectMarks(oxCellOf(page, 'X'), 'X', { correct: false, mine: false });
        expect(await toneOf(oxCellOf(page, 'O')), '고른 칸은 색이 다름').not.toBe(await toneOf(oxCellOf(page, 'X')));
        const wait = text(page, NOT_REVEALED);
        await expect(wait).toHaveCount(1);
        await expectContrast(wait, '"마감 후 해설이 공개돼요."');
        await expect(text(page, SOLUTION_TITLE)).toHaveCount(0);
        await expect(page.getByText(EXPLAIN)).toHaveCount(0);
    });

    test('코드: 원문 고정폭·채점 대기, 주관식: 편집기 보기(HTML)·정답 배지', async ({ page }) => {
        await openReadOnly(page, R_CODE.deepsId);
        await expect(roTitle(page, R_CODE.title)).toBeVisible({ timeout: 15_000 });
        let mine = myAnswerSection(page);
        await expect(text(mine, PENDING)).toHaveCount(1);
        const code = mine.getByText("const tag = '<div>';", { exact: false }).filter({ visible: true }).last();
        const look = await code.evaluate((el) => ({ text: (el as HTMLElement).innerText, font: getComputedStyle(el).fontFamily }));
        expect(look.text, '원문 그대로').toContain(CODE_SHOWN);
        expect(look.font, '고정폭').toMatch(/mono|courier|consolas|menlo/i);
        await expect(text(main(page), L_LEFT), '보관된 스터디도 나간 스터디').toHaveCount(1);

        await page.goto(readOnlyPath(R_SUBJ.deepsId));
        await expect(roTitle(page, R_SUBJ.title)).toBeVisible({ timeout: 15_000 });
        mine = myAnswerSection(page);
        await expect(text(mine, CORRECT)).toHaveCount(1);
        await expect(mine.locator('strong').filter({ hasText: '강조 답' }), '주관식 답은 HTML로').toHaveCount(1);
        await expect(page.getByText(GUIDE), '답한 사람에게 채점 가이드 없음').toHaveCount(0);
    });
});

test.describe('16. 읽기 전용 화면(내가 낸 문제)', () => {
    test('"내가 낸 문제" 배지, 출제자 안내, 정답·해설·채점 가이드, 내 답변 칸·제출 현황·채점 없음', async ({ page }) => {
        await openReadOnly(page, R_CREATED.deepsId);
        const title = roTitle(page, R_CREATED.title);
        await expect(title).toBeVisible({ timeout: 15_000 });
        await expect(text(main(page), MINE)).toHaveCount(1);
        await expect(text(page, NOTICE_CREATOR), '출제자 안내(질문 7 A)').toHaveCount(1);
        await expect(text(page, NOTICE)).toHaveCount(0);
        await expect(main(page).getByText(GUIDE, { exact: false }).first(), '채점 가이드').toBeVisible();
        await expect(main(page).getByText(EXPLAIN, { exact: false }).first(), '공개 전이어도 해설').toBeVisible();
        await expect(text(page, NOT_REVEALED)).toHaveCount(0);
        await expect(page.getByRole('heading', { name: MY_ANSWER_LABEL, exact: true }), '내 답변 칸 없음').toHaveCount(0);
        const all = await main(page).evaluate((el) => (el as HTMLElement).innerText);
        for (const w of ['제출 현황', '출제자 관리', '채점하기']) expect(all, `"${w}" 없음`).not.toContain(w);
        await expect(main(page).getByRole('button', { name: /채점|정답 처리|오답 처리|수정|삭제/ })).toHaveCount(0);

        await page.goto(readOnlyPath(R_CREATED_MC.deepsId));
        await expect(roTitle(page, R_CREATED_MC.title)).toBeVisible({ timeout: 15_000 });
        for (let i = 0; i < CHOICES.length; i += 1) await expectMarks(lineOf(page, CHOICES[i]), `출제자 ${i + 1}번 보기`, { correct: i === 1, mine: false });
        expect(await toneOf(lineOf(page, CHOICES[1])), '정답 줄은 색이 다름').not.toBe(await toneOf(lineOf(page, CHOICES[0])));
    });
});

// ═════════════════════════════════════════════════════════════
// 21~23. 폭·대비·구조
// ═════════════════════════════════════════════════════════════
async function expectNoOverflow(page: Page, width: number, what: string) {
    expect(await pageOverflow(page), `${what}: 문서 가로 스크롤 없음`).toBeLessThanOrEqual(0);
    const bad = await main(page).evaluate((root, width) => {
        const out: string[] = [];
        const inScroller = (e: Element) => {
            for (let p = e.parentElement; p && p !== root; p = p.parentElement) if (/auto|scroll/.test(getComputedStyle(p).overflowX)) return true;
            return false;
        };
        for (const e of Array.from(root.querySelectorAll('li, a, button, p, h1, h2, h3, time, span, pre, code, nav'))) {
            const r = e.getBoundingClientRect();
            if (r.width < 1 || r.height < 1 || inScroller(e)) continue;
            const st = getComputedStyle(e);
            if (/rect\(0/.test(st.clip) || /inset\(50%\)/.test(st.clipPath)) continue;
            if (r.left < -0.5 || r.right > width + 0.5) out.push(`${e.tagName} ${(e.textContent ?? '').trim().slice(0, 20)} ${Math.round(r.left)}~${Math.round(r.right)}`);
        }
        for (const li of Array.from(root.querySelectorAll('li'))) if (!inScroller(li) && li.scrollWidth > li.clientWidth + 1) out.push(`li 안 넘침 ${(li.textContent ?? '').trim().slice(0, 20)}`);
        return out;
    }, width);
    expect(bad, `${what}: 화면 밖·안 넘침`).toEqual([]);
}

test.describe('21. 폭 320px·1024px에서 넘침 없음, 좁은 폭에서 스터디 이름 말줄임·라벨은 온전', () => {
    for (const width of [320, 1024]) {
        test(`${width}px: 메뉴·탭·카드·더 보기, 빈 상태·실패 상자, 읽기 전용 화면`, async ({ page }) => {
            // A10은 시각이 없어 맨 뒤(둘째 쪽)로 가므로, 이 테스트에서만 시각을 줘 첫 쪽에 둔다
            const dated = BASE_A.map((i) => (i === A10 ? { ...i, at: ago(10 * HOUR) } : i));
            await openCards(page, { answered: [...dated, ...fillers(12)] }, { width });
            await expect(moreButton(page)).toBeVisible();
            await expectNoOverflow(page, width, `${width}px 카드`);
            // 긴 스터디 이름: 한 줄 말줄임, 라벨은 온전히 카드 안
            const card = cardOf(page, A10);
            const nameEl = text(card, LONG_STUDY);
            const lab = text(card, L_LEFT);
            const box = await rect(await cardBox(page, A10));
            const lr = await rect(lab);
            expect(lr.x + lr.width, '라벨이 카드 안').toBeLessThanOrEqual(box.x + box.width + 0.5);
            expect((await labelLook(lab)).clipped, '라벨 글 잘리지 않음').toBe(false);
            if (width === 320) await expectLineClamp(nameEl, '긴 스터디 이름', 1);
            const tabs = await Promise.all([TAB_A, TAB_C].map(async (n) => (await rect(tab(page, n))).y));
            expect(Math.abs(tabs[0] - tabs[1]), '탭 한 줄').toBeLessThanOrEqual(2);
            if (width === 320) {
                await clickUntilVisible(toggles(page).first(), menuLink(page, MENU));
                expect(await pageOverflow(page), '서랍 열어도 가로 넘침 없음').toBeLessThanOrEqual(0);
                const mb = await rect(menuLink(page, MENU));
                expect(mb.x + mb.width, '서랍 메뉴가 화면 안').toBeLessThanOrEqual(320.5);
                await page.keyboard.press('Escape');
            }
            await patchFakes({ errors: { [LIST_KEY]: { status: 500, body: {} } } });
            await pressOn(moreButton(page));
            await expect(page.getByRole('alert').filter({ hasText: MORE_FAILED })).toBeVisible({ timeout: 10_000 });
            await expectNoOverflow(page, width, `${width}px 더 보기 오류`);

            await open(page, { answered: [] }, { width });
            await expect(text(page, EMPTY_A)).toBeVisible({ timeout: 15_000 });
            await expectNoOverflow(page, width, `${width}px 빈 상태`);
            await open(page, { extra: { errors: { [LIST_KEY]: { status: 500, body: {} } } } }, { width });
            await expect(text(page, L_FAILED)).toBeVisible({ timeout: 15_000 });
            await expectNoOverflow(page, width, `${width}px 실패`);

            for (const d of [R_MC, R_CODE, R_CREATED]) {
                await openReadOnly(page, d.deepsId, { width });
                await expect(roTitle(page, d.title)).toBeVisible({ timeout: 15_000 });
                await expectNoOverflow(page, width, `${width}px 읽기 전용 ${d.title}`);
            }
        });
    }

    // 본문·해설에 붙여 넣은 참고 주소처럼 빈칸 없는 긴 글도 줄을 바꿔야 한다
    test('320px: 읽기 전용 화면의 본문·해설에 긴 주소가 있어도 넘치지 않는다', async ({ page }) => {
        const url = 'https://example.invalid/ko/docs/Web/JavaScript/Reference/Global_Objects/Promise/allSettled';
        const id = uuid(8705);
        for (const [what, html] of [['글', `<p>참고 ${url}</p>`], ['링크', `<p>참고 <a href="${url}">${url}</a></p>`]] as const) {
            for (const field of ['description', 'explanation'] as const) {
                await openReadOnly(page, id, { width: 320, extra: { learningDeeps: { [id]: { ...R_MC, deepsId: id, [field]: html } } } });
                await expect(roTitle(page, R_MC.title)).toBeVisible({ timeout: 15_000 });
                await expect(page.getByText(url).first()).toBeVisible();
                expect.soft(await pageOverflow(page), `${field} ${what}: 가로 넘침(px)`).toBeLessThanOrEqual(0);
            }
        }
    });
});

test.describe('22. 대비 4.5 이상: 스터디 이름·상태 라벨 넷·배지·메타·"내 답변"·미리보기, 중립 알약(결정 8)', () => {
    test('카드 글과 라벨, 홈 "종료됨"·상세 모달 "비공개"', async ({ page }) => {
        await openCards(page);
        await page.mouse.move(0, 0);
        const checks: [Locator, string][] = [
            [text(cardOf(page, A1), STUDY_TITLE), '카드 스터디 이름'],
            [text(cardOf(page, A1), L_ING), '라벨 진행 중'],
            [text(cardOf(page, A3), L_BEFORE), '라벨 시작 전'],
            [text(cardOf(page, A4), L_ENDED), '라벨 종료됨'],
            [text(cardOf(page, A2), L_LEFT), '라벨 나간 스터디'],
            [text(cardOf(page, A2), SUBMITTED), '제출 완료 배지'],
            [text(cardOf(page, A1), CORRECT), '정답 배지'],
            [text(cardOf(page, A3), INCORRECT), '오답 배지'],
            [text(cardOf(page, A4), PENDING), '채점 대기 배지'],
            [cardOf(page, A1).locator('time'), '메타 날짜'],
            [linkOf(page, A3).getByText(LATE, { exact: false }).last(), '메타 마감 후 풀이'],
            [text(cardOf(page, A1), MY_ANSWER_LABEL), '"내 답변" 이름'],
            [(await previewBox(page, A3)).getByText(/가짜 주관식/).last(), '미리보기 글'],
            [(await previewBox(page, A5)).getByText(/이미지 2장/).last(), '"이미지 N장"'],
        ];
        for (const [loc, name] of checks) await expectContrast(loc, name);
        await clickTab(page, TAB_C);
        await expect(cards(page)).toHaveCount(BASE_C.length, { timeout: 15_000 });
        await expectContrast(text(cardOf(page, C1), MINE), '"내가 낸 문제" 배지');

        // 결정 8: 홈 "종료됨"·"비공개"
        const ended = { id: 'study-ended-home', title: '가짜 홈 종료 스터디', status: 'ENDED', startDate: '2020-01-01', endDate: '2020-02-01', currentMemberCount: 2, maxMemberCount: 4, tags: ['old'], hasPassword: false };
        const secret = { ...ended, id: 'study-secret-home', title: '가짜 홈 비공개 스터디', status: 'IN_PROGRESS', endDate: '2099-12-31', hasPassword: true };
        await resetFakes({ ...fakes(), studies: [secret, ended], responses: { [`/studies/${secret.id}/preview`]: secret, [`/studies/${ended.id}/preview`]: ended } });
        await page.goto('/');
        const endedBadge = page.getByText('종료됨', { exact: true }).filter({ visible: true }).first();
        await expect(endedBadge).toBeVisible({ timeout: 15_000 });
        await expectContrast(endedBadge, '홈 "종료됨"(결정 8)');
        const dialog = page.getByRole('dialog').filter({ has: page.getByRole('heading', { name: secret.title }) });
        await clickUntilVisible(page.getByRole('heading', { level: 3, name: new RegExp(`^${esc(secret.title)}`) }), dialog);
        await expectContrast(dialog.getByText('비공개', { exact: true }), '상세 모달 "비공개"(결정 8)');
    });
});

test.describe('23. 목록 구조·버튼·키보드', () => {
    test('ul/li, 버튼은 type=button, Tab: 탭 둘 → 카드 링크 … → 더 보기, Enter로 탭·Space로 더 보기', async ({ page }) => {
        const items = [...BASE_A, ...fillers(11)];
        await openCards(page, { answered: items });
        await expect(list(page)).toHaveCount(1);
        expect(await list(page).evaluate((el) => el.tagName)).toBe('UL');
        const types = await main(page).evaluate((root) => Array.from(root.querySelectorAll('button')).map((b) => b.getAttribute('type')));
        expect(types.length).toBeGreaterThan(0);
        expect(types.every((t) => t === 'button'), `모든 버튼 type=button ${types}`).toBe(true);
        const order = ordered(items).slice(0, 20);
        const expected = ['tab:' + TAB_A, 'tab:' + TAB_C, ...order.map((i) => `link:${i.title}`), `button:${MORE}`];
        await tab(page, TAB_A).focus();
        const got: string[] = [];
        for (let i = 0; i < expected.length; i += 1) {
            got.push(
                await page.evaluate(([a, c]) => {
                    const el = document.activeElement as HTMLElement;
                    const label = (el.textContent ?? '').replace(/\s+/g, ' ').trim();
                    if (el.tagName === 'A' && (label === a || label === c)) return `tab:${label}`;
                    if (el.tagName === 'A') return `link:${(el.querySelector('h3')?.textContent ?? label).trim()}`;
                    return `${el.tagName === 'BUTTON' ? 'button' : el.tagName}:${label}`;
                }, [TAB_A, TAB_C]),
            );
            await page.keyboard.press('Tab');
        }
        expect(got, 'Tab 순서').toEqual(expected);
        await pressOn(moreButton(page), 'Space');
        await expect(cards(page)).toHaveCount(items.length, { timeout: 10_000 });
        await tab(page, TAB_C).focus();
        await page.keyboard.press('Enter');
        await expect.poll(() => tabQuery(page), { timeout: 15_000 }).toBe(TAB_C);
        await expect(cards(page)).toHaveCount(BASE_C.length, { timeout: 15_000 });
    });
});
