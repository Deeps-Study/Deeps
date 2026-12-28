/*
 * 서비스 테마 8종(#207, #215 3-12f). 순서는 기본(Mint) 맨 앞 + Figma 나열 순서, 이름은 한글 표시 이름이다.
 * - code·slug는 그대로 둔다(서버 코드, html data-theme 값). 서버·저장소의 문자열을 속성에 그대로 넣지 않고 이 표로만 바꾼다.
 * - palette: 타일·모달의 4색 띠(왼→오, 표시용). 실제 화면 색 토큰과 다를 수 있다.
 * 색 토큰 값은 globals.css의 [data-theme='slug'] 블록 한 곳에 있다.
 */

export interface ServiceThemeOption {
    code: string;
    slug: string;
    name: string;
    palette: readonly [string, string, string, string];
}

export const SERVICE_THEMES: readonly ServiceThemeOption[] = [
    { code: 'MINT_TERMINAL', slug: 'mint-terminal', name: '민트 테라스', palette: ['#ECFDF5', '#A7F3D0', '#10B981', '#047857'] },
    { code: 'MIDNIGHT_CODER', slug: 'midnight-coder', name: '미드나이트 오션', palette: ['#141B2B', '#2C485D', '#568D9F', '#CBE7DC'] },
    { code: 'SKY_BREEZE', slug: 'sky-breeze', name: '클리어 스카이', palette: ['#E1F0FA', '#93CAF4', '#2096EE', '#10469C'] },
    { code: 'LAVENDER_STUDY', slug: 'lavender-study', name: '라벤더 크림', palette: ['#F7EEE3', '#E1BCD7', '#C69FDD', '#603D82'] },
    { code: 'ROSE_GARDEN', slug: 'rose-garden', name: '로즈 가든', palette: ['#D7A3A2', '#FFDBDB', '#FFF8D5', '#92A970'] },
    { code: 'FOREST_MOCHA', slug: 'forest-mocha', name: '포레스트 모카', palette: ['#6A3310', '#91AC67', '#577627', '#FBECD8'] },
    { code: 'PEACH_BLOSSOM', slug: 'peach-blossom', name: '피치 밀크', palette: ['#FFCCD6', '#FFDBDB', '#FFF3DD', '#FFE8C3'] },
    { code: 'CYBER_YELLOW', slug: 'cyber-yellow', name: '시트러스 웨이브', palette: ['#FFF877', '#CBE194', '#8BCDCD', '#35939E'] },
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
