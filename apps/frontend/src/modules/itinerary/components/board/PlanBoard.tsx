/**
 * A board to drag places about: what isn't on a day at the side, one column per day. Drag a place
 * onto a day, reorder a day, move a stop to another day, or drop it back at the side. It shows the
 * move straight away and holds it until `onMove` settles.
 */
import {
  closestCorners,
  type CollisionDetection,
  DndContext,
  type DragEndEvent,
  type DragOverEvent,
  DragOverlay,
  type DragStartEvent,
  KeyboardSensor,
  PointerSensor,
  pointerWithin,
  TouchSensor,
  useDroppable,
  useSensor,
  useSensors,
} from "@dnd-kit/core";
import { arrayMove, SortableContext, sortableKeyboardCoordinates, useSortable, verticalListSortingStrategy } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { Box, Flex, Spinner, Text } from "@chakra-ui/react";
import { type ReactNode, useEffect, useMemo, useRef, useState } from "react";
import { TIcon } from "@/components/ui/icons";
import { Card, DayDisc, Disc, SearchBox, Sub, Tag, Title } from "@/components/ui/kit";
import { placeLook } from "@/modules/places/utils/place-look";
import { dragWords } from "@/utils/drag-words";
import { clockOf } from "@/utils/words";

export type BoardItemKind = "stop" | "meal" | "place";

export interface BoardItem {
  /** Unique across the whole board (prefix it, e.g. `stop:…`, `place:…`). */
  id: string;
  kind: BoardItemKind;
  title: string;
  /** "10:53", on stops that have a time. */
  time?: string;
  /** Second line: "Fort, 2 h 30 min". */
  subtitle?: string;
  category?: string;
  /** Its town: columns of other towns dim while it is dragged. */
  city?: string;
  locked?: boolean;
  /** A small word at the right: "Didn’t fit". */
  tag?: string;
  draggable: boolean;
}

export interface BoardColumn {
  key: string;
  dayNumber: number;
  /** "Mon 5 Oct" */
  dateLabel: string;
  city?: string;
  /** "4 stops, yours" */
  summary?: string;
  items: BoardItem[];
  /** Travel days etc. can't take places. */
  droppable: boolean;
  /** Fixed marker above the items (e.g. "Travel to Udaipur"). */
  marker?: string;
}

export interface BoardTray {
  title: string;
  hint?: string;
  items: BoardItem[];
  /** Dropping a scheduled stop here unschedules it. */
  acceptsDrop: boolean;
  emptyText?: string;
}

export interface BoardMove {
  itemId: string;
  /** "tray" or a column key. */
  from: string;
  to: string;
  /** Position in the target column (among its items). */
  index: number;
  /** The target column's item ids in their new order. */
  order: string[];
}

interface PlanBoardProps {
  tray: BoardTray;
  columns: BoardColumn[];
  onMove: (move: BoardMove) => void | Promise<unknown>;
  readOnly?: boolean;
  /** Shown above the columns (e.g. help text). */
  header?: ReactNode;
}

const TRAY = "tray";
const colId = (key: string) => `col:${key}`;

// ---------------------------------------------------------------------------------------------
// Cards

function ItemCard({ item, dragging, overlay }: { item: BoardItem; dragging?: boolean; overlay?: boolean }) {
  const isMeal = item.kind === "meal";
  return (
    <Flex
      align="center"
      gap="9px"
      p="8px"
      minH="52px"
      minW={0}
      borderRadius="14px"
      borderWidth="1px"
      borderColor={overlay ? "ac" : "ln"}
      bg={isMeal ? "transparent" : "sf"}
      boxShadow={overlay ? "ds2" : undefined}
      opacity={dragging ? 0.35 : 1}
      cursor={item.draggable ? (overlay ? "grabbing" : "grab") : "default"}
    >
      <Disc icon={isMeal ? "eat" : placeLook({ category: item.category, name: item.title }).icon} size={32} />
      <Box flex={1} minW={0}>
        <Flex align="center" gap="5px" minW={0}>
          <Text fontSize="13.5px" lineHeight={1.3} fontWeight={isMeal ? 600 : 700} noOfLines={2}>
            {item.title}
          </Text>
          {item.locked && <TIcon name="lock" size={14} color="ac" role="img" aria-label="Kept where it is" />}
        </Flex>
        {(item.time || item.subtitle) && (
          <Sub fontSize="12px" noOfLines={1} className="num">
            {[clockOf(item.time), item.subtitle].filter(Boolean).join(", ")}
          </Sub>
        )}
        {item.tag && (
          <Tag tone="soft" mt="4px" minH="20px">
            {item.tag}
          </Tag>
        )}
      </Box>
      {item.draggable && <TIcon name="grip" size={18} color="tx3" />}
    </Flex>
  );
}

function SortableCard({ item, disabled }: { item: BoardItem; disabled: boolean }) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id: item.id, disabled: disabled || !item.draggable });
  return (
    <Box
      ref={setNodeRef}
      style={{ transform: CSS.Transform.toString(transform), transition }}
      {...attributes}
      {...listeners}
      aria-roledescription={item.draggable ? "Draggable place" : undefined}
      aria-label={item.draggable ? `${item.title}. Press space to pick it up` : item.title}
      borderRadius="14px"
      sx={{ touchAction: item.draggable ? "manipulation" : undefined }}
      _focusVisible={{ outline: "3px solid var(--p)", outlineOffset: "2px" }}
    >
      <ItemCard item={item} dragging={isDragging} />
    </Box>
  );
}

function DropArea({ id, children, enabled, highlight, ...rest }: { id: string; children: ReactNode; enabled: boolean; highlight: boolean } & Record<string, unknown>) {
  const { setNodeRef, isOver } = useDroppable({ id, disabled: !enabled });
  return (
    <Flex
      ref={setNodeRef}
      direction="column"
      gap="7px"
      p="8px"
      minH="96px"
      borderRadius="16px"
      bg={isOver && enabled ? "acSoft" : highlight ? "sunk" : "transparent"}
      outline={isOver && enabled ? "2px dashed" : undefined}
      outlineColor="ac"
      transition="background .12s"
      {...rest}
    >
      {children}
    </Flex>
  );
}

// ---------------------------------------------------------------------------------------------
// Board

export function PlanBoard({ tray, columns, onMove, readOnly, header }: PlanBoardProps) {
  const [override, setOverride] = useState<Record<string, string[]> | null>(null);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [origin, setOrigin] = useState<{ container: string; index: number } | null>(null);
  const [saving, setSaving] = useState(false);
  const [query, setQuery] = useState("");

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 220, tolerance: 6 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );

  const itemsById = useMemo(() => {
    const map = new Map<string, BoardItem>();
    for (const i of tray.items) map.set(i.id, i);
    for (const c of columns) for (const i of c.items) map.set(i.id, i);
    return map;
  }, [tray.items, columns]);

  const base = useMemo(() => {
    const out: Record<string, string[]> = { [TRAY]: tray.items.map((i) => i.id) };
    for (const c of columns) out[colId(c.key)] = c.items.map((i) => i.id);
    return out;
  }, [tray.items, columns]);

  const containers = override ?? base;
  const droppable = (container: string) =>
    container === TRAY ? tray.acceptsDrop || origin?.container === TRAY : (columns.find((c) => colId(c.key) === container)?.droppable ?? false);

  const findContainer = (id: string) => (id in containers ? id : Object.keys(containers).find((k) => containers[k].includes(id)));

  // A place that changes day changes the height of both columns. Measured at once, it can land back
  // on the first day, and round again without end: so each change of day settles for a frame.
  const settling = useRef(false);
  useEffect(() => {
    const frame = requestAnimationFrame(() => {
      settling.current = false;
    });
    return () => cancelAnimationFrame(frame);
  }, [override]);

  /** The day under the pointer, then the nearest place in it. Without a pointer, the nearest of all. */
  const collide: CollisionDetection = (args) => {
    if (settling.current) return [{ id: args.active.id }];
    const box = args.pointerCoordinates ? pointerWithin(args).map((hit) => findContainer(String(hit.id))).find(Boolean) : undefined;
    if (!box) return closestCorners(args);
    const inside = closestCorners({ ...args, droppableContainers: args.droppableContainers.filter((d) => findContainer(String(d.id)) === box) });
    return inside.length ? inside : [{ id: box }];
  };

  const active = activeId ? itemsById.get(activeId) : undefined;

  const onDragStart = ({ active: a }: DragStartEvent) => {
    const id = String(a.id);
    const container = findContainer(id);
    if (!container) return;
    setActiveId(id);
    setOrigin({ container, index: containers[container].indexOf(id) });
    setOverride(containers);
  };

  const onDragOver = ({ active: a, over }: DragOverEvent) => {
    if (!over) return;
    const id = String(a.id);
    const overId = String(over.id);
    const from = findContainer(id);
    const to = findContainer(overId);
    if (!from || !to || from === to || !droppable(to)) return;
    settling.current = true;
    setOverride((prev) => {
      const cur = prev ?? containers;
      const toItems = cur[to];
      let at = toItems.length;
      if (overId !== to) {
        const overIndex = toItems.indexOf(overId);
        const translated = a.rect.current.translated;
        const below = translated ? translated.top > over.rect.top + over.rect.height / 2 : false;
        at = overIndex >= 0 ? overIndex + (below ? 1 : 0) : toItems.length;
      }
      return { ...cur, [from]: cur[from].filter((x) => x !== id), [to]: [...toItems.slice(0, at), id, ...toItems.slice(at)] };
    });
  };

  const reset = () => {
    setActiveId(null);
    setOrigin(null);
    setOverride(null);
  };

  const onDragEnd = async ({ active: a, over }: DragEndEvent) => {
    const id = String(a.id);
    const start = origin;
    setActiveId(null);
    if (!over || !start || !override) return reset();
    let current = override;
    const container = findContainer(id);
    const overContainer = findContainer(String(over.id));
    if (!container) return reset();
    if (overContainer === container && String(over.id) !== container) {
      const oldIndex = current[container].indexOf(id);
      const newIndex = current[container].indexOf(String(over.id));
      if (oldIndex !== newIndex && newIndex >= 0) current = { ...current, [container]: arrayMove(current[container], oldIndex, newIndex) };
    }
    const index = current[container].indexOf(id);
    // Back where it started, or shuffled inside the tray: nothing to do.
    if ((container === start.container && index === start.index) || (container === TRAY && start.container === TRAY)) return reset();
    setOverride(current);
    setSaving(true);
    try {
      await onMove({
        itemId: id,
        from: start.container === TRAY ? TRAY : start.container.slice(4),
        to: container === TRAY ? TRAY : container.slice(4),
        index,
        order: current[container],
      });
    } finally {
      setSaving(false);
      reset();
    }
  };

  const nameOf = (id: string) => {
    if (id === TRAY) return tray.title;
    const col = columns.find((c) => colId(c.key) === id);
    return col ? `day ${col.dayNumber}` : itemsById.get(id)?.title;
  };

  const trayIds = containers[TRAY].filter((id) => {
    if (!query.trim()) return true;
    const item = itemsById.get(id);
    return item ? `${item.title} ${item.city ?? ""} ${item.category ?? ""}`.toLowerCase().includes(query.trim().toLowerCase()) : true;
  });

  return (
    <DndContext accessibility={dragWords(nameOf)} sensors={sensors} collisionDetection={collide} onDragStart={onDragStart} onDragOver={onDragOver} onDragEnd={onDragEnd} onDragCancel={reset}>
      {(header || saving) && (
        <Flex mb="12px" gap="10px" align="center" minH="20px">
          <Box flex={1}>{header}</Box>
          {saving && (
            <Flex role="status" align="center" gap="7px" fontSize="13px" fontWeight={600} color="tx2" flexShrink={0}>
              <Spinner size="xs" />
              Saving
            </Flex>
          )}
        </Flex>
      )}
      <Flex direction={{ base: "column", lg: "row" }} gap="14px" align="stretch" minW={0}>
        <Card
          as="section"
          aria-label={tray.title}
          display="flex"
          flexDirection="column"
          w={{ base: "full", lg: "290px" }}
          flexShrink={0}
          maxH={{ base: "340px", lg: "calc(100vh - 180px)" }}
          position={{ lg: "sticky" }}
          top={{ lg: "84px" }}
          alignSelf="flex-start"
        >
          <Box px="14px" pt="14px" pb="6px">
            <Flex align="center" justify="space-between" gap="10px">
              <Title as="h3" size={17}>
                {tray.title}
              </Title>
              <Tag>{containers[TRAY].length}</Tag>
            </Flex>
            {tray.hint && <Sub mt="3px">{tray.hint}</Sub>}
            {tray.items.length > 6 && <SearchBox mt="10px" value={query} onChange={setQuery} label="Find a place" />}
          </Box>
          <Box overflowY="auto" flex={1} minH={0}>
            <SortableContext id={TRAY} items={trayIds} strategy={verticalListSortingStrategy}>
              <DropArea id={TRAY} enabled={tray.acceptsDrop} highlight={Boolean(active) && active?.kind === "stop" && tray.acceptsDrop}>
                {trayIds.length === 0 ? (
                  <Sub textAlign="center" py="20px" px="10px">
                    {active?.kind === "stop" && tray.acceptsDrop ? "Drop it here to take it off its day" : query.trim() ? "Nothing by that name." : (tray.emptyText ?? "Everything is on a day.")}
                  </Sub>
                ) : (
                  trayIds.map((id) => {
                    const item = itemsById.get(id);
                    return item ? <SortableCard key={id} item={item} disabled={Boolean(readOnly)} /> : null;
                  })
                )}
              </DropArea>
            </SortableContext>
          </Box>
        </Card>

        <Flex flex={1} minW={0} gap="12px" overflowX="auto" pb="12px" align="flex-start" sx={{ scrollSnapType: { base: "x mandatory", lg: "none" } }}>
          {columns.map((col) => {
            const ids = containers[colId(col.key)] ?? [];
            const dim = Boolean(active?.city && col.city && active.city !== col.city);
            return (
              <Card
                key={col.key}
                as="section"
                aria-label={`Day ${col.dayNumber}, ${col.dateLabel}`}
                w={{ base: "82vw", sm: "270px" }}
                flexShrink={0}
                opacity={active && (!col.droppable || dim) ? 0.55 : 1}
                transition="opacity .15s"
                sx={{ scrollSnapAlign: "start" }}
              >
                <Flex align="center" gap="10px" px="12px" pt="12px" pb="4px">
                  <DayDisc day={col.dayNumber} size={32} />
                  <Box minW={0} flex={1}>
                    <Text fontWeight={800} fontSize="14.5px" lineHeight={1.3} noOfLines={1}>
                      {col.dateLabel}
                    </Text>
                    <Sub fontSize="12px" noOfLines={1}>
                      {[col.city, col.summary].filter(Boolean).join(", ")}
                    </Sub>
                  </Box>
                </Flex>
                {col.marker && (
                  <Flex mx="12px" mt="4px" align="center" gap="6px" color="tx2">
                    <TIcon name="cab" size={15} />
                    <Sub fontSize="12px" noOfLines={1}>
                      {col.marker}
                    </Sub>
                  </Flex>
                )}
                <SortableContext id={colId(col.key)} items={ids} strategy={verticalListSortingStrategy}>
                  <DropArea id={colId(col.key)} enabled={col.droppable && !readOnly} highlight={false}>
                    {ids.length === 0 && (
                      <Flex align="center" justify="center" minH="72px" px="12px" borderRadius="14px" bg="sf2" textAlign="center">
                        <Sub>{col.droppable ? "Drop a place here" : "Travel day"}</Sub>
                      </Flex>
                    )}
                    {ids.map((id) => {
                      const item = itemsById.get(id);
                      return item ? <SortableCard key={id} item={item} disabled={Boolean(readOnly)} /> : null;
                    })}
                  </DropArea>
                </SortableContext>
              </Card>
            );
          })}
        </Flex>
      </Flex>
      <DragOverlay dropAnimation={null}>{active ? <ItemCard item={active} overlay /> : null}</DragOverlay>
    </DndContext>
  );
}
