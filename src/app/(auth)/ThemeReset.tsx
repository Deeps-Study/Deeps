'use client';

import { useEffect } from 'react';
import { resetServiceTheme } from '@/utils/themeStore';

/** 로그인·온보딩은 기본 테마다(#207). 저장된 테마가 남아 있어도(세션 만료 등) 지운다. */
export function ThemeReset() {
    useEffect(() => {
        resetServiceTheme();
    }, []);
    return null;
}
