'use client';
// An image field: the current picture, and a place to choose or drop a new one. The new file is made small enough
// to send when it is too large (upload.ts), sent with its progress shown, and its value replaces the field's.
import { useContext, useEffect, useRef, useState, type DragEvent } from 'react';
import type { ImageKind } from '@/lib/images/kinds';
import type { ImageShape, ItemSpec } from '@/lib/editor/spec';
import { ActionsContext, ProblemsContext, useProblems } from './context';
import { describedBy, FieldFrame, idOf } from './frame';
import { Img } from '@/components/site/Img';
import { Upload } from './icons';
import { acceptFor, fitForUpload, UploadFailed, uploadImage } from './upload';

/** The picture to show for an image value of a shape. */
export function imageSrc(shape: ImageShape, value: unknown): string {
  if (typeof value === 'string') return value;
  if (!value || typeof value !== 'object') return '';
  const record = value as Record<string, unknown>;
  const src = shape === 'project' || shape === 'photo' ? record.thumb || record.src : record.src;
  return typeof src === 'string' ? src : '';
}

/** The small picture beside a list item's name, when its item has one; undefined when items have none. */
export function imagePreviewOf(item: ItemSpec, value: unknown): string | undefined {
  const field = item.fields.find((f) => f.kind === 'image');
  if (!field || field.kind !== 'image') return undefined;
  const own = field.key === null ? value : (value as Record<string, unknown> | null)?.[field.key];
  return imageSrc(field.shape, own);
}

type Progress =
  | { phase: 'idle' }
  | { phase: 'shrinking'; name: string }
  | { phase: 'sending'; name: string; share: number; done: number; of: number }
  | { phase: 'failed'; message: string; signIn: boolean };

const fileName = (src: string) => decodeURIComponent(src.split('/').pop() ?? src);

export function ImageControl({
  path,
  label,
  hint,
  kind,
  shape,
  value,
  multiple = false,
  onFocus,
  onChange,
}: {
  path: string;
  label: string;
  hint?: string;
  kind: ImageKind;
  shape: ImageShape;
  value: unknown;
  /** Adding to a list (the carousel's photos): several files at once, and no current picture. */
  multiple?: boolean;
  onFocus: () => void;
  /** Called with the new value of each file uploaded. */
  onChange: (values: unknown[]) => void;
}) {
  const { readOnly } = useContext(ProblemsContext);
  const signInHref = useContext(ActionsContext)?.signInHref ?? '/edit';
  const problems = useProblems(path, true);
  const [progress, setProgress] = useState<Progress>({ phase: 'idle' });
  const [over, setOver] = useState(false);
  // An upload takes a while, and the item may move meanwhile (reordered, or its project moved to another category):
  // the image goes to wherever the field is when it arrives, or nowhere if the field is gone.
  const latest = useRef(onChange);
  const mounted = useRef(false);
  useEffect(() => {
    latest.current = onChange;
  });
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);
  // Adding to a list, or uploading in place of another choice (a skill's tile), shows no current picture.
  const showNow = !multiple && value !== undefined;
  const src = showNow ? imageSrc(shape, value) : '';
  const id = idOf(path);
  const busy = progress.phase === 'shrinking' || progress.phase === 'sending';

  async function send(files: File[]) {
    if (!files.length || busy || readOnly) return;
    const chosen = multiple ? files : files.slice(0, 1);
    try {
      for (const [i, file] of chosen.entries()) {
        setProgress({ phase: 'shrinking', name: file.name });
        const blob = await fitForUpload(file, kind);
        setProgress({ phase: 'sending', name: file.name, share: 0, done: i, of: chosen.length });
        const next = await uploadImage(blob, kind, (share) => setProgress({ phase: 'sending', name: file.name, share, done: i, of: chosen.length }));
        if (!mounted.current) return;
        latest.current([next]);
      }
      setProgress({ phase: 'idle' });
    } catch (error) {
      setProgress({
        phase: 'failed',
        message: error instanceof UploadFailed ? error.message : 'The image could not be read. Try another file.',
        signIn: error instanceof UploadFailed && error.signIn,
      });
    }
  }

  function drop(event: DragEvent) {
    event.preventDefault();
    setOver(false);
    void send([...event.dataTransfer.files]);
  }

  const status =
    progress.phase === 'shrinking'
      ? `Making ${progress.name} smaller`
      : progress.phase === 'sending'
        ? progress.share < 1
          ? `Uploading ${progress.of > 1 ? `${progress.done + 1} of ${progress.of}: ` : ''}${progress.name}`
          : `Preparing ${progress.name}`
        : '';

  return (
    <FieldFrame path={path} label={label} hint={hint} problems={problems} wide labelFor={false}>
      <div
        className="ed-image"
        data-over={over || undefined}
        data-busy={busy || undefined}
        role="group"
        aria-labelledby={`${id}-label`}
        aria-describedby={describedBy(path, hint, problems)}
        onDragEnter={(event) => {
          if (readOnly || !event.dataTransfer.types.includes('Files')) return;
          event.preventDefault();
          setOver(true);
        }}
        onDragOver={(event) => {
          if (readOnly || !event.dataTransfer.types.includes('Files')) return;
          event.preventDefault();
          event.dataTransfer.dropEffect = 'copy';
        }}
        onDragLeave={(event) => {
          if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setOver(false);
        }}
        onDrop={drop}
      >
        {showNow && (
          <span className="ed-image-now" data-kind={kind}>
            {src ? <Img src={src} alt="" /> : <span className="ed-image-none">No image</span>}
          </span>
        )}
        <span className="ed-image-side">
          {showNow && src && <span className="ed-image-name" title={src}>{fileName(src)}</span>}
          {!readOnly && (
            <span className="ed-image-pick">
              <label className="ed-btn" data-disabled={busy || undefined}>
                <Upload />
                {multiple ? 'Choose photos' : src ? 'Replace' : 'Choose a file'}
                <input
                  id={id}
                  className="sr"
                  type="file"
                  accept={acceptFor(kind)}
                  multiple={multiple}
                  disabled={busy}
                  onFocus={onFocus}
                  onChange={(event) => {
                    const files = [...(event.target.files ?? [])];
                    event.target.value = '';
                    void send(files);
                  }}
                />
              </label>
              <span className="ed-image-drop">or drop {multiple ? 'them' : 'one'} here</span>
            </span>
          )}
          {busy && (
            <span className="ed-image-progress" role="status">
              <progress value={progress.phase === 'sending' && progress.share < 1 ? progress.share : undefined} max={1} />
              <span>{status}</span>
            </span>
          )}
          {progress.phase === 'failed' && (
            <span className="ed-image-failed" role="alert">
              {progress.message}
              {progress.signIn && <> <a href={signInHref} target="_blank" rel="noopener">Sign in again</a> in a new tab, then try once more.</>}
            </span>
          )}
        </span>
      </div>
    </FieldFrame>
  );
}
