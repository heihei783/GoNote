import toast from 'react-hot-toast';
import { useNotifications } from '../context/NotificationContext';

// Custom hook that combines toast and notification
export function useToast() {
    const { addNotification } = useNotifications();

    const showSuccess = (message: string) => {
        toast.success(message, {
            duration: 3000,
            style: {
                background: '#10b981',
                color: '#fff',
            },
            iconTheme: {
                primary: '#fff',
                secondary: '#10b981',
            },
        });
        addNotification(message, 'success');
    };

    const showError = (message: string) => {
        toast.error(message, {
            duration: 4000,
            style: {
                background: '#ef4444',
                color: '#fff',
            },
            iconTheme: {
                primary: '#fff',
                secondary: '#ef4444',
            },
        });
        addNotification(message, 'error');
    };

    const showInfo = (message: string) => {
        toast(message, {
            duration: 3000,
            icon: 'ℹ️',
            style: {
                background: '#3b82f6',
                color: '#fff',
            },
        });
        addNotification(message, 'info');
    };

    return { showSuccess, showError, showInfo };
}
