import { useEffect, useRef, useState, type PointerEvent } from 'react';
import { Outlet, useLocation, useNavigate } from 'react-router-dom';
import Sidebar from './Sidebar';
import Header from './Header';
import BottomNav from './BottomNav';
import { LiveOrb } from './ui/live-orb';
import { StarryBackdrop } from './ui/StarryBackdrop';
import OnboardingGuide from './OnboardingGuide';
import { AppLockScreen } from './ui/AppLockScreen';
import { isAppLockEnabled } from '../lib/appLock';
import { hapticLight } from '../lib/haptics';
import { useHorizontalSwipe } from '../lib/useSwipeNav';
import { hasActiveBackHandlers } from '../lib/backStack';

const MAIN_TAB_ROUTES = ['/ledger', '/dashboard', '/folders', '/settings'] as const;

const ORB_POS_KEY = 'gonote.orb.pos';
const ORB_SIZE = 48;

interface OrbPos {
    x: number;
    y: number;
}

function readOrbPos(): OrbPos | null {
    try {
        const raw = localStorage.getItem(ORB_POS_KEY);
        if (!raw) return null;
        const parsed = JSON.parse(raw) as Partial<OrbPos>;
        if (typeof parsed.x === 'number' && typeof parsed.y === 'number') {
            return clampPos(parsed.x, parsed.y);
        }
    } catch {
        // ignore
    }
    return null;
}

function clampPos(x: number, y: number): OrbPos {
    if (typeof window === 'undefined') return { x, y };
    const maxX = Math.max(8, window.innerWidth - ORB_SIZE - 8);
    const maxY = Math.max(8, window.innerHeight - ORB_SIZE - 8);
    return {
        x: Math.min(Math.max(8, x), maxX),
        y: Math.min(Math.max(8, y), maxY),
    };
}

/**
 * Phone: header + content + bottom tab bar (single column).
 * Desktop: sidebar + header + content (the original layout).
 * Floating draggable LiveOrb acts as the sole AI Assistant entry.
 */
const Layout = () => {
    const location = useLocation();
    const navigate = useNavigate();
    const showOrb = location.pathname !== '/ai';
    const currentTabIndex = MAIN_TAB_ROUTES.indexOf(
        location.pathname as (typeof MAIN_TAB_ROUTES)[number],
    );

    // Allow Ledger to hand off swipe-left at its rightmost sub-tab to /dashboard
    useEffect(() => {
        const onLedgerEdgeNext = () => {
            hapticLight();
            navigate('/dashboard');
        };
        window.addEventListener('gonote:ledger-swipe-next', onLedgerEdgeNext);
        return () => window.removeEventListener('gonote:ledger-swipe-next', onLedgerEdgeNext);
    }, [navigate]);

    // Horizontal swipe across main tabs (Ledger handles its own 3 sub-tabs internally)
    const tabSwipeHandlers = useHorizontalSwipe({
        disabled: currentTabIndex === -1 || location.pathname === '/ledger' || hasActiveBackHandlers(),
        onSwipeLeft: () => {
            if (currentTabIndex >= 0 && currentTabIndex < MAIN_TAB_ROUTES.length - 1) {
                hapticLight();
                navigate(MAIN_TAB_ROUTES[currentTabIndex + 1]);
            }
        },
        onSwipeRight: () => {
            if (currentTabIndex > 0) {
                hapticLight();
                navigate(MAIN_TAB_ROUTES[currentTabIndex - 1]);
            }
        },
    });

    const [pos, setPos] = useState<OrbPos | null>(() => readOrbPos());
    const [dragging, setDragging] = useState(false);
    const [orbIdle, setOrbIdle] = useState(false);
    const [locked, setLocked] = useState(() => isAppLockEnabled());
    const idleTimerRef = useRef<number | null>(null);

    useEffect(() => {
        if (dragging) {
            if (idleTimerRef.current !== null) window.clearTimeout(idleTimerRef.current);
            return;
        }
        idleTimerRef.current = window.setTimeout(() => setOrbIdle(true), 2600);
        return () => {
            if (idleTimerRef.current !== null) window.clearTimeout(idleTimerRef.current);
        };
    }, [dragging, pos]);

    const dragRef = useRef<{
        active: boolean;
        moved: boolean;
        startX: number;
        startY: number;
        originX: number;
        originY: number;
    }>({
        active: false,
        moved: false,
        startX: 0,
        startY: 0,
        originX: 0,
        originY: 0,
    });

    const handlePointerDown = (e: PointerEvent<HTMLButtonElement>) => {
        setOrbIdle(false);
        const rect = e.currentTarget.getBoundingClientRect();
        dragRef.current = {
            active: true,
            moved: false,
            startX: e.clientX,
            startY: e.clientY,
            originX: rect.left,
            originY: rect.top,
        };
        e.currentTarget.setPointerCapture(e.pointerId);
    };

    const handlePointerMove = (e: PointerEvent<HTMLButtonElement>) => {
        if (!dragRef.current.active) return;
        const dx = e.clientX - dragRef.current.startX;
        const dy = e.clientY - dragRef.current.startY;
        if (!dragRef.current.moved && Math.hypot(dx, dy) > 6) {
            dragRef.current.moved = true;
            setDragging(true);
        }
        if (dragRef.current.moved) {
            setPos(clampPos(dragRef.current.originX + dx, dragRef.current.originY + dy));
        }
    };

    const handlePointerUp = (e: PointerEvent<HTMLButtonElement>) => {
        if (!dragRef.current.active) return;
        dragRef.current.active = false;
        if (e.currentTarget.hasPointerCapture(e.pointerId)) {
            e.currentTarget.releasePointerCapture(e.pointerId);
        }
        if (dragRef.current.moved) {
            setDragging(false);
            if (pos && typeof window !== 'undefined') {
                const snapRight = pos.x + ORB_SIZE / 2 >= window.innerWidth / 2;
                const snapped = clampPos(snapRight ? window.innerWidth - ORB_SIZE - 8 : 8, pos.y);
                setPos(snapped);
                hapticLight();
                try {
                    localStorage.setItem(ORB_POS_KEY, JSON.stringify(snapped));
                } catch {
                    // ignore
                }
            }
        } else {
            hapticLight();
            navigate('/ai');
        }
    };

    return (
        <div className="relative flex h-screen w-full flex-col overflow-hidden md:flex-row anime-starry-bg">
            {locked && <AppLockScreen onUnlock={() => setLocked(false)} />}
            <StarryBackdrop />
            <Sidebar />
            <main
                {...tabSwipeHandlers}
                className="relative z-10 flex flex-1 flex-col min-h-0 min-w-0 overflow-hidden bg-transparent"
            >
                <Header />
                <div key={location.pathname} className="flex flex-1 flex-col min-h-0 min-w-0 overflow-hidden page-route-enter">
                    <Outlet />
                </div>
            </main>
            <BottomNav />
            <OnboardingGuide />

            {showOrb && (() => {
                const dockedLeft = pos ? pos.x < (typeof window !== 'undefined' ? window.innerWidth / 2 : 200) : false;
                const idleShift = orbIdle && !dragging ? (dockedLeft ? '-translate-x-5 opacity-60' : 'translate-x-5 opacity-60') : 'opacity-100';
                return (
                <button
                    type="button"
                    aria-label="打开 AI 助手（长按可拖动，松手自动贴边）"
                    onPointerDown={handlePointerDown}
                    onPointerMove={handlePointerMove}
                    onPointerUp={handlePointerUp}
                    onPointerCancel={handlePointerUp}
                    onMouseEnter={() => setOrbIdle(false)}
                    style={
                        pos
                            ? { left: pos.x, top: pos.y, touchAction: 'none' }
                            : { touchAction: 'none' }
                    }
                    className={`fixed z-40 rounded-full shadow-[0_0_24px_rgba(139,123,255,0.5)] ring-2 ring-amber-200/40 cursor-grab active:cursor-grabbing ${
                        dragging
                            ? 'scale-110 transition-transform duration-150'
                            : `active:scale-95 transition-[left,top,transform,opacity] duration-300 ease-[cubic-bezier(0.22,1.25,0.36,1)] ${idleShift}`
                    } ${pos ? '' : 'right-2 bottom-[calc(5.2rem+env(safe-area-inset-bottom))] md:bottom-6 md:right-6'}`}
                >
                    <LiveOrb
                        variant="webgl"
                        colors={["#9B7BFF", "#67E8F9", "#FCD34D"]}
                        size={ORB_SIZE}
                        interactive={false}
                        blink={true}
                    />
                </button>
                );
            })()}
        </div>
    );
};

export default Layout;
