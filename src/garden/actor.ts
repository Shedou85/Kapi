import type { Object3D, Vector3 } from 'three';
import type { Brain } from './brain';

/** Taip Kapi piešiama. Kitam jos modeliui pakanka parašyti kitą šios sąsajos variantą. */
export interface Actor {
  /** Kapi kartu su jos įrankiais. */
  readonly object: Object3D;
  /** Taškas virš galvos, kur rodyti kalbos burbulą. */
  above(out: Vector3): Vector3;
  /** dt = 0 reiškia vieną nejudantį vaizdą: pozą reikia parodyti iškart. */
  update(brain: Brain, time: number, dt: number): void;
  /** Laistytuvo snapelis kambario koordinatėmis. */
  spout(out: Vector3): Vector3;
  /** Supaprastina kailį lėtam įrenginiui. Grąžina false, kai paprastinti nebėra ko. */
  simplify(): boolean;
}
