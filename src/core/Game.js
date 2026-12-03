import * as THREE from 'three';

import { FarmCamera } from '../camera/FarmCamera.js';
import { CharacterController } from '../entities/CharacterController.js';
import { Stickman } from '../entities/Stickman.js';
import { StickmanAnimator } from '../entities/StickmanAnimator.js';
import { CHARACTER } from '../entities/characterConfig.js';
import { EconomySystem } from '../economy/EconomySystem.js';
import { InventorySystem } from '../economy/InventorySystem.js';
import { ShopSystem } from '../economy/ShopSystem.js';
import { WHEAT_SEED_ID } from '../economy/items.js';
import { ECONOMY_CONFIG } from '../economy/prices.js';
import { DayNightSystem } from '../daynight/DayNightSystem.js';
import { FarmSystem } from '../farming/FarmSystem.js';
import { PlotExpansionSystem } from '../farming/PlotExpansionSystem.js';
import { PlotInteractionSystem } from '../farming/PlotInteractionSystem.js';
import { WHEAT } from '../farming/wheat.js';
import { ActionButton } from '../input/ActionButton.js';
import { InputManager } from '../input/InputManager.js';
import { KeyboardInput } from '../input/KeyboardInput.js';
import { TouchControls } from '../input/TouchControls.js';
import { applyGameState, captureGameState, resetGameState } from '../save/gameState.js';
import { SaveSystem } from '../save/SaveSystem.js';
import { ActionPrompt } from '../ui/ActionPrompt.js';
import { ConfirmPanel } from '../ui/ConfirmPanel.js';
import { InventoryPanel } from '../ui/InventoryPanel.js';
import { SaveIndicator } from '../ui/SaveIndicator.js';
import { ShopPanel } from '../ui/ShopPanel.js';
import { TimeDisplay } from '../ui/TimeDisplay.js';
import { UnlockPanel } from '../ui/UnlockPanel.js';
import { World } from '../world/World.js';
import {
  CAMERA_FOV,
  MAX_PIXEL_RATIO,
  SKY_COLOR,
} from './constants.js';
import { GameClock } from './GameClock.js';
import { getPixelRatio } from './math.js';
import { createRendererWithFallback } from './renderer.js';

const ZERO_INPUT = Object.freeze({ x: 0, y: 0 });

/**
 * Composition root: owns the renderer, scene, camera, world view, farming
 * state, character and input modules.
 */
export class Game {
  constructor(container) {
    if (!(container instanceof HTMLElement)) {
      throw new Error('Game requires a container element.');
    }

    this.container = container;
    this.running = false;
    this.firstFrameCallback = null;

    // One canvas is created here and reused by the conservative retry, so the
    // page never ends up with two canvas elements or two live contexts.
    this.renderCanvas = document.createElement('canvas');
    this.renderer = this.createRenderer(this.renderCanvas);
    this.scene = this.createScene();
    this.camera = this.createCamera();

    container.appendChild(this.renderer.domElement);

    this.inventory = new InventorySystem({
      initial: { [WHEAT_SEED_ID]: WHEAT.startingSeeds },
    });
    this.economy = new EconomySystem({
      startingCoins: ECONOMY_CONFIG.startingCoins,
    });
    this.shop = new ShopSystem({
      inventory: this.inventory,
      economy: this.economy,
    });

    this.farm = new FarmSystem({ inventory: this.inventory });
    this.expansion = new PlotExpansionSystem({
      farm: this.farm,
      economy: this.economy,
    });
    this.interaction = new PlotInteractionSystem({ farm: this.farm });

    this.dayNight = new DayNightSystem();

    this.world = new World({ farm: this.farm, scene: this.scene });
    this.scene.add(this.world.group);
    this.world.applyDayNight(this.dayNight.getLighting());

    this.controller = new CharacterController();
    this.stickman = new Stickman();
    this.stickman.setPosition(
      this.controller.state.x,
      this.controller.state.y,
      this.controller.state.z,
    );
    this.stickman.setHeading(this.controller.state.heading);
    this.scene.add(this.stickman.group);

    this.animator = new StickmanAnimator(this.stickman.rig, {
      maxSpeed: CHARACTER.maxSpeed,
    });

    this.cameraRig = new FarmCamera(this.camera, this.renderer.domElement, {
      x: this.controller.state.x,
      y: this.controller.state.y + CHARACTER.cameraTargetHeight,
      z: this.controller.state.z,
    });

    this.keyboard = new KeyboardInput();
    this.touch = new TouchControls(document.querySelector('#joystick'));
    this.actionButton = new ActionButton(document.querySelector('#action-button'));
    this.input = new InputManager(this.keyboard, this.touch, this.actionButton);

    this.prompt = new ActionPrompt({
      prompt: document.querySelector('#action-prompt'),
      toasts: document.querySelector('#toasts'),
    });

    this.timeDisplay = new TimeDisplay(document.querySelector('#time-display'));
    this.timeDisplay.update(
      this.dayNight.day,
      this.dayNight.hour,
      this.dayNight.period.name,
    );

    this.uiOpen = false;

    this.inventoryPanel = new InventoryPanel({
      root: document.querySelector('#inventory-panel'),
      inventory: this.inventory,
      economy: this.economy,
      toggleButton: document.querySelector('#inventory-toggle'),
      seedCounter: document.querySelector('#seed-count'),
      coinCounter: document.querySelector('#coin-count'),
      onShopRequested: () => {
        this.inventoryPanel.close();
        this.shopPanel.open();
      },
      onSaveRequested: () => this.saveNow({ manual: true }),
      onNewGameRequested: () => this.requestNewGame(),
      onOpenChange: () => this.handlePanelChange(this.inventoryPanel),
    });

    this.shopPanel = new ShopPanel({
      root: document.querySelector('#shop-panel'),
      shop: this.shop,
      inventory: this.inventory,
      economy: this.economy,
      toggleButton: document.querySelector('#shop-toggle'),
      toasts: this.prompt,
      onChange: () => {
        this.inventoryPanel.update(true);
        this.markDirty();
      },
      onOpenChange: () => this.handlePanelChange(this.shopPanel),
    });

    this.unlockPanel = new UnlockPanel({
      root: document.querySelector('#unlock-panel'),
      expansion: this.expansion,
      toasts: this.prompt,
      onChange: (result) => this.handleUnlock(result),
      onOpenChange: () => this.handlePanelChange(this.unlockPanel),
    });

    this.confirmPanel = new ConfirmPanel({
      root: document.querySelector('#confirm-panel'),
      onOpenChange: () => this.handlePanelChange(this.confirmPanel),
    });

    this.inventoryPanel.update(true);

    this.settings = {};
    this.saveIndicator = new SaveIndicator(
      document.querySelector('#save-indicator'),
    );
    this.saveSystem = new SaveSystem({
      onStatusChange: (status) => this.handleSaveStatus(status),
      onError: (error) => this.handleSaveError(error),
    });

    this.installSaveLifecycle();
    this.restoreSavedGame();
    this.saveSystem.startAutoSave(() => this.captureSaveData());

    this.onUiKeyDown = this.onUiKeyDown.bind(this);
    window.addEventListener('keydown', this.onUiKeyDown);

    this.gameClock = new GameClock({ maxDelta: 0.1 });
    this.clock = new THREE.Clock();

    this.resize = this.resize.bind(this);
    this.renderFrame = this.renderFrame.bind(this);

    this.resizeObserver = new ResizeObserver(this.resize);
    this.resizeObserver.observe(container);
    window.addEventListener('orientationchange', this.resize);
    this.resize();
  }

  createRenderer(canvas = document.createElement('canvas')) {
    const renderer = createRendererWithFallback({
      canvas,
      createRenderer: (options) => new THREE.WebGLRenderer(options),
      onFallback: (error) => {
        console.warn(
          'Preferred WebGL context settings were rejected; retrying with conservative settings.',
          error,
        );
      },
    });

    renderer.setPixelRatio(getPixelRatio(window.devicePixelRatio, MAX_PIXEL_RATIO));
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.setClearColor(SKY_COLOR, 1);

    return renderer;
  }

  createScene() {
    const scene = new THREE.Scene();
    scene.background = new THREE.Color(SKY_COLOR);
    scene.fog = new THREE.Fog(SKY_COLOR, 42, 115);

    return scene;
  }

  createCamera() {
    const camera = new THREE.PerspectiveCamera(CAMERA_FOV, 1, 0.1, 220);
    camera.position.set(0, 18, 22);
    camera.lookAt(0, 1.1, 7.4);

    return camera;
  }

  resize() {
    const width = this.container.clientWidth;
    const height = this.container.clientHeight;

    if (width === 0 || height === 0) {
      return;
    }

    this.renderer.setPixelRatio(getPixelRatio(window.devicePixelRatio, MAX_PIXEL_RATIO));
    this.renderer.setSize(width, height, false);

    const aspect = width / height;
    this.camera.aspect = aspect;
    this.camera.updateProjectionMatrix();
    this.cameraRig?.setAspect(aspect);
  }

  getPanels() {
    return [
      this.inventoryPanel,
      this.shopPanel,
      this.unlockPanel,
      this.confirmPanel,
    ].filter(Boolean);
  }

  onUiKeyDown(event) {
    if (event.code === 'Escape') {
      const open = this.getPanels().find((panel) => panel.isOpen);

      if (open) {
        event.preventDefault();
        open.close();
      }

      return;
    }

    if (event.repeat) {
      return;
    }

    const tagName = event.target?.tagName;

    if (tagName === 'INPUT' || tagName === 'TEXTAREA' || tagName === 'SELECT') {
      return;
    }

    if (event.code === 'KeyB') {
      event.preventDefault();
      this.shopPanel?.toggle();
    } else if (event.code === 'KeyI') {
      event.preventDefault();
      this.inventoryPanel?.toggle();
    }
  }

  handlePanelChange(panel) {
    if (panel.isOpen) {
      for (const other of this.getPanels()) {
        if (other !== panel && other.isOpen) {
          other.close();
        }
      }

      if (panel.focusPrimary) {
        panel.focusPrimary();
      } else {
        panel.closeButton?.focus({ preventScroll: true });
      }
    }

    this.syncUiState();
  }

  syncUiState() {
    const wasOpen = this.uiOpen;
    this.uiOpen = this.getPanels().some((panel) => panel.isOpen);

    if (this.uiOpen && !wasOpen) {
      this.touch?.reset();
      this.keyboard?.reset();
      this.world?.setPlotTarget(null);
      this.prompt?.setPrompt(null, null);
    }
  }

  renderFrame() {
    const delta = Math.min(this.clock.getDelta(), 0.1);
    const gameDelta = this.gameClock.update(delta);
    const moveInput = this.uiOpen ? ZERO_INPUT : this.input.getMoveInput();

    this.controller.update(delta, moveInput, this.cameraRig.yaw);

    const state = this.controller.state;
    this.stickman.setPosition(state.x, state.y, state.z);
    this.stickman.setHeading(state.heading);
    this.animator.update(delta, state.speed);

    this.cameraRig.setTarget(
      state.x,
      state.y + CHARACTER.cameraTargetHeight,
      state.z,
    );

    this.dayNight.update(gameDelta);
    this.timeDisplay.update(
      this.dayNight.day,
      this.dayNight.hour,
      this.dayNight.period.name,
    );
    this.world.applyDayNight(this.dayNight.getLighting());

    this.farm.update(gameDelta);
    this.handleFarmEvents();

    if (this.uiOpen) {
      this.input.consumeAction();
    } else {
      const target = this.interaction.update(state.x, state.z);
      const action = this.resolveAction(target);

      this.world.setPlotTarget(target, action.tone);
      this.prompt.setPrompt(target, action);
      this.actionButton.setAction(action);

      if (this.input.consumeAction()) {
        this.performFarmAction(target, action);
      }
    }

    this.world.update(delta);
    this.cameraRig.update(delta);
    this.renderer.render(this.scene, this.camera);

    if (this.firstFrameCallback) {
      const callback = this.firstFrameCallback;
      this.firstFrameCallback = null;
      callback();
    }
  }

  resolveAction(plot) {
    if (plot && !plot.unlocked) {
      return this.expansion.getActionForPlot(plot);
    }

    return this.farm.getActionForPlot(plot);
  }

  performFarmAction(target, action) {
    if (!target) {
      this.prompt.showToast('Walk closer to a plot.', 'warning');
      return;
    }

    if (action.id === 'UNLOCK') {
      this.unlockPanel.openFor(target, this.expansion.quote(target));
      return;
    }

    const result = this.farm.performAction(target, action.id);

    if (!result.ok) {
      const tone = result.tone === 'locked' ? 'locked' : 'warning';
      this.prompt.showToast(result.message, tone);
      return;
    }

    this.world.syncPlot(target);
    this.world.playPlotEffect(result.effect, target);
    this.inventoryPanel.update(true);
    this.prompt.showToast(result.message, 'success');
    this.markDirty();
  }

  handleUnlock(result) {
    this.world.refreshPlots();
    this.world.syncPlot(result.plot);
    this.world.playPlotEffect('unlock', result.plot);
    this.inventoryPanel.update(true);
    this.prompt.showToast(result.message, 'success');
    this.markDirty();
  }

  handleFarmEvents() {
    this.farm.drainEvents((event) => {
      this.world.syncPlot(event.plot);

      if (event.type === 'ready') {
        this.prompt.showToast(event.message, 'harvest');
      } else if (event.type === 'thirsty') {
        this.prompt.showToast(event.message, 'warning');
      } else {
        this.prompt.showToast(event.message, 'info');
      }

      this.markDirty();
    });
  }

  captureSaveData() {
    return captureGameState({
      controller: this.controller,
      cameraRig: this.cameraRig,
      farm: this.farm,
      inventory: this.inventory,
      economy: this.economy,
      dayNight: this.dayNight,
      settings: this.settings,
    });
  }

  markDirty() {
    this.saveSystem?.markDirty(() => this.captureSaveData());
  }

  saveNow({ manual = false } = {}) {
    if (!this.saveSystem) {
      return { ok: false, reason: 'unavailable' };
    }

    if (this.saveSystem.blocked) {
      if (manual) {
        this.confirmOverwriteSave();
      }

      return { ok: false, reason: 'blocked' };
    }

    const result = this.saveSystem.saveNow(() => this.captureSaveData());

    if (manual) {
      if (result.ok) {
        this.prompt.showToast('Game saved.', 'success');
      } else {
        this.prompt.showToast(result.message, 'warning');
      }
    }

    return result;
  }

  confirmOverwriteSave() {
    if (this.saveSystem.blockReason === 'unavailable') {
      this.prompt.showToast(
        'Browser storage is unavailable, so progress cannot be saved.',
        'warning',
      );
      return;
    }

    this.confirmPanel.open({
      title: 'Overwrite save?',
      message:
        'The existing save could not be loaded. Saving now replaces it with the current game. This cannot be undone.',
      confirmLabel: 'Overwrite save',
      cancelLabel: 'Cancel',
      tone: 'danger',
      onConfirm: () => {
        this.saveSystem.setBlocked(false);
        const result = this.saveSystem.saveNow(() => this.captureSaveData());

        if (result.ok) {
          this.prompt.showToast(
            'Game saved. The previous save was replaced.',
            'success',
          );
        } else {
          this.prompt.showToast(result.message, 'warning');
        }
      },
    });
  }

  restoreSavedGame() {
    const result = this.saveSystem.load();

    if (result.ok) {
      const applied = this.applySave(result.data);

      if (applied.ok) {
        this.prompt.showToast('Saved game loaded.', 'success');
        return;
      }

      this.saveSystem.setBlocked(true, 'apply');
      this.saveIndicator.setStatus('failed');
      this.showRecovery(
        `Your save could not be restored: ${applied.message}`,
      );
      return;
    }

    if (result.reason === 'missing') {
      return;
    }

    if (result.reason === 'unavailable') {
      this.saveSystem.setBlocked(true, 'unavailable');
      this.saveIndicator.setStatus('unavailable');
      this.prompt.showToast(
        'Browser storage is unavailable. You can play, but progress cannot be saved.',
        'warning',
      );
      return;
    }

    this.saveSystem.setBlocked(true, result.reason);
    this.saveIndicator.setStatus('failed');
    this.showRecovery(result.message);
  }

  applySave(data) {
    const result = applyGameState(data, {
      controller: this.controller,
      cameraRig: this.cameraRig,
      farm: this.farm,
      inventory: this.inventory,
      economy: this.economy,
      dayNight: this.dayNight,
    });

    if (!result.ok) {
      return result;
    }

    this.settings = result.settings ?? {};
    this.world.refreshPlots();
    this.world.syncAllPlots();
    this.world.applyDayNight(this.dayNight.getLighting());
    this.syncPlayerVisuals();
    this.timeDisplay.update(
      this.dayNight.day,
      this.dayNight.hour,
      this.dayNight.period.name,
    );
    this.inventoryPanel.update(true);

    return { ok: true };
  }

  syncPlayerVisuals() {
    const state = this.controller.state;

    this.stickman.setPosition(state.x, state.y, state.z);
    this.stickman.setHeading(state.heading);
    this.cameraRig.snapTarget(
      state.x,
      state.y + CHARACTER.cameraTargetHeight,
      state.z,
    );
  }

  showRecovery(message) {
    this.prompt.showToast(message, 'warning');
    this.confirmPanel.open({
      title: 'Save recovery',
      message: `${message} Autosave is paused so the existing save is not overwritten. Start a new game to continue?`,
      confirmLabel: 'Start new game',
      cancelLabel: 'Keep playing',
      tone: 'warning',
      onConfirm: () => this.resetProgress(),
    });
  }

  requestNewGame() {
    this.confirmPanel.open({
      title: 'Start a new game?',
      message:
        'This permanently deletes your saved farm, coins, crops and in-game time. This cannot be undone.',
      confirmLabel: 'Delete save & restart',
      cancelLabel: 'Keep my farm',
      tone: 'danger',
      onConfirm: () => this.resetProgress(),
    });
  }

  resetProgress() {
    const cleared = this.saveSystem.clear();

    resetGameState({
      controller: this.controller,
      cameraRig: this.cameraRig,
      farm: this.farm,
      inventory: this.inventory,
      economy: this.economy,
      dayNight: this.dayNight,
    });

    this.settings = {};
    this.saveSystem.setBlocked(false);
    this.world.refreshPlots();
    this.world.syncAllPlots();
    this.world.applyDayNight(this.dayNight.getLighting());
    this.syncPlayerVisuals();
    this.timeDisplay.update(
      this.dayNight.day,
      this.dayNight.hour,
      this.dayNight.period.name,
    );
    this.inventoryPanel.update(true);

    this.prompt.showToast(
      cleared.ok
        ? 'New game started. Saved progress was deleted.'
        : 'New game started. The old save could not be cleared.',
      cleared.ok ? 'info' : 'warning',
    );
  }

  installSaveLifecycle() {
    this.onVisibilityChange = () => {
      if (document.hidden) {
        this.saveBeforeExit();
      }
    };

    this.onPageHide = () => this.saveBeforeExit();
    this.onBeforeUnload = () => this.saveBeforeExit();

    document.addEventListener('visibilitychange', this.onVisibilityChange);
    window.addEventListener('pagehide', this.onPageHide);
    window.addEventListener('beforeunload', this.onBeforeUnload);
  }

  saveBeforeExit() {
    if (!this.saveSystem || this.saveSystem.blocked) {
      return;
    }

    this.saveSystem.saveNow(() => this.captureSaveData());
  }

  handleSaveStatus(status) {
    this.saveIndicator?.setStatus(status);
    this.inventoryPanel?.setSaveStatus(status);
  }

  handleSaveError(error) {
    const now = Date.now();

    if (now - (this.lastSaveErrorAt ?? 0) < 15000) {
      return;
    }

    this.lastSaveErrorAt = now;
    console.warn('Stickman Farm save failed.', error);
    this.prompt?.showToast(
      'Could not save. Browser storage may be full or unavailable.',
      'warning',
    );
  }

  start(onFirstFrame) {
    if (this.running) {
      return;
    }

    this.running = true;
    this.firstFrameCallback = typeof onFirstFrame === 'function' ? onFirstFrame : null;
    this.clock.start();
    this.renderer.setAnimationLoop(this.renderFrame);
  }

  stop() {
    this.running = false;
    this.clock.stop();
    this.renderer.setAnimationLoop(null);
  }

  dispose() {
    this.stop();
    this.resizeObserver.disconnect();
    window.removeEventListener('orientationchange', this.resize);
    window.removeEventListener('keydown', this.onUiKeyDown);
    document.removeEventListener('visibilitychange', this.onVisibilityChange);
    window.removeEventListener('pagehide', this.onPageHide);
    window.removeEventListener('beforeunload', this.onBeforeUnload);
    this.saveSystem?.stopAutoSave();

    this.inventoryPanel.dispose();
    this.shopPanel.dispose();
    this.unlockPanel.dispose();
    this.confirmPanel.dispose();
    this.saveIndicator.dispose();
    this.timeDisplay.dispose();
    this.input.dispose();
    this.prompt.dispose();
    this.stickman.dispose();
    this.cameraRig.dispose();
    this.world.dispose();
    this.renderer.dispose();
    this.renderer.domElement.remove();
  }
}
