import * as THREE from 'three';

import { COLORS, flatMaterial } from './materials.js';
import { UNIT_BOX } from './primitives.js';

const PARTICLE_COUNT = 36;

const MATERIALS = {
  plough: flatMaterial(COLORS.dirtDark),
  plant: flatMaterial(COLORS.cropGreen),
  water: flatMaterial(COLORS.water),
  harvest: flatMaterial(COLORS.cropGold),
  unlock: flatMaterial(COLORS.cropGold),
};

const GRAVITY = {
  plough: 2.4,
  plant: 1.6,
  water: -7,
  harvest: -1.8,
  unlock: 0.8,
};

const LIFETIME = {
  plough: 0.55,
  plant: 0.5,
  water: 0.7,
  harvest: 0.9,
  unlock: 1,
};

/**
 * Small pooled particle burst used as feedback for farm actions. Meshes are
 * created once and recycled, so repeated actions allocate nothing.
 */
export class PlotEffects {
  constructor() {
    this.group = new THREE.Group();
    this.group.name = 'plot-effects';
    this.particles = [];
    this.cursor = 0;
    this.counter = 0;

    for (let i = 0; i < PARTICLE_COUNT; i += 1) {
      const mesh = new THREE.Mesh(UNIT_BOX, MATERIALS.plough);
      mesh.visible = false;
      this.group.add(mesh);
      this.particles.push({
        mesh,
        life: 0,
        maxLife: 1,
        vx: 0,
        vy: 0,
        vz: 0,
        spin: 0,
        scale: 0.1,
      });
    }
  }

  spawn(type, plot) {
    const material = MATERIALS[type] ?? MATERIALS.plough;
    const gravity = GRAVITY[type] ?? 2;
    const lifetime = LIFETIME[type] ?? 0.6;
    const count = type === 'water' ? 12 : type === 'unlock' ? 16 : 10;

    for (let i = 0; i < count; i += 1) {
      const particle = this.particles[this.cursor];
      this.cursor = (this.cursor + 1) % this.particles.length;
      const seed = this.counter;
      this.counter += 1;

      const angle = (seed * 2.39996) % (Math.PI * 2);
      const radius = 0.25 + ((seed * 0.37) % 1) * 0.8;
      const lift = 0.35 + ((seed * 0.61) % 1) * 0.45;

      particle.mesh.material = material;
      particle.mesh.visible = true;
      particle.mesh.position.set(
        plot.x + Math.cos(angle) * radius,
        0.2 + (type === 'water' ? lift + 0.4 : lift),
        plot.z + Math.sin(angle) * radius,
      );
      particle.mesh.rotation.set(angle, angle * 1.7, angle * 0.6);
      particle.scale = type === 'water' ? 0.045 : 0.06 + ((seed * 0.29) % 1) * 0.06;
      particle.mesh.scale.setScalar(particle.scale);
      particle.maxLife = lifetime * (0.7 + ((seed * 0.43) % 1) * 0.5);
      particle.life = particle.maxLife;
      particle.vx = Math.cos(angle) * (type === 'water' ? 0.25 : 0.9);
      particle.vy = type === 'water' ? 0.4 : 1.1 + ((seed * 0.53) % 1) * 0.9;
      particle.vz = Math.sin(angle) * (type === 'water' ? 0.25 : 0.9);
      particle.spin = (seed % 2 === 0 ? 1 : -1) * (3 + (seed % 5));
      particle.gravity = gravity;
    }
  }

  update(deltaSeconds) {
    const dt = Math.min(Math.max(deltaSeconds, 0), 0.1);

    for (let i = 0; i < this.particles.length; i += 1) {
      const particle = this.particles[i];

      if (!particle.mesh.visible) {
        continue;
      }

      particle.life -= dt;

      if (particle.life <= 0) {
        particle.mesh.visible = false;
        continue;
      }

      particle.vy -= particle.gravity * dt;
      particle.mesh.position.x += particle.vx * dt;
      particle.mesh.position.y += particle.vy * dt;
      particle.mesh.position.z += particle.vz * dt;
      particle.mesh.rotation.y += particle.spin * dt;

      const fade = particle.life / particle.maxLife;
      particle.mesh.scale.setScalar(particle.scale * Math.max(fade, 0.15));
    }
  }
}
