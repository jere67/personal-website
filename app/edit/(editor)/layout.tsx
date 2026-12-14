import type { Metadata } from 'next';
import './editor.css';

// The editor sits outside the (site) group: no scene, no header, no pre-paint script. The root layout's global
// stylesheet still applies; editor.css scopes everything the editor needs under .ed.
export const metadata: Metadata = {
  title: 'Editor',
  robots: { index: false, follow: false },
};

export default function EditLayout({ children }: { children: React.ReactNode }) {
  return <div className="ed">{children}</div>;
}
