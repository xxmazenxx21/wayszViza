/**
 * Loops — the footage of the Home «مقعد الشباك» (docs/home-creative-treatment.md). Short seamless loops that PLAY by
 * themselves behind the cabin windows; nothing here is ever seeked by scroll, so they never stutter.
 *   public/media/video/cabin-<view>.mp4 (1080×1080) · cabin-<view>-m.mp4 (720×1080 portrait crop for phones) and the
 *   posters cabin-<view>-poster(-m).webp (frame 1, the same size as the video: the act allocates the texture with it).
 *   View 4 (`lounge`) is a photo: public/media/img/cabin-lounge(-m).webp, no video.
 * The variant is chosen once per page load (phones < 1024 px wide). Scenes declare what they need with `want(owner,
 * play, preload)`: at most two videos play at a time (the most recent owner first), every other video is paused; a
 * preloaded video only downloads. Each video bumps its frame id in bridge.cabin.frames whenever requestVideoFrameCallback
 * reports a newly presented frame — the WebGL act uploads it only then (without rVFC the act uploads per tick once the
 * first frame is decoded). Nothing here imports three.
 */
import { BP } from './config';
import { CABIN_VIEWS, cabin } from './stage/bridge';

type FrameVideo = HTMLVideoElement & { requestVideoFrameCallback?: (cb: () => void) => number };
const MAX_PLAYING = 2;
const STILLS = new Set<number>([CABIN_VIEWS.indexOf('lounge')]);

let small: boolean | null = null;
const isSmall = () => (small ??= matchMedia(BP.mobile).matches);

/** the poster (or the photo) of a view, at the size of its video */
export function cabinPoster(view: number) {
  const name = CABIN_VIEWS[view];
  const m = isSmall() ? '-m' : '';
  return STILLS.has(view) ? `/media/img/cabin-${name}${m}.webp` : `/media/video/cabin-${name}-poster${m}.webp`;
}
/** the size of every view texture (posters, photos and videos share it) */
export const cabinViewSize = () => (isSmall() ? { width: 720, height: 1080 } : { width: 1080, height: 1080 });

class Loops {
  private videos = new Map<number, FrameVideo>();
  private owners = new Map<string, { play: number[]; preload: number[]; at: number }>();
  private box: HTMLElement | null = null;
  private clock = 0;

  /** an owner (a scene) says which views must play now and which may download ahead; [] releases it */
  want(owner: string, play: number[], preload: number[] = []) {
    const before = this.owners.get(owner);
    if (before && same(before.play, play) && same(before.preload, preload)) return;
    this.owners.set(owner, { play, preload, at: before && same(before.play, play) ? before.at : ++this.clock });
    this.sync();
  }

  private sync() {
    const owners = [...this.owners.values()].sort((a, b) => b.at - a.at);
    const playing: number[] = [];
    for (const o of owners) for (const v of o.play) if (!playing.includes(v) && playing.length < MAX_PLAYING) playing.push(v);
    const loading = new Set<number>(playing);
    owners.forEach((o) => o.preload.forEach((v) => loading.add(v)));
    loading.forEach((v) => { if (!STILLS.has(v)) this.video(v); });
    this.videos.forEach((video, v) => {
      if (playing.includes(v)) { if (video.paused) video.play().catch(() => { /* the poster stays */ }); }
      else if (!video.paused) video.pause();
    });
  }

  private video(view: number) {
    let v = this.videos.get(view);
    if (v) return v;
    if (!this.box) {
      // in the document (some browsers only decode frames of videos that are in it), invisible
      this.box = document.createElement('div');
      this.box.setAttribute('aria-hidden', 'true');
      this.box.style.cssText = 'position:fixed;inset:0 auto auto 0;width:2px;height:2px;overflow:hidden;opacity:0;pointer-events:none';
      document.body.append(this.box);
    }
    v = document.createElement('video') as FrameVideo;
    v.muted = true;
    v.loop = true;
    v.playsInline = true;
    v.preload = 'auto';
    v.disablePictureInPicture = true;
    v.setAttribute('muted', '');
    v.setAttribute('playsinline', '');
    const slot = cabin.frames[view];
    const video = v;
    video.addEventListener('loadeddata', () => {
      // three.js sizes a texture from an element's width / height: give them the video's real size
      video.width = video.videoWidth;
      video.height = video.videoHeight;
      slot.video = video;
      slot.id++;
      if (video.requestVideoFrameCallback) {
        const tick = () => { slot.id++; video.requestVideoFrameCallback!(tick); };
        video.requestVideoFrameCallback(tick);
      }
    }, { once: true });
    video.src = `/media/video/cabin-${CABIN_VIEWS[view]}${isSmall() ? '-m' : ''}.mp4`;
    this.box.append(video);
    this.videos.set(view, video);
    return video;
  }
}

const same = (a: number[], b: number[]) => a.length === b.length && a.every((v, i) => v === b[i]);

let shared: Loops | null = null;
/** the page's one loop manager (created on first use) */
export const getLoops = () => (shared ??= new Loops());
