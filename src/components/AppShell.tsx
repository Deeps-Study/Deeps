'use client';

import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import type { UserProfileModel } from '@/types/user';
import { formatCoins, loadQuests, useCoinBalance } from '@/utils/coinStore';
import { NicknameText } from './NicknameText';
import { Avatar } from './profileParts';
import { CoinBadge, QuestSidebarNote } from './coinParts';
import {
    CircleHelpIcon,
    InboxIcon,
    MessageSquareIcon,
    SearchIcon,
} from './icons';
import FeedbackDialog from './FeedbackDialog';
import GuideTour, { readGuideSeen } from './GuideTour';
import { GUIDE_QUERY_KEY, GUIDE_TEXT } from '@/constants/guideTour';
import { FEEDBACK_TEXT, INBOX_PATH, INBOX_TEXT } from '@/constants/feedback';
import {
    readSidebarCollapsedCookie,
    writeSidebarCollapsedCookie,
} from './sidebarState';

/*
 * 홈·스터디·마이페이지 공통 레이아웃(이슈 #152 3단계).
 * - 넓은 폭(lg, 1024px 이상): 헤더 72px + 사이드바(접힘 76px / 펼침 240px)
 * - 좁은 폭(1023px 이하): 헤더 56px + 메뉴 버튼으로 여는 서랍
 * 접기 버튼과 메뉴는 44px 칸·아이콘 20px·왼쪽 여백 16px이라 아이콘 가로 중심이 38px로 같다.
 * 접힘 상태는 쿠키에 기억한다(sidebarState.ts). 서버 레이아웃이 읽은 값을 initialCollapsed로 받는다.
 * 서랍은 dialog로 포커스를 가두고(안에 닫기 버튼), 넓은 폭이 되면 닫히며, 열린 동안 뒤 본문 스크롤을 막는다.
 * #223: 주 메뉴 아래 "도움" 묶음(사용 안내). 홈에서 초기 안내(GuideTour)를 자동으로 띄우거나 "사용 안내"로 다시 연다.
 * #224: "도움" 묶음의 "의견 보내기"(창)와 관리자에게만 보이는 "의견함"(링크).
 */

interface AppShellProps {
    userProfile?: UserProfileModel;
    /** 관리자면 "도움" 묶음에 "의견함"을 보인다 */
    isAdmin?: boolean;
    /** 서버에서 읽은 sidebar_collapsed 쿠키 값. 첫 HTML 폭을 정한다. */
    initialCollapsed?: boolean;
    children: React.ReactNode;
}

const WIDE_QUERY = '(min-width: 1024px)';

// 접힘 상태의 원본은 쿠키다. 같은 화면의 구독자에게 바뀐 것을 알린다.
// 쿠키 쓰기가 막힌 브라우저에서는 메모리 값으로 화면 안 접기·펼치기만 동작한다(저장은 안 됨).
const collapsedListeners = new Set<() => void>();
let memoryCollapsed: boolean | null = null;

function subscribeCollapsed(listener: () => void) {
    collapsedListeners.add(listener);
    return () => {
        collapsedListeners.delete(listener);
    };
}

function getCollapsedSnapshot() {
    return memoryCollapsed ?? readSidebarCollapsedCookie() ?? false;
}

function setCollapsed(collapsed: boolean) {
    writeSidebarCollapsedCookie(collapsed);
    // 쿠키에 반영됐으면 쿠키를 따르고(다른 탭 변경도 반영), 막혔으면 메모리에 둔다.
    memoryCollapsed =
        readSidebarCollapsedCookie() === collapsed ? null : collapsed;
    collapsedListeners.forEach((listener) => listener());
}

/** 스크롤을 막을 때 사라지는 스크롤바 폭. 스크롤바가 자리를 차지하지 않으면 0. */
function scrollbarGutter() {
    return Math.max(
        0,
        window.innerWidth - document.documentElement.clientWidth,
    );
}

const FOCUSABLE =
    'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

function HomeIcon() {
    return (
        <svg
            aria-hidden="true"
            width="20"
            height="20"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
            className="size-5 shrink-0"
        >
            <path d="M3 10.5 12 3l9 7.5" />
            <path d="M5 9v11a1 1 0 0 0 1 1h4v-6h4v6h4a1 1 0 0 0 1-1V9" />
        </svg>
    );
}

function MenuIcon() {
    return (
        <svg
            aria-hidden="true"
            width="20"
            height="20"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            className="size-5 shrink-0"
        >
            <path d="M4 6h16M4 12h16M4 18h16" />
        </svg>
    );
}

function SidebarIcon() {
    return (
        <svg
            aria-hidden="true"
            width="20"
            height="20"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
            className="size-5 shrink-0"
        >
            <rect x="3" y="4" width="18" height="16" rx="2" />
            <path d="M9 4v16" />
        </svg>
    );
}

function CloseIcon() {
    return (
        <svg
            aria-hidden="true"
            width="20"
            height="20"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            className="size-5 shrink-0"
        >
            <path d="M6 6l12 12M18 6 6 18" />
        </svg>
    );
}

// #188(3-8) "내 학습" 메뉴 아이콘: 펼친 책(lucide book-open 모양을 손으로 옮김, 홈 아이콘과 같은 틀)
function BookOpenIcon() {
    return (
        <svg
            aria-hidden="true"
            width="20"
            height="20"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
            className="size-5 shrink-0"
        >
            <path d="M12 7v14" />
            <path d="M3 18a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1h5a4 4 0 0 1 4 4 4 4 0 0 1 4-4h5a1 1 0 0 1 1 1v13a1 1 0 0 1-1 1h-6a3 3 0 0 0-3 3 3 3 0 0 0-3-3z" />
        </svg>
    );
}

interface NavMenuProps {
    collapsed: boolean;
    onNavigate?: () => void;
    homeLinkRef?: React.Ref<HTMLAnchorElement>;
    /** 초기 안내가 짚는 사이드바 메뉴면 data-guide-target을 단다(서랍은 짚지 않는다) */
    guideTargets?: boolean;
}

interface NavItemProps {
    href: string;
    label: string;
    icon: React.ReactNode;
    active: boolean;
    collapsed: boolean;
    onNavigate?: () => void;
    linkRef?: React.Ref<HTMLAnchorElement>;
    guideTarget?: string;
}

/** 메뉴 항목 모양(링크·버튼 공용). 모든 메뉴가 같은 모양·크기·접힘 말풍선을 쓴다 */
function navItemClass(collapsed: boolean, active: boolean) {
    return `group relative flex h-11 items-center gap-3 rounded-xl px-3 text-sm font-bold ${
        collapsed ? 'w-11' : 'w-full'
    } ${
        active
            ? 'bg-primary-subtle text-primary-strong ring-1 ring-primary-edge'
            : 'text-foreground-muted hover:bg-canvas hover:text-foreground'
    }`;
}

/** 접힘: 이름은 숨기고 호버·키보드 포커스에서 옆에 보인다(접근 가능한 이름은 유지) */
function NavLabel({ label, collapsed }: { label: string; collapsed: boolean }) {
    return (
        <span
            className={
                collapsed
                    ? 'pointer-events-none absolute left-full top-1/2 z-40 ml-3 -translate-y-1/2 whitespace-nowrap rounded-md bg-inverse px-2.5 py-1.5 text-xs font-medium text-surface opacity-0 group-hover:opacity-100 group-focus-visible:opacity-100'
                    : 'whitespace-nowrap'
            }
        >
            {label}
        </span>
    );
}

/** 메뉴 링크 하나 */
function NavItem({
    href,
    label,
    icon,
    active,
    collapsed,
    onNavigate,
    linkRef,
    guideTarget,
}: NavItemProps) {
    return (
        <Link
            ref={linkRef}
            href={href}
            onClick={onNavigate}
            aria-current={active ? 'page' : undefined}
            data-guide-target={guideTarget}
            className={navItemClass(collapsed, active)}
        >
            {icon}
            <NavLabel label={label} collapsed={collapsed} />
        </Link>
    );
}

/** 메뉴와 같은 모양의 동작 버튼(페이지 이동이 아니라 활성 표시가 없다) */
function NavButton({
    label,
    icon,
    collapsed,
    onClick,
    buttonRef,
}: {
    label: string;
    icon: React.ReactNode;
    collapsed: boolean;
    onClick: () => void;
    buttonRef?: React.Ref<HTMLButtonElement>;
}) {
    return (
        <button
            ref={buttonRef}
            type="button"
            onClick={onClick}
            className={`${navItemClass(collapsed, false)} hover:cursor-pointer`}
        >
            {icon}
            <NavLabel label={label} collapsed={collapsed} />
        </button>
    );
}

/** 주 메뉴 아래 "도움" 묶음(디자인 2-1): 사용 안내, 의견 보내기, 의견함(관리자만) */
function HelpNav({
    collapsed,
    isAdmin,
    onGuide,
    onFeedback,
    onNavigate,
    guideButtonRef,
    feedbackButtonRef,
    guideTarget,
}: {
    collapsed: boolean;
    isAdmin: boolean;
    onGuide: () => void;
    onFeedback: () => void;
    onNavigate?: () => void;
    guideButtonRef?: React.Ref<HTMLButtonElement>;
    feedbackButtonRef?: React.Ref<HTMLButtonElement>;
    guideTarget?: string;
}) {
    const pathname = usePathname();
    return (
        <>
            <div
                aria-hidden="true"
                className={`my-2 h-px shrink-0 bg-border ${collapsed ? 'w-11' : 'w-full'}`}
            />
            <nav
                aria-label={GUIDE_TEXT.helpNav}
                className="flex flex-col gap-1"
            >
                {/* 초기 안내 6단계는 이 두 버튼만 짚는다(의견함은 넣지 않는다) */}
                <div
                    data-guide-target={guideTarget}
                    className="flex flex-col gap-1"
                >
                    <NavButton
                        label={GUIDE_TEXT.helpItem}
                        icon={<CircleHelpIcon className="size-5" />}
                        collapsed={collapsed}
                        onClick={onGuide}
                        buttonRef={guideButtonRef}
                    />
                    <NavButton
                        label={FEEDBACK_TEXT.title}
                        icon={<MessageSquareIcon className="size-5" />}
                        collapsed={collapsed}
                        onClick={onFeedback}
                        buttonRef={feedbackButtonRef}
                    />
                </div>
                {isAdmin && (
                    <NavItem
                        href={INBOX_PATH}
                        label={INBOX_TEXT.title}
                        icon={<InboxIcon className="size-5" />}
                        active={pathname === INBOX_PATH}
                        collapsed={collapsed}
                        onNavigate={onNavigate}
                    />
                )}
            </nav>
        </>
    );
}

function NavMenu({
    collapsed,
    onNavigate,
    homeLinkRef,
    guideTargets = false,
}: NavMenuProps) {
    const pathname = usePathname();
    const isHome = pathname === '/';
    const isLearning =
        pathname === '/my-learning' || pathname.startsWith('/my-learning/');

    return (
        <nav aria-label="주 메뉴" className="flex flex-col gap-1">
            <NavItem
                href="/"
                label="홈"
                icon={<HomeIcon />}
                active={isHome}
                collapsed={collapsed}
                onNavigate={onNavigate}
                linkRef={homeLinkRef}
            />
            <NavItem
                href="/explore"
                label="탐색"
                icon={<SearchIcon className="size-5" />}
                active={pathname === '/explore'}
                collapsed={collapsed}
                onNavigate={onNavigate}
                guideTarget={guideTargets ? 'explore-menu' : undefined}
            />
            <NavItem
                href="/my-learning"
                label="내 학습"
                icon={<BookOpenIcon />}
                active={isLearning}
                collapsed={collapsed}
                onNavigate={onNavigate}
                guideTarget={guideTargets ? 'learning-menu' : undefined}
            />
        </nav>
    );
}

// 헤더 프로필(#158 8단계 L1~L3): 40px 상자, 28px 첫 글자 Avatar(PM 화면 확인 뒤 원본 48·36에서 줄임), 굵은 닉네임.
// 640px 미만은 아바타만 보이고(좌우 padding 6px로 가운데), 링크 이름(aria-label)에는 닉네임을 둔다.
// #176: 닉네임 뒤에 보유 코인 배지(잔액을 모르면 없음). 좁으면 닉네임이 먼저 줄어든다(배지는 shrink-0).
function ProfileLink({
    profileImageUrl,
    nickname,
    nicknameColor,
}: UserProfileModel) {
    const balance = useCoinBalance();
    return (
        <Link
            href="/mypage"
            aria-label={
                balance === null
                    ? nickname
                    : `${nickname}, 보유 ${formatCoins(balance)} 코인`
            }
            data-guide-target="profile"
            className="flex h-10 min-w-0 items-center gap-2 rounded-2xl border border-border bg-surface px-1.5 py-1.5 transition sm:pr-2.5 hover:border-primary-soft hover:shadow-sm"
        >
            <Avatar nickname={nickname} imageUrl={profileImageUrl} />
            <span className="hidden max-w-40 truncate text-sm font-bold sm:inline">
                <NicknameText nickname={nickname} color={nicknameColor} />
            </span>
            {balance !== null && (
                <CoinBadge balance={balance} guideTarget="coin" />
            )}
        </Link>
    );
}

export default function AppShell({
    userProfile,
    isAdmin = false,
    initialCollapsed = false,
    children,
}: AppShellProps) {
    const pathname = usePathname();
    const router = useRouter();
    // 하이드레이션은 서버 값으로 맞추고, 그 뒤(화면 안 이동 포함)에는 쿠키를 따른다.
    const collapsed = useSyncExternalStore(
        subscribeCollapsed,
        getCollapsedSnapshot,
        () => initialCollapsed,
    );
    // 서랍을 연 주소. 다른 주소로 이동하면 저절로 닫힌다.
    const [drawerOpenedAt, setDrawerOpenedAt] = useState<string | null>(null);
    const drawerOpen = drawerOpenedAt !== null && drawerOpenedAt === pathname;

    const menuButtonRef = useRef<HTMLButtonElement>(null);
    const drawerHomeLinkRef = useRef<HTMLAnchorElement>(null);
    const drawerRef = useRef<HTMLDivElement>(null);
    const sidebarToggleRef = useRef<HTMLButtonElement>(null);
    const sidebarHelpRef = useRef<HTMLButtonElement>(null);
    const sidebarFeedbackRef = useRef<HTMLButtonElement>(null);

    // 의견 보내기 창(#224): 연 순간의 경로(쿼리·해시 없음). 닫혀 있으면 null
    const [feedbackPath, setFeedbackPath] = useState<string | null>(null);

    // 초기 안내(#223): 연 주소와 연 방법. 홈에서만 띄운다(다른 주소면 저절로 닫힌다).
    const [guide, setGuide] = useState<{
        at: string;
        source: 'auto' | 'help';
    } | null>(null);
    const guideOpen = guide !== null && guide.at === pathname;

    // 홈에 오면: /?guide=1이면 바로 시작하고 주소에서 guide를 지운다.
    // 아니면 화면이 자리 잡은 뒤 본 기록이 없고 초대 참여 모달·알림창·다른 창이 없을 때만 자동으로 시작한다.
    // 저장소를 못 읽는 브라우저는 자동 시작하지 않는다("사용 안내"로는 열린다).
    useEffect(() => {
        if (pathname !== '/') return;
        const params = new URLSearchParams(window.location.search);
        if (params.get(GUIDE_QUERY_KEY) === '1') {
            params.delete(GUIDE_QUERY_KEY);
            const query = params.toString();
            window.history.replaceState(null, '', query ? `/?${query}` : '/');
            const timer = window.setTimeout(
                () => setGuide({ at: '/', source: 'help' }),
                0,
            );
            return () => window.clearTimeout(timer);
        }
        const timer = window.setTimeout(() => {
            if (readGuideSeen() !== false) return;
            if (new URLSearchParams(window.location.search).has('joinStudy'))
                return;
            if (
                document.querySelector(
                    '[role="dialog"], [role="alertdialog"], [aria-modal="true"]',
                )
            )
                return;
            setGuide({ at: '/', source: 'auto' });
        }, 500);
        return () => window.clearTimeout(timer);
    }, [pathname]);

    /** "사용 안내": 홈이면 바로 1단계부터, 아니면 홈으로 옮겨 시작한다. 서랍이면 먼저 닫는다. */
    const openGuide = () => {
        setDrawerOpenedAt(null);
        if (pathname === '/') setGuide({ at: '/', source: 'help' });
        else router.push(`/?${GUIDE_QUERY_KEY}=1`);
    };

    /** 닫힐 때 포커스: 자동 시작이면 "스터디 만들기", 사용 안내면 그 항목(좁은 폭은 "메뉴 열기") */
    const closeGuide = () => {
        const source = guide?.source;
        setGuide(null);
        let next: HTMLElement | null;
        if (source === 'auto') {
            next = document.querySelector<HTMLElement>(
                '[data-guide-target="create"]',
            );
        } else {
            next = window.matchMedia(WIDE_QUERY).matches
                ? sidebarHelpRef.current
                : menuButtonRef.current;
        }
        next?.focus({ preventScroll: true });
    };

    /**
     * "의견 보내기". 창(Dialog)은 열릴 때 포커스가 있던 곳으로 돌려주므로 먼저 돌아올 곳에 포커스를 둔다:
     * 넓은 폭은 그 항목(눌러도 버튼에 포커스가 가지 않는 브라우저 포함), 서랍은 닫히므로 "메뉴 열기".
     */
    const openFeedback = () => {
        const opener = drawerOpen ? menuButtonRef : sidebarFeedbackRef;
        opener.current?.focus({ preventScroll: true });
        setDrawerOpenedAt(null);
        setFeedbackPath(pathname);
    };

    // 월간 퀘스트(#176): 레이아웃이 열릴 때마다 읽는다(카드·사이드바 안내가 같은 값을 쓴다).
    useEffect(() => {
        void loadQuests();
    }, []);

    const closeDrawer = (returnFocus: boolean) => {
        setDrawerOpenedAt(null);
        if (returnFocus) menuButtonRef.current?.focus();
    };

    useEffect(() => {
        if (!drawerOpen) return;
        drawerHomeLinkRef.current?.focus();

        const onKeyDown = (e: KeyboardEvent) => {
            if (e.key === 'Escape') {
                setDrawerOpenedAt(null);
                menuButtonRef.current?.focus();
                return;
            }
            if (e.key !== 'Tab') return;
            // 포커스를 서랍 안에 가둔다: 끝에서 처음으로, 처음에서 끝으로 돈다.
            const drawer = drawerRef.current;
            if (!drawer) return;
            const items = Array.from(
                drawer.querySelectorAll<HTMLElement>(FOCUSABLE),
            );
            if (items.length === 0) {
                e.preventDefault();
                return;
            }
            const first = items[0];
            const last = items[items.length - 1];
            const active = document.activeElement;
            const inside = active instanceof Node && drawer.contains(active);
            if (e.shiftKey && (!inside || active === first)) {
                e.preventDefault();
                last.focus();
            } else if (!e.shiftKey && (!inside || active === last)) {
                e.preventDefault();
                first.focus();
            }
        };
        document.addEventListener('keydown', onKeyDown);

        // 넓은 폭(사이드바)이 되면 서랍을 닫고 포커스를 사이드바 접기 버튼으로 옮긴다.
        // 다시 좁혀도 닫힌 채로 둔다.
        const wide = window.matchMedia(WIDE_QUERY);
        const onWide = () => {
            if (!wide.matches) return;
            setDrawerOpenedAt(null);
            sidebarToggleRef.current?.focus();
        };
        wide.addEventListener('change', onWide);

        // 열린 동안 뒤 본문이 스크롤되지 않게 한다(휠·키 모두). 닫히면 원래 값으로 돌린다.
        // 사라지는 스크롤바 폭만큼 오른쪽 여백을 채워 본문 위치·폭이 흔들리지 않게 한다.
        const root = document.documentElement;
        const previousOverflow = root.style.overflow;
        const previousPaddingRight = root.style.paddingRight;
        const gutter = scrollbarGutter();
        root.style.overflow = 'hidden';
        if (gutter > 0) {
            const base =
                parseFloat(getComputedStyle(root).paddingRight) || 0;
            root.style.paddingRight = `${base + gutter}px`;
        }

        return () => {
            document.removeEventListener('keydown', onKeyDown);
            wide.removeEventListener('change', onWide);
            root.style.overflow = previousOverflow;
            root.style.paddingRight = previousPaddingRight;
        };
    }, [drawerOpen]);

    return (
        <div className="flex min-h-screen flex-col bg-surface text-foreground-body">
            {/* 헤더 선·바탕은 Figma 원본 slate-200/80·white/90(#158 8단계 L4·L5) */}
            <header className="sticky top-0 z-30 flex h-14 shrink-0 items-center gap-2 border-b border-header-border/80 bg-header/90 px-4 backdrop-blur-xl md:px-7 lg:h-18">
                <button
                    ref={menuButtonRef}
                    type="button"
                    data-guide-target="menu-button"
                    aria-expanded={drawerOpen}
                    aria-controls={drawerOpen ? 'app-drawer' : undefined}
                    aria-label={drawerOpen ? '메뉴 닫기' : '메뉴 열기'}
                    onClick={() =>
                        drawerOpen
                            ? closeDrawer(false)
                            : setDrawerOpenedAt(pathname)
                    }
                    className="flex size-11 shrink-0 items-center justify-center rounded-xl text-foreground-secondary hover:bg-canvas hover:text-foreground lg:hidden"
                >
                    <MenuIcon />
                </button>
                <Link
                    href="/"
                    className="text-2xl font-bold text-primary-strong"
                >
                    Deeps
                </Link>
                <div className="ml-auto flex min-w-0 items-center">
                    {userProfile && (
                        <ProfileLink
                            profileImageUrl={userProfile.profileImageUrl}
                            nickname={userProfile.nickname}
                            nicknameColor={userProfile.nicknameColor}
                        />
                    )}
                </div>
            </header>

            <div className="flex flex-1">
                <aside
                    className={`sticky top-18 hidden h-[calc(100dvh-4.5rem)] shrink-0 flex-col gap-2 self-start bg-surface p-4 shadow-[inset_-1px_0_0_var(--color-border)] transition-[width] duration-200 motion-reduce:transition-none lg:flex ${
                        collapsed ? 'w-19' : 'w-60'
                    }`}
                >
                    <button
                        ref={sidebarToggleRef}
                        type="button"
                        aria-expanded={!collapsed}
                        aria-label={collapsed ? '사이드바 펼치기' : '사이드바 접기'}
                        onClick={() => setCollapsed(!collapsed)}
                        className="flex size-11 shrink-0 items-center justify-center rounded-xl text-foreground-muted hover:bg-canvas hover:text-foreground"
                    >
                        <SidebarIcon />
                    </button>
                    <NavMenu collapsed={collapsed} guideTargets />
                    <HelpNav
                        collapsed={collapsed}
                        isAdmin={isAdmin}
                        onGuide={openGuide}
                        onFeedback={openFeedback}
                        guideButtonRef={sidebarHelpRef}
                        feedbackButtonRef={sidebarFeedbackRef}
                        guideTarget="help"
                    />
                    {/* 펼친 사이드바에만 퀘스트 안내(접힘·좁은 화면 서랍에는 없음) */}
                    {!collapsed && <QuestSidebarNote />}
                </aside>

                <div className="flex min-w-0 flex-1 flex-col">{children}</div>
            </div>

            {drawerOpen && (
                <div className="fixed inset-x-0 bottom-0 top-14 z-40 lg:hidden">
                    <div
                        aria-hidden="true"
                        className="absolute inset-0 bg-inverse/40"
                        onClick={() => closeDrawer(true)}
                    />
                    <div
                        ref={drawerRef}
                        id="app-drawer"
                        role="dialog"
                        aria-modal="true"
                        aria-label="메뉴"
                        className="relative flex h-full w-60 max-w-[calc(100vw-3rem)] flex-col gap-2 overflow-y-auto bg-surface p-4"
                    >
                        <button
                            type="button"
                            aria-label="메뉴 닫기"
                            onClick={() => closeDrawer(true)}
                            className="flex size-11 shrink-0 items-center justify-center self-end rounded-xl text-foreground-muted hover:bg-canvas hover:text-foreground"
                        >
                            <CloseIcon />
                        </button>
                        <NavMenu
                            collapsed={false}
                            homeLinkRef={drawerHomeLinkRef}
                            onNavigate={() => closeDrawer(false)}
                        />
                        <HelpNav
                            collapsed={false}
                            isAdmin={isAdmin}
                            onGuide={openGuide}
                            onFeedback={openFeedback}
                            onNavigate={() => closeDrawer(false)}
                        />
                    </div>
                </div>
            )}

            {guideOpen && <GuideTour onClose={closeGuide} />}

            {feedbackPath !== null && (
                <FeedbackDialog
                    pagePath={feedbackPath}
                    onClose={() => setFeedbackPath(null)}
                />
            )}
        </div>
    );
}
