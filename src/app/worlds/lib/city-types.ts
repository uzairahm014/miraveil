import type * as THREE from "three";
import type { FurniturePlacement } from "./furniture";

/** Every kind of place a district can have. Panels pick their content by kind. */
export type PoiKind =
  | "ramen"
  | "arcade"
  | "station"
  | "viewpoint"
  | "vending"
  | "gallery"
  | "dango"
  | "tea"
  | "fortune"
  | "rickshaw"
  | "bridge"
  | "loft"
  | "decor"
  | "kitchen"
  | "chill"
  | "enter"
  | "exit";

export type Poi = {
  id: string;
  title: string;
  subtitle: string;
  kind: PoiKind;
  x: number;
  z: number;
  color: string;
  radius: number;
  /** For kind "enter": the key of the walk-in interior behind this spot. */
  interior?: string;
};

export type Shard = { id: number; x: number; y: number; z: number };

export type Collider = { minX: number; maxX: number; minZ: number; maxZ: number };

/** What a district scene builder returns to the engine. */
export type CityHandle = {
  colliders: Collider[];
  pois: Poi[];
  shards: Shard[];
  shardMeshes: THREE.Mesh[];
  setShardCollected(id: number, collected: boolean): void;
  /** Rain drops for Neon Downtown, falling petals for Sakura District, drifting fireflies for the loft. 0 turns the effect off. */
  setWeatherCount(count: number): void;
  /** Only the Rooftop Loft uses this: rebuild the placed furniture from saved pieces. */
  setFurniture?(items: FurniturePlacement[]): void;
  update(t: number, dt: number, cameraPos: THREE.Vector3): void;
  dispose(): void;
};

export type CityBuildOpts = { shadows: boolean; furniture?: FurniturePlacement[] };
