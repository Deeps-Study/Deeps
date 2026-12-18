import { useSyncExternalStore } from 'react';

/*
 * 1초마다 바뀌는 지금 시각(ms). 서버와 하이드레이션 중에는 null이라
 * 시각에 따라 달라지는 화면(남은 시간·마감 여부)은 브라우저에서만 그린다.
 */

let current: number | null = null;
const listeners = new Set<() => void>();
let timer: ReturnType<typeof setInterval> | undefined;

function subscribe(listener: () => void) {
    listeners.add(listener);
    if (!timer) {
        timer = setInterval(() => {
            current = Date.now();
            listeners.forEach((fn) => fn());
        }, 1000);
    }
    return () => {
        listeners.delete(listener);
        if (listeners.size === 0) {
            clearInterval(timer);
            timer = undefined;
            current = null;
        }
    };
}

function getSnapshot() {
    if (current === null) current = Date.now();
    return current;
}

const getServerSnapshot = () => null;

export function useNow(): number | null {
    return useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);
}
