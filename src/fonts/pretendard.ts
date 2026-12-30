import localFont from 'next/font/local';

/*
 * 본문 글꼴(Pretendard). 루트 레이아웃과 루트 오류 경계(global-error.tsx, #222)가 함께 쓴다.
 * 오류 경계는 루트 레이아웃을 대신 그리므로 html에 같은 변수 클래스를 붙여야 같은 글꼴이 나온다.
 */
export const pretendard = localFont({
    src: './PretendardVariable-final.woff2',
    display: 'swap',
    variable: '--font-pretendard',
    weight: '400 700',
});
