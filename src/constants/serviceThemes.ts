/*
 * 서비스 테마 6종(#207, designer 4·5절). 순서·이름·대표색(견본)은 기획 6-1 그대로다.
 * - slug: html의 data-theme 값이자 localStorage에 두는 값. 서버·저장소의 문자열을 속성에 그대로 넣지 않고 이 표로만 바꾼다.
 * - swatchClass: 타일·모달 견본(대표색). Tailwind가 찾도록 클래스 이름을 글자 그대로 적는다.
 * 색 토큰 값은 globals.css의 [data-theme='slug'] 블록 한 곳에 있다.
 */

export interface ServiceThemeOption {
    code: string;
    slug: string;
    name: string;
    swatchClass: string;
}

export const SERVICE_THEMES: readonly ServiceThemeOption[] = [
    { code: 'MINT_TERMINAL', slug: 'mint-terminal', name: 'Mint Terminal', swatchClass: 'bg-[#10B981]' },
    { code: 'SKY_BREEZE', slug: 'sky-breeze', name: 'Sky Breeze', swatchClass: 'bg-[#38BDF8]' },
    { code: 'MIDNIGHT_CODER', slug: 'midnight-coder', name: 'Midnight Coder', swatchClass: 'bg-[#1E293B]' },
    { code: 'LAVENDER_STUDY', slug: 'lavender-study', name: 'Lavender Study', swatchClass: 'bg-[#8B5CF6]' },
    { code: 'PEACH_BLOSSOM', slug: 'peach-blossom', name: 'Peach Blossom', swatchClass: 'bg-[#FB7185]' },
    { code: 'CYBER_YELLOW', slug: 'cyber-yellow', name: 'Cyber Yellow', swatchClass: 'bg-[#FBBF24]' },
];

export const DEFAULT_THEME_CODE = 'MINT_TERMINAL';

export const SERVICE_THEME_CODES: readonly string[] = SERVICE_THEMES.map((t) => t.code);

/** 허용 목록 밖(모르는 코드·문자열 아닌 값)이면 undefined */
export function serviceThemeOf(code: unknown): ServiceThemeOption | undefined {
    return typeof code === 'string' ? SERVICE_THEMES.find((t) => t.code === code) : undefined;
}

/** 첫 화면 전에 저장된 테마를 html에 거는 작은 스크립트. 허용 목록 안의 값만 쓰고, 기본 테마는 속성이 없다. */
export const THEME_STORAGE_KEY = 'deeps-service-theme';
export const THEME_INIT_SCRIPT = `try{var t=localStorage.getItem(${JSON.stringify(
    THEME_STORAGE_KEY,
)});if(${JSON.stringify(
    SERVICE_THEMES.filter((o) => o.code !== DEFAULT_THEME_CODE).map((o) => o.slug),
)}.indexOf(t)>-1)document.documentElement.setAttribute('data-theme',t)}catch(e){}`;
