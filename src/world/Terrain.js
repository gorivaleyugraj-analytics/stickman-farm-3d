import * as THREE from 'three';

import { COLORS, flatMaterial } from './materials.js';
import {
  PATHS,
  PATH_THICKNESS,
  getPathCenterY,
} from './paths.js';
import { createBox } from './primitives.js';
import { FLAT_RADIUS, getTerrainHeight } from './terrainHeight.js';
import { smoothstep } from '../core/math.js';

const TERRAIN_SIZE = 140;
const TERRAIN_SEGMENTS = 42;

export class Terrain {
  constructor() {
    this.group = new THREE.Group();
    this.group.name = 'terrain';
    this.group.add(this.createGround());
    this.addPaths();
  }

  createGround() {
    const geometry = new THREE.PlaneGeometry(
      TERRAIN_SIZE,
      TERRAIN_SIZE,
      TERRAIN_SEGMENTS,
      TERRAIN_SEGMENTS,
    );
    geometry.rotateX(-Math.PI / 2);

    const positions = geometry.attributes.position;
    const colors = [];
    const baseColor = new THREE.Color(COLORS.grass);
    const lightColor = new THREE.Color(COLORS.grassLight);
    const darkColor = new THREE.Color(COLORS.grassDark);
    const color = new THREE.Color();

    for (let i = 0; i < positions.count; i += 1) {
      const x = positions.getX(i);
      const z = positions.getZ(i);
      const height = getTerrainHeight(x, z);
      const radius = Math.hypot(x, z);
      const noise =
        Math.sin(x * 0.31) * Math.cos(z * 0.27) * 0.5 +
        Math.sin((x + z) * 0.13) * 0.5;
      const hillTint = smoothstep(FLAT_RADIUS, FLAT_RADIUS + 24, radius);

      positions.setY(i, height);

      color.copy(baseColor);
      if (noise > 0) {
        color.lerp(lightColor, noise * 0.42 + hillTint * 0.12);
      } else {
        color.lerp(darkColor, -noise * 0.3);
      }

      colors.push(color.r, color.g, color.b);
    }

    geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
    geometry.computeVertexNormals();

    const material = new THREE.MeshLambertMaterial({
      vertexColors: true,
      flatShading: true,
    });
    const ground = new THREE.Mesh(geometry, material);
    ground.name = 'ground';
    ground.receiveShadow = true;

    return ground;
  }

  addPaths() {
    const dirt = flatMaterial(COLORS.dirt);
    const paleDirt = flatMaterial(COLORS.dirtDark);

    PATHS.forEach((path, index) => {
      const mesh = createBox(
        path.width,
        PATH_THICKNESS,
        path.depth,
        path.pale ? paleDirt : dirt,
        path.x,
        getPathCenterY(index),
        path.z,
      );
      mesh.name = 'dirt-path';
      mesh.receiveShadow = true;
      this.group.add(mesh);
    });
  }
}
