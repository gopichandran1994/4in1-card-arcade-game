import aceSparksImg from '../assets/images/comic_ace_sparks_1795172273772.jpg';
import rubyBlitzImg from '../assets/images/comic_ruby_blitz_1795172273022.jpg';
import luckyLouImg from '../assets/images/comic_lucky_lou_1795172271690.jpg';
import novaWildImg from '../assets/images/comic_nova_wild_1795172273248.jpg';
import captainJackImg from '../assets/images/comic_captain_jack_1795172273705.jpg';
import shadowQueenImg from '../assets/images/comic_shadow_queen_1795172274349.jpg';
import turboRexImg from '../assets/images/comic_turbo_rex_1795172273207.jpg';
import baronVoltImg from '../assets/images/comic_baron_volt_1795172274540.jpg';
import phoenixKaiImg from '../assets/images/comic_phoenix_kai_1795172273746.jpg';
import royalGrandmasterImg from '../assets/images/comic_royal_grandmaster_1795172274068.jpg';

export interface ComicProfileAvatar {
  id: string;
  name: string;
  heroTitle: string;
  tagline: string;
  imageUrl: string;
  accentColor: string;
  priceCoins: number;
  tierLabel: 'Starter' | 'Challenger' | 'Pro' | 'Elite' | 'Legend';
  isFreeStarter?: boolean;
}

export const DEFAULT_PROFILE_AVATAR_ID = 'comic_ace_sparks';

export const COMIC_PROFILE_AVATARS: ComicProfileAvatar[] = [
  {
    id: 'comic_ace_sparks',
    name: 'Ace Sparks',
    heroTitle: 'Golden Ace Slinger',
    tagline: 'Fast-handed rookie who never misses an Ace drop.',
    imageUrl: aceSparksImg,
    accentColor: '#38bdf8',
    priceCoins: 0,
    tierLabel: 'Starter',
    isFreeStarter: true,
  },
  {
    id: 'comic_ruby_blitz',
    name: 'Ruby Blitz',
    heroTitle: 'Visor Card Tactician',
    tagline: 'Reads every table tell through amber cyber-lenses.',
    imageUrl: rubyBlitzImg,
    accentColor: '#f43f5e',
    priceCoins: 600,
    tierLabel: 'Challenger',
  },
  {
    id: 'comic_lucky_lou',
    name: 'Lucky Lou',
    heroTitle: 'Emerald Card Shark',
    tagline: 'Always seems to top-deck the exact card he needs.',
    imageUrl: luckyLouImg,
    accentColor: '#10b981',
    priceCoins: 1000,
    tierLabel: 'Challenger',
  },
  {
    id: 'comic_nova_wild',
    name: 'Nova Wild',
    heroTitle: 'Cosmic Trickster',
    tagline: 'Turns impossible hands into dazzling wild comebacks.',
    imageUrl: novaWildImg,
    accentColor: '#a855f7',
    priceCoins: 1600,
    tierLabel: 'Pro',
  },
  {
    id: 'comic_captain_jack',
    name: 'Captain Jack',
    heroTitle: 'Masked Board Hero',
    tagline: 'Defends every 5-in-a-row with fearless classic style.',
    imageUrl: captainJackImg,
    accentColor: '#ef4444',
    priceCoins: 2400,
    tierLabel: 'Pro',
  },
  {
    id: 'comic_shadow_queen',
    name: 'Shadow Queen',
    heroTitle: 'Midnight Strategist',
    tagline: 'Outthinks opponents three turns ahead in silence.',
    imageUrl: shadowQueenImg,
    accentColor: '#818cf8',
    priceCoins: 3200,
    tierLabel: 'Elite',
  },
  {
    id: 'comic_turbo_rex',
    name: 'Turbo Rex',
    heroTitle: 'Arcade Beat Bruiser',
    tagline: 'Slams down Bombs and Draw +4s to a bass-heavy beat.',
    imageUrl: turboRexImg,
    accentColor: '#f97316',
    priceCoins: 4200,
    tierLabel: 'Elite',
  },
  {
    id: 'comic_baron_volt',
    name: 'Baron Volt',
    heroTitle: 'High-Voltage Inventor',
    tagline: 'Supercharges every combo with eccentric precision.',
    imageUrl: baronVoltImg,
    accentColor: '#06b6d4',
    priceCoins: 5400,
    tierLabel: 'Elite',
  },
  {
    id: 'comic_phoenix_kai',
    name: 'Phoenix Kai',
    heroTitle: 'Blazing Duel Champion',
    tagline: 'Rises from one card left to sweep the entire table.',
    imageUrl: phoenixKaiImg,
    accentColor: '#f59e0b',
    priceCoins: 6800,
    tierLabel: 'Legend',
  },
  {
    id: 'comic_royal_grandmaster',
    name: 'Royal Grandmaster',
    heroTitle: '4-in-1 Crown Sovereign',
    tagline: 'The ultimate prestige icon of the Hero Card Arcade.',
    imageUrl: royalGrandmasterImg,
    accentColor: '#fbbf24',
    priceCoins: 8500,
    tierLabel: 'Legend',
  },
];

export function getComicProfileAvatarById(avatarId?: string): ComicProfileAvatar {
  if (avatarId) {
    const match = COMIC_PROFILE_AVATARS.find(a => a.id === avatarId);
    if (match) return match;
  }
  return COMIC_PROFILE_AVATARS[0];
}
