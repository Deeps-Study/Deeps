// 이슈 #223: 처음 온 사용자를 위한 초기 안내(둘러보기) 인수 테스트
//
// 근거: 이슈 #223 완료 조건, docs/decisions.md 2026-12-30(PM 초기 안내 A, 팀장 확정: 저장소를 못 쓰면 자동 시작 안 함,
// 좁은 폭은 서랍을 열지 않고 "메뉴 열기"를 짚음, 기기 하나에 기록 하나), 디자인 문서 onboarding-feedback-design 1절·2-1절.
// 이슈 #224: 6단계 본문에 의견 보내기 문장이 더해지고, 넓은 폭 6단계 구멍이 "사용 안내"+"의견 보내기"를 함께 감싼다(가리키는 곳 문장도).
// "의견 보내기"·"의견함" 항목 자체는 feedback.spec.ts·admin-feedback.spec.ts가 본다.
//
// 개발자가 맞출 이름(이 스펙이 찾는 방법)
// - 본 기록: localStorage 키 "deeps:guide-seen", 값 "1"(support/guide.ts). 공통 픽스처가 다른 스펙에는 이 기록을 미리 넣는다.
// - 말풍선: role="dialog" aria-modal="true", 접근 가능한 이름 = 단계 제목, 설명 = 본문 + "가리키는 곳: …" 문장.
//   진행 글 "N / 6"은 aria-hidden(그 조상 포함 가능), 화면 낭독기용 글 "6단계 중 N단계"는 숨기지 않은 sr-only.
//   버튼 이름: "건너뛰기"·"이전"·"다음"·"시작하기".
// - 막(어둡게 가리는 층, 안내가 열린 동안 늘 있음): 속성 data-guide-overlay
// - 구멍 상자(대상 + 사방 6px): 속성 data-guide-hole. 대상이 없는 단계에는 없거나 보이지 않는다.
// - "도움" 묶음: <nav aria-label="도움"> 안의 <button type="button"> "사용 안내"(사이드바 펼침·접힘, 서랍 모두).
// - 다시 보기 주소: /?guide=1 (시작한 뒤 주소에서 guide를 지운다).
//
// 문구는 초안이다(PM 화면 확인에서 바뀔 수 있음). 이 스펙의 문구는 아래 GUIDE 한 곳에 모았다.
//
// QA가 정한 해석(팀장 확인 필요)
// 1. "짚힌 요소가 대상과 같다" = 구멍 상자(data-guide-hole)가 대상 요소의 사각형을 사방 6px 넓힌 것과 2px 안에서 같다.
//    "밝게 뚫려 있다"는 1단계에서 화면을 찍어 본다: 대상 안쪽은 안내를 닫은 뒤와 같은 밝기, 화면 전체는 20% 이상 어둡다.
// 2. 코인 배지는 헤더 프로필 링크 안에서 아이콘(svg)을 품고 그려진 글이 "24 코인"인 가장 작은 요소다(coins.spec.ts와 같은 해석).
// 3. "가리키는 곳" 문장은 디자인 1-7의 핵심 말(예: '탐색', '메뉴 열기' 버튼)이 설명에 들어 있는지만 본다.
// 4. 대상이 없는 단계의 "가운데"는 말풍선 중심이 화면 중심과 가로·세로 8px 안.
// 5. 자동 시작하지 않는 홈: 초대 참여 모달(?joinStudy=, Dialog)과 없는 스터디 초대의 오류 안내(알림창)로 본다.
//    홈이 처음 열릴 때 그 밖의 Dialog가 열려 있는 경로는 지금 없다.
// 6. "안내 중 알림창이 뜨면 알림창이 위": 지금 홈에는 안내가 열린 채 알림창을 띄우는 경로가 없다(세션 만료 안내는 모달 안 동작에서만 뜸).
//    그래서 같은 앱에서 실제로 띄운 세션 만료 알림창·만들기 Dialog와 안내 층의 맨 바깥 z-index를 비교한다(안내 < Dialog < 알림창).
// 7. 자동 시작이 "안 된다"는 홈이 준비되고(제목, networkidle) 2초 동안 막·말풍선이 없고 본 기록도 없는 것으로 본다.
// 8. 320·768·1024·1440 확인 높이: 568·1024·768·900.
// 9. 넓은 폭 6단계 대상 상자 = "사용 안내"와 "의견 보내기" 두 버튼을 함께 감싸는 가장 작은 사각형(#224).
//    관리자에게 더 있는 "의견함"은 구멍에 넣지 않는다(팀장 확정 2026-12-30).
import type { Locator, Page } from '@playwright/test';
import { test, expect } from './support/browser';
import { BROWSER_URL } from './support/env';
import * as X from './support/explore';
import { patchFakes, resetFakes, type FakeState } from './support/fakes';
import { GUIDE_SEEN_KEY, seedGuideSeen } from './support/guide';
import { HOME_TITLE, studyPageResponses } from './support/home';

test.use({ guideSeen: false });

// ─── 문구(디자인 1-2·1-4·1-7절 초안) ─────────────────────────────
type TargetKind = 'create' | 'exploreMenu' | 'learningMenu' | 'exploreHome' | 'menuButton' | 'coin' | 'profile' | 'help';
interface Target {
    kind: TargetKind;
    /** "가리키는 곳" 문장에 들어갈 핵심 말 */
    where: string;
}
interface Step {
    title: string;
    body: string;
    wide: Target;
    narrow: Target;
}

const GUIDE = {
    total: 6,
    steps: [
        {
            title: '스터디를 만들어 보세요',
            body: '주제와 기간을 정하면 스터디가 생겨요. 초대 링크로 함께할 사람을 부를 수 있어요.',
            wide: { kind: 'create', where: "'스터디 만들기' 버튼" },
            narrow: { kind: 'create', where: "'스터디 만들기' 버튼" },
        },
        {
            title: '다른 스터디 둘러보기',
            body: '공개된 스터디를 찾아보고, 마음에 들면 바로 참여할 수 있어요.',
            wide: { kind: 'exploreMenu', where: "'탐색'" },
            narrow: { kind: 'exploreHome', where: "'다른 스터디 둘러보기' 버튼" },
        },
        {
            title: '내가 푼 문제 다시 보기',
            body: '내 학습에서 내가 풀거나 낸 문제를 한곳에서 볼 수 있어요. 스터디를 나가도 남아 있어요.',
            wide: { kind: 'learningMenu', where: "'내 학습'" },
            narrow: { kind: 'menuButton', where: "'메뉴 열기' 버튼" },
        },
        {
            title: '코인 모으기',
            body: '문제를 내거나 풀면 코인이 쌓여요. 이번 달 퀘스트를 채우면 더 받아요. 코인은 힌트, 마감 뒤 풀기, 현상금, 꾸미기에 써요.',
            wide: { kind: 'coin', where: '보유 코인' },
            narrow: { kind: 'coin', where: '보유 코인' },
        },
        {
            title: '내 정보와 꾸미기',
            body: '프로필을 누르면 마이페이지예요. 학습 잔디와 배지, 코인 내역을 보고 닉네임 색과 테마를 바꿀 수 있어요.',
            wide: { kind: 'profile', where: '프로필' },
            narrow: { kind: 'profile', where: '프로필' },
        },
        {
            title: '언제든 다시 볼 수 있어요',
            body: "이 안내는 '사용 안내'에서 다시 볼 수 있어요. 불편한 점이나 바라는 기능은 '의견 보내기'로 알려 주세요.",
            wide: { kind: 'help', where: "왼쪽 메뉴 아래 '사용 안내'와 '의견 보내기'" },
            narrow: { kind: 'menuButton', where: "'메뉴 열기' 버튼" },
        },
    ] as Step[],
    /** 좁은 폭 3단계 본문 끝에만 붙는 문장 */
    narrowStep3: '탐색과 내 학습은 이 메뉴 안에 있어요.',
    whereLead: '가리키는 곳:',
    progress: (n: number) => `${n} / 6`,
    progressSr: (n: number) => `6단계 중 ${n}단계`,
    skip: '건너뛰기',
    prev: '이전',
    next: '다음',
    start: '시작하기',
    helpNav: '도움',
    helpItem: '사용 안내',
    feedbackItem: '의견 보내기',
    menuOpen: '메뉴 열기',
    createLabel: '스터디 만들기',
};

const WIDE = 1280;
const NARROW = 1023;
const HEIGHT = 800;
const BALANCE_LABEL = '24 코인';

// ─── 데이터 ────────────────────────────────────────────────────
const STUDIES = Array.from({ length: 8 }, (_, i) => ({
    id: `study-${i + 1}`,
    title: `안내 확인 스터디 ${i + 1} (테스트)`,
    status: 'IN_PROGRESS',
    startDate: '2020-01-01',
    endDate: '2099-12-31',
    currentMemberCount: 2,
    maxMemberCount: 4,
    tags: ['guide'],
    hasPassword: false,
}));

/** balance가 null이면 내 정보에 coinBalance가 없다(헤더 코인 배지 없음) */
function guideFakes({ balance = 24 as number | null, extra = {} as Partial<FakeState> } = {}): Partial<FakeState> {
    const user: Record<string, unknown> = { ...X.USER };
    if (balance !== null) user.coinBalance = balance;
    const responses: Record<string, unknown> = {};
    for (const s of STUDIES) Object.assign(responses, studyPageResponses(s));
    return X.exploreFakes(X.BASE, {
        studies: STUDIES,
        user,
        codes: {
            'code-existing': { accessToken: 'access-e2e', refreshToken: 'refresh-e2e', nickname: 'tester', isNewUser: false },
            'code-other': { accessToken: 'access-other', refreshToken: 'refresh-other', nickname: '다른계정', isNewUser: false },
        },
        redis: { 'token:refresh-e2e': 'access-e2e', 'token:refresh-other': 'access-other' },
        accessTokens: ['access-e2e', 'access-other'],
        ...extra,
        responses: { ...responses, ...(extra.responses ?? {}) },
    });
}

// ─── 찾기 ──────────────────────────────────────────────────────
const TITLES = GUIDE.steps.map((s) => s.title);
const escape = (t: string) => t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
/** 안내 말풍선(이름이 단계 제목인 dialog) */
const bubble = (page: Page) => page.getByRole('dialog', { name: new RegExp(`^(${TITLES.map(escape).join('|')})$`) });
const overlay = (page: Page) => page.locator('[data-guide-overlay]');
const hole = (page: Page) => page.locator('[data-guide-hole]').filter({ visible: true });
const btn = (scope: Page | Locator, name: string) => scope.getByRole('button', { name, exact: true });
const homeH1 = (page: Page) => page.locator('h1', { hasText: HOME_TITLE });
const banner = (page: Page) => page.locator('header').filter({ has: page.locator('a[href="/mypage"]') }).first();
const profileLink = (page: Page) => banner(page).locator('a[href="/mypage"]').filter({ visible: true }).first();
/** 뒤 화면 요소: 안내가 aria-hidden·inert로 가려도 찾는다 */
const behindButton = (page: Page, name: string) =>
    page.getByRole('button', { name, exact: true, includeHidden: true }).filter({ visible: true });
const behindLink = (page: Page, name: string) =>
    page.getByRole('link', { name, exact: true, includeHidden: true }).filter({ visible: true });
const createButton = (page: Page) =>
    behindButton(page, GUIDE.createLabel).and(page.locator(':not([role="dialog"] *)')).first();
const menuButton = (page: Page) => behindButton(page, GUIDE.menuOpen).first();
/** 넓은 폭 사이드바 접기·펼치기(좁은 폭은 메뉴 열기): main 밖의 aria-expanded 버튼 */
const sidebarToggle = (page: Page) =>
    page.locator('xpath=//button[@aria-expanded][not(ancestor::main)]').filter({ visible: true }).first();
const helpNav = (page: Page) =>
    page.getByRole('navigation', { name: GUIDE.helpNav, exact: true, includeHidden: true }).filter({ visible: true });
const helpItem = (scope: Page | Locator) => btn(scope, GUIDE.helpItem).filter({ visible: true });
const drawer = (page: Page) =>
    page.getByRole('dialog').filter({ has: page.getByRole('link', { name: '홈', exact: true }) }).filter({ visible: true });
const createDialog = (page: Page) =>
    page.getByRole('dialog').filter({ has: page.getByRole('heading', { name: GUIDE.createLabel }) });

let badgeSeq = 0;
/** 헤더 프로필 링크 안 코인 배지(해석 2). 없으면 null */
async function coinBadge(page: Page): Promise<Locator | null> {
    const key = `qa-guide-badge-${++badgeSeq}`;
    const found = await profileLink(page).evaluate(
        (root, { label, key }) => {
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
            const drawn = (el: Element) => {
                const out: string[] = [];
                const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
                for (let n = walker.nextNode(); n; n = walker.nextNode()) if (!hidden(n.parentElement)) out.push(n.textContent ?? '');
                return out.join(' ').replace(/\s+/g, ' ').trim();
            };
            const hits: { el: Element; area: number }[] = [];
            for (const el of [root, ...root.querySelectorAll('*')]) {
                if (!el.querySelector('svg') || drawn(el) !== label) continue;
                const r = el.getBoundingClientRect();
                if (r.width * r.height > 0) hits.push({ el, area: r.width * r.height });
            }
            hits.sort((a, b) => a.area - b.area);
            hits[0]?.el.setAttribute('data-qa-guide-badge', key);
            return hits.length > 0;
        },
        { label: BALANCE_LABEL, key },
    );
    return found ? page.locator(`[data-qa-guide-badge="${key}"]`) : null;
}

/** 6단계 넓은 폭 대상(해석 9): "도움" 묶음의 두 버튼 */
const helpTargets = (page: Page) =>
    [GUIDE.helpItem, GUIDE.feedbackItem].map((name) =>
        helpNav(page).first().getByRole('button', { name, exact: true, includeHidden: true }).filter({ visible: true }),
    );
async function targetBox(page: Page, kind: TargetKind): Promise<Box | null> {
    if (kind !== 'help') return box(await targetOf(page, kind));
    const found: Box[] = [];
    for (const item of helpTargets(page)) {
        const b = (await item.count()) === 1 ? await box(item) : null;
        if (!b) return null;
        found.push(b);
    }
    const x = Math.min(...found.map((b) => b.x));
    const y = Math.min(...found.map((b) => b.y));
    return { x, y, width: Math.max(...found.map((b) => b.x + b.width)) - x, height: Math.max(...found.map((b) => b.y + b.height)) - y };
}

async function targetOf(page: Page, kind: Exclude<TargetKind, 'help'>): Promise<Locator> {
    switch (kind) {
        case 'create':
            return createButton(page);
        case 'exploreMenu':
            return behindLink(page, X.MENU).and(page.locator(':not(main *)')).first();
        case 'learningMenu':
            return behindLink(page, '내 학습').and(page.locator(':not(main *)')).first();
        case 'exploreHome':
            return behindLink(page, '다른 스터디 둘러보기').or(behindButton(page, '다른 스터디 둘러보기')).first();
        case 'menuButton':
            return menuButton(page);
        case 'coin': {
            const badge = await coinBadge(page);
            if (!badge) throw new Error('코인 배지를 찾지 못함');
            return badge;
        }
        case 'profile':
            return profileLink(page);
    }
}

// ─── 열기 ──────────────────────────────────────────────────────
interface OpenOptions {
    width?: number;
    height?: number;
    path?: string;
    fakes?: Partial<FakeState>;
    /** 기기에 이미 본 기록이 있다 */
    seen?: boolean;
}
async function openHome(page: Page, { width = WIDE, height = HEIGHT, path = '/', fakes, seen = false }: OpenOptions = {}) {
    await resetFakes(fakes ?? guideFakes());
    await page.setViewportSize({ width, height });
    await page.emulateMedia({ reducedMotion: 'reduce' });
    if (seen) await seedGuideSeen(page.context());
    await X.signIn(page);
    await page.goto(path);
    await expect(homeH1(page)).toBeVisible({ timeout: 20_000 });
}

const stored = (page: Page) => page.evaluate((k) => window.localStorage.getItem(k), GUIDE_SEEN_KEY);

/** 홈이 준비된 뒤 2초 동안 안내가 없다(해석 7) */
async function expectNoGuide(page: Page, message: string) {
    await page.waitForLoadState('networkidle');
    await page.waitForTimeout(2_000);
    await expect(overlay(page), `${message}: 막 없음`).toHaveCount(0);
    await expect(bubble(page), `${message}: 말풍선 없음`).toHaveCount(0);
}

type Box = { x: number; y: number; width: number; height: number };
async function box(locator: Locator): Promise<Box | null> {
    return locator.evaluate((el) => {
        const r = el.getBoundingClientRect();
        return { x: r.x, y: r.y, width: r.width, height: r.height };
    }).catch(() => null);
}
async function mustBox(locator: Locator): Promise<Box> {
    const b = await box(locator);
    if (!b) throw new Error('요소 위치를 읽지 못함');
    return b;
}
function viewport(page: Page) {
    const v = page.viewportSize();
    if (!v) throw new Error('화면 크기 없음');
    return v;
}
const inflate = (b: Box, d: number): Box => ({ x: b.x - d, y: b.y - d, width: b.width + 2 * d, height: b.height + 2 * d });
const diff = (a: Box, b: Box) =>
    Math.max(Math.abs(a.x - b.x), Math.abs(a.y - b.y), Math.abs(a.x + a.width - b.x - b.width), Math.abs(a.y + a.height - b.y - b.height));

/** 구멍이 대상 + 사방 6px(2px 오차)에 있다(해석 1) */
async function expectHoleOn(page: Page, kind: TargetKind, message: string) {
    await expect(async () => {
        const t = await targetBox(page, kind);
        const h = (await hole(page).count()) === 1 ? await box(hole(page)) : null;
        const d = t && h && t.width > 0 ? diff(h, inflate(t, 6)) : Infinity;
        expect(d, `${message}: 구멍 = 대상 + 6px (대상 ${JSON.stringify(t)} 구멍 ${JSON.stringify(h)})`).toBeLessThanOrEqual(2);
    }).toPass({ timeout: 10_000, intervals: [100, 250, 500] });
}

/** 대상이 없는 단계: 구멍 없이 말풍선이 화면 가운데(해석 4) */
async function expectCentered(page: Page, message: string) {
    await expect(overlay(page), `${message}: 막은 있다`).toHaveCount(1);
    await expect(hole(page), `${message}: 구멍 없음`).toHaveCount(0);
    const vp = viewport(page);
    await expect
        .poll(
            async () => {
                const b = await box(bubble(page));
                if (!b) return Infinity;
                return Math.max(Math.abs(b.x + b.width / 2 - vp.width / 2), Math.abs(b.y + b.height / 2 - vp.height / 2));
            },
            { message: `${message}: 말풍선 중심과 화면 중심의 거리`, timeout: 10_000 },
        )
        .toBeLessThanOrEqual(8);
}

const modeOf = (width: number): 'wide' | 'narrow' => (width >= 1024 ? 'wide' : 'narrow');

/** 지금 단계가 n이고, 문구·진행·버튼·설명·포커스·구멍이 표대로다 */
async function expectStep(page: Page, n: number, { hole: checkHole = true, focus = true, centered = false } = {}) {
    const step = GUIDE.steps[n - 1];
    const mode = modeOf(viewport(page).width);
    const target = step[mode];
    const b = bubble(page);
    await expect(b, `${n}단계 말풍선`).toBeVisible({ timeout: 10_000 });
    await expect(b).toHaveCount(1);
    await expect(b, `${n}단계 제목`).toHaveAccessibleName(step.title);
    await expect(b).toHaveAttribute('aria-modal', 'true');
    await expect(b.getByRole('heading', { name: step.title, exact: true }), `${n}단계 제목 글`).toBeVisible();
    await expect(b, `${n}단계 본문`).toContainText(step.body);
    if (n === 3 && mode === 'narrow') await expect(b, '좁은 폭 3단계 덧붙임').toContainText(GUIDE.narrowStep3);
    if (n === 3 && mode === 'wide') await expect(b, '넓은 폭 3단계에는 덧붙임 없음').not.toContainText(GUIDE.narrowStep3);

    // 진행: 보이는 "N / 6"은 aria-hidden, 읽히는 글은 "6단계 중 N단계"
    const progress = await b.evaluate(
        (root, { shown, sr }) => {
            const all = [...root.querySelectorAll('*')];
            const shownEl = all.find((e) => (e.textContent ?? '').replace(/\s+/g, ' ').trim() === shown && ![...e.children].some((c) => (c.textContent ?? '').replace(/\s+/g, ' ').trim() === shown));
            const srEl = all.find((e) => (e.textContent ?? '').replace(/\s+/g, ' ').trim() === sr && ![...e.children].some((c) => (c.textContent ?? '').replace(/\s+/g, ' ').trim() === sr));
            const r = shownEl?.getBoundingClientRect();
            return {
                shown: Boolean(shownEl),
                shownDrawn: Boolean(r && r.width > 1 && r.height > 1),
                shownHidden: Boolean(shownEl?.closest('[aria-hidden="true"]')),
                sr: Boolean(srEl),
                srHidden: Boolean(srEl?.closest('[aria-hidden="true"]')),
            };
        },
        { shown: GUIDE.progress(n), sr: GUIDE.progressSr(n) },
    );
    expect(progress, `${n}단계 진행 표시`).toEqual({ shown: true, shownDrawn: true, shownHidden: true, sr: true, srHidden: false });

    // 설명: 본문 + "가리키는 곳" 문장
    await expect(b, `${n}단계 설명에 본문`).toHaveAccessibleDescription(new RegExp(escape(step.body)));
    await expect(b, `${n}단계 설명에 "가리키는 곳"`).toHaveAccessibleDescription(new RegExp(escape(GUIDE.whereLead)));
    await expect(b, `${n}단계 가리키는 곳(${mode})`).toHaveAccessibleDescription(new RegExp(escape(target.where)));

    // 버튼
    await expect(btn(b, GUIDE.skip), `${n}단계 건너뛰기`).toHaveCount(n < 6 ? 1 : 0);
    await expect(btn(b, GUIDE.prev), `${n}단계 이전`).toHaveCount(n > 1 ? 1 : 0);
    await expect(btn(b, GUIDE.next), `${n}단계 다음`).toHaveCount(n < 6 ? 1 : 0);
    await expect(btn(b, GUIDE.start), `${n}단계 시작하기`).toHaveCount(n === 6 ? 1 : 0);

    if (focus) {
        await expect(b, `${n}단계 포커스는 말풍선 상자`).toBeFocused();
    }
    await expect(overlay(page), `${n}단계 막`).toHaveCount(1);
    if (centered) await expectCentered(page, `${n}단계`);
    else if (checkHole) await expectHoleOn(page, target.kind, `${n}단계(${mode} ${target.kind})`);
}

async function waitGuideClosed(page: Page) {
    await expect(bubble(page), '말풍선 닫힘').toHaveCount(0, { timeout: 10_000 });
    await expect(overlay(page), '막 닫힘').toHaveCount(0);
}

/** 포커스 복귀: 맞은 뒤 0.5초 뒤에도 그대로 */
async function expectFocusStays(page: Page, locator: Locator, message: string) {
    await expect(locator, message).toBeFocused({ timeout: 10_000 });
    await page.waitForTimeout(500);
    await expect(locator, `${message}(0.5초 뒤)`).toBeFocused({ timeout: 100 });
}

/** 앱이 클릭을 처리할 준비가 된 뒤 누른다(하이드레이션 전 클릭은 사라진다) */
async function clickHelp(page: Page, item: Locator) {
    await X.waitHydrated(item);
    await expect(async () => {
        if (!(await bubble(page).isVisible())) await item.click({ timeout: 3_000 }).catch(() => undefined);
        await expect(bubble(page)).toBeVisible({ timeout: 3_000 });
    }).toPass({ timeout: 20_000, intervals: [500, 1_000, 2_000] });
}

/** 화면 일부의 평균 색(0~255) */
async function averageColor(page: Page, clip: Box) {
    const png = await page.screenshot({ clip, animations: 'disabled' });
    return page.evaluate(async (b64) => {
        const img = new Image();
        img.src = `data:image/png;base64,${b64}`;
        await img.decode();
        const c = document.createElement('canvas');
        c.width = img.width;
        c.height = img.height;
        const ctx = c.getContext('2d') as CanvasRenderingContext2D;
        ctx.drawImage(img, 0, 0);
        const d = ctx.getImageData(0, 0, c.width, c.height).data;
        let r = 0;
        let g = 0;
        let bl = 0;
        const n = d.length / 4;
        for (let i = 0; i < d.length; i += 4) {
            r += d[i];
            g += d[i + 1];
            bl += d[i + 2];
        }
        return { r: r / n, g: g / n, b: bl / n, lum: (0.2126 * r + 0.7152 * g + 0.0722 * bl) / n };
    }, png.toString('base64'));
}

/** 문서와 말풍선 밖 모든 요소의 스크롤 양 합 */
const scrollSum = (page: Page) =>
    page.evaluate(() => {
        let total = window.scrollY + window.scrollX;
        for (const el of document.querySelectorAll('*')) {
            if (el.closest('[role="dialog"]')) continue;
            total += el.scrollTop + el.scrollLeft;
        }
        return total;
    });

/** 그 요소가 속한 맨 바깥 층(body 바로 아래까지 올라가며 position이 있고 z-index가 숫자인 마지막 조상)의 z-index */
const outerZ = (locator: Locator) =>
    locator.first().evaluate((el) => {
        let z: number | null = null;
        for (let e: Element | null = el; e && e !== document.body; e = e.parentElement) {
            const s = getComputedStyle(e);
            if (s.position !== 'static' && s.zIndex !== 'auto') z = Number(s.zIndex);
        }
        return z;
    });

// ═════════════════════════════════════════════════════════════
// 1. 자동 시작과 1단계(완료 조건 1)
// ═════════════════════════════════════════════════════════════
test.describe('1. 기록이 없는 홈: 1단계가 자동으로 뜨고 "스터디 만들기"가 밝게 뚫려 있다', () => {
    test('1단계 "스터디를 만들어 보세요"·"1 / 6"·구멍이 "스터디 만들기" 둘레, 처음 포커스는 말풍선 상자', async ({ page }) => {
        await openHome(page);
        expect(await stored(page), '시작 전 본 기록 없음').toBeNull();
        await expectStep(page, 1);
    });

    test('구멍 안은 안내를 닫은 뒤와 같은 밝기이고, 화면 전체는 20% 이상 어둡다', async ({ page }) => {
        await openHome(page);
        await expectStep(page, 1);
        const vp = viewport(page);
        const t = await mustBox(createButton(page));
        const inner = { x: t.x + 4, y: t.y + 4, width: Math.max(1, t.width - 8), height: Math.max(1, t.height - 8) };
        const full = { x: 0, y: 0, width: vp.width, height: vp.height };
        const during = { inner: await averageColor(page, inner), full: await averageColor(page, full) };

        await page.keyboard.press('Escape');
        await waitGuideClosed(page);
        await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur());
        await page.mouse.move(vp.width - 2, vp.height - 2);
        await page.waitForTimeout(300);
        expect(await box(createButton(page)), '닫은 뒤 버튼 위치 그대로').toEqual(t);
        const after = { inner: await averageColor(page, inner), full: await averageColor(page, full) };

        for (const ch of ['r', 'g', 'b'] as const) {
            expect(Math.abs(during.inner[ch] - after.inner[ch]), `구멍 안 ${ch} 차이(안내 중 ${during.inner[ch]}, 닫은 뒤 ${after.inner[ch]})`).toBeLessThanOrEqual(8);
        }
        expect(during.full.lum, `화면 전체 밝기(안내 중 ${during.full.lum}, 닫은 뒤 ${after.full.lum})`).toBeLessThanOrEqual(after.full.lum * 0.8);
    });
});

// ═════════════════════════════════════════════════════════════
// 2. 다음·→로 6단계까지(완료 조건 2), 넓은 폭·좁은 폭 대상
// ═════════════════════════════════════════════════════════════
test.describe('2. "다음"·→로 2~6단계가 표 순서·문구대로, 짚힌 요소가 표의 대상', () => {
    for (const [label, width] of [
        ['넓은 폭 1280px', WIDE],
        ['넓은 폭 경계 1024px', 1024],
        ['좁은 폭 경계 1023px', NARROW],
        ['좁은 폭 390px', 390],
    ] as const) {
        test(`${label}: "다음"으로 1→6단계`, async ({ page }) => {
            await openHome(page, { width });
            await expectStep(page, 1);
            for (let n = 2; n <= 6; n++) {
                await btn(bubble(page), GUIDE.next).click();
                await expectStep(page, n);
            }
        });
    }

    test('넓은 폭: →로 1→6단계(포커스는 단계마다 말풍선 상자)', async ({ page }) => {
        await openHome(page);
        await expectStep(page, 1);
        for (let n = 2; n <= 6; n++) {
            await page.keyboard.press('ArrowRight');
            await expectStep(page, n);
        }
    });

    test('좁은 폭 1023px: →로 1→6단계', async ({ page }) => {
        await openHome(page, { width: NARROW });
        await expectStep(page, 1);
        for (let n = 2; n <= 6; n++) {
            await page.keyboard.press('ArrowRight');
            await expectStep(page, n);
        }
    });

    test('경계: 안내 중 폭이 1024px을 넘나들면 같은 단계에서 대상만 바뀐다(2단계 탐색 ↔ 다른 스터디 둘러보기)', async ({ page }) => {
        await openHome(page);
        await btn(bubble(page), GUIDE.next).click();
        await expectStep(page, 2);
        await page.setViewportSize({ width: NARROW, height: HEIGHT });
        await expectStep(page, 2, { focus: false });
        await page.setViewportSize({ width: WIDE, height: HEIGHT });
        await expectStep(page, 2, { focus: false });
    });
});

// ═════════════════════════════════════════════════════════════
// 3. 이전·←(완료 조건 3)
// ═════════════════════════════════════════════════════════════
test.describe('3. "이전"·←로 앞 단계, 1단계에는 "이전"이 없고 ←는 무동작', () => {
    test('3단계에서 "이전" → 2단계, ← → 1단계, 1단계에서 ← 는 그대로', async ({ page }) => {
        await openHome(page);
        await btn(bubble(page), GUIDE.next).click();
        await btn(bubble(page), GUIDE.next).click();
        await expectStep(page, 3);
        await btn(bubble(page), GUIDE.prev).click();
        await expectStep(page, 2);
        await page.keyboard.press('ArrowLeft');
        await expectStep(page, 1);
        await page.keyboard.press('ArrowLeft');
        await page.waitForTimeout(500);
        await expectStep(page, 1);
        expect(await stored(page), '←는 기록을 남기지 않는다').toBeNull();
        expect(new URL(page.url()).pathname, '이동 없음').toBe('/');
    });
});

// ═════════════════════════════════════════════════════════════
// 4·5. 닫기와 본 기록(완료 조건 4·5)
// ═════════════════════════════════════════════════════════════
async function goToStep(page: Page, n: number) {
    await expectStep(page, 1, { hole: false });
    for (let i = 2; i <= n; i++) {
        await btn(bubble(page), GUIDE.next).click();
        await expect(bubble(page)).toHaveAccessibleName(GUIDE.steps[i - 1].title);
    }
}

async function expectSavedAndNoRestart(page: Page) {
    await expect.poll(() => stored(page), { message: '본 기록 "1"' }).toBe('1');
    await page.reload();
    await expect(homeH1(page)).toBeVisible({ timeout: 20_000 });
    await expectNoGuide(page, '새로고침 뒤');
}

test.describe('4. 6단계 "시작하기"(건너뛰기 없음), "시작하기"·→로 닫히고 기록 "1"', () => {
    test('6단계: "시작하기"가 있고 "건너뛰기"는 없다. "시작하기"로 닫히고 새로고침 뒤 자동 시작하지 않는다', async ({ page }) => {
        await openHome(page);
        await goToStep(page, 6);
        await expectStep(page, 6);
        await btn(bubble(page), GUIDE.start).click();
        await waitGuideClosed(page);
        await expectSavedAndNoRestart(page);
    });

    test('6단계에서 →도 "시작하기"와 같다', async ({ page }) => {
        await openHome(page);
        await goToStep(page, 6);
        await page.keyboard.press('ArrowRight');
        await waitGuideClosed(page);
        await expectSavedAndNoRestart(page);
    });
});

test.describe('5. "건너뛰기"·Esc도 같은 기록, 중간에 떠나면 기록 없음', () => {
    test('2단계 "건너뛰기": 닫히고 기록 "1", 새로고침 뒤 자동 시작 없음', async ({ page }) => {
        await openHome(page);
        await goToStep(page, 2);
        await btn(bubble(page), GUIDE.skip).click();
        await waitGuideClosed(page);
        await expectSavedAndNoRestart(page);
    });

    test('6단계 Esc: 닫히고 기록 "1"', async ({ page }) => {
        await openHome(page);
        await goToStep(page, 6);
        await page.keyboard.press('Escape');
        await waitGuideClosed(page);
        await expectSavedAndNoRestart(page);
    });

    test('3단계에서 다른 주소로 떠나면 기록이 없고, 다시 홈에 오면 1단계부터', async ({ page }) => {
        await openHome(page);
        await goToStep(page, 3);
        await page.goto(X.PAGE);
        await expect(X.h1(page).or(page.locator('h1', { hasText: X.MENU }))).toBeVisible({ timeout: 20_000 });
        expect(await stored(page), '떠난 뒤 기록 없음').toBeNull();
        await page.goto('/');
        await expect(homeH1(page)).toBeVisible({ timeout: 20_000 });
        await expectStep(page, 1);
    });
});

// ═════════════════════════════════════════════════════════════
// 6. 자동 시작하지 않는 때(완료 조건 6)
// ═════════════════════════════════════════════════════════════
test.describe('6. 초대 참여 모달·알림창이 열린 홈, 홈이 아닌 화면에서는 자동 시작하지 않는다', () => {
    test('초대 참여 모달(?joinStudy=)이 열린 홈', async ({ page }) => {
        await openHome(page, { path: `/?joinStudy=${X.REACT.id}` });
        await expect(X.studyDialog(page, X.REACT), '참여 모달').toBeVisible({ timeout: 20_000 });
        await expectNoGuide(page, '참여 모달');
        await expect(X.studyDialog(page, X.REACT), '참여 모달은 그대로').toBeVisible();
        expect(await stored(page), '기록 없음(다음 홈 방문 때 다시 판단)').toBeNull();
    });

    test('없는 스터디 초대의 오류 안내(알림창)가 떠 있는 홈', async ({ page }) => {
        await openHome(page, {
            path: '/?joinStudy=study-none',
            fakes: guideFakes({ extra: { failures: { '/studies/study-none/preview': 404 } } }),
        });
        await expect(page.getByText('존재하지 않거나 삭제된 스터디의 초대 링크입니다.').filter({ visible: true }).first()).toBeVisible({ timeout: 20_000 });
        await expectNoGuide(page, '알림창');
        expect(await stored(page)).toBeNull();
    });

    for (const [name, path, ready] of [
        ['탐색', X.PAGE, (page: Page) => page.locator('h1', { hasText: X.MENU })],
        ['마이페이지', '/mypage', (page: Page) => page.getByRole('button', { name: '로그아웃', includeHidden: true })],
        ['스터디', `/study/${STUDIES[0].id}`, (page: Page) => page.locator('h1', { hasText: STUDIES[0].title })],
    ] as const) {
        test(`홈이 아닌 화면(${name})`, async ({ page }) => {
            await resetFakes(guideFakes());
            await page.setViewportSize({ width: WIDE, height: HEIGHT });
            await page.emulateMedia({ reducedMotion: 'reduce' });
            await X.signIn(page);
            await page.goto(path);
            await expect(ready(page).first()).toBeVisible({ timeout: 20_000 });
            await expectNoGuide(page, name);
            expect(await stored(page)).toBeNull();
        });
    }
});

// ═════════════════════════════════════════════════════════════
// 7. 저장소 읽기 실패(완료 조건 7)
// ═════════════════════════════════════════════════════════════
test.describe('7. 저장소를 못 쓰면 자동 시작하지 않고 오류도 없다. "사용 안내"로는 열린다', () => {
    test('localStorage 접근이 예외를 던지는 브라우저', async ({ page }) => {
        const errors: string[] = [];
        page.on('pageerror', (e) => errors.push(e.message));
        await page.addInitScript(() => {
            Object.defineProperty(window, 'localStorage', {
                configurable: true,
                get() {
                    throw new DOMException('저장소 막힘(테스트)', 'SecurityError');
                },
            });
        });
        await openHome(page);
        await expectNoGuide(page, '저장소 막힘');
        await expect(page.getByRole('alertdialog').filter({ visible: true }), '오류 안내 없음').toHaveCount(0);

        await clickHelp(page, helpItem(helpNav(page)));
        await expectStep(page, 1);
        await btn(bubble(page), GUIDE.skip).click();
        await waitGuideClosed(page);
        await page.waitForTimeout(500);
        expect(errors, '페이지 오류 없음').toEqual([]);
    });
});

// ═════════════════════════════════════════════════════════════
// 8. "도움" 묶음과 "사용 안내"(완료 조건 8)
// ═════════════════════════════════════════════════════════════
test.describe('8. 사이드바 펼침·접힘·서랍의 "도움" 묶음과 "사용 안내"', () => {
    async function expectHelpGroup(page: Page, scope: Page | Locator, message: string) {
        const nav = (scope === page ? helpNav(page) : (scope as Locator).getByRole('navigation', { name: GUIDE.helpNav, exact: true })).first();
        await expect(nav, `${message}: "도움" nav`).toBeVisible();
        const item = helpItem(nav);
        await expect(item, `${message}: "사용 안내" 버튼`).toHaveCount(1);
        await expect(item).toHaveAttribute('type', 'button');
        expect(await item.evaluate((el) => el.tagName), `${message}: 링크가 아니라 버튼`).toBe('BUTTON');
        // 주 메뉴(홈이 든 nav) 바로 아래
        const menu = (scope === page ? X.menuNavs(page) : (scope as Locator).getByRole('navigation').filter({ has: page.getByRole('link', { name: '홈', exact: true }) })).first();
        const m = await mustBox(menu);
        const h = await mustBox(nav);
        expect(h.y, `${message}: 주 메뉴 아래`).toBeGreaterThanOrEqual(m.y + m.height - 1);
        return item;
    }

    test('펼친 사이드바(1280px)', async ({ page }) => {
        await openHome(page, { seen: true });
        await expectNoGuide(page, '기록 있음');
        await expect(sidebarToggle(page)).toHaveAttribute('aria-expanded', 'true');
        await expectHelpGroup(page, page, '펼침');
    });

    test('접힌 사이드바(1280px): "사용 안내" 이름이 있고 칸 폭 44px 안팎', async ({ page }) => {
        await openHome(page, { seen: true });
        await X.waitHydrated(sidebarToggle(page));
        await sidebarToggle(page).click();
        await expect(sidebarToggle(page)).toHaveAttribute('aria-expanded', 'false');
        const item = await expectHelpGroup(page, page, '접힘');
        await expect(item).toHaveAccessibleName(GUIDE.helpItem);
        const b = await mustBox(item);
        expect(b.width, '접힘 칸 폭').toBeLessThanOrEqual(48);
    });

    test('서랍(1023px)', async ({ page }) => {
        await openHome(page, { width: NARROW, seen: true });
        await X.waitHydrated(menuButton(page));
        await menuButton(page).click();
        await expect(drawer(page)).toBeVisible();
        await expectHelpGroup(page, drawer(page), '서랍');
    });

    test('탐색 화면에서 누르면 홈으로 옮겨 1단계부터, 주소에 guide가 남지 않는다(기록이 있어도)', async ({ page }) => {
        await resetFakes(guideFakes());
        await page.setViewportSize({ width: WIDE, height: HEIGHT });
        await page.emulateMedia({ reducedMotion: 'reduce' });
        await seedGuideSeen(page.context());
        await X.signIn(page);
        await page.goto(X.PAGE);
        await expect(page.locator('h1', { hasText: X.MENU })).toBeVisible({ timeout: 20_000 });
        expect(await stored(page), '기록 있음').toBe('1');
        await clickHelp(page, helpItem(helpNav(page)));
        await expectStep(page, 1);
        expect(new URL(page.url()).pathname, '홈으로 옮김').toBe('/');
        await expect.poll(() => new URL(page.url()).searchParams.has('guide'), { message: '주소에 guide 없음' }).toBe(false);
        await page.waitForTimeout(1_000);
        expect(new URL(page.url()).searchParams.has('guide'), '1초 뒤에도 guide 없음').toBe(false);
        await expectStep(page, 1);
    });

    test('홈(기록 있음)에서 사이드바 "사용 안내": 1단계부터, 닫으면 포커스는 "사용 안내"', async ({ page }) => {
        await openHome(page, { seen: true });
        await expectNoGuide(page, '기록 있음');
        const item = helpItem(helpNav(page));
        await clickHelp(page, item);
        await expectStep(page, 1);
        await page.keyboard.press('Escape');
        await waitGuideClosed(page);
        await expectFocusStays(page, item, '닫힌 뒤 포커스 "사용 안내"');
    });

    test('/?guide=1로 들어와도 1단계부터 시작하고 guide를 지운다(기록 있음)', async ({ page }) => {
        await openHome(page, { seen: true, path: '/?guide=1' });
        await expectStep(page, 1);
        await expect.poll(() => new URL(page.url()).searchParams.has('guide'), { message: '주소에 guide 없음' }).toBe(false);
    });

    test('서랍에서 누르면 서랍이 닫힌 뒤 시작하고, 닫으면 포커스는 "메뉴 열기"', async ({ page }) => {
        await openHome(page, { width: NARROW, seen: true });
        await X.waitHydrated(menuButton(page));
        await menuButton(page).click();
        await expect(drawer(page)).toBeVisible();
        const item = helpItem(drawer(page).getByRole('navigation', { name: GUIDE.helpNav, exact: true }));
        await item.click();
        await expectStep(page, 1);
        await expect(drawer(page), '서랍 닫힘').toHaveCount(0);
        await expect(menuButton(page)).toHaveAttribute('aria-expanded', 'false');
        await btn(bubble(page), GUIDE.skip).click();
        await waitGuideClosed(page);
        await expectFocusStays(page, menuButton(page), '닫힌 뒤 포커스 "메뉴 열기"');
    });
});

// ═════════════════════════════════════════════════════════════
// 9. 접힌 사이드바(완료 조건 9)
// ═════════════════════════════════════════════════════════════
test.describe('9. 접힌 사이드바: 안내 중 펼쳐지지 않고 2·3·6단계가 아이콘 칸을 짚는다', () => {
    test('1280px 접힘', async ({ page }) => {
        await openHome(page, { seen: true });
        await X.waitHydrated(sidebarToggle(page));
        await sidebarToggle(page).click();
        await expect(sidebarToggle(page)).toHaveAttribute('aria-expanded', 'false');
        await clickHelp(page, helpItem(helpNav(page)));
        await expectStep(page, 1);
        for (let n = 2; n <= 6; n++) {
            await btn(bubble(page), GUIDE.next).click();
            await expectStep(page, n);
            await expect(sidebarToggle(page), `${n}단계: 사이드바 접힘 그대로`).toHaveAttribute('aria-expanded', 'false');
            if (n === 2 || n === 3 || n === 6) {
                const kind = GUIDE.steps[n - 1].wide.kind;
                const t = await targetBox(page, kind);
                if (!t) throw new Error(`${n}단계 대상을 찾지 못함`);
                expect(t.width, `${n}단계 대상은 아이콘 칸(폭 ${t.width})`).toBeLessThanOrEqual(48);
                const h = await mustBox(hole(page));
                expect(h.width, `${n}단계 구멍 폭`).toBeLessThanOrEqual(48 + 12 + 2);
            }
        }
        await btn(bubble(page), GUIDE.start).click();
        await waitGuideClosed(page);
        await expect(sidebarToggle(page), '닫은 뒤에도 접힘').toHaveAttribute('aria-expanded', 'false');
    });
});

// ═════════════════════════════════════════════════════════════
// #224. 6단계: "사용 안내"+"의견 보내기"(문구·가리키는 곳·구멍은 위 expectStep이 폭마다 본다)
// ═════════════════════════════════════════════════════════════
test.describe('#224 6단계 구멍은 "사용 안내"와 "의견 보내기"를 함께 감싼다', () => {
    test('관리자("의견함" 있음, 1280px): 구멍은 두 버튼만 감싸고 "의견함"은 넣지 않는다', async ({ page }) => {
        const fakes = guideFakes();
        await openHome(page, { fakes: { ...fakes, user: { ...(fakes.user as object), isAdmin: true } } });
        await goToStep(page, 6);
        const inbox = helpNav(page).first().getByRole('link', { name: '의견함', exact: true, includeHidden: true });
        await expect(inbox, '전제: 의견함').toHaveCount(1);
        // 구멍 = 두 버튼을 감싸는 사각형 + 6px(expectHoleOn)
        await expectStep(page, 6);
        const [h, i] = [await mustBox(hole(page)), await mustBox(inbox)];
        const inside = Math.min(h.y + h.height, i.y + i.height) - Math.max(h.y, i.y);
        expect(inside, `"의견함"(${JSON.stringify(i)})이 구멍(${JSON.stringify(h)})과 여백 6px보다 많이 겹치지 않는다`).toBeLessThanOrEqual(8);
    });
});

// ═════════════════════════════════════════════════════════════
// 10. 좁은 폭(완료 조건 10)
// ═════════════════════════════════════════════════════════════
test.describe('10. 1023px 이하: 2단계 "다른 스터디 둘러보기", 3·6단계 "메뉴 열기", 서랍은 열리지 않는다', () => {
    for (const width of [NARROW, 390]) {
        test(`${width}px`, async ({ page }) => {
            await openHome(page, { width });
            await expectStep(page, 1);
            for (let n = 2; n <= 6; n++) {
                await btn(bubble(page), GUIDE.next).click();
                await expectStep(page, n);
                await expect(drawer(page), `${n}단계: 서랍 없음`).toHaveCount(0);
                await expect(menuButton(page), `${n}단계: 메뉴 닫힘`).toHaveAttribute('aria-expanded', 'false');
            }
        });
    }
});

// ═════════════════════════════════════════════════════════════
// 11. 코인 배지 없음(완료 조건 11)
// ═════════════════════════════════════════════════════════════
test.describe('11. 코인 배지가 없으면 4단계는 구멍 없이 가운데 말풍선', () => {
    for (const width of [WIDE, 390]) {
        test(`${width}px: coinBalance 없음`, async ({ page }) => {
            await openHome(page, { width, fakes: guideFakes({ balance: null }) });
            expect(await coinBadge(page), '전제: 배지 없음').toBeNull();
            await goToStep(page, 4);
            await expectStep(page, 4, { centered: true });
            await btn(bubble(page), GUIDE.next).click();
            await expectStep(page, 5);
        });
    }
});

// ═════════════════════════════════════════════════════════════
// 12. 화면 안에 다 보임(완료 조건 12)
// ═════════════════════════════════════════════════════════════
test.describe('12. 320·768·1024·1440px에서 말풍선이 화면 안에 다 보이고 버튼이 잘리지 않는다', () => {
    for (const [width, height] of [
        [320, 568],
        [768, 1024],
        [1024, 768],
        [1440, 900],
    ] as const) {
        test(`${width}x${height}`, async ({ page }) => {
            await openHome(page, { width, height });
            for (let n = 1; n <= 6; n++) {
                if (n > 1) await btn(bubble(page), GUIDE.next).click();
                await expectStep(page, n, { hole: false });
                const fit = await bubble(page).evaluate((el) => {
                    const r = el.getBoundingClientRect();
                    const buttons = [...el.querySelectorAll('button')].filter((b) => b.getBoundingClientRect().width > 0);
                    return {
                        bubble: { left: r.left, top: r.top, right: r.right, bottom: r.bottom },
                        vw: document.documentElement.clientWidth,
                        vh: window.innerHeight,
                        buttons: buttons.map((b) => {
                            const br = b.getBoundingClientRect();
                            const top = document.elementFromPoint(br.left + br.width / 2, br.top + br.height / 2);
                            return {
                                name: (b.textContent ?? '').trim(),
                                inBubble: br.left >= r.left - 0.5 && br.right <= r.right + 0.5 && br.top >= r.top - 0.5 && br.bottom <= r.bottom + 0.5,
                                inView: br.left >= 0 && br.top >= 0 && br.right <= document.documentElement.clientWidth && br.bottom <= window.innerHeight,
                                notClipped: b.scrollWidth <= b.clientWidth + 1 && b.scrollHeight <= b.clientHeight + 1,
                                onTop: Boolean(top && b.contains(top)),
                            };
                        }),
                    };
                });
                const where = `${width}px ${n}단계 ${JSON.stringify(fit.bubble)}`;
                expect(fit.bubble.left, `${where} 왼쪽`).toBeGreaterThanOrEqual(0);
                expect(fit.bubble.top, `${where} 위`).toBeGreaterThanOrEqual(0);
                expect(fit.bubble.right, `${where} 오른쪽`).toBeLessThanOrEqual(fit.vw);
                expect(fit.bubble.bottom, `${where} 아래`).toBeLessThanOrEqual(fit.vh);
                expect(fit.buttons.length, `${where} 버튼 수`).toBe(n === 1 ? 2 : n === 6 ? 2 : 3);
                for (const b of fit.buttons) {
                    expect(b, `${where} 버튼 "${b.name}"`).toEqual({ name: b.name, inBubble: true, inView: true, notClipped: true, onTop: true });
                }
            }
        });
    }
});

// ═════════════════════════════════════════════════════════════
// 13. 뒤 화면을 막는다(완료 조건 13)
// ═════════════════════════════════════════════════════════════
test.describe('13. 안내 중 구멍 안 버튼·어두운 곳을 눌러도 이동·모달·닫힘이 없고, 뒤 본문이 스크롤되지 않는다', () => {
    test('1280px: 1단계 구멍 안 "스터디 만들기", 2단계 구멍 안 "탐색", 어두운 곳 클릭', async ({ page }) => {
        await openHome(page);
        await expectStep(page, 1);
        await page.waitForLoadState('networkidle');
        const create = await mustBox(createButton(page));
        await page.mouse.click(create.x + create.width / 2, create.y + create.height / 2);
        await page.waitForTimeout(800);
        await expect(createDialog(page), '만들기 모달 안 열림').toHaveCount(0);
        await expectStep(page, 1, { focus: false });

        await btn(bubble(page), GUIDE.next).click();
        await expectStep(page, 2);
        const explore = await mustBox(await targetOf(page, 'exploreMenu'));
        await page.mouse.click(explore.x + explore.width / 2, explore.y + explore.height / 2);
        await page.waitForTimeout(1_000);
        expect(new URL(page.url()).pathname, '탐색으로 이동하지 않음').toBe('/');
        await expectStep(page, 2, { focus: false });

        const vp = viewport(page);
        for (const [x, y] of [
            [vp.width - 10, vp.height - 10],
            [vp.width / 2, vp.height - 10],
            [10, vp.height - 10],
        ]) {
            await page.mouse.click(x, y);
        }
        await page.waitForTimeout(500);
        await expectStep(page, 2, { focus: false });
        expect(await stored(page), '어두운 곳 클릭은 기록을 남기지 않는다').toBeNull();
    });

    test('1023px: 3단계 구멍 안 "메뉴 열기"를 눌러도 서랍이 열리지 않는다', async ({ page }) => {
        await openHome(page, { width: NARROW });
        await goToStep(page, 3);
        await expectStep(page, 3);
        await page.waitForLoadState('networkidle');
        const menu = await mustBox(menuButton(page));
        await page.mouse.click(menu.x + menu.width / 2, menu.y + menu.height / 2);
        await page.waitForTimeout(800);
        await expect(drawer(page)).toHaveCount(0);
        await expect(menuButton(page)).toHaveAttribute('aria-expanded', 'false');
        await expectStep(page, 3, { focus: false });
    });

    for (const width of [WIDE, 390]) {
        test(`${width}px: 휠·키로 뒤 본문이 스크롤되지 않는다`, async ({ page }) => {
            await openHome(page, { width, height: 500 });
            await expectStep(page, 1);
            const tall = await page.evaluate(() => document.documentElement.scrollHeight - window.innerHeight);
            expect(tall, '전제: 본문이 화면보다 길다').toBeGreaterThan(100);
            const before = await scrollSum(page);
            const vp = viewport(page);
            await page.mouse.move(vp.width / 2, vp.height - 20);
            await page.mouse.wheel(0, 800);
            await page.waitForTimeout(300);
            await page.mouse.move(10, vp.height / 2);
            await page.mouse.wheel(0, 800);
            await page.waitForTimeout(300);
            for (const key of ['PageDown', 'End', 'ArrowDown', 'Space']) {
                await page.keyboard.press(key);
                await page.waitForTimeout(150);
            }
            expect(await scrollSum(page), '스크롤 양 그대로').toBe(before);
            await expect(bubble(page)).toBeVisible();
        });
    }
});

// ═════════════════════════════════════════════════════════════
// 14. 층 순서(완료 조건 14, 해석 6)
// ═════════════════════════════════════════════════════════════
test.describe('14. 알림창이 말풍선보다 위: 안내 층 < Dialog < 알림창', () => {
    test('안내 막·말풍선의 층이 만들기 Dialog·세션 만료 알림창보다 낮고 헤더보다 높다', async ({ page }) => {
        await openHome(page, { width: WIDE });
        await expectStep(page, 1, { hole: false });
        const guideZ = { overlay: await outerZ(overlay(page)), bubble: await outerZ(bubble(page)) };
        const headerZ = await outerZ(banner(page));
        await page.keyboard.press('Escape');
        await waitGuideClosed(page);

        await X.waitHydrated(createButton(page));
        await createButton(page).click();
        await expect(createDialog(page)).toBeVisible();
        const dialogZ = await outerZ(createDialog(page));
        await page.keyboard.press('Escape');
        await expect(createDialog(page)).toHaveCount(0);

        await page.goto(`/?joinStudy=${X.REACT.id}`);
        const join = X.studyDialog(page, X.REACT);
        await expect(join).toBeVisible({ timeout: 20_000 });
        await expect(btn(join, X.JOIN)).toBeEnabled({ timeout: 10_000 });
        await X.waitHydrated(btn(join, X.JOIN));
        await X.signedOut();
        await btn(join, X.JOIN).click();
        const alert = page.getByRole('alertdialog', { name: '로그인 세션이 만료되었어요', exact: true });
        await expect(alert).toBeVisible({ timeout: 10_000 });
        const alertZ = await outerZ(alert);

        const all = { ...guideZ, headerZ, dialogZ, alertZ };
        const z = (v: number | null) => v ?? Number.NaN;
        for (const [k, v] of Object.entries(all)) expect(v, `${k} 층 z-index 있음 ${JSON.stringify(all)}`).not.toBeNull();
        expect(z(guideZ.overlay), `막 > 헤더 ${JSON.stringify(all)}`).toBeGreaterThan(z(headerZ));
        expect(z(guideZ.bubble), `말풍선 < Dialog ${JSON.stringify(all)}`).toBeLessThan(z(dialogZ));
        expect(z(guideZ.overlay), `막 < Dialog ${JSON.stringify(all)}`).toBeLessThan(z(dialogZ));
        expect(z(dialogZ), `Dialog < 알림창 ${JSON.stringify(all)}`).toBeLessThan(z(alertZ));
    });
});

// ═════════════════════════════════════════════════════════════
// 15. 포커스(완료 조건 15)
// ═════════════════════════════════════════════════════════════
test.describe('15. 포커스는 말풍선 상자, Tab·Shift+Tab은 말풍선 버튼만 돈다', () => {
    async function tabNames(page: Page, key: 'Tab' | 'Shift+Tab', times: number) {
        const names: string[] = [];
        for (let i = 0; i < times; i++) {
            await page.keyboard.press(key);
            const info = await page.evaluate(() => {
                const el = document.activeElement as HTMLElement | null;
                return { tag: el?.tagName ?? '', name: (el?.textContent ?? '').trim() };
            });
            expect(info.tag, `${key} ${i + 1}번째: 버튼`).toBe('BUTTON');
            await expect(bubble(page).locator(':focus'), `${key} ${i + 1}번째: 말풍선 안`).toHaveCount(1);
            names.push(info.name);
        }
        return names;
    }

    test('1단계: 건너뛰기·다음만, 2단계: 건너뛰기·이전·다음만, 6단계: 이전·시작하기만', async ({ page }) => {
        await openHome(page);
        await expectStep(page, 1);
        expect(new Set(await tabNames(page, 'Tab', 5)), '1단계 Tab').toEqual(new Set([GUIDE.skip, GUIDE.next]));
        expect(new Set(await tabNames(page, 'Shift+Tab', 5)), '1단계 Shift+Tab').toEqual(new Set([GUIDE.skip, GUIDE.next]));

        await btn(bubble(page), GUIDE.next).click();
        await expectStep(page, 2);
        expect(new Set(await tabNames(page, 'Tab', 7)), '2단계 Tab').toEqual(new Set([GUIDE.skip, GUIDE.prev, GUIDE.next]));
        expect(new Set(await tabNames(page, 'Shift+Tab', 7)), '2단계 Shift+Tab').toEqual(new Set([GUIDE.skip, GUIDE.prev, GUIDE.next]));

        // 버튼에 포커스가 있을 때 Enter로 넘겨도 새 단계의 포커스는 말풍선 상자
        await btn(bubble(page), GUIDE.next).focus();
        await page.keyboard.press('Enter');
        await expectStep(page, 3);
        await page.keyboard.press('ArrowRight');
        await page.keyboard.press('ArrowRight');
        await page.keyboard.press('ArrowRight');
        await expectStep(page, 6);
        expect(new Set(await tabNames(page, 'Tab', 5)), '6단계 Tab').toEqual(new Set([GUIDE.prev, GUIDE.start]));
    });
});

// ═════════════════════════════════════════════════════════════
// 16. 닫힐 때 포커스(완료 조건 16 — 사이드바·서랍은 8절)
// ═════════════════════════════════════════════════════════════
test.describe('16. 자동 시작으로 연 안내가 닫히면 포커스는 "스터디 만들기"', () => {
    for (const [name, close] of [
        ['건너뛰기', (page: Page) => btn(bubble(page), GUIDE.skip).click()],
        ['Esc', (page: Page) => page.keyboard.press('Escape')],
    ] as const) {
        test(`${name}`, async ({ page }) => {
            await openHome(page);
            await expectStep(page, 1);
            await close(page);
            await waitGuideClosed(page);
            await expectFocusStays(page, createButton(page), '포커스 "스터디 만들기"');
        });
    }

    test('6단계 "시작하기"', async ({ page }) => {
        await openHome(page);
        await goToStep(page, 6);
        await btn(bubble(page), GUIDE.start).click();
        await waitGuideClosed(page);
        await expectFocusStays(page, createButton(page), '포커스 "스터디 만들기"');
    });

    test('좁은 폭 1023px 자동 시작도 "스터디 만들기"', async ({ page }) => {
        await openHome(page, { width: NARROW });
        await goToStep(page, 3);
        await page.keyboard.press('Escape');
        await waitGuideClosed(page);
        await expectFocusStays(page, createButton(page), '포커스 "스터디 만들기"');
    });
});

// ═════════════════════════════════════════════════════════════
// 17. 화면 낭독기(완료 조건 17)는 expectStep이 단계마다 본다: "6단계 중 N단계"(숨기지 않음), "N / 6"(aria-hidden),
//     설명에 "가리키는 곳:"과 대상 말. 여기서는 넓은 폭·좁은 폭의 "가리키는 곳"이 서로 다른 단계만 다시 묶어 본다.
// ═════════════════════════════════════════════════════════════
test.describe('17. 화면 낭독기: 진행 "6단계 중 N단계"와 단계마다 "가리키는 곳"', () => {
    for (const width of [WIDE, NARROW]) {
        test(`${width}px: 1~6단계 설명`, async ({ page }) => {
            await openHome(page, { width });
            for (let n = 1; n <= 6; n++) {
                if (n > 1) await page.keyboard.press('ArrowRight');
                await expectStep(page, n, { hole: false });
            }
        });
    }
});

// ═════════════════════════════════════════════════════════════
// 18. 로그아웃 뒤 다시 로그인(완료 조건 18)
// ═════════════════════════════════════════════════════════════
test.describe('18. 로그아웃 뒤 같은 기기에서 다시(다른 계정 포함) 로그인해도 자동 시작하지 않는다', () => {
    for (const [name, code] of [
        ['같은 계정', 'code-existing'],
        ['다른 계정', 'code-other'],
    ] as const) {
        test(name, async ({ page }) => {
            await openHome(page);
            await expectStep(page, 1, { hole: false });
            await btn(bubble(page), GUIDE.skip).click();
            await waitGuideClosed(page);
            await expect.poll(() => stored(page)).toBe('1');

            await page.goto('/mypage');
            const logout = page.getByRole('button', { name: '로그아웃', exact: true });
            await X.waitHydrated(logout);
            await logout.click();
            await expect(page).toHaveURL(/\/login(\?.*)?$/, { timeout: 15_000 });
            expect(await stored(page), '로그아웃해도 기록은 남는다').toBe('1');

            if (code === 'code-other') {
                await patchFakes({ user: { ...X.USER, id: 'user-9', nickname: '다른계정', coinBalance: 3 } });
            }
            await page.goto(`/auth/callback?code=${code}`);
            await expect(page).toHaveURL(`${BROWSER_URL}/`, { timeout: 15_000 });
            await expect(homeH1(page)).toBeVisible({ timeout: 20_000 });
            await expectNoGuide(page, `${name} 다시 로그인`);
        });
    }
});
