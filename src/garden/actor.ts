import type { Object3D, Vector3 } from 'three';
import type { Pose } from './brain';

/** Taip Kapi piešiama. 3D modeliui pakanka parašyti kitą šios sąsajos variantą. */
export interface Actor {
  readonly object: Object3D;
  /** Kiek vietos virš grindų užima, kad burbulas būtų virš galvos. */
  readonly height: number;
  update(pose: Pose, time: number, dt: number, light: number): void;
  /** Laistytuvo snapelis pasaulio koordinatėmis. */
  spout(out: Vector3): Vector3;
  dispose(): void;
}
