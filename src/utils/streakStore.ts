'use client';

import { useSyncExternalStore } from 'react';

/*
 * 연속 학습(#203). 스터디 aside 카드와 마이페이지 타일·복구 배너가 같은 값을 보고,
 * 복구에 성공하면 새로고침 없이 함께 바뀐다. 코인 내역은 복구 횟수(recoveryVersion)가 바뀌면 다시 읽는다.
 * - GET /api/users/me/streak → { state, days, recoverableUntil?, recoveryCost }
 * - 404(백엔드에 아직 없음)는 'hidden'(칸을 그리지 않음), 그 밖의 실패는 'error'.
 */

export type StreakKind = 'ACTIVE' | 'RECOVERABLE' | 'NONE';

export interface StreakModel {
    state: StreakKind;
    days: number;
}

export type StreakState =
    | { status: 'loading' }
    | { status: 'ready'; streak: StreakModel }
    | { status: 'hidden' }
    | { status: 'error' };

interface Store {
    streak: StreakState;
    recoveryVersion: number;
}

let store: Store = { streak: { status: 'loading' }, recoveryVersion: 0 };
const listeners = new Set<() => void>();

function update(next: Partial<Store>) {
    store = { ...store, ...next };
    listeners.forEach((listener) => listener());
}

function subscribe(listener: () => void) {
    listeners.add(listener);
    return () => {
        listeners.delete(listener);
    };
}

const serverStore: Store = { streak: { status: 'loading' }, recoveryVersion: 0 };

function useStore() {
    return useSyncExternalStore(
        subscribe,
        () => store,
        () => serverStore,
    );
}

export const useStreak = (): StreakState => useStore().streak;
export const useRecoveryVersion = (): number => useStore().recoveryVersion;

/** 모양이 맞을 때만(틀리면 null → 실패로 본다) */
export function parseStreak(data: unknown): StreakModel | null {
    const body = data as { state?: unknown; days?: unknown } | null;
    if (
        body?.state !== 'ACTIVE' &&
        body?.state !== 'RECOVERABLE' &&
        body?.state !== 'NONE'
    ) {
        return null;
    }
    if (
        typeof body.days !== 'number' ||
        !Number.isInteger(body.days) ||
        body.days < 0
    ) {
        return null;
    }
    return { state: body.state, days: body.days };
}

let seq = 0;

/** 연속 학습을 읽는다. 이미 받은 값이 있으면 읽는 동안 그대로 보이고, 겹친 요청은 마지막 것만 반영한다. */
export async function loadStreak() {
    seq += 1;
    const mine = seq;
    if (store.streak.status === 'error' || store.streak.status === 'hidden') {
        update({ streak: { status: 'loading' } });
    }
    let next: StreakState = { status: 'error' };
    try {
        const res = await fetch('/api/users/me/streak');
        if (res.status === 404) {
            next = { status: 'hidden' };
        } else if (res.ok) {
            const streak = parseStreak(await res.json().catch(() => null));
            if (streak) next = { status: 'ready', streak };
        }
    } catch {
        next = { status: 'error' };
    }
    if (mine === seq) update({ streak: next });
}

/** 복구 응답({ applied, state, days, balance })을 반영한다. 모양이 틀리면 다시 읽는다. */
export function applyRecovered(data: unknown) {
    const streak = parseStreak(data);
    seq += 1;
    update({
        recoveryVersion: store.recoveryVersion + 1,
        ...(streak ? { streak: { status: 'ready', streak } } : {}),
    });
    if (!streak) void loadStreak();
}
