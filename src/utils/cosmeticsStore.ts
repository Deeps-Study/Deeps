'use client';

import { useSyncExternalStore } from 'react';
import { NICKNAME_COLOR_CODES } from '@/constants/nicknameColors';
import {
    DEFAULT_THEME_CODE,
    SERVICE_THEME_CODES,
    serviceThemeOf,
} from '@/constants/serviceThemes';
import { applyServiceTheme } from '@/utils/themeStore';

/*
 * 보유한 닉네임 컬러(#206)와 서비스 테마(#207). 마이페이지 타일과 모달이 같은 값을 보고, 구매·적용에 성공하면 새로고침 없이 함께 바뀐다.
 * - GET /api/users/me/cosmetics → { nicknameColor: { selected, price, owned }, theme: {…} }
 * - 404(백엔드에 아직 없음)는 'hidden'(타일을 그리지 않음), 그 밖의 실패는 'error'.
 * - 모르는 코드는 색 없음·보유 아님으로 본다. 테마 부분의 모양이 틀리면 테마 타일만 그리지 않는다(theme null).
 */

export interface ColorModel {
    /** 지금 쓰는 색(없으면 null) */
    selected: string | null;
    /** 보유한 색 */
    owned: string[];
}

export interface ThemeModel {
    /** 지금 쓰는 테마(모르는 코드면 기본 테마) */
    selected: string;
    /** 보유한 테마(기본 테마는 항상 보유) */
    owned: string[];
    /** 구매 가격(코인). 서버 값이 0 이상 정수가 아니면 기본값 */
    price: number;
}

export const DEFAULT_THEME_PRICE = 5;

export type CosmeticsState =
    | { status: 'loading' }
    | { status: 'ready'; color: ColorModel; theme: ThemeModel | null }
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

/** 테마 부분의 모양이 맞을 때만(틀리면 null → 테마 타일을 그리지 않는다) */
export function parseTheme(data: unknown): ThemeModel | null {
    const theme = (data as { theme?: unknown } | null)?.theme as
        | { selected?: unknown; owned?: unknown; price?: unknown }
        | null
        | undefined;
    if (!theme || typeof theme !== 'object' || !Array.isArray(theme.owned)) {
        return null;
    }
    const selected = serviceThemeOf(theme.selected)?.code;
    if (!selected) return null;
    const have: unknown[] = theme.owned;
    const owned = SERVICE_THEME_CODES.filter(
        (code) => code === DEFAULT_THEME_CODE || have.includes(code),
    );
    const price =
        typeof theme.price === 'number' &&
        Number.isInteger(theme.price) &&
        theme.price >= 0
            ? theme.price
            : DEFAULT_THEME_PRICE;
    return { selected, owned, price };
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
            const data: unknown = await res.json().catch(() => null);
            const color = parseCosmetics(data);
            if (color) next = { status: 'ready', color, theme: parseTheme(data) };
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
        theme: store.theme,
        color: {
            selected: code,
            owned: code && !owned.includes(code) ? [...owned, code] : owned,
        },
    });
}

/** 적용(구매 포함)에 성공한 테마를 반영한다. 산 테마는 보유에 더하고, 화면 색도 바로 바꾼다. */
export function applyTheme(code: string, purchased = false) {
    applyServiceTheme(code);
    if (purchased) {
        purchaseVersion += 1;
        listeners.forEach((listener) => listener());
    }
    if (store.status !== 'ready' || !store.theme) return;
    seq += 1;
    const { owned } = store.theme;
    update({
        ...store,
        theme: {
            ...store.theme,
            selected: code,
            owned: owned.includes(code) ? owned : [...owned, code],
        },
    });
}
