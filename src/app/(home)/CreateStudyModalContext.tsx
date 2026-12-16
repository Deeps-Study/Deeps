'use client';

import { useStudyRefresh } from './StudyRefreshContext';
import React, { createContext, useCallback, useContext, useState } from 'react';
import CreateStudyModal from './components/CreateStudyModal';

/* 스터디 만들기 모달. 참여·생성 개수 제한은 없다(#172, 백엔드도 해제). */

interface CreateStudyModalContextType {
    /** 만들기 모달을 연다. */
    requestCreate: () => void;
}
const ModalContext = createContext<CreateStudyModalContextType | undefined>(
    undefined,
);

export const useCreateStudyModal = () => {
    const context = useContext(ModalContext);
    if (!context) {
        throw new Error(
            'useCreateStudyModal은 반드시 CreateStudyModalProvider 내부에서 사용되어야 합니다.',
        );
    }
    return context;
};

export function CreateStudyModalProvider({
    exploreSupported,
    children,
}: {
    /** 내 정보의 exploreSupported(#192). true일 때만 "탐색에 공개" 스위치가 있다 */
    exploreSupported: boolean;
    children: React.ReactNode;
}) {
    const [isCreateModalOpen, setIsCreateModalOpen] = useState(false);
    const refetch = useStudyRefresh();

    const requestCreate = useCallback(() => setIsCreateModalOpen(true), []);

    return (
        <ModalContext.Provider value={{ requestCreate }}>
            {children}
            {isCreateModalOpen && (
                <CreateStudyModal
                    exploreSupported={exploreSupported}
                    onClose={() => setIsCreateModalOpen(false)}
                    onCreated={() => refetch()}
                />
            )}
        </ModalContext.Provider>
    );
}
