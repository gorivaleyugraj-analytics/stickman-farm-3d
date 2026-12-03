import * as THREE from 'three';

import { FARM } from './layout.js';
import { COLORS, flatMaterial } from './materials.js';
import { UNIT_BOX, createInstances } from './primitives.js';

export class Fence {
  constructor() {
    this.group = new THREE.Group();
    this.group.name = 'fence';

    const posts = [];
    const rails = [];
    const { minX, maxX, minZ, maxZ, gateHalfWidth } = FARM.fence;

    const addPost = (x, z, height = 1.12, thickness = 0.14) => {
      posts.push({
        x,
        y: height / 2,
        z,
        sx: thickness,
        sy: height,
        sz: thickness,
      });
    };

    const addRun = (x1, z1, x2, z2) => {
      const length = Math.hypot(x2 - x1, z2 - z1);
      const segments = Math.max(1, Math.round(length / 2));
      const alongX = Math.abs(x2 - x1) >= Math.abs(z2 - z1);

      for (let i = 0; i <= segments; i += 1) {
        const t = i / segments;
        addPost(
          x1 + (x2 - x1) * t,
          z1 + (z2 - z1) * t,
        );
      }

      for (let i = 0; i < segments; i += 1) {
        const startT = i / segments;
        const endT = (i + 1) / segments;
        const startX = x1 + (x2 - x1) * startT;
        const startZ = z1 + (z2 - z1) * startT;
        const endX = x1 + (x2 - x1) * endT;
        const endZ = z1 + (z2 - z1) * endT;
        const segmentLength = Math.hypot(endX - startX, endZ - startZ);

        for (const height of [0.42, 0.82]) {
          rails.push({
            x: (startX + endX) / 2,
            y: height,
            z: (startZ + endZ) / 2,
            sx: alongX ? segmentLength : 0.09,
            sy: 0.09,
            sz: alongX ? 0.09 : segmentLength,
          });
        }
      }
    };

    addRun(minX, minZ, maxX, minZ);
    addRun(minX, minZ, minX, maxZ);
    addRun(maxX, minZ, maxX, maxZ);
    addRun(minX, maxZ, -gateHalfWidth, maxZ);
    addRun(gateHalfWidth, maxZ, maxX, maxZ);

    addPost(-gateHalfWidth, maxZ, 1.5, 0.2);
    addPost(gateHalfWidth, maxZ, 1.5, 0.2);

    const postMesh = createInstances(UNIT_BOX, flatMaterial(COLORS.woodDark), posts);
    postMesh.name = 'fence-posts';
    this.group.add(postMesh);

    const railMesh = createInstances(UNIT_BOX, flatMaterial(COLORS.wood), rails);
    railMesh.name = 'fence-rails';
    this.group.add(railMesh);
  }
}
