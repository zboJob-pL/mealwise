/**
 * Ekrany startowe PWA na iPhonie. iOS pokazuje obrazek pasujący dokładnie do ekranu,
 * od razu po stuknięciu ikony, zanim załaduje się strona. Bez niego jest biały ekran.
 * Obrazki generuje scripts/generate-splash.cjs (czyta tę listę).
 */
// [szerokość w punktach, wysokość w punktach, gęstość pikseli]
const SCREENS: [number, number, number][] = [
  [440, 956, 3], // 16 Pro Max, 17 Pro Max
  [420, 912, 3], // Air
  [402, 874, 3], // 16 Pro, 17, 17 Pro
  [430, 932, 3], // 14 Pro Max, 15 Plus, 15 Pro Max, 16 Plus
  [393, 852, 3], // 14 Pro, 15, 15 Pro, 16
  [428, 926, 3], // 12 Pro Max, 13 Pro Max, 14 Plus
  [390, 844, 3], // 12, 12 Pro, 13, 13 Pro, 14, 16e
  [375, 812, 3], // X, XS, 11 Pro, 12 mini, 13 mini
  [414, 896, 3], // XS Max, 11 Pro Max
  [414, 896, 2], // XR, 11
  [414, 736, 3], // 6+/7+/8 Plus
  [375, 667, 2], // 6/7/8, SE 2 i 3
  [320, 568, 2], // SE 1
];

export const startupImages = SCREENS.map(([w, h, dpr]) => ({
  url: `/splash/${w * dpr}x${h * dpr}.png`,
  media: `(device-width: ${w}px) and (device-height: ${h}px) and (-webkit-device-pixel-ratio: ${dpr}) and (orientation: portrait)`,
}));
