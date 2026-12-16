'use client';

import { useEffect, useId, useRef, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import cn from 'classnames';
import { SearchIcon, XIcon } from '@/components/icons';
import { iconButtonClass, secondaryButtonClass } from '@/components/studyParts';
import StudyDetailModal from '@/app/(home)/components/StudyDetailModal';
import StudyJoinModal from '@/app/(home)/components/StudyJoinModal';
import { dashedBoxClass } from '@/app/study/components/answerCardParts';
import { secondaryOffClass } from '@/app/study/[studyId]/quiz/[quizId]/components/hintParts';
import type { StudyResponse } from '@/types/study';
import { triggerAlertModal } from '@/utils/alertModalStore';
import { triggerSessionExpired } from '@/utils/sessionExpiredStore';
import { ExploreCard, ExploreSkeletons, listGridClass } from './ExploreCard';
import {
    exploreHref,
    limitTyped,
    normalizeQuery,
    parseExplorePage,
    type ExplorePage,
    type ExploreStudy,
} from './exploreModel';

/*
 * #192(3-10) 스터디 탐색 화면(docs/stage3-10-design.md).
 * - 검색어의 원본은 주소 ?q=다. 검색은 주소만 바꾸고(history.pushState, Next가 useSearchParams에 반영),
 *   주소의 검색어가 바뀌면(뒤로·앞으로 포함) 검색칸과 목록을 거기에 맞춘다.
 * - 처음 20개를 읽고 "더 보기"로 이어 붙인다.
 * - 카드를 누르면 미리보기를 새로 읽은 뒤 홈의 상세·참여 모달을 연다.
 */

const PAGE_SIZE = 20;

const LIST_LOADING = '탐색 목록을 불러오는 중';
const LIST_FAILED = '탐색 목록을 불러오지 못했어요.';
const MORE_FAILED = '목록을 더 불러오지 못했어요. 잠시 후 다시 시도해 주세요.';
const BUSY = '불러오는 중…';

const focusRingClass =
    'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus';

type PageResult =
    | { ok: true; page: ExplorePage }
    | { ok: false; message: string };

/** 실패면 보일 문구(백엔드 message, 없으면 기본 문구). 401이면 세션 만료 흐름 */
async function fetchPage(q: string, cursor: string | null): Promise<PageResult> {
    const query = new URLSearchParams({ limit: String(PAGE_SIZE) });
    if (q) query.set('q', q);
    if (cursor) query.set('cursor', cursor);
    try {
        const res = await fetch(`/api/explore/studies?${query}`);
        if (res.ok) {
            const page = parseExplorePage(await res.json().catch(() => null));
            return page ? { ok: true, page } : { ok: false, message: LIST_FAILED };
        }
        if (res.status === 401) triggerSessionExpired();
        // 404는 그 API가 없는 옛 백엔드라 "Cannot GET …" 글을 보이지 않는다(조건 24)
        else if (res.status !== 404) {
            const data = await res.json().catch(() => null);
            if (typeof data?.message === 'string' && data.message)
                return { ok: false, message: data.message };
        }
    } catch {
        // 네트워크 오류: 기본 문구
    }
    return { ok: false, message: LIST_FAILED };
}

/** 카드를 눌렀을 때의 최신 정보 */
async function fetchPreview(
    studyId: string,
): Promise<{ study: StudyResponse | null; notFound: boolean }> {
    try {
        const res = await fetch(
            `/api/studies/${encodeURIComponent(studyId)}/preview`,
        );
        if (!res.ok) return { study: null, notFound: res.status === 404 };
        const data = await res.json();
        const valid = typeof data?.id === 'string' && Array.isArray(data.tags);
        return { study: valid ? data : null, notFound: false };
    } catch {
        return { study: null, notFound: false };
    }
}

/** 지금 주소의 검색어. 검색 직후에는 useSearchParams보다 먼저 바뀌어 있다 */
const addressQuery = () =>
    normalizeQuery(new URLSearchParams(window.location.search).get('q'));

/** 입력칸의 글을 50자로 맞춘다. 넘친 글을 뺄 때 커서가 끝으로 가지 않게 입력칸을 직접 고친다 */
function limitInput(input: HTMLInputElement): string {
    const { value, caret } = limitTyped(
        input.value,
        input.selectionStart ?? input.value.length,
    );
    if (value !== input.value) {
        input.value = value;
        input.setSelectionRange(caret, caret);
    }
    return value;
}

type ListState =
    | {
          status: 'loading';
          /** 열려 있던 모달을 닫았으면 목록 이름으로(누른 카드가 사라졌다) */
          focus: 'heading' | null;
      }
    | { status: 'failed'; message: string; retrying: boolean; attempt: number }
    | {
          status: 'ready';
          items: ExploreStudy[];
          nextCursor: string | null;
          loadingMore: boolean;
          moreFailed: boolean;
          /** 그린 뒤 포커스를 옮길 곳: 카드 번호 또는 목록 이름(누른 버튼이 사라졌을 때) */
          focus: number | 'heading' | null;
      };

const readyState = (
    page: ExplorePage,
    focus: number | 'heading' | null = null,
): ListState => ({
    status: 'ready',
    ...page,
    loadingMore: false,
    moreFailed: false,
    focus,
});

function statusText(state: ListState, q: string): string {
    if (state.status === 'loading') return LIST_LOADING;
    if (state.status === 'failed') return '';
    if (state.items.length > 0)
        return `스터디 ${state.items.length}개를 불러왔어요.`;
    return q ? '검색 결과가 없어요.' : '공개된 스터디가 없어요.';
}

export function ExploreClient() {
    const q = normalizeQuery(useSearchParams().get('q'));
    const headingId = useId();
    const moreErrorId = useId();
    const inputRef = useRef<HTMLInputElement>(null);
    const sectionRef = useRef<HTMLElement>(null);
    const headingRef = useRef<HTMLHeadingElement>(null);
    const listRef = useRef<HTMLUListElement>(null);

    const [text, setText] = useState(q);
    const [shownQ, setShownQ] = useState(q);
    const [state, setState] = useState<ListState>({
        status: 'loading',
        focus: null,
    });
    // 검색으로 주소에 넣었고 아직 q에 반영되지 않은 검색어들
    const [pushed, setPushed] = useState<string[]>([]);
    // 같은 검색어로 다시 찾을 때 올린다
    const [round, setRound] = useState(0);
    const [opening, setOpening] = useState<{
        study: ExploreStudy;
        button: HTMLButtonElement;
    } | null>(null);
    const [dialog, setDialog] = useState<{
        study: StudyResponse;
        isMember: boolean;
    } | null>(null);

    // 주소의 검색어가 바뀌면 앞 결과를 바로 지운다(앞 검색어의 카드를 새 결과로 오해하지 않게).
    if (q !== shownQ) {
        setShownQ(q);
        // 직접 검색한 것이면 검색칸은 이미 맞다. 그 뒤에 친 글을 되돌리지 않는다.
        const index = pushed.indexOf(q);
        setPushed(pushed.slice(index + 1));
        if (index < 0) setText(q);
        setState({ status: 'loading', focus: dialog ? 'heading' : null });
        setOpening(null);
        setDialog(null);
    }

    // 검색이 반영되기 전에 뒤로 가면 q가 바뀌지 않으므로 검색칸을 여기서 주소에 맞춘다.
    useEffect(() => {
        const onPopState = () => {
            if (window.location.pathname !== '/explore') return;
            setPushed([]);
            setText(addressQuery());
        };
        window.addEventListener('popstate', onPopState);
        return () => window.removeEventListener('popstate', onPopState);
    }, []);

    useEffect(() => {
        let stale = false;
        (async () => {
            const result = await fetchPage(q, null);
            if (stale) return;
            setState(
                result.ok
                    ? readyState(result.page)
                    : {
                          status: 'failed',
                          message: result.message,
                          retrying: false,
                          attempt: 0,
                      },
            );
        })();
        return () => {
            stale = true;
        };
    }, [q, round]);

    useEffect(() => {
        if (state.status === 'failed' || state.focus === null) return;
        if (state.status === 'loading') {
            headingRef.current?.focus();
            return;
        }
        // 기다리는 동안 검색칸이나 모달로 옮겨 갔으면 포커스를 빼앗지 않는다.
        const active = document.activeElement;
        if (active && active !== document.body && !sectionRef.current?.contains(active))
            return;
        const target =
            state.focus === 'heading'
                ? headingRef.current
                : listRef.current?.children[state.focus]?.querySelector('button');
        target?.focus();
    }, [state]);

    useEffect(() => {
        if (!opening) return;
        let stale = false;
        (async () => {
            const { study, notFound } = await fetchPreview(opening.study.id);
            if (stale) return;
            setOpening(null);
            // 버튼을 눌러도 포커스가 가지 않는 브라우저(Safari)에서도 닫은 뒤 이 카드로 돌아오게 한다.
            opening.button.focus({ preventScroll: true });
            if (study) {
                setDialog({ study, isMember: opening.study.isMember });
            } else {
                triggerAlertModal(
                    notFound
                        ? {
                              title: '조회 실패',
                              message: '지금은 볼 수 없는 스터디예요.',
                          }
                        : {
                              title: '오류 발생',
                              message:
                                  '스터디 정보를 불러오지 못했어요. 잠시 후 다시 시도해 주세요.',
                          },
                );
            }
        })();
        return () => {
            stale = true;
        };
    }, [opening]);

    const search = (value: string) => {
        const next = normalizeQuery(value);
        setText(next);
        if (next === addressQuery()) {
            setState({ status: 'loading', focus: null });
            setOpening(null);
            setRound((n) => n + 1);
        } else {
            setPushed((prev) => [...prev, next]);
            window.history.pushState(null, '', exploreHref(next));
        }
    };

    /** 검색어 지우기·전체 보기: 검색 중이었으면 전체 목록으로 돌아간다 */
    const clear = () => {
        if (addressQuery()) search('');
        else setText('');
        inputRef.current?.focus();
    };

    // 요청을 보낸 뒤 다른 검색으로 바뀌었으면(state가 새것이면) 그 응답은 버린다.
    const retry = async () => {
        if (state.status !== 'failed' || state.retrying) return;
        const started: ListState = { ...state, retrying: true };
        setState(started);
        const result = await fetchPage(q, null);
        const next: ListState = result.ok
            ? readyState(result.page, 'heading')
            : // attempt가 바뀌면 문구 줄을 새로 그려 실패를 다시 알린다
              {
                  status: 'failed',
                  message: result.message,
                  retrying: false,
                  attempt: started.attempt + 1,
              };
        setState((prev) => (prev === started ? next : prev));
    };

    const loadMore = async () => {
        if (state.status !== 'ready' || !state.nextCursor || state.loadingMore) return;
        const started: ListState = {
            ...state,
            loadingMore: true,
            moreFailed: false,
            focus: null,
        };
        setState(started);
        const result = await fetchPage(q, state.nextCursor);
        let next: ListState;
        if (result.ok) {
            const seen = new Set(started.items.map((item) => item.id));
            const added = result.page.items.filter((item) => !seen.has(item.id));
            const { nextCursor } = result.page;
            next = readyState(
                { items: [...started.items, ...added], nextCursor },
                added.length > 0
                    ? started.items.length
                    : nextCursor
                      ? null
                      : 'heading',
            );
        } else {
            next = { ...started, loadingMore: false, moreFailed: true };
        }
        setState((prev) => (prev === started ? next : prev));
    };

    return (
        <div className="mx-auto w-full max-w-[1280px] px-4 py-8 md:px-8 md:py-10">
            <div className="mb-6">
                <h1 className="text-3xl font-black tracking-tight text-foreground-strong md:text-[34px]">
                    탐색
                </h1>
                <p className="mt-2 text-sm leading-6 break-keep text-foreground-muted">
                    방장이 공개한 스터디를 찾아 참여해 보세요.
                </p>
            </div>

            <form
                role="search"
                onSubmit={(event) => {
                    event.preventDefault();
                    search(text);
                }}
                className="mb-6 flex gap-2 sm:max-w-xl"
            >
                <div className="relative min-w-0 flex-1">
                    <SearchIcon className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-foreground-muted" />
                    {/* maxLength는 UTF-16으로 세어 이모지를 두 자로 보므로 쓰지 않고 limitInput으로 맞춘다 */}
                    <input
                        ref={inputRef}
                        type="search"
                        aria-label="스터디 검색"
                        placeholder="제목이나 태그로 찾기"
                        enterKeyHint="search"
                        autoComplete="off"
                        value={text}
                        onChange={(event) => {
                            // 한글 조합 중에 값을 바꾸면 조합이 깨진다. 조합이 끝난 뒤 자른다.
                            const composing = (event.nativeEvent as InputEvent)
                                .isComposing;
                            setText(
                                composing
                                    ? event.target.value
                                    : limitInput(event.target),
                            );
                        }}
                        onCompositionEnd={(event) =>
                            setText(limitInput(event.currentTarget))
                        }
                        onKeyDown={(event) => {
                            // 한글 조합 중 Enter(조합 확정)로는 찾지 않는다.
                            if (
                                event.key === 'Enter' &&
                                (event.nativeEvent.isComposing ||
                                    event.keyCode === 229)
                            )
                                event.preventDefault();
                        }}
                        className="h-11 w-full min-w-0 appearance-none rounded-xl border border-border-input bg-surface pr-11 pl-10 text-sm text-foreground-body outline-none placeholder:text-foreground-placeholder [&::-webkit-search-cancel-button]:appearance-none"
                    />
                    {text && (
                        <div className="absolute top-1 right-1">
                            <button
                                type="button"
                                aria-label="검색어 지우기"
                                onClick={clear}
                                className={cn(
                                    iconButtonClass,
                                    'focus-visible:outline-2 focus-visible:outline-offset-0 focus-visible:outline-focus',
                                )}
                            >
                                <XIcon className="size-4" />
                            </button>
                        </div>
                    )}
                </div>
                <button
                    type="submit"
                    className={cn(secondaryButtonClass, focusRingClass, 'h-11 shrink-0')}
                >
                    검색
                </button>
            </form>

            <section ref={sectionRef} aria-labelledby={headingId}>
                <h2
                    id={headingId}
                    ref={headingRef}
                    tabIndex={-1}
                    className="sr-only"
                >
                    스터디 목록
                </h2>
                <p role="status" className="sr-only">
                    {statusText(state, q)}
                </p>

                {state.status === 'loading' && <ExploreSkeletons />}

                {state.status === 'failed' && (
                    <div className={cn(dashedBoxClass, 'p-6 text-center')}>
                        <p
                            key={state.attempt}
                            role="alert"
                            className="text-base font-bold break-keep wrap-anywhere text-foreground-muted"
                        >
                            {state.message}
                        </p>
                        <button
                            type="button"
                            aria-disabled={state.retrying || undefined}
                            onClick={() => void retry()}
                            className={cn(
                                secondaryButtonClass,
                                secondaryOffClass,
                                focusRingClass,
                                'mt-3',
                            )}
                        >
                            {state.retrying ? BUSY : '다시 시도'}
                        </button>
                    </div>
                )}

                {state.status === 'ready' && state.items.length === 0 && (
                    <div className={cn(dashedBoxClass, 'p-8 text-center')}>
                        <p className="text-base font-bold break-keep wrap-anywhere text-foreground-muted">
                            {q
                                ? `‘${q}’에 맞는 스터디가 없어요.`
                                : '아직 공개된 스터디가 없어요.'}
                        </p>
                        {q ? (
                            <button
                                type="button"
                                onClick={clear}
                                className={cn(secondaryButtonClass, focusRingClass, 'mt-3')}
                            >
                                전체 보기
                            </button>
                        ) : (
                            <p className="mt-2 text-sm leading-6 break-keep text-foreground-muted">
                                방장이라면 스터디 설정에서 ‘탐색에 공개’를 켤 수
                                있어요.
                            </p>
                        )}
                    </div>
                )}

                {state.status === 'ready' && state.items.length > 0 && (
                    <>
                        <ul
                            ref={listRef}
                            aria-labelledby={headingId}
                            className={listGridClass}
                        >
                            {state.items.map((study) => (
                                <li key={study.id} className="flex min-w-0">
                                    <ExploreCard
                                        study={study}
                                        opening={opening?.study.id === study.id}
                                        onOpen={(button) => {
                                            if (!opening) setOpening({ study, button });
                                        }}
                                    />
                                </li>
                            ))}
                        </ul>
                        {state.moreFailed && (
                            <p
                                id={moreErrorId}
                                role="alert"
                                className="mt-4 text-xs leading-5 break-words text-error-hover"
                            >
                                {MORE_FAILED}
                            </p>
                        )}
                        {state.nextCursor && (
                            <button
                                type="button"
                                aria-disabled={state.loadingMore || undefined}
                                aria-describedby={
                                    state.moreFailed ? moreErrorId : undefined
                                }
                                onClick={() => void loadMore()}
                                className={cn(
                                    secondaryButtonClass,
                                    secondaryOffClass,
                                    focusRingClass,
                                    'w-full',
                                    state.moreFailed ? 'mt-2' : 'mt-4',
                                )}
                            >
                                {state.loadingMore ? BUSY : '더 보기'}
                            </button>
                        )}
                    </>
                )}
            </section>

            {dialog &&
                (dialog.isMember ? (
                    <StudyDetailModal
                        study={dialog.study}
                        onClose={() => setDialog(null)}
                    />
                ) : (
                    <StudyJoinModal
                        study={dialog.study}
                        onClose={() => setDialog(null)}
                    />
                ))}
        </div>
    );
}
