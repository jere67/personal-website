'use client';
// The live preview: the site's own pages, rendered from the draft in a frame (/edit/preview), with the real scene.
// The frame is laid out at the size of the screen it stands for (1440 x 900, or a 390 x 844 phone) and scaled down
// to fit the pane, so what the owner sees is what a visitor's screen would show.
//
// The editor sends the draft at most every PREVIEW_INTERVAL ms while the owner types, moves the preview to the
// screen of the field in focus, and pauses the scene while the preview cannot be seen.
import { useCallback, useEffect, useRef, useState, type RefObject } from 'react';
import { acceptMessage, type FromPreview, type Overflow, type Place, type ToPreview } from '@/lib/editor/preview';
import type { Content } from '@/lib/content/schema';
import { Desktop, Phone } from './icons';

const PREVIEW_INTERVAL = 120;

export type Device = 'desktop' | 'phone';
const SIZES: Record<Device, { w: number; h: number }> = { desktop: { w: 1440, h: 900 }, phone: { w: 390, h: 844 } };

export interface PreviewState {
  ready: boolean;
  /** Why the newest draft cannot be shown (the preview keeps the last one that could). */
  blocked: string[];
  /** Overflows found, by layout. Each layout's list is from the last time the preview was in it. */
  overflow: { frame: Overflow[] | null; flow: Overflow[] | null };
  /** Where the preview is. */
  at: Place | null;
  /** False: the preview shows the plain page (no WebGL here, or the scene failed). Null: not known yet. */
  scene: boolean | null;
}

export interface PreviewChannel {
  state: PreviewState;

  show(place: Place, project?: { category: number; index: number } | null): void;
  /** Whether the preview can be seen: the scene is paused while it cannot. */
  visible(seen: boolean): void;
}

const postTo = (frame: HTMLIFrameElement | null, message: ToPreview) => frame?.contentWindow?.postMessage(message, location.origin);
const greet = (frame: RefObject<HTMLIFrameElement | null>) => postTo(frame.current, { type: 'hello' });

/** Talks to the preview frame: sends drafts and where to look, and keeps what it reports. */
/** `content` null: nothing the pages can render (a broken newest version), so nothing is sent. */
export function usePreview(frame: RefObject<HTMLIFrameElement | null>, content: Content | null, startAt: Place): PreviewChannel {
  const [state, setState] = useState<PreviewState>({ ready: false, blocked: [], overflow: { frame: null, flow: null }, at: null, scene: null });
  // Kept for the message handler and the timers, which outlive a render.
  const live = useRef({
    content,
    seq: 0,
    sentAt: 0,
    timer: 0,
    place: startAt as Place,
    project: null as { category: number; index: number } | null,
    ready: false,
    seen: true,
  });

  useEffect(() => {
    const current = live.current;
    function onMessage(event: MessageEvent) {
      if (!acceptMessage(event, frame.current?.contentWindow, location.origin)) return;
      const message = event.data as FromPreview;
      switch (message.type) {
        case 'ready':
          // A new document in the frame (first load, or after switching to the plain page): send it everything.
          current.ready = true;
          current.seq += 1;
          if (current.content) postTo(frame.current, { type: 'draft', seq: current.seq, content: current.content });
          postTo(frame.current, { type: 'show', place: current.place, project: current.project });
          if (!current.seen) postTo(frame.current, { type: 'pause', paused: true });
          setState((s) => ({ ...s, ready: true }));
          break;
        case 'rendered':
          if (message.seq === current.seq) setState((s) => ({ ...s, blocked: message.blocked }));
          break;
        case 'overflow':
          setState((s) => ({ ...s, overflow: { ...s.overflow, [message.layout]: message.items } }));
          break;
        case 'at':
          current.place = message.place;
          setState((s) => ({ ...s, at: message.place }));
          break;
        case 'scene':
          setState((s) => ({ ...s, scene: message.running }));
          break;
      }
    }
    window.addEventListener('message', onMessage);
    // The frame may have said `ready` before this listened; ask again. A frame still loading misses this and says
    // `ready` itself when it starts.
    greet(frame);
    return () => window.removeEventListener('message', onMessage);
  }, [frame]);

  // The draft, at most every PREVIEW_INTERVAL ms: the first change goes at once, the rest when the interval is up.
  useEffect(() => {
    const current = live.current;
    current.content = content;
    if (!current.ready || !content) return;
    const send = () => {
      current.timer = 0;
      current.sentAt = performance.now();
      current.seq += 1;
      if (current.content) postTo(frame.current, { type: 'draft', seq: current.seq, content: current.content });
    };
    const wait = PREVIEW_INTERVAL - (performance.now() - current.sentAt);
    if (wait <= 0 && !current.timer) send();
    else if (!current.timer) current.timer = window.setTimeout(send, Math.max(0, wait));
  }, [content, frame]);

  useEffect(() => () => clearTimeout(live.current.timer), []);

  // Stable, so that the pane's observers are set up once.
  const show = useCallback((place: Place, project: { category: number; index: number } | null = null) => {
    const current = live.current;
    const same = current.place.page === place.page && current.place.station === place.station;
    const sameProject = current.project?.category === project?.category && current.project?.index === project?.index;
    if (same && sameProject) return;
    current.place = place;
    current.project = project;
    postTo(frame.current, { type: 'show', place, project });
    // Opening a project's detail opens a modal dialog in the frame, and the browser moves focus into the frame with
    // it. Give focus back to the field the owner is typing in.
    const field = document.activeElement;
    if (project && field instanceof HTMLElement && field !== frame.current) {
      const giveBack = () =>
        setTimeout(() => {
          if (document.activeElement === frame.current) field.focus({ preventScroll: true });
        });
      window.addEventListener('blur', giveBack, { once: true });
      setTimeout(() => window.removeEventListener('blur', giveBack), 1500);
    }
  }, [frame]);

  const visible = useCallback((seen: boolean) => {
    if (live.current.seen === seen) return;
    live.current.seen = seen;
    postTo(frame.current, { type: 'pause', paused: !seen });
  }, [frame]);

  return { state, show, visible };
}

/** The pane: a toolbar, and the frame scaled to fit. */
export function PreviewPane({
  frameRef,
  channel,
  device,
  plain,
  onDevice,
  onPlain,
  label,
  notice,
  startPage,
}: {
  frameRef: RefObject<HTMLIFrameElement | null>;
  channel: PreviewChannel;
  device: Device;
  plain: boolean;
  onDevice: (device: Device) => void;
  onPlain: (plain: boolean) => void;
  /** Where the preview is, in words. */
  label: string;
  /** Shown over the preview: a version from the history, or a draft that cannot be shown. */
  notice: React.ReactNode;
  startPage: string;
}) {
  const stage = useRef<HTMLDivElement>(null);
  const [box, setBox] = useState<{ w: number; h: number } | null>(null);
  const size = SIZES[device];
  // The first page the frame opens on. Later moves are messages, so the frame is never reloaded for them.
  const [src] = useState(() => `/edit/preview?page=${startPage}`);
  const { state, visible } = channel;

  useEffect(() => {
    const element = stage.current;
    if (!element) return;
    const resize = new ResizeObserver(([entry]) => setBox({ w: entry.contentRect.width, h: entry.contentRect.height }));
    resize.observe(element);
    // Pause the scene while the preview cannot be seen (the Edit side on a phone, or the window too small).
    const seen = new IntersectionObserver(([entry]) => visible(entry.isIntersecting));
    seen.observe(element);
    return () => {
      resize.disconnect();
      seen.disconnect();
    };
  }, [visible]);

  const scale = box ? Math.min(1, box.w / size.w, box.h / size.h) : 0;

  return (
    <section className="ed-preview" aria-label="Preview">
      <div className="ed-preview-bar">
        <div className="ed-seg" role="group" aria-label="Screen size">
          <button type="button" aria-pressed={device === 'desktop'} onClick={() => onDevice('desktop')}>
            <Desktop />Desktop
          </button>
          <button type="button" aria-pressed={device === 'phone'} onClick={() => onDevice('phone')}>
            <Phone />Phone
          </button>
        </div>
        <label className="ed-check-inline">
          <input type="checkbox" checked={plain} onChange={(event) => onPlain(event.target.checked)} />
          Without the 3D scene
        </label>
        <span className="ed-preview-at" aria-live="polite">{label}</span>
        <span className="ed-preview-scale">{scale ? `${Math.round(scale * 100)}%` : ''}</span>
      </div>
      <div className="ed-preview-stage" ref={stage}>
        <div className="ed-preview-device" data-device={device} style={{ width: size.w * scale, height: size.h * scale }}>
          <iframe
            ref={frameRef}
            key={plain ? 'plain' : 'scene'}
            src={plain ? `${src}&plain=1` : src}
            title="Preview of the site with your changes"
            width={size.w}
            height={size.h}
            style={{ transform: `scale(${scale})` }}
            // The frame is shown smaller than it is laid out: keyboard users reach the real site from its own address.
            tabIndex={-1}
          />
          {!state.ready && <div className="ed-preview-wait" role="status">Loading the preview</div>}
        </div>
        {notice}
      </div>
    </section>
  );
}
