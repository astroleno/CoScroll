export const primary = 'https://aitoshuu.art';
export const legacy = ['https://aitoshuu.me', 'https://tongye.me'];

// Only document entries migrate. Old-origin metadata and static URLs stay same-origin.
export function redirectTarget(origin, path, target) {
  const entry = /^\/(?:CoScroll|coscroll)\/?(?:\?|$)/.test(path);
  return (entry && legacy.includes(origin) ? primary : origin) + target;
}
