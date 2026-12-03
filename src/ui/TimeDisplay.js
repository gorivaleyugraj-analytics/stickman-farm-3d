import { formatClock } from '../daynight/DayNightSystem.js';

/**
 * Compact HUD clock. The DOM is only touched when the displayed minute or day
 * changes, so the render loop does no unnecessary text or attribute work.
 */
export class TimeDisplay {
  constructor(root) {
    this.root = root ?? null;
    this.clockElement = root?.querySelector('[data-time-clock]') ?? null;
    this.periodElement = root?.querySelector('[data-time-period]') ?? null;
    this.signature = null;
  }

  update(day, hour, periodName) {
    if (!this.root) {
      return;
    }

    const minute = Math.floor(hour * 60);
    const signature = day * 1440 + minute;

    if (signature === this.signature) {
      return;
    }

    this.signature = signature;
    const clock = formatClock(hour);

    if (this.clockElement) {
      this.clockElement.textContent = `Day ${day} · ${clock}`;
    }

    if (this.periodElement) {
      this.periodElement.textContent = periodName;
    }

    this.root.dataset.period = periodName.toLowerCase();
    this.root.setAttribute(
      'aria-label',
      `Day ${day}, ${clock}, ${periodName}`,
    );
  }

  dispose() {
    this.root = null;
    this.clockElement = null;
    this.periodElement = null;
  }
}
