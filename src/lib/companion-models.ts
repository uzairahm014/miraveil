export type CompanionModel = {
  id: string;
  name: string;
  file: string;
  thumb: string;
  credit: string;
  licence: string;
  sizeMb: number;
  note: string;
};

/**
 * Every VRM the project ships. All seven files are CC0 and load in the room.
 * Keep ids stable: they are saved in localStorage as the active character.
 */
export const COMPANION_MODELS: CompanionModel[] = [
  { id: "builtin:vivi", name: "Vivi", file: "/models/Vivi.vrm", thumb: "/models/thumbs/vivi.jpg", credit: "VRoid Project", licence: "CC0 1.0", sizeMb: 18.2, note: "The default companion. Soft bob, calm idle." },
  { id: "builtin:shibu", name: "Shibu", file: "/models/Sendagaya_Shibu.vrm", thumb: "/models/thumbs/shibu.jpg", credit: "VRoid Project", licence: "CC0 1.0", sizeMb: 17.3, note: "Sendagaya sample with a bright street outfit." },
  { id: "builtin:shino", name: "Shino", file: "/models/Sendagaya_Shino.vrm", thumb: "/models/thumbs/shino.jpg", credit: "VRoid Project", licence: "CC0 1.0", sizeMb: 15.2, note: "Sendagaya sample with a quiet, cool stance." },
  { id: "builtin:vita", name: "Vita", file: "/models/Vita.vrm", thumb: "/models/thumbs/vita.jpg", credit: "VRoid Project", licence: "CC0 1.0", sizeMb: 14.1, note: "Short build, fast idle and a light bob." },
  { id: "builtin:cateye", name: "Cat Eye", file: "/models/CatEye.vrm", thumb: "/models/thumbs/cat-eye.jpg", credit: "Polygonal Mind", licence: "CC0 1.0", sizeMb: 2.2, note: "Stylised cat-eared avatar with blink and four emotions." },
  { id: "builtin:ladykoi", name: "Lady Koi", file: "/models/LadyKoi.vrm", thumb: "/models/thumbs/lady-koi.jpg", credit: "Polygonal Mind", licence: "CC0 1.0", sizeMb: 4.9, note: "Koi-themed avatar with a slow, calm idle." },
  { id: "builtin:coolheart", name: "Cool Heart", file: "/models/CoolHeart.vrm", thumb: "/models/thumbs/cool-heart.jpg", credit: "Polygonal Mind", licence: "CC0 1.0", sizeMb: 8.3, note: "Full 52-bone humanoid with blink and four emotions." },
];

export function companionModel(id: string): CompanionModel | null {
  return COMPANION_MODELS.find((model) => model.id === id) ?? null;
}
