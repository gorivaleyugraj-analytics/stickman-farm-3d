import * as THREE from 'three';

import { FARM } from './layout.js';
import {
  COLORS,
  contactShadowMaterial,
  flatMaterial,
  gableMaterial,
  windowMaterial,
} from './materials.js';
import {
  UNIT_CIRCLE,
  UNIT_CYLINDER,
  createBox,
} from './primitives.js';

export class Barn {
  constructor() {
    this.group = new THREE.Group();
    this.group.name = 'barn';
    this.group.position.set(FARM.barn.x, 0, FARM.barn.z);

    this.addFoundation();
    this.addBody();
    this.addRoof();
    this.addDoor();
    this.addWindows();
    this.addLoft();
    this.addHayBales();
    this.addContactShadow();
  }

  addFoundation() {
    this.group.add(
      createBox(5.7, 0.22, 4.5, flatMaterial(COLORS.stoneDark), 0, 0.11, 0),
    );
    this.group.add(
      createBox(2.5, 0.12, 0.8, flatMaterial(COLORS.stone), 0, 0.06, 2.55),
    );
  }

  addBody() {
    this.group.add(
      createBox(5.4, 2.7, 4.2, flatMaterial(COLORS.barn), 0, 1.57, 0),
    );
    this.group.add(
      createBox(5.5, 0.15, 4.3, flatMaterial(COLORS.cream), 0, 2.76, 0),
    );
  }

  addRoof() {
    const roofMaterial = flatMaterial(COLORS.roof);
    const panelAngle = 0.478;
    const panelLength = 3.45;

    const rightPanel = createBox(panelLength, 0.16, 4.8, roofMaterial, 1.35, 3.62, 0);
    rightPanel.rotation.z = -panelAngle;
    this.group.add(rightPanel);

    const leftPanel = createBox(panelLength, 0.16, 4.8, roofMaterial, -1.35, 3.62, 0);
    leftPanel.rotation.z = panelAngle;
    this.group.add(leftPanel);

    this.group.add(
      createBox(0.22, 0.22, 4.9, flatMaterial(COLORS.roofLight), 0, 4.41, 0),
    );

    const gableShape = new THREE.Shape();
    gableShape.moveTo(-2.7, 0);
    gableShape.lineTo(2.7, 0);
    gableShape.lineTo(0, 1.4);
    gableShape.closePath();

    const gableGeometry = new THREE.ShapeGeometry(gableShape);

    const frontGable = new THREE.Mesh(gableGeometry, gableMaterial);
    frontGable.position.set(0, 2.9, 2.09);
    this.group.add(frontGable);

    const backGable = new THREE.Mesh(gableGeometry, gableMaterial);
    backGable.position.set(0, 2.9, -2.09);
    backGable.rotation.y = Math.PI;
    this.group.add(backGable);
  }

  addDoor() {
    const trim = flatMaterial(COLORS.cream);
    const doorMaterial = flatMaterial(COLORS.woodDark);
    const braceMaterial = flatMaterial(COLORS.woodLight);

    this.group.add(createBox(2.9, 0.12, 0.14, trim, 0, 2.5, 2.09));
    this.group.add(createBox(0.12, 2.5, 0.14, trim, -1.39, 1.25, 2.09));
    this.group.add(createBox(0.12, 2.5, 0.14, trim, 1.39, 1.25, 2.09));

    this.group.add(createBox(1.18, 2.25, 0.09, doorMaterial, -0.6, 1.33, 2.14));
    this.group.add(createBox(1.18, 2.25, 0.09, doorMaterial, 0.6, 1.33, 2.14));

    const braceA = createBox(2.45, 0.08, 0.05, braceMaterial, 0, 1.33, 2.21);
    braceA.rotation.z = 0.46;
    this.group.add(braceA);

    const braceB = createBox(2.45, 0.08, 0.05, braceMaterial, 0, 1.33, 2.21);
    braceB.rotation.z = -0.46;
    this.group.add(braceB);
  }

  addWindows() {
    this.addWindow(-2.05, 1.95, 2.12, 0);
    this.addWindow(2.05, 1.95, 2.12, 0);
    this.addWindow(2.72, 1.9, -0.95, Math.PI / 2);
    this.addWindow(-2.72, 1.9, 0.95, -Math.PI / 2);
  }

  addWindow(x, y, z, rotationY) {
    const windowGroup = new THREE.Group();
    windowGroup.position.set(x, y, z);
    windowGroup.rotation.y = rotationY;

    windowGroup.add(createBox(0.78, 0.78, 0.1, flatMaterial(COLORS.cream), 0, 0, 0));
    windowGroup.add(createBox(0.56, 0.56, 0.07, windowMaterial, 0, 0, 0.07));
    windowGroup.add(createBox(0.06, 0.56, 0.08, flatMaterial(COLORS.woodDark), 0, 0, 0.11));
    windowGroup.add(createBox(0.56, 0.06, 0.08, flatMaterial(COLORS.woodDark), 0, 0, 0.11));

    this.group.add(windowGroup);
  }

  addLoft() {
    this.group.add(createBox(1.0, 1.15, 0.1, flatMaterial(COLORS.cream), 0, 3.48, 2.1));
    this.group.add(createBox(0.8, 0.95, 0.08, flatMaterial(COLORS.woodDark), 0, 3.48, 2.17));
  }

  addHayBales() {
    const hayMaterial = flatMaterial(COLORS.hay);
    const baleGeometry = UNIT_CYLINDER;

    for (const [x, z, rotation] of [
      [3.65, -0.45, 0.08],
      [3.5, 0.55, -0.12],
    ]) {
      const bale = new THREE.Mesh(baleGeometry, hayMaterial);
      bale.position.set(x, 0.44, z);
      bale.scale.set(0.45, 0.9, 0.45);
      bale.rotation.z = Math.PI / 2;
      bale.rotation.y = rotation;
      this.group.add(bale);
    }
  }

  addContactShadow() {
    const shadow = new THREE.Mesh(UNIT_CIRCLE, contactShadowMaterial);
    shadow.position.set(0, 0.012, 0);
    shadow.rotation.x = -Math.PI / 2;
    shadow.scale.set(4.35, 3.35, 1);
    shadow.name = 'barn-shadow';
    this.group.add(shadow);
  }
}
