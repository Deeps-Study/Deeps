import { cookies } from 'next/headers';
import {
    SIDEBAR_COOKIE,
    parseSidebarCollapsed,
} from '@/components/sidebarState';
import StudyLayoutClient from '@/app/study/StudyLayoutClient';

/*
 * 스터디 개요·출제·문제 화면 공통 AppShell(#158 5단계부터 출제·문제 경로도 포함).
 * 사이드바 접힘 쿠키를 서버에서 읽어 첫 HTML부터 맞는 폭으로 그린다.
 */
export default async function DeepStudyLayout({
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
            {children}
        </StudyLayoutClient>
    );
}
