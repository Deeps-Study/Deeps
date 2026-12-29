/*
 * 닉네임 컬러 10종(#206, docs/redesign3-plan.md 6-1 순서·이름·견본 값).
 * - swatchClass: 모달·타일 견본(6-1 값 그대로). Tailwind가 찾도록 클래스 이름을 글자 그대로 적는다.
 * - inkClass: 닉네임 글자(designer 3절 진한 값, globals.css @theme의 nick-*). 클래스 이름을 코드에서 조립하지 않는다.
 * 모르는 코드는 색 없음으로 본다(inkClassOf가 undefined).
 */

export interface NicknameColorOption {
    code: string;
    name: string;
    swatchClass: string;
    /** 견본이 흰 바탕과 구분이 약한 색(선샤인 옐로 등)에 윤곽을 더한다 */
    pale: boolean;
    inkClass: string;
}

export const NICKNAME_COLORS: readonly NicknameColorOption[] = [
    { code: 'CRIMSON_PINK', name: '크림슨 핑크', swatchClass: 'bg-[#FB7185]', pale: false, inkClass: 'text-nick-crimson-pink' },
    { code: 'TANGERINE_ORANGE', name: '탠저린 오렌지', swatchClass: 'bg-[#FB923C]', pale: false, inkClass: 'text-nick-tangerine-orange' },
    { code: 'SUNSHINE_YELLOW', name: '선샤인 옐로', swatchClass: 'bg-[#FACC15]', pale: true, inkClass: 'text-nick-sunshine-yellow' },
    { code: 'LIME_GREEN', name: '라임 그린', swatchClass: 'bg-[#84CC16]', pale: true, inkClass: 'text-nick-lime-green' },
    { code: 'BRIGHT_EMERALD', name: '브라이트 에메랄드', swatchClass: 'bg-[#34D399]', pale: true, inkClass: 'text-nick-bright-emerald' },
    { code: 'CLEAR_SKY', name: '클리어 스카이', swatchClass: 'bg-[#38BDF8]', pale: true, inkClass: 'text-nick-clear-sky' },
    { code: 'SOFT_INDIGO', name: '소프트 인디고', swatchClass: 'bg-[#818CF8]', pale: false, inkClass: 'text-nick-soft-indigo' },
    { code: 'LIGHT_VIOLET', name: '라이트 바이올렛', swatchClass: 'bg-[#A78BFA]', pale: false, inkClass: 'text-nick-light-violet' },
    { code: 'CANDY_PINK', name: '캔디 핑크', swatchClass: 'bg-[#F472B6]', pale: false, inkClass: 'text-nick-candy-pink' },
    { code: 'MINT_CYAN', name: '민트 시안', swatchClass: 'bg-[#2DD4BF]', pale: true, inkClass: 'text-nick-mint-cyan' },
];

export const NICKNAME_COLOR_CODES: readonly string[] = NICKNAME_COLORS.map((c) => c.code);

export function nicknameColorOf(code: unknown): NicknameColorOption | undefined {
    return typeof code === 'string' ? NICKNAME_COLORS.find((c) => c.code === code) : undefined;
}

/** 닉네임 글자색 클래스. 없거나 모르는 코드면 undefined(지금 글자색 그대로) */
export function inkClassOf(code: unknown): string | undefined {
    return nicknameColorOf(code)?.inkClass;
}
