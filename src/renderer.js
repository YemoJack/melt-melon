(() => {
  const MM = (window.MeltMelon = window.MeltMelon || {});
  const TAU = Math.PI * 2;
  const clamp = (v, min, max) => Math.max(min, Math.min(max, v));

  function traceSoftBodyPath(ctx, points) {
    const count = points.length;
    if (count < 3) return;
    const tangentScale = 0.13;
    ctx.beginPath();
    ctx.moveTo(points[0].x, points[0].y);
    for (let i = 0; i < count; i++) {
      const prev = points[(i + count - 1) % count];
      const curr = points[i];
      const next = points[(i + 1) % count];
      const after = points[(i + 2) % count];
      ctx.bezierCurveTo(
        curr.x + (next.x - prev.x) * tangentScale,
        curr.y + (next.y - prev.y) * tangentScale,
        next.x - (after.x - curr.x) * tangentScale,
        next.y - (after.y - curr.y) * tangentScale,
        next.x,
        next.y
      );
    }
    ctx.closePath();
  }

  function makeCircleNodes(cx, cy, r, count = 18, angle = 0) {
    const nodes = [];
    for (let i = 0; i < count; i++) {
      const a = angle + (i * TAU) / count;
      nodes.push({
        x: cx + Math.cos(a) * r,
        y: cy + Math.sin(a) * r,
      });
    }
    return nodes;
  }

  function drawFruitInterior(ctx, tier, r) {
    if (tier === 0) {
      // 蓝莓 Blueberry
      const grad = ctx.createRadialGradient(-r * 0.32, -r * 0.36, r * 0.1, 0, 0, r * 1.15);
      grad.addColorStop(0, '#7c9ee8');
      grad.addColorStop(0.45, '#4668b8');
      grad.addColorStop(1, '#23386f');
      ctx.fillStyle = grad;
      ctx.fillRect(-r * 1.5, -r * 1.5, r * 3, r * 3);

      ctx.fillStyle = 'rgba(220, 234, 255, 0.32)';
      for (const [dx, dy, dr] of [[-0.45, 0.25, 0.08], [0.42, 0.34, 0.07], [0.24, -0.45, 0.06]]) {
        ctx.beginPath();
        ctx.arc(dx * r, dy * r, dr * r, 0, TAU);
        ctx.fill();
      }
      ctx.save();
      ctx.translate(0, -r * 0.68);
      ctx.fillStyle = 'rgba(210, 226, 255, 0.6)';
      ctx.beginPath();
      for (let i = 0; i < 10; i++) {
        const a = (i * Math.PI) / 5 - Math.PI / 2;
        const rad = i % 2 === 0 ? r * 0.26 : r * 0.11;
        if (i === 0) ctx.moveTo(Math.cos(a) * rad, Math.sin(a) * rad);
        else ctx.lineTo(Math.cos(a) * rad, Math.sin(a) * rad);
      }
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    } else if (tier === 1) {
      // 葡萄 Grape
      const grad = ctx.createRadialGradient(-r * 0.34, -r * 0.38, r * 0.1, 0, 0, r * 1.16);
      grad.addColorStop(0, '#c89cf0');
      grad.addColorStop(0.42, '#8b5bb8');
      grad.addColorStop(1, '#502e75');
      ctx.fillStyle = grad;
      ctx.fillRect(-r * 1.5, -r * 1.5, r * 3, r * 3);

      ctx.fillStyle = 'rgba(248, 232, 255, 0.26)';
      ctx.beginPath();
      ctx.ellipse(-r * 0.32, -r * 0.34, r * 0.32, r * 0.18, -0.5, 0, TAU);
      ctx.fill();
    } else if (tier === 2) {
      // 樱桃 Cherry
      const grad = ctx.createRadialGradient(-r * 0.35, -r * 0.35, r * 0.08, 0, 0, r * 1.18);
      grad.addColorStop(0, '#ff8590');
      grad.addColorStop(0.4, '#de3b4d');
      grad.addColorStop(1, '#921a2a');
      ctx.fillStyle = grad;
      ctx.fillRect(-r * 1.5, -r * 1.5, r * 3, r * 3);

      ctx.fillStyle = 'rgba(255, 242, 244, 0.52)';
      ctx.beginPath();
      ctx.ellipse(-r * 0.38, -r * 0.34, r * 0.25, r * 0.13, -0.58, 0, TAU);
      ctx.fill();
      ctx.beginPath();
      ctx.arc(-r * 0.12, -r * 0.56, r * 0.075, 0, TAU);
      ctx.fill();
    } else if (tier === 3) {
      // 橙子 Orange
      const grad = ctx.createRadialGradient(-r * 0.3, -r * 0.36, r * 0.1, 0, 0, r * 1.18);
      grad.addColorStop(0, '#ffd17a');
      grad.addColorStop(0.45, '#f6982e');
      grad.addColorStop(1, '#c8620f');
      ctx.fillStyle = grad;
      ctx.fillRect(-r * 1.5, -r * 1.5, r * 3, r * 3);

      ctx.strokeStyle = 'rgba(180, 74, 6, 0.17)';
      ctx.lineWidth = r * 0.055;
      for (const sx of [-0.55, -0.22, 0.22, 0.55]) {
        ctx.beginPath();
        ctx.ellipse(sx * r * 0.65, 0, r * 0.22, r * 0.96, 0, -Math.PI * 0.45, Math.PI * 0.45);
        ctx.stroke();
      }

      ctx.fillStyle = 'rgba(176, 72, 10, 0.22)';
      for (const [px, py] of [[-0.58, 0.25], [-0.46, 0.48], [-0.18, 0.66], [0.42, 0.54], [0.62, 0.24], [0.54, -0.28]]) {
        ctx.beginPath();
        ctx.arc(px * r, py * r, r * 0.036, 0, TAU);
        ctx.fill();
      }
      ctx.fillStyle = '#4f7d3a';
      ctx.beginPath();
      ctx.ellipse(0, -r * 0.82, r * 0.14, r * 0.07, 0, 0, TAU);
      ctx.fill();
    } else if (tier === 4) {
      // 柠檬 Lemon
      const grad = ctx.createRadialGradient(-r * 0.3, -r * 0.35, r * 0.12, 0, 0, r * 1.18);
      grad.addColorStop(0, '#fff9ac');
      grad.addColorStop(0.48, '#f6d944');
      grad.addColorStop(1, '#cfa518');
      ctx.fillStyle = grad;
      ctx.fillRect(-r * 1.5, -r * 1.5, r * 3, r * 3);

      ctx.fillStyle = 'rgba(168, 128, 12, 0.22)';
      for (const [px, py] of [[-0.6, 0.18], [-0.45, 0.52], [-0.15, 0.68], [0.22, 0.62], [0.52, 0.38], [0.62, -0.1], [0.42, -0.48]]) {
        ctx.beginPath();
        ctx.arc(px * r, py * r, r * 0.032, 0, TAU);
        ctx.fill();
      }
      ctx.fillStyle = 'rgba(255, 255, 236, 0.48)';
      ctx.beginPath();
      ctx.ellipse(-r * 0.34, -r * 0.4, r * 0.28, r * 0.14, -0.45, 0, TAU);
      ctx.fill();
    } else if (tier === 5) {
      // 苹果 Apple
      const base = ctx.createLinearGradient(0, -r, 0, r);
      base.addColorStop(0, '#e6423f');
      base.addColorStop(0.55, '#e05344');
      base.addColorStop(0.86, '#f6be73');
      base.addColorStop(1, '#fae09e');
      ctx.fillStyle = base;
      ctx.fillRect(-r * 1.5, -r * 1.5, r * 3, r * 3);

      const sheen = ctx.createRadialGradient(-r * 0.34, -r * 0.36, r * 0.06, -r * 0.2, -r * 0.2, r * 0.95);
      sheen.addColorStop(0, 'rgba(255, 210, 192, 0.58)');
      sheen.addColorStop(0.5, 'rgba(255, 120, 100, 0.06)');
      sheen.addColorStop(1, 'rgba(130, 22, 22, 0.26)');
      ctx.fillStyle = sheen;
      ctx.fillRect(-r * 1.5, -r * 1.5, r * 3, r * 3);

      ctx.fillStyle = 'rgba(255, 244, 210, 0.34)';
      for (const [dx, dy] of [[-0.58, -0.1], [-0.46, 0.38], [0.48, 0.32], [0.6, -0.14], [0.34, -0.54], [-0.28, 0.62]]) {
        ctx.beginPath();
        ctx.arc(dx * r, dy * r, r * 0.028, 0, TAU);
        ctx.fill();
      }
      ctx.strokeStyle = 'rgba(128, 28, 22, 0.36)';
      ctx.lineWidth = r * 0.055;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.arc(0, -r * 0.86, r * 0.26, Math.PI * 0.22, Math.PI * 0.78);
      ctx.stroke();
    } else if (tier === 6) {
      // 猕猴桃 Kiwi
      ctx.fillStyle = '#7e5f3d';
      ctx.fillRect(-r * 1.5, -r * 1.5, r * 3, r * 3);

      const flesh = ctx.createRadialGradient(0, 0, r * 0.14, 0, 0, r * 0.9);
      flesh.addColorStop(0, '#f2f9cb');
      flesh.addColorStop(0.28, '#cce977');
      flesh.addColorStop(0.68, '#93c747');
      flesh.addColorStop(1, '#6a9e2e');
      ctx.fillStyle = flesh;
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.89, 0, TAU);
      ctx.fill();

      ctx.strokeStyle = 'rgba(240, 250, 200, 0.45)';
      ctx.lineWidth = r * 0.025;
      for (let i = 0; i < 16; i++) {
        const a = (i * TAU) / 16;
        ctx.beginPath();
        ctx.moveTo(Math.cos(a) * r * 0.24, Math.sin(a) * r * 0.24);
        ctx.lineTo(Math.cos(a) * r * 0.78, Math.sin(a) * r * 0.78);
        ctx.stroke();
      }

      ctx.fillStyle = '#242e1b';
      for (let i = 0; i < 14; i++) {
        const a = (i * TAU) / 14 + 0.12;
        const sr = r * 0.56;
        ctx.save();
        ctx.translate(Math.cos(a) * sr, Math.sin(a) * sr);
        ctx.rotate(a);
        ctx.beginPath();
        ctx.ellipse(0, 0, r * 0.048, r * 0.024, 0, 0, TAU);
        ctx.fill();
        ctx.restore();
      }
    } else if (tier === 7) {
      // 蜜桃 Peach
      const grad = ctx.createRadialGradient(-r * 0.28, -r * 0.34, r * 0.12, 0, r * 0.1, r * 1.15);
      grad.addColorStop(0, '#ffece0');
      grad.addColorStop(0.42, '#ffbcab');
      grad.addColorStop(0.8, '#f0807d');
      grad.addColorStop(1, '#d35e66');
      ctx.fillStyle = grad;
      ctx.fillRect(-r * 1.5, -r * 1.5, r * 3, r * 3);

      ctx.strokeStyle = 'rgba(184, 66, 74, 0.26)';
      ctx.lineWidth = r * 0.042;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(0, -r * 0.96);
      ctx.quadraticCurveTo(r * 0.16, -r * 0.35, r * 0.05, r * 0.12);
      ctx.stroke();
    } else if (tier === 8) {
      // 椰子 Coconut
      const grad = ctx.createRadialGradient(-r * 0.3, -r * 0.34, r * 0.1, 0, 0, r * 1.18);
      grad.addColorStop(0, '#ae7e5f');
      grad.addColorStop(0.45, '#7c533b');
      grad.addColorStop(1, '#482c1c');
      ctx.fillStyle = grad;
      ctx.fillRect(-r * 1.5, -r * 1.5, r * 3, r * 3);

      ctx.strokeStyle = 'rgba(235, 200, 170, 0.14)';
      ctx.lineWidth = r * 0.024;
      for (let i = -3; i <= 3; i++) {
        ctx.beginPath();
        ctx.arc(i * r * 0.22, 0, r * 0.85, -0.9, 0.9);
        ctx.stroke();
      }

      ctx.fillStyle = '#331d12';
      for (const [px, py, pr] of [[-0.36, -0.44, 0.085], [-0.17, -0.55, 0.075], [-0.2, -0.34, 0.075]]) {
        ctx.beginPath();
        ctx.ellipse(px * r, py * r, pr * r, pr * r * 1.15, -0.3, 0, TAU);
        ctx.fill();
      }
    } else if (tier === 9) {
      // 哈密瓜 Hami Melon
      const grad = ctx.createRadialGradient(-r * 0.32, -r * 0.36, r * 0.1, 0, 0, r * 1.18);
      grad.addColorStop(0, '#f0f2d4');
      grad.addColorStop(0.52, '#d4d7a7');
      grad.addColorStop(1, '#9ea672');
      ctx.fillStyle = grad;
      ctx.fillRect(-r * 1.5, -r * 1.5, r * 3, r * 3);

      ctx.strokeStyle = 'rgba(250, 248, 228, 0.5)';
      ctx.lineWidth = r * 0.028;
      const step = r * 0.32;
      for (let x = -r * 1.3; x <= r * 1.3; x += step) {
        ctx.beginPath();
        ctx.moveTo(x - r * 0.6, -r * 1.2);
        ctx.quadraticCurveTo(x + r * 0.12, 0, x + r * 0.6, r * 1.2);
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(x + r * 0.6, -r * 1.2);
        ctx.quadraticCurveTo(x - r * 0.12, 0, x - r * 0.6, r * 1.2);
        ctx.stroke();
      }
    } else if (tier === 10) {
      // 西瓜 Watermelon
      ctx.fillStyle = '#367847';
      ctx.fillRect(-r * 1.5, -r * 1.5, r * 3, r * 3);

      ctx.strokeStyle = '#225230';
      ctx.lineWidth = r * 0.09;
      for (let i = 0; i < 12; i++) {
        const a = (i * TAU) / 12;
        ctx.beginPath();
        ctx.moveTo(Math.cos(a) * r * 0.82, Math.sin(a) * r * 0.82);
        ctx.lineTo(Math.cos(a) * r * 1.15, Math.sin(a) * r * 1.15);
        ctx.stroke();
      }

      ctx.fillStyle = '#f4f2de';
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.86, 0, TAU);
      ctx.fill();

      const flesh = ctx.createRadialGradient(-r * 0.22, -r * 0.25, r * 0.08, 0, 0, r * 0.84);
      flesh.addColorStop(0, '#ff8882');
      flesh.addColorStop(0.5, '#ef5855');
      flesh.addColorStop(1, '#d13a3d');
      ctx.fillStyle = flesh;
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.79, 0, TAU);
      ctx.fill();

      ctx.fillStyle = '#262123';
      for (let i = 0; i < 10; i++) {
        const a = (i * TAU) / 10 + 0.16;
        const sr = r * 0.56;
        ctx.save();
        ctx.translate(Math.cos(a) * sr, Math.sin(a) * sr);
        ctx.rotate(a + Math.PI / 2);
        ctx.beginPath();
        ctx.moveTo(0, -r * 0.065);
        ctx.quadraticCurveTo(r * 0.042, r * 0.01, 0, r * 0.055);
        ctx.quadraticCurveTo(-r * 0.042, r * 0.01, 0, -r * 0.065);
        ctx.closePath();
        ctx.fill();
        ctx.restore();
      }
    }

    // Top-left glossy specular jelly arc
    if (tier !== 8 && tier !== 9) {
      ctx.fillStyle = 'rgba(255, 255, 255, 0.28)';
      ctx.beginPath();
      ctx.ellipse(-r * 0.34, -r * 0.36, r * 0.28, r * 0.13, -0.55, 0, TAU);
      ctx.fill();
    }

    // Soft translucent jelly inner bubble highlight
    const rim = ctx.createRadialGradient(0, -r * 0.06, r * 0.62, 0, 0, r * 1.04);
    rim.addColorStop(0, 'rgba(255, 255, 255, 0)');
    rim.addColorStop(0.78, 'rgba(255, 255, 255, 0.06)');
    rim.addColorStop(1, 'rgba(255, 255, 255, 0.30)');
    ctx.fillStyle = rim;
    ctx.fillRect(-r * 1.5, -r * 1.5, r * 3, r * 3);
  }

  function paintGazeFace(ctx, body, r, options = {}) {
    const widthRatio = clamp((body.width || r * 2) / (r * 2), 0.55, 1.5);
    const heightRatio = clamp((body.height || r * 2) / (r * 2), 0.55, 1.4);
    const pressure = clamp((1 - heightRatio) * 1.6 + Math.max(0, widthRatio - 1) * 0.4, 0, 1);
    const liquid = clamp(options.liquid || 0, 0, 1);
    const time = Number.isFinite(options.time) ? options.time : 0;
    const seed = Number.isFinite(Number(body.id)) ? Number(body.id) * 0.731 : (body.tier + 1) * 0.919;
    const blinkInterval = 4.1 + (((Math.abs(seed) * 7) % 1) * 2.1);
    const blinkPhase = (((time + seed) % blinkInterval) + blinkInterval) % blinkInterval;
    const blink =
      !options.reducedMotion && blinkPhase < 0.13
        ? Math.sin((blinkPhase / 0.13) * Math.PI)
        : 0;

    const look = Number.isFinite(options.aimX)
      ? clamp((options.aimX - body.cx) / (r * 5), -1, 1)
      : 0;
    const eyeSpacing = r * 0.24 * Math.sqrt(widthRatio);
    const eyeRadius = clamp(r * 0.068, 1.25, 7.2);
    const faceY = r * 0.09 * heightRatio;
    const gazeX = look * r * 0.033;

    const isSquinting =
      options.forceMood === 'soft' ||
      pressure > 0.22 ||
      blink > 0.6 ||
      (body.impactExcitation || 0) > 0.28 ||
      (body.mergingUntil > 0 && body.age < 0.08);

    ctx.save();
    ctx.translate(gazeX, faceY);
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.lineWidth = clamp(r * 0.032, 1.1, 2.8);

    for (const dir of [-1, 1]) {
      const eyeX = dir * eyeSpacing;
      ctx.fillStyle = '#fff9e9';
      ctx.beginPath();
      ctx.ellipse(eyeX, 0, eyeRadius * 1.62, eyeRadius * 1.85, 0, 0, TAU);
      ctx.fill();

      ctx.fillStyle = '#333628';
      ctx.strokeStyle = '#333628';
      if (isSquinting) {
        ctx.beginPath();
        ctx.moveTo(eyeX - eyeRadius * 1.15, 0);
        ctx.quadraticCurveTo(eyeX, -eyeRadius * (0.85 + pressure * 0.8), eyeX + eyeRadius * 1.15, 0);
        ctx.stroke();
      } else {
        const eyeHeight = Math.max(0.2, 1 - blink * 0.9 - liquid * 0.18);
        ctx.beginPath();
        ctx.ellipse(eyeX + look * eyeRadius * 0.3, 0, eyeRadius, eyeRadius * 1.15 * eyeHeight, 0, 0, TAU);
        ctx.fill();
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.arc(eyeX + eyeRadius * 0.12, -eyeRadius * 0.34, eyeRadius * 0.25, 0, TAU);
        ctx.fill();
      }
    }

    const mouthY = r * 0.18 * Math.sqrt(heightRatio);
    const smileWidth = r * (0.105 + liquid * 0.024);
    ctx.strokeStyle = '#333628';
    ctx.beginPath();
    if ((body.vy || 0) > 350 && (body.impactExcitation || 0) < 0.1) {
      ctx.ellipse(0, mouthY, r * 0.055, r * 0.082, 0, 0, TAU);
      ctx.fillStyle = '#514432';
      ctx.fill();
    } else {
      ctx.moveTo(-smileWidth, mouthY);
      ctx.bezierCurveTo(
        -smileWidth * 0.5,
        mouthY + r * 0.065,
        smileWidth * 0.6,
        mouthY + r * (0.066 - pressure * 0.025),
        smileWidth,
        mouthY - r * liquid * 0.018
      );
      ctx.stroke();
    }

    if (r > 20) {
      ctx.fillStyle = 'rgba(232, 141, 123, 0.24)';
      for (const dir of [-1, 1]) {
        ctx.beginPath();
        ctx.ellipse(dir * eyeSpacing * 1.38, r * 0.075, r * 0.072, r * 0.036, dir * 0.1, 0, TAU);
        ctx.fill();
      }
    }
    ctx.restore();
  }

  function drawTopAccessory(ctx, tier, topX, topY, angle, r) {
    if (tier !== 2 && tier !== 5 && tier !== 7 && tier !== 9) return;
    ctx.save();
    ctx.translate(topX, topY);
    ctx.rotate(angle * 0.5);

    if (tier === 2) {
      ctx.strokeStyle = '#5c7c3c';
      ctx.lineWidth = Math.max(1.8, r * 0.09);
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(0, r * 0.06);
      ctx.quadraticCurveTo(r * 0.1, -r * 0.24, r * 0.22, -r * 0.36);
      ctx.stroke();
      ctx.fillStyle = '#6da146';
      ctx.beginPath();
      ctx.ellipse(r * 0.26, -r * 0.2, r * 0.2, r * 0.09, -0.4, 0, TAU);
      ctx.fill();
    } else if (tier === 5) {
      ctx.strokeStyle = '#68472e';
      ctx.lineWidth = Math.max(2.4, r * 0.08);
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(0, r * 0.08);
      ctx.quadraticCurveTo(-r * 0.04, -r * 0.16, r * 0.06, -r * 0.28);
      ctx.stroke();
      ctx.fillStyle = '#568d43';
      ctx.strokeStyle = '#38602c';
      ctx.lineWidth = Math.max(1.1, r * 0.028);
      ctx.beginPath();
      ctx.moveTo(r * 0.04, -r * 0.12);
      ctx.quadraticCurveTo(r * 0.32, -r * 0.3, r * 0.4, -r * 0.06);
      ctx.quadraticCurveTo(r * 0.2, r * 0.02, r * 0.04, -r * 0.12);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    } else if (tier === 7) {
      ctx.fillStyle = '#5f9a49';
      ctx.strokeStyle = '#3b6a2d';
      ctx.lineWidth = Math.max(1.1, r * 0.022);
      ctx.beginPath();
      ctx.moveTo(0, r * 0.04);
      ctx.quadraticCurveTo(r * 0.24, -r * 0.22, r * 0.34, -r * 0.02);
      ctx.quadraticCurveTo(r * 0.16, r * 0.08, 0, r * 0.04);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    } else if (tier === 9) {
      ctx.strokeStyle = '#6c7c48';
      ctx.lineWidth = Math.max(2.6, r * 0.05);
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(0, r * 0.05);
      ctx.lineTo(0, -r * 0.1);
      ctx.moveTo(-r * 0.1, -r * 0.1);
      ctx.quadraticCurveTo(0, -r * 0.14, r * 0.12, -r * 0.09);
      ctx.stroke();
    }
    ctx.restore();
  }

  function drawSoftFruit(ctx, body, options = {}) {
    const tier = body.tier ?? body.level ?? 0;
    const def = MM.FRUITS[tier];
    const points = body.points || body.nodes;
    const r = body.currentRadius || body.baseRadius || body.r || def.radius;
    const {
      liquid = 0,
      softened = false,
      showNodes = false,
      ghost = false,
      time = 0,
      aimX = undefined,
      reducedMotion = false,
      face = true,
    } = options;

    ctx.save();
    if (ghost) ctx.globalAlpha = 0.68;

    // Gentle spawn growth pulse on fresh merge
    if (!reducedMotion && body.growthSeconds && body.age < 0.5) {
      const pulse = Math.sin(Math.min(1, body.age / 0.5) * Math.PI) * 0.065;
      ctx.translate(body.cx, body.cy);
      ctx.scale(1 + pulse, 1 + pulse);
      ctx.translate(-body.cx, -body.cy);
    }

    // Subtle soft jelly drop shadow
    if (!ghost) {
      ctx.save();
      ctx.translate(0, 2.5);
      traceSoftBodyPath(ctx, points);
      ctx.fillStyle = 'rgba(36, 70, 56, 0.075)';
      ctx.fill();
      ctx.restore();
    }

    // Clip to smooth 18-point membrane contour
    ctx.save();
    traceSoftBodyPath(ctx, points);
    ctx.clip();

    ctx.translate(body.cx, body.cy);
    const sx = clamp(1 + ((body.width || r * 2) / (r * 2) - 1) * 0.78, 0.78, 1.32);
    const sy = clamp(1 + ((body.height || r * 2) / (r * 2) - 1) * 0.78, 0.78, 1.32);
    ctx.save();
    ctx.scale(sx, sy);
    ctx.rotate((body.angle || 0) * 0.65);
    drawFruitInterior(ctx, tier, r);
    ctx.restore();

    if (face) {
      paintGazeFace(ctx, body, r, {
        liquid: softened ? Math.max(liquid, 0.85) : liquid,
        time,
        aimX,
        reducedMotion,
        forceMood: options.forceMood,
      });
    }
    ctx.restore();

    // Crisp translucent glass-jelly bubble membrane rim (signature Melt Melon sheen!)
    traceSoftBodyPath(ctx, points);
    ctx.strokeStyle = softened ? 'rgba(90, 134, 72, 0.5)' : def.stroke + '88';
    ctx.lineWidth = clamp(r * 0.036, 1.0, 2.1);
    ctx.stroke();

    traceSoftBodyPath(ctx, points);
    const bubbleRim = ctx.createLinearGradient(
      body.minX ?? body.cx - r,
      body.minY ?? body.cy - r,
      body.maxX ?? body.cx + r,
      body.maxY ?? body.cy + r
    );
    bubbleRim.addColorStop(0, '#ffffffed');
    bubbleRim.addColorStop(0.35, '#ffffff32');
    bubbleRim.addColorStop(0.64, '#b0dbc332');
    bubbleRim.addColorStop(0.88, '#ffffffcc');
    bubbleRim.addColorStop(1, '#ffffff55');
    ctx.strokeStyle = bubbleRim;
    ctx.lineWidth = clamp(r * 0.025, 0.9, 1.9);
    ctx.stroke();

    // Soften luminous highlight rim
    if ((softened || liquid > 0.25) && !ghost) {
      traceSoftBodyPath(ctx, points);
      ctx.strokeStyle = `rgba(219, 233, 141, ${(0.55 * Math.max(liquid, softened ? 0.8 : 0)).toFixed(2)})`;
      ctx.lineWidth = 2.8;
      ctx.stroke();
    }

    // Stem / leaf attached near top perimeter point
    let topPt = points[0];
    for (let i = 1; i < points.length; i++) {
      if (points[i].y < topPt.y) topPt = points[i];
    }
    drawTopAccessory(ctx, tier, topPt.x, topPt.y, body.angle || 0, r);

    // Motion Lab real 18-node overlay
    if (showNodes) {
      ctx.save();
      ctx.strokeStyle = '#1f7058';
      ctx.lineWidth = 1.1;
      ctx.beginPath();
      points.forEach((p, idx) => (idx ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y)));
      ctx.closePath();
      ctx.stroke();

      ctx.fillStyle = '#fffef4';
      for (const p of points) {
        ctx.beginPath();
        ctx.arc(p.x, p.y, 2.3, 0, TAU);
        ctx.fill();
        ctx.stroke();
      }
      ctx.restore();
    }

    ctx.restore();
  }

  function drawStaticFruit(ctx, tier, cx, cy, radius, options = {}) {
    const angle = options.angle || 0;
    const points = makeCircleNodes(cx, cy, radius, 18, angle);
    const fakeBody = {
      id: `icon:${tier}`,
      tier,
      level: tier,
      cx,
      cy,
      x: cx,
      y: cy,
      vx: 0,
      vy: 0,
      angle,
      r: radius,
      currentRadius: radius,
      baseRadius: radius,
      width: radius * 2,
      height: radius * 2,
      minX: cx - radius,
      maxX: cx + radius,
      minY: cy - radius,
      maxY: cy + radius,
      age: 1,
      growthSeconds: 0,
      impactExcitation: 0,
      mergingUntil: 0,
      points,
      nodes: points,
    };
    drawSoftFruit(ctx, fakeBody, { reducedMotion: true, ...options });
  }

  // Iconic Melt Melon double-lined botanical glass tank rim with curled top lips
  function drawTankGlassRim(ctx, board) {
    const L = board.left;
    const R = board.right;
    const B = board.floor;
    const T = board.rimTop;
    const cr = 38;

    const traceU = (offset, lipW) => {
      const l = L - offset;
      const r = R + offset;
      const b = B + offset;
      const t = T - offset * 0.4;
      const rad = cr + offset;
      ctx.beginPath();
      ctx.moveTo(l + lipW, t);
      ctx.quadraticCurveTo(l, t, l, t + 9);
      ctx.lineTo(l, b - rad);
      ctx.quadraticCurveTo(l, b, l + rad, b);
      ctx.lineTo(r - rad, b);
      ctx.quadraticCurveTo(r, b, r, b - rad);
      ctx.lineTo(r, t + 9);
      ctx.quadraticCurveTo(r, t, r - lipW, t);
    };

    ctx.save();
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    // Subtle outer wall groove
    traceU(5, 13);
    ctx.strokeStyle = 'rgba(147, 173, 126, 0.55)';
    ctx.lineWidth = 2;
    ctx.stroke();

    // Crisp inner glass wall
    traceU(0, 10);
    ctx.strokeStyle = 'rgba(130, 158, 110, 0.68)';
    ctx.lineWidth = 1.6;
    ctx.stroke();

    // Subtle measurement tick marks along left wall
    ctx.strokeStyle = 'rgba(145, 165, 126, 0.38)';
    ctx.lineWidth = 1.2;
    for (let y = 210; y <= 510; y += 75) {
      ctx.beginPath();
      ctx.moveTo(L + 4, y);
      ctx.lineTo(L + 10, y);
      ctx.stroke();
    }

    ctx.restore();
  }

  // Clean feedback layer (impact ripples, merge-start glow bridge, merge burst, soften rings)
  class FeedbackLayer {
    constructor() {
      this.effects = [];
    }

    clear() {
      this.effects.length = 0;
    }

    add(event) {
      if (!['impact', 'merge-start', 'merge', 'soften'].includes(event.type)) return;
      const strength = event.type === 'impact' ? clamp((event.speed - 80) / 750, 0.12, 1) : 1;
      const duration =
        event.type === 'impact'
          ? 0.3
          : event.type === 'merge-start'
            ? 0.08
            : event.type === 'soften'
              ? 0.8
              : 0.58;
      this.effects.push({ ...event, age: 0, strength, duration });
      if (this.effects.length > 48) this.effects.shift();
    }

    advance(dt) {
      for (const effect of this.effects) effect.age += dt;
      this.effects = this.effects.filter((effect) => effect.age < effect.duration);
    }

    draw(ctx, bodies, { reducedMotion = false, layer = 'over' } = {}) {
      for (const effect of this.effects) {
        const progress = clamp(effect.age / effect.duration, 0, 1);
        const eased = 1 - (1 - progress) ** 3;
        const fruit = MM.FRUITS[Math.min(effect.level ?? effect.tier ?? 0, MM.FRUITS.length - 1)];
        const color = fruit.juice;

        ctx.save();
        if (effect.type === 'merge-start' && layer === 'over') {
          const parents = bodies.filter((b) => effect.parentIds.includes(b.id));
          for (const body of parents) {
            traceSoftBodyPath(ctx, body.points);
            ctx.strokeStyle = '#fffbed';
            ctx.lineWidth = 1.5 + progress * 2;
            ctx.globalAlpha = 0.3 + 0.6 * progress;
            ctx.stroke();
          }
          if (parents.length === 2) {
            ctx.strokeStyle = '#fffbea';
            ctx.lineWidth = 5 + progress * 8;
            ctx.lineCap = 'round';
            ctx.globalAlpha = progress * 0.6;
            ctx.beginPath();
            ctx.moveTo(parents[0].cx, parents[0].cy);
            ctx.lineTo(parents[1].cx, parents[1].cy);
            ctx.stroke();
          }
        }

        if (effect.type === 'impact' && layer === 'under' && !reducedMotion) {
          const radius = 3 + eased * (9 + effect.strength * 20);
          ctx.translate(effect.x, effect.y);
          ctx.rotate(Math.atan2(effect.normalY, effect.normalX) + Math.PI / 2);
          ctx.globalAlpha = (1 - progress) ** 2 * (0.25 + effect.strength * 0.3);
          ctx.strokeStyle = '#b8c7a2';
          ctx.lineWidth = 1.3;
          ctx.beginPath();
          ctx.ellipse(0, 0, radius, radius * 0.27, 0, 0, TAU);
          ctx.stroke();
          if (effect.strength > 0.3) {
            for (const sign of [-1, 1]) {
              ctx.fillStyle = '#e4eebd';
              ctx.beginPath();
              ctx.ellipse(sign * radius * 0.85, -Math.sin(progress * Math.PI) * 8, 1.8, 2.8, sign * 0.6, 0, TAU);
              ctx.fill();
            }
          }
        }

        if (effect.type === 'merge') {
          const radius = (effect.radius || 30) * (0.7 + eased * 1.7);
          ctx.translate(effect.x, effect.y);
          if (layer === 'under') {
            const glow = ctx.createRadialGradient(0, 0, 0, 0, 0, radius);
            glow.addColorStop(0, '#fffbd9');
            glow.addColorStop(0.48, color + '66');
            glow.addColorStop(1, color + '00');
            ctx.globalAlpha = (1 - progress) * (reducedMotion ? 0.2 : 0.5);
            ctx.fillStyle = glow;
            ctx.fillRect(-radius, -radius, radius * 2, radius * 2);
          } else if (!reducedMotion) {
            ctx.strokeStyle = color;
            ctx.globalAlpha = (1 - progress) ** 1.3 * 0.8;
            ctx.lineWidth = 3 * (1 - progress) + 0.5;
            ctx.beginPath();
            ctx.ellipse(0, 0, radius, radius * 0.58, -0.12, 0, TAU);
            ctx.stroke();

            ctx.strokeStyle = '#fffbee';
            ctx.globalAlpha *= 0.8;
            ctx.lineWidth = 1.6;
            ctx.beginPath();
            ctx.ellipse(0, 0, radius * 0.82, radius * 0.49, -0.12, 0, TAU);
            ctx.stroke();

            for (let i = 0; i < 8; i++) {
              const angle = (i * Math.PI) / 4 + 0.23;
              const dist = (effect.radius || 30) * (0.7 + eased * 1.1);
              ctx.save();
              ctx.translate(Math.cos(angle) * dist, Math.sin(angle) * dist * 0.8);
              ctx.rotate(angle);
              ctx.fillStyle = i % 2 ? '#fffbe4' : color;
              ctx.beginPath();
              ctx.ellipse(0, 0, 2 + (1 - progress) * 2, 1.5, 0, 0, TAU);
              ctx.fill();
              ctx.restore();
            }
          }
        }

        if (effect.type === 'soften' && layer === 'under' && !reducedMotion) {
          ctx.translate(230, 515);
          ctx.strokeStyle = '#9ebb74';
          ctx.lineWidth = 2;
          ctx.globalAlpha = (1 - progress) * 0.35;
          for (let i = 0; i < 3; i++) {
            const radius = 40 + eased * 170 - i * 30;
            if (radius <= 0) continue;
            ctx.beginPath();
            ctx.ellipse(0, 0, radius, radius * 0.48, 0, 0, TAU);
            ctx.stroke();
          }
        }
        ctx.restore();
      }
    }
  }

  function setupHiDPICanvas(canvas, logicalW, logicalH) {
    const dpr = Math.min(window.devicePixelRatio || 1, 2.5);
    canvas.width = Math.round(logicalW * dpr);
    canvas.height = Math.round(logicalH * dpr);
    const ctx = canvas.getContext('2d');
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    return ctx;
  }

  MM.Renderer = {
    traceSoftBodyPath,
    makeCircleNodes,
    drawSoftFruit,
    drawStaticFruit,
    drawTankGlassRim,
    FeedbackLayer,
    setupHiDPICanvas,
  };
})();
