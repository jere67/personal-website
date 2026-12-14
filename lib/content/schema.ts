// The shape of the site's content: one JSON document holding everything the four pages show.
// The bundled copy (data/content.ts) and every revision stored in the database follow it, and the pages render
// only content that has passed it. Keep it plain JSON (strings, numbers, booleans, null, arrays, objects) so a
// document can be stored as jsonb and sent to an editor as it is.
//
// This file must stay free of server-only and browser-only code: the pages, the client components (types only)
// and the plain Node scripts under scripts/ and test/ all import it.
import { z } from 'zod';

/**
 * The skill icon sprite, public/space/v1/img/tech-sprite.webp (drawn by app/globals.css, `.skills .ti`): 96px
 * tiles, 9 to a row, 7 rows. A skill's `tile` is its index in reading order.
 */
export const SPRITE = { columns: 9, tiles: 63 } as const;

/**
 * An image address. Either a path on this site ("/space/v1/img/...") or an absolute https URL, because images
 * uploaded later will live on another host. A protocol-relative "//host/..." is neither.
 */
export const imageUrl = z
  .string()
  .refine((s) => (s.startsWith('/') && !s.startsWith('//')) || (URL.canParse(s) && new URL(s).protocol === 'https:'), {
    message: 'Expected a site path starting with "/" or an https:// URL',
  });

/** A link the page renders as an href: http or https only, so stored content cannot carry a javascript: URL. */
const link = z.httpUrl();

/** An IANA time zone the browser can format a clock in, for example "America/Detroit". */
const timeZone = z.string().refine(
  (tz) => {
    try {
      new Intl.DateTimeFormat('en-US', { timeZone: tz });
      return true;
    } catch {
      return false;
    }
  },
  { message: 'Expected an IANA time zone such as "America/Detroit"' },
);

const profile = z.object({ name: z.string().min(1), handle: z.string(), url: link });

const interest = z.object({ name: z.string().min(1), kind: z.string(), text: z.string() });

const course = z.object({ code: z.string(), title: z.string(), status: z.string() });
const award = z.object({ title: z.string(), desc: z.string() });

/**
 * The content schema, with `image` as the rule for every image address in it. The pages read content with
 * contentSchema (any site path or https URL); the editor saves it with a stricter rule as well
 * (lib/content/limits.ts), which reaches every image field through this one parameter.
 */
export function defineContentSchema(image: z.ZodType<string, string>) {
  /** An image drawn at its intrinsic size, which the markup states so the layout does not shift while it loads. */
  const sizedImage = z.object({ src: image, w: z.number().int().positive(), h: z.number().int().positive() });

  const photo = z.object({
    src: image,
    /** The small copy shown in the carousel's thumbnail strip. */
    thumb: image,
    /** Portrait photographs are letterboxed instead of cropped. */
    tall: z.boolean(),
  });

  const selectedWork = z.object({
    title: z.string().min(1),
    summary: z.string(),
    stack: z.array(z.string()),
    image: sizedImage,
    link: link.nullable(),
    linkLabel: z.string().nullable(),
  });

  const musicEntry = z.object({
    /** Null for an artist. */
    title: z.string().nullable(),
    artist: z.string().min(1),
    /** Cover or artist art, drawn as a 96px square. */
    art: image,
  });

  const project = z.object({
    title: z.string().min(1),
    /** Shown in the detail when `body` is empty. */
    summary: z.string(),
    body: z.string(),
    tech: z.array(z.string()),
    image: z.object({
      /** The card image, also shown in the detail while the large one loads. */
      thumb: image,
      large: image,
      /** Intrinsic size of the large image; the thumbnail has the same aspect ratio. */
      w: z.number().int().positive(),
      h: z.number().int().positive(),
    }),
    link: link.nullable(),
    github: link.nullable(),
  });

  const projectCategory = z.object({ name: z.string().min(1), items: z.array(project) });

  /** A logo tile, drawn as a 112px square. */
  const logo = image;

  const role = z.object({
    dates: z.string(),
    org: z.string().min(1),
    logo,
    role: z.string(),
    team: z.string(),
    place: z.string(),
    current: z.boolean(),
    note: z.string().nullable(),
  });

  const activity = z.object({
    name: z.string().min(1),
    /** An abbreviation shown in place of the name, which then becomes its expansion. */
    short: z.string().nullable(),
    logo,
    role: z.string(),
  });

  const education = z.object({
    school: z.string(),
    logo,
    degree: z.string(),
    minors: z.string(),
    courses: z.array(course),
    awards: z.array(award),
    activities: z.array(activity),
  });

  /**
   * A skill's icon: a tile of the sprite, or, for a skill added after the sprite was built, an image of its own,
   * drawn at the size of a tile.
   */
  const skillIcon = z.union([
    z.object({ tile: z.number().int().min(0).max(SPRITE.tiles - 1) }),
    z.object({ src: image }),
  ]);

  const skillGroup = z.object({
    group: z.string().min(1),
    items: z.array(z.object({ name: z.string().min(1), icon: skillIcon })),
  });

  return z.object({
    site: z.object({
      /** The owner's name: the Home heading, the browser tab titles and the portrait's description. */
      name: z.string().min(1),
      description: z.string(),
      /** The canonical origin, for example "https://www.jeremymoon.dev". */
      url: link,
      email: z.email(),
      profiles: z.array(profile),
    }),
    home: z.object({
      portrait: sizedImage,
      bio: z.string(),
      /** The carousel. The scene engine steps through it, so it needs at least one photograph. */
      photos: z.array(photo).min(1),
      selectedWork: z.array(selectedWork),
    }),
    facts: z.object({
      place: z.string(),
      timeZone,
      /** The WakaTime profile the coding-hours line links to. */
      wakatime: link,
    }),
    about: z.object({
      bio: z.array(z.string()),
      interests: z.array(interest),
      music: z.object({ tracks: z.array(musicEntry), artists: z.array(musicEntry) }),
    }),
    projects: z.object({
      /**
       * Exactly four: each category is one station of the Projects page, and the scene engine's camera path over
       * Jupiter is written for four. Renaming or reordering them is fine. A project belongs to the category that
       * holds it, so a rename cannot leave a project behind.
       */
      categories: z
        .tuple([projectCategory, projectCategory, projectCategory, projectCategory])
        .refine((categories) => new Set(categories.map((c) => c.name)).size === categories.length, {
          message: 'Each project category needs its own name',
        }),
    }),
    experience: z.object({
      /** Newest first. The roles table always has one row chosen, so it needs at least one. */
      roles: z.array(role).min(1),
      education,
      skills: z.array(skillGroup),
    }),
  });
}

export const contentSchema = defineContentSchema(imageUrl);

export type Content = z.infer<typeof contentSchema>;
export type Site = Content['site'];
export type Photo = Content['home']['photos'][number];
export type SelectedWork = Content['home']['selectedWork'][number];
export type MusicEntry = Content['about']['music']['tracks'][number];
export type ProjectCategory = Content['projects']['categories'][number];
export type Project = ProjectCategory['items'][number];
export type Role = Content['experience']['roles'][number];
export type Education = Content['experience']['education'];
export type SkillGroup = Content['experience']['skills'][number];
export type SkillIcon = SkillGroup['items'][number]['icon'];
