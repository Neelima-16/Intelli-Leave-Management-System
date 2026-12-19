import React, { useEffect, useRef, useState } from 'react';
import { ArrowDown, ArrowUp, GripVertical, ListChecks } from 'lucide-react';
import { Link } from 'react-router-dom';

/**
 * Drag Lift Panel: users can grab any card by its drag handle; the card lifts cleanly
 * with expanded elevation shadow while sibling cards smoothly part around the drop slot.
 */
function resolveOrderedItems(storageKey, initialItems) {
  try {
    const saved = sessionStorage.getItem(storageKey);
    if (saved) {
      const ids = JSON.parse(saved);
      if (Array.isArray(ids) && ids.length > 0) {
        const map = new Map(initialItems.map((it) => [it.id, it]));
        const ordered = ids.map((id) => map.get(id)).filter(Boolean);
        const missing = initialItems.filter((it) => !ids.includes(it.id));
        if (ordered.length > 0) return [...ordered, ...missing];
      }
    }
  } catch {
    // Ignore storage read errors
  }
  return initialItems;
}

export function DragReorderPanel({
  storageKey,
  title = 'Session Worklist Priorities',
  subtitle = 'Drag any item (or use arrows) to prioritize your workflow',
  initialItems = [],
}) {
  const [items, setItems] = useState(() => resolveOrderedItems(storageKey, initialItems));

  const [dragState, setDragState] = useState(null);
  const [announcement, setAnnouncement] = useState('');
  const listRef = useRef(null);
  const itemRefs = useRef([]);
  const prevStorageKeyRef = useRef(storageKey);

  // Refresh live labels/counts when initialItems or storageKey updates without losing reorder state
  useEffect(() => {
    if (prevStorageKeyRef.current !== storageKey) {
      prevStorageKeyRef.current = storageKey;
      setItems(resolveOrderedItems(storageKey, initialItems));
      return;
    }

    setItems((prev) => {
      const map = new Map(initialItems.map((it) => [it.id, it]));
      const ordered = prev.map((it) => map.get(it.id)).filter(Boolean);
      const prevIds = new Set(prev.map((it) => it.id));
      const missing = initialItems.filter((it) => !prevIds.has(it.id));
      const next = [...ordered, ...missing];

      const isSame =
        next.length === prev.length &&
        next.every(
          (n, i) =>
            n.id === prev[i].id &&
            n.title === prev[i].title &&
            n.meta === prev[i].meta &&
            n.to === prev[i].to
        );
      return isSame ? prev : next;
    });
  }, [initialItems, storageKey]);

  useEffect(() => {
    try {
      sessionStorage.setItem(storageKey, JSON.stringify(items.map((i) => i.id)));
    } catch {
      // Ignore storage write errors
    }
  }, [items, storageKey]);

  const moveItemTo = (fromIdx, toIdx) => {
    if (fromIdx === toIdx || toIdx < 0 || toIdx >= items.length) return;
    setItems((prev) => {
      const next = [...prev];
      const [moved] = next.splice(fromIdx, 1);
      next.splice(toIdx, 0, moved);
      setAnnouncement(`Moved "${moved.title}" to priority position ${toIdx + 1} of ${next.length}.`);
      return next;
    });
  };

  const handlePointerDown = (index, event) => {
    if (event.button !== 0) return;
    event.preventDefault();
    const handleEl = event.currentTarget;
    handleEl.setPointerCapture?.(event.pointerId);

    const rects = itemRefs.current.map((el) => el?.getBoundingClientRect() || { top: 0, height: 64 });
    const dragHeight = rects[index]?.height || 64;
    const gap = 10;

    setDragState({
      pointerId: event.pointerId,
      dragIndex: index,
      targetIndex: index,
      startY: event.clientY,
      deltaY: 0,
      stepHeight: dragHeight + gap,
      rects,
    });
  };

  const handlePointerMove = (event) => {
    if (!dragState || event.pointerId !== dragState.pointerId) return;
    const deltaY = event.clientY - dragState.startY;
    const draggedCenterY =
      (dragState.rects[dragState.dragIndex]?.top || 0) +
      (dragState.rects[dragState.dragIndex]?.height || 64) / 2 +
      deltaY;

    let nextTarget = dragState.dragIndex;
    const midpoints = dragState.rects.map((r) => r.top + r.height / 2);

    // Count how many siblings sit above/below the lifted card's current midpoint
    nextTarget = midpoints.filter((mid, idx) =>
      idx === dragState.dragIndex ? false : mid < draggedCenterY
    ).length;

    setDragState((prev) => (prev ? { ...prev, deltaY, targetIndex: nextTarget } : null));
  };

  const commitOrCancelDrag = (event, cancel = false) => {
    if (!dragState || (event && event.pointerId !== dragState.pointerId)) return;
    const { dragIndex, targetIndex } = dragState;
    setDragState(null);
    if (!cancel && dragIndex !== targetIndex) {
      moveItemTo(dragIndex, targetIndex);
    }
  };

  useEffect(() => {
    if (!dragState) return undefined;
    const onKeyDown = (e) => {
      if (e.key === 'Escape') {
        setDragState(null);
        setAnnouncement('Drag reorder cancelled.');
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [dragState]);

  return (
    <section
      className={`dash-panel ${dragState ? 'ui-drag-root--active' : ''}`}
      aria-labelledby="drag-priority-heading"
    >
      <div className="dash-panel__header dash-panel__header--light">
        <h2 id="drag-priority-heading" className="dash-panel__title">
          <ListChecks size={16} aria-hidden="true" />
          {title}
        </h2>
        <span className="dash-panel__sub">{subtitle}</span>
      </div>

      <div className="dash-panel__body">
        <p className="sr-only" aria-live="polite">
          {announcement}
        </p>

        <div
          ref={listRef}
          className="ui-drag-list"
          role="list"
          aria-label={title}
          onPointerMove={handlePointerMove}
          onPointerUp={(e) => commitOrCancelDrag(e, false)}
          onPointerCancel={(e) => commitOrCancelDrag(e, true)}
        >
          {items.map((item, idx) => {
            const isLifted = dragState?.dragIndex === idx;
            let siblingShiftY = 0;

            if (dragState && !isLifted) {
              const { dragIndex, targetIndex, stepHeight } = dragState;
              if (dragIndex < targetIndex && idx > dragIndex && idx <= targetIndex) {
                siblingShiftY = -stepHeight;
              } else if (dragIndex > targetIndex && idx >= targetIndex && idx < dragIndex) {
                siblingShiftY = stepHeight;
              }
            }

            return (
              <div
                key={item.id}
                ref={(el) => {
                  itemRefs.current[idx] = el;
                }}
                role="listitem"
                className={`ui-drag-card ${isLifted ? 'ui-drag-card--lifted' : ''} ${
                  dragState && !isLifted ? 'ui-drag-card--parting' : ''
                }`}
                style={{
                  transform: isLifted
                    ? `translate3d(0, ${dragState.deltaY}px, 0) scale(1.015)`
                    : siblingShiftY !== 0
                    ? `translate3d(0, ${siblingShiftY}px, 0)`
                    : undefined,
                  zIndex: isLifted ? 30 : 1,
                }}
              >
                <button
                  type="button"
                  className="ui-drag-card__handle"
                  aria-label={`Drag handle for ${item.title}`}
                  onPointerDown={(e) => handlePointerDown(idx, e)}
                  title="Drag to reorder"
                >
                  <GripVertical size={16} aria-hidden="true" />
                </button>

                <span className="ui-drag-card__rank">#{idx + 1}</span>

                <div className="ui-drag-card__body">
                  <div className="ui-drag-card__title">{item.title}</div>
                  {item.meta && <div className="ui-drag-card__meta">{item.meta}</div>}
                </div>

                <div className="ui-drag-card__actions">
                  {item.to && (
                    <Link to={item.to} className="dash-action-btn dash-action-btn--outline dash-action-btn--sm">
                      Open
                    </Link>
                  )}
                  <div className="ui-drag-card__kbd">
                    <button
                      type="button"
                      className="ui-drag-card__arrow"
                      disabled={idx === 0}
                      onClick={() => moveItemTo(idx, idx - 1)}
                      aria-label={`Move ${item.title} up`}
                    >
                      <ArrowUp size={13} aria-hidden="true" />
                    </button>
                    <button
                      type="button"
                      className="ui-drag-card__arrow"
                      disabled={idx === items.length - 1}
                      onClick={() => moveItemTo(idx, idx + 1)}
                      aria-label={`Move ${item.title} down`}
                    >
                      <ArrowDown size={13} aria-hidden="true" />
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}
