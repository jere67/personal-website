// The kinds of image the editor uploads, and the upload size limit. Free of server code: the editor's browser side
// imports it too.

export const IMAGE_KINDS = ['project', 'photo', 'work', 'portrait', 'logo', 'music', 'skill'] as const;
export type ImageKind = (typeof IMAGE_KINDS)[number];
export const isImageKind = (value: unknown): value is ImageKind => IMAGE_KINDS.includes(value as ImageKind);

/** What each kind is for: the field of the content document its upload fills. */
export const KIND_FIELDS: Record<ImageKind, string> = {
  project: 'A project card and detail: projects.categories[].items[].image',
  photo: 'A carousel photograph: home.photos[]',
  work: 'A selected-work picture: home.selectedWork[].image',
  portrait: 'The portrait: home.portrait',
  logo: 'A logo: experience.roles[].logo, education.logo, education.activities[].logo',
  music: 'Cover or artist art: about.music.tracks[].art, about.music.artists[].art',
  skill: 'A skill icon: experience.skills[].items[].icon',
};

/**
 * Vercel refuses function request bodies over 4.5 MB before they arrive; the upload route refuses them too, so the
 * answer is the same everywhere and comes with a message.
 */
export const MAX_UPLOAD_BYTES = 4_500_000;
