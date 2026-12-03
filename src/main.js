import './style.css';

import { createBootController } from './core/boot.js';

const sceneRoot = document.querySelector('#scene-root');
const bootStatus = document.querySelector('#boot-status');
const bootText = bootStatus?.querySelector('.boot__text');

const boot = createBootController({
  sceneRoot,
  bootStatus,
  bootText,
  loadGame: () => import('./core/Game.js'),
  onReady: () => document.body.classList.add('is-ready'),
});

boot.start();
