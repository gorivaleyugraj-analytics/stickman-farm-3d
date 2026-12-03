import * as THREE from 'three';

/**
 * Ambient, sun and moon lights. Intensities and colours come from the pure
 * day/night state; no shadow maps are used on the mobile baseline.
 */
export class LightingRig {
  constructor() {
    this.group = new THREE.Group();
    this.group.name = 'lighting';

    this.hemisphere = new THREE.HemisphereLight(0xcdeaff, 0x3f6b2c, 1.25);
    this.group.add(this.hemisphere);

    this.sun = new THREE.DirectionalLight(0xfff1cf, 2.05);
    this.sun.position.set(24, 34, 20);
    this.group.add(this.sun);

    this.moon = new THREE.DirectionalLight(0x9db8ff, 0);
    this.moon.position.set(-24, 30, 16);
    this.group.add(this.moon);
  }

  apply(lighting) {
    if (!lighting) {
      return;
    }

    this.hemisphere.color.setHex(lighting.ambientSky);
    this.hemisphere.groundColor.setHex(lighting.ambientGround);
    this.hemisphere.intensity = lighting.ambientIntensity;

    this.sun.color.setHex(lighting.sunColor);
    this.sun.intensity = lighting.sunIntensity;
    this.sun.position.set(
      lighting.sunX,
      Math.max(lighting.sunY, 5),
      lighting.sunZ,
    );

    this.moon.intensity = lighting.moonIntensity;
    this.moon.position.set(
      lighting.moonX,
      Math.max(lighting.moonY, 5),
      lighting.moonZ,
    );
  }
}
