import * as THREE from "three";
import { describe, expect, it } from "vitest";
import { batchLandmarkMeshes } from "./landmark-batches";

describe("landmark mesh batching", () => {
  it("merges compatible pieces in root space without moving collider or animated nodes", () => {
    const parent = new THREE.Group();
    parent.position.set(100, 1, -200);
    const root = new THREE.Group();
    parent.add(root);
    const wood = new THREE.MeshStandardMaterial();
    const timber = new THREE.BoxGeometry();
    timber.clearGroups();
    const left = new THREE.Mesh(timber, wood);
    left.position.x = -3;
    const right = new THREE.Mesh(timber, wood);
    right.position.x = 3;
    const animated = new THREE.Group();
    animated.name = "door";
    const moving = new THREE.Mesh(timber, wood);
    animated.add(moving);
    const collision = new THREE.Mesh(timber, wood);
    collision.userData.collisionRadius = 1;
    root.add(left, right, animated, collision);
    const clip = new THREE.AnimationClip("swing", 1, [
      new THREE.VectorKeyframeTrack("door.position", [0, 1], [0, 0, 0, 2, 0, 0]),
    ]);

    batchLandmarkMeshes(root, [], [clip]);
    expect(root.children).toHaveLength(3);
    expect(moving.parent).toBe(animated);
    expect(collision.parent).toBe(root);
    const merged = root.children.find(child => child !== animated && child !== collision) as THREE.Mesh;
    expect(merged.material).toBe(wood);
    expect(merged.geometry.index?.count).toBe(72);
    merged.geometry.computeBoundingBox();
    expect(merged.geometry.boundingBox?.min.x).toBe(-3.5);
    expect(merged.geometry.boundingBox?.max.x).toBe(3.5);
  });
});
