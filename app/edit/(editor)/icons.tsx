// The editor's icons: one set, drawn on a 16 px grid with a 1.5 px stroke, so they sit with the text at any size.
// Decorative: every button that shows one also has a name.
import type { ReactNode } from 'react';

function Icon({ children }: { children: ReactNode }) {
  return (
    <svg className="ed-icon" viewBox="0 0 16 16" width="16" height="16" aria-hidden="true" focusable="false">
      {children}
    </svg>
  );
}

export const Up = () => <Icon><path d="M8 13V3M3.5 7.5 8 3l4.5 4.5" /></Icon>;
export const Down = () => <Icon><path d="M8 3v10M3.5 8.5 8 13l4.5-4.5" /></Icon>;
export const Remove = () => <Icon><path d="M4 4l8 8M12 4l-8 8" /></Icon>;
export const Add = () => <Icon><path d="M8 3v10M3 8h10" /></Icon>;
export const Upload = () => <Icon><path d="M8 11V2.5M4.5 6 8 2.5 11.5 6M2.5 10.5v3h11v-3" /></Icon>;
export const Desktop = () => <Icon><path d="M2 3h12v8H2zM6 14h4M8 11v3" /></Icon>;
export const Phone = () => <Icon><path d="M5 1.5h6v13H5zM7.25 12.5h1.5" /></Icon>;
export const Warning = () => <Icon><path d="M8 2 14.5 13.5h-13zM8 6.5v3.5M8 11.75v.25" /></Icon>;
export const Problem = () => <Icon><circle cx="8" cy="8" r="6" /><path d="M8 4.75v4M8 10.75v.5" /></Icon>;
export const Check = () => <Icon><path d="M3 8.5 6.5 12 13 4.5" /></Icon>;
export const External = () => <Icon><path d="M9.5 2.5h4v4M13.5 2.5 7.5 8.5M11.5 9.5v4h-9v-9h4" /></Icon>;
export const Chevron = () => <Icon><path d="M6 3.5 10.5 8 6 12.5" /></Icon>;
export const Grid = () => <Icon><path d="M2.5 2.5h4v4h-4zM9.5 2.5h4v4h-4zM2.5 9.5h4v4h-4zM9.5 9.5h4v4h-4z" /></Icon>;
