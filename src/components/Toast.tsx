'use client';

import { useEffect, useRef, useState } from 'react';
import { registerToast } from '@/utils/toastStore';
import { CheckIcon } from './icons';

/** 토스트가 보이는 시간(약 2.6초). 두 문장(보상 + 퀘스트 달성, #176)은 4초 */
const TOAST_MS = 2600;
const LONG_TOAST_MS = 4000;

/*
 * 전역 토스트(루트 레이아웃에 하나). 틀(role=status)은 늘 두고 글만 바꿔 화면 읽기 도구가 읽게 한다.
 * 화면을 옮겨도(같은 루트 레이아웃) 그대로 남는다.
 */
export default function Toast() {
    const [toast, setToast] = useState<{ id: number; message: string } | null>(
        null,
    );
    const timerRef = useRef<ReturnType<typeof setTimeout> | undefined>(
        undefined,
    );

    useEffect(() => {
        let nextId = 0;
        registerToast((message, options) => {
            nextId += 1;
            setToast({ id: nextId, message });
            clearTimeout(timerRef.current);
            timerRef.current = setTimeout(
                () => setToast(null),
                options?.long ? LONG_TOAST_MS : TOAST_MS,
            );
        });
        return () => {
            registerToast(null);
            clearTimeout(timerRef.current);
        };
    }, []);

    return (
        <div
            role="status"
            aria-live="polite"
            className="pointer-events-none fixed bottom-6 left-1/2 z-[60] -translate-x-1/2"
        >
            {toast && (
                <div
                    key={toast.id}
                    className="flex max-w-[calc(100vw-2rem)] items-center gap-2 rounded-2xl bg-inverse px-5 py-3 text-center text-xs font-bold whitespace-normal text-surface shadow-xl sm:rounded-full sm:whitespace-nowrap"
                >
                    <CheckIcon className="size-3.5" />
                    <span>{toast.message}</span>
                </div>
            )}
        </div>
    );
}
