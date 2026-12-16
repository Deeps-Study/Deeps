'use client';

import { createContext, type ReactNode } from 'react';
import cn from 'classnames';

interface ModalContextValue {
    onClose?: () => void;
}

const ModalContext = createContext<ModalContextValue | null>(null);

interface ModalProps {
    isOpen: boolean;
    /** 제목·설명 요소의 id(화면 읽기 도구가 열릴 때 읽는다) */
    labelledBy: string;
    describedBy: string;
    onClose?: () => void;
    children: ReactNode;
    className?: string;
}

interface ModalHeaderProps {
    title?: string;
    children?: ReactNode;
    className?: string;
}

interface ModalBodyProps {
    children: ReactNode;
    className?: string;
}

interface ModalFooterProps {
    children: ReactNode;
    className?: string;
}

interface ModalComponent extends React.FC<ModalProps> {
    Header: typeof ModalHeader;
    Body: typeof ModalBody;
    Footer: typeof ModalFooter;
}

function ModalHeader({ title, children, className }: ModalHeaderProps) {
    return (
        <div className={cn('mb-4 flex items-center', className)}>
            <div className="flex-1">
                {title ? (
                    <h2 className="text-xl text-center font-bold tracking-tight text-gray-600">
                        {title}
                    </h2>
                ) : null}
                {children}
            </div>
        </div>
    );
}

function ModalBody({ children, className }: ModalBodyProps) {
    return (
        <div className={cn('flex flex-col gap-4 px-5 py-2.5', className)}>
            {children}
        </div>
    );
}

function ModalFooter({ children, className }: ModalFooterProps) {
    return (
        <div className={cn('mt-3 flex w-full gap-2.5 px-5 py-2.5', className)}>
            {children}
        </div>
    );
}

function ModalRoot({
    isOpen,
    labelledBy,
    describedBy,
    onClose,
    children,
    className,
}: ModalProps) {
    if (!isOpen) {
        return null;
    }

    return (
        <ModalContext.Provider value={{ onClose }}>
            {/* 층: Dialog(50, body에 그린 것 포함) < 이 모달(55) < Toast(60) */}
            <div className="fixed inset-0 z-[55] flex items-center justify-center bg-gray-300/70 px-4 py-6 backdrop-blur-[3px]">
                <button
                    type="button"
                    aria-label="모달 배경"
                    tabIndex={-1}
                    // 누를 때 포커스를 가져가지 않는다(닫힌 뒤 돌려줄 곳을 지킨다).
                    onMouseDown={(event) => event.preventDefault()}
                    className="absolute inset-0 hover:cursor-default"
                    onClick={onClose}
                />

                <div
                    role="alertdialog"
                    aria-modal="true"
                    aria-labelledby={labelledBy}
                    aria-describedby={describedBy}
                    className={cn(
                        'relative w-full max-w-100 rounded-[20px] border border-main-20 bg-white p-5 shadow-mint ',
                        className,
                    )}
                >
                    {children}
                </div>
            </div>
        </ModalContext.Provider>
    );
}

const Modal = ModalRoot as ModalComponent;
Modal.Header = ModalHeader;
Modal.Body = ModalBody;
Modal.Footer = ModalFooter;

export default Modal;
