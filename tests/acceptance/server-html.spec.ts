// 이슈 #229: require(ESM)이 꺼진 Node에서도 서버가 화면을 그린다(구현 전에 완료 조건만 보고 씀)
//
// 배경: 서버 렌더링이 500이어도 브라우저가 화면을 다시 그려 정상처럼 보인다. 그래서 여기서는 브라우저로 열지 않고
// HTTP 상태와 서버가 보낸 HTML 원본만 본다. 앱 서버는 require(ESM)을 끄고 뜬다(support/app-server.mjs).
//
// QA가 정한 해석
// - "실제 본문이 있다": script·style·template·noscript를 뺀 HTML에 그 화면의 h1(내용이 있으면 그 내용도)이 있고,
//   오류 템플릿(html#__next_error__)이 아니며, 서버에서 그리다 실패해 브라우저로 넘긴 자리가 없다.
// - 탐색·내 학습·의견함 목록과 마이페이지 정보는 지금도 브라우저가 따로 읽는다. 그래서 목록 내용은 보지 않고,
//   마이페이지는 h1 대신 메뉴와 "불러오는 중" 자리가 서버 HTML에 있는지 본다(조건 5: 동작은 바뀌지 않는다).
// - 화면 데이터로 script 안에 실린 원본 글은 실행되지 않으므로 보지 않는다. 문서 요소로 남은 것만 본다.
// - HTML은 DOMParser로 읽는다(스크립트 실행·요청 없음).
import type { APIRequestContext, Page } from '@playwright/test';
import { test, expect } from './support/browser';
import { uuid } from './support/comment-shape.mjs';
import { APP_URL, BACKEND_URL, BROWSER_URL } from './support/env';
import { DESC as EXPLORE_DESC } from './support/explore';
import { resetFakes, type FakeState } from './support/fakes';
import * as F from './support/feedback';
import { HOME_TITLE } from './support/home';
import { learningDetail } from './support/my-learning-shape.mjs';

const Q = 'q-229';
const QUIZ_TITLE = '서버에서 그리는 문제 (테스트)';
const ITEM_ID = uuid(22900);
const ITEM_TITLE = '서버에서 그리는 학습 문제 (테스트)';
const QUIZ_PATH = `${F.STUDY_PATH}/quiz/${Q}`;
const ITEM_PATH = `/my-learning/${ITEM_ID}`;
const IMAGE = `${BACKEND_URL}/images/server-html.png`;
const LINK = 'https://docs.example.test/guide';
const MARK = '__qaServerHtml';

/** 정상 글·코드 블록·이미지 사이에 위험한 것을 섞은 본문. 정상 부분은 남고 위험한 것만 없어져야 한다 */
const mixed = (name: string) =>
    [
        `<p>${name} 첫 문단 <strong>${name} 강조</strong> <a href="${LINK}">${name} 안전한 링크</a></p>`,
        `<script>window.${MARK}=1</script>`,
        `<img src="${IMAGE}" alt="${name} 그림" onerror="window.${MARK}=2">`,
        `<p onclick="window.${MARK}=3">${name} 둘째 문단</p>`,
        `<svg onload="window.${MARK}=4"><script>window.${MARK}=5</script></svg>`,
        `<p><a href="javascript:window.${MARK}=6">${name} 위험한 링크</a></p>`,
        `<p><a href=" JaVa&#9;ScRiPt:window.${MARK}=7">${name} 꾸민 링크</a></p>`,
        `<iframe src="javascript:window.${MARK}=8"></iframe>`,
        `<pre><code>const ${MARK}Code = 1 &lt; 2;</code></pre>`,
        `<p>${name} 끝 문단</p>`,
    ].join('');

const DESC = '본문 (테스트)';
const SOLUTION = '해설 (테스트)';
const MINE = '내 답 (테스트)';

function world({ expired = false, isAdmin = true }: { expired?: boolean; isAdmin?: boolean } = {}): Partial<FakeState> {
    const createdAt = '2020-01-01T00:00:00.000Z';
    const expiredAt = expired ? '2020-01-04T00:00:00.000Z' : '2099-01-04T00:00:00.000Z';
    const creator = { nickname: '출제자 (테스트)', profileImageUrl: '' };
    const item = {
        deepsId: ITEM_ID,
        studyId: 'study-229',
        studyTitle: '끝난 스터디 (테스트)',
        studyStatus: 'ENDED' as const,
        isMember: false,
        title: ITEM_TITLE,
        type: 'SUBJECTIVE' as const,
        expiredAt: '2020-01-04T00:00:00.000Z',
        revealed: true,
    };
    return F.feedbackFakes({
        isAdmin,
        extra: {
            feedback: [F.opinion(1)],
            answersBackend: true,
            learning: {
                answered: [{ ...item, at: '2020-01-02T00:00:00.000Z', result: 'CORRECT', content: '목록 답 (테스트)', lateSolved: false }],
                created: [],
            },
            learningDeeps: {
                [ITEM_ID]: learningDetail({
                    ...item,
                    createdAt,
                    description: mixed(DESC),
                    explanation: mixed(SOLUTION),
                    answer: { content: mixed(MINE), submittedAt: '2020-01-02T00:00:00.000Z', result: 'CORRECT' },
                }),
            },
            responses: {
                [`/studies/${F.STUDY.id}/deeps`]: [
                    { id: Q, title: QUIZ_TITLE, creator, createdAt, expiredAt, isSubmitted: false, isCreator: false, submittedCount: 0 },
                ],
                [`/studies/${F.STUDY.id}/deeps/${Q}`]: {
                    id: Q,
                    title: QUIZ_TITLE,
                    description: mixed(DESC),
                    durationSeconds: 3 * 24 * 60 * 60,
                    createdAt,
                    expiredAt,
                    hint: null,
                    myAnswerStatus: 'NOT_SUBMITTED',
                    isCreatedByMe: false,
                    hasAnswers: false,
                    creator,
                    explanation: mixed(SOLUTION),
                },
            },
        },
    });
}

const get = (request: APIRequestContext, path: string, signedIn: boolean) =>
    request.get(APP_URL + path, { maxRedirects: 0, headers: signedIn ? { Cookie: 'refresh_token=refresh-e2e' } : {} });

/** 서버 HTML 원본을 실행 없이 읽는다 */
const read = (page: Page, html: string) =>
    page.evaluate(
        ({ html, mark }) => {
            const doc = new DOMParser().parseFromString(html, 'text/html');
            const squash = (s: string | null) => (s ?? '').replace(/\s+/g, ' ').trim();
            // 서버에서 그리다 실패한 자리는 React가 <template data-dgst|data-msg>로 표시한다. 일부러 브라우저에서만 그리는 자리는 뺀다.
            const failed = [...doc.querySelectorAll('template[data-dgst], template[data-msg]')]
                .filter((t) => t.getAttribute('data-dgst') !== 'BAILOUT_TO_CLIENT_SIDE_RENDERING')
                .map((t) => t.outerHTML.slice(0, 300));
            const danger: string[] = [];
            for (const el of doc.querySelectorAll('*')) {
                if (el.localName === 'script') {
                    if (squash(el.textContent).startsWith(`window.${mark}`)) danger.push(el.outerHTML.slice(0, 200));
                    continue;
                }
                for (const { name, value } of el.attributes) {
                    // 브라우저처럼 주소 앞의 공백·제어 문자와 중간의 탭·줄바꿈을 무시한다.
                    const scheme = value.replace(/[\u0000-\u0020]/g, '').toLowerCase();
                    if (/^on/i.test(name) || scheme.startsWith('javascript:')) danger.push(`<${el.localName} ${name}="${value}">`);
                }
            }
            for (const el of doc.querySelectorAll('script, style, template, noscript')) el.remove();
            return {
                isErrorTemplate: doc.documentElement.id === '__next_error__',
                failed,
                danger,
                text: squash(doc.body.textContent),
                h1: [...doc.querySelectorAll('h1')].map((el) => squash(el.textContent)),
                strong: [...doc.querySelectorAll('strong')].map((el) => squash(el.textContent)),
                code: [...doc.querySelectorAll('pre code')].map((el) => squash(el.textContent)),
                images: [...doc.querySelectorAll('img')].map((el) => ({ src: el.getAttribute('src'), alt: el.getAttribute('alt') })),
                links: [...doc.querySelectorAll('a')].map((el) => ({ text: squash(el.textContent), href: el.getAttribute('href') })),
            };
        },
        { html, mark: MARK },
    );

/** 로그인 상태로 받은 서버 HTML이 200이고 오류 템플릿이 아닌지 본 뒤 돌려준다 */
async function expectRendered(page: Page, request: APIRequestContext, path: string) {
    const res = await get(request, path, true);
    expect(res.status(), `${path}: 서버 상태 코드`).toBe(200);
    const doc = await read(page, await res.text());
    expect(doc.isErrorTemplate, `${path}: 오류 템플릿이 아님`).toBe(false);
    expect(doc.failed, `${path}: 서버에서 그리다 실패한 자리 없음`).toEqual([]);
    return doc;
}

async function expectToLogin(request: APIRequestContext, path: string) {
    const res = await get(request, path, false);
    expect(res.status(), `${path}: 서버 상태 코드`).toBe(307);
    const to = new URL(res.headers().location ?? 'missing:', BROWSER_URL);
    expect([APP_URL, BROWSER_URL], `${path}: 같은 사이트로 이동`).toContain(to.origin);
    expect(to.pathname, `${path}: 이동할 곳`).toBe('/login');
}

test.beforeEach(async () => {
    await resetFakes(world());
});

test.describe('조건 1·3: 비로그인으로 열면 서버가 /login으로 307을 돌려준다', () => {
    for (const [name, path] of [
        ['홈', '/'],
        ['스터디', F.STUDY_PATH],
        ['의견함', F.INBOX_PATH],
        // 완료 조건 밖의 추가 경계: 로그인이 필요한 나머지 화면
        ['문제', QUIZ_PATH],
        ['출제', `${F.STUDY_PATH}/create-quiz`],
        ['마이페이지', '/mypage'],
        ['탐색', '/explore'],
        ['내 학습', '/my-learning'],
        ['내 학습 문제 하나', ITEM_PATH],
    ]) {
        test(name, async ({ request }) => {
            await expectToLogin(request, path);
        });
    }
});

test.describe('조건 2·3: 로그인 상태로 열면 200이고 서버 HTML에 본문이 있다', () => {
    for (const { name, path, h1, texts } of [
        { name: '홈', path: '/', h1: HOME_TITLE, texts: [F.STUDY.title] },
        { name: '스터디', path: F.STUDY_PATH, h1: F.STUDY.title, texts: [] },
        { name: '문제', path: QUIZ_PATH, h1: QUIZ_TITLE, texts: [`${DESC} 첫 문단`, `${DESC} 끝 문단`] },
        { name: '출제', path: `${F.STUDY_PATH}/create-quiz`, h1: '문제 출제하기', texts: [] },
        { name: '마이페이지', path: '/mypage', h1: null, texts: [F.SEND_ITEM, '불러오는 중'] },
        { name: '탐색', path: '/explore', h1: '탐색', texts: [EXPLORE_DESC] },
        { name: '내 학습', path: '/my-learning', h1: '내 학습', texts: ['푼 문제', '낸 문제'] },
        { name: '내 학습 문제 하나', path: ITEM_PATH, h1: ITEM_TITLE, texts: [`${DESC} 첫 문단`, `${SOLUTION} 첫 문단`] },
        { name: '의견함(관리자)', path: F.INBOX_PATH, h1: F.INBOX_ITEM, texts: [] },
    ]) {
        test(name, async ({ page, request }) => {
            const doc = await expectRendered(page, request, path);
            if (h1) expect(doc.h1, `${path}: 서버 HTML의 h1`).toContain(h1);
            for (const t of texts) expect(doc.text, `${path}: 서버 HTML의 본문`).toContain(t);
        });
    }

    test('의견함: 관리자가 아니면 500이 아니라 404', async ({ request }) => {
        await resetFakes(world({ isAdmin: false }));
        expect((await get(request, F.INBOX_PATH, true)).status()).toBe(404);
    });
});

test.describe('조건 4: 서버 HTML의 본문에 위험한 것은 없고 정상 내용은 남는다', () => {
    for (const { name, path, expired, parts } of [
        { name: '문제 본문', path: QUIZ_PATH, expired: false, parts: [DESC] },
        { name: '마감된 문제의 본문과 공식 해설', path: QUIZ_PATH, expired: true, parts: [DESC, SOLUTION] },
        { name: '내 학습 문제 하나의 본문·해설·내 답', path: ITEM_PATH, expired: false, parts: [DESC, SOLUTION, MINE] },
    ]) {
        test(name, async ({ page, request }) => {
            await resetFakes(world({ expired }));
            const doc = await expectRendered(page, request, path);
            expect(doc.danger, '스크립트·이벤트 속성·javascript: 주소').toEqual([]);
            for (const part of parts) {
                for (const t of ['첫 문단', '둘째 문단', '위험한 링크', '꾸민 링크', '끝 문단']) {
                    expect(doc.text, '정상 글').toContain(`${part} ${t}`);
                }
                expect(doc.strong, '강조').toContain(`${part} 강조`);
                expect(doc.links, '안전한 링크').toContainEqual({ text: `${part} 안전한 링크`, href: LINK });
                expect(doc.images, '이미지').toContainEqual({ src: IMAGE, alt: `${part} 그림` });
            }
            expect(doc.code.filter((c) => c === `const ${MARK}Code = 1 < 2;`), '코드 블록').toHaveLength(parts.length);
        });
    }
});

// 위 시험이 늘 통과하는 검사가 되지 않게, 정리하지 않은 본문을 넣으면 위험한 것을 모두 잡는지 본다.
test('검사 도구: 정리하지 않은 HTML이면 위험한 것을 모두 잡고 오류 템플릿·실패한 자리도 알아본다', async ({ page }) => {
    const raw = await read(page, `<html id="__next_error__"><body>${mixed(DESC)}<template data-dgst="1"></template></body></html>`);
    expect(raw.isErrorTemplate).toBe(true);
    expect(raw.failed).toHaveLength(1);
    for (let n = 1; n <= 8; n += 1) {
        expect(raw.danger.filter((d) => d.includes(`window.${MARK}=${n}`)), `위험한 것 ${n}`).not.toEqual([]);
    }
    expect(raw.text).toContain(`${DESC} 끝 문단`);
    expect(raw.code).toEqual([`const ${MARK}Code = 1 < 2;`]);
    expect(raw.images).toEqual([{ src: IMAGE, alt: `${DESC} 그림` }]);
    expect(raw.links).toContainEqual({ text: `${DESC} 안전한 링크`, href: LINK });
});
