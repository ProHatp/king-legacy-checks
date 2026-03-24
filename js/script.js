function renderItems(data, storageKey){

  const grid = document.getElementById("items");

  const saved = JSON.parse(localStorage.getItem(storageKey) || "[]");

  grid.innerHTML = "";

  let total = data.length;
  let collected = 0;

  data.forEach(item => {

    const card = document.createElement("div");
    card.className = "card";

    if(saved.includes(item.name)){
      card.classList.add("checked");
      collected++;
    }

    card.innerHTML = `
      <img src="${item.img}" alt="${item.name}">
      <span class="item-name">${item.name}</span>
    `;

    card.onclick = () => {

      let cur = JSON.parse(localStorage.getItem(storageKey) || "[]");

      if(cur.includes(item.name)){
        cur = cur.filter(x => x !== item.name);
        card.classList.remove("checked");
      }else{
        cur.push(item.name);
        card.classList.add("checked");
      }

      localStorage.setItem(storageKey, JSON.stringify(cur));

      updateCounter(data, storageKey);

    };

    grid.appendChild(card);

  });

  updateCounter(data, storageKey);
}

function updateCounter(data, storageKey){

  const saved = JSON.parse(localStorage.getItem(storageKey) || "[]");

  const total = data.length;
  const collected = saved.length;

  const counter = document.getElementById("counter");

  counter.innerHTML = `
    <strong>Itens coletados:</strong> ${collected}/${total}
  `;
}