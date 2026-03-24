const QUEST_COOLDOWN = 20 * 60 * 60 * 1000;

let QUESTS_DATA = [];
let QUESTS_STORAGE_KEY = "";
let notifiedQuests = new Set();

function renderQuestsInsana(data, storageKey){
  QUESTS_DATA = data;
  QUESTS_STORAGE_KEY = storageKey;

  bindQuestEvents();
  requestNotificationPermissionSilently();
  updateQuestUI();
  setInterval(updateQuestUI, 1000);
}

function bindQuestEvents(){
  const seaFilter = document.getElementById("seaFilter");
  const searchQuest = document.getElementById("searchQuest");
  const btnResetAll = document.getElementById("btnResetAll");
  const btnEnableNotify = document.getElementById("btnEnableNotify");

  if(seaFilter) seaFilter.onchange = updateQuestUI;
  if(searchQuest) searchQuest.oninput = updateQuestUI;

  if(btnResetAll){
    btnResetAll.onclick = () => {
      if(confirm("Tem certeza que deseja resetar todas as quests?")){
        localStorage.removeItem(QUESTS_STORAGE_KEY);
        notifiedQuests.clear();
        updateQuestUI();
      }
    };
  }

  if(btnEnableNotify){
    btnEnableNotify.onclick = async () => {
      try{
        const permission = await Notification.requestPermission();
        if(permission === "granted"){
          alert("Notificações ativadas com sucesso.");
        }else{
          alert("As notificações não foram permitidas.");
        }
      }catch(e){
        console.error(e);
      }
    };
  }
}

function getSavedQuestData(){
  return JSON.parse(localStorage.getItem(QUESTS_STORAGE_KEY) || "{}");
}

function saveQuestData(data){
  localStorage.setItem(QUESTS_STORAGE_KEY, JSON.stringify(data));
}

function markQuestDone(questName){
  const saved = getSavedQuestData();
  saved[questName] = Date.now();
  saveQuestData(saved);
  notifiedQuests.delete(questName);
  updateQuestUI();
}

function clearQuest(questName){
  const saved = getSavedQuestData();
  delete saved[questName];
  saveQuestData(saved);
  notifiedQuests.delete(questName);
  updateQuestUI();
}

function updateQuestUI(){
  const container = document.getElementById("questsContainer");
  const seaStats = document.getElementById("seaStats");
  const seaFilter = document.getElementById("seaFilter")?.value || "ALL";
  const search = (document.getElementById("searchQuest")?.value || "").trim().toLowerCase();

  const saved = getSavedQuestData();
  const now = Date.now();

  let readyCount = 0;
  let cooldownCount = 0;
  let totalCount = QUESTS_DATA.length;

  const grouped = {};

  QUESTS_DATA.forEach(quest => {
    const status = getQuestStatus(quest, saved, now);

    if(status.ready) readyCount++;
    else cooldownCount++;

    if(!grouped[quest.sea]) grouped[quest.sea] = [];
    grouped[quest.sea].push({
      ...quest,
      status
    });
  });

  updateTopStats(readyCount, cooldownCount, totalCount);
  updateProgress(readyCount, totalCount);
  updateLastUpdate();
  updateSeaStats(grouped, seaStats);

  const seaOrder = ["SEA 3", "SEA 2", "SEA 1"];
  container.innerHTML = "";

  let renderedAnything = false;

  seaOrder.forEach(sea => {
    if(!grouped[sea]) return;
    if(seaFilter !== "ALL" && seaFilter !== sea) return;

    let quests = grouped[sea].filter(item => {
      const hay = `${item.name} ${item.desc} ${item.sea}`.toLowerCase();
      return hay.includes(search);
    });

    if(!quests.length) return;

    renderedAnything = true;

    quests.sort((a, b) => {
      if(a.status.ready !== b.status.ready){
        return a.status.ready ? -1 : 1;
      }

      if(a.status.ready && b.status.ready){
        return a.name.localeCompare(b.name);
      }

      return a.status.remainingMs - b.status.remainingMs;
    });

    const seaReady = quests.filter(q => q.status.ready).length;
    const seaTotal = quests.length;

    const seaBlock = document.createElement("div");
    seaBlock.className = "sea-block";

    seaBlock.innerHTML = `
      <div class="sea-header">
        <div class="sea-title">
          <h2>${sea}</h2>
          <span class="sea-pill">${seaReady}/${seaTotal} disponíveis</span>
        </div>
        <div class="sea-subinfo">Quests prontas aparecem no topo automaticamente</div>
      </div>
      <div class="quest-grid"></div>
    `;

    const grid = seaBlock.querySelector(".quest-grid");

    quests.forEach(quest => {
      grid.appendChild(createQuestCard(quest));
      maybeNotifyQuestReady(quest);
    });

    container.appendChild(seaBlock);
  });

  if(!renderedAnything){
    container.innerHTML = `<div class="quest-empty">Nenhuma quest encontrada com esse filtro.</div>`;
  }
}

function getQuestStatus(quest, saved, now){
  const lastDone = saved[quest.name];

  if(!lastDone){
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

function createQuestCard(quest){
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
    if(confirm(`Resetar a quest "${quest.name}"?`)){
      clearQuest(quest.name);
    }
  };

  card.onclick = () => {
    markQuestDone(quest.name);
  };

  return card;
}

function updateTopStats(ready, cooldown, total){
  const readyEl = document.getElementById("heroReadyCount");
  const cooldownEl = document.getElementById("heroCooldownCount");
  const totalEl = document.getElementById("heroTotalCount");

  if(readyEl) readyEl.textContent = ready;
  if(cooldownEl) cooldownEl.textContent = cooldown;
  if(totalEl) totalEl.textContent = total;
}

function updateProgress(ready, total){
  const progressFill = document.getElementById("progressFill");
  const progressText = document.getElementById("progressText");

  const percent = total ? (ready / total) * 100 : 0;

  if(progressFill) progressFill.style.width = `${percent}%`;
  if(progressText) progressText.textContent = `${ready}/${total} disponíveis`;
}

function updateLastUpdate(){
  const lastUpdateText = document.getElementById("lastUpdateText");
  if(lastUpdateText){
    lastUpdateText.textContent = new Date().toLocaleTimeString("pt-BR");
  }
}

function updateSeaStats(grouped, seaStatsContainer){
  if(!seaStatsContainer) return;

  const seaOrder = ["SEA 1", "SEA 2", "SEA 3"];
  seaStatsContainer.innerHTML = "";

  seaOrder.forEach(sea => {
    const items = grouped[sea] || [];
    const total = items.length;
    const ready = items.filter(x => x.status.ready).length;
    const cooldown = total - ready;

    const card = document.createElement("div");
    card.className = "sea-stat-card";
    card.innerHTML = `
      <h3>${sea}</h3>
      <p><strong>Disponíveis:</strong> ${ready}</p>
      <p><strong>Em cooldown:</strong> ${cooldown}</p>
      <p><strong>Total:</strong> ${total}</p>
    `;
    seaStatsContainer.appendChild(card);
  });
}

function formatRemaining(ms){
  const totalSeconds = Math.max(0, Math.floor(ms / 1000));
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;

  return `${pad(hours)}h ${pad(minutes)}m ${pad(seconds)}s`;
}

function formatDateTime(timestamp){
  if(!timestamp) return "--";
  return new Date(timestamp).toLocaleString("pt-BR");
}

function pad(n){
  return String(n).padStart(2, "0");
}

function maybeNotifyQuestReady(quest){
  if(!quest.status.lastDone) return;
  if(!quest.status.ready) return;
  if(notifiedQuests.has(quest.name)) return;

  notifiedQuests.add(quest.name);
  fireQuestNotification(quest.name);
}

function fireQuestNotification(questName){
  try{
    if("Notification" in window && Notification.permission === "granted"){
      new Notification("Quest liberada!", {
        body: `${questName} já pode ser feita novamente.`
      });
    }
  }catch(e){
    console.error(e);
  }

  playQuestReadySound();
}

function requestNotificationPermissionSilently(){
  try{
    if("Notification" in window && Notification.permission === "default"){
      Notification.requestPermission().catch(() => {});
    }
  }catch(e){
    console.error(e);
  }
}

function playQuestReadySound(){
  try{
    const audio = new Audio("https://actions.google.com/sounds/v1/cartoon/clang_and_wobble.ogg");
    audio.volume = 0.4;
    audio.play().catch(() => {});
  }catch(e){
    console.error(e);
  }
}