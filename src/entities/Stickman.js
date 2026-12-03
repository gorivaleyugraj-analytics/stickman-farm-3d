import * as THREE from 'three';

const COLORS = Object.freeze({
  skin: 0xe6b78b,
  shirt: 0x4f8b4a,
  limb: 0x3d3934,
  shoe: 0x513322,
  eye: 0x28221e,
  mouth: 0x6a3a2d,
});

/**
 * Procedural low-poly stickman with pivot groups for arms, elbows, legs and
 * knees. The model faces +Z at rotation.y = 0.
 */
export class Stickman {
  constructor() {
    this.resources = {
      sphere: new THREE.SphereGeometry(1, 12, 8),
      cylinder: new THREE.CylinderGeometry(1, 1, 1, 6),
      box: new THREE.BoxGeometry(1, 1, 1),
      circle: new THREE.CircleGeometry(1, 16),
      mouthGeometry: new THREE.TorusGeometry(0.055, 0.012, 4, 8, Math.PI),
      skin: new THREE.MeshLambertMaterial({ color: COLORS.skin, flatShading: true }),
      shirt: new THREE.MeshLambertMaterial({ color: COLORS.shirt, flatShading: true }),
      limb: new THREE.MeshLambertMaterial({ color: COLORS.limb, flatShading: true }),
      shoe: new THREE.MeshLambertMaterial({ color: COLORS.shoe, flatShading: true }),
      eye: new THREE.MeshLambertMaterial({ color: COLORS.eye, flatShading: true }),
      mouth: new THREE.MeshLambertMaterial({ color: COLORS.mouth, flatShading: true }),
      shadow: new THREE.MeshBasicMaterial({
        color: 0x17230f,
        transparent: true,
        opacity: 0.22,
        depthWrite: false,
      }),
    };

    this.group = new THREE.Group();
    this.group.name = 'stickman';
    this.model = new THREE.Group();
    this.model.name = 'stickman-model';
    this.body = new THREE.Group();
    this.body.name = 'stickman-body';
    this.model.add(this.body);
    this.group.add(this.model);

    this.rig = {
      root: this.group,
      model: this.model,
      body: this.body,
    };

    this.addTorso();
    this.addHead();
    this.addArms();
    this.addLegs();
    this.addShadow();
  }

  makePart(geometry, material, parent, scale, position) {
    const mesh = new THREE.Mesh(geometry, material);
    mesh.scale.set(scale.x, scale.y, scale.z);
    mesh.position.set(position.x, position.y, position.z);
    parent.add(mesh);
    return mesh;
  }

  addTorso() {
    const { cylinder, shirt } = this.resources;

    this.makePart(
      cylinder,
      shirt,
      this.body,
      { x: 0.17, y: 0.56, z: 0.17 },
      { x: 0, y: 1.14, z: 0 },
    );
    this.makePart(
      cylinder,
      this.resources.skin,
      this.body,
      { x: 0.06, y: 0.12, z: 0.06 },
      { x: 0, y: 1.45, z: 0 },
    );
  }

  addHead() {
    const { sphere, skin, eye, mouthGeometry } = this.resources;

    const headGroup = new THREE.Group();
    headGroup.position.set(0, 1.68, 0);
    this.body.add(headGroup);
    this.rig.head = headGroup;

    this.makePart(
      sphere,
      skin,
      headGroup,
      { x: 0.235, y: 0.25, z: 0.225 },
      { x: 0, y: 0, z: 0 },
    );

    this.makePart(
      sphere,
      eye,
      headGroup,
      { x: 0.026, y: 0.032, z: 0.02 },
      { x: -0.078, y: 0.04, z: 0.214 },
    );
    this.makePart(
      sphere,
      eye,
      headGroup,
      { x: 0.026, y: 0.032, z: 0.02 },
      { x: 0.078, y: 0.04, z: 0.214 },
    );

    const smile = this.makePart(
      mouthGeometry,
      this.resources.mouth,
      headGroup,
      { x: 1, y: 1, z: 1 },
      { x: 0, y: -0.03, z: 0.222 },
    );
    smile.rotation.z = Math.PI;
  }

  addArms() {
    const { cylinder, sphere, limb, skin } = this.resources;

    const buildArm = (side) => {
      const shoulder = new THREE.Group();
      shoulder.position.set(side * 0.215, 1.33, 0);
      shoulder.rotation.z = side * 0.07;
      this.body.add(shoulder);

      this.makePart(
        sphere,
        limb,
        shoulder,
        { x: 0.065, y: 0.065, z: 0.065 },
        { x: 0, y: 0, z: 0 },
      );
      this.makePart(
        cylinder,
        limb,
        shoulder,
        { x: 0.052, y: 0.34, z: 0.052 },
        { x: 0, y: -0.17, z: 0 },
      );

      const elbow = new THREE.Group();
      elbow.position.set(0, -0.34, 0);
      elbow.rotation.x = 0.08;
      shoulder.add(elbow);

      this.makePart(
        cylinder,
        limb,
        elbow,
        { x: 0.047, y: 0.32, z: 0.047 },
        { x: 0, y: -0.16, z: 0 },
      );
      this.makePart(
        sphere,
        skin,
        elbow,
        { x: 0.066, y: 0.066, z: 0.066 },
        { x: 0, y: -0.35, z: 0 },
      );

      return { shoulder, elbow };
    };

    const left = buildArm(1);
    const right = buildArm(-1);

    this.rig.leftArm = left.shoulder;
    this.rig.leftElbow = left.elbow;
    this.rig.rightArm = right.shoulder;
    this.rig.rightElbow = right.elbow;
  }

  addLegs() {
    const { cylinder, box, limb, shoe } = this.resources;

    const buildLeg = (side) => {
      const hip = new THREE.Group();
      hip.position.set(side * 0.105, 0.86, 0);
      this.model.add(hip);

      this.makePart(
        cylinder,
        limb,
        hip,
        { x: 0.075, y: 0.38, z: 0.075 },
        { x: 0, y: -0.19, z: 0 },
      );

      const knee = new THREE.Group();
      knee.position.set(0, -0.38, 0);
      hip.add(knee);

      this.makePart(
        cylinder,
        limb,
        knee,
        { x: 0.064, y: 0.38, z: 0.064 },
        { x: 0, y: -0.19, z: 0 },
      );
      this.makePart(
        box,
        shoe,
        knee,
        { x: 0.15, y: 0.1, z: 0.28 },
        { x: 0, y: -0.43, z: 0.06 },
      );

      return { hip, knee };
    };

    const left = buildLeg(1);
    const right = buildLeg(-1);

    this.rig.leftLeg = left.hip;
    this.rig.leftKnee = left.knee;
    this.rig.rightLeg = right.hip;
    this.rig.rightKnee = right.knee;
  }

  addShadow() {
    const { circle, shadow } = this.resources;
    const shadowMesh = new THREE.Mesh(circle, shadow);
    shadowMesh.rotation.x = -Math.PI / 2;
    shadowMesh.position.y = 0.012;
    shadowMesh.scale.set(0.46, 0.34, 1);
    shadowMesh.name = 'stickman-shadow';
    this.group.add(shadowMesh);
  }

  setPosition(x, y, z) {
    this.group.position.set(x, y, z);
  }

  setHeading(heading) {
    this.group.rotation.y = heading;
  }

  dispose() {
    Object.values(this.resources).forEach((resource) => resource.dispose());
  }
}
