'use client';
// A skill's icon: a tile of the sprite (public/space/v1/img/tech-sprite.webp, 9 x 7), chosen in a dialog that
// shows them all, or an image of its own, uploaded.
import { useContext, useRef, type CSSProperties } from 'react';
import { SPRITE } from '@/lib/content/schema';
import { parsePath } from '@/lib/editor/doc';
import { ProblemsContext, useActions, useProblems } from './context';
import { FieldFrame, idOf } from './frame';
import { Grid, Remove } from './icons';
import { ImageControl } from './ImageControl';
import { Img } from '@/components/site/Img';

const TILES = Array.from({ length: SPRITE.tiles }, (_, i) => i);
const tileStyle = (tile: number) => ({ '--c': tile % SPRITE.columns, '--r': Math.floor(tile / SPRITE.columns) }) as CSSProperties;

export function SkillMark({ icon }: { icon: unknown }) {
  if (icon && typeof icon === 'object' && 'src' in icon && typeof icon.src === 'string') return <Img className="ed-tile" src={icon.src} alt="" />;
  const tile = icon && typeof icon === 'object' && 'tile' in icon && typeof icon.tile === 'number' ? icon.tile : 0;
  return <i className="ed-tile sprite" style={tileStyle(tile)} />;
}

export function SkillIconControl({ label, path, value }: { label: string; path: string; value: unknown }) {
  const actions = useActions();
  const { readOnly, tileNames } = useContext(ProblemsContext);
  const problems = useProblems(path, true);
  const dialog = useRef<HTMLDialogElement>(null);
  const at = parsePath(path);
  const id = idOf(path);
  const current = value && typeof value === 'object' && 'tile' in value ? (value.tile as number) : null;
  const name = (tile: number) => tileNames.get(tile)?.join(', ');

  function choose(tile: number) {
    actions.set(at, { tile });
    dialog.current?.close();
  }

  return (
    <FieldFrame path={path} label={label} problems={problems} labelFor={false} wide>
      <div className="ed-skill" role="group" aria-labelledby={`${id}-label`}>
        <SkillMark icon={value} />
        <span className="ed-skill-now">{current === null ? 'An image of its own' : `Tile ${current + 1}`}</span>
        {!readOnly && (
          <button
            type="button"
            className="ed-btn"
            id={id}
            onFocus={() => actions.focus(at)}
            onClick={() => dialog.current?.showModal()}
          >
            <Grid />Choose
          </button>
        )}
      </div>
      <dialog ref={dialog} className="ed-dialog ed-tiles-dialog" aria-labelledby={`${id}-dlg`}
        // A click on the backdrop (the dialog itself, outside its content) closes it, as Escape does.
        onClick={(event) => event.target === event.currentTarget && dialog.current?.close()}
      >
        <header className="ed-dialog-head">
          <h2 id={`${id}-dlg`}>Choose an icon</h2>
          <button type="button" className="ed-icon-btn" onClick={() => dialog.current?.close()}>
            <Remove /><span className="sr">Close</span>
          </button>
        </header>
        <div className="ed-tiles" role="list">
          {TILES.map((tile) => (
            <span role="listitem" key={tile}>
              <button
                type="button"
                className="ed-tile-btn"
                aria-pressed={tile === current}
                title={name(tile)}
                onClick={() => choose(tile)}
              >
                <i className="ed-tile sprite" style={tileStyle(tile)} />
                <span className="sr">Tile {tile + 1}{name(tile) ? `, used by ${name(tile)}` : ''}</span>
              </button>
            </span>
          ))}
        </div>
        <div className="ed-tiles-upload">
          <ImageControl
            path={`${path}.src`}
            label="Or upload an icon"
            hint="A square logo with a transparent or white background works best. SVG is fine."
            kind="skill"
            shape="sized"
            value={undefined}
            onFocus={() => actions.focus(at)}
            onChange={([next]) => {
              actions.set(at, next);
              dialog.current?.close();
            }}
          />
        </div>
      </dialog>
    </FieldFrame>
  );
}
