// 이슈 #190(개편 3차 3-9): 프로필 이미지 바꾸기와 프로필 모달 인수 테스트(구현 전에 완료 조건만 보고 씀)
//
// 근거: 이슈 #190 완료 조건 1~24와 "누를 수 있는 곳" 표·디자인 결정 댓글, docs/stage3-9-design.md(접근성 이름·배치·포커스·320px),
// 백엔드 API 모양 deeps-server#62. 요청·응답 모양은 support/profile-image-shape.mjs 한 곳에 있다.
// 새 BFF 두 경로의 로그인 확인은 auth-matrix.spec.ts에도 있다. 조건 25(의존성·전체 검사·CI)는 이 파일 밖이다.
// 조건 24의 "다른 화면의 글자색은 그대로"는 기존 polish.spec.ts(메타 글 [M4~M6]·[Q7] 등)와 design-tokens.spec.ts(토큰 값)가 지킨다.
//
// 가짜 백엔드: imageEditable을 켜면 GET /users/me에 신호를 넣고 PUT·DELETE /users/me/image를 흉내 낸다. 끄면(기본) 옛 백엔드다.
// 프로필 모달 시험은 모두 끈 채로 한다(조건 20: 새 백엔드 없이도 동작).
// 이미지: 올린 이미지 주소(IMAGE_HOST)는 브라우저가 그 주소로 직접 읽을 때만 돌려준다. /_next/image를 거치면 앱 서버의 실제 응답을 쓴다
// (허용하지 않은 주소라 실패한다). 소셜 사진은 지금처럼 /_next/image 경유도 가짜 PNG로 돌려준다.
//
// QA가 정한 해석(팀장 확인 필요):
// 1. 아바타는 정한 크기(28·64·96px, ±1)의 원(반지름이 폭의 절반)이고, 그 안에 실제로 읽힌 img 또는 닉네임 첫 글자가 있다.
//    "찌그러지지 않음"은 가로 300·세로 100 이미지의 object-fit이 cover인 것이다.
// 2. "읽는 중 표시"(4)는 올리는 동안 버튼 아이콘 모양이 바뀌고, 움직임 줄이기가 아니면 버튼 안에서 끝없는 애니메이션이 도는 것이다.
//    올리는 중에는 버튼을 눌러도 파일 창이 열리지 않고, "기본 이미지로 바꾸기"를 눌러도 모달이 열리지 않는다(디자인 2-1).
// 3. "같은 파일이라도 다시 올린다"(6): Playwright는 같은 파일을 골라도 늘 change를 보낸다. 실제 브라우저는 값이 남아 있으면 보내지 않으므로
//    고른 뒤 입력칸 값이 비어 있는지도 함께 본다.
// 4. 413은 앱 앞단(배포 환경)이 JSON이 아닌 글로 줄 수 있어 글 본문으로 흉내 낸다. 네트워크 오류는 브라우저 요청을 끊는다.
//    기본 이미지로 바꾸기의 실패는 백엔드 message가 있어도 조건 6의 "그 밖의 실패" 문구다(조건 8 글 그대로).
// 5. 401은 화면을 연 뒤 세션을 지우고 요청해 "로그인 세션이 만료되었어요"가 보이는 것이다.
// 6. 모달 내용(14)은 모달의 모든 글(숨은 글 포함)이 첫 글자(이미지가 없을 때)와 닉네임뿐이고 누를 것이 "닫기" 하나인 것이다.
// 7. "새 요청 없음"(16)은 여닫는 동안 /api/ 요청이 없고 주소가 그대로인 것이다.
// 8. "헤더에 가려지지 않음"은 헤더 가운데와 닫기 버튼 가운데에서 맨 위에 있는 요소가 헤더가 아닌 것이다. 낮은 화면(높이 240px)에서 본다.
// 9. 탈퇴한 사람은 문제 상세·목록의 creator가 null인 것이다(백엔드 deeps.service). 글이 있는지는 보지 않고 프로필 버튼이 없는 것만 본다.
// 10. 멤버 관리 320px 두 줄·640px 한 줄은 닉네임과 위임 버튼의 세로 위치로 본다. 12자 닉네임은 320px에서 말줄임 없이 다 보인다(디자인 7-1).
// 11. 문제 이미지 크기 안내(23)는 정한 문구가 없어 보이는 글에 "4MB"가 있고 "5MB"가 없는 것으로 본다.
// 12. BFF에서 백엔드 message가 없을 때의 문구는 정하지 않아 한국어 글이 있는지만 본다.
import type { Locator, Page } from '@playwright/test';
import { test, expect } from './support/browser';
import { BROWSER_URL } from './support/env';
import { patchFakes, readFakes, resetFakes, type FakeAnswer, type FakeComment, type FakeMyAnswer, type FakeState, type MultipartBody } from './support/fakes';
import { IMAGE_FIELD, IMAGE_HOST, IMAGE_LIMIT, IMAGE_MSG, IMAGE_PATH, uploadedUrl } from './support/profile-image-shape.mjs';
import { fakeComment, uuid } from './support/comment-shape.mjs';
import { F, quizTypeRaw } from './support/quiz-shape.mjs';
import { anyShown, sectionOf } from './support/study';
import { choiceCard, oxCard, submissionsCard } from './support/submissions';
import { contrastRatio, toSrgb } from './support/color';
import { expectSessionExpiredOnTop } from './support/session-expired';

// ─── 문구 ──────────────────────────────────────────────────────
const CHANGE = '프로필 이미지 바꾸기';
const RESET = '기본 이미지로 바꾸기';
const UPLOADING = '이미지를 올리는 중';
const CHANGED_TOAST = '프로필 이미지를 바꿨어요.';
const TYPE_ERROR = 'JPG, PNG, WEBP 이미지만 올릴 수 있어요.';
const SIZE_ERROR = '4MB 이하 이미지만 올릴 수 있어요.';
const FAILED = '이미지를 바꾸지 못했어요. 잠시 후 다시 시도해 주세요.';
const RESET_TITLE = '기본 이미지로 바꿀까요?';
const RESET_DESC = '지금 이미지는 지워지고 닉네임 첫 글자가 보여요. 되돌릴 수 없어요.';
const RESET_OK = '바꾸기';
const RESETTING = '바꾸는 중…';
const RESET_TOAST = '기본 이미지로 바꿨어요.';
const CANCEL = '취소';
const CLOSE = '닫기';
const SESSION_EXPIRED = '로그인 세션이 만료되었어요';
const LATE_TAG = '마감 후 풀이';

// ─── 시간·경로 ─────────────────────────────────────────────────
const MIN = 60 * 1000;
const HOUR = 60 * MIN;
const DAY = 24 * HOUR;
const iso = (ms: number) => new Date(Date.now() + ms).toISOString();
const kstDate = (ms: number) => new Date(Date.now() + ms + 9 * HOUR).toISOString().slice(0, 10);
const S = 'study-1';
const Q = 'deeps-1';
const Q_ONGOING = 'deeps-2';
const STUDY = `/study/${S}`;
const QUIZ = `${STUDY}/quiz/${Q}`;
const tabUrl = (name: string) => `${STUDY}?tab=${encodeURIComponent(name)}`;
const IMAGE_API = '/api/users/me/image';
const PUT_KEY = `PUT ${IMAGE_PATH}`;
const DELETE_KEY = `DELETE ${IMAGE_PATH}`;

// ─── 사람 ──────────────────────────────────────────────────────
type Who = { id: string; nickname: string };
const ME: Who = { id: 'user-1', nickname: '서연 (테스트)' };
const HOST: Who = { id: 'user-2', nickname: '민지 (테스트)' };
const A: Who = { id: 'user-3', nickname: '준호 (테스트)' };
const B: Who = { id: 'user-4', nickname: '하린 (테스트)' };
/** 12자 */
const LONG: Who = { id: 'user-3', nickname: '가나다라마바 (테스트)' };
const EMAIL = 'seoyeon@example.com';
const profileName = (who: Who) => `${who.nickname} 프로필 보기`;

// ─── 이미지 ────────────────────────────────────────────────────
const imageOf = (who: Who) => `https://${IMAGE_HOST}/people/${who.id}.webp`;
const SOCIAL = 'https://lh3.googleusercontent.com/a/qa-social-photo';
/** 64×64 PNG(1×1이면 /_next/image 경유 때 고유 크기가 0으로 계산됨, polish.spec.ts) */
const PNG64 = Buffer.from(
    'iVBORw0KGgoAAAANSUhEUgAAAEAAAABACAIAAAAlC+aJAAAAeklEQVR4nO3PUQkAIBTAwBfKJpY0piH8OITBAtxmnf11wwUNaEEDWtCAFjSgBQ1oQQNa0IAWNKAFDWhBA1rQgBY0oAUNaEEDWtCAFjSgBQ1oQQNa0IAWNKAFDWhBA1rQgBY0oAUNaEEDWtCAFjSgBQ1oQQNa0IAWPHYBBrnxD48u11wAAAAASUVORK5CYII=',
    'base64',
);
/** 가로로 긴 이미지(300×100) */
const WIDE_SVG = '<svg xmlns="http://www.w3.org/2000/svg" width="300" height="100"><rect width="300" height="100" fill="#10b981"/></svg>';

type PickFile = { name: string; mimeType: string; buffer: Buffer };
/** 앞부분이 그 형식인 size 바이트 파일. PNG는 실제로 읽히는 이미지(뒤는 0으로 채움): 문제 편집기가 올린 뒤 파일을 이미지로 읽는다 */
function imageFile(kind: 'png' | 'jpeg' | 'webp' = 'png', size = 64): PickFile {
    const head = { png: PNG64, jpeg: Buffer.from('ffd8ffe000104a4649460001', 'hex'), webp: Buffer.from('524946463000000057454250', 'hex') }[kind];
    const bytes = Buffer.alloc(Math.max(size, head.length));
    head.copy(bytes);
    return { name: `photo.${kind === 'jpeg' ? 'jpg' : kind}`, mimeType: `image/${kind}`, buffer: bytes };
}

/** 이미지 주소를 돌려준다. broken이면 그 주소는 404 */
async function serveImages(page: Page, broken: (url: string) => boolean = () => false) {
    const asked: string[] = [];
    await page.route(
        (url) => url.hostname === IMAGE_HOST,
        (route) => {
            const url = route.request().url();
            asked.push(url);
            return broken(url) ? route.fulfill({ status: 404, body: '' }) : route.fulfill({ status: 200, contentType: 'image/svg+xml', body: WIDE_SVG });
        },
    );
    await page.route(
        (url) => url.href.includes('qa-social-photo'),
        (route) => route.fulfill({ status: 200, contentType: 'image/png', body: PNG64 }),
    );
    return asked;
}

// ─── 공통 도우미 ───────────────────────────────────────────────
const signIn = (page: Page) => page.context().addCookies([{ name: 'refresh_token', value: 'refresh-e2e', url: BROWSER_URL }]);
const session = { redis: { 'token:refresh-e2e': 'access-e2e' }, accessTokens: ['access-e2e'] };
const dropSession = () => patchFakes({ redis: { 'token:refresh-e2e': null }, accessTokens: [], refreshTokens: {}, rejectStatus: 401 });
const nest = (status: number, message?: string) => ({
    status,
    body: message === undefined ? { statusCode: status } : { statusCode: status, message, error: 'Error' },
});
const text = (scope: Page | Locator, t: string) => scope.getByText(t, { exact: true }).filter({ visible: true });
const button = (scope: Page | Locator, name: string) => scope.getByRole('button', { name, exact: true });
const anyProfileButton = (scope: Page | Locator) => scope.getByRole('button', { name: /프로필 보기$/ });
const squash = (t: string) => t.replace(/\s+/g, '');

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
async function expectToast(page: Page, t: string) {
    await expect.poll(() => anyShown(page.getByText(t, { exact: true })), { message: `토스트 "${t}"`, timeout: 10_000 }).toBe(true);
}
/** 포커스가 있고 0.5초 뒤에도 남아 있다(늦게 body로 빠지는 결함) */
async function expectFocusStays(locator: Locator, name: string) {
    await expect(locator, name).toBeFocused({ timeout: 10_000 });
    await locator.page().waitForTimeout(500);
    await expect(locator, `${name}(0.5초 뒤)`).toBeFocused({ timeout: 100 });
}
function watchErrors(page: Page) {
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(e.message));
    return errors;
}
/** 브라우저가 보낸 /api/ 요청 */
function watchApi(page: Page) {
    const seen: string[] = [];
    page.on('request', (r) => {
        const u = new URL(r.url());
        if (u.origin === BROWSER_URL && u.pathname.startsWith('/api/')) seen.push(`${r.method()} ${u.pathname}`);
    });
    return seen;
}
const pageOverflow = (page: Page) =>
    page.evaluate(() => Math.max(document.documentElement.scrollWidth, document.body.scrollWidth) - window.innerWidth);
/** inner가 outer의 좌우 안에 있다 */
async function expectWithin(inner: Locator, outer: Locator, name: string) {
    const i = await rect(inner);
    const o = await rect(outer);
    expect(i.x, `${name} 왼쪽`).toBeGreaterThanOrEqual(o.x - 0.5);
    expect(i.x + i.width, `${name} 오른쪽`).toBeLessThanOrEqual(o.x + o.width + 0.5);
}

let markSeq = 0;
/** anchor에서 찾은 요소에 표시를 달아 다시 찾는다 */
async function mark(page: Page, anchor: Locator, find: (el: Element) => Element | null, what: string): Promise<Locator> {
    const key = `qa-pf-${++markSeq}`;
    await expect(anchor.first(), what).toBeAttached({ timeout: 10_000 });
    const handle = await anchor.first().evaluateHandle(find);
    const ok = await handle.evaluate((el, key) => {
        if (!(el instanceof Element)) return false;
        el.setAttribute('data-qa-pf', key);
        return true;
    }, key);
    expect(ok, `${what}을(를) 찾지 못함`).toBe(true);
    return page.locator(`[data-qa-pf="${key}"]`);
}
/** 위로 올라가 처음 만나는, 테두리와 둥근 모서리가 있는 요소(Card) */
const borderedAncestor = (el: Element): Element | null => {
    for (let e = el.parentElement; e && e !== document.body; e = e.parentElement) {
        const s = getComputedStyle(e);
        if (parseFloat(s.borderTopWidth) > 0 && parseFloat(s.borderTopLeftRadius) > 0) return e;
    }
    return null;
};

/** 해석 1: scope 안 size px 원. 보이는 img(없으면 null)와 글, 가운데 좌표 */
const avatarLook = (scope: Locator, size: number) =>
    scope.first().evaluate((root, size) => {
        for (const el of [root, ...Array.from(root.querySelectorAll('*'))]) {
            const r = el.getBoundingClientRect();
            const s = getComputedStyle(el);
            const radius = parseFloat(s.borderTopLeftRadius);
            const round = s.borderTopLeftRadius.endsWith('%') ? radius >= 50 : radius >= size / 2 - 1;
            if (Math.abs(r.width - size) > 1 || Math.abs(r.height - size) > 1 || !round || el.tagName === 'BUTTON') continue;
            const imgs = el.tagName === 'IMG' ? [el as HTMLImageElement] : Array.from(el.querySelectorAll('img'));
            const shown = imgs.find((i) => i.getBoundingClientRect().width > 0 && getComputedStyle(i).visibility !== 'hidden') ?? null;
            return {
                text: (el as HTMLElement).innerText.trim(),
                x: r.x + r.width / 2,
                y: r.y + r.height / 2,
                img: shown
                    ? {
                          src: decodeURIComponent(shown.currentSrc || shown.src),
                          loaded: shown.complete && shown.naturalWidth > 0,
                          fit: getComputedStyle(shown).objectFit,
                          w: Math.round(shown.getBoundingClientRect().width),
                          h: Math.round(shown.getBoundingClientRect().height),
                      }
                    : null,
            };
        }
        return null;
    }, size);

async function expectImage(scope: Locator, size: number, url: string, what: string) {
    await expect
        .poll(
            async () => {
                const look = await avatarLook(scope, size);
                return look?.img ? { src: look.img.src.includes(url), loaded: look.img.loaded } : look;
            },
            { message: `${what}: ${size}px 아바타에 ${url}`, timeout: 10_000 },
        )
        .toEqual({ src: true, loaded: true });
}
async function expectInitial(scope: Locator, size: number, nickname: string, what: string) {
    await expect
        .poll(
            async () => {
                const look = await avatarLook(scope, size);
                return look && { text: look.text, img: look.img };
            },
            { message: `${what}: ${size}px 첫 글자`, timeout: 10_000 },
        )
        .toEqual({ text: nickname[0], img: null });
}

/** 대비: prop 색과 조상 바탕(글자는 자신부터, 윤곽선은 부모부터) */
async function contrastOf(locator: Locator, prop: 'color' | 'outlineColor' = 'color'): Promise<number> {
    const { color, layers } = await locator.first().evaluate(async (el, prop) => {
        await Promise.all(el.getAnimations().map((a) => a.finished.catch(() => undefined)));
        const layers: string[] = [];
        for (let e: Element | null = prop === 'color' ? el : el.parentElement; e; e = e.parentElement) layers.push(getComputedStyle(e).backgroundColor);
        return { color: (getComputedStyle(el) as unknown as Record<string, string>)[prop], layers: layers.reverse() };
    }, prop);
    let [r, g, b] = [255, 255, 255];
    for (const layer of layers) {
        const [lr, lg, lb, la] = toSrgb(layer);
        [r, g, b] = [lr * la + r * (1 - la), lg * la + g * (1 - la), lb * la + b * (1 - la)];
    }
    const [cr, cg, cb, ca] = toSrgb(color);
    expect(ca, `색이 불투명해야 함(${color})`).toBeGreaterThan(0);
    return contrastRatio(`rgb(${cr * ca + r * (1 - ca)}, ${cg * ca + g * (1 - ca)}, ${cb * ca + b * (1 - ca)})`, `rgb(${r}, ${g}, ${b})`);
}
async function expectContrast(locator: Locator, name: string, min = 4.5) {
    await expect(locator.first(), name).toBeAttached();
    const ratio = await contrastOf(locator);
    expect(ratio, `${name} 대비 ${ratio.toFixed(2)}`).toBeGreaterThanOrEqual(min);
}
/** 키보드 포커스 윤곽선이 있고 바탕과 3:1 이상 */
async function expectFocusRing(page: Page, locator: Locator, name: string) {
    await page.keyboard.press('Shift');
    await locator.first().focus();
    const s = await locator.first().evaluate((el) => {
        const c = getComputedStyle(el);
        return { style: c.outlineStyle, width: parseFloat(c.outlineWidth), visible: el.matches(':focus-visible') };
    });
    expect(s.visible && s.style !== 'none' && s.width >= 2, `${name} 포커스 윤곽선 ${JSON.stringify(s)}`).toBe(true);
    const ratio = await contrastOf(locator, 'outlineColor');
    expect(ratio, `${name} 윤곽선 대비 ${ratio.toFixed(2)}`).toBeGreaterThanOrEqual(3);
}

/** BFF 요청을 붙잡아 둔다. release()를 부르면 보낸다 */
async function holdRequests(page: Page, method: string, pathname: string) {
    let release!: () => void;
    const gate = new Promise<void>((r) => (release = r));
    const held: string[] = [];
    await page.route(
        (url) => url.pathname === pathname,
        async (route) => {
            if (route.request().method() !== method) return route.fallback();
            held.push(route.request().url());
            await gate;
            await route.fallback();
        },
    );
    return { held, release };
}
const backendCalls = async (method: string, p: string) => (await readFakes()).calls.filter((c) => c.method === method && c.path === p);
const uploads = async () => (await backendCalls('PUT', IMAGE_PATH)).map((c) => (c.body as MultipartBody).multipart);

test.use({ actionTimeout: 5_000 });

// ═════════════════════════════════════════════════════════════
// 마이페이지: 이미지 바꾸기(1~6), 기본 이미지로(7·8)
// ═════════════════════════════════════════════════════════════
interface MyOptions {
    image?: string | null;
    editable?: boolean;
    nickname?: string;
    extra?: Partial<FakeState>;
}
const userOf = (nickname = ME.nickname, image: string | null = imageOf(ME)) => ({
    id: ME.id,
    nickname,
    image,
    accounts: [{ provider: 'google', email: EMAIL }],
    attendance: [],
    coinBalance: 24,
});
const myFakes = ({ image = imageOf(ME), editable = true, nickname = ME.nickname, extra = {} }: MyOptions = {}): Partial<FakeState> => ({
    ...session,
    studies: [],
    user: userOf(nickname, image),
    usersBackend: true,
    takenNicknames: [nickname],
    coins: true,
    imageEditable: editable,
    ...extra,
});

const nameHeading = (page: Page, nickname = ME.nickname) => page.getByRole('heading', { level: 2, name: nickname, exact: true }).filter({ visible: true });
const changeButton = (page: Page) => button(page, CHANGE);
const resetButton = (page: Page) => button(page, RESET);
const fileInput = (page: Page) => page.locator('input[type="file"]');
const headerProfile = (page: Page) => page.getByRole('banner').locator('a[href="/mypage"]').filter({ visible: true });
const resetDialog = (page: Page) => page.getByRole('dialog', { name: RESET_TITLE, exact: true });
const okButton = (d: Locator) => d.getByRole('button', { name: /^(바꾸기|바꾸는 중…)$/ });
const uploadingShown = (page: Page) =>
    page.evaluate((t) => Array.from(document.querySelectorAll('[role="status"], output, [aria-live="polite"]')).some((el) => (el.textContent ?? '').includes(t)), UPLOADING);

/** 마이페이지를 열고 프로필 카드를 돌려준다 */
async function openMypage(page: Page, o: MyOptions = {}, width = 1280): Promise<Locator> {
    await resetFakes(myFakes(o));
    await page.setViewportSize({ width, height: 900 });
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await signIn(page);
    await page.goto('/mypage');
    await expect(nameHeading(page, o.nickname)).toBeVisible({ timeout: 15_000 });
    await waitHydrated(button(page, '닉네임 수정'));
    return mark(page, nameHeading(page, o.nickname), borderedAncestor, '프로필 카드');
}
/** 이미지 바꾸기 버튼으로 파일을 고른다 */
async function pick(page: Page, file: PickFile | PickFile[]) {
    const [chooser] = await Promise.all([page.waitForEvent('filechooser'), changeButton(page).click()]);
    await chooser.setFiles(file);
}
async function openReset(page: Page) {
    await resetButton(page).click();
    const d = resetDialog(page);
    await expect(d).toBeVisible();
    return d;
}

test.describe('1·20. 이미지 바꾸기 버튼은 imageEditable이 true일 때만', () => {
    test('true: 아바타 오른쪽 아래에 버튼 하나, type="button"', async ({ page }) => {
        await serveImages(page);
        const card = await openMypage(page);
        const btn = button(card, CHANGE);
        await expect(btn).toHaveCount(1);
        await expect(btn).toBeVisible();
        await expect(btn).toHaveAttribute('type', 'button');
        await expectImage(card, 64, imageOf(ME), '프로필 카드');
        const avatar = (await avatarLook(card, 64))!;
        const b = await rect(btn);
        const [bx, by] = [b.x + b.width / 2, b.y + b.height / 2];
        expect(bx > avatar.x && by > avatar.y, `오른쪽 아래 ${JSON.stringify([bx, by, avatar.x, avatar.y])}`).toBe(true);
        expect(Math.max(bx - avatar.x, by - avatar.y), '아바타 가장자리에 붙음').toBeLessThanOrEqual(40);
        await expect(anyProfileButton(page), '마이페이지에는 프로필 보기 버튼이 없음(12)').toHaveCount(0);
    });

    for (const [name, o] of [
        ['필드 없음(옛 백엔드)', { editable: false }],
        ['false', { editable: false, extra: { user: { ...userOf(), imageEditable: false } } }],
    ] as [string, MyOptions][]) {
        test(`${name}: 두 버튼·파일 입력칸이 없고 카드는 그대로, 화면 오류 없음`, async ({ page }) => {
            const errors = watchErrors(page);
            await serveImages(page);
            const card = await openMypage(page, o);
            await expectImage(card, 64, imageOf(ME), '프로필 카드');
            await expect(text(card, EMAIL)).toBeVisible();
            await expect(changeButton(page)).toHaveCount(0);
            await expect(resetButton(page)).toHaveCount(0);
            await expect(fileInput(page)).toHaveCount(0);
            await expect(card.getByRole('button')).toHaveCount(0);
            await expect(card.getByRole('alert')).toHaveCount(0);
            expect(errors).toEqual([]);
        });
    }

    test('닉네임을 바꾼 뒤에도(저장 응답에는 신호가 없음) 두 버튼과 이미지가 그대로다', async ({ page }) => {
        await serveImages(page);
        const card = await openMypage(page);
        await expect(changeButton(page)).toHaveCount(1);
        await button(page, '닉네임 수정').click();
        await page.getByRole('textbox', { name: '닉네임', exact: true }).fill('새이름테스트');
        await expect(button(page, '닉네임 저장')).toBeEnabled({ timeout: 10_000 });
        await button(page, '닉네임 저장').click();
        await expect(nameHeading(page, '새이름테스트')).toBeVisible({ timeout: 10_000 });
        await expect(changeButton(page)).toHaveCount(1);
        await expect(resetButton(page)).toHaveCount(1);
        await expectImage(card, 64, imageOf(ME), '프로필 카드');
    });
});

test.describe('2. 파일 선택 창', () => {
    test('버튼이 창을 열고 JPG·PNG·WEBP 하나만 고르게 한다. 취소하면 아무 일도 없다. 키보드로도 열린다', async ({ page }) => {
        await serveImages(page);
        const card = await openMypage(page);
        const api = watchApi(page);
        const [chooser] = await Promise.all([page.waitForEvent('filechooser'), changeButton(page).click()]);
        expect(chooser.isMultiple(), '한 파일').toBe(false);
        const accept = ((await fileInput(page).getAttribute('accept')) ?? '').split(',').map((t) => t.trim().toLowerCase()).filter(Boolean);
        for (const t of ['image/jpeg', 'image/png', 'image/webp']) expect(accept, 'accept').toContain(t);
        expect(accept.filter((t) => !/^(image\/(jpeg|jpg|png|webp)|\.(jpe?g|png|webp))$/.test(t)), '다른 형식 없음').toEqual([]);
        await chooser.setFiles([]);
        await page.waitForTimeout(300);
        expect(api).toEqual([]);
        await expect(card.getByRole('alert')).toHaveCount(0);
        expect(await uploadingShown(page)).toBe(false);
        await expectImage(card, 64, imageOf(ME), '이미지 그대로');
        await expect(fileInput(page), '입력칸은 보이지 않음').toBeHidden();
        for (const key of ['Enter', 'Space']) {
            await changeButton(page).focus();
            await Promise.all([page.waitForEvent('filechooser'), page.keyboard.press(key)]);
        }
    });
});

test.describe('3. 형식과 크기는 요청 전에 확인한다', () => {
    test('GIF·PDF·SVG: 요청 없이 형식 문구, 같은 잘못을 되풀이해도 다시 알린다', async ({ page }) => {
        await serveImages(page);
        const card = await openMypage(page);
        const api = watchApi(page);
        const alert = card.getByRole('alert');
        for (const [name, mimeType] of [
            ['photo.gif', 'image/gif'],
            ['photo.pdf', 'application/pdf'],
            ['photo.svg', 'image/svg+xml'],
        ]) {
            // 이전 문구 요소에 표시를 남긴다. 같은 글이어도 새로 알리려면 요소가 바뀌어야 한다(디자인 3절 key)
            await alert.evaluateAll((els) => els.forEach((el) => el.setAttribute('data-qa-old', '')));
            await pick(page, { name, mimeType, buffer: Buffer.from('file') });
            await expect(alert, name).toHaveText(TYPE_ERROR);
            await expect(card.locator('[role="alert"]:not([data-qa-old])'), `${name}: 새로 알림`).toHaveCount(1);
        }
        expect(api).toEqual([]);
        await expectImage(card, 64, imageOf(ME), '이미지 그대로');
        // 잘못 고른 뒤 바른 파일을 고르면 문구가 사라지고 올라간다
        await pick(page, imageFile());
        await expectToast(page, CHANGED_TOAST);
        await expect(alert).toHaveCount(0);
    });

    test('4MB를 1바이트 넘으면 요청 없이 크기 문구', async ({ page }) => {
        await serveImages(page);
        const card = await openMypage(page);
        const api = watchApi(page);
        await pick(page, imageFile('png', IMAGE_LIMIT + 1));
        await expect(card.getByRole('alert')).toHaveText(SIZE_ERROR);
        await page.waitForTimeout(300);
        expect(api).toEqual([]);
        expect(await uploads()).toEqual([]);
    });

    test('정확히 4MB는 보낸다. JPG·WEBP도 보낸다', async ({ page }) => {
        await serveImages(page);
        const card = await openMypage(page);
        const files = [imageFile('png', IMAGE_LIMIT), imageFile('jpeg'), imageFile('webp')];
        for (const [i, file] of files.entries()) {
            await pick(page, file);
            await expectImage(card, 64, uploadedUrl(i + 1), file.name);
            expect(await fileInput(page).evaluate((el) => (el as HTMLInputElement).value), '값이 비워져 같은 파일도 다시 고를 수 있음(해석 3)').toBe('');
        }
        const sent = await uploads();
        expect(sent.map((parts) => parts?.map((p) => [p.name, p.type, p.size]))).toEqual(files.map((f) => [[IMAGE_FIELD, f.mimeType, f.buffer.length]]));
        await expect(card.getByRole('alert')).toHaveCount(0);
    });
});

test.describe('4·5. 올리는 중과 성공', () => {
    test('요청 하나, aria-disabled·도는 표시·"이미지를 올리는 중", 이미지 그대로 → 카드·헤더가 새 이미지, Toast, 포커스는 버튼', async ({ page }) => {
        await serveImages(page);
        const card = await openMypage(page);
        await page.emulateMedia({ reducedMotion: 'no-preference' });
        await page.evaluate(() => ((window as unknown as { __qaMark: number }).__qaMark = 1));
        const { held, release } = await holdRequests(page, 'PUT', IMAGE_API);
        const btn = changeButton(page);
        const icon = () => btn.locator('svg').first().evaluate((el) => el.innerHTML);
        const spinning = () =>
            btn.evaluate((el) => el.getAnimations({ subtree: true }).filter((a) => a.effect?.getComputedTiming().iterations === Infinity).length);
        const idleIcon = await icon();
        expect(await spinning(), '평소에는 돌지 않음').toBe(0);
        expect(await uploadingShown(page)).toBe(false);

        await pick(page, imageFile());
        await expect.poll(() => held.length).toBe(1);
        await expect(btn).toHaveAttribute('aria-disabled', 'true');
        await expect(btn, '이름은 그대로').toHaveCount(1);
        expect(await icon(), '아이콘이 바뀜').not.toBe(idleIcon);
        expect(await spinning(), '도는 표시').toBeGreaterThan(0);
        await expect.poll(() => uploadingShown(page), { message: `"${UPLOADING}" 알림` }).toBe(true);
        await expectImage(card, 64, imageOf(ME), '올리는 중 카드');
        await expectImage(headerProfile(page), 28, imageOf(ME), '올리는 중 헤더');

        // 다시 눌러도, 입력칸에 파일이 또 들어와도 요청은 하나
        let choosers = 0;
        page.on('filechooser', () => (choosers += 1));
        const b = await rect(btn);
        await page.mouse.dblclick(b.x + b.width / 2, b.y + b.height / 2);
        await btn.focus();
        await page.keyboard.press('Enter');
        await fileInput(page).setInputFiles(imageFile('jpeg'));
        await resetButton(page).click({ force: true });
        await page.waitForTimeout(500);
        expect(choosers, '올리는 중에는 파일 창이 열리지 않음').toBe(0);
        expect(held, '요청 하나').toHaveLength(1);
        await expect(resetDialog(page), '올리는 중에는 확인 모달이 열리지 않음').toHaveCount(0);
        await btn.focus();

        release();
        await expectToast(page, CHANGED_TOAST);
        await expectImage(card, 64, uploadedUrl(1), '카드 새 이미지');
        await expectImage(headerProfile(page), 28, uploadedUrl(1), '헤더 새 이미지');
        await expect(btn).not.toHaveAttribute('aria-disabled', 'true');
        expect(await uploadingShown(page), '알림 글이 비워짐').toBe(false);
        expect(await icon(), '아이콘이 돌아옴').toBe(idleIcon);
        await expectFocusStays(btn, '성공 뒤 이미지 바꾸기 버튼');
        expect(await page.evaluate(() => (window as unknown as { __qaMark?: number }).__qaMark), '새로고침 없음').toBe(1);
        expect(await uploads()).toHaveLength(1);
    });

    test('움직임 줄이기 설정이면 돌지 않는다', async ({ page }) => {
        await serveImages(page);
        await openMypage(page);
        const { held, release } = await holdRequests(page, 'PUT', IMAGE_API);
        await pick(page, imageFile());
        await expect.poll(() => held.length).toBe(1);
        await expect(changeButton(page)).toHaveAttribute('aria-disabled', 'true');
        const running = await changeButton(page).evaluate((el) => el.getAnimations({ subtree: true }).filter((a) => a.effect?.getComputedTiming().iterations === Infinity).length);
        expect(running).toBe(0);
        release();
    });

    test('이미지가 없던 사람이 올리면 첫 글자가 이미지로 바뀌고 "기본 이미지로 바꾸기"가 생긴다', async ({ page }) => {
        await serveImages(page);
        const card = await openMypage(page, { image: null });
        await expectInitial(card, 64, ME.nickname, '처음');
        await expect(resetButton(page)).toHaveCount(0);
        await pick(page, imageFile());
        await expectImage(card, 64, uploadedUrl(1), '카드');
        await expectImage(headerProfile(page), 28, uploadedUrl(1), '헤더');
        await expect(resetButton(page)).toHaveCount(1);
    });
});

test.describe('6. 올리기 실패', () => {
    const cases: { name: string; message: string; fail: (page: Page) => Promise<unknown>; recover: (page: Page) => Promise<unknown> }[] = [
        ...(
            [
                ['400은 백엔드 message', nest(400, IMAGE_MSG.broken), IMAGE_MSG.broken],
                ['400인데 message 없음', nest(400), FAILED],
                ['500은 message가 있어도 기본 문구', nest(500, IMAGE_MSG.storage), FAILED],
            ] as const
        ).map(([name, error, message]) => ({
            name,
            message,
            fail: () => patchFakes({ errors: { [PUT_KEY]: error } }),
            recover: () => patchFakes({ errors: { [PUT_KEY]: null } }),
        })),
        {
            name: '413(글 본문)은 크기 문구',
            message: SIZE_ERROR,
            fail: (page) => page.route((url) => url.pathname === IMAGE_API, (route) => route.fulfill({ status: 413, contentType: 'text/plain', body: 'Request Entity Too Large' })),
            recover: (page) => page.unrouteAll({ behavior: 'ignoreErrors' }).then(() => serveImages(page)),
        },
        {
            name: '네트워크 오류',
            message: FAILED,
            fail: (page) => page.route((url) => url.pathname === IMAGE_API, (route) => route.abort('connectionreset')),
            recover: (page) => page.unrouteAll({ behavior: 'ignoreErrors' }).then(() => serveImages(page)),
        },
    ];
    for (const c of cases) {
        test(`${c.name}: 이미지 그대로, 카드 안 문구, 같은 파일을 다시 고르면 문구가 사라지고 올라간다`, async ({ page }) => {
            await serveImages(page);
            const card = await openMypage(page);
            await c.fail(page);
            await pick(page, imageFile());
            const alert = card.getByRole('alert');
            await expect(alert).toHaveText(c.message);
            await expectImage(card, 64, imageOf(ME), '카드 그대로');
            await expectImage(headerProfile(page), 28, imageOf(ME), '헤더 그대로');
            await expect(changeButton(page)).not.toHaveAttribute('aria-disabled', 'true');
            await expect(page.getByText(CHANGED_TOAST, { exact: true })).toHaveCount(0);
            expect(await fileInput(page).evaluate((el) => (el as HTMLInputElement).value), '같은 파일도 다시 고를 수 있게 값을 비움').toBe('');

            await c.recover(page);
            const { held, release } = await holdRequests(page, 'PUT', IMAGE_API);
            await pick(page, imageFile());
            await expect.poll(() => held.length, '다시 올림').toBe(1);
            await expect(alert, '올리는 동안 문구 없음').toHaveCount(0);
            release();
            await expectImage(card, 64, uploadedUrl(1), '새 이미지');
            await expect(alert).toHaveCount(0);
        });
    }

    test('401이면 세션 만료 흐름', async ({ page }) => {
        await serveImages(page);
        await openMypage(page);
        await dropSession();
        await pick(page, imageFile());
        await expect(page.getByText(SESSION_EXPIRED).filter({ visible: true }).first()).toBeVisible({ timeout: 10_000 });
    });
});

test.describe('7. "기본 이미지로 바꾸기"', () => {
    test('이미지가 있으면(소셜 사진 포함) 있고 null·빈 글이면 없다', async ({ page }) => {
        await serveImages(page);
        for (const [image, n] of [
            [SOCIAL, 1],
            [imageOf(ME), 1],
            [null, 0],
            ['', 0],
        ] as const) {
            const card = await openMypage(page, { image });
            await expect(button(card, CHANGE), `${image}`).toHaveCount(1);
            await expect(button(card, RESET), `${image}`).toHaveCount(n);
            if (!image) await expectInitial(card, 64, ME.nickname, `${image}`);
        }
    });

    test('확인 모달: 이름·설명·[취소][바꾸기], 처음 포커스 [취소], Tab이 안에서 돎, 취소·Esc·바깥 클릭은 요청 없이 닫고 포커스 복귀', async ({ page }) => {
        await serveImages(page);
        const card = await openMypage(page);
        for (const how of [CANCEL, 'Esc', '바깥 클릭']) {
            const d = await openReset(page);
            await expect(d).toHaveAttribute('aria-modal', 'true');
            await expect(d).toHaveAccessibleDescription(RESET_DESC);
            await expect(d.getByText(RESET_DESC, { exact: true })).toBeVisible();
            await expect(d.getByRole('button')).toHaveText([CANCEL, RESET_OK]);
            await expect(button(d, CANCEL)).toBeFocused();
            for (const [key, next] of [
                ['Tab', RESET_OK],
                ['Tab', CANCEL],
                ['Shift+Tab', RESET_OK],
            ]) {
                await page.keyboard.press(key);
                await expect(button(d, next), key).toBeFocused();
            }
            if (how === CANCEL) await button(d, CANCEL).click();
            else if (how === 'Esc') await page.keyboard.press('Escape');
            else await page.mouse.click(5, 5);
            await expect(d, how).toHaveCount(0);
            await expectFocusStays(resetButton(page), `${how} 뒤 "${RESET}"`);
        }
        expect(await backendCalls('DELETE', IMAGE_PATH)).toEqual([]);
        await expectImage(card, 64, imageOf(ME), '이미지 그대로');
    });
});

test.describe('8. 기본 이미지로 바꾸기 요청', () => {
    test('요청 중에는 한 번만 보내고 닫히지 않는다. 성공하면 카드·헤더가 첫 글자, Toast, 포커스는 이미지 바꾸기 버튼', async ({ page }) => {
        await serveImages(page);
        const card = await openMypage(page, { image: SOCIAL });
        const { held, release } = await holdRequests(page, 'DELETE', IMAGE_API);
        const d = await openReset(page);
        const b = await rect(okButton(d));
        await page.mouse.dblclick(b.x + b.width / 2, b.y + b.height / 2);
        await expect.poll(() => held.length).toBe(1);
        await expect(okButton(d)).toHaveAttribute('aria-disabled', 'true');
        await expect(button(d, CANCEL)).toHaveAttribute('aria-disabled', 'true');
        await expect(okButton(d)).toHaveText(RESETTING);
        await page.keyboard.press('Escape');
        await page.mouse.click(5, 5);
        await button(d, CANCEL).click({ force: true });
        await okButton(d).click({ force: true });
        await page.waitForTimeout(300);
        await expect(d, '요청 중에는 닫히지 않음').toBeVisible();
        expect(held).toHaveLength(1);
        await expectImage(card, 64, 'qa-social-photo', '요청 중 이미지 그대로');
        release();
        await expect(d).toHaveCount(0, { timeout: 10_000 });
        await expectToast(page, RESET_TOAST);
        await expectInitial(card, 64, ME.nickname, '카드');
        await expectInitial(headerProfile(page), 28, ME.nickname, '헤더');
        await expect(resetButton(page)).toHaveCount(0);
        await expectFocusStays(changeButton(page), '성공 뒤 이미지 바꾸기 버튼');
        expect(await backendCalls('DELETE', IMAGE_PATH)).toHaveLength(1);
    });

    test('실패(500 message, 네트워크 오류)면 모달 안에 문구, 이미지 그대로, 다시 누르면 된다', async ({ page }) => {
        await serveImages(page);
        const card = await openMypage(page, { extra: { errors: { [DELETE_KEY]: nest(500, '백엔드 사유 (테스트)') } } });
        const d = await openReset(page);
        await okButton(d).click();
        await expect(d.getByRole('alert')).toHaveText(FAILED);
        await expect(okButton(d)).not.toHaveAttribute('aria-disabled', 'true');
        await expect(okButton(d)).toHaveText(RESET_OK);
        await expect(card.getByRole('alert'), '카드에는 문구 없음').toHaveCount(0);
        await expectImage(card, 64, imageOf(ME), '이미지 그대로');
        await patchFakes({ errors: { [DELETE_KEY]: null } });
        await page.route((url) => url.pathname === IMAGE_API, (route) => route.abort('connectionreset'), { times: 1 });
        await okButton(d).click();
        await expect(d.getByRole('alert'), '네트워크 오류').toHaveText(FAILED);
        await expect(okButton(d)).not.toHaveAttribute('aria-disabled', 'true');
        await okButton(d).click();
        await expect(d).toHaveCount(0, { timeout: 10_000 });
        await expectInitial(card, 64, ME.nickname, '카드');
    });

    test('401이면 세션 만료 흐름', async ({ page }) => {
        await serveImages(page);
        await openMypage(page);
        const d = await openReset(page);
        await dropSession();
        await okButton(d).click();
        await expectSessionExpiredOnTop(page, d);
    });
});

test.describe('10·11. 아바타 표시', () => {
    test('이미지를 읽지 못하면 첫 글자, 올려서 주소가 바뀌면 새 이미지를 읽는다', async ({ page }) => {
        const asked = await serveImages(page, (url) => url.includes('/people/'));
        const card = await openMypage(page);
        await expectInitial(card, 64, ME.nickname, '카드');
        await expectInitial(headerProfile(page), 28, ME.nickname, '헤더');
        expect(asked.length, '읽어 보았다').toBeGreaterThan(0);
        await pick(page, imageFile());
        await expectImage(card, 64, uploadedUrl(1), '카드');
        await expectImage(headerProfile(page), 28, uploadedUrl(1), '헤더');
    });

    test('정사각형이 아닌 이미지도 찌그러지지 않는다(64·28px). 소셜 사진은 지금처럼 최적화 주소로 읽는다', async ({ page }) => {
        await serveImages(page);
        const card = await openMypage(page);
        for (const [scope, size] of [
            [card, 64],
            [headerProfile(page), 28],
        ] as const) {
            await expectImage(scope, size, imageOf(ME), `${size}px`);
            expect((await avatarLook(scope, size))!.img).toMatchObject({ fit: 'cover', w: size, h: size });
        }
        const social = await openMypage(page, { image: SOCIAL });
        await expectImage(social, 64, 'qa-social-photo', '소셜 사진');
        expect((await avatarLook(social, 64))!.img!.src).toContain('/_next/image');
    });
});

// ═════════════════════════════════════════════════════════════
// 스터디 화면: 아바타(9·10)와 프로필 모달(12~18)
// ═════════════════════════════════════════════════════════════
type QuizType = 'OX' | 'MULTIPLE_CHOICE' | 'SUBJECTIVE';
const TITLE = '클로저 문제 (테스트)';
const ONGOING_TITLE = '진행 중 문제 (테스트)';
const CHOICES = ['보기 하나 (테스트)', '보기 둘 (테스트)'];
const MY_TEXT = '서연 답변 글 (테스트)';
const A_TEXT = '준호 답변 글 (테스트)';
const B_TEXT = '하린 답변 글 (테스트)';
const C1 = '출제자 댓글 (테스트)';
const R1 = '하린 답글 (테스트)';
const C2 = '내 댓글 (테스트)';
const R2 = '지운 댓글 아래 답글 (테스트)';
const DELETED_PLACE = '삭제된 댓글이에요.';

interface StudyOptions {
    /** 보는 사람(나)이 방장인지 */
    host?: boolean;
    /** 내가 낸 문제인지 */
    mine?: boolean;
    type?: QuizType;
    /** 이미지 값. 기본은 사람마다 올린 이미지 */
    image?: (who: Who) => string;
    /** A 자리에 넣을 사람(긴 닉네임 시험) */
    a?: Who;
    /** A·B가 스터디에서 나갔다 */
    left?: boolean;
    /** 출제자 탈퇴 */
    noCreator?: boolean;
    late?: boolean;
    extra?: Partial<FakeState>;
}

function studyFakes(o: StudyOptions = {}): Partial<FakeState> {
    const { host = false, mine = false, type = 'SUBJECTIVE', image = imageOf, a = A } = o;
    const study = {
        id: S,
        title: '프로필 스터디 (테스트)',
        description: '설명 (테스트)',
        rule: '',
        status: 'IN_PROGRESS',
        startDate: kstDate(-30 * DAY),
        endDate: kstDate(30 * DAY),
        currentMemberCount: o.left ? 2 : 4,
        maxMemberCount: 10,
        tags: ['테스트'],
        hasPassword: false,
        hostId: host ? ME.id : HOST.id,
        isHost: host,
    };
    // 모달에 그리면 안 되는 값도 응답에 넣는다(14)
    const member = (who: Who, likes: number) => ({
        id: who.id,
        nickname: who.nickname,
        profileImageUrl: image(who),
        isHost: (host ? ME : HOST).id === who.id,
        totalLikesReceived: likes,
        activityLogs: [{ date: kstDate(0), count: 5 }],
        email: 'hidden@example.com',
        coinBalance: 99,
        joinedAt: iso(-20 * DAY),
    });
    const creator = o.noCreator ? null : { nickname: (mine ? ME : HOST).nickname, profileImageUrl: image(mine ? ME : HOST) };
    const detail = (id: string, title: string, expiresIn: number) => ({
        id,
        title,
        description: '<p>문제 본문 (테스트)</p>',
        durationSeconds: 3 * 24 * 60 * 60,
        createdAt: iso(expiresIn - 3 * DAY),
        expiredAt: iso(expiresIn),
        hint: null,
        myAnswerStatus: 'NOT_SUBMITTED',
        isCreatedByMe: mine,
        hasAnswers: id === Q,
        creator,
        explanation: '<p>해설 (테스트)</p>',
        ...quizTypeRaw({ type, choices: CHOICES, correct: [0], ox: true, guide: null, template: null }),
    });
    const listItem = (id: string, title: string, expiresIn: number) => ({
        id,
        title,
        creator,
        createdAt: iso(expiresIn - 3 * DAY),
        expiredAt: iso(expiresIn),
        isSubmitted: id === Q && !mine,
        isCreator: mine,
        submittedCount: 2,
        type,
        myResult: null,
    });
    const answer = (who: Who, content: string, index: number, minutesAgo: number): FakeAnswer => ({
        answerId: `a-${who.id}`,
        authorId: who.id,
        author: { nickname: who.nickname, image: image(who) },
        content: type === 'SUBJECTIVE' ? `<p>${content}</p>` : type === 'OX' ? (index === 0 ? 'O' : 'X') : CHOICES[index],
        likedBy: [],
        createdAt: iso(-minutesAgo * MIN),
        [F.selectedChoiceIndexes]: type === 'MULTIPLE_CHOICE' ? [index] : [],
        [F.selectedOx]: type === 'OX' ? index === 0 : null,
    });
    const answers = [...(mine ? [] : [answer(ME, MY_TEXT, 0, 200)]), answer(a, A_TEXT, 0, 180), answer(B, B_TEXT, 1, 170)];
    let seq = 0;
    const comment = (on: Who, author: Who, content: string, minutesAgo: number, more: { parent?: FakeComment; deleted?: boolean } = {}) =>
        fakeComment({
            id: uuid(++seq),
            answerId: `a-${on.id}`,
            author: { ...author, image: image(author) },
            parentId: more.parent?.id ?? null,
            content,
            createdAt: iso(-minutesAgo * MIN),
            deleted: Boolean(more.deleted),
        }) as FakeComment;
    const commentsOn = (on: Who) => {
        const c1 = comment(on, mine ? ME : HOST, C1, 50);
        return [c1, comment(on, B, R1, 45, { parent: c1 }), comment(on, ME, C2, 40)];
    };
    const gone = comment(B, HOST, '', 39, { deleted: true });
    const comments = [...commentsOn(mine ? a : ME), ...(mine ? [] : commentsOn(a)), gone, comment(B, a, R2, 38, { parent: gone })];
    const mineItem: FakeMyAnswer = {
        answerId: `a-${ME.id}`,
        deepsId: Q,
        title: TITLE,
        type,
        submittedAt: iso(-200 * MIN),
        revealed: true,
        result: 'PENDING',
        recommendCount: 0,
        commentCount: 3,
        content: `<p>${MY_TEXT}</p>`,
        lateSolved: false,
    };
    const people = o.left ? [ME, HOST] : [ME, HOST, a, B];
    return {
        ...session,
        studies: [study],
        user: userOf(ME.nickname, image(ME)),
        responses: {
            [`/studies/${S}`]: study,
            [`/studies/${S}/preview`]: study,
            [`/studies/${S}/members`]: people.map((who, i) => member(who, 40 - i)),
            [`/studies/${S}/deeps`]: [listItem(Q, TITLE, -HOUR), listItem(Q_ONGOING, ONGOING_TITLE, 5 * HOUR)],
            [`/studies/${S}/deeps/${Q}`]: detail(Q, TITLE, -HOUR),
            [`/studies/${S}/deeps/${Q_ONGOING}`]: detail(Q_ONGOING, ONGOING_TITLE, 5 * HOUR),
        },
        answersBackend: true,
        quizTypes: true,
        coins: true,
        answers: { [Q]: answers, [Q_ONGOING]: [] },
        lateHints: true,
        hints: { [Q]: [], [Q_ONGOING]: [] },
        lateChoices: o.late ? { [Q]: { [a.id]: 'SOLVE' } } : {},
        answerComments: true,
        comments: { [Q]: comments },
        deepsCreatorIds: { [Q]: o.noCreator ? null : (mine ? ME : HOST).id },
        myAnswersList: true,
        myAnswers: { [S]: [mineItem] },
        ...o.extra,
    };
}

async function openAt(page: Page, url: string, heading: string, o: StudyOptions = {}, width = 1280, height = 900) {
    await resetFakes(studyFakes(o));
    await page.setViewportSize({ width, height });
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await signIn(page);
    await page.goto(url);
    const title = page.getByRole('heading', { name: heading, exact: true }).filter({ visible: true }).first();
    await expect(title).toBeVisible({ timeout: 15_000 });
    await waitHydrated(title);
}
const openOverview = (page: Page, o: StudyOptions = {}, width = 1280) => openAt(page, STUDY, '추천 랭킹', o, width);
const openSettings = (page: Page, o: StudyOptions = {}, width = 1280) => openAt(page, tabUrl('설정'), '멤버 관리', { host: true, ...o }, width);
/** 풀이자로 연 공개된 문제(답변·댓글이 보임) */
const openAnswers = (page: Page, o: StudyOptions = {}, width = 1280) => openAt(page, QUIZ, '멤버 답변과 댓글', o, width);
/** 출제자로 연 문제(제출 현황) */
const openSubmissions = (page: Page, type: QuizType, o: StudyOptions = {}, width = 1280) => openAt(page, QUIZ, '제출 현황', { mine: true, type, ...o }, width);

const ranking = (page: Page) => sectionOf(page, '추천 랭킹', ME.nickname);
const memberRow = (page: Page, who: Who) =>
    sectionOf(page, '멤버 관리', ME.nickname)
        .getByRole('listitem')
        .filter({ has: page.getByText(who.nickname, { exact: true }) });
/** 답변 항목: 답변 글에서 가장 가까운 li, 없으면 테두리 있는 조상 */
const answerItem = (page: Page, content: string) =>
    mark(
        page,
        page.getByText(content, { exact: true }).filter({ visible: true }),
        (el) => {
            const li = el.parentElement?.closest('li');
            if (li) return li;
            for (let e = el.parentElement; e && e !== document.body; e = e.parentElement) {
                const s = getComputedStyle(e);
                if (parseFloat(s.borderTopWidth) > 0 && parseFloat(s.borderTopLeftRadius) > 0) return e;
            }
            return null;
        },
        `답변 항목 ${content}`,
    );
/** 댓글 글이 든 li 안에서, 그 li에 바로 속한(답글 li가 아닌) 프로필 버튼 */
async function commentProfile(page: Page, scope: Page | Locator, content: string, who: Who): Promise<Locator> {
    const li = scope.getByText(content, { exact: true }).filter({ visible: true }).first().locator('xpath=ancestor::li[1]');
    await expect(li, content).toHaveCount(1, { timeout: 10_000 });
    const key = `c-${++markSeq}`;
    const found = () =>
        li.evaluate((root, key) => {
            const own = Array.from(root.querySelectorAll('button')).filter(
                (b) => b.closest('li') === root && / 프로필 보기$/.test(b.getAttribute('aria-label') ?? b.textContent ?? ''),
            );
            own.forEach((b) => b.setAttribute('data-qa-comment', key));
            return own.map((b) => b.getAttribute('aria-label') ?? b.textContent ?? '');
        }, key);
    await expect.poll(found, { message: `"${content}" 작성자 프로필 버튼 하나` }).toEqual([profileName(who)]);
    return page.locator(`[data-qa-comment="${key}"]`);
}
const creatorLine = (page: Page, who: Who) => page.getByText(`출제자 ${who.nickname}`, { exact: true }).filter({ visible: true }).first();

const profileDialog = (page: Page, who: Who) => page.getByRole('dialog', { name: who.nickname, exact: true });
const anyDialog = (page: Page) => page.getByRole('dialog').filter({ visible: true });

/** 14·15: 열린 프로필 모달의 규격과 내용. image가 null이면 첫 글자 */
async function expectProfileModal(page: Page, who: Who, image: string | null): Promise<Locator> {
    const d = profileDialog(page, who);
    await expect(d, `${who.nickname} 모달`).toBeVisible();
    await expect(anyDialog(page), '모달 하나').toHaveCount(1);
    await expect(d).toHaveAttribute('aria-modal', 'true');
    await expect(d.getByRole('heading', { name: who.nickname, exact: true })).toBeVisible();
    if (image) {
        await expectImage(d, 96, image, '모달');
        expect((await avatarLook(d, 96))!.img!.fit, '찌그러지지 않음').toBe('cover');
    } else {
        await expectInitial(d, 96, who.nickname, '모달');
    }
    const look = await d.evaluate((el) => ({
        text: el.textContent ?? '',
        pressable: Array.from(el.querySelectorAll('a, button, input, select, textarea, [tabindex]:not([tabindex="-1"])')).map(
            (e) => `${e.tagName} ${(e as HTMLButtonElement).type ?? ''} ${e.getAttribute('aria-label') ?? e.textContent ?? ''}`,
        ),
    }));
    // 이미지 뒤에 첫 글자를 깔아 두는 것은 허용한다
    const initialAndName = squash(`${who.nickname[0]}${who.nickname}`);
    expect(image ? [squash(who.nickname), initialAndName] : [initialAndName], '닉네임(과 첫 글자)만').toContain(squash(look.text).replace(CLOSE, ''));
    expect(look.pressable).toEqual([`BUTTON button ${CLOSE}`]);
    return d;
}

/**
 * 프로필 버튼 하나를 모두 본다(12·13·15·16): 이름·type·겹친 누를 것 없음, 아바타·닉네임 클릭과 Enter·Space로 열림,
 * 닫기 버튼·Esc·바깥 클릭으로 닫히고 누른 버튼으로 포커스 복귀, Tab이 안에서 돎, 새 요청 없음.
 */
async function checkProfileButton(page: Page, btn: Locator, who: Who, { avatar = true, image = imageOf(who) as string | null } = {}) {
    await expect(btn, profileName(who)).toHaveCount(1, { timeout: 10_000 });
    await expect(btn).toHaveAccessibleName(profileName(who));
    await waitHydrated(btn);
    expect(
        await btn.evaluate((el) => ({
            tag: el.tagName,
            type: el.getAttribute('type'),
            tab: (el as HTMLElement).tabIndex,
            outer: el.parentElement?.closest('a, button, label, [role="button"], [role="link"], [role="radio"]')?.tagName ?? null,
            inner: el.querySelectorAll('a, button, input, [tabindex]').length,
        })),
        '버튼 하나, 다른 누를 것 안이나 밖이 아님',
    ).toEqual({ tag: 'BUTTON', type: 'button', tab: 0, outer: null, inner: 0 });
    if (avatar) {
        if (image) await expectImage(btn, 28, image, `${who.nickname} 버튼 안 아바타`);
        else await expectInitial(btn, 28, who.nickname, `${who.nickname} 버튼 안 아바타`);
    }
    const url = page.url();
    const api = watchApi(page);
    await btn.scrollIntoViewIfNeeded();
    const d = profileDialog(page, who);

    // 아바타 클릭(없으면 닉네임) → 닫기 버튼
    const spot = avatar ? (await avatarLook(btn, 28))! : null;
    if (spot) await page.mouse.click(spot.x, spot.y);
    else await btn.click();
    await expectProfileModal(page, who, image);
    const close = button(d, CLOSE);
    await expect(close, '처음 포커스').toBeFocused();
    for (const key of ['Tab', 'Shift+Tab']) {
        await page.keyboard.press(key);
        await expect(close, `${key}이 안에서 돎`).toBeFocused();
    }
    await close.click();
    await expect(d).toHaveCount(0);
    await expectFocusStays(btn, `${profileName(who)}: 닫기 버튼 뒤`);

    // 닉네임 글자 클릭 → Esc
    const nick = await btn.evaluate((el, nickname) => {
        const w = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
        for (let n = w.nextNode(); n; n = w.nextNode()) {
            if ((n.textContent ?? '').trim() !== nickname) continue;
            const range = document.createRange();
            range.selectNodeContents(n);
            const r = range.getClientRects()[0];
            return { x: r.x + Math.min(r.width, 20) / 2, y: r.y + r.height / 2 };
        }
        return null;
    }, who.nickname);
    expect(nick, '버튼 안 닉네임 글자').not.toBeNull();
    await page.mouse.click(nick!.x, nick!.y);
    await expect(d, '닉네임 클릭').toBeVisible();
    await page.keyboard.press('Escape');
    await expect(d).toHaveCount(0);
    await expect(btn, 'Esc 뒤 포커스').toBeFocused();

    // Enter → 바깥 클릭, Space → Esc
    await page.keyboard.press('Enter');
    await expect(d, 'Enter').toBeVisible();
    await page.mouse.click(5, 5);
    await expect(d, '바깥 클릭').toHaveCount(0);
    await expect(btn, '바깥 클릭 뒤 포커스').toBeFocused();
    await page.keyboard.press('Space');
    await expect(d, 'Space').toBeVisible();
    await page.keyboard.press('Escape');
    await expect(d).toHaveCount(0);

    expect(api, '여닫는 동안 새 요청 없음').toEqual([]);
    expect(page.url(), '주소 그대로').toBe(url);
}

test.describe('9·12~16. 열리는 곳', () => {
    test('추천 랭킹: 멤버마다 하나, 나도 열림, 추천 수를 누르면 열리지 않음', async ({ page }) => {
        await serveImages(page);
        await openOverview(page);
        const box = ranking(page);
        await expect(anyProfileButton(box)).toHaveCount(4);
        for (const who of [HOST, ME]) await checkProfileButton(page, button(box, profileName(who)), who);
        await text(box, '40개').or(text(box, '40')).first().click();
        await expect(anyDialog(page)).toHaveCount(0);
        await expectImage(headerProfile(page), 28, imageOf(ME), '헤더');
    });

    test('멤버 관리: 프로필 버튼은 방장 글·위임·내보내기와 따로, 그 버튼들은 지금처럼(18)', async ({ page }) => {
        await serveImages(page);
        await openSettings(page);
        for (const who of [ME, A]) await checkProfileButton(page, button(memberRow(page, who), profileName(who)), who);
        const row = memberRow(page, A);
        await expect(row.getByRole('button')).toHaveCount(3);
        const order = await row.getByRole('button').evaluateAll((els) => els.map((e) => e.getAttribute('aria-label') ?? e.textContent));
        expect(order, 'Tab 순서').toEqual([profileName(A), `${A.nickname}에게 방장 위임하기`, `${A.nickname} 내보내기`]);
        await expect(text(memberRow(page, ME), '방장'), '방장 글 하나').toHaveCount(1);
        for (const [name, title] of [
            [`${A.nickname}에게 방장 위임하기`, '방장 권한을 위임할까요?'],
            [`${A.nickname} 내보내기`, '멤버를 내보낼까요?'],
        ]) {
            await button(row, name).click();
            await expect(page.getByRole('dialog', { name: title, exact: true })).toBeVisible();
            await expect(anyDialog(page), '프로필 모달은 열리지 않음').toHaveCount(1);
            await page.keyboard.press('Escape');
            await expect(anyDialog(page)).toHaveCount(0);
        }
    });

    test('멤버 답변과 내 답변: 항목 머리에 하나, 추천은 지금처럼(18)', async ({ page }) => {
        await serveImages(page);
        await openAnswers(page);
        const itemA = await answerItem(page, A_TEXT);
        await checkProfileButton(page, button(itemA, profileName(A)), A);
        // B 항목에는 B의 댓글이 없어 B 프로필 버튼은 답변 머리 하나다
        await expect(button(await answerItem(page, B_TEXT), profileName(B))).toHaveCount(1);
        const like = itemA.getByRole('button', { name: /^추천/ }).first();
        await like.click();
        await expect.poll(async () => (await backendCalls('POST', `/studies/${S}/deeps/${Q}/answers/a-${A.id}/like`)).length).toBe(1);
        await expect(anyDialog(page)).toHaveCount(0);
        // 내 답변 항목: 답변 머리의 내 프로필과 내 댓글의 내 프로필
        const mine = button(page, profileName(ME)).filter({ visible: true });
        await expect(mine.first()).toBeVisible();
        await checkProfileButton(page, mine.first(), ME);
    });

    test('댓글·답글: 사람마다 하나, 누른 그 버튼으로 포커스 복귀, 답글·삭제는 지금처럼(18), 입력칸 옆 내 아바타는 장식', async ({ page }) => {
        await serveImages(page);
        await openAnswers(page);
        const itemA = await answerItem(page, A_TEXT);
        await expect(itemA.getByText(C2, { exact: true })).toBeVisible({ timeout: 10_000 });
        for (const [content, who] of [
            [C1, HOST],
            [R1, B],
            [C2, ME],
        ] as const) {
            await checkProfileButton(page, await commentProfile(page, itemA, content, who), who);
        }
        // 답변 머리 1 + 댓글·답글 3. 입력칸 옆 아바타는 버튼이 아니다
        await expect(anyProfileButton(itemA)).toHaveCount(4);
        await button(itemA, `${HOST.nickname} 댓글에 답글`).click();
        await expect(itemA.getByRole('textbox', { name: `${HOST.nickname} 댓글에 답글`, exact: true })).toBeVisible();
        await expect(anyDialog(page)).toHaveCount(0);
        await itemA.getByRole('button', { name: '내 댓글 삭제', exact: true }).click();
        await expect(page.getByRole('dialog', { name: '댓글을 삭제할까요?', exact: true })).toBeVisible();
        await expect(anyDialog(page)).toHaveCount(1);
    });

    test('풀이 탭의 펼친 댓글', async ({ page }) => {
        await serveImages(page);
        await openAt(page, tabUrl('풀이'), TITLE);
        await page.getByRole('button', { name: '댓글 3개 보기', exact: true }).click();
        await expect(page.getByText(C1, { exact: true })).toBeVisible({ timeout: 10_000 });
        for (const [content, who] of [
            [C1, HOST],
            [R1, B],
        ] as const) {
            await checkProfileButton(page, await commentProfile(page, page, content, who), who);
        }
    });

    test('제출 현황 O/X "선택한 멤버"', async ({ page }) => {
        await serveImages(page);
        await openSubmissions(page, 'OX');
        const card = submissionsCard(page);
        await checkProfileButton(page, button(oxCard(card, 'O'), profileName(A)), A);
        await checkProfileButton(page, button(oxCard(card, 'X'), profileName(B)), B);
        await expect(anyProfileButton(card)).toHaveCount(2);
    });

    test('제출 현황 객관식 "선택한 멤버"', async ({ page }) => {
        await serveImages(page);
        await openSubmissions(page, 'MULTIPLE_CHOICE');
        const card = submissionsCard(page);
        await checkProfileButton(page, button(choiceCard(card, CHOICES[0], A.nickname), profileName(A)), A);
        await checkProfileButton(page, button(choiceCard(card, CHOICES[1], B.nickname), profileName(B)), B);
        await expect(anyProfileButton(card)).toHaveCount(2);
    });

    test('문제 화면 "출제자 {닉네임}": 닉네임만 누를 수 있고 글은 그대로(마감 전·후)', async ({ page }) => {
        await serveImages(page);
        await openAnswers(page);
        await expect(creatorLine(page, HOST)).toBeVisible();
        await checkProfileButton(page, button(creatorLine(page, HOST), profileName(HOST)), HOST, { avatar: false });
        await page.goto(`${STUDY}/quiz/${Q_ONGOING}`);
        await expect(creatorLine(page, HOST)).toBeVisible({ timeout: 15_000 });
        const btn = button(creatorLine(page, HOST), profileName(HOST));
        await waitHydrated(btn);
        await btn.click();
        await expectProfileModal(page, HOST, imageOf(HOST));
    });
});

test.describe('10·14. 이미지가 없거나 읽지 못하거나 이상한 주소', () => {
    test('빈 이미지: 버튼과 모달에 첫 글자', async ({ page }) => {
        await openOverview(page, { image: () => '' });
        await checkProfileButton(page, button(ranking(page), profileName(HOST)), HOST, { image: null });
    });

    test('읽지 못한 이미지: 랭킹·답변·댓글·헤더·모달 모두 첫 글자', async ({ page }) => {
        await serveImages(page, () => true);
        await openOverview(page);
        for (const who of [ME, HOST, A, B]) await expectInitial(button(ranking(page), profileName(who)), 28, who.nickname, '랭킹');
        await openAnswers(page);
        await expectInitial(headerProfile(page), 28, ME.nickname, '헤더');
        const itemA = await answerItem(page, A_TEXT);
        const head = button(itemA, profileName(A));
        await expectInitial(head, 28, A.nickname, '답변');
        await expectInitial(await commentProfile(page, itemA, C1, HOST), 28, HOST.nickname, '댓글');
        await head.click();
        await expectProfileModal(page, A, null);
    });

    test('어떤 주소여도 화면 오류가 나지 않는다(9)', async ({ page }) => {
        const errors = watchErrors(page);
        await serveImages(page);
        const odd: Record<string, string> = {
            [ME.id]: 'not a url',
            [HOST.id]: `//${IMAGE_HOST}/x.webp`,
            [A.id]: `data:image/png;base64,${PNG64.toString('base64')}`,
            [B.id]: 'http://[bad',
        };
        await openOverview(page, { image: (who) => odd[who.id] });
        await expect(anyProfileButton(ranking(page))).toHaveCount(4);
        for (const who of [ME, B]) await expectInitial(button(ranking(page), profileName(who)), 28, who.nickname, odd[who.id]);
        await button(ranking(page), profileName(B)).click();
        await expectProfileModal(page, B, null);
        await openMypage(page, { image: 'not a url' });
        await expect(nameHeading(page)).toBeVisible();
        expect(errors).toEqual([]);
    });
});

test.describe('12·13. 열리지 않는 곳은 지금 동작 그대로, 아바타에는 새 이미지(9)', () => {
    test('문제 목록 행(링크)·헤더: 프로필 버튼 없음, 닉네임을 누르면 문제로 간다', async ({ page }) => {
        await serveImages(page);
        await openAt(page, tabUrl('문제'), '추천 랭킹');
        const row = page.getByRole('link').filter({ hasText: ONGOING_TITLE }).filter({ visible: true }).first();
        await expect(row).toBeVisible();
        await expect(row.locator('button')).toHaveCount(0);
        await expect(anyProfileButton(page), '랭킹 4명뿐').toHaveCount(4);
        await expect(anyProfileButton(page.getByRole('banner'))).toHaveCount(0);
        await row.getByText(HOST.nickname).first().click();
        await expect(page).toHaveURL(`${BROWSER_URL}${STUDY}/quiz/${Q_ONGOING}`, { timeout: 10_000 });
        await expect(anyDialog(page)).toHaveCount(0);
    });

    test('나가기 모달 새 방장 고르기: 프로필 버튼 없음, 닉네임을 누르면 고른다', async ({ page }) => {
        await serveImages(page);
        await openOverview(page, { host: true });
        await button(page, '나가기').first().click();
        const d = anyDialog(page).filter({ hasText: '새 방장을 선택해주세요' });
        await expect(d).toBeVisible();
        await expect(anyProfileButton(d)).toHaveCount(0);
        const radio = d.getByRole('radio', { name: A.nickname });
        const label = await mark(page, d.getByText(A.nickname, { exact: true }), (el) => el.closest('label'), '라디오 라벨');
        await expectImage(label, 28, imageOf(A), '나가기 모달');
        await d.getByText(A.nickname, { exact: true }).click();
        await expect(radio).toBeChecked();
        await expect(anyDialog(page)).toHaveCount(1);
    });

    test('제출 현황 주관식: 머리 줄 전체가 펼치기 버튼, 채점 버튼도 프로필 모달을 열지 않음(18)', async ({ page }) => {
        await serveImages(page);
        await openSubmissions(page, 'SUBJECTIVE');
        const card = submissionsCard(page);
        const head = card.getByRole('button', { expanded: false }).filter({ hasText: A.nickname });
        await expect(head).toHaveCount(1, { timeout: 10_000 });
        await expectImage(head, 28, imageOf(A), '제출 현황');
        await expect(anyProfileButton(card)).toHaveCount(0);
        await waitHydrated(head);
        await head.getByText(A.nickname, { exact: true }).click();
        await expect(card.getByRole('button', { expanded: true }).filter({ hasText: A.nickname })).toHaveCount(1);
        await expect(anyDialog(page)).toHaveCount(0);
        await card.getByRole('button', { name: new RegExp(`${A.nickname.replace(/[()]/g, '\\$&')}.*답변.*정답`) }).first().click();
        await expect.poll(async () => (await backendCalls('PUT', `/studies/${S}/deeps/${Q}/answers/a-${A.id}/grade`)).length).toBe(1);
        await expect(anyDialog(page)).toHaveCount(0);
    });
});

test.describe('17. 나간 사람·탈퇴한 사람·지운 댓글', () => {
    test('나간 사람의 답변·댓글에서도 같은 모달, 나갔다는 표시 없음. 지운 댓글 자리에는 버튼 없음', async ({ page }) => {
        await serveImages(page);
        await openAnswers(page, { left: true });
        const itemA = await answerItem(page, A_TEXT);
        await button(itemA, profileName(A)).click();
        await expectProfileModal(page, A, imageOf(A));
        await page.keyboard.press('Escape');
        await (await commentProfile(page, itemA, R1, B)).click();
        await expectProfileModal(page, B, imageOf(B));
        await page.keyboard.press('Escape');
        const itemB = await answerItem(page, B_TEXT);
        const place = itemB.getByText(DELETED_PLACE, { exact: true }).locator('xpath=ancestor::li[1]');
        await expect(place).toHaveCount(1);
        const names = await place.evaluate((root) =>
            Array.from(root.querySelectorAll('button')).map((b) => `${b.closest('li') === root ? '지운 자리' : '답글'} ${b.getAttribute('aria-label') ?? b.textContent}`),
        );
        expect(names, '지운 자리에는 없고 남은 답글에만').toEqual([`답글 ${profileName(A)}`]);
    });

    test('출제자가 탈퇴한 문제: 화면과 문제 목록에 출제자 프로필 버튼이 없고 오류가 없다', async ({ page }) => {
        const errors = watchErrors(page);
        await serveImages(page);
        await openAnswers(page, { noCreator: true });
        // 남는 프로필 버튼은 답변·댓글의 실제 사람뿐이다
        const names = await anyProfileButton(page).evaluateAll((els) => els.map((e) => e.getAttribute('aria-label') ?? ''));
        expect(names.length).toBeGreaterThan(0);
        expect([...new Set(names)].filter((n) => ![ME, HOST, A, B].map(profileName).includes(n))).toEqual([]);
        const h1 = page.getByRole('heading', { level: 1, name: TITLE, exact: true });
        const near = await h1.evaluate((el) => el.parentElement?.querySelectorAll('button[aria-label$="프로필 보기"]').length);
        expect(near, '제목 아래 출제자 버튼 없음').toBe(0);
        await openAt(page, tabUrl('문제'), '추천 랭킹', { noCreator: true });
        await expect(anyProfileButton(page)).toHaveCount(4);
        expect(errors).toEqual([]);
    });
});

test.describe('문제 화면에서 모달이 헤더 위에 보인다(해석 8)', () => {
    test('옆 칸(제출 현황)·본문(출제자)에서 열어도 헤더에 가려지지 않는다', async ({ page }) => {
        await serveImages(page);
        const open = async (btn: Locator, who: Who) => {
            await waitHydrated(btn);
            await btn.scrollIntoViewIfNeeded();
            await btn.focus();
            await page.keyboard.press('Enter');
            const d = profileDialog(page, who);
            await expect(d).toBeVisible();
            const top = await page.evaluate((close) => {
                const header = document.querySelector('header, [role="banner"]')!;
                const dialog = document.querySelector('[role="dialog"]')!;
                const at = (el: Element) => {
                    const r = el.getBoundingClientRect();
                    return document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2);
                };
                const x = Array.from(dialog.querySelectorAll('button')).find((b) => (b.getAttribute('aria-label') ?? b.textContent) === close)!;
                const h = header.getBoundingClientRect();
                const b = dialog.getBoundingClientRect();
                return { overlap: b.top < h.bottom && b.bottom > h.top, overHeader: !header.contains(at(header)), close: dialog.contains(at(x)) };
            }, CLOSE);
            expect(top, `${who.nickname}`).toEqual({ overlap: true, overHeader: true, close: true });
            await page.keyboard.press('Escape');
            await expect(d).toHaveCount(0);
        };
        await openSubmissions(page, 'OX');
        await page.setViewportSize({ width: 1280, height: 240 });
        await open(button(oxCard(submissionsCard(page), 'O'), profileName(A)), A);
        await open(button(creatorLine(page, ME), profileName(ME)), ME);
    });
});

// ═════════════════════════════════════════════════════════════
// BFF(19)
// ═════════════════════════════════════════════════════════════
test.describe('19. PUT·DELETE /api/users/me/image', () => {
    const cookie = { Cookie: 'refresh_token=refresh-e2e' };
    const opts = { maxRedirects: 0, timeout: 15_000 };
    const imageCalls = async () => (await readFakes()).calls.filter((c) => c.path === IMAGE_PATH);

    test('PUT: image 파일만 그대로 넘기고 백엔드 응답을 그대로 준다', async ({ request }) => {
        await resetFakes(myFakes());
        const file = imageFile('webp', 5000);
        const form = new FormData();
        form.append('userId', 'user-2');
        form.append('url', 'https://example.com/other.png');
        form.append(IMAGE_FIELD, new File([new Uint8Array(file.buffer)], file.name, { type: file.mimeType }));
        form.append('extra', new File(['x'], 'x.png', { type: 'image/png' }));
        const res = await request.put(IMAGE_API, { ...opts, headers: cookie, multipart: form });
        expect(res.status()).toBe(200);
        expect(await res.json()).toEqual({ image: uploadedUrl(1) });
        const calls = await imageCalls();
        expect(calls.map((c) => [c.method, c.authorization])).toEqual([['PUT', 'Bearer access-e2e']]);
        const parts = (calls[0].body as MultipartBody).multipart!;
        expect(parts.map((p) => [p.name, p.type, p.size])).toEqual([[IMAGE_FIELD, 'image/webp', 5000]]);
        expect(parts[0].head).toBe(file.buffer.subarray(0, 12).toString('hex'));
    });

    test('DELETE: 백엔드 응답을 그대로 준다', async ({ request }) => {
        await resetFakes(myFakes());
        const res = await request.delete(IMAGE_API, { ...opts, headers: cookie });
        expect(res.status()).toBe(200);
        expect(await res.json()).toEqual({ image: null });
    });

    const bad: [string, { headers?: Record<string, string>; data?: string | object; multipart?: Record<string, string | PickFile> }][] = [
        ['JSON 본문', { data: { image: 'https://example.com/a.png' } }],
        ['본문 없음', {}],
        ['경계 없는 multipart', { headers: { 'Content-Type': 'multipart/form-data' }, data: 'broken' }],
        ['깨진 multipart', { headers: { 'Content-Type': 'multipart/form-data; boundary=qa' }, data: '--qa\r\nbroken' }],
        ['다른 칸 이름', { multipart: { file: imageFile() } }],
        ['image가 파일이 아닌 글', { multipart: { image: 'https://example.com/a.png' } }],
    ];
    test('PUT: 올바른 multipart가 아니거나 image 파일이 없으면 400, 백엔드 요청 없음. 로그인 확인이 먼저다', async ({ request }) => {
        await resetFakes(myFakes());
        for (const [name, o] of bad) {
            const res = await request.put(IMAGE_API, { ...opts, ...o, headers: { ...cookie, ...o.headers } });
            expect(res.status(), name).toBe(400);
            const anonymous = await request.put(IMAGE_API, { ...opts, ...o, headers: { ...o.headers } });
            expect(anonymous.status(), `${name}(로그인 안 함)`).toBe(401);
        }
        expect(await imageCalls()).toEqual([]);
    });

    for (const method of ['PUT', 'DELETE']) {
        test(`${method}: 백엔드 상태·message를 그대로, message가 없으면 한국어 기본 문구`, async ({ request }) => {
            const send = () => request.fetch(IMAGE_API, { ...opts, method, headers: cookie, multipart: method === 'PUT' ? { [IMAGE_FIELD]: imageFile() } : undefined });
            for (const [status, message] of [
                [400, IMAGE_MSG.pixels],
                [413, '너무 커요 (테스트)'],
                [500, IMAGE_MSG.storage],
            ] as const) {
                await resetFakes(myFakes({ extra: { errors: { [`${method} ${IMAGE_PATH}`]: nest(status, message) } } }));
                const res = await send();
                expect(res.status()).toBe(status);
                expect((await res.json()).message).toBe(message);
            }
            await resetFakes(myFakes({ extra: { errors: { [`${method} ${IMAGE_PATH}`]: nest(500) } } }));
            const res = await send();
            expect(res.status()).toBe(500);
            expect((await res.json()).message).toMatch(/[가-힣]/);
        });
    }
});

// ═════════════════════════════════════════════════════════════
// 320px(21), 대비·포커스(22)
// ═════════════════════════════════════════════════════════════
test.describe('21. 폭 320px에서 넘치지 않는다(12자 닉네임)', () => {
    test('프로필 카드(버튼·긴 오류 문구)와 확인 모달', async ({ page }) => {
        expect(LONG.nickname).toHaveLength(12);
        await serveImages(page);
        const longError = `띄어쓰기없는긴백엔드문구${'가나다라마바사'.repeat(8)}`;
        const card = await openMypage(page, { nickname: LONG.nickname, extra: { errors: { [PUT_KEY]: nest(400, longError) } } }, 320);
        const alert = card.getByRole('alert');
        for (const message of [longError, TYPE_ERROR]) {
            await pick(page, message === TYPE_ERROR ? { name: 'a.gif', mimeType: 'image/gif', buffer: Buffer.from('x') } : imageFile());
            await expect(alert).toHaveText(message);
            await expectWithin(alert, card, message.slice(0, 8));
            expect(await pageOverflow(page)).toBeLessThanOrEqual(0);
            const a = await rect(alert);
            expect(a.y, '아바타 아래').toBeGreaterThan((await avatarLook(card, 64))!.y);
            expect(a.y + a.height, '닉네임 위').toBeLessThanOrEqual((await rect(nameHeading(page, LONG.nickname))).y + 1);
        }
        for (const name of [CHANGE, RESET]) await expectWithin(button(card, name), card, name);
        const d = await openReset(page);
        await expectWithin(d, page.locator('html'), '모달');
        for (const name of [CANCEL, RESET_OK]) await expectWithin(button(d, name), d, name);
        expect(await d.evaluate((el) => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(0);
        expect(await pageOverflow(page)).toBeLessThanOrEqual(0);
    });

    test('멤버 관리 행은 두 줄(닉네임 다 보임 / 버튼 둘), 640px부터 한 줄. 프로필 모달', async ({ page }) => {
        await serveImages(page);
        await openSettings(page, { a: LONG }, 320);
        const row = memberRow(page, LONG);
        const profile = button(row, profileName(LONG));
        const delegate = button(row, `${LONG.nickname}에게 방장 위임하기`);
        const kick = button(row, `${LONG.nickname} 내보내기`);
        await expect(profile).toBeVisible();
        const card = await mark(page, row, borderedAncestor, '멤버 관리 카드');
        for (const [name, loc] of [
            ['프로필', profile],
            ['위임', delegate],
            ['내보내기', kick],
        ] as const) {
            await expectWithin(loc, card, name);
        }
        const nick = profile.getByText(LONG.nickname, { exact: true });
        expect(await nick.evaluate((el) => el.scrollWidth - el.clientWidth), '닉네임 말줄임 없음').toBeLessThanOrEqual(0);
        const p = await rect(profile);
        expect((await rect(delegate)).y, '버튼은 닉네임 아래 줄').toBeGreaterThanOrEqual(p.y + p.height - 1);
        expect(Math.abs((await rect(delegate)).y - (await rect(kick)).y), '두 버튼은 한 줄').toBeLessThanOrEqual(1);
        expect(await pageOverflow(page)).toBeLessThanOrEqual(0);

        await profile.click();
        const d = await expectProfileModal(page, LONG, imageOf(LONG));
        await expectWithin(d, page.locator('html'), '프로필 모달');
        const title = d.getByRole('heading');
        await expectWithin(title, d, '모달 닉네임');
        expect(await title.evaluate((el) => el.scrollWidth - el.clientWidth), '모달 닉네임은 다 보임').toBeLessThanOrEqual(0);
        await expectWithin(button(d, CLOSE), d, '닫기');
        await page.keyboard.press('Escape');

        await page.setViewportSize({ width: 640, height: 900 });
        const mid = async (loc: Locator) => {
            const r = await rect(loc);
            return r.y + r.height / 2;
        };
        await expect.poll(async () => Math.abs((await mid(profile)) - (await mid(delegate))), { message: '640px 한 줄' }).toBeLessThanOrEqual(2);
    });

    test('답변·댓글 머리 줄, 출제자 줄', async ({ page }) => {
        await serveImages(page);
        await openAnswers(page, { a: LONG }, 320);
        const item = await answerItem(page, B_TEXT);
        const btn = await commentProfile(page, item, R2, LONG);
        const li = item.getByText(R2, { exact: true }).locator('xpath=ancestor::li[1]');
        await expectWithin(btn, li, '답글 작성자');
        await expectWithin(li.locator('time'), li, '시각');
        const all = anyProfileButton(page).filter({ visible: true });
        for (let i = 0; i < (await all.count()); i += 1) await expectWithin(all.nth(i), page.locator('html'), `프로필 버튼 ${i + 1}`);
        expect(await pageOverflow(page)).toBeLessThanOrEqual(0);
    });

    test('O/X "선택한 멤버"의 "마감 후 풀이"가 카드 밖으로 잘리지 않고 닉네임도 보인다', async ({ page }) => {
        await serveImages(page);
        await openSubmissions(page, 'OX', { late: true }, 320);
        const box = oxCard(submissionsCard(page), 'O');
        const tag = text(box, LATE_TAG);
        await expect(tag).toHaveCount(1);
        await expectWithin(tag, box, LATE_TAG);
        const btn = button(box, profileName(A));
        await expectWithin(btn, box, '프로필 버튼');
        expect((await rect(btn)).width, '아바타 옆에 닉네임이 보임').toBeGreaterThan(28 + 24);
        expect(await pageOverflow(page)).toBeLessThanOrEqual(0);
    });
});

test.describe('22. 대비와 포커스 윤곽선', () => {
    test('마이페이지: 이미지 버튼 아이콘(기본·올리는 중)·오류 문구·글 버튼·확인 모달', async ({ page }) => {
        await serveImages(page);
        const card = await openMypage(page, { extra: { errors: { [DELETE_KEY]: nest(500) } } });
        const icon = changeButton(page).locator('svg');
        await expectContrast(icon, '이미지 버튼 아이콘', 3);
        await expectContrast(resetButton(page), RESET);
        await pick(page, { name: 'a.gif', mimeType: 'image/gif', buffer: Buffer.from('x') });
        await expectContrast(card.getByRole('alert'), '오류 문구');
        await expectFocusRing(page, changeButton(page), CHANGE);
        await expectFocusRing(page, resetButton(page), RESET);
        const d = await openReset(page);
        for (const [loc, name] of [
            [d.getByRole('heading'), '모달 제목'],
            [d.getByText(RESET_DESC, { exact: true }), '모달 설명'],
            [button(d, CANCEL), CANCEL],
            [button(d, RESET_OK), RESET_OK],
        ] as const) {
            await expectContrast(loc, name);
        }
        for (const type of await d.getByRole('button').evaluateAll((els) => els.map((e) => e.getAttribute('type')))) expect(type).toBe('button');
        await okButton(d).click();
        await expectContrast(d.getByRole('alert'), '모달 오류 문구');
        await button(d, CANCEL).click();
        await expect(resetButton(page)).toHaveAttribute('type', 'button');
        const { held, release } = await holdRequests(page, 'PUT', IMAGE_API);
        await pick(page, imageFile());
        await expect.poll(() => held.length).toBe(1);
        await expectContrast(icon, '올리는 중 아이콘', 3);
        release();
    });

    test('프로필 버튼 닉네임·윤곽선, 출제자 닉네임, 모달, "내보내기"', async ({ page }) => {
        await serveImages(page);
        /** 닉네임 글자를 그리는 요소(그 글자색을 잰다) */
        const nickOf = async (btn: Locator, who: Who) => {
            const key = `qa-nick-${++markSeq}`;
            const ok = await btn.evaluate(
                (el, { nickname, key }) => {
                    const w = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
                    for (let n = w.nextNode(); n; n = w.nextNode()) {
                        if ((n.textContent ?? '').trim() !== nickname) continue;
                        n.parentElement?.setAttribute('data-qa-nick', key);
                        return true;
                    }
                    return false;
                },
                { nickname: who.nickname, key },
            );
            expect(ok, `${who.nickname} 글자`).toBe(true);
            return page.locator(`[data-qa-nick="${key}"]`);
        };
        await openSettings(page);
        for (const who of [ME, A]) {
            const btn = button(ranking(page), profileName(who));
            await expectContrast(await nickOf(btn, who), `랭킹 ${who.nickname}`);
            await expectFocusRing(page, btn, `랭킹 ${who.nickname}`);
        }
        await expectContrast(text(button(memberRow(page, A), `${A.nickname} 내보내기`), '내보내기').or(button(memberRow(page, A), `${A.nickname} 내보내기`)).last(), '"내보내기"');
        await expectContrast(await nickOf(button(memberRow(page, A), profileName(A)), A), '멤버 관리 닉네임');

        await openAnswers(page);
        const creator = button(creatorLine(page, HOST), profileName(HOST));
        await expectContrast(creator, '출제자 닉네임');
        await expectFocusRing(page, creator, '출제자 닉네임');
        const item = await answerItem(page, A_TEXT);
        const commenter = await commentProfile(page, item, C1, HOST);
        await expectContrast(await nickOf(commenter, HOST), '댓글 출제자 닉네임');
        await expectFocusRing(page, commenter, '댓글 작성자');
        await commenter.click();
        const d = await expectProfileModal(page, HOST, imageOf(HOST));
        await expectContrast(d.getByRole('heading'), '모달 닉네임');
        await expectContrast(button(d, CLOSE).locator('svg').or(button(d, CLOSE)).last(), '닫기 아이콘', 3);
        await expectFocusRing(page, button(d, CLOSE), CLOSE);
    });
});

test.describe('24. 프로필 카드 이메일 글자 대비', () => {
    for (const editable of [true, false]) {
        test(`4.5 이상(이미지 신호 ${editable ? '있음' : '없음'})`, async ({ page }) => {
            await serveImages(page);
            const card = await openMypage(page, { editable });
            await expectContrast(text(card, EMAIL), '이메일');
        });
    }
});

// ═════════════════════════════════════════════════════════════
// 문제 이미지 4MB(23)
// ═════════════════════════════════════════════════════════════
test.describe('23. 문제 이미지 올리기도 4MB', () => {
    const DEEPS_IMAGE = `/studies/${S}/deeps/images`;
    const stored = `https://${IMAGE_HOST}/quiz/1.webp`;
    const visibleText = (page: Page) => page.locator('body').evaluate((el) => (el as HTMLElement).innerText);
    /** 편집기 도구 줄로 파일을 고른다 */
    const attach = async (page: Page, editor: Locator, file: PickFile) => {
        // 실패한 뒤에는 편집기 안에 올리기 칸이 남을 수 있다. 있으면 그 칸(마지막), 없으면 도구 줄 버튼을 누른다
        const tool = editor.locator('xpath=ancestor::*[.//button][1]').getByRole('button', { name: /이미지/ }).last();
        const [chooser] = await Promise.all([page.waitForEvent('filechooser'), tool.click()]);
        await chooser.setFiles(file);
    };
    /** size 바이트 PNG를 편집기 본문에 끌어다 놓는다 */
    const drop = (editor: Locator, size: number) =>
        editor.evaluate(
            (el, { png, size }) => {
                const bytes = new Uint8Array(size);
                bytes.set(Uint8Array.from(atob(png), (c) => c.charCodeAt(0)));
                const dataTransfer = new DataTransfer();
                dataTransfer.items.add(new File([bytes], 'drop.png', { type: 'image/png' }));
                const r = el.getBoundingClientRect();
                const at = { clientX: r.x + 20, clientY: r.y + 20, bubbles: true, cancelable: true, dataTransfer };
                const target = document.elementFromPoint(at.clientX, at.clientY) ?? el;
                target.dispatchEvent(new DragEvent('dragover', at));
                target.dispatchEvent(new DragEvent('drop', at));
            },
            { png: PNG64.toString('base64'), size },
        );

    for (const how of ['파일 선택', '끌어다 놓기']) {
        const openEditor = async (page: Page) => {
            await serveImages(page);
            await openAt(page, `${STUDY}/create-quiz`, '문제 출제하기');
            const editor = page.locator('[contenteditable="true"]').first();
            await expect(editor).toBeVisible();
            await editor.click();
            return editor;
        };
        const send = (page: Page, editor: Locator) => (how === '파일 선택' ? attach(page, editor, imageFile()) : drop(editor, 1000));

        test(`출제 편집기 ${how}: 401이면 세션 만료 안내가 업로드 실패 안내로 바뀌지 않고, "확인"을 누르면 /login`, async ({ page }) => {
            const editor = await openEditor(page);
            await dropSession();
            await send(page, editor);
            await expectSessionExpiredOnTop(page);
        });

        test(`출제 편집기 ${how}: 500이면 업로드 실패 안내, 확인하면 그 화면 그대로`, async ({ page }) => {
            const editor = await openEditor(page);
            await patchFakes({ errors: { [`POST ${DEEPS_IMAGE}`]: nest(500, IMAGE_MSG.storage) } });
            await send(page, editor);
            const notice = page.getByRole('alertdialog', { name: '이미지 업로드에 실패했어요', exact: true });
            await expect(notice).toBeVisible({ timeout: 10_000 });
            await expect(page.getByText(SESSION_EXPIRED)).toHaveCount(0);
            expect(await backendCalls('POST', DEEPS_IMAGE)).toHaveLength(1);
            await button(notice, '확인').click();
            await expect(notice).toHaveCount(0);
            await expect(editor).toBeVisible();
            await expect(page).toHaveURL(`${BROWSER_URL}${STUDY}/create-quiz`);
        });
    }

    for (const [name, url, heading] of [
        ['출제 편집기', `${STUDY}/create-quiz`, '문제 출제하기'],
        ['답변 편집기', `${STUDY}/quiz/${Q_ONGOING}`, ONGOING_TITLE],
    ]) {
        test(`${name}: 1바이트 넘으면 요청 없이 "4MB" 안내, 정확히 4MB는 보내고 본문에 들어간다`, async ({ page }) => {
            await serveImages(page);
            await openAt(page, url, heading, { extra: { mutations: { [`POST ${DEEPS_IMAGE}`]: { url: stored } } } });
            const editor = page.locator('[contenteditable="true"]').first();
            await expect(editor).toBeVisible();
            const api = watchApi(page);
            await editor.click();
            await attach(page, editor, imageFile('png', IMAGE_LIMIT + 1));
            await expect.poll(() => visibleText(page), { message: '크기 안내' }).toMatch(/4\s*MB/);
            expect(await visibleText(page)).not.toMatch(/5\s*MB/);
            expect(api.filter((r) => r.startsWith('POST'))).toEqual([]);
            await expect(editor.locator('img')).toHaveCount(0);
            // 안내가 편집기를 덮는 모달이면 닫고 이어 간다
            const confirm = page.getByRole('button', { name: '확인', exact: true }).filter({ visible: true });
            if (await confirm.count()) await confirm.click();
            await expect(confirm).toHaveCount(0);
            await attach(page, editor, imageFile('png', IMAGE_LIMIT));
            await expect(editor.locator(`img[src="${stored}"]`)).toHaveCount(1, { timeout: 10_000 });
            const sent = (await backendCalls('POST', DEEPS_IMAGE)).map((c) => (c.body as MultipartBody).multipart?.map((p) => p.size));
            expect(sent).toEqual([[IMAGE_LIMIT]]);
        });

        test(`${name}: 본문에 끌어다 놓아도 1바이트 넘으면 요청 없이 안내, 정확히 4MB는 보내고 본문에 들어간다`, async ({ page }) => {
            await serveImages(page);
            await openAt(page, url, heading, { extra: { mutations: { [`POST ${DEEPS_IMAGE}`]: { url: stored } } } });
            const editor = page.locator('[contenteditable="true"]').first();
            await expect(editor).toBeVisible();
            await editor.click();
            const api = watchApi(page);
            await drop(editor, IMAGE_LIMIT + 1);
            const notice = page.getByRole('alertdialog').filter({ hasText: /4\s*MB/ });
            await expect(notice).toBeVisible({ timeout: 10_000 });
            expect(api.filter((r) => r.startsWith('POST'))).toEqual([]);
            await expect(editor.locator('img')).toHaveCount(0);
            await button(notice, '확인').click();
            await expect(notice).toHaveCount(0);
            await drop(editor, IMAGE_LIMIT);
            await expect(editor.locator(`img[src="${stored}"]`)).toHaveCount(1, { timeout: 10_000 });
            const sent = (await backendCalls('POST', DEEPS_IMAGE)).map((c) => (c.body as MultipartBody).multipart?.map((p) => p.size));
            expect(sent).toEqual([[IMAGE_LIMIT]]);
        });
    }
});
