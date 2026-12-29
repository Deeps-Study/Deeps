import {
    DEFAULT_THEME_CODE,
    THEME_STORAGE_KEY,
    serviceThemeOf,
} from '@/constants/serviceThemes';

/*
 * 서비스 테마를 화면에 건다(#207, 설계 T10).
 * - html의 data-theme 속성 하나만 바꾼다(색 값은 globals.css). 기본 테마는 속성이 없다.
 * - 마지막 값을 localStorage에 두어 다음 첫 화면 전 스크립트(layout.tsx)가 먼저 칠한다. 기본 테마·로그아웃에서는 지운다.
 * - 허용 목록 밖의 값은 기본 테마로 본다. 서버·저장소 문자열을 속성에 그대로 넣지 않는다.
 */

export function applyServiceTheme(code: unknown) {
    if (typeof document === 'undefined') return;
    const theme = serviceThemeOf(code);
    const root = document.documentElement;
    try {
        if (theme && theme.code !== DEFAULT_THEME_CODE) {
            root.setAttribute('data-theme', theme.slug);
            localStorage.setItem(THEME_STORAGE_KEY, theme.slug);
        } else {
            root.removeAttribute('data-theme');
            localStorage.removeItem(THEME_STORAGE_KEY);
        }
    } catch {
        // 저장소를 못 쓰는 브라우저는 이번 화면에만 적용한다.
    }
}

/** 내 정보를 읽을 때마다 부른다. 서버 값이 이긴다(필드가 없거나 틀리면 기본 테마). */
export function syncServiceTheme(value: unknown) {
    applyServiceTheme(value);
}

/** 로그아웃·로그인 전 화면: 기본 테마로 돌리고 저장된 값을 지운다 */
export function resetServiceTheme() {
    applyServiceTheme(null);
}
