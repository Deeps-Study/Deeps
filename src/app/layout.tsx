import type { Metadata } from 'next';
import { preconnect } from 'react-dom';
import AlertModal from '@/components/AlertModal';
import Toast from '@/components/Toast';
import localFont from 'next/font/local';
import { THEME_INIT_SCRIPT } from '@/constants/serviceThemes';
import './globals.css';

const pretendard = localFont({
    src: '../fonts/PretendardVariable-final.woff2',
    display: 'swap',
    variable: '--font-pretendard',
    weight: '400 700',
});

export const metadata: Metadata = {
    title: 'deeps',
    description: 'Deep Study',
};

export default function RootLayout({
    children,
}: Readonly<{
    children: React.ReactNode;
}>) {
    preconnect('https://qeghxlyglnoazhdqcfof.supabase.co');
    return (
        // data-theme은 첫 화면 전 스크립트가 걸어서 서버가 그린 html과 다르다(서비스 테마 #207).
        <html lang="ko" className={pretendard.variable} suppressHydrationWarning>
            <head>
                {/* 저장된 서비스 테마를 첫 화면 전에 건다. 쿠키를 읽지 않아 레이아웃은 정적으로 남는다. */}
                <script dangerouslySetInnerHTML={{ __html: THEME_INIT_SCRIPT }} />
            </head>
            <body className="font-sans bg-white">
                {children}
                <AlertModal />
                <Toast />
            </body>
        </html>
    );
}
