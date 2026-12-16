import { cookies } from 'next/headers';
import {
    SIDEBAR_COOKIE,
    parseSidebarCollapsed,
} from '@/components/sidebarState';
import StudyLayoutClient from '@/app/study/StudyLayoutClient';

/*
 * #188(3-8) 내 학습 목록·읽기 전용 문제 화면의 AppShell(스터디 화면과 같은 레이아웃: 헤더·사이드바·내 정보).
 * 사이드바 접힘 쿠키를 서버에서 읽어 첫 HTML부터 맞는 폭으로 그린다.
 */
export default async function MyLearningLayout({
    children,
}: {
    children: React.ReactNode;
}) {
    const cookieStore = await cookies();
    return (
        <StudyLayoutClient
            sidebarCollapsed={parseSidebarCollapsed(
                cookieStore.get(SIDEBAR_COOKIE)?.value,
            )}
        >
            <main className="min-w-0 flex-1">{children}</main>
        </StudyLayoutClient>
    );
}
