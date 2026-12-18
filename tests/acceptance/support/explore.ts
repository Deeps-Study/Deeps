import type { Locator, Page } from '@playwright/test';
import { expect } from './browser';
import { contrastRatio, toSrgb } from './color';
import { uuid } from './comment-shape.mjs';
import { BROWSER_URL } from './env';
import { EXPLORE_PATH } from './explore-shape.mjs';
import { patchFakes, readFakes, resetFakes, type BackendCall, type FakeExploreStudy, type FakeState } from './fakes';
import { studyPageResponses } from './home';

/** 이슈 #192(3-10) 스터디 탐색 테스트 셋(explore·explore-join·explore-visibility)이 함께 쓰는 데이터와 도우미 */

// ─── 문구(완료 조건과 디자인 10절 확정) ──────────────────────────
export const PAGE = '/explore';
export const MENU = '탐색';
export const DESC = '방장이 공개한 스터디를 찾아 참여해 보세요.';
export const SEARCH_NAME = '스터디 검색';
export const SEARCH_HINT = '제목이나 태그로 찾기';
export const SEARCH = '검색';
export const CLEAR = '검색어 지우기';
export const SHOW_ALL = '전체 보기';
export const MORE = '더 보기';
export const BUSY = '불러오는 중…';
export const RETRY = '다시 시도';
export const LIST_NAME = '스터디 목록';
export const LOADING = '탐색 목록을 불러오는 중';
export const FAILED = '탐색 목록을 불러오지 못했어요.';
export const MORE_FAILED = '목록을 더 불러오지 못했어요. 잠시 후 다시 시도해 주세요.';
export const EMPTY = '아직 공개된 스터디가 없어요.';
export const EMPTY_2 = '방장이라면 스터디 설정에서 ‘탐색에 공개’를 켤 수 있어요.';
export const noMatch = (q: string) => `‘${q}’에 맞는 스터디가 없어요.`;
export const S_FOUND = (n: number) => `스터디 ${n}개를 불러왔어요.`;
export const S_NO_MATCH = '검색 결과가 없어요.';
export const S_NONE = '공개된 스터디가 없어요.';
export const MEMBER = '참여 중';
export const FULL = '모집 완료';
export const BEFORE = '시작 전';
export const PRIVATE = '비공개';
export const JOIN = '스터디 입장하기';
export const ENTER = '입장하기';
export const CLOSE = '닫기';
export const LOGIN = '로그인';

export const LIST_KEY = `GET ${EXPLORE_PATH}`;

// ─── 데이터 ────────────────────────────────────────────────────
/** 만든 시각이 n시간 앞인 탐색 목록 행(n이 작을수록 먼저 나온다) */
export function row(n: number, o: Partial<FakeExploreStudy> & { title: string }): FakeExploreStudy {
    return {
        id: uuid(19200 + n),
        description: '함께 읽고 문제를 내는 스터디 (테스트)',
        tags: ['cs'],
        startDate: '2020-03-02',
        endDate: '2099-06-30',
        status: 'IN_PROGRESS',
        currentMemberCount: 3,
        maxMemberCount: 8,
        isMember: false,
        hasPassword: false,
        createdAt: new Date(Date.UTC(2026, 0, 31) - n * 3_600_000).toISOString(),
        ...o,
    };
}
const before = { status: 'BEFORE_START', startDate: '2099-04-01', endDate: '2099-06-30' } as const;

export const REACT = row(1, { title: '리액트 깊이 읽기 (테스트)', tags: ['react', 'typescript', 'nextjs', '훅', '상태관리'] });
export const SOON = row(2, { title: '운영체제 첫걸음 (테스트)', description: null, tags: [], ...before });
export const MINE = row(3, { title: '내가 든 네트워크 모임 (테스트)', tags: ['network'], isMember: true, currentMemberCount: 4 });
export const FILLED = row(4, { title: '자리 없는 알고리즘 모임 (테스트)', tags: ['algo'], currentMemberCount: 4, maxMemberCount: 4 });
export const MINE_FILLED = row(5, { title: '내가 든 꽉 찬 모임 (테스트)', tags: ['db'], isMember: true, currentMemberCount: 5, maxMemberCount: 5 });
export const SOON_FILLED = row(6, { title: '곧 시작하는 꽉 찬 모임 (테스트)', tags: ['React Native'], currentMemberCount: 2, maxMemberCount: 2, ...before });
export const SOON_MINE = row(7, { title: '내가 든 곧 시작할 모임 (테스트)', tags: ['ux'], isMember: true, ...before });
/** 비밀번호가 있는 스터디(BASE에는 넣지 않는다) */
export const SECRET = row(8, { title: '비밀번호가 있는 모임 (테스트)', tags: ['secret'], hasPassword: true });
/** 백엔드가 주는 순서 */
export const BASE = [REACT, SOON, MINE, FILLED, MINE_FILLED, SOON_FILLED, SOON_MINE];
export const titles = (rows: { title: string }[]) => rows.map((r) => r.title);

export const fillers = (count: number, o: Partial<FakeExploreStudy> = {}) =>
    Array.from({ length: count }, (_, i) => row(100 + i, { title: `채움 스터디 ${String(i + 1).padStart(3, '0')} (테스트)`, ...o }));

/** 미리보기(GET /studies/:id/preview) 응답 */
export const previewOf = (r: FakeExploreStudy, o: object = {}) => ({
    id: r.id,
    title: r.title,
    description: r.description,
    tags: r.tags,
    startDate: r.startDate,
    endDate: r.endDate,
    status: r.status,
    currentMemberCount: r.currentMemberCount,
    maxMemberCount: r.maxMemberCount,
    hasPassword: r.hasPassword ?? false,
    hostId: 'user-2',
    ...o,
});
export const previewPath = (r: { id: string }) => `/studies/${r.id}/preview`;
export const joinPath = (r: { id: string }) => `/studies/${r.id}/members`;

export const USER = {
    id: 'user-1',
    nickname: 'tester',
    image: null,
    accounts: [{ provider: 'google', email: 'tester@example.com' }],
    attendance: [],
};

export function exploreFakes(rows: FakeExploreStudy[] = BASE, extra: Partial<FakeState> = {}): Partial<FakeState> {
    const responses: Record<string, unknown> = {};
    for (const r of rows) Object.assign(responses, studyPageResponses(previewOf(r)), { [previewPath(r)]: previewOf(r) });
    return {
        codes: { 'code-existing': { accessToken: 'access-e2e', refreshToken: 'refresh-e2e', nickname: 'tester', isNewUser: false } },
        redis: { 'token:refresh-e2e': 'access-e2e' },
        accessTokens: ['access-e2e'],
        studies: [],
        user: USER,
        explore: true,
        exploreStudies: rows,
        ...extra,
        responses: { ...responses, ...(extra.responses ?? {}) },
    };
}

// ─── 열기 ──────────────────────────────────────────────────────
export const signIn = (page: Page) =>
    page.context().addCookies([{ name: 'refresh_token', value: 'refresh-e2e', url: BROWSER_URL }]);
/** 화면을 연 뒤 세션이 끝난 상황 */
export const signedOut = () =>
    patchFakes({ redis: { 'token:refresh-e2e': null }, accessTokens: [], refreshTokens: {}, rejectStatus: 401 });

/** 앱이 입력을 처리할 준비가 됐는지(하이드레이션 전 입력은 사라진다) */
export async function waitHydrated(locator: Locator) {
    await expect
        .poll(() => locator.first().evaluate((el) => Object.keys(el).some((k) => k.startsWith('__react'))), {
            message: '하이드레이션',
            timeout: 20_000,
        })
        .toBe(true);
}

export interface OpenOptions {
    rows?: FakeExploreStudy[];
    extra?: Partial<FakeState>;
    /** 주소의 검색어 */
    q?: string;
    width?: number;
}
export async function openExplore(page: Page, { rows = BASE, extra = {}, q, width = 1280 }: OpenOptions = {}) {
    await resetFakes(exploreFakes(rows, extra));
    await page.setViewportSize({ width, height: 900 });
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await signIn(page);
    await page.goto(q === undefined ? PAGE : `${PAGE}?q=${encodeURIComponent(q)}`);
    await expect(h1(page)).toBeVisible({ timeout: 15_000 });
    await waitHydrated(searchInput(page));
}
/** 목록을 열고 카드 제목이 expected와 같아질 때까지 */
export async function openList(page: Page, o: OpenOptions & { expected?: string[] } = {}) {
    await openExplore(page, o);
    await expectCards(page, o.expected ?? titles(o.rows ?? BASE).slice(0, 20));
}

// ─── 찾기 ──────────────────────────────────────────────────────
export const h1 = (page: Page) => page.getByRole('heading', { level: 1, name: MENU, exact: true });
/** 본문. main이 없는 화면(지금 홈)은 문서 전체다. main을 두라는 완료 조건은 없어 요구하지 않는다 */
export const main = (page: Page) => page.locator('main, body:not(:has(main))').first();
export const searchArea = (page: Page) => main(page).getByRole('search');
export const searchInput = (page: Page) => searchArea(page).getByLabel(SEARCH_NAME, { exact: true });
export const searchButton = (page: Page) => searchArea(page).getByRole('button', { name: SEARCH, exact: true });
export const clearButton = (page: Page) => searchArea(page).getByRole('button', { name: CLEAR, exact: true });
/** 카드 목록: 바로 아래 li에 제목(h2·h3)이 든 ul */
export const list = (page: Page) => main(page).locator('ul:has(> li :is(h2, h3))');
export const cards = (page: Page) => list(page).locator(':scope > li');
export const titleOf = (card: Locator) => card.locator('h2, h3').first();
export const cardOf = (page: Page, r: { title: string }) => cards(page).filter({ has: page.getByRole('heading', { name: r.title, exact: true }) });
/** 카드를 여는 요소(카드 안의 하나뿐인 버튼 또는 링크) */
export const openerIn = (card: Locator) => card.getByRole('button').or(card.getByRole('link'));
/** 카드의 "+N". 읽는 이름은 "나머지 태그: a, b"다 */
export const restTags = (page: Page, r: { title: string; tags: string[] }) =>
    cardOf(page, r).getByLabel(`나머지 태그: ${r.tags.slice(3).join(', ')}`, { exact: true });
/** "+N"의 말풍선. 다른 곳에 그려도(portal) 찾도록 화면 전체에서 본다 */
export const restBubble = (page: Page, r: { tags: string[] }) =>
    page.getByText(r.tags.slice(3).map((t) => `# ${t}`).join(' '), { exact: true });
export const opener = (page: Page, r: { title: string }) => openerIn(cardOf(page, r));
export const moreButton = (page: Page) => main(page).getByRole('button', { name: /^(더 보기|불러오는 중…)$/ });
export const text = (scope: Page | Locator, t: string) => scope.getByText(t, { exact: true }).filter({ visible: true });
export const button = (scope: Page | Locator, name: string) => scope.getByRole('button', { name, exact: true }).filter({ visible: true });
export const studyDialog = (page: Page, r: { title: string }) =>
    page.getByRole('dialog').filter({ has: page.getByRole('heading', { name: r.title, exact: true }) });
export const anyDialog = (page: Page) => page.getByRole('dialog').or(page.getByRole('alertdialog')).filter({ visible: true });
/** 그 글이 든 알림 창 */
export const notice = (page: Page, t: string) => anyDialog(page).filter({ hasText: t });

export const menuNavs = (page: Page) =>
    page.getByRole('navigation').filter({ has: page.getByRole('link', { name: '홈', exact: true }) }).filter({ visible: true });
export const menuLink = (page: Page, name: string) => menuNavs(page).getByRole('link', { name, exact: true });
export const toggles = (page: Page) => page.locator('button[aria-expanded]').filter({ visible: true });

export const cardTitles = (page: Page) =>
    cards(page).evaluateAll((lis) => lis.map((li) => (li.querySelector('h2, h3')?.textContent ?? '').replace(/\s+/g, ' ').trim()));
export async function expectCards(page: Page, expected: string[], message = '카드 제목과 차례') {
    await expect.poll(() => cardTitles(page), { message, timeout: 15_000 }).toEqual(expected);
}

/** 요소마다 나눠 읽은 글("06.30"과 "3/8명"처럼 이웃한 글이 "06.303/8명"으로 붙지 않게) */
export const spacedText = (locator: Locator) =>
    locator.evaluate((el) => {
        const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
        const out: string[] = [];
        for (let n = walker.nextNode(), last: Node | null = null; n; last = n, n = walker.nextNode()) {
            const same = last && last.parentElement === n.parentElement && n.previousSibling === last;
            if (same) out[out.length - 1] += n.textContent ?? '';
            else out.push(n.textContent ?? '');
        }
        return out.join(' ');
    });

// ─── 검색·요청 ─────────────────────────────────────────────────
/** 주소의 q(없으면 null) */
export const queryOf = (page: Page) => new URL(page.url()).searchParams.get('q');
export async function expectQuery(page: Page, q: string | null) {
    await expect.poll(() => queryOf(page), { message: '주소의 검색어', timeout: 15_000 }).toBe(q);
    expect(new URL(page.url()).pathname).toBe(PAGE);
}
export async function submitSearch(page: Page, value: string, how: 'Enter' | 'button' = 'Enter') {
    await searchInput(page).fill(value);
    await expect(searchInput(page)).toHaveValue(value);
    if (how === 'Enter') await searchInput(page).press('Enter');
    else await searchButton(page).click();
}
export const listCalls = async () => (await readFakes()).calls.filter((c) => c.method === 'GET' && c.path === EXPLORE_PATH);
export const param = (call: BackendCall, name: string) => new URLSearchParams(call.search).get(name);
/** 백엔드가 마지막 목록 요청에서 받은 검색어 */
export async function lastQuery() {
    const last = (await listCalls()).at(-1);
    return last ? param(last, 'q') : undefined;
}
export const callsTo = async (method: string, path: string) =>
    (await readFakes()).calls.filter((c) => c.method === method && c.path === path);

export function watchErrors(page: Page): string[] {
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(e.message));
    return errors;
}

// ─── 화면 읽기 알림 ─────────────────────────────────────────────
/** live 영역의 글이 바뀔 때마다 기록한다(addInitScript) */
export const LIVE_LOG = () => {
    const w = window as unknown as { __qaLive: string[] };
    const seen = new WeakMap<Element, string>();
    w.__qaLive = [];
    const sel = '[role="status"],[role="alert"],output,[aria-live]';
    const scan = () => {
        for (const el of Array.from(document.querySelectorAll(sel))) {
            if (el.parentElement?.closest(sel)) continue;
            const t = (el.textContent ?? '').replace(/\s+/g, ' ').trim();
            if (seen.get(el) === t) continue;
            seen.set(el, t);
            if (t) w.__qaLive.push(t);
        }
    };
    new MutationObserver(scan).observe(document, { subtree: true, childList: true, characterData: true, attributes: true });
};
export const liveLog = (page: Page) => page.evaluate(() => (window as unknown as { __qaLive: string[] }).__qaLive);
export const clearLiveLog = (page: Page) => page.evaluate(() => void ((window as unknown as { __qaLive: string[] }).__qaLive = []));

// ─── 포커스·색·폭 ──────────────────────────────────────────────
/** 포커스가 있고 0.5초 뒤에도 남아 있다 */
export async function expectFocusStays(locator: Locator, name: string) {
    await expect(locator, name).toBeFocused({ timeout: 10_000 });
    await locator.page().waitForTimeout(500);
    await expect(locator, `${name}(0.5초 뒤)`).toBeFocused({ timeout: 100 });
}
export async function pressOn(locator: Locator, key = 'Enter') {
    await locator.focus();
    await locator.page().keyboard.press(key);
}
export async function rect(locator: Locator) {
    const b = await locator.first().boundingBox();
    if (!b) throw new Error('요소 위치를 읽지 못함');
    return b;
}

type Rgb = [number, number, number];
/** 아래에서 위로 쌓인 바탕색을 합친다 */
function flatten(layers: string[]): Rgb {
    let out: Rgb = [255, 255, 255];
    for (const layer of layers) {
        const [r, g, b, a] = toSrgb(layer);
        out = [r * a + out[0] * (1 - a), g * a + out[1] * (1 - a), b * a + out[2] * (1 - a)];
    }
    return out;
}
const css = (c: Rgb) => `rgb(${c.join(', ')})`;
/** color를 layers 위에 놓았을 때의 대비 */
function ratioOn(color: string, layers: string[]) {
    const bg = flatten(layers);
    return contrastRatio(css(flatten([css(bg), color])), css(bg));
}

/** 글자 대비 */
export async function expectContrast(locator: Locator, name: string, min = 4.5) {
    await expect(locator.first(), name).toBeVisible();
    const { color, layers } = await locator.first().evaluate(async (el) => {
        await Promise.all(el.getAnimations().map((a) => a.finished.catch(() => undefined)));
        const layers: string[] = [];
        for (let e: Element | null = el; e; e = e.parentElement) layers.unshift(getComputedStyle(e).backgroundColor);
        return { color: getComputedStyle(el).color, layers };
    });
    const ratio = ratioOn(color, layers);
    expect(ratio, `${name} 대비 ${ratio.toFixed(2)}`).toBeGreaterThanOrEqual(min);
}

/**
 * 키보드 포커스 윤곽선이 3:1 이상이다. 윤곽선은 포커스된 요소나 그것을 감싼 카드(li 안)에 그려질 수 있다.
 * 윤곽선을 그린 요소의 사각형을 돌려준다.
 */
export async function expectRing(locator: Locator, name: string) {
    const page = locator.page();
    // 마지막 입력이 키보드여야 :focus-visible이 된다
    await page.keyboard.press('Tab');
    await locator.focus();
    const ring = await locator.evaluate(async (el) => {
        await new Promise((r) => requestAnimationFrame(() => r(undefined)));
        await Promise.all(document.getAnimations().map((a) => a.finished.catch(() => undefined)));
        for (let e: Element | null = el; e && !['UL', 'MAIN', 'FORM'].includes(e.tagName); e = e.parentElement) {
            const s = getComputedStyle(e);
            if (s.outlineStyle === 'none' || parseFloat(s.outlineWidth) < 1) continue;
            const layers: string[] = [];
            for (let p = e.parentElement; p; p = p.parentElement) layers.unshift(getComputedStyle(p).backgroundColor);
            const r = e.getBoundingClientRect();
            return { color: s.outlineColor, layers, box: { x: r.x, y: r.y, width: r.width, height: r.height } };
        }
        return null;
    });
    if (!ring) throw new Error(`${name}: 포커스 윤곽선이 없음`);
    const ratio = ratioOn(ring.color, ring.layers);
    expect(ratio, `${name}: 포커스 윤곽선 대비 ${ratio.toFixed(2)}`).toBeGreaterThanOrEqual(3);
    return ring.box;
}

/** n줄에서 말줄임된다 */
export async function expectClamped(locator: Locator, name: string, lines: number) {
    const c = await locator.first().evaluate((el) => {
        for (let e: Element | null = el; e && e.tagName !== 'LI'; e = e.parentElement) {
            const s = getComputedStyle(e);
            if (s.overflowY === 'visible') continue;
            const line = parseFloat(s.lineHeight) || parseFloat(s.fontSize) * 1.5;
            return { lines: Math.round(e.getBoundingClientRect().height / line), clipped: e.scrollHeight > e.clientHeight + 1, clamp: s.webkitLineClamp };
        }
        return null;
    });
    expect(c, `${name}: ${lines}줄 말줄임`).toEqual({ lines, clipped: true, clamp: String(lines) });
}

/**
 * scope 안에서 화면이나 scope 밖으로 가로로 나간 것(없으면 빈 배열). 보이는 글과 조작 요소를 본다.
 * 말줄임처럼 조상이 잘라 주는 글은 그 조상의 상자로 본다. 화면 읽기 전용 글은 뺀다.
 */
export function overflowing(scope: Locator): Promise<string[]> {
    return scope.first().evaluate((root) => {
        const vw = document.documentElement.clientWidth;
        const outer = root.getBoundingClientRect();
        const left = Math.max(0, outer.left) - 0.5;
        const right = Math.min(vw, outer.right) + 0.5;
        const out: string[] = [];
        if (document.documentElement.scrollWidth > vw) out.push(`문서 ${document.documentElement.scrollWidth} > ${vw}`);
        if (outer.left < -0.5 || outer.right > vw + 0.5) out.push(`상자 ${outer.left}~${outer.right}`);
        const srOnly = (start: Element) => {
            for (let e: Element | null = start; e && e !== root; e = e.parentElement) {
                const s = getComputedStyle(e);
                if (s.display === 'none' || s.visibility === 'hidden' || /inset\(50%\)/.test(s.clipPath) || /rect\(0/.test(s.clip)) return true;
            }
            return false;
        };
        const check = (what: string, boxes: DOMRect[], host: Element) => {
            let rects = boxes.filter((r) => r.width >= 2 && r.height >= 2);
            if (rects.length === 0 || srOnly(host)) return;
            for (let e: Element | null = host; e && e !== root; e = e.parentElement) {
                if (getComputedStyle(e).overflowX !== 'visible') rects = [e.getBoundingClientRect()];
            }
            const bad = rects.find((r) => r.left < left || r.right > right);
            if (bad) out.push(`${what} ${bad.left.toFixed(1)}~${bad.right.toFixed(1)}`);
        };
        const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
        for (let n = walker.nextNode(); n; n = walker.nextNode()) {
            const t = (n.textContent ?? '').trim();
            if (!t || !n.parentElement) continue;
            const range = document.createRange();
            range.selectNodeContents(n);
            check(`글 "${t.slice(0, 16)}"`, Array.from(range.getClientRects()), n.parentElement);
        }
        for (const el of Array.from(root.querySelectorAll('input, textarea, button, a, li, p, h1, h2, h3'))) {
            check(`${el.tagName} "${(el.getAttribute('aria-label') ?? el.textContent ?? '').trim().slice(0, 16)}"`, [el.getBoundingClientRect()], el);
        }
        return out;
    });
}
export async function expectFits(scope: Locator, name: string) {
    await expect(scope.first(), name).toBeVisible();
    expect(await overflowing(scope), `${name}: 가로 넘침`).toEqual([]);
}

/** 로그인 화면에서 로그인하고 돌아온다 */
export async function loginBack(page: Page) {
    await expect(page).toHaveURL((url) => url.origin === BROWSER_URL && url.pathname === '/login', { timeout: 15_000 });
    await page.getByRole('button', { name: 'Google로 계속하기', exact: true }).click();
    await expect(page.getByRole('heading', { name: 'fake oauth start' })).toBeVisible();
    await page.goto('/auth/callback?code=code-existing');
}

/** 긴 글(조건 25): 띄어쓰기 없는 제목 100자, 설명, 태그 */
export const LONG = row(0, {
    title: `${'가나다라마바사아자차'.repeat(9)}긴제목은(테스트)끝`,
    description: `${'abcdefghij'.repeat(24)}끝`,
    tags: [`${'longtagname'.repeat(8)}`, `${'긴태그이름'.repeat(12)}`, 'css', 'html'],
});
