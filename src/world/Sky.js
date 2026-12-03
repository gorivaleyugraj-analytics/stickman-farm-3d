import * as THREE from 'three';

import { COLORS } from './materials.js';
import { createInstances, UNIT_ICOSAHEDRON } from './primitives.js';

const SKY_RADIUS = 120;
const STAR_COUNT = 160;
const FIREFLY_COUNT = 26;

const cloudMaterial = new THREE.MeshLambertMaterial({
  color: COLORS.cloud,
  emissive: 0x8899aa,
  emissiveIntensity: 0.18,
  flatShading: true,
});

export class Sky {
  constructor() {
    this.group = new THREE.Group();
    this.group.name = 'sky';

    this.domeTopColor = new THREE.Color();
    this.domeHorizonColor = new THREE.Color();
    this.lastDomeHour = null;
    this.starStrength = 0;
    this.fireflyStrength = 0;
    this.fireflyTime = 0;

    this.group.add(this.createDome());
    this.group.add(this.createSun());
    this.group.add(this.createMoon());
    this.group.add(this.createStars());
    this.group.add(this.createFireflies());

    this.clouds = this.createClouds();
    this.group.add(this.clouds);
  }

  createDome() {
    const geometry = new THREE.SphereGeometry(SKY_RADIUS, 24, 12);
    const positions = geometry.attributes.position;
    const colors = [];
    const blends = new Float32Array(positions.count);
    const top = new THREE.Color(COLORS.skyTop);
    const horizon = new THREE.Color(COLORS.skyHorizon);
    const color = new THREE.Color();

    for (let i = 0; i < positions.count; i += 1) {
      const normalizedY = positions.getY(i) / SKY_RADIUS;
      const blend = THREE.MathUtils.smoothstep(normalizedY, 0, 0.65);

      blends[i] = blend;
      color.copy(horizon).lerp(top, blend);
      colors.push(color.r, color.g, color.b);
    }

    this.skyBlends = blends;

    const attribute = new THREE.Float32BufferAttribute(colors, 3);
    geometry.setAttribute('color', attribute);
    this.domeColors = attribute;

    const material = new THREE.MeshBasicMaterial({
      vertexColors: true,
      side: THREE.BackSide,
      depthWrite: false,
      fog: false,
    });
    const dome = new THREE.Mesh(geometry, material);
    dome.name = 'sky-dome';
    dome.renderOrder = -1000;
    dome.frustumCulled = false;

    return dome;
  }

  createSun() {
    const geometry = new THREE.SphereGeometry(3, 12, 8);
    this.sunMaterial = new THREE.MeshBasicMaterial({
      color: COLORS.sun,
      fog: false,
    });
    this.sun = new THREE.Mesh(geometry, this.sunMaterial);
    this.sun.name = 'sun';
    this.sun.position.set(52, 48, 44);

    return this.sun;
  }

  createMoon() {
    const geometry = new THREE.SphereGeometry(2.4, 12, 8);
    this.moonMaterial = new THREE.MeshBasicMaterial({
      color: 0xdfe8ff,
      fog: false,
    });
    this.moon = new THREE.Mesh(geometry, this.moonMaterial);
    this.moon.name = 'moon';
    this.moon.visible = false;

    return this.moon;
  }

  createStars() {
    const positions = new Float32Array(STAR_COUNT * 3);

    for (let i = 0; i < STAR_COUNT; i += 1) {
      const angle = i * 2.399963;
      const height = 0.18 + ((i * 0.61803398875) % 1) * 0.82;
      const radius = Math.sqrt(1 - height * height);

      positions[i * 3] = Math.cos(angle) * radius * 110;
      positions[i * 3 + 1] = height * 110;
      positions[i * 3 + 2] = Math.sin(angle) * radius * 110;
    }

    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));

    this.starsMaterial = new THREE.PointsMaterial({
      color: 0xffffff,
      size: 0.55,
      sizeAttenuation: true,
      transparent: true,
      opacity: 0,
      depthWrite: false,
      fog: false,
    });

    this.stars = new THREE.Points(geometry, this.starsMaterial);
    this.stars.name = 'stars';
    this.stars.renderOrder = -900;
    this.stars.frustumCulled = false;
    this.stars.visible = false;

    return this.stars;
  }

  createFireflies() {
    this.fireflyBase = new Float32Array(FIREFLY_COUNT * 3);
    this.fireflyPhases = new Float32Array(FIREFLY_COUNT);

    const positions = new Float32Array(FIREFLY_COUNT * 3);

    for (let i = 0; i < FIREFLY_COUNT; i += 1) {
      const angle = i * 2.399963;
      const radius = 2.5 + ((i * 0.37) % 1) * 6.5;

      this.fireflyBase[i * 3] = Math.cos(angle) * radius;
      this.fireflyBase[i * 3 + 1] = 0.55 + ((i * 0.53) % 1) * 1.15;
      this.fireflyBase[i * 3 + 2] = Math.sin(angle) * radius * 0.8 - 0.5;
      this.fireflyPhases[i] = i * 1.7;
    }

    positions.set(this.fireflyBase);

    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    this.fireflyPositions = geometry.attributes.position;

    this.firefliesMaterial = new THREE.PointsMaterial({
      color: 0xffe38a,
      size: 0.24,
      sizeAttenuation: true,
      transparent: true,
      opacity: 0,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      fog: false,
    });

    this.fireflies = new THREE.Points(geometry, this.firefliesMaterial);
    this.fireflies.name = 'fireflies';
    this.fireflies.frustumCulled = false;
    this.fireflies.visible = false;

    return this.fireflies;
  }

  createClouds() {
    const items = [
      [-38, 28, -52, 4.2],
      [-34, 27, -50, 3.1],
      [-42, 26, -47, 2.8],
      [34, 31, -46, 3.8],
      [39, 30, -42, 2.7],
      [30, 29, -40, 2.5],
      [-14, 33, -66, 3.4],
      [-9, 31, -64, 2.6],
      [55, 26, 12, 3.2],
      [60, 27, 8, 2.4],
    ];

    const mesh = createInstances(
      UNIT_ICOSAHEDRON,
      cloudMaterial,
      items.map(([x, y, z, scale]) => ({
        x,
        y,
        z,
        sx: scale,
        sy: scale * 0.55,
        sz: scale * 0.7,
      })),
    );
    mesh.name = 'clouds';
    mesh.frustumCulled = false;

    return mesh;
  }

  /** Applies the interpolated day/night lighting state. */
  apply(lighting) {
    if (!lighting) {
      return;
    }

    this.updateDome(lighting);

    this.sun.visible = lighting.sunVisible;
    this.sun.position.set(lighting.sunX, lighting.sunY, lighting.sunZ);
    this.sunMaterial.color.setHex(lighting.sunColor);

    this.moon.visible = lighting.moonVisible;
    this.moon.position.set(lighting.moonX, lighting.moonY, lighting.moonZ);

    cloudMaterial.color.setHex(lighting.cloud);

    this.starStrength = lighting.starOpacity;
    this.stars.visible = lighting.starOpacity > 0.01;
    this.starsMaterial.opacity = lighting.starOpacity * 0.85;

    this.fireflyStrength = lighting.firefly;
    this.fireflies.visible = lighting.firefly > 0.02;
    this.firefliesMaterial.opacity = lighting.firefly * 0.8;
  }

  updateDome(lighting) {
    if (
      this.lastDomeHour !== null &&
      Math.abs(lighting.hour - this.lastDomeHour) < 0.02
    ) {
      return;
    }

    this.lastDomeHour = lighting.hour;
    this.domeTopColor.setHex(lighting.skyTop);
    this.domeHorizonColor.setHex(lighting.skyHorizon);

    const top = this.domeTopColor;
    const horizon = this.domeHorizonColor;
    const array = this.domeColors.array;

    for (let i = 0; i < this.skyBlends.length; i += 1) {
      const blend = this.skyBlends[i];
      const index = i * 3;

      array[index] = horizon.r + (top.r - horizon.r) * blend;
      array[index + 1] = horizon.g + (top.g - horizon.g) * blend;
      array[index + 2] = horizon.b + (top.b - horizon.b) * blend;
    }

    this.domeColors.needsUpdate = true;
  }

  update(deltaSeconds) {
    const dt = Math.max(0, deltaSeconds);

    this.clouds.rotation.y += dt * 0.004;

    if (this.stars.visible) {
      this.stars.rotation.y += dt * 0.002;
    }

    if (!this.fireflies.visible) {
      return;
    }

    this.fireflyTime += dt;
    const time = this.fireflyTime;
    const positions = this.fireflyPositions.array;

    for (let i = 0; i < FIREFLY_COUNT; i += 1) {
      const index = i * 3;
      const phase = this.fireflyPhases[i];

      positions[index] =
        this.fireflyBase[index] + Math.sin(time * 0.6 + phase) * 0.45;
      positions[index + 1] =
        this.fireflyBase[index + 1] +
        Math.sin(time * 1.2 + phase * 1.7) * 0.25;
      positions[index + 2] =
        this.fireflyBase[index + 2] + Math.cos(time * 0.5 + phase) * 0.45;
    }

    this.fireflyPositions.needsUpdate = true;
    this.firefliesMaterial.opacity =
      this.fireflyStrength * (0.65 + Math.sin(time * 2.1) * 0.2);
  }
}
