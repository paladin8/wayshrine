import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";

/** Combines opaque, rigid landmark leaves sharing a material. Authored animation and colliders keep their nodes. */
export function batchLandmarkMeshes(root: THREE.Object3D, protectedRoots: readonly THREE.Object3D[], clips: readonly THREE.AnimationClip[]): void {
  const protectedNodes = new Set<THREE.Object3D>();
  const protect = (node: THREE.Object3D): void => { node.traverse(child => protectedNodes.add(child)); };
  protectedRoots.forEach(protect);
  for (const { tracks } of clips) {
    for (const track of tracks) {
      const target = THREE.PropertyBinding.parseTrackName(track.name);
      const node = THREE.PropertyBinding.findNode(root, target.nodeName);
      if (node instanceof THREE.Object3D) protect(node);
    }
  }
  root.updateWorldMatrix(true, true);
  const inverse = root.matrixWorld.clone().invert();
  const batches = new Map<string, Array<{ mesh: THREE.Mesh; local: THREE.Matrix4 }>>();
  root.traverseVisible(node => {
    if (!(node instanceof THREE.Mesh) || node.children.length || protectedNodes.has(node) ||
        node instanceof THREE.InstancedMesh || node instanceof THREE.SkinnedMesh || node.morphTargetInfluences ||
        node.userData.collisionRadius || Array.isArray(node.material) || node.material.transparent ||
        node.material.vertexColors || node.material.onBeforeCompile !== THREE.Material.prototype.onBeforeCompile ||
        node.geometry.groups.length || node.onBeforeRender !== THREE.Object3D.prototype.onBeforeRender) return;
    const local = new THREE.Matrix4().multiplyMatrices(inverse, node.matrixWorld);
    if (local.determinant() <= 0) return;
    const g = node.geometry as THREE.BufferGeometry;
    const shapes = Object.entries(g.attributes).sort().map(([name, a]) =>
      `${name}:${a.itemSize}:${a.normalized}:${a.array.constructor.name}`).join(",");
    const key = `${node.material.id}:${!!g.index}:${shapes}:${node.castShadow}:${node.receiveShadow}:${node.layers.mask}:${node.renderOrder}`;
    let batch = batches.get(key);
    if (!batch) batches.set(key, batch = []);
    batch.push({ mesh: node, local });
  });
  const removed = new Set<THREE.BufferGeometry>();
  for (const batch of batches.values()) {
    if (batch.length < 2) continue;
    const pieces = batch.map(({ mesh, local }) => mesh.geometry.clone().applyMatrix4(local));
    const merged = mergeGeometries(pieces);
    for (const piece of pieces) piece.dispose();
    if (!merged) continue;
    const first = batch[0]!.mesh;
    const object = new THREE.Mesh(merged, first.material);
    object.castShadow = first.castShadow;
    object.receiveShadow = first.receiveShadow;
    object.layers.mask = first.layers.mask;
    object.renderOrder = first.renderOrder;
    root.add(object);
    for (const { mesh } of batch) {
      removed.add(mesh.geometry);
      mesh.removeFromParent();
    }
  }
  root.traverse(node => { if (node instanceof THREE.Mesh) removed.delete(node.geometry); });
  for (const geometry of removed) geometry.dispose();
}
