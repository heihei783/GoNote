import { useState } from 'react';

interface ConfirmModalProps {
    isOpen: boolean;
    title: string;
    message: string;
    confirmText?: string;
    cancelText?: string;
    type?: 'danger' | 'warning' | 'info';
    onConfirm: () => void;
    onCancel: () => void;
    isLoading?: boolean;
}

const ConfirmModal = ({
    isOpen,
    title,
    message,
    confirmText = 'Confirm',
    cancelText = 'Cancel',
    type = 'danger',
    onConfirm,
    onCancel,
    isLoading = false,
}: ConfirmModalProps) => {
    if (!isOpen) return null;

    const getButtonStyles = () => {
        switch (type) {
            case 'danger':
                return 'bg-red-600 hover:bg-red-700 focus:ring-red-500';
            case 'warning':
                return 'bg-orange-600 hover:bg-orange-700 focus:ring-orange-500';
            default:
                return 'bg-primary hover:bg-primary/90 focus:ring-primary';
        }
    };

    const getIcon = () => {
        switch (type) {
            case 'danger':
                return 'delete';
            case 'warning':
                return 'warning';
            default:
                return 'info';
        }
    };

    const getIconBg = () => {
        switch (type) {
            case 'danger':
                return 'bg-red-100 text-red-600 dark:bg-red-900/30 dark:text-red-400';
            case 'warning':
                return 'bg-orange-100 text-orange-600 dark:bg-orange-900/30 dark:text-orange-400';
            default:
                return 'bg-blue-100 text-blue-600 dark:bg-blue-900/30 dark:text-blue-400';
        }
    };

    return (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
            <div className="bg-white dark:bg-card-dark rounded-xl shadow-2xl w-full max-w-md animate-in fade-in zoom-in-95 duration-200">
                <div className="p-6">
                    <div className="flex items-start gap-4">
                        <div className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-full ${getIconBg()}`}>
                            <span className="material-symbols-outlined text-[24px]">{getIcon()}</span>
                        </div>
                        <div className="flex-1">
                            <h3 className="text-lg font-semibold text-gray-900 dark:text-white">{title}</h3>
                            <p className="mt-2 text-sm text-gray-500 dark:text-gray-400">{message}</p>
                        </div>
                    </div>
                </div>
                <div className="flex justify-end gap-3 px-6 py-4 bg-gray-50 dark:bg-[#1a1b2e]/50 rounded-b-xl border-t border-border-light dark:border-border-dark">
                    <button
                        onClick={onCancel}
                        disabled={isLoading}
                        className="px-4 py-2 text-sm font-medium text-gray-700 dark:text-gray-300 bg-white dark:bg-card-dark border border-gray-300 dark:border-border-dark rounded-lg hover:bg-gray-50 dark:hover:bg-white/5 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-gray-500 transition-colors disabled:opacity-50 cursor-pointer"
                    >
                        {cancelText}
                    </button>
                    <button
                        onClick={onConfirm}
                        disabled={isLoading}
                        className={`px-4 py-2 text-sm font-medium text-white rounded-lg focus:outline-none focus:ring-2 focus:ring-offset-2 transition-colors disabled:opacity-50 cursor-pointer flex items-center gap-2 ${getButtonStyles()}`}
                    >
                        {isLoading && (
                            <span className="animate-spin rounded-full h-4 w-4 border-t-2 border-b-2 border-white"></span>
                        )}
                        {confirmText}
                    </button>
                </div>
            </div>
        </div>
    );
};

// Hook for easy modal management
// eslint-disable-next-line react-refresh/only-export-components
export function useConfirmModal() {
    const [isOpen, setIsOpen] = useState(false);
    const [config, setConfig] = useState<Omit<ConfirmModalProps, 'isOpen' | 'onConfirm' | 'onCancel'>>({
        title: '',
        message: '',
    });
    const [resolver, setResolver] = useState<((value: boolean) => void) | null>(null);

    const confirm = (options: Omit<ConfirmModalProps, 'isOpen' | 'onConfirm' | 'onCancel'>): Promise<boolean> => {
        setConfig(options);
        setIsOpen(true);
        return new Promise((resolve) => {
            setResolver(() => resolve);
        });
    };

    const handleConfirm = () => {
        setIsOpen(false);
        resolver?.(true);
    };

    const handleCancel = () => {
        setIsOpen(false);
        resolver?.(false);
    };

    const ConfirmModalComponent = () => (
        <ConfirmModal
            isOpen={isOpen}
            {...config}
            onConfirm={handleConfirm}
            onCancel={handleCancel}
        />
    );

    return { confirm, ConfirmModal: ConfirmModalComponent };
}

export default ConfirmModal;
