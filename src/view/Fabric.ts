import { MeshStandardMaterial, NoColorSpace, RepeatWrapping, SRGBColorSpace, TextureLoader } from 'three'
import type { Color, LoadingManager, MeshStandardMaterialParameters, Texture } from 'three'

export type Kind = 'felt' | 'cord' | 'knit' | 'wood'
const KINDS: Kind[] = ['felt', 'cord', 'knit', 'wood']
const BUMP: Record<Kind, number> = { felt: 0.9, cord: 1.2, knit: 1.3, wood: 0.5 }
/** How much the edges catch the light, like the fibres on wool. */
const FUZZ: Record<Kind, number> = { felt: 0.55, cord: 0.5, knit: 0.5, wood: 0 }

const maps = new Map<string, Texture>()
export function loadFabrics(manager: LoadingManager) {
  const loader = new TextureLoader(manager)
  for (const kind of KINDS) for (const suffix of ['', '_n']) {
    const map = loader.load(`${import.meta.env.BASE_URL}assets/textures/${kind}${suffix}.webp`)
    map.wrapS = map.wrapT = RepeatWrapping
    map.colorSpace = suffix ? NoColorSpace : SRGBColorSpace
    map.anisotropy = 4
    maps.set(kind + suffix, map)
  }
}

/** Gives any standard material a soft rim of light, like the fibres on wool. */
export function craft<T extends MeshStandardMaterial>(material: T, fuzz = 0): T {
  material.onBeforeCompile = shader => {
    if (fuzz) shader.fragmentShader = shader.fragmentShader.replace('#include <opaque_fragment>', `
        float rim = pow(1.0 - saturate(dot(normal, normalize(vViewPosition))), 2.5);
        outgoingLight += (diffuseColor.rgb + 0.04) * rim * ${fuzz.toFixed(2)};
        #include <opaque_fragment>`)
  }
  material.customProgramCacheKey = () => `craft${fuzz}`
  return material
}

export interface Cloth extends MeshStandardMaterialParameters { /** Texture repeats for each unit of the mesh's own UVs. */ tile?: number }
/** A piece of fabric in any colour. */
export function fabric(kind: Kind, color: string | Color, { tile = 1, ...rest }: Cloth = {}) {
  const map = maps.get(kind)!.clone(), normalMap = maps.get(kind + '_n')!.clone()
  map.repeat.setScalar(tile); normalMap.repeat.setScalar(tile)
  const material = new MeshStandardMaterial({ color, map, normalMap, roughness: kind === 'wood' ? 0.55 : 1, ...rest })
  material.normalScale.setScalar(BUMP[kind])
  return craft(material, FUZZ[kind])
}
export const plain = (color: string | Color, rest: MeshStandardMaterialParameters = {}) => craft(new MeshStandardMaterial({ color, roughness: 0.5, ...rest }))
