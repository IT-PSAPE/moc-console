import { cn } from "@moc/utils/cn";
import {
    DndContext,
    DragOverlay,
    MouseSensor,
    TouchSensor,
    closestCenter,
    useDraggable,
    useDroppable,
    useSensor,
    useSensors,
    type DndContextProps,
    type DragEndEvent,
} from "@dnd-kit/core";
import { CSS } from "@dnd-kit/utilities";
import { createContext, useContext, useState, type HTMLAttributes, type ReactNode } from "react";
import { ListSurfaceContext } from "./list-surface-context";

type BoardContextValue = {
    /** The card last dropped into a different column. */
    state: { movedId: string | null };
};

const BoardContext = createContext<BoardContextValue>({ state: { movedId: null } });

type ColumnContextValue = {
    state: { isOver: boolean };
    actions: Record<string, never>;
    meta: { id: string; setNodeRef: (node: HTMLElement | null) => void };
};

const ColumnContext = createContext<ColumnContextValue | null>(null);

function useColumnContext(component: string) {
    const ctx = useContext(ColumnContext);
    if (!ctx) {
        throw new Error(`${component} must be used inside <KanbanBoard.Column>`);
    }
    return ctx;
}

type RootProps = Omit<DndContextProps, "sensors" | "collisionDetection"> & {
    children: ReactNode;
};

function KanbanBoardRoot({ children, onDragEnd, ...props }: RootProps) {
    const [movedId, setMovedId] = useState<string | null>(null);
    // A finger moving across the board scrolls it; only a short press and hold picks a card up.
    const sensors = useSensors(
        useSensor(MouseSensor, { activationConstraint: { distance: 8 } }),
        useSensor(TouchSensor, { activationConstraint: { delay: 250, tolerance: 5 } }),
    );

    function handleDragEnd(event: DragEndEvent): void {
        const hasMoved = event.over !== null && event.over.id !== event.active.data.current?.columnId;
        setMovedId(hasMoved ? String(event.active.id) : null);
        onDragEnd?.(event);
    }

    return (
        <BoardContext.Provider value={{ state: { movedId } }}>
            <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={handleDragEnd} {...props}>
                {children}
            </DndContext>
        </BoardContext.Provider>
    );
}

function KanbanBoardColumns({ children, className, ...props }: HTMLAttributes<HTMLDivElement>) {
    return (
        <div role="region" aria-label="Board columns" tabIndex={0} className="min-w-0 w-full overflow-x-auto focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-border-brand">
            <div
                className={cn(
                    "flex min-w-full gap-3 pb-2 sequence *:min-w-sm *:flex-1 landscape:*:min-w-[min(20rem,90%)]",
                    className,
                )}
                {...props}
            >
                {children}
            </div>
        </div>
    );
}

function KanbanBoardColumn({ id, children, className, ...props }: HTMLAttributes<HTMLDivElement> & { id: string }) {
    const { setNodeRef, isOver } = useDroppable({ id });
    return (
        <ColumnContext.Provider value={{ state: { isOver }, actions: {}, meta: { id, setNodeRef } }}>
            <div
                className={cn(
                    "flex min-w-0 flex-col gap-2 rounded-xl bg-secondary p-2",
                    isOver ? "inset-ring-2 inset-ring-border-brand transition-shadow" : "transition-shadow",
                    className,
                )}
                {...props}
            >
                {children}
            </div>
        </ColumnContext.Provider>
    );
}

// Pair with a count badge, e.g. `<KanbanBoard.ColumnHeader><Indicator.Label color={color}>{label}</Indicator.Label><Badge label={String(items.length)} /></KanbanBoard.ColumnHeader>`.
function KanbanBoardColumnHeader({ children, className, ...props }: HTMLAttributes<HTMLDivElement>) {
    return (
        <div className={cn("flex items-center gap-2 px-1 pb-2 label-xs text-quaternary", className)} {...props}>
            {children}
        </div>
    );
}

function KanbanBoardColumnContent({ children, className, ...props }: HTMLAttributes<HTMLDivElement>) {
    const { meta: { setNodeRef } } = useColumnContext("KanbanBoard.ColumnContent");
    return (
        <div ref={setNodeRef} className={cn("flex min-h-16 flex-col gap-2", className)} {...props}>
            {children}
        </div>
    );
}

type ItemProps = {
    id: string;
    data?: Record<string, unknown>;
    disabled?: boolean;
    /** Keyboard-accessible record content with an alternative to the drag action. */
    children: ReactNode;
};

function KanbanBoardItem({ id, data, disabled = false, children }: ItemProps) {
    const column = useContext(ColumnContext);
    const { state: { movedId } } = useContext(BoardContext);
    const { listeners, setNodeRef, transform, isDragging } = useDraggable({
        id,
        data: { ...data, columnId: column?.meta.id },
        disabled,
    });

    const style = {
        transform: isDragging ? undefined : CSS.Translate.toString(transform),
    };

    // Nested `InteractiveSurface.Card` triggers (the item content's click/drag
    // surface) render as a flat row — not another bordered card — inside the
    // `ListSurfaceContext`, so this wrapper is the only card chrome.
    // Only mouse and touch sensors are registered. The child owns keyboard activation
    // and actions; the wrapper must not advertise an inert second button.
    return (
        <div ref={setNodeRef} style={style} {...(disabled ? {} : listeners)}>
            <ListSurfaceContext.Provider value={true}>
                <div className={cn("overflow-hidden rounded-lg", id === movedId && "animate-pop-in", isDragging ? "border-2 border-dashed border-secondary" : "border border-secondary bg-primary shadow-xs")}>
                    <div className={isDragging ? "invisible" : ""}>{children}</div>
                </div>
            </ListSurfaceContext.Provider>
        </div>
    );
}

function KanbanBoardOverlay({ children }: { children: ReactNode }) {
    const { state: { movedId } } = useContext(BoardContext);
    // The default drop animation scrolls to where the card came from, so only a card that stays put uses it.
    return (
        <DragOverlay dropAnimation={movedId ? null : undefined}>
            {children ? (
                <ListSurfaceContext.Provider value={true}>
                    <div className="overflow-hidden rounded-lg border border-secondary bg-primary shadow-xs opacity-90 rotate-2 scale-105">{children}</div>
                </ListSurfaceContext.Provider>
            ) : null}
        </DragOverlay>
    );
}

export const KanbanBoard = Object.assign(KanbanBoardRoot, {
    Columns: KanbanBoardColumns,
    Column: KanbanBoardColumn,
    ColumnHeader: KanbanBoardColumnHeader,
    ColumnContent: KanbanBoardColumnContent,
    Item: KanbanBoardItem,
    Overlay: KanbanBoardOverlay,
});
