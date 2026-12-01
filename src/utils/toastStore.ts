/* 전역 토스트. 루트 레이아웃의 Toast 하나가 받아서 보인다. */

let notify: ((message: string) => void) | null = null;

export function registerToast(fn: ((message: string) => void) | null) {
    notify = fn;
}

export function triggerToast(message: string) {
    notify?.(message);
}
