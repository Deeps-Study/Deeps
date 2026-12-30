'use client';

import * as Sentry from '@sentry/nextjs';
import { useEffect } from 'react';
import { pretendard } from '@/fonts/pretendard';
import './globals.css';

/*
 * 루트 오류 경계(#222). 잡은 오류를 Sentry로 보내고, 404 화면과 같은 톤의 안내를 보여 준다.
 * 루트 레이아웃을 대신하므로 html·body를 직접 그린다.
 * "홈으로"는 새로 불러오기로 이동해 깨진 화면 상태를 남기지 않는다.
 */
export default function GlobalError({ error }: { error: Error & { digest?: string } }) {
    useEffect(() => {
        Sentry.captureException(error);
    }, [error]);

    return (
        <html lang="ko" className={pretendard.variable} suppressHydrationWarning>
            <body className="font-sans bg-white">
                <main className="grid min-h-dvh place-items-center bg-page p-4 text-center">
                    <div>
                        <h1 className="text-2xl font-black text-foreground">
                            문제가 생겼어요. 잠시 후 다시 시도해 주세요.
                        </h1>
                        {/* eslint-disable-next-line @next/next/no-html-link-for-pages -- 깨진 화면 상태를 버리려고 새로 불러온다 */}
                        <a
                            href="/"
                            className="mt-6 inline-flex min-h-10 items-center justify-center gap-2 rounded-xl bg-primary px-4 py-2.5 text-sm font-extrabold text-on-primary shadow-[0_5px_14px_var(--color-primary-glow)] transition hover:bg-primary-hover"
                        >
                            홈으로
                        </a>
                    </div>
                </main>
            </body>
        </html>
    );
}
