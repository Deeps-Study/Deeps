import { useCallback, useEffect, useState } from 'react';
import type { CurrentUserModel } from '@/types/user';
import { setCoinBalance } from '@/utils/coinStore';
import { syncServiceTheme } from '@/utils/themeStore';

interface UseCurrentUserResult {
    currentUser: CurrentUserModel | null;
    isLoading: boolean;
    isUnauthorized: boolean;
    refetch: () => void;
}

export function useCurrentUser(): UseCurrentUserResult {
    const [currentUser, setCurrentUser] = useState<CurrentUserModel | null>(
        null,
    );
    const [isLoading, setIsLoading] = useState(true);
    const [isUnauthorized, setIsUnauthorized] = useState(false);
    const [refetchKey, setRefetchKey] = useState(0);

    useEffect(() => {
        let isStale = false;
        async function fetchCurrentUser() {
            setIsLoading(true);
            try {
                const res = await fetch('/api/users/me');
                if (res.status === 401) {
                    if (!isStale) setIsUnauthorized(true);
                    return;
                }
                if (!res.ok) return;
                const data: CurrentUserModel = await res.json();
                if (isStale) return;
                // 헤더 코인 배지(#176)는 내 정보의 coinBalance를 쓴다(없으면 배지 없음).
                setCoinBalance(data.coinBalance);
                // 서비스 테마(#207): 서버 값으로 화면 색을 맞춘다.
                syncServiceTheme(data.serviceTheme);
                setCurrentUser(data);
            } finally {
                if (!isStale) setIsLoading(false);
            }
        }

        fetchCurrentUser();

        return () => {
            isStale = true;
        };
    }, [refetchKey]);

    const refetch = useCallback(() => setRefetchKey((key) => key + 1), []);

    return { currentUser, isLoading, isUnauthorized, refetch };
}
