'use client';

import { useSyncExternalStore } from 'react';
import { NICKNAME_COLOR_CODES } from '@/constants/nicknameColors';

/*
 * 보유한 닉네임 컬러(#206). 마이페이지 타일과 모달이 같은 값을 보고, 구매·적용에 성공하면 새로고침 없이 함께 바뀐다.
 * - GET /api/users/me/cosmetics → { nicknameColor: { selected, price, owned }, theme: {…} }
 * - 404(백엔드에 아직 없음)는 'hidden'(타일을 그리지 않음), 그 밖의 실패는 'error'.
 * - 모르는 코드는 색 없음·보유 아님으로 본다.
 */

export interface ColorModel {
    /** 지금 쓰는 색(없으면 null) */
    selected: string | null;
    /** 보유한 색 */
    owned: string[];
}

export type CosmeticsState =
    | { status: 'loading' }
    | { status: 'ready'; color: ColorModel }
    | { status: 'hidden' }
    | { status: 'error' };

let store: CosmeticsState = { status: 'loading' };
/** 구매에 성공한 횟수. 코인 내역은 이 값이 바뀌면 다시 읽는다. */
let purchaseVersion = 0;
const listeners = new Set<() => void>();

function update(next: CosmeticsState) {
    store = next;
    listeners.forEach((listener) => listener());
}

function subscribe(listener: () => void) {
    listeners.add(listener);
    return () => {
        listeners.delete(listener);
    };
}

const serverStore: CosmeticsState = { status: 'loading' };

export const useCosmetics = (): CosmeticsState =>
    useSyncExternalStore(
        subscribe,
        () => store,
        () => serverStore,
    );

export const usePurchaseVersion = (): number =>
    useSyncExternalStore(
        subscribe,
        () => purchaseVersion,
        () => 0,
    );

const known = (code: unknown): code is string =>
    typeof code === 'string' && NICKNAME_COLOR_CODES.includes(code);

/** 모양이 맞을 때만(틀리면 null → 실패로 본다) */
export function parseCosmetics(data: unknown): ColorModel | null {
    const color = (data as { nicknameColor?: unknown } | null)?.nicknameColor as
        | { selected?: unknown; owned?: unknown }
        | null
        | undefined;
    if (!color || typeof color !== 'object' || !Array.isArray(color.owned)) {
        return null;
    }
    if (color.selected !== null && typeof color.selected !== 'string') return null;
    return {
        selected: known(color.selected) ? color.selected : null,
        owned: color.owned.filter(known),
    };
}

let seq = 0;

/** 읽는다. 이미 받은 값이 있으면 읽는 동안 그대로 보이고, 겹친 요청은 마지막 것만 반영한다. */
export async function loadCosmetics() {
    seq += 1;
    const mine = seq;
    if (store.status === 'error' || store.status === 'hidden') {
        update({ status: 'loading' });
    }
    let next: CosmeticsState = { status: 'error' };
    try {
        const res = await fetch('/api/users/me/cosmetics');
        if (res.status === 404) {
            next = { status: 'hidden' };
        } else if (res.ok) {
            const color = parseCosmetics(await res.json().catch(() => null));
            if (color) next = { status: 'ready', color };
        }
    } catch {
        next = { status: 'error' };
    }
    if (mine === seq) update(next);
}

/** 적용(구매 포함)에 성공한 색을 반영한다. 산 색은 보유에 더한다. purchased면 코인 내역을 다시 읽게 한다. */
export function applyColor(code: string | null, purchased = false) {
    if (purchased) {
        purchaseVersion += 1;
        listeners.forEach((listener) => listener());
    }
    if (store.status !== 'ready') return;
    seq += 1;
    const { owned } = store.color;
    update({
        status: 'ready',
        color: {
            selected: code,
            owned: code && !owned.includes(code) ? [...owned, code] : owned,
        },
    });
}
