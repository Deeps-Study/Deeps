'use client';

import { createContext, useContext } from 'react';
import AppShell from '@/components/AppShell';
import { useCurrentUser } from '@/hooks/useCurrentUser';

/** 스터디 페이지 안에서 쓰는 내 사용자 id(추천 랭킹의 "나" 표시). 불러오기 전에는 null. */
const CurrentUserIdContext = createContext<string | null>(null);

export function useCurrentUserId() {
    return useContext(CurrentUserIdContext);
}

export default function StudyLayoutClient({
    sidebarCollapsed,
    children,
}: {
    sidebarCollapsed: boolean;
    children: React.ReactNode;
}) {
    const { currentUser } = useCurrentUser();

    const userProfileData = currentUser
        ? {
              nickname: currentUser.nickname ?? '닉네임 없음',
              profileImageUrl: currentUser.image ?? undefined,
          }
        : undefined;

    // 나가기는 스터디 본문 상단(StudyHeader)에 있다(#158 3단계).
    return (
        <AppShell
            userProfile={userProfileData}
            initialCollapsed={sidebarCollapsed}
        >
            <CurrentUserIdContext.Provider value={currentUser?.id ?? null}>
                <div className="flex flex-1 bg-canvas">{children}</div>
            </CurrentUserIdContext.Provider>
        </AppShell>
    );
}
