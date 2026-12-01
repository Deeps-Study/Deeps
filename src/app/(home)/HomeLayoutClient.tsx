'use client';

import { useCallback } from 'react';
import AppShell from '@/components/AppShell';
import { CreateStudyModalProvider } from './CreateStudyModalContext';
import { useCurrentUser } from '@/hooks/useCurrentUser';
import { StudyRefreshProvider } from './StudyRefreshContext';
import { useRouter } from 'next/navigation';

function LayoutContent({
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

    // 스터디 만들기 버튼은 홈 본문의 제목 줄(HomeClient)에 있다(#158 2단계).
    return (
        <AppShell
            userProfile={userProfileData}
            initialCollapsed={sidebarCollapsed}
        >
            <div className="flex flex-1 bg-canvas">{children}</div>
        </AppShell>
    );
}

export default function HomeLayoutClient({
    sidebarCollapsed,
    children,
}: {
    sidebarCollapsed: boolean;
    children: React.ReactNode;
}) {
    const router = useRouter();
    const fetchMyStudies = useCallback(async () => {
        router.refresh();
    }, [router]);

    return (
        <StudyRefreshProvider value={fetchMyStudies}>
            <CreateStudyModalProvider>
                <LayoutContent sidebarCollapsed={sidebarCollapsed}>
                    {children}
                </LayoutContent>
            </CreateStudyModalProvider>
        </StudyRefreshProvider>
    );
}
