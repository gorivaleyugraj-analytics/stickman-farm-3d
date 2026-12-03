import * as THREE from 'three';

import { createSeededRandom } from '../core/random.js';
import { FARM, GRID_HALF } from './layout.js';
import { COLORS, flatMaterial } from './materials.js';
import {
  UNIT_CONE,
  UNIT_DODECAHEDRON,
  createInstances,
} from './primitives.js';
import { getTerrainHeight } from './terrainHeight.js';

const GRASS_COLORS = [COLORS.grassLight, COLORS.grass, COLORS.grassDark];
const STONE_COLORS = [COLORS.stone, COLORS.stoneDark, 0x9a9a90];

function isClearOfFeatures(x, z) {
  const inPlotArea =
    Math.abs(x) < GRID_HALF + 1.2 &&
    Math.abs(z) < GRID_HALF + 1.2;
  const inBarnArea =
    Math.abs(x) < 4.4 &&
    z < -6.6 &&
    z > FARM.fence.minZ;
  const onEntrancePath = Math.abs(x) < 1.5 && z > 5.5;

  return !inPlotArea && !inBarnArea && !onEntrancePath;
}

export class Props {
  constructor() {
    this.group = new THREE.Group();
    this.group.name = 'props';
    this.createGrass();
    this.createRocks();
  }

  createGrass() {
    const random = createSeededRandom(0x51f15e);
    const items = [];
    let attempts = 0;

    while (items.length < 300 && attempts < 1200) {
      attempts += 1;

      const x = -10.9 + random() * 21.8;
      const z = -12.3 + random() * 22.1;

      if (!isClearOfFeatures(x, z)) {
        continue;
      }

      const height = 0.28 + random() * 0.38;
      const color = GRASS_COLORS[Math.floor(random() * GRASS_COLORS.length)];

      items.push({
        x,
        y: height / 2,
        z,
        sx: 0.075,
        sy: height,
        sz: 0.075,
        rz: (random() - 0.5) * 0.2,
        color,
      });

      if (random() > 0.45) {
        items.push({
          x: x + (random() - 0.5) * 0.18,
          y: height * 0.34,
          z: z + (random() - 0.5) * 0.18,
          sx: 0.055,
          sy: height * 0.68,
          sz: 0.055,
          rz: (random() - 0.5) * 0.3,
          color,
        });
      }
    }

    const mesh = createInstances(UNIT_CONE, flatMaterial(0xffffff), items);
    mesh.name = 'grass-tufts';
    this.group.add(mesh);
  }

  createRocks() {
    const random = createSeededRandom(0xbadc0de);
    const spots = [
      [-13.6, 4.4, 0.52],
      [-12.9, -3.6, 0.4],
      [13.2, 6.2, 0.46],
      [12.7, -5.1, 0.35],
      [-12.1, 9.7, 0.34],
      [12.2, 9.3, 0.42],
      [-9.9, 10.4, 0.3],
      [8.6, 10.8, 0.36],
      [-10.6, -9.8, 0.32],
      [10.7, -10.4, 0.38],
      [-5.6, -14.8, 0.55],
      [5.4, -15.1, 0.48],
      [14.9, 13.8, 0.4],
      [-15.2, 13.4, 0.36],
    ];

    const items = spots.map(([x, z, scale], index) => ({
      x,
      y: getTerrainHeight(x, z) + scale * 0.42,
      z,
      sx: scale * (0.9 + random() * 0.35),
      sy: scale * (0.55 + random() * 0.25),
      sz: scale * (0.9 + random() * 0.35),
      rx: random() * 0.4,
      ry: random() * Math.PI,
      rz: random() * 0.4,
      color: STONE_COLORS[index % STONE_COLORS.length],
    }));

    const mesh = createInstances(UNIT_DODECAHEDRON, flatMaterial(0xffffff), items);
    mesh.name = 'rocks';
    this.group.add(mesh);
  }
}
