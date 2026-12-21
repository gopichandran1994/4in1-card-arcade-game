export type ArcadeGameLogoId = 'COLOR_CLASH' | 'STAY_ALIVE' | 'FIVE_IN_A_ROW' | 'DONKEY';
export type VisualThemeMode = 'comic' | 'classic';

export const APP_GAME_ICON =
  './assets/aistudio/file_00000000590c820ba59c0c07964ac1d3_ec34bcc4.webp';

export interface GameLogoSet {
  classic: string; // 2D Classic vector logo
  comic: string;   // 3D Comic rendered logo
  alt: string;
}

/**
 * Verified visual mapping of the 2D Classic and 3D Comic game logos.
 * Note: The uploaded Donkey Clash 2D/3D filenames were swapped relative to
 * their artwork style, so classic uses the flat 2D vector asset and comic
 * uses the glossy 3D sunburst asset.
 */
export const GAME_LOGOS: Record<ArcadeGameLogoId, GameLogoSet> = {
  COLOR_CLASH: {
    classic: './assets/aistudio/2d_color_clash_logo_56adc03a.webp',
    comic: './assets/aistudio/3d_color_clash_logo_ae7a609b.webp',
    alt: 'Color Clash Logo',
  },
  'STAY_ALIVE': {
    classic: './assets/aistudio/Stay_Alive_2d_icon_94d33971.webp',
    comic: './assets/aistudio/Stay_Alive_3d_icon_ee15b2fc.webp',
    alt: 'Stay Alive Logo',
  },
  FIVE_IN_A_ROW: {
    classic: './assets/aistudio/5-in-a-Row_2d_icon_60d4cd41.webp',
    comic: './assets/aistudio/5-in-a-Row_3d_icon_4899a6e8.webp',
    alt: '5-in-a-Row Logo',
  },
  DONKEY: {
    classic: './assets/aistudio/Donkey_clash_3d_icon_8db7c263.webp',
    comic: './assets/aistudio/Donkey_clash_2d_icon_08afebc1.webp',
    alt: 'Donkey Clash Logo',
  },
};

/**
 * Native 16:9 widescreen landscape showcase banners for the Home Page & listing cards.
 * Color Clash keeps its existing 3:2 landscape 2D/3D logos.
 */
export const GAME_LANDSCAPE_LOGOS: Record<ArcadeGameLogoId, GameLogoSet> = {
  COLOR_CLASH: GAME_LOGOS.COLOR_CLASH,
  'STAY_ALIVE': {
    classic: './assets/aistudio/Stay_alive_2d_icon_07e8c0e8.webp',
    comic: './assets/aistudio/Stay_alive_3d_icon_9355e0cd.webp',
    alt: 'Stay Alive Landscape Banner',
  },
  FIVE_IN_A_ROW: {
    classic: './assets/aistudio/5_in_a_row_2d_icon_84a20e55.webp',
    comic: './assets/aistudio/5_in_a_row_3d_icon_59a70815.webp',
    alt: '5-in-a-Row Landscape Banner',
  },
  DONKEY: {
    classic: './assets/aistudio/Donkey_clash_2d_icon_3a46855c.webp',
    comic: './assets/aistudio/Donkey_clash_3d_icon_a2b3f1f3.webp',
    alt: 'Donkey Clash Landscape Banner',
  },
};

export function getGameLogo(game: ArcadeGameLogoId, visualTheme: VisualThemeMode): string {
  return visualTheme === 'classic' ? GAME_LOGOS[game].classic : GAME_LOGOS[game].comic;
}

export function getGameLandscapeLogo(game: ArcadeGameLogoId, visualTheme: VisualThemeMode): string {
  return visualTheme === 'classic'
    ? GAME_LANDSCAPE_LOGOS[game].classic
    : GAME_LANDSCAPE_LOGOS[game].comic;
}

export const ALL_GAME_LOGO_PATHS: string[] = [
  APP_GAME_ICON,
  GAME_LOGOS.COLOR_CLASH.classic,
  GAME_LOGOS.COLOR_CLASH.comic,
  GAME_LOGOS['STAY_ALIVE'].classic,
  GAME_LOGOS['STAY_ALIVE'].comic,
  GAME_LOGOS.FIVE_IN_A_ROW.classic,
  GAME_LOGOS.FIVE_IN_A_ROW.comic,
  GAME_LOGOS.DONKEY.classic,
  GAME_LOGOS.DONKEY.comic,
  GAME_LANDSCAPE_LOGOS['STAY_ALIVE'].classic,
  GAME_LANDSCAPE_LOGOS['STAY_ALIVE'].comic,
  GAME_LANDSCAPE_LOGOS.FIVE_IN_A_ROW.classic,
  GAME_LANDSCAPE_LOGOS.FIVE_IN_A_ROW.comic,
  GAME_LANDSCAPE_LOGOS.DONKEY.classic,
  GAME_LANDSCAPE_LOGOS.DONKEY.comic,
];
