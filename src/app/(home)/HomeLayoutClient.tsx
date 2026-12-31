'use client';

import { useCallback } from 'react';
import AppShell from '@/components/AppShell';
import { CreateStudyModalProvider } from './CreateStudyModalContext';
import { useCurrentUser } from '@/hooks/useCurrentUser';
import { StudyRefreshProvider } from './StudyRefreshContext';
import { useRouter } from 'next/navigation';

export default function HomeLayoutClient({
    sidebarCollapsed,
    children,
}: {
    sidebarCollapsed: boolean;
    children: React.ReactNode;
}) {
    const router = useRouter();
    const { currentUser } = useCurrentUser();
    const fetchMyStudies = useCallback(async () => {
        router.refresh();
    }, [router]);

    const userProfileData = currentUser
        ? {
              nickname: currentUser.nickname ?? '닉네임 없음',
              profileImageUrl: currentUser.image ?? undefined,
              nicknameColor: currentUser.nicknameColor,
          }
        : undefined;

    // 스터디 만들기 버튼은 홈 본문의 제목 줄(HomeClient)에 있다(#158 2단계).
    return (
        <StudyRefreshProvider value={fetchMyStudies}>
            <CreateStudyModalProvider
                exploreSupported={currentUser?.exploreSupported === true}
            >
                <AppShell
                    userProfile={userProfileData}
                    isAdmin={currentUser?.isAdmin === true}
                    initialCollapsed={sidebarCollapsed}
                >
                    <div className="flex flex-1 bg-page">{children}</div>
                </AppShell>
            </CreateStudyModalProvider>
        </StudyRefreshProvider>
    );
}
