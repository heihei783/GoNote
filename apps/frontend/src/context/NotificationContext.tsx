import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';
import toast from 'react-hot-toast';
import { Capacitor } from '@capacitor/core';
import { popDueReminders } from '../lib/reminders';

export interface Notification {
    id: string;
    message: string;
    type: 'success' | 'error' | 'info';
    timestamp: Date;
    read: boolean;
}

interface NotificationContextType {
    notifications: Notification[];
    unreadCount: number;
    addNotification: (message: string, type: 'success' | 'error' | 'info') => void;
    markAsRead: (id: string) => void;
    markAllAsRead: () => void;
    clearAll: () => void;
}

const NotificationContext = createContext<NotificationContextType | undefined>(undefined);

export function NotificationProvider({ children }: { children: ReactNode }) {
    const [notifications, setNotifications] = useState<Notification[]>([]);

    const addNotification = useCallback((message: string, type: 'success' | 'error' | 'info') => {
        const newNotification: Notification = {
            id: `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
            message,
            type,
            timestamp: new Date(),
            read: false,
        };
        setNotifications(prev => [newNotification, ...prev].slice(0, 50)); // Keep last 50
    }, []);

    useEffect(() => {
        const checkDue = () => {
            const due = popDueReminders();
            for (const item of due) {
                const msg = `⏰ 备忘录提醒：${item.title}`;
                addNotification(msg, 'info');
                toast(msg, { icon: '⏰', duration: 5000 });
                if (!Capacitor.isNativePlatform() && typeof Notification !== 'undefined' && Notification.permission === 'granted') {
                    try {
                        new Notification('GoNote 备忘录提醒', { body: item.title });
                    } catch {
                        // ignore
                    }
                }
            }
        };
        checkDue();
        const timer = window.setInterval(checkDue, 10000);
        return () => window.clearInterval(timer);
    }, [addNotification]);

    const markAsRead = (id: string) => {
        setNotifications(prev => prev.map(n => n.id === id ? { ...n, read: true } : n));
    };

    const markAllAsRead = () => {
        setNotifications(prev => prev.map(n => ({ ...n, read: true })));
    };

    const clearAll = () => {
        setNotifications([]);
    };

    const unreadCount = notifications.filter(n => !n.read).length;

    return (
        <NotificationContext.Provider value={{
            notifications,
            unreadCount,
            addNotification,
            markAsRead,
            markAllAsRead,
            clearAll,
        }}>
            {children}
        </NotificationContext.Provider>
    );
}

// eslint-disable-next-line react-refresh/only-export-components
export function useNotifications() {
    const context = useContext(NotificationContext);
    if (context === undefined) {
        throw new Error('useNotifications must be used within a NotificationProvider');
    }
    return context;
}
