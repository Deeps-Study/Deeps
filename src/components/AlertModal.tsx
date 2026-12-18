'use client';

import { useEffect, useId, useRef, useState } from 'react';
import Modal from './Modal';
import SquareButton from './SquareButton';
import { registerAlertModal } from '@/utils/alertModalStore';

export default function AlertModal() {
    const [isOpen, setIsOpen] = useState(false);
    const [title, setTitle] = useState('');
    const [message, setMessage] = useState('');
    const [onConfirm, setOnConfirm] = useState<() => void>(() => () => {});

    const titleId = useId();
    const messageId = useId();
    const confirmRef = useRef<HTMLButtonElement>(null);

    useEffect(() => {
        registerAlertModal((payload) => {
            setTitle(payload.title);
            setMessage(payload.message);
            setOnConfirm(() => payload.onConfirm ?? (() => {}));
            setIsOpen(true);
        });
    }, []);

    /*
     * 열린 동안 포커스는 "확인"에만 둔다(누를 것이 하나). 뒤에 열린 Dialog는 Tab을 안에 가두므로 여기로 데려와야 한다.
     * 그사이 다른 곳이 포커스를 가져가려 하면(Dialog가 닫히며 돌려주는 포커스 등) 되돌리고, 닫힐 때 그곳으로 돌려준다.
     */
    useEffect(() => {
        const confirm = confirmRef.current;
        if (!isOpen || !confirm) return;
        let returnTo: Element | null = document.activeElement;
        confirm.focus();

        const onFocusIn = (event: FocusEvent) => {
            if (event.target === confirm) return;
            returnTo = event.target as Element;
            confirm.focus();
        };
        const onKeyDown = (event: KeyboardEvent) => {
            if (event.key !== 'Tab') return;
            event.preventDefault();
            confirm.focus();
        };
        document.addEventListener('focusin', onFocusIn);
        document.addEventListener('keydown', onKeyDown);
        return () => {
            document.removeEventListener('focusin', onFocusIn);
            document.removeEventListener('keydown', onKeyDown);
            if (returnTo instanceof HTMLElement && returnTo.isConnected)
                returnTo.focus();
        };
    }, [isOpen]);

    function handleConfirm() {
        setIsOpen(false);
        onConfirm();
    }

    return (
        <Modal
            isOpen={isOpen}
            labelledBy={titleId}
            describedBy={messageId}
            onClose={handleConfirm}
            className="max-w-90 w-full"
        >
            <Modal.Body>
                <div className="flex flex-col items-center text-center pt-4 pb-2 px-3">
                    <h2
                        id={titleId}
                        className="text-xl font-bold text-gray-800 mb-4"
                    >
                        {title}
                    </h2>

                    <p
                        id={messageId}
                        className="text-sm font-medium text-gray-600 leading-relaxed whitespace-pre-line"
                    >
                        {message}
                    </p>
                </div>
            </Modal.Body>

            <Modal.Footer className="pt-0 mt-0">
                <SquareButton ref={confirmRef} onClick={handleConfirm}>
                    확인
                </SquareButton>
            </Modal.Footer>
        </Modal>
    );
}
