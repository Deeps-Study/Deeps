'use client';

import { useStudyRefresh } from './StudyRefreshContext';
import React, {
    createContext,
    useCallback,
    useContext,
    useEffect,
    useState,
} from 'react';
import CreateStudyModal from './components/CreateStudyModal';
import { StudyLimitAlert } from './components/StudyLimitAlert';

/** 참여·생성할 수 있는 최대 스터디 수(백엔드와 같은 값) */
const MAX_STUDY_COUNT = 3;

interface CreateStudyModalContextType {
    /** 스터디 수 제한을 확인한 뒤 만들기 모달을 연다(넘으면 제한 안내). */
    requestCreate: () => void;
    studyCount: number;
    setStudyCount: (count: number) => void;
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
    children,
}: {
    children: React.ReactNode;
}) {
    const [isCreateModalOpen, setIsCreateModalOpen] = useState(false);
    const [studyCount, setStudyCount] = useState(0);
    const [showLimitAlert, setShowLimitAlert] = useState(false);
    const refetch = useStudyRefresh();

    const requestCreate = useCallback(() => {
        if (studyCount >= MAX_STUDY_COUNT) {
            setShowLimitAlert(true);
            return;
        }
        setIsCreateModalOpen(true);
    }, [studyCount]);

    useEffect(() => {
        if (!showLimitAlert) return;
        const timer = setTimeout(() => setShowLimitAlert(false), 3000);
        return () => clearTimeout(timer);
    }, [showLimitAlert]);

    return (
        <ModalContext.Provider
            value={{ requestCreate, studyCount, setStudyCount }}
        >
            {children}
            {isCreateModalOpen && (
                <CreateStudyModal
                    onClose={() => setIsCreateModalOpen(false)}
                    onCreated={() => refetch()}
                />
            )}
            <StudyLimitAlert show={showLimitAlert} />
        </ModalContext.Provider>
    );
}
