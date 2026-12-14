// Camera and light helpers in Moon-fixed coordinates.
import * as THREE from 'three';
import { lonLatToDir, MOON_RADIUS_KM } from './moon.js';

const Y = new THREE.Vector3(0, 1, 0);

/** Local frame at a longitude and latitude on a unit Moon: { up, north, east }. */
export function localFrame(lonDeg, latDeg) {
  const up = lonLatToDir(lonDeg, latDeg);
  const east = new THREE.Vector3().crossVectors(Y, up).normalize();
  const north = new THREE.Vector3().crossVectors(up, east).normalize();
  return { up, north, east };
}

/**
 * Pose for a camera in orbit above a unit Moon at the origin (apply the Moon group's transform yourself if it has one).
 * heading: degrees clockwise from north. pitch: degrees below the local horizontal. roll: degrees.
 * @returns {{ position: THREE.Vector3, quaternion: THREE.Quaternion }}
 */
export function orbitPose({ lon, lat, altKm, heading = 0, pitch = 0, roll = 0 }) {
  const { up, north, east } = localFrame(lon, lat);
  const h = THREE.MathUtils.degToRad(heading), p = THREE.MathUtils.degToRad(pitch), r = THREE.MathUtils.degToRad(roll);
  const fwdH = north.clone().multiplyScalar(Math.cos(h)).addScaledVector(east, Math.sin(h));
  const forward = fwdH.clone().multiplyScalar(Math.cos(p)).addScaledVector(up, -Math.sin(p)).normalize();
  const right = new THREE.Vector3().crossVectors(forward, up).normalize();
  const camUp = new THREE.Vector3().crossVectors(right, forward).normalize();
  camUp.applyAxisAngle(forward, r);
  const position = up.clone().multiplyScalar(1 + altKm / MOON_RADIUS_KM);
  const m = new THREE.Matrix4().lookAt(position, position.clone().add(forward), camUp);
  return { position, quaternion: new THREE.Quaternion().setFromRotationMatrix(m), forward, up };
}

/** Sun direction (unit, Moon-fixed) given azimuth from north and elevation above the horizon at a place. */
export function sunAt({ lon, lat, azimuth, elevation }) {
  const { up, north, east } = localFrame(lon, lat);
  const a = THREE.MathUtils.degToRad(azimuth), e = THREE.MathUtils.degToRad(elevation);
  return north.clone().multiplyScalar(Math.cos(a) * Math.cos(e))
    .addScaledVector(east, Math.sin(a) * Math.cos(e))
    .addScaledVector(up, Math.sin(e)).normalize();
}

/** Apply a pose to a camera. */
export function applyPose(camera, pose) {
  camera.position.copy(pose.position);
  camera.quaternion.copy(pose.quaternion);
}

/** Interpolate two poses (position along the arc, orientation by slerp). */
export function mixPose(a, b, t, out = { position: new THREE.Vector3(), quaternion: new THREE.Quaternion() }) {
  const ra = a.position.length(), rb = b.position.length();
  const da = a.position.clone().normalize(), db = b.position.clone().normalize();
  const q = new THREE.Quaternion().setFromUnitVectors(da, db);
  const part = new THREE.Quaternion().slerp(q, t);
  out.position.copy(da).applyQuaternion(part).multiplyScalar(ra + (rb - ra) * t);
  out.quaternion.copy(a.quaternion).slerp(b.quaternion, t);
  return out;
}
