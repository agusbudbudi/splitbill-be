import { createContext, useContext } from "react";
import {
  DndContext,
  KeyboardSensor,
  PointerSensor,
  TouchSensor,
  closestCenter,
  useSensor,
  useSensors,
} from "@dnd-kit/core";
import {
  SortableContext,
  sortableKeyboardCoordinates,
  useSortable,
  verticalListSortingStrategy,
} from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { GripVertical } from "lucide-react";
import { Tbody, Tr } from "./ui";
import { cn } from "../lib/utils";

/**
 * Drag-and-drop rows for the admin <Table>. Usage:
 *
 *   <SortableTbody ids={rows.map(r => r._id)} onReorder={reorder} disabled={!canDrag}>
 *     {rows.map(r => (
 *       <SortableTr key={r._id} id={r._id}>
 *         <Td><DragHandle /></Td> ...
 *       </SortableTr>
 *     ))}
 *   </SortableTbody>
 *
 * onReorder(activeId, overId) fires once on drop, only when the row moved.
 */

const RowContext = createContext(null);
const DisabledContext = createContext(false);

// Rows only move up and down.
const lockToVerticalAxis = ({ transform }) => ({ ...transform, x: 0 });

export function SortableTbody({ ids, onReorder, disabled = false, className, children }) {
  const sensors = useSensors(
    // A small distance keeps a plain click on the handle from starting a drag.
    useSensor(PointerSensor, { activationConstraint: { distance: 4 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 150, tolerance: 5 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates })
  );

  const handleDragEnd = ({ active, over }) => {
    if (!over || active.id === over.id) return;
    onReorder(active.id, over.id);
  };

  return (
    <DndContext
      sensors={sensors}
      collisionDetection={closestCenter}
      modifiers={[lockToVerticalAxis]}
      onDragEnd={handleDragEnd}
    >
      <SortableContext items={ids} strategy={verticalListSortingStrategy} disabled={disabled}>
        <DisabledContext.Provider value={disabled}>
          <Tbody className={className}>{children}</Tbody>
        </DisabledContext.Provider>
      </SortableContext>
    </DndContext>
  );
}

export function SortableTr({ id, className, children, ...props }) {
  const sortable = useSortable({ id });
  const { setNodeRef, transform, transition, isDragging } = sortable;

  return (
    <RowContext.Provider value={sortable}>
      <Tr
        ref={setNodeRef}
        style={{
          transform: CSS.Translate.toString(transform),
          transition,
          position: "relative",
          zIndex: isDragging ? 10 : undefined,
        }}
        className={cn(isDragging && "bg-white shadow-lg ring-1 ring-primary/30 opacity-100", className)}
        {...props}
      >
        {children}
      </Tr>
    </RowContext.Provider>
  );
}

export function DragHandle({ disabledHint = "Urutkan berdasarkan \"Urutan tampil\" untuk drag" }) {
  const { attributes, listeners, setActivatorNodeRef } = useContext(RowContext);
  const isDisabled = useContext(DisabledContext);

  return (
    <button
      type="button"
      ref={setActivatorNodeRef}
      {...attributes}
      {...(isDisabled ? {} : listeners)}
      // The row itself navigates on click; the handle must not.
      onClick={(e) => e.stopPropagation()}
      disabled={isDisabled}
      aria-label="Geser untuk ubah urutan"
      title={isDisabled ? disabledHint : "Geser untuk ubah urutan"}
      className={cn(
        "flex items-center justify-center h-8 w-6 rounded-xs text-muted-foreground transition-colors touch-none",
        isDisabled
          ? "opacity-30 cursor-not-allowed"
          : "cursor-grab active:cursor-grabbing hover:text-foreground hover:bg-muted"
      )}
    >
      <GripVertical className="h-4 w-4" />
    </button>
  );
}
