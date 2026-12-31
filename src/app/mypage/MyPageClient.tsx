'use client';

import { useEffect, useState } from 'react';
import cn from 'classnames';
import AppShell from '@/components/AppShell';
import { MonthlyQuestCard } from '@/components/coinParts';
import { cardClass } from '@/app/study/components/StudyQuizzes';
import { secondaryButtonClass } from '@/components/studyParts';
import type { ActivityDay, CurrentUserModel } from '@/types/user';
import { setCoinBalance, useCoinBalance } from '@/utils/coinStore';
import { triggerSessionExpired } from '@/utils/sessionExpiredStore';
import { syncServiceTheme } from '@/utils/themeStore';
import { AccountManagement } from './components/AccountManagement';
import { BadgesCard } from './components/BadgesCard';
import { CoinHistory } from './components/CoinHistory';
import {
    LearningGrass,
    LearningGrassSkeleton,
    parseActivity,
} from './components/LearningGrass';
import { NicknameColorTile } from './components/NicknameColorTile';
import { ProfileCard } from './components/ProfileCard';
import { ProfileInfo } from './components/ProfileInfo';
import { ServiceThemeTile } from './components/ServiceThemeTile';
import { StreakSection } from './components/StreakSection';

/*
 * 마이페이지(#158 7단계): 왼쪽 프로필·월간 퀘스트·학습 잔디, 오른쪽 프로필 정보·코인 내역·계정 관리.
 * 1279px 이하는 한 열. 퀘스트 카드·코인 내역은 #176.
 */

const PAGE_WRAP = 'mx-auto w-full max-w-[1280px] px-4 py-8 md:px-8 md:py-10';
const GRID = 'grid grid-cols-1 gap-5 xl:grid-cols-[320px_1fr] xl:gap-6';
const skeletonBlock =
    'animate-pulse rounded-lg bg-surface-muted motion-reduce:animate-none';

type UserState =
    | { status: 'loading' }
    | { status: 'ready'; user: CurrentUserModel }
    | { status: 'error' }
    | { status: 'unauthorized' };

/** 잔디: 읽는 중(undefined), 실패(null), 받음 */
type GrassState = ActivityDay[] | null | undefined;

function Title() {
    return (
        <div className="mb-8 flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
            <h1 className="text-3xl font-black tracking-tight text-foreground-strong md:text-[34px]">
                마이페이지
            </h1>
        </div>
    );
}

function MyPageSkeleton() {
    return (
        <div aria-busy="true" className={PAGE_WRAP}>
            <span className="sr-only">불러오는 중</span>
            <div className={cn(skeletonBlock, 'mb-8 h-9 w-40')} />
            <div className={GRID}>
                <div className="min-w-0 space-y-5 xl:space-y-4">
                    <div className={cn(cardClass, 'h-48')} />
                    <div className={cn(cardClass, 'h-44')} />
                </div>
                <div className="min-w-0 space-y-5">
                    <div className={cn(cardClass, 'h-40')} />
                    <div className={cn(cardClass, 'h-28')} />
                </div>
            </div>
        </div>
    );
}

export function MyPageClient({
    sidebarCollapsed,
}: {
    sidebarCollapsed: boolean;
}) {
    const [userState, setUserState] = useState<UserState>({
        status: 'loading',
    });
    const [loadKey, setLoadKey] = useState(0);
    const [grass, setGrass] = useState<GrassState>(undefined);

    useEffect(() => {
        let isStale = false;
        (async () => {
            let next: UserState = { status: 'error' };
            try {
                const res = await fetch('/api/users/me');
                if (res.status === 401) {
                    next = { status: 'unauthorized' };
                } else if (res.ok) {
                    next = { status: 'ready', user: await res.json() };
                }
            } catch {
                next = { status: 'error' };
            }
            if (isStale) return;
            if (next.status === 'ready') {
                setCoinBalance(next.user.coinBalance);
                // 서비스 테마(#207): 서버 값으로 화면 색을 맞춘다.
                syncServiceTheme(next.user.serviceTheme);
            }
            setUserState(next);
            if (next.status === 'unauthorized') triggerSessionExpired();
        })();
        return () => {
            isStale = true;
        };
    }, [loadKey]);

    // 잔디는 내 정보와 따로 읽는다. 실패하면 잔디 Card를 두지 않는다(다시 시도 없음).
    useEffect(() => {
        let isStale = false;
        (async () => {
            let days: ActivityDay[] | null = null;
            try {
                const res = await fetch('/api/users/me/activity');
                if (res.ok) days = parseActivity(await res.json());
            } catch {
                days = null;
            }
            if (!isStale) setGrass(days);
        })();
        return () => {
            isStale = true;
        };
    }, []);

    const retry = () => {
        setUserState({ status: 'loading' });
        setLoadKey((key) => key + 1);
    };

    // 닉네임을 저장하면 다시 불러오지 않고 화면(프로필 Card·헤더)에 바로 반영한다.
    const handleNicknameSaved = (nickname: string) =>
        setUserState((state) =>
            state.status === 'ready'
                ? { status: 'ready', user: { ...state.user, nickname } }
                : state,
        );

    // 프로필 이미지를 바꾸면(기본 이미지면 null) 역시 화면에 바로 반영한다(#190).
    const handleImageChanged = (image: string | null) =>
        setUserState((state) =>
            state.status === 'ready'
                ? { status: 'ready', user: { ...state.user, image } }
                : state,
        );

    // 컬러를 적용하면(#206) 다시 불러오지 않고 헤더·프로필 카드·프로필 정보에 바로 반영한다.
    const handleColorApplied = (code: string | null) =>
        setUserState((state) =>
            state.status === 'ready'
                ? { status: 'ready', user: { ...state.user, nicknameColor: code } }
                : state,
        );

    const user = userState.status === 'ready' ? userState.user : null;
    const nickname = user?.nickname ?? '';
    const coinBalance = useCoinBalance();

    return (
        <AppShell
            userProfile={
                user
                    ? {
                          nickname: user.nickname ?? '닉네임 없음',
                          profileImageUrl: user.image ?? undefined,
                          nicknameColor: user.nicknameColor,
                      }
                    : undefined
            }
            isAdmin={user?.isAdmin === true}
            initialCollapsed={sidebarCollapsed}
        >
            <main className="flex-1 bg-page">
                {userState.status === 'loading' && <MyPageSkeleton />}

                {userState.status === 'error' && (
                    <div className={PAGE_WRAP}>
                        <Title />
                        <div className="rounded-2xl border border-dashed border-border p-8 text-center">
                            <p className="font-bold text-foreground-muted">
                                내 정보를 불러오지 못했어요.
                            </p>
                            <button
                                type="button"
                                onClick={retry}
                                className={cn(secondaryButtonClass, 'mt-4')}
                            >
                                다시 시도
                            </button>
                        </div>
                    </div>
                )}

                {user && (
                    <div className={PAGE_WRAP}>
                        <Title />
                        <div className={GRID}>
                            <aside className="min-w-0 space-y-5 xl:space-y-4">
                                <ProfileCard
                                    nickname={nickname}
                                    nicknameColor={user.nicknameColor}
                                    imageUrl={user.image}
                                    imageEditable={user.imageEditable === true}
                                    onImageChanged={handleImageChanged}
                                    email={user.accounts?.[0]?.email}
                                    coinBalance={coinBalance}
                                />
                                <MonthlyQuestCard />
                                {grass === undefined && (
                                    <LearningGrassSkeleton
                                        blockClass={skeletonBlock}
                                    />
                                )}
                                {grass && <LearningGrass days={grass} />}
                            </aside>
                            <div className="min-w-0 space-y-5">
                                <ProfileInfo
                                    nickname={nickname}
                                    nicknameColor={user.nicknameColor}
                                    onNicknameSaved={handleNicknameSaved}
                                >
                                    <StreakSection
                                        lead={
                                            <>
                                                <NicknameColorTile
                                                    nickname={nickname}
                                                    onApplied={handleColorApplied}
                                                />
                                                <ServiceThemeTile />
                                            </>
                                        }
                                    />
                                </ProfileInfo>
                                <BadgesCard />
                                <CoinHistory />
                                <AccountManagement />
                            </div>
                        </div>
                    </div>
                )}
            </main>
        </AppShell>
    );
}
