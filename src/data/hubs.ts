/**
 * The «خدمات التأشيرات» menu of WaysZ Visa, built like WaysZ's «خدماتنا» (src/data/services.ts → MAIN_SERVICES there):
 * ONE list of six tiles that drives the header panel; «كل الخدمات» under it = /visa-services/ (unchanged).
 *   1 visit · 3 work · 4 residence · 5 services  → a hub page each: /visa-services/<hub slug>/ (views/VisaHubPage.astro)
 *   2 student   → the student-visa page itself (one item needs no hub)
 *   6 translation → the existing Certified Translation & Interpreting page (no hub)
 * Hub members come from src/content/visas/ (brief v3 §2 groups · §3 services, in their `order`), so a new visa file joins
 * its hub by itself. Tile names and lines: i18n `nav.tiles.<key>` / `nav.tileLines.<key>`; emblems below (48 × 48, stroke),
 * each in its own hue (`--color-emblem-*`, tokens.css [data-site="visa"]).
 */
import { getCollection, type CollectionEntry } from 'astro:content';
import type { Lang } from '../i18n';
import ar from '../i18n/ar.json';
import en from '../i18n/en.json';

export type HubKey = 'visit' | 'work' | 'residence' | 'services';
export type TileKey = 'visit' | 'student' | 'work' | 'residence' | 'services' | 'translation';
type Visa = CollectionEntry<'visas'>;

/** slug of each hub page (static routes in src/pages/visa-services/ — they win over [slug].astro) */
export const HUB_SLUG: Record<HubKey, string> = {
  visit: 'visit', work: 'work', residence: 'residence-investment', services: 'our-services',
};
export const HUBS = Object.keys(HUB_SLUG) as HubKey[];

/** which visa pages a hub holds: the categories of a group of brief v3 §2, or the services of §3 (translation has its own tile) */
const belongs: Record<HubKey, (v: Visa) => boolean> = {
  visit: (v) => v.data.kind === 'category' && v.data.group === 'visit',
  work: (v) => v.data.kind === 'category' && v.data.group === 'work',
  residence: (v) => v.data.kind === 'category' && v.data.group === 'residence',
  services: (v) => v.data.kind === 'service' && v.id !== 'translation-attestation',
};

/** the hub a visa page sits in (null: student-visa and translation-attestation have their own tiles) */
export const hubOf = (v: Visa): HubKey | null => HUBS.find((h) => belongs[h](v)) ?? null;

/** the visa pages of a hub, in the brief's order. Fails the build if a visa file takes a hub's slug. */
export async function hubMembers(hub: HubKey): Promise<Visa[]> {
  const visas = await getCollection('visas');
  const taken = visas.find((v) => (Object.values(HUB_SLUG) as string[]).includes(v.id));
  if (taken) throw new Error(`[hubs] src/content/visas/${taken.id}.json uses the slug of a hub page — rename it`);
  return visas.filter(belongs[hub]).sort((a, b) => a.data.order - b.data.order);
}

/** our own line emblems, 48 × 48, stroke only (the header tiles and the hub heroes) */
export const EMBLEM: Record<TileKey | 'all', string> = {
  // four ways from one centre (WaysZ's «كل الخدمات»)
  all: '<path d="M24 4v12M24 32v12M4 24h12M32 24h12"/><path d="m24 17 2.4 4.6L31 24l-4.6 2.4L24 31l-2.4-4.6L17 24l4.6-2.4Z"/>',
  // a suitcase with its luggage tag
  visit: '<rect x="9" y="15" width="30" height="25" rx="4"/><path d="M18 15v-5h12v5M17 15v25M31 15v25M14 44v-4M34 44v-4"/><path d="M35 22l6-3v6" stroke-dasharray="2 2.5"/>',
  // an open book under a mortarboard
  student: '<path d="M6 20c6-2 12-2 18 2 6-4 12-4 18-2v20c-6-2-12-2-18 2-6-4-12-4-18-2Z"/><path d="M24 22v20"/><path d="m12 9 12-5 12 5-12 5Z"/><path d="M36 9v6"/>',
  // a briefcase
  work: '<rect x="6" y="15" width="36" height="24" rx="3"/><path d="M17 15v-5h14v5M6 26h36"/><path d="M21 24h6v5h-6z"/>',
  // a house with a key at its door
  residence: '<path d="M6 22 24 7l18 15"/><path d="M11 18v22h26V18"/><circle cx="21" cy="30" r="3.5"/><path d="M24.5 30H31v3.5M28 30v2.5"/>',
  // a checklist on its board
  services: '<rect x="11" y="9" width="26" height="33" rx="3"/><path d="M19 6h10v6H19z"/><path d="m17 21 2.5 2.5L24 19M27 21h4M17 31l2.5 2.5L24 29M27 31h4"/>',
  // two speech marks, one in each direction (WaysZ's Certified Translation & Interpreting)
  translation: '<path d="M6 13a6 6 0 0 1 6-6h8a6 6 0 0 1 6 6v3a6 6 0 0 1-6 6h-5l-5 4v-4.4A6 6 0 0 1 6 16Z"/><path d="M42 32a6 6 0 0 0-6-6h-8a6 6 0 0 0-6 6v3a6 6 0 0 0 6 6h5l5 4v-4.4a6 6 0 0 0 4-5.6Z"/><path d="M12 14.5h8M28 33.5h8"/><path d="M26 17c6 0 10 2 12 6" stroke-dasharray="2 3"/>',
};

const TILE_PAGE: Record<TileKey, string> = {
  visit: `/visa-services/${HUB_SLUG.visit}/`,
  student: '/visa-services/student-visa/',
  work: `/visa-services/${HUB_SLUG.work}/`,
  residence: `/visa-services/${HUB_SLUG.residence}/`,
  services: '/visa-services/',                          // the «خدمات التأشيرات» tile → the Visa Services page (airport)
  translation: '/visa-services/translation-attestation/',
};

/** each emblem's own hue (tokens.css, [data-site="visa"] block) — the panel tile and, for hubs, the hub page */
export const EMBLEM_COLOR: Record<TileKey, string> = {
  visit: 'var(--color-emblem-visit)', student: 'var(--color-emblem-study)', work: 'var(--color-emblem-work)',
  residence: 'var(--color-emblem-residence)', services: 'var(--color-emblem-services)', translation: 'var(--color-emblem-translation)',
};

export interface VisaTile { key: TileKey; href: string; name: Record<Lang, string>; line: Record<Lang, string>; emblem: string; color: string }
/** the six tiles of the header panel, in the menu's order */
export const VISA_TILES: VisaTile[] = (['visit', 'student', 'work', 'residence', 'services', 'translation'] as TileKey[]).map((key) => ({
  key,
  href: TILE_PAGE[key],                                 // Arabic path: localizePath(href, lang)
  name: { ar: ar.nav.tiles[key], en: en.nav.tiles[key] },
  line: { ar: ar.nav.tileLines[key], en: en.nav.tileLines[key] },
  emblem: EMBLEM[key],
  color: EMBLEM_COLOR[key],
}));
