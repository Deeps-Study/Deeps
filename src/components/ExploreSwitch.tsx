import { useId } from 'react';
import cn from 'classnames';

/*
 * "탐색에 공개" 스위치(#192, docs/stage3-10-design.md 7절). 스터디 만들기 모달과 설정 탭이 함께 쓴다.
 * 크기와 모양은 Figma "코인 현상금 모드" 스위치, 색은 PM 결정(꺼짐 #64748B, 켜짐 #059669).
 * 비밀번호로 잠긴 때는 disabled가 아니라 aria-disabled다(Tab으로 닿아 왜 잠겼는지 들을 수 있게).
 */

interface ExploreSwitchProps {
    checked: boolean;
    onChange: (checked: boolean) => void;
    /** 비밀번호가 있는 스터디: 꺼진 채 잠기고 안내가 보인다 */
    hasPassword: boolean;
    disabled: boolean;
}

export default function ExploreSwitch({
    checked,
    onChange,
    hasPassword,
    disabled,
}: ExploreSwitchProps) {
    const switchId = useId();
    const helpId = useId();
    const lockId = useId();
    const on = checked && !hasPassword;
    const usable = !disabled && !hasPassword;

    return (
        <div className="flex items-start justify-between gap-4 rounded-xl border border-border p-4">
            <div className="min-w-0">
                <label
                    htmlFor={switchId}
                    className="block text-sm font-extrabold text-foreground-label"
                >
                    탐색에 공개
                </label>
                <p
                    id={helpId}
                    className="mt-1 text-xs leading-5 break-keep wrap-anywhere text-foreground-muted"
                >
                    켜면 로그인한 누구나 탐색에서 이 스터디의
                    제목·설명·태그·기간·인원을 보고 참여할 수 있어요.
                </p>
                <p
                    id={lockId}
                    aria-live="polite"
                    className={cn(
                        'text-xs leading-5 font-bold break-keep text-foreground-secondary',
                        hasPassword && 'mt-2',
                    )}
                >
                    {hasPassword &&
                        '비밀번호가 있는 스터디는 탐색에 공개할 수 없어요.'}
                </p>
            </div>
            <button
                type="button"
                role="switch"
                id={switchId}
                aria-checked={on}
                aria-describedby={`${helpId} ${lockId}`}
                aria-disabled={hasPassword || undefined}
                disabled={disabled}
                onClick={() => {
                    if (usable) onChange(!on);
                }}
                className={cn(
                    // before: 누르는 영역을 64×44px로 넓힌다
                    'relative h-6 w-11 shrink-0 rounded-full before:absolute before:-inset-2.5 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus',
                    on ? 'bg-primary-hover' : 'bg-foreground-muted',
                    usable
                        ? [
                              'hover:cursor-pointer',
                              on
                                  ? 'hover:bg-primary-strong'
                                  : 'hover:bg-foreground-secondary',
                          ]
                        : 'cursor-default opacity-60',
                )}
            >
                <span
                    aria-hidden="true"
                    className={cn(
                        'absolute top-1 left-1 size-4 rounded-full bg-surface shadow-sm transition-transform motion-reduce:transition-none',
                        on && 'translate-x-5',
                    )}
                />
            </button>
        </div>
    );
}
