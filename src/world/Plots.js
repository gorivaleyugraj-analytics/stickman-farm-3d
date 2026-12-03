import * as THREE from 'three';

import { WHEAT } from '../farming/wheat.js';
import { CropView } from './CropView.js';
import { PlotEffects } from './PlotEffects.js';
import { PLOT_SIZE, createPlotLayout } from './layout.js';
import { COLORS, flatMaterial } from './materials.js';
import {
  UNIT_BOX,
  UNIT_CONE,
  createInstances,
} from './primitives.js';

const LOCK_SHACKLE = new THREE.TorusGeometry(0.065, 0.018, 4, 8, Math.PI);

const HIGHLIGHT_TONES = {
  ready: 0x9bd66b,
  harvest: 0xffd166,
  locked: 0xff8a5c,
  warning: 0xffb066,
  wait: 0x9bd66b,
};

const DRY_SOIL = new THREE.Color(0x5b3f2a);
const WET_SOIL = new THREE.Color(0x3a2719);
const TINT = new THREE.Color();

const GRASS_TUFT_POSITIONS = [
  [-0.82, -0.7, 0.16],
  [-0.55, -0.18, -0.12],
  [-0.86, 0.52, 0.1],
  [-0.22, 0.74, 0.22],
  [0.18, -0.76, -0.18],
  [0.66, -0.36, 0.14],
  [0.82, 0.62, -0.1],
  [0.36, 0.14, 0.2],
];

function tuftItems() {
  return GRASS_TUFT_POSITIONS.map(([x, z, tilt], index) => ({
    x,
    y: 0.26,
    z,
    sx: 0.1,
    sy: 0.22 + (index % 3) * 0.05,
    sz: 0.1,
    rz: tilt,
    color: index % 2 === 0 ? COLORS.leaf : COLORS.leafLight,
  }));
}

/** Farm plot visuals derived from the authoritative FarmSystem state. */
export class Plots {
  constructor({ farm } = {}) {
    this.group = new THREE.Group();
    this.group.name = 'plots';
    this.farm = farm ?? null;
    this.plots = farm ? farm.getPlots() : createPlotLayout();
    this.cropConfig = farm?.config ?? WHEAT;
    this.tiles = new Map();
    this.baseMeshes = [];
    this.signMeshes = [];
    this.weedMeshes = [];
    this.targetId = null;
    this.targetTone = null;
    this.highlightTime = 0;

    this.addBases();
    this.addBorders();
    this.ensureTiles();
    this.buildLockedSigns();
    this.buildLockedGrass();
    this.addHighlight();

    this.effects = new PlotEffects();
    this.group.add(this.effects.group);

    this.syncAll();
  }

  removeMeshes(meshes) {
    for (const mesh of meshes) {
      this.group.remove(mesh);
      mesh.dispose?.();
    }

    meshes.length = 0;
  }

  addBases() {
    this.buildBases();
  }

  buildBases() {
    this.removeMeshes(this.baseMeshes);

    const unlocked = this.plots.filter((plot) => plot.unlocked);
    const locked = this.plots.filter((plot) => !plot.unlocked);

    const makeBase = (plots, material, name) => {
      if (plots.length === 0) {
        return;
      }

      const mesh = createInstances(
        UNIT_BOX,
        material,
        plots.map((plot) => ({
          x: plot.x,
          y: 0.08,
          z: plot.z,
          sx: PLOT_SIZE,
          sy: 0.16,
          sz: PLOT_SIZE,
        })),
      );
      mesh.name = name;
      this.baseMeshes.push(mesh);
      this.group.add(mesh);
    };

    makeBase(unlocked, flatMaterial(COLORS.soil), 'unlocked-plot-soil');
    makeBase(locked, flatMaterial(COLORS.soilLocked), 'locked-plot-soil');
  }

  addBorders() {
    const items = [];
    const half = PLOT_SIZE / 2;
    const railLength = PLOT_SIZE + 0.14;

    for (const plot of this.plots) {
      items.push({
        x: plot.x,
        y: 0.2,
        z: plot.z - half,
        sx: railLength,
        sy: 0.14,
        sz: 0.1,
      });
      items.push({
        x: plot.x,
        y: 0.2,
        z: plot.z + half,
        sx: railLength,
        sy: 0.14,
        sz: 0.1,
      });
      items.push({
        x: plot.x - half,
        y: 0.2,
        z: plot.z,
        sx: 0.1,
        sy: 0.14,
        sz: railLength,
      });
      items.push({
        x: plot.x + half,
        y: 0.2,
        z: plot.z,
        sx: 0.1,
        sy: 0.14,
        sz: railLength,
      });
    }

    const mesh = createInstances(UNIT_BOX, flatMaterial(COLORS.wood), items);
    mesh.name = 'plot-borders';
    this.group.add(mesh);
  }

  ensureTiles() {
    for (const plot of this.plots) {
      if (plot.unlocked && !this.tiles.has(plot.id)) {
        this.createTile(plot);
      }
    }
  }

  createTile(plot) {
    const tufts = tuftItems();
    const group = new THREE.Group();
    group.name = plot.id;
    group.position.set(plot.x, 0, plot.z);

    const material = new THREE.MeshLambertMaterial({
      color: COLORS.grass,
      flatShading: true,
    });
    const top = new THREE.Mesh(UNIT_BOX, material);
    top.position.y = 0.166;
    top.scale.set(PLOT_SIZE - 0.02, 0.016, PLOT_SIZE - 0.02);
    top.name = 'plot-top';

    const tuftMesh = createInstances(UNIT_CONE, flatMaterial(0xffffff), tufts);
    tuftMesh.name = 'plot-grass-tufts';

    const furrowItems = [-0.65, 0, 0.65].map((offset) => ({
      x: offset,
      y: 0.186,
      z: 0,
      sx: 0.24,
      sy: 0.05,
      sz: PLOT_SIZE - 0.4,
    }));
    const furrowMesh = createInstances(
      UNIT_BOX,
      flatMaterial(COLORS.furrow),
      furrowItems,
    );
    furrowMesh.name = 'plot-furrows';

    const crop = new CropView(this.cropConfig);
    crop.setPosition(0, 0.176, 0);

    group.add(top, tuftMesh, furrowMesh, crop.group);
    this.group.add(group);

    this.tiles.set(plot.id, {
      plot,
      group,
      top,
      material,
      tufts: tuftMesh,
      furrows: furrowMesh,
      crop,
      state: null,
      stageIndex: -1,
      moistureBucket: -1,
    });
  }

  refreshLayout() {
    this.buildBases();
    this.buildLockedSigns();
    this.buildLockedGrass();
    this.removeLockedTiles();
    this.ensureTiles();
    this.syncAll();
  }

  /** Removes tiles for plots that are locked again after a reset or load. */
  removeLockedTiles() {
    for (const [id, tile] of this.tiles) {
      if (tile.plot.unlocked) {
        continue;
      }

      this.group.remove(tile.group);

      // The soil top material is created per tile, so this tile owns it.
      // Tufts and furrows use cached materials from flatMaterial(); those are
      // shared with other tiles, props and crops and must never be disposed
      // here. Disposing the instanced meshes only releases their own instance
      // buffers, not the shared geometry or material.
      tile.material?.dispose();
      tile.tufts?.dispose?.();
      tile.furrows?.dispose?.();
      this.tiles.delete(id);
    }
  }

  buildLockedSigns() {
    this.removeMeshes(this.signMeshes);

    const locked = this.plots.filter((plot) => !plot.unlocked);

    if (locked.length === 0) {
      return;
    }

    const postItems = [];
    const boardItems = [];
    const lockItems = [];
    const shackleItems = [];

    for (const plot of locked) {
      const x = plot.x + 0.76;
      const z = plot.z + 0.8;

      postItems.push({ x, y: 0.55, z, sx: 0.07, sy: 0.9, sz: 0.07 });
      boardItems.push({ x, y: 0.88, z, sx: 0.52, sy: 0.3, sz: 0.06 });
      lockItems.push({ x, y: 0.86, z: z + 0.045, sx: 0.16, sy: 0.13, sz: 0.05 });
      shackleItems.push({ x, y: 0.94, z: z + 0.045 });
    }

    const postMesh = createInstances(UNIT_BOX, flatMaterial(COLORS.woodDark), postItems);
    postMesh.name = 'locked-sign-posts';
    this.signMeshes.push(postMesh);
    this.group.add(postMesh);

    const boardMesh = createInstances(UNIT_BOX, flatMaterial(COLORS.woodLight), boardItems);
    boardMesh.name = 'locked-sign-boards';
    this.signMeshes.push(boardMesh);
    this.group.add(boardMesh);

    const lockMesh = createInstances(UNIT_BOX, flatMaterial(COLORS.metal), lockItems);
    lockMesh.name = 'locked-sign-locks';
    this.signMeshes.push(lockMesh);
    this.group.add(lockMesh);

    const shackleMesh = createInstances(
      LOCK_SHACKLE,
      flatMaterial(COLORS.metal),
      shackleItems,
    );
    shackleMesh.name = 'locked-sign-shackles';
    this.signMeshes.push(shackleMesh);
    this.group.add(shackleMesh);
  }

  buildLockedGrass() {
    this.removeMeshes(this.weedMeshes);

    const items = [];

    for (const plot of this.plots.filter((entry) => !entry.unlocked)) {
      items.push({
        x: plot.x - 0.45,
        y: 0.24,
        z: plot.z - 0.2,
        sx: 0.1,
        sy: 0.26,
        sz: 0.1,
        rz: 0.15,
        color: COLORS.leafDark,
      });
      items.push({
        x: plot.x - 0.28,
        y: 0.21,
        z: plot.z - 0.32,
        sx: 0.08,
        sy: 0.19,
        sz: 0.08,
        rz: -0.2,
        color: COLORS.leaf,
      });
    }

    if (items.length === 0) {
      return;
    }

    const mesh = createInstances(UNIT_CONE, flatMaterial(0xffffff), items);
    mesh.name = 'locked-plot-weeds';
    this.weedMeshes.push(mesh);
    this.group.add(mesh);
  }

  addHighlight() {
    this.highlight = new THREE.Group();
    this.highlight.name = 'plot-highlight';
    this.highlight.visible = false;

    this.highlightMaterial = new THREE.MeshBasicMaterial({
      color: HIGHLIGHT_TONES.ready,
      transparent: true,
      opacity: 0.85,
      depthWrite: false,
    });

    const size = PLOT_SIZE + 0.3;
    const bar = 0.07;
    const bars = [
      { x: 0, z: -size / 2, sx: size, sz: bar },
      { x: 0, z: size / 2, sx: size, sz: bar },
      { x: -size / 2, z: 0, sx: bar, sz: size },
      { x: size / 2, z: 0, sx: bar, sz: size },
    ];

    for (const item of bars) {
      const mesh = new THREE.Mesh(UNIT_BOX, this.highlightMaterial);
      mesh.position.set(item.x, 0.245, item.z);
      mesh.scale.set(item.sx, 0.03, item.sz);
      this.highlight.add(mesh);
    }

    this.group.add(this.highlight);
  }

  syncPlot(plot) {
    if (!plot || !plot.unlocked) {
      return;
    }

    let tile = this.tiles.get(plot.id);

    if (!tile) {
      this.createTile(plot);
      tile = this.tiles.get(plot.id);
    }

    if (!tile) {
      return;
    }

    tile.group.visible = true;
    const moistureBucket = Math.round(plot.moisture * 8);

    if (
      tile.state === plot.state &&
      tile.stageIndex === plot.stageIndex &&
      tile.moistureBucket === moistureBucket
    ) {
      return;
    }

    tile.state = plot.state;
    tile.stageIndex = plot.stageIndex;
    tile.moistureBucket = moistureBucket;

    const isGrass = plot.state === 'grass';
    const isPloughed = plot.state !== 'grass';

    tile.tufts.visible = isGrass;
    tile.furrows.visible = isPloughed;

    if (isGrass) {
      tile.material.color.set(COLORS.grass);
    } else {
      TINT.copy(DRY_SOIL).lerp(WET_SOIL, moistureBucket / 8);
      tile.material.color.copy(TINT);
    }

    tile.crop.update(plot);
  }

  syncAll() {
    if (!this.farm) {
      return;
    }

    for (const plot of this.farm.getPlots()) {
      this.syncPlot(plot);
    }
  }

  setTarget(plot, tone = 'ready') {
    const id = plot?.id ?? null;

    if (id === this.targetId && tone === this.targetTone) {
      return;
    }

    this.targetId = id;
    this.targetTone = tone;
    this.highlight.visible = Boolean(plot);

    if (!plot) {
      return;
    }

    this.highlight.position.set(plot.x, 0, plot.z);
    this.highlightMaterial.color.set(HIGHLIGHT_TONES[tone] ?? HIGHLIGHT_TONES.ready);
  }

  playEffect(type, plot) {
    this.effects.spawn(type, plot);
  }

  update(deltaSeconds) {
    this.effects.update(deltaSeconds);

    if (this.farm) {
      for (const tile of this.tiles.values()) {
        this.syncPlot(tile.plot);
      }
    }

    if (this.highlight.visible) {
      this.highlightTime += deltaSeconds;
      const pulse = 1 + Math.sin(this.highlightTime * 5) * 0.035;
      this.highlight.scale.set(pulse, 1, pulse);
    }
  }
}
