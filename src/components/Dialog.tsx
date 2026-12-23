'use client';

import { useEffect, useRef, type ReactNode } from 'react';
import cn from 'classnames';

/*
 * 개편 2차 모달 틀.
 * - role={role} aria-modal, 제목은 aria-labelledby로 연결한다.
 * - 열리면 첫 입력칸(없으면 첫 버튼)으로 포커스, Tab은 모달 안에서 돈다, Esc로 닫는다.
 * - 닫히면 연 요소로 포커스를 돌려준다.
 * - 바깥(배경막) 클릭으로 닫을지는 closeOnBackdrop으로 정한다(만들기 모달은 닫지 않는다).
 * - initialFocus="panel"이면 처음 포커스를 패널에 둔다(#178 마감 모달: 들어오자마자 Enter로 누르지 않게).
 * 기존 Modal.tsx는 다른 화면을 옮길 때까지 그대로 둔다.
 */

const FOCUSABLE =
    'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

interface DialogProps {
    labelledBy: string;
    describedBy?: string;
    onClose: () => void;
    closeOnBackdrop?: boolean;
    /** 처음 포커스: 'auto'(첫 입력칸, 없으면 첫 버튼) / 'panel'(패널) */
    initialFocus?: 'auto' | 'panel';
    /** 안내창처럼 확인만 받는 모달은 'alertdialog' */
    role?: 'dialog' | 'alertdialog';
    /** 바깥 층 클래스(기본 z-50). 다른 모달 위에 뜨는 안내창이 쓴다. */
    layerClassName?: string;
    className?: string;
    children: ReactNode;
}

export default function Dialog({
    labelledBy,
    describedBy,
    onClose,
    closeOnBackdrop = true,
    initialFocus = 'auto',
    role = 'dialog',
    layerClassName = 'z-50',
    className,
    children,
}: DialogProps) {
    const panelRef = useRef<HTMLDivElement>(null);
    const onCloseRef = useRef(onClose);
    const initialFocusRef = useRef(initialFocus);

    useEffect(() => {
        onCloseRef.current = onClose;
    }, [onClose]);

    useEffect(() => {
        const opener =
            document.activeElement instanceof HTMLElement
                ? document.activeElement
                : null;
        const panel = panelRef.current;
        const first =
            initialFocusRef.current === 'panel'
                ? null
                : panel?.querySelector<HTMLElement>(
                      'input:not([disabled]):not([type="hidden"]), textarea:not([disabled])',
                  ) ?? panel?.querySelector<HTMLElement>(FOCUSABLE);
        (first ?? panel)?.focus();

        return () => {
            // 연 요소가 화면 밖에 걸쳐 있어도 뒤 화면의 스크롤 위치를 바꾸지 않는다.
            if (opener?.isConnected) opener.focus({ preventScroll: true });
        };
    }, []);

    const handleKeyDown = (event: React.KeyboardEvent<HTMLDivElement>) => {
        if (event.key === 'Escape') {
            event.stopPropagation();
            onCloseRef.current();
            return;
        }
        if (event.key !== 'Tab' || !panelRef.current) return;
        const items = [
            ...panelRef.current.querySelectorAll<HTMLElement>(FOCUSABLE),
        ].filter((el) => el.offsetParent !== null);
        if (items.length === 0) {
            event.preventDefault();
            return;
        }
        const firstItem = items[0];
        const lastItem = items[items.length - 1];
        // 처음 포커스가 패널인 모달: 패널에서 Tab은 첫 항목, Shift+Tab은 마지막 항목으로 간다.
        if (
            initialFocusRef.current === 'panel' &&
            document.activeElement === panelRef.current
        ) {
            event.preventDefault();
            (event.shiftKey ? lastItem : firstItem).focus();
            return;
        }
        if (event.shiftKey && document.activeElement === firstItem) {
            event.preventDefault();
            lastItem.focus();
        } else if (!event.shiftKey && document.activeElement === lastItem) {
            event.preventDefault();
            firstItem.focus();
        }
    };

    return (
        <div
            className={cn(
                'fixed inset-0 flex items-center justify-center bg-inverse/35 p-4 backdrop-blur-[2px]',
                layerClassName,
            )}
            onMouseDown={(event) => {
                if (event.target === event.currentTarget) {
                    // 기본 동작(누른 곳으로 포커스 이동)이 닫힌 뒤 돌려준 포커스를 body로 빼지 않게 막는다.
                    // 바깥을 눌러도 닫지 않는 모달(#203 복구 확인)은 모달 안 포커스가 body로 빠지지 않게 한다.
                    event.preventDefault();
                    if (closeOnBackdrop) onCloseRef.current();
                }
            }}
        >
            <div
                ref={panelRef}
                role={role}
                aria-modal="true"
                aria-labelledby={labelledBy}
                aria-describedby={describedBy}
                tabIndex={-1}
                onKeyDown={handleKeyDown}
                className={cn(
                    'max-h-[92vh] w-full overflow-y-auto rounded-[28px] bg-surface p-6 text-foreground-body shadow-2xl outline-none',
                    className,
                )}
            >
                {children}
            </div>
        </div>
    );
}
