/* 전역 토스트. 루트 레이아웃의 Toast 하나가 받아서 보인다. */

export interface ToastOptions {
    /** 두 문장처럼 긴 글이면 더 오래(4초) 보인다 */
    long?: boolean;
}

let notify: ((message: string, options?: ToastOptions) => void) | null = null;

export function registerToast(
    fn: ((message: string, options?: ToastOptions) => void) | null,
) {
    notify = fn;
}

export function triggerToast(message: string, options?: ToastOptions) {
    notify?.(message, options);
}
