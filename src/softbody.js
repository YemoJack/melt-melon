(() => {
  const MM = (window.MeltMelon = window.MeltMelon || {});

  const POINT_COUNT = 18;
  const FIXED_STEP = 1 / 120;
  const SOLVER_PASSES = 6;
  const clamp = (value, min, max) => Math.max(min, Math.min(max, value));

  class SoftBodyWorld {
    constructor({
      width = MM.BOARD.width,
      height = MM.BOARD.height,
      left = MM.BOARD.left,
      right = MM.BOARD.right,
      floor = MM.BOARD.floor,
      obstacles = [],
      parameters = {},
    } = {}) {
      this.width = width;
      this.height = height;
      this.left = left;
      this.right = right;
      this.floor = floor;
      this.obstacles = obstacles;

      // Exact XPBD membrane + volume conservation + settling/sleep parameters
      // Calibrated slightly calmer so fruits rebound cleanly and steadily recover to plump circles.
      this.parameters = {
        gravity: 1100,
        airDrag: 0.06,
        internalDamping: 1.8,
        liquidInternalDamping: 5.0,
        shapeFrequency: 2.9,
        liquidShapeFrequency: 0.8,
        edgeCompliance: 0.00012,
        bendCompliance: 0.0012,
        liquidEdgeCompliance: 0.004,
        liquidBendCompliance: 0.025,
        restitution: 0.20,
        liquidRestitution: 0.05,
        maximumBounceHeightRatio: 0.50,
        minimumRadiusRatio: 0.76,
        liquidMinimumRadiusRatio: 0.34,
        impactRadiusAllowance: 0.22,
        floorImpactCompression: 0.48,
        liquidFloorImpactCompression: 0.82,
        packingRadiusRatio: 0.96,
        contactFriction: 0.55,
        minimumBoundaryAreaRatio: 0.80,
        restingDrag: 20,
        restingInternalDamping: 16,
        impactShapeRate: 3.4,
        impactThreshold: 90,
        impactCooldownSeconds: 0.12,
        impactDecay: 3.0,
        maximumSpeed: 2400,
        ...parameters,
      };

      this.time = 0;
      this.impactEvents = [];
      this.impactTimes = new Map();
      this.bodies = [];
      this.contacts = new Map();
      this.nextId = 1;
      this.accumulator = 0;
      this.lastLiquid = 0;
      this.lastTilt = 0;
      this.softenAmount = 0;
      this.tiltInput = 0;
    }

    addFruit({ tier, x, y, r, vx = 0, vy = 0, radiusScale = 1, growFrom = 1, growthSeconds = 0.18 }) {
      const def = MM.FRUITS[tier];
      const finalR = r ?? def.radius * radiusScale;
      return this.add(tier, x, y, finalR, { vx, vy, growFrom, growthSeconds });
    }

    add(level, x, y, r, options = {}) {
      const initialRatio = clamp(options.growFrom ?? 1, 0.2, 1);
      const initialRadius = r * initialRatio;
      x = clamp(x, this.left + initialRadius + 1, this.right - initialRadius - 1);
      y = Math.min(y, this.floor - initialRadius - 1);
      const velocityX = options.vx ?? 0;
      const velocityY = options.vy ?? 0;

      const points = Array.from({ length: POINT_COUNT }, (_, index) => {
        const angle = (index * Math.PI * 2) / POINT_COUNT;
        return {
          x: x + Math.cos(angle) * initialRadius,
          y: y + Math.sin(angle) * initialRadius,
          vx: velocityX,
          vy: velocityY,
          oldX: 0,
          oldY: 0,
          repairX: 0,
          repairY: 0,
          areaX: 0,
          areaY: 0,
        };
      });

      const body = {
        id: this.nextId++,
        level,
        tier: level,
        r,
        baseRadius: r,
        x,
        y,
        cx: x,
        cy: y,
        stepStartX: x,
        stepStartY: y,
        vx: velocityX,
        vy: velocityY,
        angle: 0,
        age: 0,
        points,
        nodes: points,
        initialRatio,
        growthSeconds: initialRatio < 1 ? Math.max(options.growthSeconds ?? 0.35, 0.15) : 0,
        currentRadius: initialRadius,
        inverseMass: 900 / (r * r),
        edgeLambdas: new Float64Array(POINT_COUNT),
        bendLambdas: new Float64Array(POINT_COUNT),
        isSleeping: false,
        hasSupport: false,
        stillSeconds: 0,
        repairRecoverySeconds: 0,
        area: 0,
        targetArea: 0,
        shapeImpulseA: 0,
        shapeImpulseB: 0,
        impactExcitation: 0,
        lastImpactSpeed: 0,
        floorBounceSpeed: 0,
        bounceX: 0,
        bounceY: 0,
        mergingUntil: 0,
        aboveDangerTime: 0,
        width: initialRadius * 2,
        height: initialRadius * 2,
        minX: x - initialRadius,
        maxX: x + initialRadius,
        minY: y - initialRadius,
        maxY: y + initialRadius,
      };

      this.updateRestShape(body);
      this.updateGeometry(body);
      this.bodies.push(body);
      return body;
    }

    remove(ids) {
      const removedIds = new Set(ids);
      this.bodies = this.bodies.filter((body) => !removedIds.has(body.id));
      for (const [key, pair] of this.contacts) {
        if (pair.some((body) => removedIds.has(body.id))) this.contacts.delete(key);
      }
      for (const body of this.bodies) this.wake(body);
    }

    clear() {
      this.bodies.length = 0;
      this.contacts.clear();
      this.accumulator = 0;
      this.time = 0;
      this.impactEvents.length = 0;
      this.impactTimes.clear();
      this.lastLiquid = 0;
      this.lastTilt = 0;
    }

    getContacts() {
      return Array.from(this.contacts.values());
    }

    takeImpactEvents() {
      return this.impactEvents.splice(0);
    }

    wake(body) {
      body.isSleeping = false;
      body.stillSeconds = 0;
    }

    registerImpact(body, other, normalX, normalY, speed, x, y, contactKey) {
      if (speed < this.parameters.impactThreshold) return false;
      const previousTime = this.impactTimes.get(contactKey) ?? -Infinity;
      if (this.time - previousTime < this.parameters.impactCooldownSeconds) return false;
      this.impactTimes.set(contactKey, this.time);

      const excitation = clamp(speed / 800, 0, 1);
      body.impactExcitation = Math.max(body.impactExcitation, excitation);
      body.lastImpactSpeed = speed;
      this.wake(body);
      if (other) {
        other.impactExcitation = Math.max(other.impactExcitation, excitation);
        other.lastImpactSpeed = speed;
        this.wake(other);
      }

      // Trace-free strain impulse: compresses along contact normal, expands perpendicular
      const strainRate = this.parameters.impactShapeRate * excitation * (1 - this.lastLiquid) ** 2;
      const excite = (fruit, participation) => {
        participation *= Math.min(1, fruit.currentRadius / 48);
        fruit.shapeImpulseA += (1 - 2 * normalX * normalX) * strainRate * participation;
        fruit.shapeImpulseB += -2 * normalX * normalY * strainRate * participation;
      };
      excite(body, other ? Math.sqrt(other.r / (body.r + other.r)) : 1);
      if (other) excite(other, Math.sqrt(body.r / (body.r + other.r)));

      this.impactEvents.push({
        id: body.id,
        otherId: other ? other.id : null,
        tier: other ? Math.max(body.level, other.level) : body.level,
        x,
        y,
        normalX,
        normalY,
        speed,
      });
      if (this.impactEvents.length > 64) this.impactEvents.shift();
      return true;
    }

    updateRestShape(body) {
      const progress = body.growthSeconds ? clamp(body.age / body.growthSeconds, 0, 1) : 1;
      const easedProgress = progress * progress * (3 - 2 * progress);
      body.currentRadius = body.r * (body.initialRatio + (1 - body.initialRatio) * easedProgress);
      body.baseRadius = body.currentRadius;
      body.edgeLength = 2 * body.currentRadius * Math.sin(Math.PI / POINT_COUNT);
      body.bendLength = 2 * body.currentRadius * Math.sin((2 * Math.PI) / POINT_COUNT);
      body.targetArea = (POINT_COUNT * body.currentRadius ** 2 * Math.sin((2 * Math.PI) / POINT_COUNT)) / 2;
    }

    updateGeometry(body) {
      let centerX = 0;
      let centerY = 0;
      let area = 0;
      let minX = Infinity;
      let minY = Infinity;
      let maxX = -Infinity;
      let maxY = -Infinity;

      for (let i = 0; i < POINT_COUNT; i++) {
        const point = body.points[i];
        const next = body.points[(i + 1) % POINT_COUNT];
        centerX += point.x;
        centerY += point.y;
        area += point.x * next.y - next.x * point.y;
        if (point.x < minX) minX = point.x;
        if (point.y < minY) minY = point.y;
        if (point.x > maxX) maxX = point.x;
        if (point.y > maxY) maxY = point.y;
      }

      body.x = centerX / POINT_COUNT;
      body.y = centerY / POINT_COUNT;
      body.cx = body.x;
      body.cy = body.y;
      body.area = area * 0.5;
      body.minX = minX;
      body.minY = minY;
      body.maxX = maxX;
      body.maxY = maxY;
      body.width = Math.max(1, maxX - minX);
      body.height = Math.max(1, maxY - minY);
      body.bound = Math.hypot(maxX - minX, maxY - minY) * 0.5 + 2;

      // Track subtle orientation angle from perimeter point 0
      let cosSum = 0;
      let sinSum = 0;
      for (let i = 0; i < POINT_COUNT; i++) {
        const a = (i * Math.PI * 2) / POINT_COUNT;
        const rx = Math.cos(a);
        const ry = Math.sin(a);
        const dx = body.points[i].x - body.x;
        const dy = body.points[i].y - body.y;
        cosSum += rx * dx + ry * dy;
        sinSum += rx * dy - ry * dx;
      }
      if (cosSum * cosSum + sinSum * sinSum > 1e-6) {
        body.angle = Math.atan2(sinSum, cosSum);
      }
    }

    constrainDistance(first, second, restLength, alpha, inverseMass, lambdas, index, maximumStretch) {
      const dx = second.x - first.x;
      const dy = second.y - first.y;
      const distance = Math.hypot(dx, dy) || 0.00001;
      const constraint = distance - restLength;
      const deltaLambda = (-constraint - alpha * lambdas[index]) / (2 * inverseMass + alpha);
      lambdas[index] += deltaLambda;
      let displacement = -inverseMass * deltaLambda;
      if (distance > restLength * maximumStretch) {
        displacement = Math.max(displacement, (distance - restLength * maximumStretch) * 0.45);
      }
      const scale = displacement / distance;
      first.x += dx * scale;
      first.y += dy * scale;
      second.x -= dx * scale;
      second.y -= dy * scale;
    }

    constrainArea(body) {
      let area = 0;
      let gradientSquared = 0;
      const points = body.points;
      for (let i = 0; i < POINT_COUNT; i++) {
        const point = points[i];
        const prev = points[(i + POINT_COUNT - 1) % POINT_COUNT];
        const next = points[(i + 1) % POINT_COUNT];
        area += point.x * next.y - next.x * point.y;
        point.areaX = (next.y - prev.y) * 0.5;
        point.areaY = (prev.x - next.x) * 0.5;
        gradientSquared += point.areaX ** 2 + point.areaY ** 2;
      }
      const pressure = clamp((body.targetArea - area * 0.5) / Math.max(gradientSquared, 1), -0.35, 0.35);
      for (const point of points) {
        point.x += point.areaX * pressure;
        point.y += point.areaY * pressure;
      }
    }

    repairFoldedMembrane(body) {
      const points = body.points;
      let centerX = 0;
      let centerY = 0;
      for (const point of points) {
        centerX += point.x;
        centerY += point.y;
      }
      centerX /= POINT_COUNT;
      centerY /= POINT_COUNT;

      let hasAngularFold = false;
      for (let i = 0; i < POINT_COUNT; i++) {
        const first = points[i];
        const second = points[(i + 1) % POINT_COUNT];
        if ((first.x - centerX) * (second.y - centerY) - (first.y - centerY) * (second.x - centerX) < -0.0001) {
          hasAngularFold = true;
          break;
        }
      }
      if (!hasAngularFold) return false;

      const side = (a, b, p) => (b.x - a.x) * (p.y - a.y) - (b.y - a.y) * (p.x - a.x);
      let hasCrossing = false;
      for (let i = 0; i < POINT_COUNT && !hasCrossing; i++) {
        const first = points[i];
        const second = points[(i + 1) % POINT_COUNT];
        for (let j = i + 2; j < POINT_COUNT; j++) {
          if (i === 0 && j === POINT_COUNT - 1) continue;
          const third = points[j];
          const fourth = points[(j + 1) % POINT_COUNT];
          if (
            side(first, second, third) * side(first, second, fourth) < -0.000001 &&
            side(third, fourth, first) * side(third, fourth, second) < -0.000001
          ) {
            hasCrossing = true;
            break;
          }
        }
      }
      if (!hasCrossing) return false;

      const anchor = points[0];
      points.sort(
        (a, b) =>
          Math.atan2(a.y - centerY, a.x - centerX) - Math.atan2(b.y - centerY, b.x - centerX)
      );
      const anchorIndex = points.indexOf(anchor);
      if (anchorIndex) points.push(...points.splice(0, anchorIndex));
      body.edgeLambdas.fill(0);
      body.bendLambdas.fill(0);
      return true;
    }

    constrainBody(body, liquid) {
      this.repairFoldedMembrane(body);
      const points = body.points;
      const edgeAlpha =
        ((this.parameters.edgeCompliance +
          liquid ** 2 * (this.parameters.liquidEdgeCompliance - this.parameters.edgeCompliance)) *
          (1 + (body.inverseMass - 1) * (1 - liquid))) /
        FIXED_STEP ** 2;
      const bendAlpha =
        ((this.parameters.bendCompliance +
          liquid ** 2 * (this.parameters.liquidBendCompliance - this.parameters.bendCompliance)) *
          (1 + (body.inverseMass - 1) * (1 - liquid))) /
        FIXED_STEP ** 2;

      for (let i = 0; i < POINT_COUNT; i++) {
        this.constrainDistance(
          points[i],
          points[(i + 1) % POINT_COUNT],
          body.edgeLength,
          edgeAlpha,
          body.inverseMass,
          body.edgeLambdas,
          i,
          1.3 + liquid * 0.94
        );
        this.constrainDistance(
          points[i],
          points[(i + 2) % POINT_COUNT],
          body.bendLength,
          bendAlpha,
          body.inverseMass,
          body.bendLambdas,
          i,
          1.35 + liquid * 1.2
        );
      }

      this.updateGeometry(body);

      const shapeFrequency =
        this.parameters.shapeFrequency +
        liquid * (this.parameters.liquidShapeFrequency - this.parameters.shapeFrequency);
      const returnStrength = (2 * Math.PI * shapeFrequency * FIXED_STEP) ** 2 / SOLVER_PASSES;

      const minRatio =
        this.parameters.minimumRadiusRatio +
        liquid * (this.parameters.liquidMinimumRadiusRatio - this.parameters.minimumRadiusRatio) -
        body.impactExcitation * this.parameters.impactRadiusAllowance * (1 - liquid);

      for (const point of points) {
        const dx = point.x - body.x;
        const dy = point.y - body.y;
        const distance = Math.hypot(dx, dy) || 1;
        const limitedRadius = clamp(distance, body.currentRadius * minRatio, body.currentRadius * 1.85);
        const scale = (limitedRadius - distance + (body.currentRadius - distance) * returnStrength) / distance;
        point.x += dx * scale;
        point.y += dy * scale;
      }

      this.constrainArea(body);
      this.updateGeometry(body);
    }

    constrainBoundaries(body, liquid) {
      const points = body.points;
      let minimumX = Infinity;
      let maximumX = -Infinity;
      let maximumY = -Infinity;

      for (const point of points) {
        if (point.x < minimumX) minimumX = point.x;
        if (point.x > maximumX) maximumX = point.x;
        if (point.y > maximumY) maximumY = point.y;
      }

      if (maximumY >= this.floor - 1.05) body.hasSupport = true;

      if (maximumY > this.floor - 1 && body.frameVelocityY > 0) {
        const contactPoint = points.reduce(
          (lowest, p) => (p.y > lowest.y ? p : lowest),
          points[0]
        );
        if (
          this.registerImpact(
            body,
            null,
            0,
            -1,
            body.frameVelocityY,
            contactPoint.x,
            this.floor - 1,
            body.id + ':floor'
          )
        ) {
          body.floorBounceSpeed = Math.min(
            body.frameVelocityY *
              (this.parameters.restitution +
                liquid * (this.parameters.liquidRestitution - this.parameters.restitution)),
            Math.sqrt(
              2 *
                this.parameters.gravity *
                body.currentRadius *
                this.parameters.maximumBounceHeightRatio
            )
          );
        }
      }

      if (minimumX < this.left + 1 && body.frameVelocityX < 0) {
        this.registerImpact(
          body,
          null,
          1,
          0,
          -body.frameVelocityX,
          this.left + 1,
          body.y,
          body.id + ':left'
        );
      }
      if (maximumX > this.right - 1 && body.frameVelocityX > 0) {
        this.registerImpact(
          body,
          null,
          -1,
          0,
          body.frameVelocityX,
          this.right - 1,
          body.y,
          body.id + ':right'
        );
      }

      let bulkResponse =
        0.68 +
        liquid * 0.30 -
        (this.parameters.floorImpactCompression * Math.min(1, body.currentRadius / 28) +
          liquid *
            (this.parameters.liquidFloorImpactCompression -
              this.parameters.floorImpactCompression)) *
          body.impactExcitation;

      const boundaryShiftX =
        Math.max(this.left + 1 - minimumX, 0) - Math.max(maximumX - this.right + 1, 0);
      const boundaryShiftY = -Math.max(maximumY - this.floor + 1, 0);

      if (boundaryShiftX || boundaryShiftY) {
        const projectedArea = (response) => {
          let area = 0;
          for (let i = 0; i < POINT_COUNT; i++) {
            const a = points[i];
            const b = points[(i + 1) % POINT_COUNT];
            const ax = clamp(a.x + boundaryShiftX * response, this.left + 1, this.right - 1);
            const ay = Math.min(a.y + boundaryShiftY * response, this.floor - 1);
            const bx = clamp(b.x + boundaryShiftX * response, this.left + 1, this.right - 1);
            const by = Math.min(b.y + boundaryShiftY * response, this.floor - 1);
            area += ax * by - bx * ay;
          }
          return area * 0.5;
        };

        const minimumArea = body.targetArea * this.parameters.minimumBoundaryAreaRatio;
        if (projectedArea(bulkResponse) < minimumArea) {
          let low = bulkResponse;
          let high = 1;
          for (let iter = 0; iter < 6; iter++) {
            const mid = (low + high) * 0.5;
            if (projectedArea(mid) < minimumArea) low = mid;
            else high = mid;
          }
          bulkResponse = high;
        }
      }

      const bulkX = boundaryShiftX * bulkResponse;
      const bulkY = boundaryShiftY * bulkResponse;
      for (const point of points) {
        point.x = clamp(point.x + bulkX, this.left + 1, this.right - 1);
        point.y = Math.min(point.y + bulkY, this.floor - 1);
      }

      if (this.repairFoldedMembrane(body)) {
        this.updateGeometry(body);
        const areaScale = Math.max(1, (body.targetArea * 0.96) / Math.max(body.area, 1));
        const hScale = Math.min(
          Math.sqrt(areaScale),
          (this.right - this.left - 2) / Math.max(body.maxX - body.minX, 1)
        );
        const vScale = areaScale / hScale;
        for (const point of points) {
          point.x = body.x + (point.x - body.x) * hScale;
          point.y = body.y + (point.y - body.y) * vScale;
        }
        this.updateGeometry(body);
        const rx = Math.max(this.left + 1 - body.minX, 0) - Math.max(body.maxX - this.right + 1, 0);
        const ry = -Math.max(body.maxY - this.floor + 1, 0);
        for (const point of points) {
          point.x = clamp(point.x + rx, this.left + 1, this.right - 1);
          point.y = Math.min(point.y + ry, this.floor - 1);
        }
      }

      // Circular obstacles (used in Softening Lesson)
      for (const obstacle of this.obstacles) {
        if (
          body.maxX < obstacle.x - obstacle.r - 2 ||
          body.minX > obstacle.x + obstacle.r + 2 ||
          body.maxY < obstacle.y - obstacle.r - 2 ||
          body.minY > obstacle.y + obstacle.r + 2
        ) {
          continue;
        }
        for (let i = 0; i < POINT_COUNT; i++) {
          const first = points[i];
          const second = points[(i + 1) % POINT_COUNT];
          const edgeX = second.x - first.x;
          const edgeY = second.y - first.y;
          const fraction = clamp(
            ((obstacle.x - first.x) * edgeX + (obstacle.y - first.y) * edgeY) /
              (edgeX ** 2 + edgeY ** 2 || 1),
            0,
            1
          );
          const dx = first.x + fraction * edgeX - obstacle.x;
          const dy = first.y + fraction * edgeY - obstacle.y;
          const distance = Math.hypot(dx, dy);
          if (distance >= obstacle.r + 0.08) continue;

          const w1 = 1 - fraction;
          const w2 = fraction;
          const nx = distance > 0.00001 ? dx / distance : body.x > obstacle.x ? 1 : -1;
          const ny = distance > 0.00001 ? dy / distance : 0;

          this.registerImpact(
            body,
            null,
            nx,
            ny,
            -body.frameVelocityX * nx - body.frameVelocityY * ny,
            obstacle.x + nx * obstacle.r,
            obstacle.y + ny * obstacle.r,
            body.id + ':circle:' + obstacle.x + ',' + obstacle.y
          );

          const push = Math.min(obstacle.r + 0.08 - distance, 12) / (w1 ** 2 + w2 ** 2);
          first.x += nx * push * w1;
          first.y += ny * push * w1;
          second.x += nx * push * w2;
          second.y += ny * push * w2;
        }
      }
    }

    restoreMinimumArea(body) {
      const areaScale = (body.targetArea * 0.8) / Math.max(body.area, 1);
      const scaleX = Math.min(
        Math.sqrt(areaScale),
        (this.right - this.left - 2) / Math.max(body.maxX - body.minX, 1)
      );
      const scaleY = areaScale / scaleX;
      for (const point of body.points) {
        point.x = body.x + (point.x - body.x) * scaleX;
        point.y = body.y + (point.y - body.y) * scaleY;
      }
      this.updateGeometry(body);
      const shiftX = Math.max(this.left + 1 - body.minX, 0) - Math.max(body.maxX - this.right + 1, 0);
      const shiftY = -Math.max(body.maxY - this.floor + 1, 0);
      for (const point of body.points) {
        point.x += shiftX;
        point.y += shiftY;
      }
      this.updateGeometry(body);
      this.wake(body);
    }

    constrainPackingDistance(first, second) {
      const dx = second.x - first.x;
      const dy = second.y - first.y;
      const distance = Math.hypot(dx, dy);
      const minimum =
        (first.currentRadius + second.currentRadius) *
        this.parameters.packingRadiusRatio *
        (1 - this.lastLiquid);
      if (distance >= minimum || distance < 0.00001) return;

      const overlap = Math.min(minimum - distance, 12);
      if (overlap > 0.55) {
        this.wake(first);
        this.wake(second);
      }
      const firstMass = first.isSleeping ? 0 : first.inverseMass;
      const secondMass = second.isSleeping ? 0 : second.inverseMass;
      if (!firstMass && !secondMass) return;

      const nx = dx / distance;
      const ny = dy / distance;
      if (ny > 0.3) first.hasSupport = true;
      if (ny < -0.3) second.hasSupport = true;

      for (const [body, amount] of [
        [first, (-overlap * firstMass) / (firstMass + secondMass)],
        [second, (overlap * secondMass) / (firstMass + secondMass)],
      ]) {
        if (!amount) continue;
        for (const point of body.points) {
          point.x += nx * amount;
          point.y += ny * amount;
          if (body.isPlacementRepair) {
            point.repairX += nx * amount;
            point.repairY += ny * amount;
          }
        }
        this.updateGeometry(body);
      }
    }

    collideVertices(source, target) {
      let minimumOverlap = Infinity;
      let normalX = 0;
      let normalY = 0;

      // SAT separating axis check across both 18-point polygons
      for (const polygon of [source, target]) {
        for (let i = 0; i < POINT_COUNT; i++) {
          const first = polygon.points[i];
          const second = polygon.points[(i + 1) % POINT_COUNT];
          const edgeX = second.x - first.x;
          const edgeY = second.y - first.y;
          const length = Math.hypot(edgeX, edgeY);
          if (length < 0.00001) continue;
          const axisX = edgeY / length;
          const axisY = -edgeX / length;

          let sMin = Infinity;
          let sMax = -Infinity;
          let tMin = Infinity;
          let tMax = -Infinity;
          for (const p of source.points) {
            const proj = p.x * axisX + p.y * axisY;
            if (proj < sMin) sMin = proj;
            if (proj > sMax) sMax = proj;
          }
          for (const p of target.points) {
            const proj = p.x * axisX + p.y * axisY;
            if (proj < tMin) tMin = proj;
            if (proj > tMax) tMax = proj;
          }

          const forward = sMax - tMin;
          const backward = tMax - sMin;
          if (forward < -1.2 || backward < -1.2) return false;
          const overlap = Math.min(forward, backward);
          if (overlap < minimumOverlap) {
            minimumOverlap = overlap;
            const dir = forward <= backward ? 1 : -1;
            normalX = axisX * dir;
            normalY = axisY * dir;
          }
        }
      }

      if (normalY > 0.3) source.hasSupport = true;
      if (normalY < -0.3) target.hasSupport = true;
      if (minimumOverlap <= 0) return true;

      if (minimumOverlap > 0.55 || Math.hypot(source.vx - target.vx, source.vy - target.vy) > 18) {
        if (source.isSleeping) this.wake(source);
        if (target.isSleeping) this.wake(target);
      }

      const sourceMass = source.isSleeping ? 0 : source.inverseMass;
      const targetMass = target.isSleeping ? 0 : target.inverseMass;
      if (sourceMass + targetMass === 0) return true;

      const sourceGrowing = source.growthSeconds > 0 && source.age < source.growthSeconds + 0.12;
      const targetGrowing = target.growthSeconds > 0 && target.age < target.growthSeconds + 0.12;
      const isBirthRepair =
        source.isPlacementRepair ||
        target.isPlacementRepair ||
        sourceGrowing ||
        targetGrowing ||
        (minimumOverlap > 3 && (source.age < 0.15 || target.age < 0.15));

      if (isBirthRepair) {
        source.isPlacementRepair = true;
        target.isPlacementRepair = true;
        source.repairRecoverySeconds = 0.3;
        target.repairRecoverySeconds = 0.3;
        const closing =
          (target.frameVelocityX - source.frameVelocityX) * normalX +
          (target.frameVelocityY - source.frameVelocityY) * normalY;
        if (closing < 0) {
          const impulse = -closing / (sourceMass + targetMass);
          source.frameVelocityX -= normalX * impulse * sourceMass;
          source.frameVelocityY -= normalY * impulse * sourceMass;
          target.frameVelocityX += normalX * impulse * targetMass;
          target.frameVelocityY += normalY * impulse * targetMass;
        }
      } else {
        const impactSpeed =
          (source.frameVelocityX - target.frameVelocityX) * normalX +
          (source.frameVelocityY - target.frameVelocityY) * normalY;
        let sourcePoint = source.points[0];
        let targetPoint = target.points[0];
        for (const p of source.points) {
          if (p.x * normalX + p.y * normalY > sourcePoint.x * normalX + sourcePoint.y * normalY) {
            sourcePoint = p;
          }
        }
        for (const p of target.points) {
          if (p.x * normalX + p.y * normalY < targetPoint.x * normalX + targetPoint.y * normalY) {
            targetPoint = p;
          }
        }
        if (
          this.registerImpact(
            source,
            target,
            -normalX,
            -normalY,
            impactSpeed,
            (sourcePoint.x + targetPoint.x) * 0.5,
            (sourcePoint.y + targetPoint.y) * 0.5,
            Math.min(source.id, target.id) + ':' + Math.max(source.id, target.id)
          )
        ) {
          const restitution =
            this.parameters.restitution +
            this.lastLiquid * (this.parameters.liquidRestitution - this.parameters.restitution);
          const rebound = (impactSpeed * restitution * 0.5) / (sourceMass + targetMass);
          source.bounceX -= normalX * rebound * sourceMass;
          source.bounceY -= normalY * rebound * sourceMass;
          target.bounceX += normalX * rebound * targetMass;
          target.bounceY += normalY * rebound * targetMass;
        }
      }

      const excitation = isBirthRepair ? 0 : Math.max(source.impactExcitation, target.impactExcitation);
      const elasticShare = 1 - this.lastLiquid;
      const areaAllowance = clamp(
        (Math.min(source.area / source.targetArea, target.area / target.targetArea) - 0.82) / 0.18,
        0,
        1
      );
      const maxLocalDeflection =
        Math.min(source.currentRadius, target.currentRadius) *
        (0.02 + excitation * 0.2 + elasticShare * (0.06 + excitation * 0.14)) *
        areaAllowance;
      const localFraction = 0.12 + excitation * 0.62 + elasticShare * (0.26 - excitation * 0.12);
      const bulkSeparation = isBirthRepair
        ? minimumOverlap
        : minimumOverlap - Math.min(minimumOverlap * localFraction, maxLocalDeflection);

      const sourceShift = (bulkSeparation * sourceMass) / (sourceMass + targetMass);
      const targetShift = (bulkSeparation * targetMass) / (sourceMass + targetMass);
      const tangentX = -normalY;
      const tangentY = normalX;

      let frictionDisp = 0;
      if (!isBirthRepair && this.parameters.contactFriction > 0) {
        const relX = target.x - target.stepStartX - source.x + source.stepStartX;
        const relY = target.y - target.stepStartY - source.y + source.stepStartY;
        const supportDisp = this.parameters.gravity * FIXED_STEP ** 2 * Math.abs(normalY);
        const frictionLimit =
          this.parameters.contactFriction *
          (1 - this.lastLiquid) *
          (minimumOverlap + supportDisp);
        frictionDisp = clamp(relX * tangentX + relY * tangentY, -frictionLimit, frictionLimit);
      }

      const sourceFric = (frictionDisp * sourceMass) / (sourceMass + targetMass);
      const targetFric = (frictionDisp * targetMass) / (sourceMass + targetMass);

      if (sourceMass) {
        for (const p of source.points) {
          p.x += -normalX * sourceShift + tangentX * sourceFric;
          p.y += -normalY * sourceShift + tangentY * sourceFric;
          if (isBirthRepair) {
            p.repairX -= normalX * sourceShift;
            p.repairY -= normalY * sourceShift;
          }
        }
      }
      if (targetMass) {
        for (const p of target.points) {
          p.x += normalX * targetShift - tangentX * targetFric;
          p.y += normalY * targetShift - tangentY * targetFric;
          if (isBirthRepair) {
            p.repairX += normalX * targetShift;
            p.repairY += normalY * targetShift;
          }
        }
      }

      // Clip both contact faces cleanly to the shared contact plane (no concave pinching!)
      let sSupport = -Infinity;
      let tSupport = Infinity;
      for (const p of source.points) sSupport = Math.max(sSupport, p.x * normalX + p.y * normalY);
      for (const p of target.points) tSupport = Math.min(tSupport, p.x * normalX + p.y * normalY);
      const contactPlane = sSupport - ((sSupport - tSupport) * sourceMass) / (sourceMass + targetMass);

      if (sourceMass) {
        for (const p of source.points) {
          const pen = Math.min(Math.max(p.x * normalX + p.y * normalY - contactPlane, 0), 12);
          p.x -= normalX * pen;
          p.y -= normalY * pen;
          if (isBirthRepair) {
            p.repairX -= normalX * pen;
            p.repairY -= normalY * pen;
          }
        }
      }
      if (targetMass) {
        for (const p of target.points) {
          const pen = Math.min(Math.max(contactPlane - p.x * normalX - p.y * normalY, 0), 12);
          p.x += normalX * pen;
          p.y += normalY * pen;
          if (isBirthRepair) {
            p.repairX += normalX * pen;
            p.repairY += normalY * pen;
          }
        }
      }

      this.updateGeometry(source);
      this.updateGeometry(target);
      return true;
    }

    step(dt, options = {}) {
      if (!Number.isFinite(dt) || dt <= 0) return;
      const liquid = clamp(options.liquid ?? this.softenAmount ?? 0, 0, 1);
      const tilt = clamp(options.tilt ?? this.tiltInput ?? 0, -1, 1);

      if (Math.abs(liquid - this.lastLiquid) > 0.0001 || Math.abs(tilt - this.lastTilt) > 0.0001) {
        for (const body of this.bodies) this.wake(body);
      }
      this.lastLiquid = liquid;
      this.lastTilt = tilt;

      this.accumulator += Math.min(dt, 0.05);
      while (this.accumulator + 1e-12 >= FIXED_STEP) {
        this.accumulator = Math.max(0, this.accumulator - FIXED_STEP);
        const previousContacts = this.contacts;
        this.contacts = new Map();
        this.time += FIXED_STEP;

        const airRetention = Math.exp(-this.parameters.airDrag * FIXED_STEP);

        for (const body of this.bodies) {
          body.stepStartX = body.x;
          body.stepStartY = body.y;
          body.age += FIXED_STEP;
          body.hasSupport = false;
          body.impactExcitation *= Math.exp(
            -(this.parameters.impactDecay + liquid * (5.5 - this.parameters.impactDecay)) * FIXED_STEP
          );
          body.floorBounceSpeed = 0;
          body.bounceX = 0;
          body.bounceY = 0;
          body.isPlacementRepair = false;
          body.repairRecoverySeconds = Math.max(0, body.repairRecoverySeconds - FIXED_STEP);
          body.frameVelocityX = body.vx * airRetention + tilt * 560 * FIXED_STEP;
          body.frameVelocityY = body.vy * airRetention + this.parameters.gravity * FIXED_STEP;
          for (const p of body.points) {
            p.repairX = 0;
            p.repairY = 0;
          }
          if (body.isSleeping) continue;

          this.updateRestShape(body);
          body.edgeLambdas.fill(0);
          body.bendLambdas.fill(0);
          for (const p of body.points) {
            p.oldX = p.x;
            p.oldY = p.y;
            p.vx = clamp(body.frameVelocityX + p.vx - body.vx, -this.parameters.maximumSpeed, this.parameters.maximumSpeed);
            p.vy = clamp(body.frameVelocityY + p.vy - body.vy, -this.parameters.maximumSpeed, this.parameters.maximumSpeed);
            p.x += p.vx * FIXED_STEP;
            p.y += p.vy * FIXED_STEP;
          }
          this.updateGeometry(body);
        }

        for (let pass = 0; pass < SOLVER_PASSES; pass++) {
          for (const body of this.bodies) {
            if (!body.isSleeping) this.constrainBody(body, liquid);
          }

          for (let i = 0; i < this.bodies.length; i++) {
            const first = this.bodies[i];
            for (let j = i + 1; j < this.bodies.length; j++) {
              const second = this.bodies[j];
              if (
                first.maxX + 1.2 < second.minX ||
                second.maxX + 1.2 < first.minX ||
                first.maxY + 1.2 < second.minY ||
                second.maxY + 1.2 < first.minY
              ) {
                continue;
              }
              const key = first.id + ':' + second.id;
              if (first.isSleeping && second.isSleeping) {
                if (previousContacts.has(key)) this.contacts.set(key, [first, second]);
                continue;
              }
              if (this.collideVertices(first, second)) {
                this.contacts.set(key, [first, second]);
                this.constrainPackingDistance(first, second);
              }
            }
          }

          for (const body of this.bodies) {
            if (!body.isSleeping) this.constrainBoundaries(body, liquid);
          }
        }

        for (const body of this.bodies) {
          if (body.isSleeping) continue;
          let vxSum = 0;
          let vySum = 0;

          if (body.isPlacementRepair && body.points.some((p) => p.y >= this.floor - 1.001)) {
            body.frameVelocityY = Math.min(body.frameVelocityY, 0);
          }

          for (const p of body.points) {
            p.vx = clamp((p.x - p.oldX - p.repairX) / FIXED_STEP, -this.parameters.maximumSpeed, this.parameters.maximumSpeed);
            p.vy = clamp((p.y - p.oldY - p.repairY) / FIXED_STEP, -this.parameters.maximumSpeed, this.parameters.maximumSpeed);

            if (body.isPlacementRepair) {
              p.vx = body.frameVelocityX;
              p.vy = body.frameVelocityY;
            } else if (body.repairRecoverySeconds > 0) {
              const blend = 1 - body.repairRecoverySeconds / 0.3;
              p.vx = body.frameVelocityX + (p.vx - body.frameVelocityX) * blend;
              p.vy = body.frameVelocityY + (p.vy - body.frameVelocityY) * blend;
            }

            if (p.y >= this.floor - 1.001) {
              p.vx *= 0.8 + liquid * 0.14;
              p.vy = Math.min(p.vy, 0);
            }
            vxSum += p.vx;
            vySum += p.vy;
          }

          body.vx = vxSum / POINT_COUNT;
          body.vy = vySum / POINT_COUNT;

          const reboundY = body.floorBounceSpeed > 0 ? Math.min(0, -body.floorBounceSpeed - body.vy) : 0;
          if (reboundY || body.bounceX || body.bounceY) {
            for (const p of body.points) {
              p.vx += body.bounceX;
              p.vy += body.bounceY + reboundY;
            }
            body.vx += body.bounceX;
            body.vy += body.bounceY + reboundY;
          }

          if (body.shapeImpulseA || body.shapeImpulseB) {
            this.updateGeometry(body);
            const mag = Math.hypot(body.shapeImpulseA, body.shapeImpulseB);
            const lim = Math.min(1, this.parameters.impactShapeRate / mag);
            const sA = body.shapeImpulseA * lim;
            const sB = body.shapeImpulseB * lim;
            for (const p of body.points) {
              const dx = p.x - body.x;
              const dy = p.y - body.y;
              p.vx += sA * dx + sB * dy;
              p.vy += sB * dx - sA * dy;
            }
            body.shapeImpulseA = 0;
            body.shapeImpulseB = 0;
          }

          // Smoothly damp settled motion so deformed fruits calmly return to round rest shape
          const isSettling =
            body.hasSupport &&
            liquid < 0.01 &&
            Math.abs(tilt) < 0.01 &&
            body.impactExcitation < 0.012 &&
            Math.hypot(body.vx, body.vy) < 40;

          if (isSettling) {
            const retention = Math.exp(-this.parameters.restingDrag * FIXED_STEP);
            const shiftX = body.vx * (retention - 1);
            const shiftY = body.vy * (retention - 1);
            body.vx += shiftX;
            body.vy += shiftY;
            for (const p of body.points) {
              p.vx += shiftX;
              p.vy += shiftY;
            }
          }

          let internalSpeedSq = 0;
          const dampRate = isSettling
            ? this.parameters.restingInternalDamping
            : this.parameters.internalDamping +
              liquid * (this.parameters.liquidInternalDamping - this.parameters.internalDamping);
          const damping = Math.exp(-dampRate * FIXED_STEP);

          for (const p of body.points) {
            p.vx = body.vx + (p.vx - body.vx) * damping;
            p.vy = body.vy + (p.vy - body.vy) * damping;
            internalSpeedSq += (p.vx - body.vx) ** 2 + (p.vy - body.vy) ** 2;
          }

          this.updateGeometry(body);
          if (body.area < body.targetArea * 0.75) this.restoreMinimumArea(body);

          if (
            body.age > body.growthSeconds + 0.5 &&
            body.hasSupport &&
            liquid < 0.01 &&
            Math.abs(tilt) < 0.01 &&
            body.impactExcitation < 0.012 &&
            Math.hypot(body.vx, body.vy) < 5 &&
            internalSpeedSq / POINT_COUNT < 36 &&
            Math.abs(body.area / body.targetArea - 1) < 0.035
          ) {
            body.stillSeconds += FIXED_STEP;
          } else {
            body.stillSeconds = 0;
          }

          if (body.stillSeconds > 0.65) {
            body.isSleeping = true;
            body.vx = 0;
            body.vy = 0;
            for (const p of body.points) {
              p.vx = 0;
              p.vy = 0;
            }
          }
        }
      }
    }

    cloneBodies() {
      return this.bodies.map((b) => ({
        id: b.id,
        tier: b.level,
        level: b.level,
        x: b.x,
        y: b.y,
        cx: b.x,
        cy: b.y,
        vx: b.vx,
        vy: b.vy,
        angle: b.angle,
        r: b.r,
        currentRadius: b.currentRadius,
        baseRadius: b.currentRadius,
        width: b.width,
        height: b.height,
        minX: b.minX,
        maxX: b.maxX,
        minY: b.minY,
        maxY: b.maxY,
        age: b.age,
        growthSeconds: b.growthSeconds,
        impactExcitation: b.impactExcitation,
        mergingUntil: b.mergingUntil,
        aboveDangerTime: b.aboveDangerTime,
        points: b.points.map((p) => ({ x: p.x, y: p.y })),
        nodes: b.points.map((p) => ({ x: p.x, y: p.y })),
      }));
    }
  }

  MM.SoftBodyWorld = SoftBodyWorld;
})();
