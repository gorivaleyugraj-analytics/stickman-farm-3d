import * as THREE from 'three';

import { COLORS, contactShadowMaterial, flatMaterial } from './materials.js';
import {
  UNIT_CIRCLE,
  UNIT_CYLINDER,
  UNIT_ICOSAHEDRON,
  createInstances,
} from './primitives.js';
import { getTerrainHeight } from './terrainHeight.js';

const TREE_POSITIONS = [
  [-16.5, -22, 1.0],
  [-22, -14, 0.9],
  [-20, -4, 1.15],
  [-18.5, 7, 0.95],
  [-16, 16, 1.1],
  [-8, 19, 0.9],
  [2, 20, 1.05],
  [11, 18, 0.9],
  [18, 13, 1.1],
  [20, 3, 0.95],
  [19, -7, 1.15],
  [17, -17, 0.9],
  [8, -20, 1.05],
  [-3, -21, 0.85],
  [-12, -19, 1.0],
  [-24, 4, 0.85],
  [24, 10, 0.9],
  [23, -16, 0.85],
  [-23, -20, 0.8],
];

const LEAF_COLORS = [COLORS.leaf, COLORS.leafLight, COLORS.leafDark];

export class Trees {
  constructor() {
    this.group = new THREE.Group();
    this.group.name = 'trees';

    const trunks = [];
    const foliage = [];
    const shadows = [];

    TREE_POSITIONS.forEach(([x, z, size], index) => {
      const groundY = getTerrainHeight(x, z);
      const trunkHeight = (1.7 + (index % 5) * 0.16) * size;
      const radius = (0.95 + (index % 4) * 0.1) * size;
      const trunkRadius = 0.16 * size;

      trunks.push({
        x,
        y: groundY + trunkHeight / 2,
        z,
        sx: trunkRadius,
        sy: trunkHeight,
        sz: trunkRadius,
      });

      const layers = [
        { y: trunkHeight + 0.1, scale: radius, dx: 0, dz: 0 },
        { y: trunkHeight + 0.72, scale: radius * 0.78, dx: radius * 0.28, dz: -radius * 0.16 },
        { y: trunkHeight + 1.2, scale: radius * 0.54, dx: -radius * 0.16, dz: radius * 0.12 },
      ];

      layers.forEach((layer, layerIndex) => {
        foliage.push({
          x: x + layer.dx,
          y: groundY + layer.y,
          z: z + layer.dz,
          sx: layer.scale,
          sy: layer.scale * 0.92,
          sz: layer.scale,
          color: LEAF_COLORS[(index + layerIndex) % LEAF_COLORS.length],
        });
      });

      shadows.push({
        x,
        y: groundY + 0.018,
        z,
        sx: radius * 1.5,
        sy: radius * 1.5,
        sz: 1,
        rx: -Math.PI / 2,
      });
    });

    const trunkMesh = createInstances(
      UNIT_CYLINDER,
      flatMaterial(COLORS.woodDark),
      trunks,
    );
    trunkMesh.name = 'tree-trunks';
    this.group.add(trunkMesh);

    const foliageMesh = createInstances(
      UNIT_ICOSAHEDRON,
      flatMaterial(0xffffff),
      foliage,
    );
    foliageMesh.name = 'tree-foliage';
    this.group.add(foliageMesh);

    const shadowMesh = createInstances(
      UNIT_CIRCLE,
      contactShadowMaterial,
      shadows,
    );
    shadowMesh.name = 'tree-shadows';
    this.group.add(shadowMesh);
  }
}
