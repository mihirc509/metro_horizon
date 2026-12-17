import metroCityImg from '../assets/images/world_metro_city_1797417545633.webp';
import pureHighwayImg from '../assets/images/world_pure_highway_1797417546193.webp';
import mudHighwayImg from '../assets/images/world_mud_highway_1797417547692.webp';
import mountainClimbImg from '../assets/images/world_mountain_climb_1797417547158.webp';
import iceMountainImg from '../assets/images/world_ice_mountain_1797417547928.webp';
import desertOasisImg from '../assets/images/world_desert_oasis_1797417547168.webp';
import type { PlaygroundId } from '../game/types';

export interface WorldVisualMeta {
  image: string;
  accent: string;
  shortTag: string;
}

export const WORLD_VISUALS: Record<PlaygroundId, WorldVisualMeta> = {
  metro_city: {
    image: metroCityImg,
    accent: '#38bdf8',
    shortTag: 'City',
  },
  pure_highway: {
    image: pureHighwayImg,
    accent: '#f59e0b',
    shortTag: 'Expressway',
  },
  mud_highway: {
    image: mudHighwayImg,
    accent: '#ca8a04',
    shortTag: 'Mud',
  },
  mountain_climb: {
    image: mountainClimbImg,
    accent: '#94a3b8',
    shortTag: 'Summit',
  },
  ice_mountain: {
    image: iceMountainImg,
    accent: '#7dd3fc',
    shortTag: 'Snow & Ice',
  },
  desert_oasis: {
    image: desertOasisImg,
    accent: '#ea580c',
    shortTag: 'Dunes',
  },
};

let preloadedImages: HTMLImageElement[] | null = null;

export function preloadWorldVisuals(): void {
  if (typeof window === 'undefined' || preloadedImages !== null) return;
  preloadedImages = (Object.values(WORLD_VISUALS) as WorldVisualMeta[]).map((meta) => {
    const img = new Image();
    img.decoding = 'async';
    img.src = meta.image;
    return img;
  });
}
