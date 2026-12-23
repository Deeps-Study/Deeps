import cn from 'classnames';
import { inkClassOf } from '@/constants/nicknameColors';

/**
 * 닉네임 글자(#206). 닉네임이 보이는 모든 자리가 이것으로 색을 입는다(코드 → 글자색 변환은 이 한 곳).
 * 색이 없거나 모르는 코드면 클래스 없음(주변 글자색 그대로). 값을 style에 넣지 않는다.
 */
export function NicknameText({
    nickname,
    color,
    className,
}: {
    nickname: string;
    /** 서버가 준 색 코드(없거나 모르는 값이면 색 없음) */
    color?: string | null;
    className?: string;
}) {
    const ink = inkClassOf(color);
    if (!ink && !className) return <>{nickname}</>;
    return <span className={cn(ink, className)}>{nickname}</span>;
}
