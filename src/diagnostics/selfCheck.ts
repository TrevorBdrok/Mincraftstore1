import * as THREE from 'three';
import type { MinecraftActor } from '../actors/types';
import { gripStore } from '../props/gripStore';
import type { ScenarioWarning } from '../scenario-runner/types';
import type { SolidCollider, WorldPropHandle } from '../world/types';

export type CheckIssueKind =
  | 'foot_slip'
  | 'prop_distance'
  | 'collision'
  | 'sit_stand_collision'
  | 'path_blocked'
  | 'slot_error'
  | 'scene_item_mismatch'
  | 'missing_animation';

export interface CheckIssue {
  id: string;
  time: number;
  kind: CheckIssueKind;
  severity: 'error' | 'warning';
  description: string;
  value?: number;
}

export interface SelfCheckSummary {
  maxFootSlipM: number;
  avgFootSlipM: number;
  footSlipSamples: number;
  maxPropDistanceM: number;
  collisionCount: number;
  sitStandCollisionCount: number;
  pathBlockedCount: number;
  slotErrorCount: number;
  sceneMismatchCount: number;
  unknownActionCount: number;
  totalChecksRun: number;
  completedFullSweep: boolean;
}

export interface SelfCheckReport {
  generatedAt: string;
  scenarioTitle: string;
  durationSec: number;
  summary: SelfCheckSummary;
  issues: CheckIssue[];
}

export interface SelfCheckState {
  summary: SelfCheckSummary;
  issues: CheckIssue[];
}

const _leftFoot = new THREE.Vector3();
const _rightFoot = new THREE.Vector3();
const _propPos = new THREE.Vector3();
const _handPos = new THREE.Vector3();

const ACTOR_RADIUS = 0.22;
const FOOT_SLIP_THRESHOLD_MPS = 0.14;
const PROP_DIST_THRESHOLD_M = 0.35;

interface FootTracker {
  stanceFoot: 'left' | 'right' | null;
  lastX: number;
  lastZ: number;
  lastTime: number;
  lastWarnTime: number;
}

export class SelfCheckMonitor {
  private footTrackers = new Map<string, FootTracker>();
  private lastCollisionWarn = new Map<string, number>();
  private lastPropWarn = new Map<string, number>();
  private lastPathWarn = new Map<string, number>();
  private lastSlotWarn = new Map<string, number>();
  private issues: CheckIssue[] = [];
  private issueSet = new Set<string>();
  private slipSum = 0;
  private slipCount = 0;
  private maxSlip = 0;
  private maxPropDist = 0;
  private collisionCount = 0;
  private sitStandCollisionCount = 0;
  private pathBlockedCount = 0;
  private slotErrorCount = 0;
  private sceneMismatchCount = 0;
  private unknownActionCount = 0;
  private totalChecksRun = 0;
  private completedFullSweep = false;

  public reset(warnings: ScenarioWarning[] = []): void {
    this.footTrackers.clear();
    this.lastCollisionWarn.clear();
    this.lastPropWarn.clear();
    this.lastPathWarn.clear();
    this.lastSlotWarn.clear();
    this.issues = [];
    this.issueSet.clear();
    this.slipSum = 0;
    this.slipCount = 0;
    this.maxSlip = 0;
    this.maxPropDist = 0;
    this.collisionCount = 0;
    this.sitStandCollisionCount = 0;
    this.pathBlockedCount = 0;
    this.slotErrorCount = 0;
    this.sceneMismatchCount = 0;
    this.unknownActionCount = 0;
    this.totalChecksRun = 0;
    this.completedFullSweep = false;

    for (const w of warnings) {
      if (w.kind === 'missing_animation') {
        this.unknownActionCount++;
        this.pushIssue({
          id: `missing_${w.id}`,
          time: 0,
          kind: 'missing_animation',
          severity: 'error',
          description: w.message,
        });
      }
    }
  }

  public markFullSweepDone(): void {
    this.completedFullSweep = true;
  }

  private pushIssue(issue: CheckIssue): void {
    if (this.issueSet.has(issue.id)) return;
    if (this.issues.length >= 160) return;
    this.issueSet.add(issue.id);
    this.issues.push(issue);
  }

  public sample(
    timeSec: number,
    actors: Map<string, MinecraftActor>,
    props: Map<string, WorldPropHandle>,
    colliders: SolidCollider[],
    sceneAudit?: {
      visibleItemObjectsCount: number;
      expectedSlotAndSurfaceCount: number;
      duplicateHandMeshes: string[];
    }
  ): void {
    this.totalChecksRun++;

    for (const actor of actors.values()) {
      actor.root.updateMatrixWorld(true);

      // 1. Foot slip check during stance phase while walking
      let tracker = this.footTrackers.get(actor.id);
      if (!tracker) {
        tracker = {
          stanceFoot: null,
          lastX: 0,
          lastZ: 0,
          lastTime: timeSec,
          lastWarnTime: -10,
        };
        this.footTrackers.set(actor.id, tracker);
      }

      const dt = timeSec - tracker.lastTime;
      if (actor.isMoving && !actor.isSeated && dt > 0.002 && dt < 0.25) {
        actor.leftFootAnchor.getWorldPosition(_leftFoot);
        actor.rightFootAnchor.getWorldPosition(_rightFoot);

        const currentStance: 'left' | 'right' =
          actor.stanceFoot ?? (_leftFoot.y <= _rightFoot.y ? 'left' : 'right');
        const pos = currentStance === 'left' ? _leftFoot : _rightFoot;

        if (tracker.stanceFoot === currentStance) {
          const slideDist = Math.hypot(pos.x - tracker.lastX, pos.z - tracker.lastZ);
          const slideSpeed = slideDist / dt;

          this.slipSum += slideDist;
          this.slipCount++;
          if (slideDist > this.maxSlip) this.maxSlip = slideDist;

          if (slideSpeed > FOOT_SLIP_THRESHOLD_MPS && timeSec - tracker.lastWarnTime > 0.8) {
            tracker.lastWarnTime = timeSec;
            this.pushIssue({
              id: `slip_${actor.id}_${Math.round(timeSec * 10)}`,
              time: Number(timeSec.toFixed(2)),
              kind: 'foot_slip',
              severity: 'warning',
              description: `${actor.displayName}: скольжение ${
                currentStance === 'left' ? 'левой' : 'правой'
              } стопы (${(slideDist * 100).toFixed(1)} см/кадр, ${(slideSpeed * 100).toFixed(0)} см/с)`,
              value: Number(slideDist.toFixed(4)),
            });
          }
        }
        tracker.stanceFoot = currentStance;
        tracker.lastX = pos.x;
        tracker.lastZ = pos.z;
      } else if (!actor.isMoving || dt >= 0.25 || dt < 0) {
        tracker.stanceFoot = null;
      }
      tracker.lastTime = timeSec;

      // 2. Held prop distance to active handSlot minus expected grip profile offset
      if (actor.holdingPropId && actor.holdingPropState === 'held') {
        const prop = props.get(actor.holdingPropId);
        if (prop) {
          const slot = actor.holdingPropHand === 'left' ? actor.leftHandSlot : actor.handSlot;
          prop.mesh.getWorldPosition(_propPos);
          slot.getWorldPosition(_handPos);
          const rawDist = _propPos.distanceTo(_handPos);
          const profile = gripStore.getProfile(
            actor.holdingPropId,
            actor.activeGripProfileName ?? undefined,
            actor.holdingPropHand
          );
          const expectedOffset = Math.hypot(profile.offset[0], profile.offset[1], profile.offset[2]);
          const dist = Math.max(0, rawDist - expectedOffset);
          if (dist > this.maxPropDist) this.maxPropDist = dist;

          const lastWarn = this.lastPropWarn.get(actor.id) ?? -10;
          if (dist > PROP_DIST_THRESHOLD_M && timeSec - lastWarn > 0.8) {
            this.lastPropWarn.set(actor.id, timeSec);
            this.pushIssue({
              id: `prop_${actor.id}_${actor.holdingPropId}_${Math.round(timeSec * 10)}`,
              time: Number(timeSec.toFixed(2)),
              kind: 'prop_distance',
              severity: 'error',
              description: `${actor.displayName}: предмет «${actor.holdingPropId}» смещён от руки на ${(
                dist * 100
              ).toFixed(1)} см`,
              value: Number(dist.toFixed(4)),
            });
          }
        }
      }

      // 3. Slot occupancy / both_only warnings flagged as errors
      if (actor.slotWarnings.length > 0) {
        for (const msg of actor.slotWarnings) {
          const key = `${actor.id}_${msg}`;
          const lastWarn = this.lastSlotWarn.get(key) ?? -10;
          if (timeSec - lastWarn > 0.8) {
            this.lastSlotWarn.set(key, timeSec);
            this.slotErrorCount++;
            this.pushIssue({
              id: `slot_${actor.id}_${msg}_${Math.round(timeSec * 2)}`,
              time: Number(timeSec.toFixed(2)),
              kind: 'slot_error',
              severity: 'error',
              description: `${actor.displayName}: ${msg}`,
            });
          }
        }
      }

      // 4. A* pathfinding blocked warning
      if (actor.pathWarning) {
        const lastWarn = this.lastPathWarn.get(actor.id) ?? -10;
        if (timeSec - lastWarn > 1.0) {
          this.lastPathWarn.set(actor.id, timeSec);
          this.pathBlockedCount++;
          this.pushIssue({
            id: `path_${actor.id}_${Math.round(timeSec * 10)}`,
            time: Number(timeSec.toFixed(2)),
            kind: 'path_blocked',
            severity: 'warning',
            description: `${actor.displayName}: ${actor.pathWarning}`,
          });
        }
      }

      // 5. Solid block/wall/desk/chair collision check (and explicit sit/stand check)
      const ax = actor.root.position.x;
      const az = actor.root.position.z;
      for (const col of colliders) {
        if (col.ignoreWhenSeated && actor.isSeated) continue;
        const overlapsX = ax + ACTOR_RADIUS > col.minX && ax - ACTOR_RADIUS < col.maxX;
        const overlapsZ = az + ACTOR_RADIUS > col.minZ && az - ACTOR_RADIUS < col.maxZ;
        if (overlapsX && overlapsZ) {
          const isSitStand = Boolean(actor.lastSitStandEvent);
          const key = `${actor.id}_${col.id}_${isSitStand ? 'ss' : 'c'}`;
          const lastWarn = this.lastCollisionWarn.get(key) ?? -10;
          if (timeSec - lastWarn > 0.9) {
            this.lastCollisionWarn.set(key, timeSec);
            if (isSitStand) {
              this.sitStandCollisionCount++;
              this.pushIssue({
                id: `sscol_${key}_${Math.round(timeSec * 10)}`,
                time: Number(timeSec.toFixed(2)),
                kind: 'sit_stand_collision',
                severity: 'error',
                description: `${actor.displayName}: пересечение с «${col.label}» после ${
                  actor.lastSitStandEvent?.kind === 'sit' ? 'sit' : 'stand'
                }`,
              });
            } else {
              this.collisionCount++;
              this.pushIssue({
                id: `col_${key}_${Math.round(timeSec * 10)}`,
                time: Number(timeSec.toFixed(2)),
                kind: 'collision',
                severity: 'error',
                description: `${actor.displayName}: пересечение с объектом «${col.label}»`,
              });
            }
          }
        }
      }
    }

    // 6. Scene item count vs slots + surfaces invariant (prevents leaked/doubled items)
    if (sceneAudit) {
      if (sceneAudit.duplicateHandMeshes.length > 0) {
        const key = `dup_${sceneAudit.duplicateHandMeshes.join(',')}`;
        const lastWarn = this.lastSlotWarn.get(key) ?? -10;
        if (timeSec - lastWarn > 0.8) {
          this.lastSlotWarn.set(key, timeSec);
          this.sceneMismatchCount++;
          this.pushIssue({
            id: `dup_hand_${Math.round(timeSec * 2)}`,
            time: Number(timeSec.toFixed(2)),
            kind: 'scene_item_mismatch',
            severity: 'error',
            description: `В руке одновременно несколько объектов: ${sceneAudit.duplicateHandMeshes.join(', ')}`,
          });
        }
      }
      if (sceneAudit.visibleItemObjectsCount > sceneAudit.expectedSlotAndSurfaceCount) {
        const key = `leak_${sceneAudit.visibleItemObjectsCount}_${sceneAudit.expectedSlotAndSurfaceCount}`;
        const lastWarn = this.lastSlotWarn.get(key) ?? -10;
        if (timeSec - lastWarn > 0.8) {
          this.lastSlotWarn.set(key, timeSec);
          this.sceneMismatchCount++;
          this.pushIssue({
            id: `leak_${Math.round(timeSec * 2)}`,
            time: Number(timeSec.toFixed(2)),
            kind: 'scene_item_mismatch',
            severity: 'error',
            description: `В сцене предметов больше, чем в слотах и на поверхностях (${sceneAudit.visibleItemObjectsCount} > ${sceneAudit.expectedSlotAndSurfaceCount})`,
          });
        }
      }
    }
  }

  public getState(): SelfCheckState {
    return {
      summary: {
        maxFootSlipM: Number(this.maxSlip.toFixed(4)),
        avgFootSlipM:
          this.slipCount > 0 ? Number((this.slipSum / this.slipCount).toFixed(4)) : 0,
        footSlipSamples: this.slipCount,
        maxPropDistanceM: Number(this.maxPropDist.toFixed(4)),
        collisionCount: this.collisionCount,
        sitStandCollisionCount: this.sitStandCollisionCount,
        pathBlockedCount: this.pathBlockedCount,
        slotErrorCount: this.slotErrorCount,
        sceneMismatchCount: this.sceneMismatchCount,
        unknownActionCount: this.unknownActionCount,
        totalChecksRun: this.totalChecksRun,
        completedFullSweep: this.completedFullSweep,
      },
      issues: [...this.issues].sort((a, b) => a.time - b.time),
    };
  }

  public buildReport(scenarioTitle: string, durationSec: number): SelfCheckReport {
    const state = this.getState();
    return {
      generatedAt: new Date().toISOString(),
      scenarioTitle,
      durationSec: Number(durationSec.toFixed(2)),
      summary: state.summary,
      issues: state.issues,
    };
  }
}

export function downloadReportJson(report: SelfCheckReport): void {
  const blob = new Blob([JSON.stringify(report, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `story-player-check-${Date.now()}.json`;
  a.click();
  URL.revokeObjectURL(url);
}
