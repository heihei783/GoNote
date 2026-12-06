import { useRef, useState, type PointerEvent } from 'react';
import { Outlet, useLocation, useNavigate } from 'react-router-dom';
import Sidebar from './Sidebar';
import Header from './Header';
import BottomNav from './BottomNav';
import { LiveOrb } from './ui/live-orb';
import { StarryBackdrop } from './ui/StarryBackdrop';
import OnboardingGuide from './OnboardingGuide';

const ORB_POS_KEY = 'gonote.orb.pos';
const ORB_SIZE = 58;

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

    const [pos, setPos] = useState<OrbPos | null>(() => readOrbPos());
    const [dragging, setDragging] = useState(false);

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
            if (pos) {
                try {
                    localStorage.setItem(ORB_POS_KEY, JSON.stringify(pos));
                } catch {
                    // ignore
                }
            }
        } else {
            navigate('/ai');
        }
    };

    return (
        <div className="relative flex h-screen w-full flex-col overflow-hidden md:flex-row anime-starry-bg">
            <StarryBackdrop />
            <Sidebar />
            <main className="relative z-10 flex flex-1 flex-col min-h-0 min-w-0 overflow-hidden bg-transparent">
                <Header />
                <Outlet />
            </main>
            <BottomNav />
            <OnboardingGuide />

            {showOrb && (
                <button
                    type="button"
                    aria-label="打开 AI 助手（长按可拖动）"
                    onPointerDown={handlePointerDown}
                    onPointerMove={handlePointerMove}
                    onPointerUp={handlePointerUp}
                    onPointerCancel={handlePointerUp}
                    style={
                        pos
                            ? { left: pos.x, top: pos.y, touchAction: 'none' }
                            : { touchAction: 'none' }
                    }
                    className={`fixed z-40 rounded-full shadow-[0_0_24px_rgba(139,123,255,0.5)] ring-2 ring-amber-200/40 transition-transform cursor-grab active:cursor-grabbing ${
                        dragging ? 'scale-110' : 'active:scale-95'
                    } ${pos ? '' : 'right-4 bottom-[calc(4.5rem+env(safe-area-inset-bottom))] md:bottom-6 md:right-6'}`}
                >
                    <LiveOrb
                        variant="webgl"
                        colors={["#9B7BFF", "#67E8F9", "#FCD34D"]}
                        size={ORB_SIZE}
                        interactive={false}
                        blink={true}
                    />
                </button>
            )}
        </div>
    );
};

export default Layout;
