import Link from 'next/link';

/*
 * 없는 주소(404). 헤더·사이드바 없이 로그인 화면처럼 한 단 가운데에 둔다.
 * 로그인하지 않아도 보이며, 홈 버튼은 /로 간다(비로그인이면 이어서 /login).
 */
export default function NotFound() {
    return (
        <main className="flex min-h-dvh flex-col bg-surface px-5 py-12 sm:px-8">
            <div className="mx-auto my-auto flex w-full max-w-90 flex-col items-center text-center">
                <p className="text-5xl font-bold text-primary-strong">404</p>
                <h1 className="mt-3 text-xl font-bold text-foreground">
                    페이지를 찾을 수 없어요
                </h1>
                <Link
                    href="/"
                    className="mt-8 flex h-12 w-full max-w-90 items-center justify-center rounded-xl bg-primary-strong text-base font-bold text-surface hover:bg-primary-hover"
                >
                    홈으로 돌아가기
                </Link>
            </div>
        </main>
    );
}
