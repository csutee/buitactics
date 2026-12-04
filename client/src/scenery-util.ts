import type { Vector3 } from 'three';

export type Place = (index: number) => Vector3;

/** Ismételhető véletlen, hogy a pálya mindenkinél ugyanúgy nézzen ki. */
export function rand(seed: number) {
  let s = seed * 7919 + 1;
  return () => {
    s = (s * 16807) % 2147483647;
    return s / 2147483647;
  };
}
