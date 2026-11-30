// stage-check.js: numeric staging checks for any three.js episode, run without a human looking at frames.
// render.mjs --check samples every 3rd frame and prints a summary. Idea adapted (MIT) from the mccheck gate in
// fahniazz/claude-shorts-skills, generalized from voxel grids to any scene with raycasts.
//
//   window.__stageCheck = createStageCheck({ scene, camera, cast, beats, world, activeLead });
//
// Codes (excuse intended cases per beat or sub-shot with "allow": ["SMALL", "AWAY"]):
//   OFF_FRAME  lead's head and feet are both outside the frame
//   HEAD_CUT   lead's head crosses the frame edge
//   SMALL      lead is under 6% of frame height (unreadable on a phone)
//   SAFE_ZONE  lead's head sits in the platform UI zones (top 11%, bottom 23%, right 14%)
//   BLOCKED    scenery between the camera and the lead's head and chest
//   CAM_SOLID  camera is inside scenery (voxel worlds: inside a block)
//   FLOAT      an actor's feet are more than 0.15 units above the ground (jump/fly clips excused)
//   SUNK       an actor's feet are more than 0.15 units below the ground
//   CLASH      two actors overlap (closer than 0.8 x body width)
//   AWAY       lead faces more than 110 degrees away from the camera while not moving
import * as THREE from 'three';

const AIR_CLIPS = new Set(['jump', 'flail', 'celebrate', 'lie', 'sit']);
const SAFE = { top: 0.11, bottom: 0.23, right: 0.14, left: 0.05 };

export function createStageCheck({ scene, camera, cast, beats, world, activeLead }) {
  const ray = new THREE.Raycaster();
  const actorMeshes = new Set();
  for (const c of Object.values(cast)) c.root.traverse((o) => o.isMesh && actorMeshes.add(o));
  const scenery = [];
  scene.traverse((o) => { if (o.isMesh && !actorMeshes.has(o) && !o.isInstancedMesh) scenery.push(o); });

  const ndc = (v) => v.clone().project(camera);
  const inFrame = (p) => p.x >= -1 && p.x <= 1 && p.y >= -1 && p.y <= 1 && p.z < 1;
  const blocked = (target) => {
    const dir = target.clone().sub(camera.position);
    const dist = dir.length();
    ray.set(camera.position, dir.normalize());
    ray.far = dist - 0.3;
    return ray.intersectObjects(scenery, false).length > 0;
  };

  return function stageCheck(t) {
    const issues = [];
    let beat = beats[0];
    for (const b of beats) if (t >= b.t) beat = b;
    const allow = new Set([...(beat.allow || []), ...(activeLead?.(t)?.allow || [])]);
    const push = (code, actor, msg) => { if (!allow.has(code)) issues.push({ code, actor, msg }); };
    const lead = activeLead?.(t)?.name ?? beat.lead ?? beat.speaker ?? Object.keys(beat.acts || {})[0];

    camera.updateMatrixWorld();
    if (world?.world?.get) {
      const p = camera.position;
      if (world.world.get(Math.floor(p.x), Math.floor(p.y), Math.floor(p.z))) push('CAM_SOLID', null, 'camera inside a block');
    }

    const entries = Object.entries(cast).filter(([, c]) => c.root.visible);
    for (const [name, c] of entries) {
      const root = c.root;
      const s = root.scale.y;
      const feet = root.getWorldPosition(new THREE.Vector3());
      const head = feet.clone().add(new THREE.Vector3(0, c.height * s * 0.93, 0));
      const chest = feet.clone().add(new THREE.Vector3(0, c.height * s * 0.62, 0));
      const clip = c.lastClip;

      // c.lastClip and c.groundOverride are set by the episode page; actors placed on props set "y" explicitly.
      // The template snaps actors to the ground, so FLOAT/SUNK mainly catch custom pages and bad explicit offsets.
      if (!AIR_CLIPS.has(clip) && !c.groundOverride) {
        const g = world?.groundY ? world.groundY(feet.x, feet.z) : 0;
        if (feet.y - g > 0.15) push('FLOAT', name, `${(feet.y - g).toFixed(2)} above ground`);
        if (g - feet.y > 0.15) push('SUNK', name, `${(g - feet.y).toFixed(2)} below ground`);
      }

      for (const [other, o] of entries) {
        if (other <= name) continue;
        const d = feet.distanceTo(o.root.getWorldPosition(new THREE.Vector3()));
        const minD = 0.8 * (c.dims.torso[0] * s + o.dims.torso[0] * o.root.scale.x) / 2;
        if (d < minD) push('CLASH', `${name}+${other}`, `${d.toFixed(2)} apart`);
      }

      if (name !== lead) continue;
      const h = ndc(head), f = ndc(feet);
      if (!inFrame(h) && !inFrame(f)) push('OFF_FRAME', name);
      // Feet out of frame is normal for close shots; only the head matters.
      else if (!inFrame(h) || Math.abs(h.x) > 0.97 || h.y > 0.97) push('HEAD_CUT', name);
      const frac = Math.abs(h.y - f.y) / 2;
      if (frac < 0.06 && inFrame(h)) push('SMALL', name, `${(frac * 100).toFixed(1)}% of frame height`);
      const sx = (h.x + 1) / 2, sy = (1 - h.y) / 2;
      if (inFrame(h) && (sy < SAFE.top || sy > 1 - SAFE.bottom || sx > 1 - SAFE.right || sx < SAFE.left)) push('SAFE_ZONE', name, `head at ${(sx * 100).toFixed(0)}%,${(sy * 100).toFixed(0)}%`);
      if (inFrame(h) && blocked(head) && blocked(chest)) push('BLOCKED', name);
      if (!['walk', 'run'].includes(clip)) {
        const fwd = new THREE.Vector3(Math.sin(root.rotation.y), 0, Math.cos(root.rotation.y));
        const toCam = camera.position.clone().sub(feet).setY(0).normalize();
        if (fwd.angleTo(toCam) > THREE.MathUtils.degToRad(110)) push('AWAY', name);
      }
    }
    return issues;
  };
}
