import * as THREE from 'three';

import { Barn } from './Barn.js';
import { Fence } from './Fence.js';
import { LightingRig } from './LightingRig.js';
import { Plots } from './Plots.js';
import { Props } from './Props.js';
import { Sky } from './Sky.js';
import { Terrain } from './Terrain.js';
import { Trees } from './Trees.js';
import { windowMaterial } from './materials.js';

/** Builds the static farm world and owns its scene graph. */
export class World {
  constructor({ farm, scene = null } = {}) {
    this.scene = scene;
    this.group = new THREE.Group();
    this.group.name = 'farm-world';

    this.lighting = new LightingRig();
    this.terrain = new Terrain();
    this.plotsView = new Plots({ farm });
    this.barn = new Barn();
    this.fence = new Fence();
    this.trees = new Trees();
    this.props = new Props();
    this.sky = new Sky();

    this.plots = this.plotsView.plots;

    this.group.add(
      this.lighting.group,
      this.terrain.group,
      this.plotsView.group,
      this.barn.group,
      this.fence.group,
      this.trees.group,
      this.props.group,
      this.sky.group,
    );
  }

  syncPlot(plot) {
    this.plotsView.syncPlot(plot);
  }

  syncAllPlots() {
    this.plotsView.syncAll();
  }

  /** Rebuilds locked-plot decor and adds tiles for newly unlocked plots. */
  refreshPlots() {
    this.plotsView.refreshLayout();
  }

  /** Applies sky, fog, window glow and light values from the day/night state. */
  applyDayNight(lighting) {
    if (!lighting) {
      return;
    }

    this.sky.apply(lighting);
    this.lighting.apply(lighting);
    windowMaterial.emissiveIntensity = lighting.windowGlow;

    if (this.scene?.fog) {
      this.scene.fog.color.setHex(lighting.fog);
    }

    if (this.scene?.background?.setHex) {
      this.scene.background.setHex(lighting.fog);
    }
  }

  setPlotTarget(plot, tone) {
    this.plotsView.setTarget(plot, tone);
  }

  playPlotEffect(type, plot) {
    this.plotsView.playEffect(type, plot);
  }

  update(deltaSeconds) {
    this.sky.update(deltaSeconds);
    this.plotsView.update(deltaSeconds);
  }

  dispose() {
    const geometries = new Set();
    const materials = new Set();

    this.group.traverse((object) => {
      if (!object.isMesh && !object.isPoints) {
        return;
      }

      geometries.add(object.geometry);
      const objectMaterials = Array.isArray(object.material)
        ? object.material
        : [object.material];
      objectMaterials.forEach((material) => materials.add(material));
    });

    geometries.forEach((geometry) => geometry.dispose());
    materials.forEach((material) => material.dispose());
  }
}
