import type { Vec2, WeaponConfig } from "../engine/types/schemas.js";

export interface WeaponWorldTransform {
  mountX: number;
  mountY: number;
  aimAngleRad: number;
  flipY: boolean;
  dirX: number;
  dirY: number;
  muzzleWorldX: number;
  muzzleWorldY: number;
}

/**
 * Computes separated 360-degree weapon rotation around the hand mount pivot
 * and transforms `muzzleOffset` (defined relative to `gripAnchor` in unrotated
 * right-facing space) into exact world coordinates.
 */
export function computeWeaponTransform(
  actorCenter: Vec2,
  weaponMountOffset: Vec2,
  weapon: Pick<WeaponConfig, "muzzleOffset">,
  aimWorldPos: Vec2,
  recoilKickPx = 0,
): WeaponWorldTransform {
  const prelimAngle = Math.atan2(
    aimWorldPos.y - (actorCenter.y + weaponMountOffset.y),
    aimWorldPos.x - actorCenter.x,
  );
  const flipY = Math.cos(prelimAngle) < 0;

  const mountX = actorCenter.x + (flipY ? -weaponMountOffset.x : weaponMountOffset.x);
  const mountY = actorCenter.y + weaponMountOffset.y;

  const dx = aimWorldPos.x - mountX;
  const dy = aimWorldPos.y - mountY;
  const aimAngleRad = dx === 0 && dy === 0 ? (flipY ? Math.PI : 0) : Math.atan2(dy, dx);
  const cosA = Math.cos(aimAngleRad);
  const sinA = Math.sin(aimAngleRad);

  const localMx = weapon.muzzleOffset.x - recoilKickPx;
  const localMy = flipY ? -weapon.muzzleOffset.y : weapon.muzzleOffset.y;

  const muzzleWorldX = mountX + localMx * cosA - localMy * sinA;
  const muzzleWorldY = mountY + localMx * sinA + localMy * cosA;

  return {
    mountX,
    mountY,
    aimAngleRad,
    flipY,
    dirX: cosA,
    dirY: sinA,
    muzzleWorldX,
    muzzleWorldY,
  };
}
