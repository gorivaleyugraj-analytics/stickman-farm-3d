import * as THREE from 'three';

/** Small shared geometries keep the scene's GPU memory and setup cost low. */
export const UNIT_BOX = new THREE.BoxGeometry(1, 1, 1);
export const UNIT_CYLINDER = new THREE.CylinderGeometry(1, 1, 1, 6);
export const UNIT_CONE = new THREE.ConeGeometry(1, 1, 4);
export const UNIT_ICOSAHEDRON = new THREE.IcosahedronGeometry(1, 0);
export const UNIT_DODECAHEDRON = new THREE.DodecahedronGeometry(1, 0);
export const UNIT_CIRCLE = new THREE.CircleGeometry(1, 12);

export function createBox(width, height, depth, material, x = 0, y = 0, z = 0) {
  const mesh = new THREE.Mesh(UNIT_BOX, material);
  mesh.position.set(x, y, z);
  mesh.scale.set(width, height, depth);
  return mesh;
}

const instanceDummy = new THREE.Object3D();
const instanceColor = new THREE.Color();

/**
 * Build an InstancedMesh from simple transform descriptors.
 * Each item may provide x, y, z, sx, sy, sz, rx, ry, rz and color.
 */
export function createInstances(geometry, material, items) {
  const mesh = new THREE.InstancedMesh(geometry, material, items.length);

  items.forEach((item, index) => {
    instanceDummy.position.set(item.x ?? 0, item.y ?? 0, item.z ?? 0);
    instanceDummy.rotation.set(item.rx ?? 0, item.ry ?? 0, item.rz ?? 0);
    instanceDummy.scale.set(item.sx ?? 1, item.sy ?? 1, item.sz ?? 1);
    instanceDummy.updateMatrix();
    mesh.setMatrixAt(index, instanceDummy.matrix);

    if (item.color !== undefined) {
      mesh.setColorAt(index, instanceColor.set(item.color));
    }
  });

  mesh.instanceMatrix.needsUpdate = true;

  if (mesh.instanceColor) {
    mesh.instanceColor.needsUpdate = true;
  }

  mesh.computeBoundingSphere();
  return mesh;
}
