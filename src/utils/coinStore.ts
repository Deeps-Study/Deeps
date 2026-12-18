'use client';

import { useSyncExternalStore } from 'react';

/*
 * 보유 코인·월간 퀘스트(#176). 헤더 배지·퀘스트 카드·사이드바 안내가 같은 값을 보고,
 * 출제·첫 답변 보상 응답(coinReward)을 받으면 새로고침 없이 함께 바뀐다.
 * - 잔액은 내 정보(GET /api/users/me)의 coinBalance. 0 이상 정수가 아니면 null(배지 없음).
 * - 퀘스트는 GET /api/users/me/quests. 진행 수는 백엔드 값 그대로 쓰고 프론트에서 월을 계산하지 않는다.
 */

export interface QuestLevel {
    count: number;
    amount: number;
}

export interface QuestProgress {
    count: number;
    rewardedLevels: number[];
}

export interface QuestsModel {
    levels: QuestLevel[];
    create: QuestProgress;
    solve: QuestProgress;
}

/** 읽는 중(처음) / 받음 / 실패·없음 */
export type QuestsState =
    | { status: 'loading' }
    | { status: 'ready'; quests: QuestsModel }
    | { status: 'error' };

export type RewardKind = 'CREATE' | 'SOLVE';

interface CoinState {
    balance: number | null;
    quests: QuestsState;
}

let state: CoinState = { balance: null, quests: { status: 'loading' } };
const listeners = new Set<() => void>();

function update(next: Partial<CoinState>) {
    state = { ...state, ...next };
    listeners.forEach((listener) => listener());
}

function subscribe(listener: () => void) {
    listeners.add(listener);
    return () => {
        listeners.delete(listener);
    };
}

const serverState: CoinState = { balance: null, quests: { status: 'loading' } };

function useCoinState() {
    return useSyncExternalStore(
        subscribe,
        () => state,
        () => serverState,
    );
}

const isCount = (value: unknown): value is number =>
    typeof value === 'number' && Number.isInteger(value) && value >= 0;

/** 0 이상 정수면 그 값, 아니면 null */
export function parseBalance(value: unknown): number | null {
    return isCount(value) ? value : null;
}

/** 내 정보를 읽을 때마다 부른다(필드가 없거나 틀리면 배지 없음) */
export function setCoinBalance(value: unknown) {
    const balance = parseBalance(value);
    if (balance !== state.balance) update({ balance });
}

/** 내 정보를 다시 읽어 잔액을 바꾼다(차감 응답에 잔액이 없을 때, #178 조건 31) */
export async function refreshCoinBalance() {
    try {
        const res = await fetch('/api/users/me');
        if (!res.ok) return;
        const data = (await res.json().catch(() => null)) as {
            coinBalance?: unknown;
        } | null;
        setCoinBalance(data?.coinBalance);
    } catch {
        // 읽지 못하면 지금 잔액을 그대로 둔다.
    }
}

/** 차감 응답(마감 후 선택·힌트 구매)의 balance로 잔액을 바꾸고, 없으면 내 정보를 다시 읽는다 */
export function applySpentBalance(data: unknown) {
    const balance = parseBalance((data as { balance?: unknown } | null)?.balance);
    if (balance !== null) update({ balance });
    else void refreshCoinBalance();
}

export function useCoinBalance(): number | null {
    return useCoinState().balance;
}

export function useQuests(): QuestsState {
    return useCoinState().quests;
}

/** 1,234처럼 천 단위 쉼표 */
export function formatCoins(value: number): string {
    return value.toLocaleString('ko-KR');
}

function parseProgress(value: unknown): QuestProgress | null {
    const body = value as { count?: unknown; rewardedLevels?: unknown } | null;
    if (!body || !isCount(body.count)) return null;
    const levels = Array.isArray(body.rewardedLevels)
        ? body.rewardedLevels.filter(isCount)
        : [];
    return { count: body.count, rewardedLevels: levels };
}

/** GET /api/users/me/quests 응답. 모양이 틀리면 null(카드 없음) */
export function parseQuests(data: unknown): QuestsModel | null {
    const body = data as {
        levels?: unknown;
        create?: unknown;
        solve?: unknown;
    } | null;
    if (!body || !Array.isArray(body.levels)) return null;
    const levels = body.levels
        .filter(
            (l): l is QuestLevel =>
                isCount(l?.count) && l.count > 0 && isCount(l?.amount),
        )
        .map((l) => ({ count: l.count, amount: l.amount }))
        .sort((a, b) => a.count - b.count);
    const create = parseProgress(body.create);
    const solve = parseProgress(body.solve);
    if (levels.length === 0 || !create || !solve) return null;
    return { levels, create, solve };
}

let questsSeq = 0;

/**
 * 퀘스트를 읽는다(레이아웃이 열릴 때). 이미 받은 값이 있으면 읽는 동안 그대로 보인다.
 * 실패·404·모양이 틀리면 카드와 사이드바 안내를 두지 않는다(오류 모달 없음).
 */
export async function loadQuests() {
    questsSeq += 1;
    const seq = questsSeq;
    if (state.quests.status === 'error') update({ quests: { status: 'loading' } });
    let next: QuestsState = { status: 'error' };
    try {
        const res = await fetch('/api/users/me/quests');
        if (res.ok) {
            const quests = parseQuests(await res.json());
            if (quests) next = { status: 'ready', quests };
        }
    } catch {
        next = { status: 'error' };
    }
    // 겹친 요청은 마지막 것만 반영한다.
    if (seq === questsSeq) update({ quests: next });
}

/** 퀘스트 한 줄의 다음 단계(없으면 null = 모두 채움) */
export function nextLevel(
    levels: QuestLevel[],
    count: number,
): QuestLevel | null {
    return levels.find((l) => l.count > count) ?? null;
}

const REWARD_TEXT: Record<RewardKind, string> = {
    CREATE: '문제를 출제해 1코인을 받았어요.',
    SOLVE: '답변을 작성해 1코인을 받았어요.',
};

export interface RewardToast {
    message: string;
    /** 두 문장(퀘스트 단계 달성)이면 길게 보인다 */
    long: boolean;
}

/**
 * 출제·첫 답변 응답의 coinReward를 반영한다: 헤더 잔액, 퀘스트 진행 수.
 * 보상 토스트 글을 돌려주고, 보상 정보가 없거나 기본 보상이 1이 아니면 null(지금 토스트 그대로).
 */
export function applyCoinReward(
    kind: RewardKind,
    data: unknown,
): RewardToast | null {
    const reward = (data as { coinReward?: unknown } | null)?.coinReward as
        | { amount?: unknown; balance?: unknown; quests?: unknown }
        | null
        | undefined;
    if (!reward || typeof reward !== 'object') return null;

    const quests = Array.isArray(reward.quests)
        ? reward.quests.filter(
              (q): q is { type: RewardKind; level: number; amount: number } =>
                  (q?.type === 'CREATE' || q?.type === 'SOLVE') &&
                  isCount(q?.level) &&
                  isCount(q?.amount),
          )
        : [];
    const balance = parseBalance(reward.balance);
    if (balance !== null) update({ balance });

    // 보상 거래 하나 = 진행 수 하나(PM 결정 2026-12-14). 받은 단계는 rewardedLevels에 더한다.
    if (state.quests.status === 'ready') {
        const key = kind === 'CREATE' ? 'create' : 'solve';
        const current = state.quests.quests[key];
        const gained = quests
            .filter((q) => q.type === kind)
            .map((q) => q.level);
        update({
            quests: {
                status: 'ready',
                quests: {
                    ...state.quests.quests,
                    [key]: {
                        count: current.count + 1,
                        rewardedLevels: [
                            ...new Set([...current.rewardedLevels, ...gained]),
                        ],
                    },
                },
            },
        });
    }

    if (!isCount(reward.amount)) return null;
    const questSum = quests.reduce((sum, q) => sum + q.amount, 0);
    if (reward.amount - questSum !== 1) return null;
    const quest = quests[0];
    if (!quest) return { message: REWARD_TEXT[kind], long: false };
    return {
        message: `${REWARD_TEXT[kind]} 월간 퀘스트 ${quest.level}회 달성으로 ${quest.amount}코인도 받았어요.`,
        long: true,
    };
}
