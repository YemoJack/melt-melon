(() => {
  const MM = (window.MeltMelon = window.MeltMelon || {});

  const BEST_KEY = 'melt_melon_best_v1';
  const COACH_KEY = 'melt_melon_coach_done_v1';
  const clamp = (v, min, max) => Math.max(min, Math.min(max, v));

  class MeltMelonGame {
    constructor() {
      this.dom = this.cacheDom();
      this.ctx = MM.Renderer.setupHiDPICanvas(
        this.dom.gameCanvas,
        MM.BOARD.width,
        MM.BOARD.height
      );
      this.nextCtx = MM.Renderer.setupHiDPICanvas(this.dom.nextCanvas, 130, 130);
      this.nextMobileCtx = this.dom.nextMobileCanvas
        ? MM.Renderer.setupHiDPICanvas(this.dom.nextMobileCanvas, 50, 50)
        : null;

      this.world = new MM.SoftBodyWorld({
        width: MM.BOARD.width,
        height: MM.BOARD.height,
        left: MM.BOARD.left,
        right: MM.BOARD.right,
        floor: MM.BOARD.floor,
      });
      this.feedback = new MM.Renderer.FeedbackLayer();

      this.score = 0;
      this.best = Number(localStorage.getItem(BEST_KEY) || 0);
      this.totalMerges = 0;
      this.highestTier = 0;
      this.energy = MM.ENERGY.start;

      this.simTime = 0;
      this.currentTier = 0;
      this.nextTier = 1;
      this.aimX = MM.BOARD.width * 0.5;
      this.dropCooldown = 0;
      this.isPointerDown = false;
      this.isCancelingDrop = false;

      // Pending merge charge-ups (0.08s white bridge before popping into next tier)
      this.pendingMerges = [];

      // Soften / Liquid state
      this.softenRemaining = 0;
      this.liquid = 0;

      // Tilt controls
      this.tiltInput = 0;
      this.tiltKeys = { left: false, right: false };
      this.tiltButtons = { left: false, right: false };
      this.aimKeys = { left: false, right: false };

      // Combo tracking
      this.comboCount = 0;
      this.comboTimer = 0;

      // Danger / Game Over tracking
      this.dangerTimer = 0;
      this.gameOver = false;
      this.paused = false;
      this.modalOpen = false;
      this.reducedMotion = false;

      // Tutorial state
      this.coachDismissed = localStorage.getItem(COACH_KEY) === '1';
      this.coachIndex = 0;
      this.firstDropDone = false;

      // Floating score popups
      this.popups = [];
      this.boardMessageTimer = 0;
      this.selectedRouteTier = 0;

      this.initStaticArtwork();
      this.initRouteStrip();
      this.bindEvents();
      this.startNewRound(true);

      this.lastFrameTime = performance.now();
      requestAnimationFrame((t) => this.loop(t));
    }

    cacheDom() {
      return {
        brandCanvas: document.getElementById('brand-icon'),
        goalCanvas: document.getElementById('goal-fruit'),
        gameCanvas: document.getElementById('game'),
        nextCanvas: document.getElementById('next-fruit'),
        nextMobileCanvas: document.getElementById('next-mobile'),
        nextName: document.getElementById('next-name'),
        boardWrap: document.getElementById('board-wrap'),
        boardMessage: document.getElementById('board-message'),
        dangerLine: document.getElementById('danger-line'),
        dangerNote: document.getElementById('danger-note'),
        pauseCover: document.getElementById('pause-cover'),
        tiltIndicator: document.getElementById('tilt-indicator'),
        score: document.getElementById('score'),
        best: document.getElementById('best'),
        combo: document.getElementById('combo'),
        energyBar: document.getElementById('energy-bar'),
        energyValue: document.getElementById('energy-value'),
        softenBtn: document.getElementById('soften-button'),
        softenTitle: document.getElementById('soften-title'),
        softenSub: document.getElementById('soften-sub'),
        btnTiltLeft: document.getElementById('btn-tilt-left'),
        btnTiltRight: document.getElementById('btn-tilt-right'),
        btnPause: document.getElementById('btn-pause'),
        pauseIcon: document.getElementById('pause-icon'),
        pauseLabel: document.getElementById('pause-label'),
        btnResume: document.getElementById('btn-resume'),
        btnSound: document.getElementById('btn-sound'),
        btnRestart: document.getElementById('btn-restart'),
        btnReduceMotion: document.getElementById('btn-reduce-motion'),
        coach: document.getElementById('coach'),
        coachStep: document.getElementById('coach-step'),
        coachText: document.getElementById('coach-text'),
        btnSkipCoach: document.getElementById('btn-skip-coach'),
        routeFruits: document.getElementById('route-fruits'),
        routeCaption: document.getElementById('route-caption'),
      };
    }

    initStaticArtwork() {
      const bCtx = MM.Renderer.setupHiDPICanvas(this.dom.brandCanvas, 56, 56);
      MM.Renderer.drawStaticFruit(bCtx, 10, 28, 28, 23, { angle: -0.14 });

      const gCtx = MM.Renderer.setupHiDPICanvas(this.dom.goalCanvas, 210, 210);
      MM.Renderer.drawStaticFruit(gCtx, 10, 105, 105, 86, { angle: -0.08 });

      this.syncSoundButton();
    }

    initRouteStrip() {
      const container = this.dom.routeFruits;
      container.innerHTML = '';
      this.routeButtons = [];

      MM.FRUITS.forEach((fruit, idx) => {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'route-item';
        btn.setAttribute('role', 'listitem');
        btn.dataset.tier = String(idx);

        const cv = document.createElement('canvas');
        cv.width = 100;
        cv.height = 100;
        const c = MM.Renderer.setupHiDPICanvas(cv, 50, 50);
        MM.Renderer.drawStaticFruit(c, idx, 25, 25, 19.5);

        const label = document.createElement('span');
        label.textContent = fruit.name;

        btn.appendChild(cv);
        btn.appendChild(label);
        btn.addEventListener('click', () => {
          MM.audio.playClick();
          this.selectRouteFruit(idx);
        });

        container.appendChild(btn);
        this.routeButtons.push(btn);

        if (idx < MM.FRUITS.length - 1) {
          const chev = document.createElement('span');
          chev.className = 'route-chevron';
          chev.textContent = '›';
          chev.setAttribute('aria-hidden', 'true');
          container.appendChild(chev);
        }
      });

      this.selectRouteFruit(0);
    }

    selectRouteFruit(tier) {
      this.selectedRouteTier = tier;
      this.routeButtons.forEach((btn, i) => {
        btn.classList.toggle('is-latest', i === tier);
      });
      const current = MM.FRUITS[tier];
      if (tier < MM.FRUITS.length - 1) {
        const next = MM.FRUITS[tier + 1];
        const pts = MM.getMergePoints(tier + 1);
        this.dom.routeCaption.textContent = `两颗${current.name}，合成一颗${next.name}（+${pts} 分）。`;
      } else {
        this.dom.routeCaption.textContent = `合出大${current.name}！西瓜不会消除，留在池里继续冲分。`;
      }
    }

    pickSpawnTier() {
      return Math.floor(Math.random() * MM.GAMEPLAY.spawnTierCount);
    }

    startNewRound(withStarterFruits = true) {
      this.world.clear();
      this.feedback.clear();
      this.pendingMerges = [];
      this.simTime = 0;
      this.score = 0;
      this.totalMerges = 0;
      this.highestTier = 0;
      this.energy = MM.ENERGY.start;
      this.softenRemaining = 0;
      this.liquid = 0;
      this.comboCount = 0;
      this.comboTimer = 0;
      this.dangerTimer = 0;
      this.gameOver = false;
      this.paused = false;
      this.dropCooldown = 0;
      this.firstDropDone = false;
      this.popups = [];
      this.hideBoardMessage();

      if (withStarterFruits) {
        // Place the 4 starter fruits cleanly on the tank floor (matching original layout)
        const availW = MM.BOARD.right - MM.BOARD.left;
        for (const [tier, frac] of [[1, 0.13], [3, 0.35], [0, 0.59], [2, 0.81]]) {
          const r = MM.FRUITS[tier].radius;
          this.world.add(tier, MM.BOARD.left + availW * frac, MM.BOARD.floor - r - 1, r);
          this.highestTier = Math.max(this.highestTier, tier);
        }
        this.currentTier = 3; // Orange queued so aiming at starter Orange gives an instant satisfying first merge
        this.nextTier = this.pickSpawnTier();
        this.aimX = MM.BOARD.left + availW * 0.35;
      } else {
        this.currentTier = this.pickSpawnTier();
        this.nextTier = this.pickSpawnTier();
        this.aimX = MM.BOARD.width * 0.5;
      }

      this.coachIndex = 0;
      this.updateCoachUI();
      this.updateNextPreview();
      this.updateHud();
      this.syncPauseUI();
      this.selectRouteFruit(this.highestTier);
      this.showBoardMessage('左右移动 · 松手投放', '', 2.4);
    }

    updateCoachUI() {
      if (this.coachDismissed) {
        this.dom.coach.hidden = true;
        return;
      }
      this.dom.coach.hidden = false;
      const step = MM.TUTORIAL_STEPS[Math.min(this.coachIndex, MM.TUTORIAL_STEPS.length - 1)];
      this.dom.coachStep.textContent = step.code;
      this.dom.coachText.textContent = step.text;
    }

    advanceCoach(targetIdx) {
      if (this.coachDismissed) return;
      if (targetIdx > this.coachIndex) {
        this.coachIndex = Math.min(MM.TUTORIAL_STEPS.length - 1, targetIdx);
        this.updateCoachUI();
      }
    }

    updateNextPreview() {
      const fruit = MM.FRUITS[this.nextTier];
      this.nextCtx.clearRect(0, 0, 130, 130);
      const previewR = clamp(fruit.radius * 1.15, 22, 44);
      MM.Renderer.drawStaticFruit(this.nextCtx, this.nextTier, 65, 68, previewR);
      if (this.nextMobileCtx) {
        this.nextMobileCtx.clearRect(0, 0, 50, 50);
        MM.Renderer.drawStaticFruit(this.nextMobileCtx, this.nextTier, 25, 26, clamp(fruit.radius * 0.52, 11, 19));
      }
      this.dom.nextName.textContent = fruit.name;
    }

    showBoardMessage(text, variant = '', duration = 1.6) {
      const el = this.dom.boardMessage;
      el.textContent = text;
      el.className = 'board-message' + (variant ? ` is-${variant}` : '');
      el.hidden = false;
      this.boardMessageTimer = duration;
    }

    hideBoardMessage() {
      this.dom.boardMessage.hidden = true;
      this.boardMessageTimer = 0;
    }

    getClampedAimX(x, tier = this.currentTier) {
      const r = MM.FRUITS[tier].radius;
      return clamp(x, MM.BOARD.left + r + 2, MM.BOARD.right - r - 2);
    }

    dropCurrentFruit() {
      if (this.paused || this.modalOpen || this.gameOver || this.dropCooldown > 0) return;

      const x = this.getClampedAimX(this.aimX, this.currentTier);
      const r = MM.FRUITS[this.currentTier].radius;
      this.world.add(this.currentTier, x, MM.BOARD.spawnY, r, { vy: 65 });

      MM.audio.playDrop(this.currentTier);
      this.firstDropDone = true;
      this.advanceCoach(1);

      this.currentTier = this.nextTier;
      this.nextTier = this.pickSpawnTier();
      this.aimX = this.getClampedAimX(this.aimX, this.currentTier);
      this.dropCooldown = MM.GAMEPLAY.dropCooldown;
      this.updateNextPreview();
    }

    activateSoften() {
      if (this.paused || this.modalOpen || this.gameOver) return;
      if (this.softenRemaining > 0) return;
      if (this.energy < MM.ENERGY.softenCost) return;

      this.energy = Math.max(0, this.energy - MM.ENERGY.softenCost);
      this.softenRemaining = MM.ENERGY.softenDuration;

      // Gentle kneading impulse frees wedged contacts and makes softening immediately tangible
      for (const body of this.world.bodies) {
        const upward = Math.min(130, 75 + body.r * 0.8);
        for (const p of body.points) {
          p.vx += (p.x - body.x) * 0.9;
          p.vy -= upward + (p.y - body.y) * 0.6;
        }
        body.vy -= upward;
        body.impactExcitation = Math.max(body.impactExcitation, 0.32);
        this.world.wake(body);
      }

      this.feedback.add({ type: 'soften' });
      MM.audio.playSoften();
      this.advanceCoach(3);
      this.updateHud();
    }

    commitMerges() {
      // Execute charge-ups whose 0.08s glow bridge completed
      const ready = this.pendingMerges.filter((pair) => this.simTime >= pair.readyAt);
      this.pendingMerges = this.pendingMerges.filter((pair) => this.simTime < pair.readyAt);

      for (const pair of ready) {
        const first = this.world.bodies.find((b) => b.id === pair.firstId);
        const second = this.world.bodies.find((b) => b.id === pair.secondId);
        if (first && second) this.finishMerge(first, second);
      }

      // Queue new same-tier contacts
      const reserved = new Set(this.pendingMerges.flatMap((p) => [p.firstId, p.secondId]));
      const active = new Set(this.world.bodies.map((b) => b.id));
      const contacts = this.world
        .getContacts()
        .sort((a, b) => Math.min(a[0].id, a[1].id) - Math.min(b[0].id, b[1].id));

      for (const [first, second] of contacts) {
        if (
          first.level >= MM.FRUITS.length - 1 ||
          first.level !== second.level ||
          first.age < 0.24 ||
          second.age < 0.24 ||
          reserved.has(first.id) ||
          reserved.has(second.id) ||
          !active.has(first.id) ||
          !active.has(second.id)
        ) {
          continue;
        }
        reserved.add(first.id);
        reserved.add(second.id);
        const readyAt = this.simTime + 0.08;
        first.mergingUntil = second.mergingUntil = readyAt;
        this.pendingMerges.push({ firstId: first.id, secondId: second.id, readyAt });
        this.feedback.add({
          type: 'merge-start',
          parentIds: [first.id, second.id],
          level: first.level,
          x: (first.x + second.x) * 0.5,
          y: (first.y + second.y) * 0.5,
          radius: first.r,
        });
      }
    }

    finishMerge(first, second) {
      if (first.level !== second.level || first.level >= MM.FRUITS.length - 1) return;

      const m1 = first.r ** 2;
      const m2 = second.r ** 2;
      const totalM = m1 + m2;
      const x = (first.x * m1 + second.x * m2) / totalM;
      const y = (first.y * m1 + second.y * m2) / totalM;
      const vx = (first.vx * m1 + second.vx * m2) / totalM;
      const vy = (first.vy * m1 + second.vy * m2) / totalM;
      const toTier = first.level + 1;

      this.world.remove([first.id, second.id]);

      const nextR = MM.FRUITS[toTier].radius;
      this.world.add(toTier, x, y, nextR, {
        vx,
        vy,
        growFrom: 0.88,
        growthSeconds: 0.18,
      });

      this.totalMerges += 1;
      if (toTier > this.highestTier) {
        this.highestTier = toTier;
        this.selectRouteFruit(toTier);
      }

      if (this.comboTimer > 0) {
        this.comboCount += 1;
      } else {
        this.comboCount = 1;
      }
      this.comboTimer = MM.GAMEPLAY.comboWindowSec;

      const basePoints = MM.getMergePoints(toTier);
      const comboBonus = this.comboCount >= 2 ? Math.round(basePoints * 0.25 * (this.comboCount - 1)) : 0;
      const gained = basePoints + comboBonus;
      this.score += gained;

      if (this.score > this.best) {
        this.best = this.score;
        localStorage.setItem(BEST_KEY, String(this.best));
      }

      this.energy = Math.min(MM.ENERGY.max, this.energy + MM.ENERGY.mergeGain);

      MM.audio.playMerge(toTier, this.comboCount);
      this.advanceCoach(2);

      this.feedback.add({
        type: 'merge',
        level: toTier,
        x,
        y,
        radius: nextR,
      });

      this.popups.push({
        x,
        y: y - nextR * 0.45,
        text: `+${gained}`,
        color: this.comboCount >= 2 ? '#ec7768' : '#244638',
        life: 0.9,
        maxLife: 0.9,
        large: toTier >= 7 || this.comboCount >= 2,
      });

      if (toTier === MM.FRUITS.length - 1) {
        this.showBoardMessage('合出大西瓜了！继续冲分吧 🍉', 'soft', 3.2);
      }

      this.updateHud();
    }

    setPaused(flag) {
      if (this.gameOver) return;
      this.paused = flag;
      this.syncPauseUI();
    }

    syncPauseUI() {
      this.dom.pauseCover.hidden = !this.paused;
      this.dom.btnPause.setAttribute('aria-pressed', String(this.paused));
      this.dom.pauseIcon.textContent = this.paused ? '▶' : '‖';
      this.dom.pauseLabel.textContent = this.paused ? '继续' : '暂停';
    }

    syncSoundButton() {
      const muted = MM.audio.muted;
      this.dom.btnSound.classList.toggle('is-muted', muted);
      this.dom.btnSound.setAttribute('aria-pressed', String(muted));
    }

    triggerGameOver() {
      this.gameOver = true;
      this.tiltInput = 0;
      MM.audio.playGameOver();
      if (MM.Modals && MM.Modals.openGameOver) {
        MM.Modals.openGameOver({
          score: this.score,
          best: this.best,
          highestTier: this.highestTier,
          totalMerges: this.totalMerges,
          isNewBest: this.score > 0 && this.score >= this.best,
        });
      }
    }

    updateHud() {
      this.dom.score.textContent = String(this.score);
      this.dom.best.textContent = String(this.best);

      if (this.comboCount >= 2 && this.comboTimer > 0) {
        this.dom.combo.hidden = false;
        this.dom.combo.textContent = `连续合成 ${this.comboCount} 次`;
      } else {
        this.dom.combo.hidden = true;
      }

      const roundedEnergy = Math.floor(this.energy);
      this.dom.energyBar.value = this.energy;
      this.dom.energyValue.textContent = String(roundedEnergy);

      const btn = this.dom.softenBtn;
      if (this.softenRemaining > 0) {
        btn.classList.add('is-active');
        btn.disabled = false;
        this.dom.softenTitle.textContent = '软乎乎的…';
        this.dom.softenSub.textContent = `还有 ${this.softenRemaining.toFixed(1)} 秒`;
      } else if (this.energy >= MM.ENERGY.softenCost) {
        btn.classList.remove('is-active');
        btn.disabled = false;
        this.dom.softenTitle.textContent = '揉软一下';
        this.dom.softenSub.textContent = `挤进空隙 · 消耗 ${MM.ENERGY.softenCost}`;
      } else {
        btn.classList.remove('is-active');
        btn.disabled = true;
        const mergesNeeded = Math.ceil((MM.ENERGY.softenCost - this.energy) / MM.ENERGY.mergeGain);
        this.dom.softenTitle.textContent = '再攒一点能量';
        this.dom.softenSub.textContent = `再合成 ${mergesNeeded} 次就能用`;
      }

      const canTilt = this.energy > 0.5 && !this.gameOver;
      this.dom.btnTiltLeft.disabled = !canTilt;
      this.dom.btnTiltRight.disabled = !canTilt;
      this.dom.boardWrap.classList.toggle('is-softened', this.softenRemaining > 0);
    }

    bindEvents() {
      const canvas = this.dom.gameCanvas;

      const pointerToLogical = (ev) => {
        const rect = canvas.getBoundingClientRect();
        const x = ((ev.clientX - rect.left) / rect.width) * MM.BOARD.width;
        const y = ((ev.clientY - rect.top) / rect.height) * MM.BOARD.height;
        const inside =
          ev.clientX >= rect.left &&
          ev.clientX <= rect.right &&
          ev.clientY >= rect.top &&
          ev.clientY <= rect.bottom;
        return { x, y, inside };
      };

      canvas.addEventListener('pointerdown', (ev) => {
        if (this.paused || this.modalOpen || this.gameOver) return;
        if (ev.button !== 0 && ev.pointerType === 'mouse') return;
        canvas.setPointerCapture(ev.pointerId);
        this.isPointerDown = true;
        const pt = pointerToLogical(ev);
        this.isCancelingDrop = !pt.inside;
        this.aimX = this.getClampedAimX(pt.x);
      });

      canvas.addEventListener('pointermove', (ev) => {
        if (this.paused || this.modalOpen || this.gameOver) return;
        const pt = pointerToLogical(ev);
        if (this.isPointerDown) {
          this.isCancelingDrop = !pt.inside;
          if (pt.inside) this.aimX = this.getClampedAimX(pt.x);
        } else if (pt.inside) {
          this.aimX = this.getClampedAimX(pt.x);
        }
      });

      const finishPointer = (ev) => {
        if (!this.isPointerDown) return;
        this.isPointerDown = false;
        const pt = pointerToLogical(ev);
        const canceled = !pt.inside || this.isCancelingDrop;
        this.isCancelingDrop = false;
        if (canceled) {
          this.showBoardMessage('已取消这次投放', 'cancel', 1.15);
        } else {
          this.aimX = this.getClampedAimX(pt.x);
          this.dropCurrentFruit();
        }
      };

      canvas.addEventListener('pointerup', finishPointer);
      canvas.addEventListener('pointercancel', () => {
        this.isPointerDown = false;
        this.isCancelingDrop = false;
      });

      this.dom.softenBtn.addEventListener('click', () => {
        this.activateSoften();
      });

      const bindHoldTilt = (btn, dirKey) => {
        const start = (e) => {
          e.preventDefault();
          if (this.paused || this.modalOpen || this.gameOver) return;
          this.tiltButtons[dirKey] = true;
          btn.classList.add('is-active');
        };
        const stop = () => {
          this.tiltButtons[dirKey] = false;
          btn.classList.remove('is-active');
        };
        btn.addEventListener('pointerdown', start);
        btn.addEventListener('pointerup', stop);
        btn.addEventListener('pointerleave', stop);
        btn.addEventListener('pointercancel', stop);
      };
      bindHoldTilt(this.dom.btnTiltLeft, 'left');
      bindHoldTilt(this.dom.btnTiltRight, 'right');

      this.dom.btnPause.addEventListener('click', () => {
        MM.audio.playClick();
        this.setPaused(!this.paused);
      });

      this.dom.btnResume.addEventListener('click', () => {
        MM.audio.playClick();
        this.setPaused(false);
      });

      this.dom.btnSound.addEventListener('click', () => {
        MM.audio.toggleMute();
        this.syncSoundButton();
      });

      this.dom.btnSkipCoach.addEventListener('click', () => {
        this.coachDismissed = true;
        localStorage.setItem(COACH_KEY, '1');
        this.updateCoachUI();
      });

      this.dom.btnReduceMotion.addEventListener('click', () => {
        this.reducedMotion = !this.reducedMotion;
        document.body.dataset.reduced = String(this.reducedMotion);
        this.dom.btnReduceMotion.setAttribute('aria-pressed', String(this.reducedMotion));
        this.dom.btnReduceMotion.textContent = this.reducedMotion ? '恢复完整动态' : '减少动态效果';
      });

      window.addEventListener('blur', () => {
        this.tiltKeys.left = false;
        this.tiltKeys.right = false;
        this.tiltButtons.left = false;
        this.tiltButtons.right = false;
        this.aimKeys.left = false;
        this.aimKeys.right = false;
        if (!this.gameOver && !this.modalOpen && this.firstDropDone) {
          this.setPaused(true);
        }
      });

      window.addEventListener('keydown', (ev) => {
        if (ev.key === 'Escape' && MM.Modals && MM.Modals.hasOpenModal()) {
          MM.Modals.closeAll();
          return;
        }
        if (this.modalOpen) return;

        if (ev.key === 'p' || ev.key === 'P') {
          ev.preventDefault();
          this.setPaused(!this.paused);
          return;
        }
        if (this.paused || this.gameOver) return;

        if (ev.key === 'ArrowLeft') {
          ev.preventDefault();
          this.aimKeys.left = true;
        } else if (ev.key === 'ArrowRight') {
          ev.preventDefault();
          this.aimKeys.right = true;
        } else if (ev.key === 'Enter') {
          ev.preventDefault();
          this.dropCurrentFruit();
        } else if (ev.code === 'Space') {
          ev.preventDefault();
          this.activateSoften();
        } else if (ev.key === 'a' || ev.key === 'A') {
          this.tiltKeys.left = true;
          this.dom.btnTiltLeft.classList.add('is-active');
        } else if (ev.key === 'd' || ev.key === 'D') {
          this.tiltKeys.right = true;
          this.dom.btnTiltRight.classList.add('is-active');
        }
      });

      window.addEventListener('keyup', (ev) => {
        if (ev.key === 'ArrowLeft') this.aimKeys.left = false;
        else if (ev.key === 'ArrowRight') this.aimKeys.right = false;
        else if (ev.key === 'a' || ev.key === 'A') {
          this.tiltKeys.left = false;
          this.dom.btnTiltLeft.classList.remove('is-active');
        } else if (ev.key === 'd' || ev.key === 'D') {
          this.tiltKeys.right = false;
          this.dom.btnTiltRight.classList.remove('is-active');
        }
      });
    }

    update(dt) {
      if (this.paused || this.modalOpen || this.gameOver) return;

      this.simTime += dt;

      const aimDir = (this.aimKeys.right ? 1 : 0) - (this.aimKeys.left ? 1 : 0);
      if (aimDir !== 0) {
        this.aimX = this.getClampedAimX(this.aimX + aimDir * 270 * dt);
      }

      if (this.dropCooldown > 0) {
        this.dropCooldown = Math.max(0, this.dropCooldown - dt);
      }

      if (this.comboTimer > 0) {
        this.comboTimer -= dt;
        if (this.comboTimer <= 0) {
          this.comboCount = 0;
          this.dom.combo.hidden = true;
        }
      }

      // Soften active countdown + gentle smooth recovery when done
      if (this.softenRemaining > 0) {
        this.softenRemaining = Math.max(0, this.softenRemaining - dt);
        this.liquid += (1 - this.liquid) * (1 - Math.exp(-9 * dt));
        this.dom.boardMessage.textContent = `软乎乎的 · 还剩 ${this.softenRemaining.toFixed(1)} 秒`;
        this.dom.boardMessage.className = 'board-message is-soft';
        this.dom.boardMessage.hidden = false;
        this.updateHud();
        if (this.softenRemaining <= 0) {
          this.hideBoardMessage();
          this.updateHud();
        }
      } else {
        // Gradually recover back to firm plump shape over ~0.8s
        this.liquid += (0 - this.liquid) * (1 - Math.exp(-3.2 * dt));
        if (this.liquid < 0.002) this.liquid = 0;
        if (this.boardMessageTimer > 0) {
          this.boardMessageTimer -= dt;
          if (this.boardMessageTimer <= 0) this.hideBoardMessage();
        }
      }

      // Tank Tilt + Juice Energy drain
      const rawTilt =
        (this.tiltKeys.right || this.tiltButtons.right ? 1 : 0) -
        (this.tiltKeys.left || this.tiltButtons.left ? 1 : 0);

      if (rawTilt !== 0 && this.energy > 0) {
        this.tiltInput = rawTilt;
        this.energy = Math.max(0, this.energy - MM.ENERGY.tiltCostPerSec * dt);
        this.updateHud();
      } else {
        this.tiltInput = 0;
      }

      // Visual tank lean & indicator bar
      const visualDeg = this.tiltInput * (this.reducedMotion ? 0 : 2.6);
      this.dom.boardWrap.style.transform =
        Math.abs(visualDeg) > 0.05 ? `rotate(${visualDeg.toFixed(2)}deg)` : '';

      const barDeg = this.tiltInput * 12;
      this.dom.tiltIndicator.style.transform = `rotate(${barDeg.toFixed(2)}deg)`;
      this.dom.tiltIndicator.classList.toggle('is-tilting', this.tiltInput !== 0);

      // Step 18-node XPBD + SAT soft-body physics
      this.world.step(dt, { liquid: this.liquid, tilt: this.tiltInput });

      // Consume genuine impact events for ripples & clean sound (zero resting buzz!)
      for (const impact of this.world.takeImpactEvents()) {
        this.feedback.add({ type: 'impact', ...impact });
        if (impact.speed > 135) {
          const intensity = clamp((impact.speed - 120) / 720, 0.08, 1);
          MM.audio.playImpact(intensity, impact.tier || 0);
        }
      }

      // Process 0.08s merge charge-ups & completions
      this.commitMerges();

      // Advance visual feedback & score popups
      this.feedback.advance(dt);
      for (let i = this.popups.length - 1; i >= 0; i--) {
        const p = this.popups[i];
        p.y -= 34 * dt;
        p.life -= dt;
        if (p.life <= 0) this.popups.splice(i, 1);
      }

      // Danger line check (matching original: body.age > 2 && any point above warningY)
      const overflow = this.world.bodies.some(
        (b) => b.age > 2 && b.points.some((p) => p.y < MM.BOARD.dangerY)
      );
      if (overflow) {
        this.dangerTimer += dt;
        const leftSec = Math.max(0, MM.GAMEPLAY.dangerLimitSec - this.dangerTimer);
        this.dom.dangerLine.classList.add('is-danger');
        this.dom.dangerNote.hidden = false;
        this.dom.dangerNote.textContent = `快满了，腾点空隙 · ${leftSec.toFixed(1)}s`;
        if (this.dangerTimer >= MM.GAMEPLAY.dangerLimitSec) {
          this.triggerGameOver();
          return;
        }
      } else {
        this.dangerTimer = Math.max(0, this.dangerTimer - dt * 2);
        if (this.dangerTimer < 0.05) {
          this.dom.dangerLine.classList.remove('is-danger');
          this.dom.dangerNote.hidden = true;
        }
      }
    }

    render() {
      const ctx = this.ctx;
      const W = MM.BOARD.width;
      const H = MM.BOARD.height;
      ctx.clearRect(0, 0, W, H);

      // Under-fruit effects (impact ripples, merge radial glow, soften waves)
      this.feedback.draw(ctx, this.world.bodies, {
        reducedMotion: this.reducedMotion,
        layer: 'under',
      });

      // Aim vertical guide line & floating fruit above glass rim
      if (!this.gameOver && this.dropCooldown <= 0.12) {
        const x = this.getClampedAimX(this.aimX, this.currentTier);
        const y = MM.BOARD.spawnY;
        const r = MM.FRUITS[this.currentTier].radius;

        ctx.save();
        ctx.setLineDash([4, 6]);
        ctx.strokeStyle = this.isCancelingDrop
          ? 'rgba(236, 119, 104, 0.45)'
          : 'rgba(122, 148, 104, 0.35)';
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.moveTo(x, y + r + 4);
        ctx.lineTo(x, MM.BOARD.floor - 4);
        ctx.stroke();

        // Subtle landing guide ring on first drop
        if (!this.firstDropDone && !this.coachDismissed) {
          ctx.setLineDash([4, 4]);
          ctx.strokeStyle = 'rgba(122, 148, 104, 0.45)';
          ctx.lineWidth = 1.5;
          ctx.beginPath();
          ctx.arc(x, MM.BOARD.floor - 88, r + 4, 0, Math.PI * 2);
          ctx.stroke();
        }
        ctx.restore();

        MM.Renderer.drawStaticFruit(ctx, this.currentTier, x, y, r, {
          ghost: this.isCancelingDrop,
          aimX: x,
          time: this.simTime,
        });
      }

      // Draw all 18-node soft-body fruits (eyes playfully track aimX!)
      for (const body of this.world.bodies) {
        MM.Renderer.drawSoftFruit(ctx, body, {
          liquid: this.liquid,
          softened: this.softenRemaining > 0,
          time: this.simTime,
          aimX: this.aimX,
          reducedMotion: this.reducedMotion,
        });
      }

      // Over-fruit effects (merge-start white bridge, merge burst shockwave + droplets)
      this.feedback.draw(ctx, this.world.bodies, {
        reducedMotion: this.reducedMotion,
        layer: 'over',
      });

      // Double-lined curled-lip botanical glass tank rim drawn cleanly around pool
      MM.Renderer.drawTankGlassRim(ctx, MM.BOARD);

      // Floating serif score popups
      for (const p of this.popups) {
        ctx.save();
        ctx.globalAlpha = Math.min(1, (p.life / p.maxLife) * 1.4);
        ctx.font = `${p.large ? '700 22px' : '700 17px'} Georgia, "Songti SC", serif`;
        ctx.textAlign = 'center';
        ctx.lineWidth = 3.5;
        ctx.strokeStyle = 'rgba(255, 253, 245, 0.92)';
        ctx.strokeText(p.text, p.x, p.y);
        ctx.fillStyle = p.color;
        ctx.fillText(p.text, p.x, p.y);
        ctx.restore();
      }
    }

    loop(now) {
      const dt = Math.min(0.05, Math.max(0.001, (now - this.lastFrameTime) / 1000));
      this.lastFrameTime = now;

      this.update(dt);
      this.render();

      if (MM.Modals && MM.Modals.tick) {
        MM.Modals.tick(dt);
      }

      requestAnimationFrame((t) => this.loop(t));
    }
  }

  window.addEventListener('DOMContentLoaded', () => {
    MM.game = new MeltMelonGame();
    if (MM.Modals && MM.Modals.init) {
      MM.Modals.init(MM.game);
    }
  });
})();
