'use strict';

/** Shared racing buttons and touch steering. Preserves existing racing commands. */
class KartGamepad {
  constructor({ onFrame, onButton, onNavigate, onAction }) {
    Object.assign(this, { onFrame, onButton, onNavigate, onAction });
    this.active = false;
    this.mode = 'gamepad';
    this.steer = 0;
    this.stickY = 0;
    this.buttons = {};
    this.pointers = new Map();
    this.stickPointer = null;
    this.stick = document.getElementById('pad-stick');
    this.thumb = document.getElementById('pad-stick-thumb');
    this.lastFrame = 0;
    this.lastNavigation = 0;
    document.getElementById('gamepad-surface').inert = true;
    this.direction = null;
    this.bindStick();
    for (const button of document.querySelectorAll('[data-pad-nav]')) {
      button.addEventListener('click', () => { if (this.active) this.onNavigate(button.dataset.padNav); });
    }
    for (const button of document.querySelectorAll('[data-pad-button]')) this.bindButton(button);
    for (const button of document.querySelectorAll('[data-pad-action]')) {
      button.addEventListener('click', () => {
        if (!this.active) return;
        this.clear();
        this.onAction(button.dataset.padAction);
      });
    }
    window.addEventListener('blur', () => this.clear());
    window.addEventListener('pagehide', () => this.clear());
    window.addEventListener('resize', () => this.clear());
    document.addEventListener('visibilitychange', () => { if (document.hidden) this.clear(); });
    const tick = now => {
      if (this.active && !document.hidden && now - this.lastFrame >= 16) {
        this.send();
        this.lastFrame = now;
        if (this.mode === 'gamepad') this.navigate(now);
      }
      requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  }
  setInputMode(mode) {
    if (this.mode === mode) return;
    this.clear();
    this.mode = mode;
  }
  setActive(active) {
    if (active === this.active) return;
    this.clear();
    this.active = active;
    document.getElementById('gamepad-surface').inert = !active;
    if (active) this.send();
  }
  send() {
    if (this.active) this.onFrame({ steer: this.steer, buttons: { ...this.buttons } });
  }
  clear() {
    const held = Object.keys(this.buttons).filter(key => this.buttons[key]);
    this.pointers.clear();
    this.buttons = {};
    this.steer = this.stickY = 0;
    this.stickPointer = null;
    this.direction = null;
    this.renderStick(0, 0);
    document.querySelectorAll('[data-pad-button]').forEach(button => button.classList.remove('held'));
    this.send();
    if (this.active) for (const button of held) this.onButton(button, false);
  }
  bindButton(element) {
    const button = element.dataset.padButton;
    element.addEventListener('pointerdown', event => {
      if (!this.active) return;
      event.preventDefault();
      element.setPointerCapture(event.pointerId);
      this.pointers.set(event.pointerId, button);
      const wasHeld = this.buttons[button];
      this.buttons[button] = true;
      element.classList.add('held');
      this.send();
      if (!wasHeld) this.onButton(button, true);
    });
    const release = event => {
      if (!this.pointers.has(event.pointerId)) return;
      this.pointers.delete(event.pointerId);
      this.buttons[button] = [...this.pointers.values()].includes(button);
      element.classList.toggle('held', this.buttons[button]);
      this.send();
      if (!this.buttons[button]) this.onButton(button, false);
    };
    for (const name of ['pointerup', 'pointercancel', 'lostpointercapture']) element.addEventListener(name, release);
    // Keyboard and assistive-technology activation uses the same press/release.
    element.addEventListener('click', event => {
      if (!this.active || event.detail !== 0) return;
      this.buttons[button] = true; this.send(); this.onButton(button, true);
      this.buttons[button] = false; this.send(); this.onButton(button, false);
    });
  }
  bindStick() {
    this.stick.addEventListener('pointerdown', event => {
      if (!this.active || this.mode !== 'gamepad' || this.stickPointer !== null) return;
      event.preventDefault();
      this.stickPointer = event.pointerId;
      this.stick.setPointerCapture(event.pointerId);
      this.moveStick(event);
    });
    this.stick.addEventListener('pointermove', event => {
      if (event.pointerId === this.stickPointer) this.moveStick(event);
    });
    const release = event => {
      if (event.pointerId !== this.stickPointer) return;
      this.stickPointer = null;
      this.steer = this.stickY = 0;
      this.direction = null;
      this.renderStick(0, 0);
      this.send();
    };
    for (const name of ['pointerup', 'pointercancel', 'lostpointercapture']) this.stick.addEventListener(name, release);
    this.stick.addEventListener('keydown', event => {
      if (!this.active || this.mode !== 'gamepad' || !event.key.startsWith('Arrow')) return;
      event.preventDefault();
      this.steer = event.key === 'ArrowLeft' ? -1 : event.key === 'ArrowRight' ? 1 : 0;
      this.stickY = event.key === 'ArrowUp' ? -1 : event.key === 'ArrowDown' ? 1 : 0;
      this.renderStick(this.steer * 45, this.stickY * 45);
      this.send(); this.navigate(performance.now());
    });
    this.stick.addEventListener('keyup', event => { if (event.key.startsWith('Arrow')) release({ pointerId: this.stickPointer }); });
  }
  moveStick(event) {
    const bounds = this.stick.getBoundingClientRect();
    const radius = bounds.width * 0.31;
    let x = (event.clientX - bounds.left - bounds.width / 2) / radius;
    let y = (event.clientY - bounds.top - bounds.height / 2) / radius;
    // In a portrait-locked viewport the gamepad is drawn a quarter turn clockwise.
    if (window.matchMedia('(orientation: portrait)').matches) [x, y] = [y, -x];
    const length = Math.hypot(x, y);
    if (length > 1) { x /= length; y /= length; }
    // A small center dead zone prevents thumb jitter; full travel stays analog.
    const deadZone = 0.12;
    this.steer = Math.abs(x) <= deadZone ? 0 : Math.sign(x) * (Math.abs(x) - deadZone) / (1 - deadZone);
    this.stickY = y;
    this.renderStick(x * radius, y * radius);
    this.send();
    this.navigate(performance.now());
  }
  renderStick(x, y) {
    this.thumb.style.transform = `translate(${x}px, ${y}px)`;
    this.stick.setAttribute('aria-valuenow', String(Math.round(this.steer * 100)));
    this.stick.classList.toggle('held', this.stickPointer !== null);
  }
  navigate(now) {
    // Navigation is its own command: moving right must never fire a race item.
    const direction = Math.max(Math.abs(this.steer), Math.abs(this.stickY)) < 0.5 ? null
      : Math.abs(this.steer) >= Math.abs(this.stickY) ? (this.steer > 0 ? 'right' : 'left')
        : this.stickY > 0 ? 'down' : 'up';
    if (direction && (direction !== this.direction || now - this.lastNavigation >= 350)) {
      this.onNavigate(direction);
      this.lastNavigation = now;
    }
    this.direction = direction;
  }
}
