(() => {
  const TOTAL_BALLS = 75;
  const LETTERS = ["B", "I", "N", "G", "O"];
  const STORAGE_KEY = "bingo_virtual_state_v1";

  const state = {
    available: [],
    drawn: [],
    isDrawing: false,
    pedraMaior: [],
    pedrasRevealed: false,
  };

  const el = {
    canvas: document.getElementById("globe-canvas"),
    board: document.getElementById("bingo-board"),
    lastBall: document.getElementById("last-ball"),
    counter: document.getElementById("drawn-counter"),
    btnSpin: document.getElementById("btn-spin"),
    btnDraw: document.getElementById("btn-draw"),
    btnReset: document.getElementById("btn-reset"),
    btnPedraMaior: document.getElementById("btn-pedra-maior"),
    modal: document.getElementById("modal-pedra"),
    btnCloseModal: document.getElementById("btn-close-modal"),
    pedraSlots: document.getElementById("pedra-slots"),
    btnDrawPedra: document.getElementById("btn-draw-pedra"),
    btnRevealPedras: document.getElementById("btn-reveal-pedras"),
    btnResetPedra: document.getElementById("btn-reset-pedra"),
    modalReset: document.getElementById("modal-reset"),
    btnCloseReset: document.getElementById("btn-close-reset"),
    btnCancelReset: document.getElementById("btn-cancel-reset"),
    btnConfirmReset: document.getElementById("btn-confirm-reset"),
  };

  const ctx = el.canvas.getContext("2d");

  let cageBalls = [];
  let cageAngle = 0;
  let startAngle = 0;
  let targetAngle = 0;
  let spinProgress = 0;
  let isSpinning = false;
  let settleFrames = 90;
  let fallingBall = null;

  function syncCageBalls() {
    const targetCount = state.available.length;
    while (cageBalls.length < targetCount) {
      cageBalls.push({
        x: (Math.random() - 0.5) * 140,
        y: (Math.random() - 0.5) * 100,
        vx: (Math.random() - 0.5) * 1.2,
        vy: (Math.random() - 0.5) * 1.2,
        r: 8.5,
      });
    }
    if (cageBalls.length > targetCount) {
      cageBalls.length = targetCount;
    }
    settleFrames = 90;
  }

  function getLetter(num) {
    return LETTERS[Math.floor((num - 1) / 15)];
  }

  function saveState() {
    try {
      const payload = {
        available: state.available,
        drawn: state.drawn,
        pedraMaior: state.pedraMaior,
        pedrasRevealed: state.pedrasRevealed,
      };
      sessionStorage.setItem(STORAGE_KEY, JSON.stringify(payload));
    } catch (err) {
      console.warn("Não foi possível salvar no sessionStorage:", err);
    }
  }

  function loadState() {
    try {
      const raw = sessionStorage.getItem(STORAGE_KEY);
      if (!raw) return false;
      const saved = JSON.parse(raw);

      if (Array.isArray(saved.available) && Array.isArray(saved.drawn)) {
        state.available = saved.available;
        state.drawn = saved.drawn;
        state.pedraMaior = Array.isArray(saved.pedraMaior) ? saved.pedraMaior : [];
        state.pedrasRevealed = Boolean(saved.pedrasRevealed);
        return true;
      }
    } catch (err) {
      console.warn("Erro ao restaurar estado do sessionStorage:", err);
    }
    return false;
  }

  function initBingo(forceReset = false) {
    const restored = !forceReset && loadState();

    if (!restored) {
      state.available = Array.from({ length: TOTAL_BALLS }, (_, i) => i + 1);
      state.drawn = [];
      if (forceReset) {
        saveState();
      }
    }

    state.isDrawing = false;
    isSpinning = false;
    spinProgress = 0;
    cageAngle = 0;
    fallingBall = null;
    syncCageBalls();

    if (state.drawn.length > 0) {
      const last = state.drawn[state.drawn.length - 1];
      el.lastBall.textContent = `${getLetter(last)}${last}`;
      el.lastBall.classList.remove("empty");
    } else {
      el.lastBall.textContent = "—";
      el.lastBall.classList.add("empty");
    }

    el.btnDraw.disabled = state.available.length === 0;
    el.btnSpin.disabled = false;
    updateCounter();
    renderBoard();
    renderPedraSlots();
  }

  function updateCounter() {
    el.counter.textContent = `${state.drawn.length} / ${TOTAL_BALLS}`;
  }

  function renderBoard() {
    el.board.innerHTML = "";
    const latest = state.drawn[state.drawn.length - 1];

    LETTERS.forEach((letter, rowIndex) => {
      const row = document.createElement("div");
      row.className = "board-row";

      const letterCell = document.createElement("div");
      letterCell.className = "row-letter";
      letterCell.textContent = letter;
      row.appendChild(letterCell);

      for (let i = 1; i <= 15; i++) {
        const num = rowIndex * 15 + i;
        const cell = document.createElement("div");
        cell.className = "board-cell";
        cell.textContent = num;

        if (state.drawn.includes(num)) {
          cell.classList.add("drawn");
          if (num === latest) cell.classList.add("latest");
        }
        row.appendChild(cell);
      }
      el.board.appendChild(row);
    });
  }

  function project3D(x, y, z, cx, cy, angle) {
    const cos = Math.cos(angle);
    const sin = Math.sin(angle);
    const ry = y * cos - z * sin;
    const rz = y * sin + z * cos;
    const fov = 450;
    const scale = fov / (fov - rz);
    return {
      x: cx + x * scale,
      y: cy + ry * scale,
      z: rz,
      scale,
    };
  }

  function drawNozzle(cx, cy, r, angle, isFront) {
    const base = project3D(0, r, 0, cx, cy, angle);
    const tip = project3D(0, r + 18, 0, cx, cy, angle);
    const visible = isFront ? base.z >= 0 : base.z < 0;
    if (!visible) return;

    const dx = tip.x - base.x;
    const dy = tip.y - base.y;
    const rot = Math.atan2(dy, dx) - Math.PI / 2;

    ctx.save();
    ctx.translate(base.x, base.y);
    ctx.rotate(rot);
    ctx.fillStyle = isFront ? "#94a3b8" : "#64748b";
    ctx.strokeStyle = "#475569";
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.roundRect(-11 * base.scale, -2, 22 * base.scale, 18 * base.scale, 3);
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }

  function drawWireCage(cx, cy, r, angle, isFront) {
    const meridians = 18;
    const steps = 32;
    ctx.lineCap = "round";

    for (let j = 0; j < meridians; j++) {
      const theta = (j / meridians) * Math.PI * 2;
      ctx.beginPath();
      let drawing = false;
      for (let s = 0; s <= steps; s++) {
        const phi = (s / steps) * Math.PI - Math.PI / 2;
        const px = Math.cos(phi) * Math.cos(theta) * r;
        const py = Math.sin(phi) * r;
        const pz = Math.cos(phi) * Math.sin(theta) * r;
        const p = project3D(px, py, pz, cx, cy, angle);

        const visible = isFront ? p.z >= 0 : p.z < 0;
        if (visible) {
          if (!drawing) {
            ctx.moveTo(p.x, p.y);
            drawing = true;
          } else {
            ctx.lineTo(p.x, p.y);
          }
        } else {
          drawing = false;
        }
      }
      ctx.strokeStyle = isFront ? "#94a3b8" : "rgba(148, 163, 184, 0.32)";
      ctx.lineWidth = isFront ? 1.8 : 1.1;
      ctx.stroke();
    }

    ctx.beginPath();
    let drawingEq = false;
    for (let s = 0; s <= 48; s++) {
      const theta = (s / 48) * Math.PI * 2;
      const px = Math.cos(theta) * r;
      const pz = Math.sin(theta) * r;
      const p = project3D(px, 0, pz, cx, cy, angle);
      const visible = isFront ? p.z >= 0 : p.z < 0;
      if (visible) {
        if (!drawingEq) {
          ctx.moveTo(p.x, p.y);
          drawingEq = true;
        } else {
          ctx.lineTo(p.x, p.y);
        }
      } else {
        drawingEq = false;
      }
    }
    ctx.strokeStyle = isFront ? "#64748b" : "rgba(100, 116, 139, 0.35)";
    ctx.lineWidth = isFront ? 4.5 : 2.5;
    ctx.stroke();

    if (isFront) {
      const topPole = project3D(0, -r, 0, cx, cy, angle);
      if (topPole.z >= -20) {
        ctx.fillStyle = "#1e293b";
        ctx.beginPath();
        ctx.ellipse(topPole.x, topPole.y, 16, 6, 0, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    drawNozzle(cx, cy, r, angle, isFront);
  }

  function drawBallGraphic(bx, by, r) {
    const grad = ctx.createRadialGradient(bx - r * 0.3, by - r * 0.3, r * 0.15, bx, by, r);
    grad.addColorStop(0, "#7dd3fc");
    grad.addColorStop(0.45, "#38bdf8");
    grad.addColorStop(1, "#0284c7");

    ctx.beginPath();
    ctx.arc(bx, by, r, 0, Math.PI * 2);
    ctx.fillStyle = grad;
    ctx.fill();
  }

  function updateBallsPhysics(radius) {
    if (isSpinning) {
      settleFrames = 90;
    } else if (settleFrames > 0) {
      settleFrames--;
    } else {
      return;
    }

    const damping = isSpinning ? 0.94 : 0.82;
    const agitation = isSpinning ? Math.sin(spinProgress * Math.PI) * 0.25 : 0;

    for (let i = 0; i < cageBalls.length; i++) {
      const b = cageBalls[i];
      b.vy += 0.25;

      if (agitation > 0.01) {
        const tangent = Math.atan2(b.y, b.x) + Math.PI / 2;
        b.vx += Math.cos(tangent) * agitation * 16 + (Math.random() - 0.5) * agitation * 18;
        b.vy += Math.sin(tangent) * agitation * 16 - Math.random() * agitation * 12;
      }

      b.vx *= damping;
      b.vy *= damping;
      b.x += b.vx;
      b.y += b.vy;
    }

    for (let pass = 0; pass < 3; pass++) {
      for (let i = 0; i < cageBalls.length; i++) {
        for (let j = i + 1; j < cageBalls.length; j++) {
          const a = cageBalls[i];
          const b = cageBalls[j];
          const dx = b.x - a.x;
          const dy = b.y - a.y;
          const dist = Math.hypot(dx, dy) || 0.01;
          const minDist = a.r + b.r + 1.2;

          if (dist < minDist) {
            const overlap = (minDist - dist) * 0.5;
            const nx = dx / dist;
            const ny = dy / dist;
            a.x -= nx * overlap;
            a.y -= ny * overlap;
            b.x += nx * overlap;
            b.y += ny * overlap;
          }
        }
      }

      for (let i = 0; i < cageBalls.length; i++) {
        const b = cageBalls[i];
        const dist = Math.hypot(b.x, b.y);
        const maxDist = radius - b.r - 5;
        if (dist > maxDist) {
          const nx = b.x / dist;
          const ny = b.y / dist;
          b.x = nx * maxDist;
          b.y = ny * maxDist;
          const dot = b.vx * nx + b.vy * ny;
          if (dot > 0) {
            b.vx -= 1.2 * dot * nx;
            b.vy -= 1.2 * dot * ny;
          }
        }
      }
    }
  }

  function animateCage() {
    const { width, height } = el.canvas;
    const cx = width / 2 - 14;
    const cy = 132;
    const radius = 112;

    ctx.clearRect(0, 0, width, height);

    ctx.fillStyle = "rgba(15, 23, 42, 0.08)";
    ctx.beginPath();
    ctx.roundRect(cx - 148, 306, 296, 14, 6);
    ctx.fill();

    ctx.fillStyle = "#f1f5f9";
    ctx.strokeStyle = "#cbd5e1";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.roundRect(cx - 144, 294, 288, 14, 4);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = "#1e293b";
    ctx.beginPath();
    ctx.ellipse(cx, 294, 24, 6, 0, 0, Math.PI * 2);
    ctx.fill();

    const postLeftX = cx - radius - 16;
    const postRightX = cx + radius + 16;
    const postGrad = ctx.createLinearGradient(0, 88, 0, 294);
    postGrad.addColorStop(0, "#cbd5e1");
    postGrad.addColorStop(0.5, "#64748b");
    postGrad.addColorStop(1, "#94a3b8");

    [postLeftX, postRightX].forEach((px) => {
      ctx.fillStyle = postGrad;
      ctx.fillRect(px - 5, 88, 10, 206);
      ctx.fillStyle = "#1e293b";
      ctx.fillRect(px - 6, 84, 12, 6);
    });

    ctx.strokeStyle = "#94a3b8";
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(postLeftX - 16, cy);
    ctx.lineTo(postRightX + 24, cy);
    ctx.stroke();

    drawWireCage(cx, cy, radius, cageAngle, false);

    updateBallsPhysics(radius);
    cageBalls.forEach((b) => {
      drawBallGraphic(cx + b.x, cy + b.y, b.r);
    });

    drawWireCage(cx, cy, radius, cageAngle, true);

    if (fallingBall) {
      fallingBall.y += fallingBall.vy;
      fallingBall.vy += 0.45;
      if (fallingBall.y >= 283) {
        fallingBall.y = 283;
        fallingBall.vy = 0;
      }
      drawBallGraphic(fallingBall.x, fallingBall.y, 13);
    }

    const crankX = postRightX + 24;
    const crankY = cy;
    const armY = crankY + Math.sin(cageAngle) * 28;
    const armX = crankX + Math.cos(cageAngle) * 14;

    ctx.strokeStyle = "#64748b";
    ctx.lineWidth = 4.5;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(crankX, crankY);
    ctx.lineTo(armX, armY);
    ctx.lineTo(armX + 16, armY);
    ctx.stroke();

    if (isSpinning) {
      spinProgress += 0.013;
      if (spinProgress >= 1) {
        spinProgress = 1;
        cageAngle = targetAngle;
        isSpinning = false;
        el.btnSpin.disabled = false;
        if (!state.isDrawing && state.available.length > 0) {
          el.btnDraw.disabled = false;
        }
      } else {
        const ease = 1 - Math.pow(1 - spinProgress, 3);
        cageAngle = startAngle + (targetAngle - startAngle) * ease;
      }
    }

    requestAnimationFrame(animateCage);
  }

  function spinGlobe() {
    if (isSpinning || state.isDrawing) return;
    startAngle = cageAngle;
    targetAngle = startAngle + Math.PI * 4;
    spinProgress = 0;
    isSpinning = true;
    el.btnSpin.disabled = true;
    el.btnDraw.disabled = true;
  }

  function drawBall() {
    if (state.isDrawing || isSpinning || state.available.length === 0) return;

    state.isDrawing = true;
    el.btnDraw.disabled = true;

    const cx = el.canvas.width / 2 - 14;
    fallingBall = { x: cx, y: 248, vy: 1 };

    setTimeout(() => {
      const idx = Math.floor(Math.random() * state.available.length);
      const number = state.available.splice(idx, 1)[0];
      state.drawn.push(number);
      syncCageBalls();
      saveState();

      el.lastBall.classList.remove("empty");
      el.lastBall.textContent = `${getLetter(number)}${number}`;
      el.lastBall.classList.add("pop");
      setTimeout(() => el.lastBall.classList.remove("pop"), 300);

      updateCounter();
      renderBoard();

      state.isDrawing = false;
      el.btnDraw.disabled = state.available.length === 0;
    }, 550);
  }

  function renderPedraSlots() {
    el.pedraSlots.innerHTML = "";
    if (state.pedraMaior.length === 0) {
      el.pedraSlots.innerHTML = '<span class="empty-hint">Nenhuma pedra tirada ainda.</span>';
      el.btnRevealPedras.disabled = true;
      return;
    }

    const maxVal = state.pedrasRevealed ? Math.max(...state.pedraMaior) : null;

    state.pedraMaior.forEach((num, idx) => {
      const item = document.createElement("div");
      item.className = "pedra-item";

      const label = document.createElement("span");
      label.className = "pedra-label";
      label.textContent = `Jogador ${idx + 1}`;

      const ball = document.createElement("div");
      ball.className = "pedra-ball";

      if (state.pedrasRevealed) {
        ball.classList.add("revealed");
        if (num === maxVal) ball.classList.add("winner");
        ball.textContent = num;
      } else {
        ball.textContent = "?";
      }

      item.appendChild(label);
      item.appendChild(ball);
      el.pedraSlots.appendChild(item);
    });

    el.btnRevealPedras.disabled = state.pedrasRevealed;
  }

  function drawPedraMaior() {
    if (state.pedrasRevealed) {
      state.pedraMaior = [];
      state.pedrasRevealed = false;
    }

    let num;
    do {
      num = Math.floor(Math.random() * TOTAL_BALLS) + 1;
    } while (state.pedraMaior.includes(num) && state.pedraMaior.length < TOTAL_BALLS);

    state.pedraMaior.push(num);
    saveState();
    renderPedraSlots();
  }

  el.btnSpin.addEventListener("click", spinGlobe);
  el.btnDraw.addEventListener("click", drawBall);

  el.btnReset.addEventListener("click", () => {
    if (state.drawn.length === 0) {
      initBingo(true);
    } else {
      el.modalReset.classList.remove("hidden");
    }
  });
  el.btnCloseReset.addEventListener("click", () => el.modalReset.classList.add("hidden"));
  el.btnCancelReset.addEventListener("click", () => el.modalReset.classList.add("hidden"));
  el.btnConfirmReset.addEventListener("click", () => {
    el.modalReset.classList.add("hidden");
    initBingo(true);
  });

  el.btnPedraMaior.addEventListener("click", () => el.modal.classList.remove("hidden"));
  el.btnCloseModal.addEventListener("click", () => el.modal.classList.add("hidden"));
  el.btnDrawPedra.addEventListener("click", drawPedraMaior);
  el.btnRevealPedras.addEventListener("click", () => {
    state.pedrasRevealed = true;
    saveState();
    renderPedraSlots();
  });
  el.btnResetPedra.addEventListener("click", () => {
    state.pedraMaior = [];
    state.pedrasRevealed = false;
    saveState();
    renderPedraSlots();
  });

  initBingo(false);
  animateCage();
})();