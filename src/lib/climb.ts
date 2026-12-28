// How high a match's points take you up Lijiang Tower. Kept out of the components so the camera, the rope, the bar and the tests agree.
// Zones from what players really score (James, Dec 28: "NOBODY is scoring all 7 krillions"): 18 full daily and Practice matches up to
// Dec 28 scored 20 to 340, median 255. Garden at 80 is reached in 17 of them, Control Center at 180 in 12, The Summit at 300 in 3.
export const ZONES = [
  { at: 0, name: "Night Market" },
  { at: 80, name: "Garden" },
  { at: 180, name: "Control Center" },
  { at: 300, name: "The Summit" },
];
/** The very top of the climb: the Lijiang Legend rank. Past it the camera stays put. */
export const TOP = 450;
export const zoneAt = (points: number) => ZONES.findLastIndex((z) => points >= z.at);

// The tower was drawn for zones at 200, 420 and 600 of 700: each zone still lands on its own part of the drawing.
const ART = [0, 200 / 700, 420 / 700, 600 / 700, 1];
const AT = [...ZONES.map((z) => z.at), TOP];
/** 0 (the street) to 1 (above the tower), in straight pieces between the zones. */
export function height(points: number) {
  if (points <= 0) return 0;
  if (points >= TOP) return 1;
  const i = AT.findLastIndex((a) => points >= a);
  return ART[i] + ((points - AT[i]) / (AT[i + 1] - AT[i])) * (ART[i + 1] - ART[i]);
}
/** The bar under the round lights: straight points to the top, so 300 sits two thirds along. */
export const barAt = (points: number) => Math.min(1, Math.max(0, points / TOP));
