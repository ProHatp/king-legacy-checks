const QUEST_COOLDOWN = 20 * 60 * 60 * 1000;

let QUESTS_DATA = [];
let QUESTS_STORAGE_KEY = "";
let notifiedQuests = new Set();

function renderQuestsInsana(data, storageKey) {
  QUESTS_DATA = Array.isArray(data) ? data : [];
  QUESTS_STORAGE_KEY = storageKey;

  bindQuestEvents();
  requestNotificationPermissionSilently();
  updateQuestUI();
  setInterval(updateQuestUI, 1000);
}

function bindQuestEvents() {
  const seaFilter = document.getElementById("seaFilter");
  const searchQuest = document.getElementById("searchQuest");
  const btnResetAll = document.getElementById("btnResetAll");
  const btnEnableNotify = document.getElementById("btnEnableNotify");

  if (seaFilter) seaFilter.onchange = updateQuestUI;
  if (searchQuest) searchQuest.oninput = updateQuestUI;

  if (btnResetAll) {
    btnResetAll.onclick = () => {
      if (confirm("Tem certeza que deseja resetar todas as quests?")) {
        localStorage.removeItem(QUESTS_STORAGE_KEY);
        notifiedQuests.clear();
        updateQuestUI();
      }
    };
  }

  if (btnEnableNotify) {
    btnEnableNotify.onclick = async () => {
      try {
        const permission = await Notification.requestPermission();
        if (permission === "granted") {
          alert("Notificações ativadas com sucesso.");
        } else {
          alert("As notificações não foram permitidas.");
        }
      } catch (e) {
        console.error(e);
      }
    };
  }
}

function getSavedQuestData() {
  try {
    return JSON.parse(localStorage.getItem(QUESTS_STORAGE_KEY) || "{}");
  } catch (e) {
    console.error("Erro ao ler quests salvas:", e);
    return {};
  }
}

function saveQuestData(data) {
  localStorage.setItem(QUESTS_STORAGE_KEY, JSON.stringify(data));
}

function markQuestDone(questName) {
  const saved = getSavedQuestData();
  saved[questName] = Date.now();
  saveQuestData(saved);
  notifiedQuests.delete(questName);
  updateQuestUI();
}

function clearQuest(questName) {
  const saved = getSavedQuestData();
  delete saved[questName];
  saveQuestData(saved);
  notifiedQuests.delete(questName);
  updateQuestUI();
}

function parseExp(exp) {
  if (exp === null || exp === undefined) return 0;
  return Number(String(exp).replace(/\./g, "").replace(/,/g, "").trim()) || 0;
}

function formatNumber(num) {
  return Number(num || 0).toLocaleString("pt-BR");
}

function ensureExtraHeroCards() {
  const heroRight = document.querySelector(".quest-hero-right");
  if (!heroRight) return;

  if (!document.getElementById("heroExpEarned")) {
    const earnedCard = document.createElement("div");
    earnedCard.className = "hero-stat-card";
    earnedCard.innerHTML = `
      <span class="hero-stat-label">EXP Ganha</span>
      <strong id="heroExpEarned">0</strong>
    `;
    heroRight.appendChild(earnedCard);
  }

  if (!document.getElementById("heroExpReady")) {
    const readyExpCard = document.createElement("div");
    readyExpCard.className = "hero-stat-card";
    readyExpCard.innerHTML = `
      <span class="hero-stat-label">EXP Disponível</span>
      <strong id="heroExpReady">0</strong>
    `;
    heroRight.appendChild(readyExpCard);
  }

  if (!document.getElementById("heroExpTotal")) {
    const totalExpCard = document.createElement("div");
    totalExpCard.className = "hero-stat-card";
    totalExpCard.innerHTML = `
      <span class="hero-stat-label">EXP Total</span>
      <strong id="heroExpTotal">0</strong>
    `;
    heroRight.appendChild(totalExpCard);
  }
}

function updateQuestUI() {
  ensureExtraHeroCards();

  const container = document.getElementById("questsContainer");
  const seaStats = document.getElementById("seaStats");
  const seaFilter = document.getElementById("seaFilter")?.value || "ALL";
  const search = (document.getElementById("searchQuest")?.value || "").trim().toLowerCase();

  if (!container) return;

  const saved = getSavedQuestData();
  const now = Date.now();

  let readyCount = 0;
  let cooldownCount = 0;
  const totalCount = QUESTS_DATA.length;

  let totalExpAll = 0;
  let totalExpReady = 0;
  let totalExpEarned = 0;

  const grouped = {};

  QUESTS_DATA.forEach((quest) => {
    const expValue = parseExp(quest.exp);
    const status = getQuestStatus(quest, saved, now);

    totalExpAll += expValue;

    if (status.ready) {
      readyCount++;
      totalExpReady += expValue;
    } else {
      cooldownCount++;
    }

    if (saved[quest.name]) {
      totalExpEarned += expValue;
    }

    if (!grouped[quest.sea]) grouped[quest.sea] = [];
    grouped[quest.sea].push({
      ...quest,
      expValue,
      status
    });
  });

  updateTopStats(
    readyCount,
    cooldownCount,
    totalCount,
    totalExpEarned,
    totalExpReady,
    totalExpAll
  );

  updateProgress(readyCount, totalCount);
  updateLastUpdate();
  updateSeaStats(grouped, seaStats);

  const seaOrder = ["SEA 3", "SEA 2", "SEA 1"];
  container.innerHTML = "";

  let renderedAnything = false;

  seaOrder.forEach((sea) => {
    if (!grouped[sea]) return;
    if (seaFilter !== "ALL" && seaFilter !== sea) return;

    const quests = grouped[sea]
      .filter((item) => {
        const hay = `${item.name} ${item.desc} ${item.sea}`.toLowerCase();
        return hay.includes(search);
      })
      .sort((a, b) => {
        if (a.status.ready !== b.status.ready) {
          return a.status.ready ? -1 : 1;
        }

        if (a.status.ready && b.status.ready) {
          return a.name.localeCompare(b.name);
        }

        return a.status.remainingMs - b.status.remainingMs;
      });

    if (!quests.length) return;

    renderedAnything = true;

    const seaReady = quests.filter((q) => q.status.ready).length;
    const seaTotal = quests.length;
    const seaExpTotal = quests.reduce((sum, q) => sum + q.expValue, 0);
    const seaExpReady = quests
      .filter((q) => q.status.ready)
      .reduce((sum, q) => sum + q.expValue, 0);

    const seaBlock = document.createElement("div");
    seaBlock.className = "sea-block";

    seaBlock.innerHTML = `
      <div class="sea-header">
        <div class="sea-title">
          <h2>${sea}</h2>
          <span class="sea-pill">${seaReady}/${seaTotal} disponíveis</span>
        </div>
        <div class="sea-subinfo">
          EXP disponível: <strong>${formatNumber(seaExpReady)}</strong> ·
          EXP total: <strong>${formatNumber(seaExpTotal)}</strong>
        </div>
      </div>
      <div class="quest-grid"></div>
    `;

    const grid = seaBlock.querySelector(".quest-grid");

    quests.forEach((quest) => {
      grid.appendChild(createQuestCard(quest));
      maybeNotifyQuestReady(quest);
    });

    container.appendChild(seaBlock);
  });

  if (!renderedAnything) {
    container.innerHTML = `<div class="quest-empty">Nenhuma quest encontrada com esse filtro.</div>`;
  }
}

function getQuestStatus(quest, saved, now) {
  const lastDone = saved[quest.name];

  if (!lastDone) {
    return {
      ready: true,
      remainingMs: 0,
      nextAt: null,
      lastDone: null
    };
  }

  const nextAt = lastDone + QUEST_COOLDOWN;
  const remainingMs = Math.max(0, nextAt - now);

  return {
    ready: remainingMs <= 0,
    remainingMs,
    nextAt,
    lastDone
  };
}

function createQuestCard(quest) {
  const card = document.createElement("div");
  card.className = `quest-card ${quest.status.ready ? "ready" : "cooldown"}`;

  const statusBadgeClass = quest.status.ready ? "badge-ready" : "badge-cooldown";
  const statusBadgeText = quest.status.ready ? "DISPONÍVEL" : "COOLDOWN";

  const timerText = quest.status.ready
    ? "✔ Pode fazer agora"
    : `⏳ ${formatRemaining(quest.status.remainingMs)}`;

  const nextText = quest.status.ready
    ? "Disponível agora"
    : formatDateTime(quest.status.nextAt);

  const lastDoneText = quest.status.lastDone
    ? formatDateTime(quest.status.lastDone)
    : "Ainda não marcada";

  card.innerHTML = `
    <div class="quest-card-top">
      <div class="quest-icon">${quest.icon || "📜"}</div>
      <div class="quest-status-badge ${statusBadgeClass}">${statusBadgeText}</div>
    </div>

    <div class="quest-body">
      <div class="quest-name">${quest.name}</div>
      <div class="quest-desc">${quest.desc}</div>

      <div class="quest-exp">+${formatNumber(quest.expValue)} EXP</div>

      <div class="quest-meta">
        <div class="quest-meta-item">
          <span class="quest-meta-label">Status</span>
          <span class="quest-meta-value">${timerText}</span>
        </div>

        <div class="quest-meta-item">
          <span class="quest-meta-label">Última vez feita</span>
          <span class="quest-meta-value">${lastDoneText}</span>
        </div>

        <div class="quest-meta-item">
          <span class="quest-meta-label">Próxima liberação</span>
          <span class="quest-meta-value">${nextText}</span>
        </div>

        <div class="quest-meta-item">
          <span class="quest-meta-label">EXP da missão</span>
          <span class="quest-meta-value">${formatNumber(quest.expValue)} EXP</span>
        </div>
      </div>

      <div class="quest-actions">
        <button class="quest-action-btn quest-do-btn">Marcar como feita</button>
        <button class="quest-action-btn quest-clear-btn">Resetar esta quest</button>
      </div>
    </div>
  `;

  const doBtn = card.querySelector(".quest-do-btn");
  const clearBtn = card.querySelector(".quest-clear-btn");

  doBtn.onclick = (e) => {
    e.stopPropagation();
    markQuestDone(quest.name);
  };

  clearBtn.onclick = (e) => {
    e.stopPropagation();
    if (confirm(`Resetar a quest "${quest.name}"?`)) {
      clearQuest(quest.name);
    }
  };

  card.onclick = () => {
    markQuestDone(quest.name);
  };

  return card;
}

function updateTopStats(ready, cooldown, total, expEarned, expReady, expTotal) {
  const readyEl = document.getElementById("heroReadyCount");
  const cooldownEl = document.getElementById("heroCooldownCount");
  const totalEl = document.getElementById("heroTotalCount");

  const expEarnedEl = document.getElementById("heroExpEarned");
  const expReadyEl = document.getElementById("heroExpReady");
  const expTotalEl = document.getElementById("heroExpTotal");

  if (readyEl) readyEl.textContent = ready;
  if (cooldownEl) cooldownEl.textContent = cooldown;
  if (totalEl) totalEl.textContent = total;

  if (expEarnedEl) expEarnedEl.textContent = formatNumber(expEarned);
  if (expReadyEl) expReadyEl.textContent = formatNumber(expReady);
  if (expTotalEl) expTotalEl.textContent = formatNumber(expTotal);
}

function updateProgress(ready, total) {
  const progressFill = document.getElementById("progressFill");
  const progressText = document.getElementById("progressText");

  const percent = total ? (ready / total) * 100 : 0;

  if (progressFill) progressFill.style.width = `${percent}%`;
  if (progressText) progressText.textContent = `${ready}/${total} disponíveis`;
}

function updateLastUpdate() {
  const lastUpdateText = document.getElementById("lastUpdateText");
  if (lastUpdateText) {
    lastUpdateText.textContent = new Date().toLocaleTimeString("pt-BR");
  }
}

function updateSeaStats(grouped, seaStatsContainer) {
  if (!seaStatsContainer) return;

  const seaOrder = ["SEA 1", "SEA 2", "SEA 3"];
  seaStatsContainer.innerHTML = "";

  seaOrder.forEach((sea) => {
    const items = grouped[sea] || [];
    const total = items.length;
    const ready = items.filter((x) => x.status.ready).length;
    const cooldown = total - ready;
    const expTotal = items.reduce((sum, x) => sum + (x.expValue || 0), 0);
    const expReady = items
      .filter((x) => x.status.ready)
      .reduce((sum, x) => sum + (x.expValue || 0), 0);

    const card = document.createElement("div");
    card.className = "sea-stat-card";
    card.innerHTML = `
      <h3>${sea}</h3>
      <p><strong>Disponíveis:</strong> ${ready}</p>
      <p><strong>Em cooldown:</strong> ${cooldown}</p>
      <p><strong>Total:</strong> ${total}</p>
      <p><strong>EXP disponível:</strong> ${formatNumber(expReady)}</p>
      <p><strong>EXP total:</strong> ${formatNumber(expTotal)}</p>
    `;
    seaStatsContainer.appendChild(card);
  });
}

function formatRemaining(ms) {
  const totalSeconds = Math.max(0, Math.floor(ms / 1000));
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;

  return `${pad(hours)}h ${pad(minutes)}m ${pad(seconds)}s`;
}

function formatDateTime(timestamp) {
  if (!timestamp) return "--";
  return new Date(timestamp).toLocaleString("pt-BR");
}

function pad(n) {
  return String(n).padStart(2, "0");
}

function maybeNotifyQuestReady(quest) {
  if (!quest.status.lastDone) return;
  if (!quest.status.ready) return;
  if (notifiedQuests.has(quest.name)) return;

  notifiedQuests.add(quest.name);
  fireQuestNotification(quest.name);
}

function fireQuestNotification(questName) {
  try {
    if ("Notification" in window && Notification.permission === "granted") {
      new Notification("Quest liberada!", {
        body: `${questName} já pode ser feita novamente.`
      });
    }
  } catch (e) {
    console.error(e);
  }

  playQuestReadySound();
}

function requestNotificationPermissionSilently() {
  try {
    if ("Notification" in window && Notification.permission === "default") {
      Notification.requestPermission().catch(() => {});
    }
  } catch (e) {
    console.error(e);
  }
}

function playQuestReadySound() {
  try {
    // const audio = new Audio("https://actions.google.com/sounds/v1/cartoon/clang_and_wobble.ogg");
    // audio.volume = 0.01;
    // audio.play().catch(() => {});
  } catch (e) {
    console.error(e);
  }
}