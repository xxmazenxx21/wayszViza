/**
 * Home «مقعد الشباك» — the DOM paths of a cabin view's poster (desktop 1080 × 1080 · phone 720 × 1080): the CSS windows
 * of the css tier show them (motion/loops.ts gives the act the same files, so each downloads once). `lounge` is a photo.
 */
export function cabinPosterPaths(view: string) {
  return view === 'lounge'
    ? { src: '/media/img/cabin-lounge.webp', srcM: '/media/img/cabin-lounge-m.webp' }
    : { src: `/media/video/cabin-${view}-poster.webp`, srcM: `/media/video/cabin-${view}-poster-m.webp` };
}
