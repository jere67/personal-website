// The content schema's and the save rules' problem messages, said the way the owner would say them, for showing
// at a field. The schema's own wording ("Too small: expected string to have >=1 characters") stays in the
// details, where a path helps.
//
// Plain TypeScript, so `node --test` covers it.

const PLAIN: [RegExp, string][] = [
  [/^Too small: expected string to have >=1 characters/, 'Fill this in.'],
  [/^Invalid email address/, 'Enter an email address, such as you@example.com.'],
  [/^Invalid URL/, 'Enter a full web address, starting with https://.'],
  [/^Expected a site path/, 'Add an image.'],
  [/^Images must be site paths/, 'This image is not stored with the site. Upload it here again.'],
  [/^Too small: expected array to have >=1 items/, 'Keep at least one.'],
  [/^Too small: expected number/, 'Must be more than 0.'],
  [/^Too big: expected number/, 'This number is too large.'],
  [/^Expected an IANA time zone/, 'Choose a time zone from the list, such as America/Detroit.'],
  [/^Each project category needs its own name/, 'Each category needs its own name.'],
];

export function plainMessage(message: string): string {
  return PLAIN.find(([pattern]) => pattern.test(message))?.[1] ?? message;
}

/** The plain messages for a field, each once. */
export const plainMessages = (messages: string[]) => [...new Set(messages.map(plainMessage))];
