(() => {
  const MM = (window.MeltMelon = window.MeltMelon || {});

  class SoftenLessonController {
    constructor() {
      this.canvas = document.getElementById('lesson-canvas');
      this.statusEl = document.getElementById('lesson-status');
      this.softenBtn = document.getElementById('btn-lesson-soften');
      this.softenLabel = document.getElementById('lesson-soften-label');
      this.resetBtn = document.getElementById('btn-lesson-reset');

      // Exact original lesson geometry (460×640 logical space scaled cleanly into canvas)
      this.bounds = { width: 460, height: 640, left: 24, right: 436, floor: 615 };
      this.obstacles = [
        { x: 150, y: 320, r: 55 },
        { x: 310, y: 320, r: 55 },
      ];
      this.ctx = MM.Renderer.setupHiDPICanvas(this.canvas, 360, 440);
      this.active = false;
      this.softenRemaining = 0;
      this.liquid = 0;
      this.merged = false;
      this.simTime = 0;
      this.feedback = new MM.Renderer.FeedbackLayer();

      this.world = new MM.SoftBodyWorld({
        ...this.bounds,
        obstacles: this.obstacles.map((o) => ({ ...o })),
      });

      this.softenBtn.addEventListener('click', () => {
        if (this.merged || this.softenRemaining > 0) return;
        this.softenRemaining = 2.4;
        MM.audio.playSoften();
        this.feedback.add({ type: 'soften' });
        this.statusEl.textContent = '果肉变软了，正在挤过缝隙…';
        this.syncButton();
      });

      this.resetBtn.addEventListener('click', () => {
        MM.audio.playClick();
        this.reset();
      });
    }

    reset() {
      this.world.clear();
      this.feedback.clear();
      this.softenRemaining = 0;
      this.liquid = 0;
      this.merged = false;
      this.simTime = 0;
      this.statusEl.textContent = '差一点，就能碰到伙伴。';

      // Two Kiwis (level 6, r = 40): upper wedged above 50px gap, lower resting on floor
      this.upperId = this.world.add(6, 230, 215, 40).id;
      this.lowerId = this.world.add(6, 230, 575, 40).id;

      // Prewarm until upper Kiwi is genuinely settled & blocked above the gap
      for (let i = 0; i < 90; i++) {
        this.world.step(1 / 60, { liquid: 0, tilt: 0 });
      }
      this.syncButton();
      this.render();
    }

    syncButton() {
      if (this.merged) {
        this.softenBtn.classList.remove('is-active');
        this.softenBtn.disabled = true;
        this.softenLabel.textContent = '合出蜜桃啦';
      } else if (this.softenRemaining > 0) {
        this.softenBtn.classList.add('is-active');
        this.softenBtn.disabled = false;
        this.softenLabel.textContent = `揉软中… ${this.softenRemaining.toFixed(1)}s`;
      } else {
        this.softenBtn.classList.remove('is-active');
        this.softenBtn.disabled = false;
        this.softenLabel.textContent = '揉软看看';
      }
    }

    open() {
      this.active = true;
      this.reset();
    }

    close() {
      this.active = false;
    }

    tick(dt) {
      if (!this.active) return;

      this.simTime += dt;
      if (this.softenRemaining > 0) {
        this.softenRemaining = Math.max(0, this.softenRemaining - dt);
        this.liquid += (1 - this.liquid) * (1 - Math.exp(-9 * dt));
        this.syncButton();
      } else {
        this.liquid += (0 - this.liquid) * (1 - Math.exp(-3.5 * dt));
      }

      this.world.step(dt, { liquid: this.liquid, tilt: 0 });
      this.feedback.advance(dt);

      // Merge on genuine SoftWorld contact
      if (!this.merged) {
        const pair = this.world
          .getContacts()
          .find(
            ([a, b]) =>
              (a.id === this.upperId && b.id === this.lowerId) ||
              (a.id === this.lowerId && b.id === this.upperId)
          );
        if (pair) {
          const [a, b] = pair;
          const x = (a.x + b.x) * 0.5;
          const y = (a.y + b.y) * 0.5;
          const vx = (a.vx + b.vx) * 0.5;
          const vy = (a.vy + b.vy) * 0.5;
          this.world.remove([a.id, b.id]);
          this.world.add(7, x, y, Math.SQRT2 * 40, { vx, vy, growFrom: 0.85, growthSeconds: 0.2 });
          this.merged = true;
          MM.audio.playMerge(7, 2);
          this.feedback.add({ type: 'merge', level: 7, x, y, radius: Math.SQRT2 * 40 });
          this.statusEl.textContent = '挤过去，合在一起了！';
          this.syncButton();
        }
      }

      this.render();
    }

    render() {
      const ctx = this.ctx;
      const cw = 360;
      const ch = 440;
      ctx.clearRect(0, 0, cw, ch);

      const scale = Math.min(cw / this.bounds.width, ch / (this.bounds.height - 90));
      const ox = (cw - this.bounds.width * scale) * 0.5;
      const oy = -94 * scale + (ch - (this.bounds.height - 90) * scale) * 0.5;

      ctx.save();
      ctx.translate(ox, oy);
      ctx.scale(scale, scale);

      // Pool frame
      ctx.fillStyle = '#fffef5';
      ctx.strokeStyle = '#c1cfad';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.roundRect(this.bounds.left, 112, this.bounds.right - this.bounds.left, this.bounds.floor - 112, 22);
      ctx.fill();
      ctx.stroke();

      // Target dashed circle around bottom Kiwi
      ctx.save();
      ctx.strokeStyle = '#d7dfc3';
      ctx.lineWidth = 1.6;
      ctx.setLineDash([4, 6]);
      ctx.beginPath();
      ctx.arc(230, 565, 56, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();

      // Under-fruit effects
      this.feedback.draw(ctx, this.world.bodies, { layer: 'under' });

      // Obstacles
      for (const obs of this.obstacles) {
        const grad = ctx.createLinearGradient(obs.x, obs.y - obs.r, obs.x, obs.y + obs.r);
        grad.addColorStop(0, '#e3ead3');
        grad.addColorStop(1, '#bdcba6');
        ctx.beginPath();
        ctx.arc(obs.x, obs.y, obs.r, 0, Math.PI * 2);
        ctx.fillStyle = grad;
        ctx.fill();
        ctx.strokeStyle = '#829868';
        ctx.lineWidth = 2;
        ctx.stroke();

        ctx.beginPath();
        ctx.arc(obs.x, obs.y, 8, 0, Math.PI * 2);
        ctx.fillStyle = '#f8faed';
        ctx.fill();
        ctx.strokeStyle = '#8c9d77';
        ctx.lineWidth = 1.5;
        ctx.stroke();
      }

      // Soft-body fruits
      for (const body of this.world.bodies) {
        MM.Renderer.drawSoftFruit(ctx, body, {
          liquid: this.liquid,
          softened: this.softenRemaining > 0,
          time: this.simTime,
        });
      }

      this.feedback.draw(ctx, this.world.bodies, { layer: 'over' });

      // Foreground narrow-gap measurement label cleanly placed below gap center
      if (!this.merged) {
        ctx.save();
        ctx.strokeStyle = '#82946e';
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.moveTo(205, 320);
        ctx.lineTo(255, 320);
        ctx.moveTo(205, 314);
        ctx.lineTo(205, 326);
        ctx.moveTo(255, 314);
        ctx.lineTo(255, 326);
        ctx.stroke();

        ctx.fillStyle = 'rgba(255, 253, 245, 0.92)';
        ctx.strokeStyle = 'rgba(130, 152, 104, 0.45)';
        ctx.beginPath();
        ctx.roundRect(195, 336, 70, 24, 12);
        ctx.fill();
        ctx.stroke();

        ctx.font = '600 13px "PingFang SC", sans-serif';
        ctx.fillStyle = '#587148';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('有点窄', 230, 348.5);
        ctx.restore();
      }

      ctx.restore();
    }
  }

  class MotionLabController {
    constructor() {
      this.canvas = document.getElementById('lab-canvas');
      this.clockEl = document.getElementById('lab-clock');
      this.metricsEl = document.getElementById('lab-metrics');
      this.scrubber = document.getElementById('lab-scrubber');
      this.showNodesEl = document.getElementById('lab-show-nodes');
      this.btnSpeed = document.getElementById('btn-lab-speed');
      this.btnPlay = document.getElementById('btn-lab-play');
      this.btnStep = document.getElementById('btn-lab-step');
      this.btnReset = document.getElementById('btn-lab-reset');
      this.sceneButtons = Array.from(document.querySelectorAll('[data-lab-scene]'));

      this.worldW = 460;
      this.worldH = 640;
      this.canvasW = 440;
      this.canvasH = 380;
      this.ctx = MM.Renderer.setupHiDPICanvas(this.canvas, this.canvasW, this.canvasH);

      this.active = false;
      this.scene = 'drop';
      this.playing = true;
      this.speed = 0.25;
      this.accumulator = 0;
      this.maxFrames = 210; // 3.5s at 60Hz
      this.frames = [];
      this.frameIndex = 0;
      this.pendingMerges = [];

      this.world = new MM.SoftBodyWorld({
        width: this.worldW,
        height: this.worldH,
        left: 24,
        right: 436,
        floor: 615,
      });

      this.bindEvents();
    }

    bindEvents() {
      this.sceneButtons.forEach((btn) => {
        btn.addEventListener('click', () => {
          MM.audio.playClick();
          this.loadScene(btn.dataset.labScene);
        });
      });

      this.btnSpeed.addEventListener('click', () => {
        this.speed = this.speed === 0.25 ? 1 : 0.25;
        this.btnSpeed.textContent = this.speed === 0.25 ? '0.25x' : '1x';
      });

      this.btnPlay.addEventListener('click', () => {
        this.playing = !this.playing;
        this.btnPlay.textContent = this.playing ? '暂停' : '继续';
      });

      this.btnStep.addEventListener('click', () => {
        this.playing = false;
        this.btnPlay.textContent = '继续';
        this.stepOneFrame();
      });

      this.btnReset.addEventListener('click', () => {
        this.loadScene(this.scene);
      });

      this.scrubber.addEventListener('input', () => {
        this.playing = false;
        this.btnPlay.textContent = '继续';
        this.frameIndex = Math.max(0, Math.min(this.frames.length - 1, Number(this.scrubber.value)));
        this.renderCurrentFrame();
      });

      this.showNodesEl.addEventListener('change', () => {
        this.renderCurrentFrame();
      });
    }

    loadScene(sceneName) {
      this.scene = sceneName;
      this.sceneButtons.forEach((b) => {
        b.classList.toggle('is-active', b.dataset.labScene === sceneName);
      });

      this.world.clear();
      this.pendingMerges = [];
      this.frames = [];
      this.frameIndex = 0;
      this.accumulator = 0;
      this.playing = true;
      this.btnPlay.textContent = '暂停';

      if (sceneName === 'drop') {
        this.world.add(4, 230, 140, 64, { vy: 70 }); // Lemon drop
      } else if (sceneName === 'collide') {
        const lowerR = 16 * Math.SQRT2 ** 5; // ~90.5px Apple
        this.world.add(5, 252, this.world.floor - lowerR - 1, lowerR);
        this.world.add(2, 213, 140, 32, { vy: 70 }); // Cherry dropping on Apple
      } else if (sceneName === 'merge') {
        const r = MM.FRUITS[3].radius * 1.4;
        this.world.add(3, 230, this.world.floor - r - 1, r);
        this.world.add(3, 230, 170, r, { vy: 70 });
      }

      this.recordFrame();
      this.renderCurrentFrame();
    }

    recordFrame() {
      this.frames.push({
        time: this.world.time,
        bodies: this.world.cloneBodies(),
      });
      this.frameIndex = this.frames.length - 1;
      this.scrubber.max = String(Math.max(0, this.frames.length - 1));
      this.scrubber.value = String(this.frameIndex);
    }

    stepOneFrame() {
      if (this.frameIndex < this.frames.length - 1) {
        this.frameIndex += 1;
        this.scrubber.value = String(this.frameIndex);
      } else if (this.frames.length < this.maxFrames) {
        this.world.step(1 / 60, { liquid: 0, tilt: 0 });
        this.world.takeImpactEvents();

        if (this.scene === 'merge') {
          const contacts = this.world.getContacts();
          for (const [a, b] of contacts) {
            if (a.level === b.level && a.age > 0.24 && b.age > 0.24) {
              const x = (a.x + b.x) * 0.5;
              const y = (a.y + b.y) * 0.5;
              const vx = (a.vx + b.vx) * 0.5;
              const vy = (a.vy + b.vy) * 0.5;
              const lvl = a.level + 1;
              this.world.remove([a.id, b.id]);
              this.world.add(lvl, x, y, MM.FRUITS[lvl].radius * 1.4, { vx, vy, growFrom: 0.88, growthSeconds: 0.18 });
              break;
            }
          }
        }

        this.recordFrame();
      } else {
        this.frameIndex = 0;
        this.scrubber.value = '0';
      }
      this.renderCurrentFrame();
    }

    open() {
      this.active = true;
      this.loadScene(this.scene);
    }

    close() {
      this.active = false;
    }

    tick(dt) {
      if (!this.active || !this.playing) return;
      this.accumulator += dt * this.speed;
      const fixedStep = 1 / 60;
      let stepped = false;
      while (this.accumulator >= fixedStep) {
        this.accumulator -= fixedStep;
        this.stepOneFrame();
        stepped = true;
      }
      if (!stepped) this.renderCurrentFrame();
    }

    renderCurrentFrame() {
      const frame = this.frames[this.frameIndex];
      if (!frame) return;

      const ctx = this.ctx;
      ctx.clearRect(0, 0, this.canvasW, this.canvasH);

      const scale = Math.min(this.canvasW / this.worldW, this.canvasH / (this.worldH - 70));
      const ox = (this.canvasW - this.worldW * scale) * 0.5;
      const oy = -70 * scale + (this.canvasH - (this.worldH - 70) * scale) * 0.5;

      ctx.save();
      ctx.translate(ox, oy);
      ctx.scale(scale, scale);

      // Subtle pool & height lines
      ctx.strokeStyle = '#dce4d1';
      ctx.lineWidth = 1;
      ctx.setLineDash([2, 8]);
      for (let y = 115; y < this.world.floor; y += 100) {
        ctx.beginPath();
        ctx.moveTo(this.world.left, y);
        ctx.lineTo(this.world.right, y);
        ctx.stroke();
      }
      ctx.setLineDash([]);
      ctx.strokeStyle = '#b4c39f';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(this.world.left, 82);
      ctx.lineTo(this.world.left, this.world.floor);
      ctx.lineTo(this.world.right, this.world.floor);
      ctx.lineTo(this.world.right, 82);
      ctx.stroke();

      const showNodes = this.showNodesEl.checked;
      for (const body of frame.bodies) {
        MM.Renderer.drawSoftFruit(ctx, body, {
          time: frame.time,
          showNodes,
        });
      }

      ctx.restore();

      this.clockEl.textContent = `${frame.time.toFixed(3)} s`;
      if (frame.bodies.length > 0) {
        const focus = frame.bodies[frame.bodies.length - 1];
        const def = MM.FRUITS[focus.tier];
        const w = focus.width.toFixed(1);
        const h = focus.height.toFixed(1);
        const ratio = (focus.width / Math.max(focus.height, 0.001)).toFixed(3);
        this.metricsEl.textContent = `${def.name} · 宽 ${w} / 高 ${h} · W/H ${ratio}`;
      } else {
        this.metricsEl.textContent = '--';
      }
    }
  }

  class ModalManager {
    constructor() {
      this.game = null;
      this.currentModal = null;
      this.modals = {
        rules: document.getElementById('modal-rules'),
        lesson: document.getElementById('modal-lesson'),
        lab: document.getElementById('modal-lab'),
        restart: document.getElementById('modal-restart'),
        gameover: document.getElementById('modal-gameover'),
      };
      this.lesson = new SoftenLessonController();
      this.lab = new MotionLabController();
      this.gameoverCtx = MM.Renderer.setupHiDPICanvas(
        document.getElementById('gameover-fruit'),
        104,
        104
      );
    }

    init(game) {
      this.game = game;

      document.getElementById('btn-rules').addEventListener('click', () => {
        MM.audio.playClick();
        this.open('rules');
      });

      document.getElementById('btn-open-lesson').addEventListener('click', () => {
        MM.audio.playClick();
        this.open('lesson');
      });

      document.getElementById('btn-rules-to-lesson').addEventListener('click', () => {
        MM.audio.playClick();
        this.open('lesson');
      });

      document.getElementById('btn-lab').addEventListener('click', () => {
        MM.audio.playClick();
        this.open('lab');
      });

      document.getElementById('btn-restart').addEventListener('click', () => {
        MM.audio.playClick();
        this.open('restart');
      });

      document.getElementById('btn-confirm-restart').addEventListener('click', () => {
        MM.audio.playClick();
        this.closeAll();
        this.game.startNewRound(true);
      });

      document.getElementById('btn-play-again').addEventListener('click', () => {
        MM.audio.playClick();
        this.closeAll();
        this.game.startNewRound(true);
      });

      document.querySelectorAll('[data-close-modal]').forEach((btn) => {
        btn.addEventListener('click', () => {
          MM.audio.playClick();
          this.closeAll();
        });
      });

      Object.values(this.modals).forEach((backdrop) => {
        backdrop.addEventListener('click', (ev) => {
          if (ev.target === backdrop && backdrop !== this.modals.gameover) {
            this.closeAll();
          }
        });
      });
    }

    open(name) {
      this.closeAll(true);
      const el = this.modals[name];
      if (!el) return;
      el.hidden = false;
      this.currentModal = name;
      if (this.game) this.game.modalOpen = true;

      if (name === 'lesson') this.lesson.open();
      if (name === 'lab') this.lab.open();
    }

    openGameOver({ score, highestTier, totalMerges, isNewBest }) {
      const fruit = MM.FRUITS[highestTier];
      document.getElementById('go-score').textContent = String(score);
      document.getElementById('go-highest').textContent = fruit.name;
      document.getElementById('go-merges').textContent = `${totalMerges} 次`;
      document.getElementById('go-new-best').hidden = !isNewBest;

      const sub = document.getElementById('gameover-sub');
      if (highestTier === 10) {
        sub.textContent = '今天合出大西瓜了，手感真棒！';
      } else if (highestTier >= 7) {
        sub.textContent = `已经合到${fruit.name}了，离大西瓜就差几步。`;
      } else {
        sub.textContent = '休息一下，再合一颗更大的。';
      }

      this.gameoverCtx.clearRect(0, 0, 104, 104);
      MM.Renderer.drawStaticFruit(this.gameoverCtx, highestTier, 52, 54, 38);

      this.open('gameover');
    }

    closeAll(switching = false) {
      Object.values(this.modals).forEach((el) => {
        el.hidden = true;
      });
      this.lesson.close();
      this.lab.close();
      this.currentModal = null;
      if (!switching && this.game) {
        this.game.modalOpen = false;
      }
    }

    hasOpenModal() {
      return this.currentModal !== null;
    }

    tick(dt) {
      if (this.currentModal === 'lesson') {
        this.lesson.tick(dt);
      } else if (this.currentModal === 'lab') {
        this.lab.tick(dt);
      }
    }
  }

  MM.Modals = new ModalManager();
})();
