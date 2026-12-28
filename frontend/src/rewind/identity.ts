import { config } from "../api";
import type { Names } from "./Registration";

// Category vocabulary v1. Unknown names never establish a conflict.
const categories = [
  ["mouse", "computer mouse", "wireless mouse", "wired mouse"],
  ["notebook", "writing notebook", "open notebook"],
  ["usb flash drive", "pen drive", "flash drive", "usb drive", "usb stick"],
  ["calculator", "scientific calculator", "pocket calculator"],
  ["usb adapter", "usb adaptor"],
  ["pen box", "pencil box", "pencil case", "pen case"],
  ["charger", "usb charger", "wall charger", "phone charger", "power adapter"],
  ["scissors", "pair of scissors"],
  ["pen", "ballpoint pen"],
  ["headphones", "headset"],
  ["remote", "remote control", "tv remote"],
  ["phone", "mobile phone", "cell phone", "smartphone"],
  ["keyboard", "computer keyboard"],
  ["water bottle", "bottle"],
];
function normalize(s: string) {
  return s.normalize("NFKC").trim().toLowerCase().replace(/[- ]+/g, " ");
}
function group(s: string) {
  const term = normalize(s)
    .replace(/^(?:black|white|blue|red|green) /, "")
    .replace(/ #?\d+$/, "");
  return categories.find((a) => a.includes(term))?.[0];
}
export function compareIdentity(
  old: string | undefined,
  value: string,
  status: string,
) {
  if (status === "unknown") return "Insufficient evidence";
  if (status !== "suggested") return "Ambiguous identification";
  if (!old) return "Awaiting your confirmation";
  if (normalize(old) === normalize(value)) return "Exact agreement";
  const a = group(old),
    b = group(value);
  if (!a || !b) return "Alternative naming · check manually";
  return a === b ? "Compatible category" : "Possible identity conflict";
}
export const original = [0, 1, 2, 3, 4, 5];
export type ScenePhotos = {
  slots: number[];
  images: HTMLImageElement[];
  originals: HTMLImageElement[];
  revision: number;
};
export function photoUrl(i: number, view = "plain", size = 100, x = 0, y = 0) {
  return (
    config.base +
    "/ai/vision/objects/" +
    i +
    "?" +
    new URLSearchParams({
      view,
      size: String(size),
      x: String(x),
      y: String(y),
    })
  );
}
export async function loadPhoto(i: number) {
  const image = new Image();
  image.src = photoUrl(i);
  await image.decode();
  if (image.naturalWidth !== 400 || image.naturalHeight !== 400) throw Error();
  return image;
}
export type RegistrationRevision = { id: number; name: string; source: string };
export function usable(names: Names, paused: number[]) {
  return Object.fromEntries(
    Object.entries(names).filter(([key]) => !paused.includes(+key)),
  );
}
