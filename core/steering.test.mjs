import test from "node:test";
import assert from "node:assert/strict";
import {WheelInput} from "../games/galeheart-rally/input.js";
import {Quaternion,Matrix4,Vector3} from "three";
// Build observed tray orientations from vectors and a separate Three.js matrix
// implementation. The documented device pin says the east/right end drops when
// rotating around world north. No Euler labels from the implementation reused.
function sample(degrees = 0, flip = false) {
  const lean = (10 * Math.PI) / 180,
    s = Math.sin(lean),
    c = Math.cos(lean);
  const axes = flip
    ? [new Vector3(0, c, s), new Vector3(-1, 0, 0), new Vector3(0, -s, c)]
    : [new Vector3(0, -c, -s), new Vector3(1, 0, 0), new Vector3(0, -s, c)];
  const roll = new Quaternion().setFromAxisAngle(
    new Vector3(0, 1, 0),
    (degrees * Math.PI) / 180,
  );
  axes.forEach((v) => v.applyQuaternion(roll));
  return {
    quat: new Quaternion()
      .setFromRotationMatrix(new Matrix4().makeBasis(...axes))
      .toArray(),
  };
}
function settled(flip = false) {
  const w = new WheelInput();
  for (let t = 0; t < 800; t += 16)
    w.sample(sample(0, flip), t, { canCapture: true });
  return w;
}
test("both landscape grips honor the device-pinned east-end-down sign", () => {
  for (const flip of [false, true]) {
    const w = settled(flip);
    assert.ok(w.ref);
    w.sample(sample(12, flip), 816);
    assert.ok(w.read(820).steer > 0.4);
    w.sample(sample(-12, flip), 832);
    assert.ok(w.read(840).steer < -0.4);
  }
});
test("one tilted/moving countdown sample never becomes a permanent wrong neutral", () => {
  const w = new WheelInput();
  for (let t = 0; t < 1500; t += 16)
    w.sample(sample(7), t, { canCapture: true });
  assert.equal(w.ref, null);
  assert.equal(w.read(1495).steer, 0);
  for (let t = 1504; t < 2300; t += 16)
    w.sample(sample(0), t, { canCapture: true });
  assert.ok(w.ref);
  assert.equal(w.read(2300).steer, 0);
});
test("invalid samples cannot contaminate steering; idle/stale input becomes neutral", () => {
  const w = settled();
  w.sample(sample(25), 816);
  assert.ok(w.read(820).steer > 0);
  assert.equal(w.sample({ quat: [NaN, 0, 0, 1] }, 832), false);
  assert.equal(w.sample({ quat: [1, 1, 1, 1] }, 850), false);
  assert.equal(w.read(1400).steer, 0);
  w.sample(sample(0), 1416);
  assert.equal(w.read(1420).steer, 0);
});
test("multi-touch holds, individual release, snapshots, and stale holds", () => {
  const w = settled();
  w.command({ type: "button", button: "2", pressed: true }, 800);
  w.command({ type: "button", button: "A", pressed: true }, 820);
  let r = w.read(825);
  assert.ok(r.gas && r.drift);
  w.command({ type: "button-up", button: "A" }, 850);
  r = w.read(860);
  assert.ok(r.gas && !r.drift);
  w.command({ type: "buttons", buttons: { 1: true } }, 900);
  r = w.read(910);
  assert.ok(r.brake && !r.gas);
  assert.equal(w.read(1700).brake, false);
});
test("holding a real corner is never slowly mistaken for sensor bias", () => {
  const w = settled();
  w.sample(sample(5), 816);
  const first = w.read(820).steer;
  for (let t = 832; t < 30000; t += 16) w.sample(sample(5), t);
  assert.ok(Math.abs(w.read(30000).steer - first) < 1e-8);
});
test("invert preference reverses direction, reset requires fresh stable neutral", () => {
  const w = settled();
  w.sample(sample(12), 820);
  const a = w.read(825).steer;
  w.invert = true;
  w.sample(sample(12), 840);
  assert.ok(Math.abs(w.read(845).steer + a) < 1e-8);
  w.reset();
  assert.equal(w.read(850).steer, 0);
  assert.equal(w.ref, null);
});
test("touch steering starts without sensors and preserves all racing button mappings", () => {
  const w = new WheelInput({invert: true});
  w.command({type: "controller-mode", mode: "gamepad"}, 0);
  w.command({type: "gamepad", steer: 0.65, buttons: {2:true,A:true,right:true}}, 16);
  const input = w.read(20);
  assert.equal(input.steer, 0.65, "sensor inversion must not reverse the joystick");
  assert.ok(input.live && w.armed && input.gas && input.drift && input.item);
  assert.equal(input.brake, false);
  w.reset(); // Starting another race must not require motion calibration.
  w.command({type: "gamepad", steer: -0.4, buttons: {1:true}}, 32);
  assert.equal(w.read(40).steer, -0.4);
  assert.ok(w.read(40).brake && !w.read(40).gas);
});

test("late motion samples cannot override touch steering; switching releases held input", () => {
  const w = settled();
  w.command({type: "controller-mode", mode: "gamepad"}, 800);
  w.command({type: "gamepad", steer: -0.5, buttons: {2:true}}, 816);
  assert.equal(w.sample(sample(25), 820), false);
  assert.equal(w.read(825).steer, -0.5);
  w.command({type: "controller-mode", mode: "motion"}, 830);
  assert.equal(w.read(835).steer, 0);
  assert.equal(w.read(835).gas, false);
  assert.equal(w.ref, null);
  w.command({type: "gamepad", steer: 1, buttons: {2:true}}, 840);
  assert.equal(w.read(845).gas, false, "late gamepad packets cannot reactivate it");
  for (let t = 850; t < 1650; t += 16) w.sample(sample(0), t, {canCapture:true});
  assert.ok(w.armed && w.ref);
});

test("touch disconnect, release, and missing heartbeats neutralize steering and pedals", () => {
  const w = new WheelInput();
  w.command({type: "controller-mode", mode: "gamepad"}, 0);
  w.command({type: "gamepad", steer: 1, buttons: {2:true,A:true}}, 16);
  assert.ok(w.read(20).gas);
  const lost = w.read(500);
  assert.equal(lost.steer, 0);
  assert.ok(!lost.gas && !lost.drift && !lost.live);
  w.command({type: "gamepad", steer: -1, buttons: {1:true}}, 520);
  w.release();
  assert.ok(!w.read(525).brake && !w.read(525).live);
});

test("touch packets clamp finite values and reject malformed steering", () => {
  const w = new WheelInput();
  w.command({type: "controller-mode", mode: "gamepad"}, 0);
  for (const steer of [NaN, Infinity, "0.5", undefined]) {
    w.command({type: "gamepad", steer, buttons: {2:true}}, 10);
    assert.equal(w.read(15).live, false);
  }
  w.command({type: "gamepad", steer: 10, buttons: {2:"yes",A:true}}, 30);
  assert.equal(w.read(35).steer, 1);
  assert.ok(!w.read(35).gas && w.read(35).drift);
});
