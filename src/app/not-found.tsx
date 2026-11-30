import Link from 'next/link';

/*
 * 없는 주소(404). Figma Make 원본(/no-such-page) 구조를 의미 토큰으로 옮겼다.
 * 헤더·사이드바 없이 가운데 한 단. 로그인하지 않아도 보이며, 홈 버튼은 /로 간다(비로그인이면 이어서 /login).
 * "404" 색은 원본의 연한 장식색 대신 primary(연한 토큰은 2단계에서 생긴다).
 */
export default function NotFound() {
    return (
        <main className="grid min-h-dvh place-items-center bg-canvas p-4 text-center">
            <div>
                <p className="text-7xl font-black text-primary">404</p>
                <h1 className="mt-4 text-2xl font-black text-foreground">
                    페이지를 찾을 수 없어요
                </h1>
                <Link
                    href="/"
                    className="mt-6 inline-flex min-h-10 items-center justify-center gap-2 rounded-xl bg-primary-strong px-4 py-2.5 text-sm font-extrabold text-surface hover:bg-primary-hover"
                >
                    홈으로 돌아가기
                </Link>
            </div>
        </main>
    );
}
