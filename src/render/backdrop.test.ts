import * as THREE from "three";
import { describe, expect, it } from "vitest";
import { createBackdrop } from "./backdrop";

const attributes = (root: THREE.Object3D): Array<{ name: string; data: ArrayLike<number> }> => {
  const found: Array<{ name: string; data: ArrayLike<number> }> = [];
  root.traverse((o) => {
    if (o instanceof THREE.Mesh) {
      for (const name of ["position", "color"]) {
        const a = o.geometry.getAttribute(name);
        if (a) found.push({ name, data: a.array });
      }
    }
  });
  return found;
};

describe("photo backdrop", () => {
  it("builds finite geometry and colours", () => {
    const backdrop = createBackdrop("wayshrine", 0xf2ede0);
    const all = attributes(backdrop.root);
    expect(all.length).toBeGreaterThan(10);
    for (const { name, data } of all) {
      expect(data.length, name).toBeGreaterThan(0);
      for (let i = 0; i < data.length; i++) if (!Number.isFinite(data[i]!)) throw new Error(`${name}[${i}] is not finite`);
    }
  });

  it("is the same for the same seed and different for another", () => {
    const sum = (seed: string): number => {
      let total = 0;
      for (const { name, data } of attributes(createBackdrop(seed, 0xf2ede0).root)) if (name === "position") for (let i = 0; i < data.length; i++) total += data[i]! * (i % 7 + 1);
      return total;
    };
    expect(sum("a")).toBe(sum("a"));
    expect(sum("a")).not.toBe(sum("b"));
  });

  it("follows the camera and stays inside its far plane", () => {
    const backdrop = createBackdrop("wayshrine", 0xf2ede0);
    const camera = new THREE.PerspectiveCamera(30, 1.6, 0.1, 300);
    camera.position.set(10, 3, -20);
    backdrop.update(camera, 300, 1);
    expect(backdrop.root.position.toArray()).toEqual([10, 3, -20]);
    let farthest = 0;
    backdrop.root.updateMatrixWorld(true);
    const v = new THREE.Vector3();
    backdrop.root.traverse((o) => {
      if (!(o instanceof THREE.Mesh)) return;
      const p = o.geometry.getAttribute("position");
      for (let i = 0; i < p.count; i++) farthest = Math.max(farthest, v.fromBufferAttribute(p, i).applyMatrix4(o.matrixWorld).distanceTo(camera.position));
    });
    expect(farthest).toBeLessThan(300);
  });
});
