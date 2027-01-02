import * as THREE from 'three';
import type { MinecraftActor } from '../actors/types';
import type { WorldPropHandle } from '../world/types';

export const ID_PASS_WIDTH = 192;
export const ID_PASS_HEIGHT = 108;

export interface IdPassObjectMetrics {
  id: string;
  kind: 'actor' | 'prop';
  visiblePixels: number;
  /** Fraction of total frame pixels (0..1) */
  areaPct: number;
  /** Fraction of total frame pixels when all other actors/dynamic blockers are hidden (0..1) */
  unoccludedAreaPct: number;
  /** Fraction of this object's pixels blocked by other objects (0..1) */
  occludedFrac: number;
  /** Centroid X normalized 0..1 */
  centerX: number;
  /** Centroid Y normalized 0..1 (0 = top) */
  centerY: number;
  /** Head/face pixel share (actors only, 0..1) */
  headAreaPct: number;
  /** Exact head vertical span in pixels normalized by frame height (actors only, 0..1) */
  headHeightPct: number;
  /** Fraction of head pixels hidden by blockers (actors only, 0..1) */
  headOccludedFrac: number;
  /** Top blocker ID by overlapping pixel count */
  blockedBy?: string;
  blockedByActor?: boolean;
}

export interface MainRenderPixelStats {
  /** Fraction of frame showing background/void outside the room (0..1) */
  voidPct: number;
  /** Fraction of frame showing room walls/floor/ceiling geometry (0..1) */
  worldPct: number;
  /** True if frame shows mostly bare room geometry with zero actors >= 2% area */
  wallOnlyFrame: boolean;
  /** Rec.709 mean luminance of the lit main render (0..1) */
  meanLuminance: number;
  /** Largest single tracked object's visible area fraction (0..1) */
  maxSingleObjectPct: number;
  maxSingleObjectId: string | null;
}

export interface IdPassResult {
  width: number;
  height: number;
  totalPixels: number;
  objects: Record<string, IdPassObjectMetrics>;
  mainStats: MainRenderPixelStats;
  /** Closest visible actor ID and its visible frame share */
  foregroundActorId: string | null;
  foregroundActorAreaPct: number;
  foregroundActorCenterX: number;
  /** Largest visible actor currently facing away from camera ('сзади') */
  largestBackActorId: string | null;
  largestBackActorAreaPct: number;
  /** Tallest visible actor head height from exact ID-pass pixels (0..1) */
  maxHeadHeightActorId: string | null;
  maxHeadHeightPct: number;
}

function encodeIdToRgb(id: number): [number, number, number] {
  const r = (id >> 16) & 255;
  const g = (id >> 8) & 255;
  const b = id & 255;
  return [r, g, b];
}

function decodeRgbToId(r: number, g: number, b: number): number {
  return (r << 16) | (g << 8) | b;
}

/**
 * Reusable 192×108 offscreen WebGL ID-pass and main-render pixel analyzer.
 * Zero per-frame render-target allocations; strictly restores scene state in try/finally.
 */
class FrameIdPassAnalyzer {
  private idTarget: THREE.WebGLRenderTarget | null = null;
  private mainTarget: THREE.WebGLRenderTarget | null = null;
  private idPixels = new Uint8Array(ID_PASS_WIDTH * ID_PASS_HEIGHT * 4);
  private unoccPixels = new Uint8Array(ID_PASS_WIDTH * ID_PASS_HEIGHT * 4);
  private mainPixels = new Uint8Array(ID_PASS_WIDTH * ID_PASS_HEIGHT * 4);
  private voidPixels = new Uint8Array(ID_PASS_WIDTH * ID_PASS_HEIGHT * 4);
  private flatMatCache = new Map<number, THREE.MeshBasicMaterial>();
  private voidWallMat = new THREE.MeshBasicMaterial({ color: 0xffffff, side: THREE.DoubleSide });

  private ensureTargets(): void {
    if (!this.idTarget) {
      this.idTarget = new THREE.WebGLRenderTarget(ID_PASS_WIDTH, ID_PASS_HEIGHT, {
        minFilter: THREE.NearestFilter,
        magFilter: THREE.NearestFilter,
        format: THREE.RGBAFormat,
        type: THREE.UnsignedByteType,
        depthBuffer: true,
        stencilBuffer: false,
      });
      this.idTarget.texture.colorSpace = THREE.NoColorSpace;
    }
    if (!this.mainTarget) {
      this.mainTarget = new THREE.WebGLRenderTarget(ID_PASS_WIDTH, ID_PASS_HEIGHT, {
        minFilter: THREE.LinearFilter,
        magFilter: THREE.LinearFilter,
        format: THREE.RGBAFormat,
        type: THREE.UnsignedByteType,
        depthBuffer: true,
        stencilBuffer: false,
      });
    }
  }

  private getFlatMat(numericId: number): THREE.MeshBasicMaterial {
    let m = this.flatMatCache.get(numericId);
    if (!m) {
      const [r, g, b] = encodeIdToRgb(numericId);
      // Use direct RGB in linear/no-color-space so readPixels matches byte-exact
      m = new THREE.MeshBasicMaterial({
        color: new THREE.Color().setRGB(r / 255, g / 255, b / 255, THREE.NoColorSpace),
        toneMapped: false,
        fog: false,
        side: THREE.DoubleSide,
      });
      this.flatMatCache.set(numericId, m);
    }
    return m;
  }

  public analyze(
    renderer: THREE.WebGLRenderer,
    scene: THREE.Scene,
    camera: THREE.PerspectiveCamera,
    actors: Map<string, MinecraftActor>,
    props: Map<string, WorldPropHandle>,
    importantIds: string[],
    hasOpenSky: boolean
  ): IdPassResult {
    this.ensureTargets();
    const totalPixels = ID_PASS_WIDTH * ID_PASS_HEIGHT;

    const prevTarget = renderer.getRenderTarget();
    const prevBg = scene.background;
    const prevFog = scene.fog;
    const prevOverride = scene.overrideMaterial;
    const prevToneMapping = renderer.toneMapping;
    const prevOutputCS = renderer.outputColorSpace;
    const prevClearColor = new THREE.Color();
    renderer.getClearColor(prevClearColor);
    const prevClearAlpha = renderer.getClearAlpha();

    // Assign numeric IDs (step by 10 to leave headroom for sub-parts like head)
    // World room geometry gets ID = 0x010101 (so we can distinguish walls/floor/ceiling from empty void!)
    const WORLD_ID = 0x020406;
    const SKY_BG_HEX = 0x000000;

    interface TrackedItem {
      id: string;
      kind: 'actor' | 'prop';
      bodyCode: number;
      headCode?: number;
      root: THREE.Object3D;
      meshes: THREE.Mesh[];
      headMeshes: THREE.Mesh[];
      prevMats: Map<THREE.Mesh, THREE.Material | THREE.Material[]>;
      prevVisible: boolean;
    }

    const tracked: TrackedItem[] = [];
    const codeToOwner = new Map<number, { id: string; kind: 'actor' | 'prop'; isHead: boolean }>();
    let nextCode = 16;

    // Track all visible actors
    for (const actor of actors.values()) {
      if (!actor.root.visible) continue;
      const bodyCode = nextCode;
      const headCode = nextCode + 1;
      nextCode += 4;
      const headSet = new Set<THREE.Mesh>();
      actor.headPivot.traverse((c) => {
        if (c instanceof THREE.Mesh) headSet.add(c);
      });
      const meshes: THREE.Mesh[] = [];
      const headMeshes: THREE.Mesh[] = [];
      actor.root.traverse((c) => {
        if (c instanceof THREE.Mesh && c.visible) {
          meshes.push(c);
          if (headSet.has(c)) headMeshes.push(c);
        }
      });
      tracked.push({
        id: actor.id,
        kind: 'actor',
        bodyCode,
        headCode,
        root: actor.root,
        meshes,
        headMeshes,
        prevMats: new Map(),
        prevVisible: actor.root.visible,
      });
      codeToOwner.set(bodyCode, { id: actor.id, kind: 'actor', isHead: false });
      codeToOwner.set(headCode, { id: actor.id, kind: 'actor', isHead: true });
    }

    // Track important / key props that exist in world.props
    const importantSet = new Set(importantIds);
    for (const [pid, prop] of props.entries()) {
      if (!importantSet.has(pid) && pid !== 'desk' && pid !== 'table_01' && pid !== 'bread' && pid !== 'bread_01') continue;
      if (!prop.mesh.visible) continue;
      if (pid.includes('lamp')) continue;
      const code = nextCode;
      nextCode += 4;
      const meshes: THREE.Mesh[] = [];
      prop.mesh.traverse((c) => {
        if (c instanceof THREE.Mesh && c.visible) meshes.push(c);
      });
      if (meshes.length === 0) continue;
      tracked.push({
        id: pid,
        kind: 'prop',
        bodyCode: code,
        root: prop.mesh,
        meshes,
        headMeshes: [],
        prevMats: new Map(),
        prevVisible: prop.mesh.visible,
      });
      codeToOwner.set(code, { id: pid, kind: 'prop', isHead: false });
    }

    // Save all scene mesh materials for flat-color passes
    const allSceneMeshes: THREE.Mesh[] = [];
    const savedSceneMats = new Map<THREE.Mesh, THREE.Material | THREE.Material[]>();
    const trackedMeshSet = new Set<THREE.Mesh>();
    for (const item of tracked) {
      for (const m of item.meshes) trackedMeshSet.add(m);
    }

    // Hide excluded auxiliary FX (e.g. cubic particles) so they never occlude actors or skew voidPct
    const hiddenExcludedObjs: Array<{ obj: THREE.Object3D; vis: boolean }> = [];
    scene.traverse((obj) => {
      if (obj.userData?.excludeFromIdPass && obj.visible) {
        hiddenExcludedObjs.push({ obj, vis: obj.visible });
        obj.visible = false;
      }
    });

    scene.traverse((obj) => {
      if (obj instanceof THREE.Mesh && !obj.userData?.excludeFromIdPass) {
        allSceneMeshes.push(obj);
        savedSceneMats.set(obj, obj.material);
      }
    });

    const objectsOut: Record<string, IdPassObjectMetrics> = {};
    let voidPct = 0;
    let worldPct = 0;
    let meanLuminance = 0.5;

    try {
      // --- A) MAIN LIT RENDER (small 192x108) for mean luminance ---
      scene.overrideMaterial = null;
      renderer.setRenderTarget(this.mainTarget);
      renderer.render(scene, camera);
      renderer.readRenderTargetPixels(this.mainTarget!, 0, 0, ID_PASS_WIDTH, ID_PASS_HEIGHT, this.mainPixels);

      let lumSum = 0;
      const toSrgb = (c: number) => (c <= 0.0031308 ? 12.92 * c : 1.055 * Math.pow(c, 1 / 2.4) - 0.055);
      for (let i = 0; i < totalPixels; i++) {
        const o = i * 4;
        const r = toSrgb(this.mainPixels[o] / 255);
        const g = toSrgb(this.mainPixels[o + 1] / 255);
        const b = toSrgb(this.mainPixels[o + 2] / 255);
        lumSum += 0.2126 * r + 0.7152 * g + 0.0722 * b;
      }
      meanLuminance = lumSum / totalPixels;

      // --- B) VOID MASK PASS (solid white on all geometry, black background, hiding sky backdrop plane if closed room) ---
      const hiddenSkyMeshes: Array<{ obj: THREE.Object3D; vis: boolean }> = [];
      scene.traverse((obj) => {
        if (obj instanceof THREE.Mesh && obj.userData?.isSkyBackdrop) {
          hiddenSkyMeshes.push({ obj, vis: obj.visible });
          if (!hasOpenSky) obj.visible = false;
        }
      });

      scene.background = new THREE.Color(SKY_BG_HEX);
      scene.fog = null;
      renderer.setClearColor(SKY_BG_HEX, 1);
      renderer.toneMapping = THREE.NoToneMapping;
      renderer.outputColorSpace = THREE.LinearSRGBColorSpace;
      scene.overrideMaterial = this.voidWallMat;

      renderer.setRenderTarget(this.idTarget);
      renderer.clear(true, true, false);
      renderer.render(scene, camera);
      renderer.readRenderTargetPixels(this.idTarget!, 0, 0, ID_PASS_WIDTH, ID_PASS_HEIGHT, this.voidPixels);

      let voidCount = 0;
      for (let i = 0; i < totalPixels; i++) {
        const o = i * 4;
        if (this.voidPixels[o] < 12 && this.voidPixels[o + 1] < 12 && this.voidPixels[o + 2] < 12) {
          voidCount++;
        }
      }
      voidPct = voidCount / totalPixels;

      for (const h of hiddenSkyMeshes) h.obj.visible = h.vis;

      // --- C) FLAT COLOR ID-PASS (all actors + important props + neutral world ID) ---
      scene.overrideMaterial = null;
      const worldMat = this.getFlatMat(WORLD_ID);
      for (const m of allSceneMeshes) {
        if (!trackedMeshSet.has(m)) {
          m.material = worldMat;
        }
      }
      for (const item of tracked) {
        const bodyMat = this.getFlatMat(item.bodyCode);
        const headMat = item.headCode ? this.getFlatMat(item.headCode) : bodyMat;
        const headSet = new Set(item.headMeshes);
        for (const m of item.meshes) {
          m.material = headSet.has(m) ? headMat : bodyMat;
        }
      }

      renderer.setRenderTarget(this.idTarget);
      renderer.clear(true, true, false);
      renderer.render(scene, camera);
      renderer.readRenderTargetPixels(this.idTarget!, 0, 0, ID_PASS_WIDTH, ID_PASS_HEIGHT, this.idPixels);

      // Accumulate visible pixel stats from full ID-pass
      const visCount = new Map<string, number>();
      const headVisCount = new Map<string, number>();
      const headMinY = new Map<string, number>();
      const headMaxY = new Map<string, number>();
      const sumX = new Map<string, number>();
      const sumY = new Map<string, number>();
      let worldPixelCount = 0;

      for (let py = 0; py < ID_PASS_HEIGHT; py++) {
        // WebGL readPixels has origin at bottom-left; flip Y to 0 = top
        const normY = 1 - (py + 0.5) / ID_PASS_HEIGHT;
        for (let px = 0; px < ID_PASS_WIDTH; px++) {
          const o = (py * ID_PASS_WIDTH + px) * 4;
          const code = decodeRgbToId(this.idPixels[o], this.idPixels[o + 1], this.idPixels[o + 2]);
          if (code === WORLD_ID) {
            worldPixelCount++;
            continue;
          }
          const owner = codeToOwner.get(code);
          if (!owner) continue;
          const normX = (px + 0.5) / ID_PASS_WIDTH;
          visCount.set(owner.id, (visCount.get(owner.id) ?? 0) + 1);
          sumX.set(owner.id, (sumX.get(owner.id) ?? 0) + normX);
          sumY.set(owner.id, (sumY.get(owner.id) ?? 0) + normY);
          if (owner.isHead) {
            headVisCount.set(owner.id, (headVisCount.get(owner.id) ?? 0) + 1);
            const prevMin = headMinY.get(owner.id);
            const prevMax = headMaxY.get(owner.id);
            if (prevMin === undefined || normY < prevMin) headMinY.set(owner.id, normY);
            if (prevMax === undefined || normY > prevMax) headMaxY.set(owner.id, normY);
          }
        }
      }

      // --- D) UNOCCLUDED CHECK PASSES (hide potential blockers to measure true occlusion ratio) ---
      // For actors & props that are in importantIds or are desks/tables, render with other tracked items hidden
      const blockerMap = new Map<string, Map<string, number>>();
      const unoccCount = new Map<string, number>();
      const unoccHeadCount = new Map<string, number>();

      for (const item of tracked) {
        const shouldCheckOcc =
          importantSet.has(item.id) ||
          item.kind === 'actor' ||
          item.id === 'desk' ||
          item.id === 'table_01' ||
          item.id === 'bread' ||
          item.id === 'bread_01';
        if (!shouldCheckOcc) continue;

        // Hide all other tracked actors & props (keep walls/room geometry visible? Actually keep walls only if target is not behind wall!)
        // We hide ALL other tracked actors/props so we know exact occlusion by actors & hero furniture.
        for (const other of tracked) {
          if (other === item) continue;
          other.root.visible = false;
        }
        renderer.setRenderTarget(this.idTarget);
        renderer.clear(true, true, false);
        renderer.render(scene, camera);
        renderer.readRenderTargetPixels(this.idTarget!, 0, 0, ID_PASS_WIDTH, ID_PASS_HEIGHT, this.unoccPixels);

        let uTotal = 0;
        let uHead = 0;
        const hits = new Map<string, number>();

        for (let i = 0; i < totalPixels; i++) {
          const o = i * 4;
          const uCode = decodeRgbToId(this.unoccPixels[o], this.unoccPixels[o + 1], this.unoccPixels[o + 2]);
          const uOwner = codeToOwner.get(uCode);
          if (!uOwner || uOwner.id !== item.id) continue;
          uTotal++;
          if (uOwner.isHead) uHead++;

          const fCode = decodeRgbToId(this.idPixels[o], this.idPixels[o + 1], this.idPixels[o + 2]);
          if (fCode !== uCode) {
            const fOwner = codeToOwner.get(fCode);
            const bKey = fOwner ? fOwner.id : fCode === WORLD_ID ? 'world' : 'void';
            if (bKey !== item.id) {
              hits.set(bKey, (hits.get(bKey) ?? 0) + 1);
            }
          }
        }

        unoccCount.set(item.id, uTotal);
        unoccHeadCount.set(item.id, uHead);
        blockerMap.set(item.id, hits);

        // Restore visibility
        for (const other of tracked) {
          other.root.visible = other.prevVisible;
        }
      }

      // Build final metrics map
      for (const item of tracked) {
        const vPx = visCount.get(item.id) ?? 0;
        const uPx = unoccCount.get(item.id) ?? vPx;
        const hPx = headVisCount.get(item.id) ?? 0;
        const uhPx = unoccHeadCount.get(item.id) ?? hPx;
        const hits = blockerMap.get(item.id);
        let topBlocker: string | undefined;
        let topCount = 0;
        if (hits) {
          for (const [bid, cnt] of hits.entries()) {
            if (bid !== 'world' && bid !== 'void' && cnt > topCount) {
              topCount = cnt;
              topBlocker = bid;
            }
          }
          if (!topBlocker && hits.get('world')) {
            topBlocker = 'wall/block';
          }
        }
        const occFrac = uPx > 0 ? Math.max(0, Math.min(1, 1 - vPx / uPx)) : 0;
        const headOccFrac = uhPx > 0 ? Math.max(0, Math.min(1, 1 - hPx / uhPx)) : 0;
        const cx = vPx > 0 ? (sumX.get(item.id) ?? 0) / vPx : 0.5;
        const cy = vPx > 0 ? (sumY.get(item.id) ?? 0) / vPx : 0.5;
        const hMin = headMinY.get(item.id);
        const hMax = headMaxY.get(item.id);
        const headHeightPct = hMin !== undefined && hMax !== undefined && hMax >= hMin ? hMax - hMin : 0;
        objectsOut[item.id] = {
          id: item.id,
          kind: item.kind,
          visiblePixels: vPx,
          areaPct: vPx / totalPixels,
          unoccludedAreaPct: uPx / totalPixels,
          occludedFrac: occFrac,
          centerX: cx,
          centerY: cy,
          headAreaPct: hPx / totalPixels,
          headHeightPct,
          headOccludedFrac: headOccFrac,
          blockedBy: topBlocker,
          blockedByActor: Boolean(topBlocker && actors.has(topBlocker)),
        };
      }
      worldPct = worldPixelCount / totalPixels;
    } finally {
      // Strictly restore original scene materials and renderer state
      for (const m of allSceneMeshes) {
        const prevMat = savedSceneMats.get(m);
        if (prevMat !== undefined) m.material = prevMat;
      }
      for (const item of tracked) {
        item.root.visible = item.prevVisible;
      }
      for (const h of hiddenExcludedObjs) {
        h.obj.visible = h.vis;
      }
      scene.overrideMaterial = prevOverride;
      scene.background = prevBg;
      scene.fog = prevFog;
      renderer.toneMapping = prevToneMapping;
      renderer.outputColorSpace = prevOutputCS;
      renderer.setClearColor(prevClearColor, prevClearAlpha);
      renderer.setRenderTarget(prevTarget);
    }

    // Compute foreground actor & largest single object & largest back-facing actor
    let maxSingleObjectPct = 0;
    let maxSingleObjectId: string | null = null;
    for (const m of Object.values(objectsOut)) {
      if (m.areaPct > maxSingleObjectPct) {
        maxSingleObjectPct = m.areaPct;
        maxSingleObjectId = m.id;
      }
    }

    let fgActorId: string | null = null;
    let fgDist = Infinity;
    const fwd = new THREE.Vector3();
    const toCam = new THREE.Vector3();
    let largestBackId: string | null = null;
    let largestBackPct = 0;

    for (const actor of actors.values()) {
      if (!actor.root.visible) continue;
      const m = objectsOut[actor.id];
      if (!m || m.visiblePixels < 20) continue;
      const d = camera.position.distanceTo(actor.root.position);
      if (d < fgDist) {
        fgDist = d;
        fgActorId = actor.id;
      }
      actor.getForwardWorldDirection(fwd);
      toCam.copy(camera.position).sub(actor.root.position).setY(0);
      if (toCam.lengthSq() > 1e-4) toCam.normalize();
      const dotFront = fwd.x * toCam.x + fwd.z * toCam.z;
      if (dotFront < -0.35 && m.areaPct > largestBackPct) {
        largestBackPct = m.areaPct;
        largestBackId = actor.id;
      }
    }

    const anyVisibleActor2Pct = Object.values(objectsOut).some(
      (m) => m.kind === 'actor' && m.areaPct >= 0.02
    );
    let maxHeadHeightActorId: string | null = null;
    let maxHeadHeightPct = 0;
    for (const m of Object.values(objectsOut)) {
      if (m.kind === 'actor' && m.headHeightPct > maxHeadHeightPct) {
        maxHeadHeightPct = m.headHeightPct;
        maxHeadHeightActorId = m.id;
      }
    }
    const wallOnlyFrame = worldPct >= 0.72 && !anyVisibleActor2Pct;

    const fgMetrics = fgActorId ? objectsOut[fgActorId] : null;
    return {
      width: ID_PASS_WIDTH,
      height: ID_PASS_HEIGHT,
      totalPixels,
      objects: objectsOut,
      mainStats: {
        voidPct,
        worldPct,
        wallOnlyFrame,
        meanLuminance,
        maxSingleObjectPct,
        maxSingleObjectId,
      },
      foregroundActorId: fgActorId,
      foregroundActorAreaPct: fgMetrics?.areaPct ?? 0,
      foregroundActorCenterX: fgMetrics?.centerX ?? 0.5,
      largestBackActorId: largestBackId,
      largestBackActorAreaPct: largestBackPct,
      maxHeadHeightActorId,
      maxHeadHeightPct,
    };
  }

  public dispose(): void {
    this.idTarget?.dispose();
    this.mainTarget?.dispose();
    this.idTarget = null;
    this.mainTarget = null;
    for (const m of this.flatMatCache.values()) m.dispose();
    this.flatMatCache.clear();
    this.voidWallMat.dispose();
  }
}

export const frameIdPassAnalyzer = new FrameIdPassAnalyzer();
