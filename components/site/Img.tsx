import type { ComponentPropsWithoutRef } from 'react';
import { IMG } from '@/lib/assets';

type Props = Omit<ComponentPropsWithoutRef<'img'>, 'src' | 'alt'> & {
  /** Path under the site's image folder, for example "logos/coinbase.webp". */
  file: string;
  /** Decorative images take an empty string. */
  alt: string;
  /**
   * Leave the image unrequested until the scene engine asks for it (it reads `data-src`).
   * Home uses this for everything below its first screen, whose panels all overlap the viewport, so the
   * browser's own lazy loading would fetch them at once.
   */
  deferred?: boolean;
};

/**
 * Every content image on the site. The files are already sized and encoded as WebP, so they are served as
 * they are instead of through next/image: Vercel's optimizer has a monthly quota of transformations on the free
 * plan and would add nothing here.
 */
export function Img({ file, alt, deferred = false, ...rest }: Props) {
  const source = deferred ? { 'data-src': IMG + file } : { src: IMG + file, loading: rest.loading ?? ('lazy' as const) };
  // eslint-disable-next-line @next/next/no-img-element -- see the note above
  return <img alt={alt} decoding="async" {...rest} {...source} />;
}

/** A small square logo tile. */
export function Logo({ name, large = false, deferred = false }: { name: string; large?: boolean; deferred?: boolean }) {
  return <Img className={large ? 'logo lg' : 'logo'} file={`logos/${name}.webp`} alt="" width={112} height={112} deferred={deferred} />;
}
