// Kumsenye stub for the Raindrops AssetStore (only what Scene 28 reads).
import * as THREE from 'three';
export interface NamedTextureEntry { key: string; filename: string; texture: THREE.Texture; width?: number; height?: number; }
export class AssetStore {
  public skyTextures: NamedTextureEntry[] = [];
  public pbrTextures: Record<string, NamedTextureEntry> = {};
  public spriteTextures: NamedTextureEntry[] = [];
}
