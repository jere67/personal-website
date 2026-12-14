'use client';
// The editor's form controls, drawn from the field map (lib/editor/spec.ts). Each control reads its value at a path
// of the draft and writes a new value only when the owner changes it (lib/editor/values.ts), so a document passes
// through the forms unchanged. Lists add, remove (with undo) and reorder their items; a project can move to
// another category.
import { createContext, memo, useContext, useId, useState, useSyncExternalStore } from 'react';
import { getIn, insertAt, moveItem, parsePath, pathText, removeAt, type Path } from '@/lib/editor/doc';
import { fieldPath, type Field, type ItemSpec } from '@/lib/editor/spec';
import { inputOf, tagsOf, valueOf } from '@/lib/editor/values';
import { ProblemsContext, useActions, useProblems } from './context';
import { Add, Down, Problem, Remove, Up } from './icons';
import { describedBy, FieldFrame, idOf } from './frame';
import { Img } from '@/components/site/Img';
import { ImageControl, imagePreviewOf } from './ImageControl';
import { SkillIconControl } from './SkillIconControl';

function TextControl({ field, path, value }: { field: Extract<Field, { kind: 'text' | 'link' }>; path: string; value: unknown }) {
  const actions = useActions();
  const { readOnly } = useContext(ProblemsContext);
  const problems = useProblems(path);
  const nullable = !!field.nullable;
  const at = parsePath(path);
  const common = {
    id: idOf(path),
    value: inputOf(value),
    readOnly,
    placeholder: field.placeholder ?? (nullable ? 'None' : undefined),
    'aria-invalid': problems.length > 0 || undefined,
    'aria-describedby': describedBy(path, field.hint, problems),
    onFocus: () => actions.focus(at),
    onBlur: () => actions.touch(at),
    onChange: (event: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => actions.set(at, valueOf(event.target.value, value, nullable)),
    spellCheck: field.kind === 'text',
  };
  const lines = field.kind === 'text' ? field.lines ?? 1 : 1;
  return (
    <FieldFrame path={path} label={field.label} hint={field.hint} problems={problems} wide={lines > 1}>
      {lines > 1 ? (
        <textarea {...common} rows={lines} />
      ) : (
        <input
          {...common}
          type={field.kind === 'link' ? 'url' : field.kind === 'text' && field.type === 'email' ? 'email' : 'text'}
          inputMode={field.kind === 'link' ? 'url' : undefined}
          autoComplete="off"
        />
      )}
    </FieldFrame>
  );
}

function BoolControl({ field, path, value }: { field: Extract<Field, { kind: 'bool' }>; path: string; value: unknown }) {
  const actions = useActions();
  const { readOnly } = useContext(ProblemsContext);
  const at = parsePath(path);
  const id = idOf(path);
  return (
    <div className="ed-field ed-check" data-path={path}>
      <input
        id={id}
        type="checkbox"
        checked={value === true}
        disabled={readOnly}
        aria-describedby={field.hint ? `${id}-hint` : undefined}
        onFocus={() => actions.focus(at)}
        onChange={(event) => actions.set(at, event.target.checked)}
      />
      <label className="ed-label" htmlFor={id}>{field.label}</label>
      {field.hint && <p className="ed-hint" id={`${id}-hint`}>{field.hint}</p>}
    </div>
  );
}

// The time zones this browser knows, for the time zone field's suggestions. Read once, on the client only (the
// server's list may differ, so it is not rendered there).
let zones: string[] | null = null;
const readZones = () => (zones ??= typeof Intl.supportedValuesOf === 'function' ? Intl.supportedValuesOf('timeZone') : []);
const noZones: string[] = [];
const neverChanges = () => () => {};

function TimeZoneControl({ field, path, value }: { field: Extract<Field, { kind: 'timeZone' }>; path: string; value: unknown }) {
  const actions = useActions();
  const { readOnly } = useContext(ProblemsContext);
  const problems = useProblems(path);
  const list = useSyncExternalStore(neverChanges, readZones, () => noZones);
  const at = parsePath(path);
  const listId = `${idOf(path)}-zones`;
  return (
    <FieldFrame path={path} label={field.label} hint={field.hint} problems={problems}>
      <input
        id={idOf(path)}
        type="text"
        list={listId}
        value={inputOf(value)}
        readOnly={readOnly}
        autoComplete="off"
        spellCheck={false}
        aria-invalid={problems.length > 0 || undefined}
        aria-describedby={describedBy(path, field.hint, problems)}
        onFocus={() => actions.focus(at)}
        onBlur={() => actions.touch(at)}
        onChange={(event) => actions.set(at, valueOf(event.target.value, value, false))}
      />
      <datalist id={listId}>
        {list.map((zone) => <option key={zone} value={zone} />)}
      </datalist>
    </FieldFrame>
  );
}

function TagsControl({ field, path, value }: { field: Extract<Field, { kind: 'tags' }>; path: string; value: unknown }) {
  const actions = useActions();
  const { readOnly } = useContext(ProblemsContext);
  const problems = useProblems(path, true);
  const [typed, setTyped] = useState('');
  const tags = Array.isArray(value) ? (value as string[]) : [];
  const at = parsePath(path);
  const id = idOf(path);

  function add(text: string) {
    const added = tagsOf(text);
    if (added.length) actions.list(at, (list) => list.push(...added));
    setTyped('');
  }

  return (
    <FieldFrame path={path} label={field.label} hint={field.hint} problems={problems} wide>
      <div className="ed-tags">
        {tags.length > 0 && (
          <ul className="ed-tag-list" aria-label={field.label}>
            {tags.map((tag, i) => (
              <li key={`${i}:${tag}`} className="ed-tag">
                <span>{tag}</span>
                {!readOnly && i > 0 && (
                  <button type="button" className="ed-tag-btn" onFocus={() => actions.focus(at)} onClick={() => actions.list(at, (list) => moveItem(list, i, i - 1))}>
                    <Up /><span className="sr">Move {tag} earlier</span>
                  </button>
                )}
                {!readOnly && (
                  <button type="button" className="ed-tag-btn" onFocus={() => actions.focus(at)} onClick={() => actions.list(at, (list) => removeAt(list, i))}>
                    <Remove /><span className="sr">Remove {tag}</span>
                  </button>
                )}
              </li>
            ))}
          </ul>
        )}
        {!readOnly && (
          <input
            id={id}
            className="ed-tag-input"
            type="text"
            value={typed}
            placeholder={`Add a ${field.noun}, then press Enter`}
            autoComplete="off"
            aria-describedby={describedBy(path, field.hint, problems)}
            onFocus={() => actions.focus(at)}
            onChange={(event) => {
              const text = event.target.value;
              // Typing or pasting a comma adds what comes before it.
              if (text.includes(',')) add(text);
              else setTyped(text);
            }}
            onKeyDown={(event) => {
              if (event.key === 'Enter') {
                event.preventDefault();
                add(typed);
              } else if (event.key === 'Backspace' && !typed && tags.length) {
                actions.list(at, (list) => list.pop());
              }
            }}
            onBlur={() => typed.trim() && add(typed)}
          />
        )}
      </div>
    </FieldFrame>
  );
}

/**
 * For a field that takes its item out of its list (a project moving to another category): the list forgets the
 * item first, so that the items left keep their open state.
 */
const LeaveContext = createContext<(() => void) | null>(null);

/** A project's category: choosing another moves the project there (to the end of its list). */
function CategoryControl({ path }: { path: string }) {
  const actions = useActions();
  const leave = useContext(LeaveContext);
  const { categories, readOnly } = useContext(ProblemsContext);
  const at = parsePath(path); // projects.categories[k].items[i]
  const current = at[2] as number;
  const id = `${idOf(path)}-category`;
  return (
    <div className="ed-field" data-path={`${path}.category`}>
      <label className="ed-label" htmlFor={id}>Category</label>
      <select
        id={id}
        value={current}
        disabled={readOnly}
        aria-describedby={`${id}-hint`}
        onFocus={() => actions.focus(at)}
        onChange={(event) => {
          leave?.();
          actions.moveTo(at, ['projects', 'categories', Number(event.target.value), 'items']);
        }}
      >
        {categories.map((name, k) => <option key={k} value={k}>{name || `Category ${k + 1}`}</option>)}
      </select>
      <p className="ed-hint" id={`${id}-hint`}>Choosing another moves the project to the end of that category.</p>
    </div>
  );
}

function GroupControl({ field, path, value }: { field: Extract<Field, { kind: 'group' }>; path: string; value: unknown }) {
  return (
    <div className="ed-group">
      {field.label && <h4 className="ed-group-title">{field.label}</h4>}
      <Fields fields={field.fields} base={path} value={value} />
    </div>
  );
}

/**
 * Keys for a list's items that follow them as they move, so each keeps its open state and any upload in progress.
 * `edit` changes them alongside the list, with `take` handing out new keys.
 */
function useItemKeys(length: number) {
  const [state, setState] = useState(() => ({ keys: Array.from({ length }, (_, i) => i), next: length }));
  let keys = state.keys;
  let nextKey = state.next;
  // The list changed from outside (a draft restored, a version loaded): keep what keys there are, add or drop the rest.
  if (keys.length !== length) {
    keys = Array.from({ length }, (_, i) => state.keys[i] ?? state.next + i);
    nextKey = state.next + length;
    setState({ keys, next: nextKey });
  }
  const edit = (change: (keys: number[], take: () => number) => void) =>
    setState((current) => {
      let next = current.next;
      const copy = current.keys.slice();
      change(copy, () => next++);
      return { keys: copy, next };
    });
  return { keys, nextKey, edit };
}

function ListControl({ field, path, value }: { field: Extract<Field, { kind: 'list' }>; path: string; value: unknown }) {
  const actions = useActions();
  const { readOnly } = useContext(ProblemsContext);
  const problems = useProblems(path);
  const items = Array.isArray(value) ? value : [];
  const { keys, nextKey, edit } = useItemKeys(items.length);
  const [open, setOpen] = useState<Set<number>>(() => new Set());
  const [removed, setRemoved] = useState<{ item: unknown; index: number; key: number; title: string } | null>(null);
  const at = parsePath(path);
  const headingId = `${idOf(path)}-label`;
  const { item } = field;
  const min = field.min ?? 0;

  // A jump to a field inside one of the items opens it.
  const { reveal } = useContext(ProblemsContext);
  const [seenReveal, setSeenReveal] = useState(reveal);
  if (reveal !== seenReveal) {
    setSeenReveal(reveal);
    const inside = reveal?.path.startsWith(`${path}[`) ? Number(/^\[(\d+)\]/.exec(reveal.path.slice(path.length))?.[1]) : NaN;
    if (Number.isInteger(inside) && keys[inside] !== undefined) setOpen((set) => new Set(set).add(keys[inside]));
  }

  const toggle = (key: number) => setOpen((set) => {
    const copy = new Set(set);
    if (!copy.delete(key)) copy.add(key);
    return copy;
  });

  function add() {
    if (!item.create) return;
    const index = item.addAt === 'start' ? 0 : items.length;
    const created = item.create();
    actions.list(at, (list) => insertAt(list, index, created));
    // The key `take` hands out next, opened so the new item shows its fields.
    setOpen((set) => new Set(set).add(nextKey));
    edit((k, take) => void k.splice(index, 0, take()));
    setRemoved(null);
    // Once it is drawn, put the cursor in its first field.
    requestAnimationFrame(() => document.querySelector<HTMLElement>(`[data-item="${path}[${index}]"] :is(input, textarea, select)`)?.focus());
  }

  function remove(index: number) {
    const title = (item.title as (value: unknown, i: number) => string)(items[index], index);
    setRemoved({ item: items[index], index, key: keys[index], title });
    actions.list(at, (list) => removeAt(list, index));
    edit((k) => void k.splice(index, 1));
  }

  function undo() {
    if (!removed) return;
    const index = Math.min(removed.index, items.length);
    actions.list(at, (list) => insertAt(list, index, removed.item));
    edit((k) => void k.splice(index, 0, removed.key));
    setRemoved(null);
  }

  function move(from: number, to: number) {
    actions.list(at, (list) => moveItem(list, from, to));
    edit((k) => moveItem(k, from, to));
    // Keep the moved item's button under the keyboard.
    requestAnimationFrame(() => document.querySelector<HTMLElement>(`[data-item="${path}[${to}]"] .ed-move-${to > from ? 'down' : 'up'}:not(:disabled)`)?.focus());
  }

  // Items that arrive by upload only (photos) are added by the image control's own drop zone.
  const adder = item.create ? null : <AddByUpload field={field} path={path} at={at} onAdded={(count) => edit((k, take) => void k.push(...Array.from({ length: count }, take)))} />;

  return (
    <section className={item.plain ? 'ed-list plain' : 'ed-list'} aria-labelledby={headingId} data-path={path}>
      <div className="ed-list-head">
        <h4 className="ed-list-title" id={headingId}>
          {field.label}
          <span className="ed-count">{items.length}</span>
        </h4>
        {field.hint && <p className="ed-hint">{field.hint}</p>}
      </div>
      {problems.length > 0 && (
        <p className="ed-problem"><Problem /><span>{problems.join(' ')}</span></p>
      )}
      {items.length > 0 && (
        <ol className="ed-items">
          {items.map((value, i) => {
            const key = keys[i];
            const itemPath = `${path}[${i}]`;
            const title = (item.title as (value: unknown, i: number) => string)(value, i);
            return (
              <ListItem
                key={key}
                item={item}
                path={itemPath}
                value={value}
                title={title}
                open={item.plain || open.has(key)}
                first={i === 0}
                last={i === items.length - 1}
                index={i}
                canRemove={!readOnly && items.length > min}
                readOnly={readOnly}
                onToggle={() => toggle(key)}
                onMove={(to) => move(i, to)}
                onRemove={() => remove(i)}
                onLeave={() => edit((k) => void k.splice(i, 1))}
              />
            );
          })}
        </ol>
      )}
      {removed && (
        <p className="ed-undo" role="status">
          Removed {removed.title}.
          <button type="button" className="ed-link" onClick={undo}>Undo</button>
        </p>
      )}
      {!readOnly && (adder ?? (
        <button type="button" className="ed-btn ed-add" onClick={add}>
          <Add />Add {item.noun}
        </button>
      ))}
    </section>
  );
}

const ListItem = memo(function ListItem({
  item,
  path,
  value,
  title,
  open,
  first,
  last,
  index,
  canRemove,
  readOnly,
  onToggle,
  onMove,
  onRemove,
  onLeave,
}: {
  item: ItemSpec;
  path: string;
  value: unknown;
  title: string;
  open: boolean;
  first: boolean;
  last: boolean;
  index: number;
  canRemove: boolean;
  readOnly: boolean;
  onToggle: () => void;
  onMove: (to: number) => void;
  onRemove: () => void;
  onLeave: () => void;
}) {
  const bodyId = useId();
  // An item's fields are drawn the first time it opens, and kept after (an upload in it carries on when it closes).
  const [drawn, setDrawn] = useState(open);
  if (open && !drawn) setDrawn(true);
  const problems = useProblems(path, true);
  const image = imagePreviewOf(item, value);
  return (
    <li className="ed-item" data-item={path} data-open={open || undefined} data-invalid={problems.length > 0 || undefined}>
      <div className="ed-item-head">
        {item.plain ? (
          <span className="ed-item-title">{title}</span>
        ) : (
          <button type="button" className="ed-item-toggle" aria-expanded={open} aria-controls={bodyId} onClick={onToggle}>
            {image !== undefined && (image ? <Img className="ed-item-thumb" src={image} alt="" /> : <span className="ed-item-thumb empty" />)}
            <span className="ed-item-title">{title}</span>
            {problems.length > 0 && <span className="ed-item-flag"><Problem /><span className="sr">Has problems</span></span>}
          </button>
        )}
        {!readOnly && (
          <span className="ed-item-actions">
            <button type="button" className="ed-icon-btn ed-move-up" disabled={first} onClick={() => onMove(index - 1)}>
              <Up /><span className="sr">Move {title} up</span>
            </button>
            <button type="button" className="ed-icon-btn ed-move-down" disabled={last} onClick={() => onMove(index + 1)}>
              <Down /><span className="sr">Move {title} down</span>
            </button>
            <button
              type="button"
              className="ed-icon-btn danger"
              disabled={!canRemove}
              title={canRemove ? undefined : `The page needs at least one ${item.noun}.`}
              onClick={onRemove}
            >
              <Remove /><span className="sr">Remove {title}</span>
            </button>
          </span>
        )}
      </div>
      <div className="ed-item-body" id={bodyId} hidden={!open}>
        {drawn && (
          <LeaveContext value={onLeave}>
            <Fields fields={item.fields} base={path} value={value} />
          </LeaveContext>
        )}
      </div>
    </li>
  );
});

/** For lists whose items are images (the carousel's photos): add one or more by choosing or dropping files. */
function AddByUpload({ field, path, at, onAdded }: { field: Extract<Field, { kind: 'list' }>; path: string; at: Path; onAdded: (count: number) => void }) {
  const actions = useActions();
  const image = field.item.fields.find((f) => f.kind === 'image');
  if (!image || image.kind !== 'image') return null;
  return (
    <ImageControl
      path={`${path}.new`}
      label={`Add ${field.item.noun}s`}
      kind={image.image}
      shape={image.shape}
      value={null}
      multiple
      onFocus={() => actions.focus(at)}
      onChange={(values) => {
        actions.list(at, (list) => list.push(...values));
        onAdded(values.length);
      }}
    />
  );
}

/** One field of the map, drawn with its control. */
const FieldView = memo(function FieldView({ field, path, value }: { field: Field; path: string; value: unknown }) {
  switch (field.kind) {
    case 'text':
    case 'link':
      return <TextControl field={field} path={path} value={value} />;
    case 'bool':
      return <BoolControl field={field} path={path} value={value} />;
    case 'timeZone':
      return <TimeZoneControl field={field} path={path} value={value} />;
    case 'tags':
      return <TagsControl field={field} path={path} value={value} />;
    case 'group':
      return <GroupControl field={field} path={path} value={value} />;
    case 'list':
      return <ListControl field={field} path={path} value={value} />;
    case 'image':
      return <ImageField field={field} path={path} value={value} />;
    case 'skillIcon':
      return <SkillIconControl label={field.label} path={path} value={value} />;
    case 'category':
      return <CategoryControl path={path} />;
  }
});

function ImageField({ field, path, value }: { field: Extract<Field, { kind: 'image' }>; path: string; value: unknown }) {
  const actions = useActions();
  const at = parsePath(path);
  return (
    <ImageControl
      path={path}
      label={field.label}
      hint={field.hint}
      kind={field.image}
      shape={field.shape}
      value={value}
      onFocus={() => actions.focus(at)}
      onChange={([next]) => actions.set(at, next)}
    />
  );
}

/** The fields of an object at `base` (a path as text), each with its value. */
export function Fields({ fields, base, value }: { fields: Field[]; base: string; value: unknown }) {
  const basePath = parsePath(base);
  return (
    <>
      {fields.map((field, i) => {
        if (field.kind === 'category') return <FieldView key={i} field={field} path={base} value={undefined} />;
        const path = fieldPath(basePath, field.key);
        return <FieldView key={i} field={field} path={pathText(path)} value={getIn(value, field.key === null ? [] : [field.key])} />;
      })}
    </>
  );
}
