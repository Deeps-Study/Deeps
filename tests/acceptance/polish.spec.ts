// 이슈 #158 8단계: 미세 차이 정리 인수 테스트(구현 전에 목록·결정만 보고 씀)
//
// 근거: docs/stage8-polish.md(42건, 표의 "제안" 값이 목표값, M2는 "차이 아님"으로 빠짐),
// docs/decisions.md 2026-12-04 두 항목:
// - PM 질문 1~7 추천대로: 1) (대체됨, 아래) 2) 사이드바 240 유지 3) 본문 배경 canvas 유지
//   4) 대비용 작은 글자색 5곳(ST1·ST3·ST6·ST7·Q5) 지금대로 5) 헤더 프로필 원본 모양(상자·첫 글자 아바타,
//   굵은 닉네임, 좁은 폭은 아바타만) 6) Card hover는 누를 수 있는 Card만 7) 남은 slate-500 메타 글을 foreground-subtle로
// - 팀장: 새 토큰 hint-ink #78350F, primary-ink #064E3B, primary-deep #065F46, error-soft #FFE4E6, error-subtle #FFF1F2.
//   토큰 값 자체는 design-tokens.spec.ts 1·3·4절에서 본다(이 파일은 화면의 계산값).
// - PM(2026-12-04, 결정 1 대체): 글꼴 파일을 바꾸지 않고 굵기는 700 그대로. 저장소 Pretendard 파일의 굵기 축이 400~700이라
//   800·900은 700으로 그려진다. 그래서 C1은 [유지] 검사만 둔다.
// - 팀장(2026-12-04, L3): 헤더 닉네임은 640px 미만에서 숨기고 640px 이상에서 보인다(원본 sm).
// - 팀장(2026-12-04, PR #166 PM 화면 확인 "아바타가 너무 크다"): 헤더 프로필 상자 높이 40px(원본 48 대신), 아바타 28px
//   (공용 Avatar sm, 글자 10px). padding 6/10/6/6, 모서리 16px, 테두리 1px, hover는 그대로.
//
// 각 테스트 이름 앞의 [C1]·[L1] 등은 docs/stage8-polish.md 표의 번호다. [유지]는 바뀌면 안 되는 값(결정된 차이·PM 질문 4)이다.
//
// QA가 정한 해석(팀장 확인 필요):
// 1. 글꼴 굵기(C1, [유지])는 계산값이 아니라 실제로 그려진 굵기로 본다. 같은 글을 화면 위에 따로 그려 잉크 양
//    (어두운 픽셀 합)을 비교한다. 앱 글꼴에서 700은 400보다 2% 이상 굵고(굵은 글이 살아 있음), 900은 700과 같다(±2%,
//    PM 결정대로 700 그대로 = 글꼴 파일을 바꾸지 않음). OS마다 렌더가 달라 기준값 없이 같은 실행 안에서만 비교한다.
//    결정이 다시 바뀌어 굵기 범위가 넓은 파일을 넣으면 이 검사를 뒤집는다.
// 2. 글자색은 그 글이 든 글자 노드의 부모 요소 계산값(color)으로 본다. 제목 요소의 클래스는 보지 않는다(상속이든 직접이든 결과만).
// 3. C2 "AppShell 루트 글자색"은 헤더(banner)와 본문 h1을 함께 담는 가장 가까운 조상의 color로 본다(<main>이 없는 화면이 있음).
// 4. C3 대상은 표에 적힌 곳 중 테스트 데이터로 열 수 있는 곳이다. 원본에 색이 있는 h1(slate-950)·홈 카드 h3(slate-900)는 [유지]로 함께 본다.
// 5. 여백·간격(Q1·M1·L6)은 계산된 padding/margin이 아니라 화면 위치(boundingBox)의 차이로 본다(±0.5px).
//    Q1은 "출제자 {닉네임}" 줄을 담은 요소의 아래 끝과 본문 상자의 위 끝 사이다. 본문 상자는 본문 문단에서 위로 올라가
//    "출제자" 글을 담은 형제를 처음 만나는 요소다.
// 6. hover 값은 마우스를 올리고 transition이 끝난 뒤 읽는다(getAnimations().finished).
// 7. 상태 배지(C12)는 배지 글자에서 위로 올라가(자신 포함) 배경색이 있는 첫 요소다. 폭이 모두 같고(±0.5) 글자가 가운데(±1)인지 본다.
//    sm(640px) 이상만 본다(1440px). 좁은 폭의 배지 폭은 정하지 않는다.
// 8. 헤더 프로필(L1~L3)은 banner 안의 /mypage 링크다. 닉네임은 639px·360px에서 숨김, 640px·1280px에서 보임(팀장 확정 A).
//    좁은 폭에서 닉네임 글을 숨겨도 링크의 접근 가능한 이름에는 닉네임이 들어 있어야 한다(QA 추가 경계: 아바타 글자 한 자만 읽히면 안 됨).
// 9. 아바타(L2)는 링크 안에서 28px(±0.5) 정사각형이고 모서리 반지름이 폭의 절반 이상인 요소다. 이미지가 없으면 그 안에
//    닉네임 첫 글자(12px)가, 있으면 그 이미지가 있다. 대소문자 문제를 피하려고 한글 닉네임을 쓴다.
// 10. 그림자(ST2·M7)는 box-shadow 계산값으로 본다. Tailwind 4는 빈 ring 층을 앞에 붙이므로 "그 층을 포함한다"로 보고,
//     shadow-lg는 같은 실행에서 앱 Tailwind 설정으로 shadow-lg를 컴파일한 값과 같아야 한다(support/tailwind.ts).
// 11. Skeleton Card(C4)는 문제 상세를 4초 붙잡은 동안 banner 밖에 보이는 200×80 이상, 테두리·둥근 모서리가 있는 요소다.
//     그 그림자가 불러온 뒤의 Card("답변 작성" Card) 그림자와 같아야 한다.
// 12. 빈 상태(C5) 첫 줄은 16px·700이다. 스터디 목록 빈 상태 상자는 글에서 위로 올라가 처음 만나는 padding 있는 요소의 padding이 32px,
//     문제 화면 aside 빈 상태는 글자만 본다(p-6 유지).
// 13. 대비(Q4)는 해설 본문 글자색과, 그 글에서 위로 올라가 처음 만나는 불투명 배경색으로 계산한다(WCAG 2.x 공식).
// 14. ST5(설정 legend)는 designer 추천이 "그대로"이고 결정 기록이 없어 시험하지 않는다. L9·C7은 결정대로 "그대로"라 기존 테스트
//     (layout-nav 240px, design-tokens canvas)로 본다. 화면 확인으로 남기는 항목은 보고에 적는다.
import type { Locator, Page } from '@playwright/test';
import { test, expect } from './support/browser';
import { BROWSER_URL } from './support/env';
import { resetFakes, type FakeAnswer, type FakeState } from './support/fakes';
import { HOME_TITLE, PERIOD_HINT, cardHeading, clickUntilVisible, openCreateDialog } from './support/home';
import { editorScreens, editorState, prepare, settle } from './support/screens';
import {
    ONGOING,
    PAST,
    RANKING_MEMBERS,
    STUDY_TITLE,
    dialogWith,
    dialogs,
    member,
    openStudy,
    pageButton,
    quizRow,
    sectionOf,
    studyFakes,
    type FakeMember,
    type FakeQuiz,
    type StudyFakeOptions,
} from './support/study';
import { buildCss } from './support/tailwind';

// ─── 목표 색(rgb) ──────────────────────────────────────────────
const rgb = (hex: string) => {
    const n = parseInt(hex.slice(1), 16);
    return `rgb(${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255})`;
};
const BODY = rgb('#1E293B'); // foreground-body(slate-800)
const STRONG = rgb('#020617'); // foreground-strong(slate-950)
const FOREGROUND = rgb('#0F172A'); // foreground(slate-900)
const SUBTLE = rgb('#94A3B8'); // foreground-subtle(slate-400)
const MUTED = rgb('#64748B'); // foreground-muted(slate-500)
const PLACEHOLDER = rgb('#CBD5E1');
const PRIMARY_BORDER = rgb('#D1FAE5');
const PRIMARY_SOFT = rgb('#A7F3D0');
const PRIMARY_STRONG = rgb('#047857');
const INVERSE = rgb('#0F172A');
const ERROR = rgb('#E11D48');
const ERROR_SOFT = rgb('#FFE4E6');
const HINT_INK = rgb('#78350F');
const PRIMARY_INK = rgb('#064E3B');
const PRIMARY_DEEP = rgb('#065F46');
const BORDER = rgb('#E2E8F0');
const WHITE = 'rgb(255, 255, 255)';

// ─── 공용 도우미 ───────────────────────────────────────────────
const banner = (page: Page) => page.getByRole('banner').filter({ hasText: 'Deeps' }).first();
const text = (scope: Page | Locator, t: string) => scope.getByText(t, { exact: true }).filter({ visible: true });

/** 글이 든 글자 노드의 부모 요소 계산값(해석 2). 글이 여러 노드로 나뉘면 첫 조각의 부모. */
function textStyle(scope: Locator, wanted: string) {
    return scope.first().evaluate((root, wanted) => {
        const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
        const candidates: Text[] = [];
        for (let n = walker.nextNode(); n; n = walker.nextNode()) {
            if ((n.textContent ?? '').includes(wanted)) candidates.push(n as Text);
        }
        // 글 전체가 한 노드에 없으면 첫 글자가 든 노드
        if (candidates.length === 0) {
            const w2 = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
            for (let n = w2.nextNode(); n; n = w2.nextNode()) {
                if ((n.textContent ?? '').trim() && wanted.startsWith((n.textContent ?? '').trim().slice(0, 2))) {
                    candidates.push(n as Text);
                    break;
                }
            }
        }
        const visible = candidates.find((n) => {
            const r = n.parentElement!.getBoundingClientRect();
            return r.width > 0 && r.height > 0;
        });
        if (!visible) throw new Error(`글을 찾지 못함: ${wanted}`);
        const s = getComputedStyle(visible.parentElement!);
        return { color: s.color, fontWeight: s.fontWeight, fontSize: s.fontSize, lineHeight: s.lineHeight };
    }, wanted);
}
const colorOf = async (scope: Locator, wanted: string) => (await textStyle(scope, wanted)).color;

/** 계산된 색(rgb/rgba/oklab/color(srgb))을 sRGB 0~255와 알파로 바꾼다. */
function toSrgb(value: string): [number, number, number, number] {
    const num = (t: string, scale = 1) => (t.endsWith('%') ? (parseFloat(t) / 100) * scale : parseFloat(t));
    const rgbM = value.match(/^rgba?\(([^)]*)\)$/);
    if (rgbM) {
        const p = rgbM[1].split(/[\s,/]+/).filter(Boolean);
        return [num(p[0]), num(p[1]), num(p[2]), p[3] === undefined ? 1 : num(p[3], 1)];
    }
    const encode = (c: number) => {
        const v = c <= 0.0031308 ? 12.92 * c : 1.055 * Math.pow(c, 1 / 2.4) - 0.055;
        return Math.max(0, Math.min(1, v)) * 255;
    };
    const srgbM = value.match(/^color\(srgb ([^)]*)\)$/);
    if (srgbM) {
        const [body, alpha] = srgbM[1].split('/');
        const p = body.trim().split(/\s+/).map((t) => num(t));
        return [p[0] * 255, p[1] * 255, p[2] * 255, alpha === undefined ? 1 : num(alpha.trim())];
    }
    const okM = value.match(/^oklab\(([^)]*)\)$/);
    if (okM) {
        const [body, alpha] = okM[1].split('/');
        const [Lt, at, bt] = body.trim().split(/\s+/);
        const L = num(Lt);
        const a = num(at, 0.4);
        const b = num(bt, 0.4);
        const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3;
        const m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3;
        const s = (L - 0.0894841775 * a - 1.291485548 * b) ** 3;
        return [
            encode(4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s),
            encode(-1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s),
            encode(-0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s),
            alpha === undefined ? 1 : num(alpha.trim()),
        ];
    }
    throw new Error(`읽을 수 없는 색: ${value}`);
}
/** 표기와 관계없이 같은 색인지(채널 ±1, 알파 ±0.01) */
function sameColor(value: string, [r, g, b, a]: [number, number, number, number]) {
    const c = toSrgb(value);
    return Math.abs(c[0] - r) <= 1 && Math.abs(c[1] - g) <= 1 && Math.abs(c[2] - b) <= 1 && Math.abs(c[3] - a) <= 0.01;
}

async function box(locator: Locator) {
    const b = await locator.first().boundingBox();
    if (!b) throw new Error('요소 위치를 읽지 못함');
    return b;
}

/** 마우스를 올리고 transition이 끝난 뒤 계산값을 읽는다(해석 6). */
async function hoverStyle(page: Page, locator: Locator) {
    await locator.first().hover();
    await locator.first().evaluate((el) => Promise.all(el.getAnimations({ subtree: false }).map((a) => a.finished)));
    await page.waitForTimeout(50);
    return locator.first().evaluate((el) => {
        const s = getComputedStyle(el);
        return { borderColor: s.borderTopColor, backgroundColor: s.backgroundColor, boxShadow: s.boxShadow };
    });
}

async function waitHydrated(locator: Locator) {
    await expect
        .poll(() => locator.first().evaluate((el) => Object.keys(el).some((k) => k.startsWith('__react'))), {
            message: '하이드레이션',
            timeout: 20_000,
        })
        .toBe(true);
}

function luminance(value: string): number {
    const m = value.match(/^rgba?\(([\d.]+), ([\d.]+), ([\d.]+)/);
    if (!m) throw new Error(`rgb 색이 아님: ${value}`);
    const [r, g, b] = [m[1], m[2], m[3]].map((c) => {
        const s = Number(c) / 255;
        return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
    });
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}
const contrast = (a: string, b: string) => {
    const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
    return (hi + 0.05) / (lo + 0.05);
};

/** 글에서 위로 올라가 처음 만나는 불투명 배경색(해석 13) */
const backgroundBehind = (scope: Locator, wanted: string) =>
    scope
        .getByText(wanted)
        .first()
        .evaluate((el) => {
            for (let e: Element | null = el; e; e = e.parentElement) {
                const bg = getComputedStyle(e).backgroundColor;
                const a = bg.match(/rgba\([^)]*, ([\d.]+)\)$/);
                if (bg !== 'transparent' && (!a || Number(a[1]) === 1)) return bg;
            }
            return 'rgb(255, 255, 255)';
        });

// ─── 실제 렌더 굵기(해석 1) ────────────────────────────────────
/** 글을 화면 위 흰 상자에 따로 그리고, 그 요소 스크린샷의 어두운 픽셀 합(잉크 양)을 잰다. */
async function ink(page: Page, label: string, css: string, content: string): Promise<number> {
    const id = `qa-ink-${label.replace(/\W/g, '')}-${Math.random().toString(36).slice(2, 8)}`;
    await page.evaluate(
        async ({ id, css, content }) => {
            let host = document.getElementById('qa-ink-host');
            if (!host) {
                host = document.createElement('div');
                host.id = 'qa-ink-host';
                host.style.cssText = 'position:fixed;inset:0;background:#fff;z-index:2147483647;padding:8px;overflow:hidden';
                document.body.append(host);
            }
            const d = document.createElement('div');
            d.id = id;
            d.textContent = content;
            d.style.cssText = `${css};color:#000;white-space:nowrap;width:max-content;line-height:1.5;-webkit-font-smoothing:antialiased`;
            host.append(d);
            await document.fonts.ready;
        },
        { id, css, content },
    );
    const png = await page.locator(`#${id}`).screenshot();
    const sum = await page.evaluate(async (b64) => {
        const img = new Image();
        img.src = `data:image/png;base64,${b64}`;
        await img.decode();
        const c = document.createElement('canvas');
        c.width = img.width;
        c.height = img.height;
        const ctx = c.getContext('2d')!;
        ctx.drawImage(img, 0, 0);
        const d = ctx.getImageData(0, 0, c.width, c.height).data;
        let s = 0;
        for (let i = 0; i < d.length; i += 4) s += 255 - d[i];
        return s / 255;
    }, png.toString('base64'));
    await page.evaluate((id) => document.getElementById(id)?.remove(), id);
    return sum;
}
const clearInk = (page: Page) => page.evaluate(() => document.getElementById('qa-ink-host')?.remove());

// ─── 화면 여는 도우미 ──────────────────────────────────────────
async function signInCookie(page: Page) {
    await page.context().addCookies([{ name: 'refresh_token', value: 'refresh-e2e', url: BROWSER_URL }]);
}

async function openStudyWith(page: Page, options: StudyFakeOptions = {}, search = '', width = 1440) {
    await page.setViewportSize({ width, height: 900 });
    await resetFakes(studyFakes(options));
    await openStudy(page, search);
    await page.mouse.move(0, 0);
}

/** 홈(design-tokens와 같은 가짜 데이터, 브라우저 시계 고정) */
async function openHome(page: Page, width = 1280) {
    await page.setViewportSize({ width, height: 800 });
    await prepare(page);
    await page.goto('/auth/callback?code=code-existing');
    await expect(page).toHaveURL(new RegExp(`^${BROWSER_URL}/(home)?$`));
    await expect(page.getByRole('heading', { name: HOME_TITLE, level: 1 })).toBeVisible();
    await settle(page);
}

// 문제 화면(quiz-page.spec.ts와 같은 모양의 가짜 데이터)
const S = 'study-1';
const Q = 'deeps-1';
const QUIZ = `/study/${S}/quiz/${Q}`;
const SEC = 1000;
const MIN = 60 * SEC;
const HOUR = 60 * MIN;
const DAY = 24 * HOUR;
const KST = 9 * HOUR;
const kstDate = (ms = Date.now()) => new Date(ms + KST).toISOString().slice(0, 10);
const addDays = (iso: string, n: number) => new Date(Date.parse(`${iso}T00:00:00Z`) + n * DAY).toISOString().slice(0, 10);

const Q_TITLE = '가짜 문제: 이진 탐색을 설명하세요';
const Q_BODY = '가짜 문제 본문 첫 문단';
const Q_CODE = 'const fakeCode = 1;';
const Q_HINT = '가짜 힌트 글: 반씩 나눠 보세요';
const Q_SOLUTION = '가짜 공식 해설 글';
const CREATOR = '가짜출제자';
const ME = { id: 'user-1', nickname: 'tester' };
const WRITE_HEADING = '답변 작성';
const MY_HEADING = '내 답변';
const MEMBERS_HEADING = '멤버 답변';
const MEMBERS_SUB = '답변별 추천을 확인하세요.';
const MANAGE_HEADING = '출제자 관리';
const SUBMISSIONS_HEADING = '제출 현황';
const SOLUTION_TITLE = '공식 해설';
const OWN_HINT = '등록한 힌트';
const OWN_SOLUTION = '등록한 해설';
const ENDED_BOX = '풀이 기간 종료';
const HAS_ANSWERS = '한 명이라도 문제를 풀기 시작하면 문제를 수정할 수 없어요.';
const NO_MY_ANSWER = '제출한 답변이 없어요.';
const NO_SUBMISSIONS = '아직 제출한 사람이 없어요.';
const OTHER = '다른멤버가';
const OTHER_TEXT = '가짜 다른 답변 가의 내용';

function quiz({ mine = false, expiresIn = 2 * HOUR, hint = Q_HINT as string | null } = {}) {
    const expiredAt = Date.now() + expiresIn;
    return {
        id: Q,
        title: Q_TITLE,
        description: `<p>${Q_BODY}</p><pre><code>${Q_CODE}</code></pre>`,
        durationSeconds: 3 * 24 * 60 * 60,
        createdAt: new Date(expiredAt - 3 * DAY).toISOString(),
        expiredAt: new Date(expiredAt).toISOString(),
        hint,
        myAnswerStatus: 'NOT_SUBMITTED',
        isCreatedByMe: mine,
        hasAnswers: false,
        creator: { nickname: mine ? ME.nickname : CREATOR, profileImageUrl: '' },
        explanation: `<p>${Q_SOLUTION}</p>`,
    };
}
const expired = (o: { mine?: boolean; hint?: string | null } = {}) => quiz({ expiresIn: -HOUR, ...o });

const answerOf = (answerId: string, authorId: string, nickname: string, content: string, minutesAgo: number): FakeAnswer => ({
    answerId,
    authorId,
    author: { nickname, image: '' },
    content: `<p>${content}</p>`,
    likedBy: [],
    createdAt: new Date(Date.now() - minutesAgo * MIN).toISOString(),
});
const otherAnswer = () => answerOf('answer-a', 'user-3', OTHER, OTHER_TEXT, 10);
const myAnswer = () => answerOf('answer-mine', ME.id, ME.nickname, '가짜 내 답변 내용', 30);

function quizFakes(q = quiz(), answers: FakeAnswer[] = [], extra: Partial<FakeState> = {}): Partial<FakeState> {
    const today = kstDate();
    const detail = {
        id: S,
        title: '가짜 풀이 스터디',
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
    return {
        redis: { 'token:refresh-e2e': 'access-e2e' },
        accessTokens: ['access-e2e'],
        studies: [detail],
        user: { id: ME.id, nickname: ME.nickname, image: null, accounts: [{ provider: 'google', email: 'tester@example.com' }], attendance: [] },
        responses: {
            [`/studies/${S}`]: detail,
            [`/studies/${S}/preview`]: detail,
            [`/studies/${S}/members`]: [
                member({ id: ME.id, nickname: ME.nickname, isHost: false, likes: 3 }),
                member({ id: 'user-2', nickname: CREATOR, isHost: true, likes: 5 }),
                member({ id: 'user-3', nickname: OTHER, isHost: false, likes: 1 }),
            ],
            [`/studies/${S}/deeps`]: [],
            [`/studies/${S}/deeps/${q.id}`]: q,
        },
        answersBackend: true,
        answers: { [q.id]: answers },
        ...extra,
    };
}

const quizH1 = (page: Page) => page.getByRole('heading', { level: 1, name: Q_TITLE, exact: true });
const problemCard = (page: Page) =>
    quizH1(page).locator('xpath=ancestor::*[following-sibling::aside or preceding-sibling::aside][1]');
const quizAside = (page: Page) => problemCard(page).locator('xpath=(following-sibling::aside | preceding-sibling::aside)[1]');
const quizCard = (page: Page, heading: string) =>
    page
        .getByRole('heading', { name: heading, exact: true })
        .filter({ visible: true })
        .first()
        .locator(`xpath=ancestor::*[self::section or contains(concat(' ', normalize-space(@class), ' '), ' card ')][1]`);

async function openQuiz(page: Page, q = quiz(), answers: FakeAnswer[] = [], width = 1440) {
    await page.setViewportSize({ width, height: 900 });
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await resetFakes(quizFakes(q, answers));
    await signInCookie(page);
    await page.goto(QUIZ);
    await expect(quizH1(page)).toBeVisible();
    await page.mouse.move(0, 0);
}

// 마이페이지(mypage.spec.ts와 같은 모양)
const MY_EMAIL = 'tester@example.com';
const INFO_HEADING = '프로필 정보';
const ACCOUNT_HEADING = '계정 관리';
const ACCOUNT_DESC = '로그아웃하거나 계정을 삭제할 수 있어요.';
const GRASS_HEADING = '학습 잔디';
const GRASS_DESC = '최근 12주 동안의 활동 빈도예요.';
const WITHDRAW = '회원 탈퇴';
const WITHDRAW_TITLE = '정말 탈퇴하시겠어요?';

function activity() {
    const today = kstDate();
    return { days: Array.from({ length: 84 }, (_, i) => ({ date: addDays(today, i - 83), count: i % 4 })) };
}
const ACTIVITY_TOTAL = activity().days.reduce((s, d) => s + d.count, 0);

function myFakes(nickname = ME.nickname, image: string | null = null): Partial<FakeState> {
    return {
        redis: { 'token:refresh-e2e': 'access-e2e' },
        accessTokens: ['access-e2e'],
        studies: [],
        user: { id: ME.id, nickname, image, accounts: [{ provider: 'google', email: MY_EMAIL }], attendance: [] },
        responses: { '/users/me/activity': activity() },
        usersBackend: true,
        takenNicknames: [nickname],
    };
}

async function openMypage(page: Page, width = 1280) {
    await page.setViewportSize({ width, height: 900 });
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await resetFakes(myFakes());
    await signInCookie(page);
    await page.goto('/mypage');
    await expect(page.getByRole('heading', { level: 1, name: '마이페이지', exact: true })).toBeVisible();
    await expect(page.getByRole('img', { name: `최근 12주 활동 ${ACTIVITY_TOTAL}회`, exact: true })).toBeVisible({ timeout: 10_000 });
    await page.mouse.move(0, 0);
}

let cardSeq = 0;
/** 제목에서 위로 올라가 처음 만나는, 테두리와 둥근 모서리가 있는 요소(mypage.spec.ts 해석 1과 같음) */
async function borderedCardOf(page: Page, title: Locator): Promise<Locator> {
    const key = `qa-polish-card-${++cardSeq}`;
    await expect(title.first()).toBeVisible();
    await title.first().evaluate((el, key) => {
        for (let e = el.parentElement; e && e !== document.body; e = e.parentElement) {
            const s = getComputedStyle(e);
            if (parseFloat(s.borderTopWidth) > 0 && parseFloat(s.borderTopLeftRadius) > 0) {
                e.setAttribute('data-qa-polish-card', key);
                return;
            }
        }
        throw new Error('Card(테두리·둥근 모서리가 있는 조상)를 찾지 못함');
    }, key);
    return page.locator(`[data-qa-polish-card="${key}"]`);
}
const myHeading = (page: Page, name: string) => page.getByRole('heading', { name, exact: true }).filter({ visible: true });

test.use({ actionTimeout: 5_000 });

// ═════════════════════════════════════════════════════════════
// 공용
// ═════════════════════════════════════════════════════════════
test.describe('[C1][유지] 글꼴 굵기는 700 그대로(PM 2026-12-04, 글꼴 파일 바꾸지 않음)', () => {
    test('앱 글꼴로 그린 같은 글의 잉크: 700은 400보다 굵고, 900은 700과 같다', async ({ page }) => {
        await page.goto('/login');
        await expect(page.getByRole('button', { name: /Google/ })).toBeVisible();
        await page.evaluate(() => document.fonts.ready.then(() => undefined));
        const family = (await page.evaluate(() => getComputedStyle(document.body).fontFamily)).replace(/"/g, "'");
        const sample = '오늘도 깊이 공부해볼까요? Deeps 문제 출제하기';
        const w: Record<number, number> = {};
        for (const weight of [400, 700, 900]) w[weight] = await ink(page, `w${weight}`, `font-family:${family};font-size:32px;font-weight:${weight}`, sample);
        await clearInk(page);
        const report = JSON.stringify({ '700/400': w[700] / w[400], '900/700': w[900] / w[700] });
        expect(w[700] / w[400], `700이 400보다 굵다 ${report}`).toBeGreaterThanOrEqual(1.02);
        expect(Math.abs(w[900] / w[700] - 1), `900은 700과 같게 그려진다 ${report}`).toBeLessThanOrEqual(0.02);
    });
});

test.describe('[C2] AppShell 루트 글자색은 foreground-body(#1E293B)', () => {
    const rootColor = (page: Page) =>
        page.evaluate(() => {
            const header = document.querySelector('header, [role="banner"]');
            const main = document.querySelector('h1');
            if (!header || !main) throw new Error('banner·h1을 찾지 못함');
            let e: Element | null = header.parentElement;
            while (e && !e.contains(main)) e = e.parentElement;
            if (!e) throw new Error('공통 조상 없음');
            return getComputedStyle(e).color;
        });

    test('홈', async ({ page }) => {
        await openHome(page);
        expect(await rootColor(page)).toBe(BODY);
    });
    test('스터디 페이지', async ({ page }) => {
        await openStudyWith(page);
        expect(await rootColor(page)).toBe(BODY);
    });
    test('문제 화면', async ({ page }) => {
        await openQuiz(page);
        expect(await rootColor(page)).toBe(BODY);
    });
    test('마이페이지', async ({ page }) => {
        await openMypage(page);
        expect(await rootColor(page)).toBe(BODY);
    });
});

test.describe('[C3] 카드·모달 제목과 닉네임은 foreground-body, 원본에 색이 있는 h1·홈 제목은 [유지]', () => {
    test('스터디 페이지: 진행 중인 문제 h2·추천 랭킹 h3 = body, h1 = strong(유지)', async ({ page }) => {
        await openStudyWith(page, { memberList: RANKING_MEMBERS });
        const results = {
            '진행 중인 문제': await colorOf(page.getByRole('heading', { name: '진행 중인 문제', exact: true }), '진행 중인 문제'),
            '추천 랭킹': await colorOf(page.getByRole('heading', { name: '추천 랭킹', exact: true }), '추천 랭킹'),
        };
        expect(results).toEqual({ '진행 중인 문제': BODY, '추천 랭킹': BODY });
        expect(await colorOf(page.getByRole('heading', { level: 1, name: STUDY_TITLE }), STUDY_TITLE), 'h1 유지').toBe(STRONG);
    });

    test('스터디 페이지 문제 탭: 지난 문제 h2 = body', async ({ page }) => {
        await openStudyWith(page, {}, `?tab=${encodeURIComponent('문제')}`);
        expect(await colorOf(page.getByRole('heading', { name: '지난 문제', exact: true }), '지난 문제')).toBe(BODY);
    });

    test('규칙 모달 제목·나가기 모달 제목 = body', async ({ page }) => {
        await openStudyWith(page, { rule: '매주 한 문제 출제' });
        const rule = dialogWith(page, '매주 한 문제 출제').first();
        await expect(async () => {
            if (!(await rule.isVisible())) await pageButton(page, '규칙 보기').click({ timeout: 3_000 });
            await expect(rule).toBeVisible({ timeout: 3_000 });
        }).toPass({ timeout: 20_000 });
        const ruleTitle = rule.getByRole('heading').first();
        const ruleTitleText = (await ruleTitle.innerText()).trim();
        expect(await colorOf(ruleTitle, ruleTitleText), `규칙 모달 "${ruleTitleText}"`).toBe(BODY);
        await page.keyboard.press('Escape');
        await expect(dialogs(page).filter({ visible: true })).toHaveCount(0);

        const leave = dialogs(page)
            .filter({ has: page.getByRole('button', { name: '나가기', exact: true }) })
            .filter({ visible: true })
            .first();
        await expect(async () => {
            if (!(await leave.isVisible())) await pageButton(page, '나가기').click({ timeout: 3_000 });
            await expect(leave).toBeVisible({ timeout: 3_000 });
        }).toPass({ timeout: 20_000 });
        expect(await colorOf(leave, '정말 스터디를 나가시겠습니까?'), '나가기 모달').toBe(BODY);
    });

    test('설정 탭: 설정 h2·멤버 관리 h2·내보내기 모달 제목 = body', async ({ page }) => {
        const ME_HOST: FakeMember = { id: 'user-1', nickname: 'tester', isHost: true, likes: 17 };
        const SKY: FakeMember = { id: 'user-2', nickname: '하늘', isHost: false, likes: 27 };
        await openStudyWith(page, { isHost: true, memberList: [ME_HOST, SKY] }, `?tab=${encodeURIComponent('설정')}`);
        expect(await colorOf(page.getByRole('heading', { name: '설정', exact: true }), '설정'), '설정 h2').toBe(BODY);
        expect(await colorOf(page.getByRole('heading', { name: '멤버 관리', exact: true }), '멤버 관리'), '멤버 관리 h2').toBe(BODY);
        const kick = page.getByRole('button', { name: '하늘 내보내기', exact: true });
        await waitHydrated(kick);
        const dialog = dialogWith(page, '멤버를 내보낼까요?').first();
        await clickUntilVisible(kick, dialog);
        expect(await colorOf(dialog, '멤버를 내보낼까요?'), '내보내기 모달').toBe(BODY);
    });

    test('문제 화면(풀이자 마감 전): 답변 작성 h2 = body, h1 = strong(유지)', async ({ page }) => {
        await openQuiz(page);
        expect(await colorOf(page.getByRole('heading', { name: WRITE_HEADING, exact: true }), WRITE_HEADING)).toBe(BODY);
        expect(await colorOf(quizH1(page), Q_TITLE), 'h1 유지').toBe(STRONG);
    });

    test('문제 화면(풀이자 마감 후): 내 답변 h2·멤버 답변 h2·멤버 답변 닉네임 = body', async ({ page }) => {
        await openQuiz(page, expired(), [myAnswer(), otherAnswer()]);
        const mine = quizAside(page).getByRole('heading', { name: MY_HEADING, exact: true });
        expect(await colorOf(mine, MY_HEADING), '내 답변').toBe(BODY);
        expect(await colorOf(page.getByRole('heading', { name: MEMBERS_HEADING, exact: true }), MEMBERS_HEADING), '멤버 답변').toBe(BODY);
        const members = quizCard(page, MEMBERS_HEADING);
        await expect(members.getByText(OTHER_TEXT)).toBeVisible();
        expect(await colorOf(members, OTHER), '멤버 답변 닉네임').toBe(BODY);
    });

    test('문제 화면(출제자 마감 전): 출제자 관리 h2·제출 현황 h3·제출 현황 닉네임 = body', async ({ page }) => {
        await openQuiz(page, quiz({ mine: true }), [otherAnswer()]);
        expect(await colorOf(page.getByRole('heading', { name: MANAGE_HEADING, exact: true }), MANAGE_HEADING), '출제자 관리').toBe(BODY);
        expect(
            await colorOf(page.getByRole('heading', { name: SUBMISSIONS_HEADING, exact: true }), SUBMISSIONS_HEADING),
            '제출 현황',
        ).toBe(BODY);
        expect(await colorOf(quizCard(page, SUBMISSIONS_HEADING), OTHER), '제출 현황 닉네임').toBe(BODY);
    });

    test('마이페이지: 닉네임 h2·프로필 정보 h2·닉네임 값·학습 잔디 h3·계정 관리 h3·탈퇴 모달 제목 = body, h1 = strong(유지)', async ({ page }) => {
        await openMypage(page);
        const info = await borderedCardOf(page, myHeading(page, INFO_HEADING));
        const results = {
            '닉네임 h2': await colorOf(page.getByRole('heading', { level: 2, name: ME.nickname, exact: true }), ME.nickname),
            '프로필 정보 h2': await colorOf(myHeading(page, INFO_HEADING), INFO_HEADING),
            '닉네임 값': await colorOf(text(info, ME.nickname), ME.nickname),
            '학습 잔디 h3': await colorOf(myHeading(page, GRASS_HEADING), GRASS_HEADING),
            '계정 관리 h3': await colorOf(myHeading(page, ACCOUNT_HEADING), ACCOUNT_HEADING),
        };
        expect(results).toEqual({ '닉네임 h2': BODY, '프로필 정보 h2': BODY, '닉네임 값': BODY, '학습 잔디 h3': BODY, '계정 관리 h3': BODY });
        expect(await colorOf(page.getByRole('heading', { level: 1, name: '마이페이지' }), '마이페이지'), 'h1 유지').toBe(STRONG);
        const withdraw = page.getByRole('button', { name: WITHDRAW, exact: true }).filter({ visible: true });
        await waitHydrated(withdraw);
        const dialog = page.getByRole('dialog', { name: WITHDRAW_TITLE, exact: true });
        await clickUntilVisible(withdraw, dialog);
        expect(await colorOf(dialog, WITHDRAW_TITLE), '탈퇴 모달').toBe(BODY);
    });

    test('[유지] 홈: h1 = strong, 카드 h3 = foreground(slate-900)', async ({ page }) => {
        await openHome(page);
        expect(await colorOf(page.getByRole('heading', { name: HOME_TITLE, level: 1 }), HOME_TITLE)).toBe(STRONG);
        expect(await colorOf(cardHeading(page, '가짜 알고리즘 스터디'), '가짜 알고리즘 스터디')).toBe(FOREGROUND);
    });
});

test.describe('[C4] Skeleton Card는 Card와 같은 그림자, 누를 수 없는 Card는 hover에 바뀌지 않는다(PM 질문 6)', () => {
    test('문제 화면 Skeleton의 Card(2개 이상) 그림자 = 불러온 뒤 Card 그림자', async ({ page }) => {
        await page.setViewportSize({ width: 1440, height: 900 });
        await resetFakes(quizFakes(quiz(), [], { delays: { [`GET /studies/${S}/deeps/${Q}`]: 4_000 } }));
        await signInCookie(page);
        await page.goto(QUIZ, { waitUntil: 'commit' });
        await expect(page.locator('[aria-busy="true"]').filter({ visible: true }).first()).toBeVisible({ timeout: 3_500 });
        const skeleton = await page.evaluate(() => {
            const out: { w: number; h: number; shadow: string }[] = [];
            for (const el of document.body.querySelectorAll('*')) {
                if (el.closest('header, [role="banner"], nav')) continue;
                const r = el.getBoundingClientRect();
                const s = getComputedStyle(el);
                if (r.width < 200 || r.height < 80) continue;
                if (!(parseFloat(s.borderTopWidth) > 0 && parseFloat(s.borderTopLeftRadius) > 0)) continue;
                out.push({ w: Math.round(r.width), h: Math.round(r.height), shadow: s.boxShadow });
            }
            return out;
        });
        await expect(quizH1(page)).toBeVisible({ timeout: 15_000 });
        const cardShadow = await quizCard(page, WRITE_HEADING).evaluate((el) => getComputedStyle(el).boxShadow);
        expect(cardShadow, '불러온 Card에 그림자가 있다').not.toBe('none');
        expect(skeleton.length, `Skeleton Card 수: ${JSON.stringify(skeleton)}`).toBeGreaterThanOrEqual(2);
        expect(skeleton.filter((c) => c.shadow !== cardShadow), `Card와 그림자가 다른 Skeleton Card (Card: ${cardShadow})`).toEqual([]);
    });

    test('[유지] 누를 수 없는 Card(진행 중인 문제)는 마우스를 올려도 테두리색이 그대로', async ({ page }) => {
        await openStudyWith(page);
        const card = await borderedCardOf(page, page.getByRole('heading', { name: '진행 중인 문제', exact: true }));
        const before = await card.evaluate((el) => getComputedStyle(el).borderTopColor);
        await page.getByRole('heading', { name: '진행 중인 문제', exact: true }).hover();
        await card.evaluate((el) => Promise.all(el.getAnimations().map((a) => a.finished)));
        expect(await card.evaluate((el) => getComputedStyle(el).borderTopColor)).toBe(before);
    });
});

test.describe('[C5] 빈 상태 첫 줄은 16px 굵게(700)', () => {
    test('스터디 진행 중인 문제 없음: 16px·700·muted, 상자 padding 32px', async ({ page }) => {
        await openStudyWith(page, { quizzes: [PAST.one] });
        const empty = text(page, '진행 중인 문제가 없어요.');
        await expect(empty).toBeVisible();
        const s = await textStyle(empty, '진행 중인 문제가 없어요.');
        expect({ fontSize: s.fontSize, fontWeight: s.fontWeight, color: s.color }).toEqual({ fontSize: '16px', fontWeight: '700', color: MUTED });
        const padding = await empty.evaluate((el) => {
            for (let e: Element | null = el; e; e = e.parentElement) {
                const s = getComputedStyle(e);
                if (parseFloat(s.paddingTop) > 0) return [s.paddingTop, s.paddingRight, s.paddingBottom, s.paddingLeft];
            }
            return null;
        });
        expect(padding, '빈 상태 상자 padding').toEqual(['32px', '32px', '32px', '32px']);
    });

    test('문제 화면 aside 빈 상태("제출한 답변이 없어요.", "아직 제출한 사람이 없어요."): 16px·700', async ({ page }) => {
        await openQuiz(page, expired(), [otherAnswer()]);
        const a = await textStyle(text(quizAside(page), NO_MY_ANSWER), NO_MY_ANSWER);
        expect({ fontSize: a.fontSize, fontWeight: a.fontWeight }, NO_MY_ANSWER).toEqual({ fontSize: '16px', fontWeight: '700' });
        await openQuiz(page, quiz({ mine: true }), []);
        const b = await textStyle(text(page, NO_SUBMISSIONS), NO_SUBMISSIONS);
        expect({ fontSize: b.fontSize, fontWeight: b.fontWeight }, NO_SUBMISSIONS).toEqual({ fontSize: '16px', fontWeight: '700' });
    });
});

test.describe('[C8][C9][C11] 편집기 placeholder·본문 글자색·코드 블록', () => {
    async function openCreate(page: Page) {
        await page.setViewportSize({ width: 1280, height: 900 });
        await prepare(page, editorState);
        await editorScreens[0].open(page);
        await settle(page);
    }

    test('[C8] 빈 편집기 placeholder 색 = #CBD5E1', async ({ page }) => {
        await openCreate(page);
        const colors = await page.locator('[contenteditable="true"]').evaluateAll((roots) =>
            roots.flatMap((root) =>
                [root, ...root.querySelectorAll('*')]
                    .map((el) => getComputedStyle(el, '::before'))
                    .filter((s) => s.content && s.content !== 'none' && s.content !== 'normal')
                    .map((s) => s.color),
            ),
        );
        expect(colors.length, '편집기 placeholder(::before)가 있다').toBeGreaterThan(0);
        expect([...new Set(colors)]).toEqual([PLACEHOLDER]);
    });

    test('[C9] 편집기 본문 글자색 = #1E293B(Write·Preview)', async ({ page }) => {
        await openCreate(page);
        const editor = page.locator('[contenteditable="true"]').first();
        await editor.click();
        await page.keyboard.type('가짜 편집기 본문 글');
        expect(await colorOf(editor, '가짜 편집기 본문 글'), 'Write').toBe(BODY);
        const preview = page.getByRole('button', { name: 'Preview' }).first();
        await preview.click();
        const shown = page.getByText('가짜 편집기 본문 글').filter({ visible: true }).first();
        await expect(shown).toBeVisible();
        expect(await colorOf(shown, '가짜 편집기 본문 글'), 'Preview').toBe(BODY);
    });

    test('[C11] 편집기 코드 블록: 바탕 inverse(#0F172A), 글자 primary-border(#D1FAE5)', async ({ page }) => {
        await openCreate(page);
        const editor = page.locator('[contenteditable="true"]').first();
        await editor.click();
        await page.keyboard.type('``` ');
        await page.keyboard.type('qa code line');
        const pre = editor.locator('pre').first();
        await expect(pre).toBeVisible();
        const look = await pre.evaluate((el) => ({ bg: getComputedStyle(el).backgroundColor, color: getComputedStyle(el).color }));
        expect(look).toEqual({ bg: INVERSE, color: PRIMARY_BORDER });
    });
});

test.describe('[C10] 문제 본문 코드 블록(보기)', () => {
    test('모서리 16px, 12px/24px, 글자 #D1FAE5, 위 여백 20px, 바탕 inverse', async ({ page }) => {
        await openQuiz(page);
        const pre = problemCard(page).locator('pre').filter({ hasText: Q_CODE }).first();
        await expect(pre).toBeVisible();
        const look = await pre.evaluate((el) => {
            const s = getComputedStyle(el);
            return {
                radius: s.borderTopLeftRadius,
                fontSize: s.fontSize,
                lineHeight: s.lineHeight,
                color: s.color,
                marginTop: s.marginTop,
                bg: s.backgroundColor,
            };
        });
        expect(look).toEqual({ radius: '16px', fontSize: '12px', lineHeight: '24px', color: PRIMARY_BORDER, marginTop: '20px', bg: INVERSE });
    });
});

test.describe('[C12] 문제 행 상태 배지는 폭이 모두 같고 글자가 가운데(1440px)', () => {
    /** 해석 7: 배지 글자에서 위로(자신 포함) 배경색이 있는 첫 요소 */
    async function badgeBoxes(section: Locator, cases: [FakeQuiz, string][]) {
        const out: { label: string; width: number; offset: number }[] = [];
        for (const [q, label] of cases) {
            const row = quizRow(section, q);
            const badge = row.getByText(label, { exact: true }).first();
            const m = await badge.evaluate((el, label) => {
                let e: Element | null = el;
                while (e) {
                    const bg = getComputedStyle(e).backgroundColor;
                    if (bg !== 'transparent' && bg !== 'rgba(0, 0, 0, 0)') break;
                    e = e.parentElement;
                }
                if (!e) throw new Error('배지 배경을 찾지 못함');
                const b = e.getBoundingClientRect();
                const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
                let t: Node | null = walker.nextNode();
                while (t && !(t.textContent ?? '').includes(label)) t = walker.nextNode();
                const range = document.createRange();
                range.selectNodeContents(t ?? el);
                const r = range.getBoundingClientRect();
                return { width: b.width, offset: r.x + r.width / 2 - (b.x + b.width / 2) };
            }, label);
            out.push({ label, ...m });
        }
        return out;
    }

    function expectSame(list: { label: string; width: number; offset: number }[]) {
        const widths = list.map((b) => b.width);
        expect(Math.max(...widths) - Math.min(...widths), `배지 폭이 같다: ${JSON.stringify(list)}`).toBeLessThanOrEqual(0.5);
        expect(list.filter((b) => Math.abs(b.offset) > 1), `글자가 가운데: ${JSON.stringify(list)}`).toEqual([]);
    }

    test('개요 진행 중인 문제: 미제출·제출 완료·내가 낸 문제', async ({ page }) => {
        await openStudyWith(page);
        const section = sectionOf(page, '진행 중인 문제', ONGOING.a.title);
        expectSame(
            await badgeBoxes(section, [
                [ONGOING.a, '미제출'],
                [ONGOING.c, '제출 완료'],
                [ONGOING.d, '내가 낸 문제'],
            ]),
        );
    });

    test('문제 탭 지난 문제: 제출함·미풀이·내가 낸 문제', async ({ page }) => {
        await openStudyWith(page, {}, `?tab=${encodeURIComponent('문제')}`);
        const section = sectionOf(page, '지난 문제', PAST.one.title);
        expectSame(
            await badgeBoxes(section, [
                [PAST.one, '제출함'],
                [PAST.two, '미풀이'],
                [PAST.three, '내가 낸 문제'],
            ]),
        );
    });
});

// ═════════════════════════════════════════════════════════════
// 헤더·사이드바
// ═════════════════════════════════════════════════════════════
const NICK = '큐에이닉';
const PROFILE_IMAGE = 'https://lh3.googleusercontent.com/a/qa-fake-profile';
/**
 * 가짜 프로필 이미지(64×64 PNG). 1×1이면 안 된다: 헤더 아바타는 sizes 28px라 브라우저가 32w 파일을 고르고
 * 고유 크기를 1×28/32로 계산해 naturalWidth가 0이 된다(실제 이미지는 최적화 서버가 32px로 주므로 28이 됨, #158 8단계 확인).
 */
const PNG = Buffer.from(
    'iVBORw0KGgoAAAANSUhEUgAAAEAAAABACAIAAAAlC+aJAAAAeklEQVR4nO3PUQkAIBTAwBfKJpY0piH8OITBAtxmnf11wwUNaEEDWtCAFjSgBQ1oQQNa0IAWNKAFDWhBA1rQgBY0oAUNaEEDWtCAFjSgBQ1oQQNa0IAWNKAFDWhBA1rQgBY0oAUNaEEDWtCAFjSgBQ1oQQNa0IAWPHYBBrnxD48u11wAAAAASUVORK5CYII=',
    'base64',
);

async function openShell(page: Page, width: number, image: string | null = null) {
    const user = { id: 'user-1', nickname: NICK, image, accounts: [{ provider: 'google', email: MY_EMAIL }], attendance: [] };
    await openStudyWith(page, { extra: { user } }, '', width);
    await page.evaluate(() => document.fonts.ready.then(() => undefined));
}
const profileLink = (page: Page) => banner(page).locator('a[href="/mypage"]').filter({ visible: true });

/** 헤더 아바타 크기와 글자 크기(팀장 2026-12-04: 공용 Avatar sm) */
const AVATAR = 28;
const AVATAR_FONT = '10px';
/** 해석 9: 링크 안 28px 원(팀장 2026-12-04, Avatar sm) */
const avatarIn = (link: Locator) =>
    link.first().evaluate((root, size) => {
        for (const el of root.querySelectorAll('*')) {
            const r = el.getBoundingClientRect();
            const s = getComputedStyle(el);
            const radius = parseFloat(s.borderTopLeftRadius);
            const round = s.borderTopLeftRadius.endsWith('%') ? radius >= 50 : radius >= size / 2 - 0.5;
            if (Math.abs(r.width - size) <= 0.5 && Math.abs(r.height - size) <= 0.5 && round) {
                const img = el.tagName === 'IMG' ? (el as HTMLImageElement) : el.querySelector('img');
                return {
                    text: (el as HTMLElement).innerText.trim(),
                    fontSize: s.fontSize,
                    img: img ? { src: img.currentSrc, loaded: img.complete && img.naturalWidth > 0 } : null,
                };
            }
        }
        return null;
    }, AVATAR);

test.describe('[L1~L3] 헤더 프로필: 40px 상자, 28px 첫 글자 아바타, 굵은 닉네임, 좁은 폭은 아바타만(PM 질문 5)', () => {
    test('[L1] 1280px: 높이 40, 모서리 16, 테두리 1px border, 흰 바탕, padding 6/10/6/6', async ({ page }) => {
        await openShell(page, 1280);
        const link = profileLink(page);
        await expect(link).toHaveCount(1);
        const look = await link.evaluate((el) => {
            const s = getComputedStyle(el);
            return {
                height: Math.round(el.getBoundingClientRect().height * 2) / 2,
                radius: s.borderTopLeftRadius,
                borderWidth: [s.borderTopWidth, s.borderRightWidth, s.borderBottomWidth, s.borderLeftWidth].join(' '),
                borderColor: s.borderTopColor,
                bg: s.backgroundColor,
                padding: [s.paddingTop, s.paddingRight, s.paddingBottom, s.paddingLeft].join(' '),
            };
        });
        expect(look).toEqual({ height: 40, radius: '16px', borderWidth: '1px 1px 1px 1px', borderColor: BORDER, bg: WHITE, padding: '6px 10px 6px 6px' });
    });

    test('[L1] hover: 테두리 primary-soft(#A7F3D0)와 그림자', async ({ page }) => {
        await openShell(page, 1280);
        const look = await hoverStyle(page, profileLink(page));
        expect(look.borderColor, '테두리').toBe(PRIMARY_SOFT);
        expect(look.boxShadow, '그림자').not.toBe('none');
        expect(look.boxShadow, '그림자(색 있는 층)').toMatch(/rgba\(0, 0, 0, 0\.0[5-9]|rgba\(0, 0, 0, 0\.1/);
    });

    test('[L2] 이미지가 없으면 28px 원 안에 닉네임 첫 글자(10px, Avatar sm)', async ({ page }) => {
        await openShell(page, 1280);
        const avatar = await avatarIn(profileLink(page));
        expect(avatar, '28px 원').not.toBeNull();
        expect(avatar!.img, '이미지 없음').toBeNull();
        expect({ text: avatar!.text, fontSize: avatar!.fontSize }).toEqual({ text: NICK[0], fontSize: AVATAR_FONT });
    });

    test('[L2] 이미지가 있으면 28px 원 안에 그 이미지', async ({ page }) => {
        await page.route(
            (url) => url.href.includes('qa-fake-profile'),
            (route) => route.fulfill({ status: 200, contentType: 'image/png', body: PNG }),
        );
        await openShell(page, 1280, PROFILE_IMAGE);
        await expect.poll(async () => (await avatarIn(profileLink(page)))?.img?.loaded ?? false, { message: '이미지를 읽음' }).toBe(true);
        expect((await avatarIn(profileLink(page)))!.img!.src).toContain('qa-fake-profile');
    });

    test('[L3] 1280px: 닉네임이 보이고 굵기 700', async ({ page }) => {
        await openShell(page, 1280);
        const nick = text(profileLink(page), NICK);
        await expect(nick).toBeVisible();
        expect((await textStyle(nick, NICK)).fontWeight).toBe('700');
    });

    /** 링크 안 닉네임 글자가 실제로 그려지는지(크기·visibility·opacity) */
    const nicknameShown = (link: Locator) =>
        link.first().evaluate((root, nick) => {
            const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
            for (let n = walker.nextNode(); n; n = walker.nextNode()) {
                if (!(n.textContent ?? '').includes(nick)) continue;
                const range = document.createRange();
                range.selectNodeContents(n);
                const r = range.getBoundingClientRect();
                let visible = r.width >= 1 && r.height >= 1;
                for (let e: Element | null = n.parentElement; e && visible; e = e.parentElement) {
                    const s = getComputedStyle(e);
                    if (s.visibility === 'hidden' || Number(s.opacity) === 0) visible = false;
                }
                if (visible) return true;
            }
            return false;
        }, NICK);

    for (const width of [360, 639]) {
        test(`[L3] ${width}px: 닉네임 글은 보이지 않고 아바타만, 링크 이름에는 닉네임`, async ({ page }) => {
            await openShell(page, width);
            const link = profileLink(page);
            await expect(link).toHaveCount(1);
            expect(await nicknameShown(link), '닉네임 글이 그려지지 않는다').toBe(false);
            expect(await avatarIn(link), '아바타는 보인다').not.toBeNull();
            await expect(link, '링크 이름에 닉네임(QA 추가 경계)').toHaveAccessibleName(new RegExp(NICK));
        });
    }

    test('[L3] 640px: 닉네임 글과 아바타가 함께 보인다', async ({ page }) => {
        await openShell(page, 640);
        const link = profileLink(page);
        await expect(link).toHaveCount(1);
        expect(await nicknameShown(link), '닉네임 글이 그려진다').toBe(true);
        expect(await avatarIn(link), '아바타는 보인다').not.toBeNull();
    });
});

test.describe('[L4~L6] 헤더 선·배경·좌우 여백', () => {
    test('[L4][L5] 아래 선 border/80, 바탕 surface/90 + backdrop blur 24px', async ({ page }) => {
        await openShell(page, 1280);
        const look = await banner(page).evaluate((el) => {
            const s = getComputedStyle(el);
            return { line: s.borderBottomColor, lineWidth: s.borderBottomWidth, bg: s.backgroundColor, blur: s.backdropFilter };
        });
        // 토큰 투명도(border-border/80 등)는 Tailwind 4에서 color-mix가 되어 계산값이 oklab(...)으로 나온다(팀장 결정 2026-12-04 B).
        // 표기와 관계없이 sRGB로 바꿔 같은 색인지 본다(채널 ±1, 알파 ±0.01).
        expect(sameColor(look.line, [226, 232, 240, 0.8]), `아래 선 ${look.line}`).toBe(true);
        expect(sameColor(look.bg, [255, 255, 255, 0.9]), `바탕 ${look.bg}`).toBe(true);
        expect({ lineWidth: look.lineWidth, blur: look.blur }).toEqual({ lineWidth: '1px', blur: 'blur(24px)' });
    });

    for (const [width, gap] of [
        [360, 16],
        [767, 16],
        [768, 28],
        [1280, 28],
    ] as const) {
        test(`[L6] ${width}px: 헤더 오른쪽 끝과 프로필 링크 사이 ${gap}px`, async ({ page }) => {
            await openShell(page, width);
            const b = await box(banner(page));
            const l = await box(profileLink(page));
            expect(Math.abs(b.x + b.width - (l.x + l.width) - gap), `실제 ${b.x + b.width - (l.x + l.width)}`).toBeLessThanOrEqual(0.5);
        });
    }
});

test.describe('[L7][L8] 메뉴 항목·사이드바 버튼 모서리', () => {
    test('[L7] 펼친 메뉴 "홈": 모서리 12px, 굵기 700', async ({ page }) => {
        await openShell(page, 1280);
        const home = page.getByRole('navigation').getByRole('link', { name: '홈', exact: true }).filter({ visible: true }).first();
        await expect(home).toBeVisible();
        const radius = await home.evaluate((el) => getComputedStyle(el).borderTopLeftRadius);
        const weight = (await textStyle(home, '홈')).fontWeight;
        expect({ radius, weight }).toEqual({ radius: '12px', weight: '700' });
    });

    test('[L8] 1280px 접기 버튼 모서리 12px', async ({ page }) => {
        await openShell(page, 1280);
        const toggle = page.locator('button[aria-expanded]').filter({ visible: true });
        await expect(toggle).toHaveCount(1);
        expect(await toggle.evaluate((el) => getComputedStyle(el).borderTopLeftRadius)).toBe('12px');
    });

    test('[L8] 360px 메뉴 버튼·서랍 닫기 버튼 모서리 12px', async ({ page }) => {
        await openShell(page, 360);
        const menu = page.locator('button[aria-expanded]').filter({ visible: true }).first();
        await expect(menu).toBeVisible();
        const menuRadius = await menu.evaluate((el) => getComputedStyle(el).borderTopLeftRadius);
        await waitHydrated(menu);
        const drawer = page.getByRole('dialog').filter({ visible: true });
        await clickUntilVisible(menu, drawer);
        const close = drawer.getByRole('button', { name: /닫기/ }).first();
        await expect(close).toBeVisible();
        const closeRadius = await close.evaluate((el) => getComputedStyle(el).borderTopLeftRadius);
        expect({ menuRadius, closeRadius }).toEqual({ menuRadius: '12px', closeRadius: '12px' });
    });
});

// ═════════════════════════════════════════════════════════════
// 홈·스터디·설정
// ═════════════════════════════════════════════════════════════
test('[H1] 만들기 모달 기간 도움말 굵기 400', async ({ page }) => {
    await openHome(page);
    const dialog = await openCreateDialog(page);
    const hint = text(dialog, PERIOD_HINT);
    await expect(hint).toBeVisible();
    expect((await textStyle(hint, PERIOD_HINT)).fontWeight).toBe('400');
});

test.describe('[ST] 스터디 페이지·설정 탭', () => {
    test('[ST2] 배너 "문제 출제하기" 그림자 0 5px 7px rgba(16,185,129,.2)', async ({ page }) => {
        await openStudyWith(page);
        const create = page
            .getByRole('link', { name: '문제 출제하기', exact: true })
            .or(page.getByRole('button', { name: '문제 출제하기', exact: true }))
            .filter({ visible: true })
            .first();
        await expect(create).toBeVisible();
        const shadow = await create.evaluate((el) => getComputedStyle(el).boxShadow);
        expect(shadow).toContain('rgba(16, 185, 129, 0.2) 0px 5px 7px 0px');
        expect(shadow).not.toContain('14px');
    });

    test('[ST1][유지] 배너 제목은 foreground-strong', async ({ page }) => {
        await openStudyWith(page);
        const title = text(page, '아직 제출하지 않은 문제가 2개 있어요');
        expect(await colorOf(title, '아직 제출하지 않은 문제가 2개 있어요')).toBe(STRONG);
    });

    test('[ST4] 멤버 관리 "내보내기" hover 바탕 error-soft(#FFE4E6), [ST3][ST7][유지] 글자 error·"방장" primary-strong', async ({ page }) => {
        const ME_HOST: FakeMember = { id: 'user-1', nickname: 'tester', isHost: true, likes: 17 };
        const SKY: FakeMember = { id: 'user-2', nickname: '하늘', isHost: false, likes: 27 };
        await openStudyWith(page, { isHost: true, memberList: [ME_HOST, SKY] }, `?tab=${encodeURIComponent('설정')}`);
        const kick = page.getByRole('button', { name: '하늘 내보내기', exact: true });
        await expect(kick).toBeVisible();
        const kickText = (await kick.innerText()).trim();
        expect(await colorOf(kick, kickText), '[ST3] 글자 error 유지').toBe(ERROR);
        const members = sectionOf(page, '멤버 관리', 'tester');
        expect(await colorOf(text(members, '방장'), '방장'), '[ST7] 방장 유지').toBe(PRIMARY_STRONG);
        const look = await hoverStyle(page, kick);
        expect(look.backgroundColor, '[ST4] hover 바탕').toBe(ERROR_SOFT);
    });

    test('[ST6][유지] 추천 랭킹 1~3위 숫자는 primary-strong', async ({ page }) => {
        await openStudyWith(page, { memberList: RANKING_MEMBERS });
        const section = sectionOf(page, '추천 랭킹', '일등이');
        for (const n of ['1', '2', '3']) expect(await colorOf(text(section, n), n), `${n}위`).toBe(PRIMARY_STRONG);
    });
});

// ═════════════════════════════════════════════════════════════
// 문제 페이지
// ═════════════════════════════════════════════════════════════
test.describe('[Q] 문제 페이지', () => {
    test('[Q1] "출제자" 줄 아래 끝과 본문 상자 위 끝 사이 28px', async ({ page }) => {
        await openQuiz(page);
        const gap = await problemCard(page)
            .getByText(Q_BODY)
            .first()
            .evaluate((p) => {
                for (let e: Element | null = p; e && e.parentElement; e = e.parentElement) {
                    const prev = e.previousElementSibling;
                    if (prev && (prev.textContent ?? '').includes('출제자')) {
                        return e.getBoundingClientRect().top - prev.getBoundingClientRect().bottom;
                    }
                }
                throw new Error('"출제자" 줄 다음 본문 상자를 찾지 못함');
            });
        expect(Math.abs(gap - 28), `실제 ${gap}px`).toBeLessThanOrEqual(0.5);
    });

    test('[Q2] 힌트 제목은 hint-ink(#78350F): aside 힌트 Card, 마감 후 힌트 상자, 등록한 힌트', async ({ page }) => {
        await openQuiz(page);
        const aside = await colorOf(text(quizAside(page), '힌트'), '힌트');
        await openQuiz(page, expired(), [otherAnswer()]);
        const box = await colorOf(text(problemCard(page), '힌트'), '힌트');
        await openQuiz(page, quiz({ mine: true }), []);
        const own = await colorOf(text(problemCard(page), OWN_HINT), OWN_HINT);
        expect({ aside, box, own }).toEqual({ aside: HINT_INK, box: HINT_INK, own: HINT_INK });
    });

    test('[Q3][Q4] 해설 상자: 제목 primary-ink(#064E3B), 본문 primary-deep(#065F46), 본문 대비 4.5 이상', async ({ page }) => {
        const results: Record<string, unknown> = {};
        for (const [name, q, titleText] of [
            ['풀이자 마감 후', expired(), SOLUTION_TITLE],
            ['출제자 마감 전', quiz({ mine: true }), OWN_SOLUTION],
        ] as const) {
            await openQuiz(page, q, [otherAnswer()]);
            const card = problemCard(page);
            const bodyColor = await colorOf(card.getByText(Q_SOLUTION).first(), Q_SOLUTION);
            const bg = await backgroundBehind(card, Q_SOLUTION);
            results[name] = {
                title: await colorOf(text(card, titleText), titleText),
                body: bodyColor,
                contrastOk: contrast(bodyColor, bg) >= 4.5,
            };
            test.info().annotations.push({ type: `해설 본문 대비(${name})`, description: `${bodyColor} / ${bg} = ${contrast(bodyColor, bg).toFixed(2)}` });
        }
        const want = { title: PRIMARY_INK, body: PRIMARY_DEEP, contrastOk: true };
        expect(results).toEqual({ '풀이자 마감 후': want, '출제자 마감 전': want });
    });

    test('[Q5][유지] 수정 불가 안내는 error', async ({ page }) => {
        await openQuiz(page, quiz({ mine: true }), [otherAnswer()]);
        expect(await colorOf(text(page, HAS_ANSWERS), HAS_ANSWERS)).toBe(ERROR);
    });

    test('[Q6] "풀이 기간 종료" 제목은 foreground-body', async ({ page }) => {
        await openQuiz(page, expired({ mine: true }), [otherAnswer()]);
        expect(await colorOf(text(quizCard(page, MANAGE_HEADING), ENDED_BOX), ENDED_BOX)).toBe(BODY);
    });

    test('[Q7] 멤버 답변 머리 보조 글은 foreground-subtle(#94A3B8)', async ({ page }) => {
        await openQuiz(page, expired(), [myAnswer(), otherAnswer()]);
        expect(await colorOf(text(page, MEMBERS_SUB), MEMBERS_SUB)).toBe(SUBTLE);
    });
});

// ═════════════════════════════════════════════════════════════
// 마이페이지
// ═════════════════════════════════════════════════════════════
test.describe('[M] 마이페이지', () => {
    async function cards(page: Page) {
        return {
            profile: await box(await borderedCardOf(page, page.getByRole('heading', { level: 2, name: ME.nickname, exact: true }))),
            grass: await box(await borderedCardOf(page, myHeading(page, GRASS_HEADING))),
            info: await box(await borderedCardOf(page, myHeading(page, INFO_HEADING))),
            account: await box(await borderedCardOf(page, myHeading(page, ACCOUNT_HEADING))),
        };
    }

    for (const width of [1279, 768, 375]) {
        test(`[M1] ${width}px 한 열: Card 사이 간격이 모두 20px`, async ({ page }) => {
            await openMypage(page, width);
            const c = await cards(page);
            const order = [c.profile, c.grass, c.info, c.account];
            const gaps = order.slice(1).map((r, i) => Math.round((r.y - (order[i].y + order[i].height)) * 10) / 10);
            expect(gaps.filter((g) => Math.abs(g - 20) > 0.5), `간격 ${JSON.stringify(gaps)}`).toEqual([]);
        });
    }

    test('[M1][유지] 1280px 두 열: 왼쪽 16px, 오른쪽 20px, 열 사이 24px(원본)', async ({ page }) => {
        await openMypage(page, 1280);
        const c = await cards(page);
        const left = c.grass.y - (c.profile.y + c.profile.height);
        const right = c.account.y - (c.info.y + c.info.height);
        const column = c.info.x - (c.profile.x + c.profile.width);
        expect({ left: Math.round(left), right: Math.round(right), column: Math.round(column) }).toEqual({ left: 16, right: 20, column: 24 });
    });

    test('[M3~M6] 메타 글은 foreground-subtle: 이메일, "닉네임" 라벨, 잔디 설명, 계정 관리 설명', async ({ page }) => {
        await openMypage(page);
        const info = await borderedCardOf(page, myHeading(page, INFO_HEADING));
        const results = {
            M3: await colorOf(text(page, MY_EMAIL), MY_EMAIL),
            M4: await colorOf(text(info, '닉네임'), '닉네임'),
            M5: await colorOf(text(page, GRASS_DESC), GRASS_DESC),
            M6: await colorOf(text(page, ACCOUNT_DESC), ACCOUNT_DESC),
        };
        expect(results).toEqual({ M3: SUBTLE, M4: SUBTLE, M5: SUBTLE, M6: SUBTLE });
    });

    test('[M7] 잔디 툴팁 그림자 = shadow-lg', async ({ page }) => {
        await openMypage(page);
        const grass = page.getByRole('img', { name: `최근 12주 활동 ${ACTIVITY_TOTAL}회`, exact: true });
        const cell = await grass.evaluate((root) => {
            const cells = [...root.querySelectorAll('*')].filter((el) => {
                const r = el.getBoundingClientRect();
                return r.width >= 8 && r.width <= 20 && Math.abs(r.width - r.height) <= 1 && el.children.length === 0;
            });
            const r = cells[cells.length - 1].getBoundingClientRect();
            return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
        });
        await page.mouse.move(cell.x, cell.y);
        const tip = page.getByText(/^\d+월 \d+일 · 활동 \d+회$/).filter({ visible: true }).first();
        await expect(tip).toBeVisible();
        const shadow = await tip.evaluate(async (el) => {
            for (let e: Element | null = el; e; e = e.parentElement) {
                const s = getComputedStyle(e);
                if (s.boxShadow !== 'none' || (s.backgroundColor !== 'transparent' && s.backgroundColor !== 'rgba(0, 0, 0, 0)')) {
                    await Promise.all(e.getAnimations().map((a) => a.finished));
                    return getComputedStyle(e).boxShadow;
                }
            }
            return 'none';
        });
        const css = await buildCss(['shadow-lg']);
        await page.setContent(`<!doctype html><html><head><style>${css}</style></head><body><div class="shadow-lg">가</div></body></html>`);
        const expected = await page.locator('.shadow-lg').evaluate((el) => getComputedStyle(el).boxShadow);
        expect(shadow).toBe(expected);
    });
});
