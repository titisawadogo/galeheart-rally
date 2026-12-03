import * as THREE from 'three';
import {RoomEnvironment} from '/vendor/three-examples/environments/RoomEnvironment.js';

const conditions = {
  harbor: {sun: '#ffe7bd', sky: '#d5ebf2', ground: '#74705e', key: 2.65, fill: 1.28, reflection: .32},
  canyon: {sun: '#ffdeb0', sky: '#d6e8f3', ground: '#ab7058', key: 2.45, fill: 1.0, reflection: .26},
  garden: {sun: '#d9dcff', sky: '#c5ceef', ground: '#624b63', key: 1.95, fill: 1.04, reflection: .29},
};

export function lightRace(scene, renderer) {
  const studio = new RoomEnvironment();
  const filter = new THREE.PMREMGenerator(renderer);
  scene.environment = filter.fromScene(studio, .05).texture;
  studio.dispose();
  filter.dispose();

  const fill = new THREE.HemisphereLight();
  const key = new THREE.DirectionalLight();
  scene.add(fill, key, key.target);
  key.castShadow = true;
  key.shadow.mapSize.set(2048, 2048);
  key.shadow.bias = -.00015;
  key.shadow.normalBias = .047;
  const camera = key.shadow.camera;
  let lastTheme, lastRadius;
  return (race, overview) => {
    if (lastTheme !== race.course.theme) {
      lastTheme = race.course.theme;
      const lighting = conditions[lastTheme];
      key.color.set(lighting.sun);
      key.intensity = lighting.key;
      fill.color.set(lighting.sky);
      fill.groundColor.set(lighting.ground);
      fill.intensity = lighting.fill;
      scene.environmentIntensity = lighting.reflection;
    }
    const group = race.players.length > 1 || overview;
    const focus = group ? {x: 0, y: 24, z: 0} : race.player;
    const radius = group ? 340 : 50;
    if (radius !== lastRadius) {
      Object.assign(camera, {left: -radius, right: radius, top: radius, bottom: -radius, near: 1, far: radius*4});
      camera.updateProjectionMatrix();
      lastRadius = radius;
    }
    // Quantize the follow position so stationary road shadows stay still.
    const snap = value => Math.round(value*4)/4;
    key.target.position.set(snap(focus.x),snap(focus.y),snap(focus.z));
    key.position.copy(key.target.position);
    key.position.x -= radius*.67;
    key.position.y += radius*1.35;
    key.position.z -= radius*.52;
  };
}
