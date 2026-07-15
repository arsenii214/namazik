// Настройка символов. weight - базовый шанс выпадения.
const symbolsData = [
    { id: '10', html: '<img src="IMG_042910.PNG">', value: 0.2, weight: 40 },
    { id: 'J', html: '<img src="IMG_0263J.PNG">', value: 0.5, weight: 20 },
    { id: 'Q', html: '<img src="IMG_0261Q.PNG">', value: 0.75, weight: 18 },
    { id: 'K', html: '<img src="IMG_0262K.PNG">', value: 1.0, weight: 16 },
    { id: 'A', html: '<img src="IMG_0265.PNG">', value: 1.5, weight: 14 },
    { id: 'cat', html: '<img src="IMG_0268.PNG">', value: 3.0, weight: 12 },
    { id: 'rat', html: '<img src="IMG_0267.PNG">', value: 5.0, weight: 8 },
    { id: 'wild', html: '<img src="IMG_0264.PNG">', value: 10.0, weight: 4 },
    { id: 'scatter', html: '<img scr="IMG_0430.PNG">', value: 15.0, weight: 2}

];

const PAYLINES = [
    [1, 1, 1, 1, 1], [0, 0, 0, 0, 0], [2, 2, 2, 2, 2],
    [0, 1, 2, 1, 0], [2, 1, 0, 1, 2], [1, 0, 0, 0, 1],
    [1, 2, 2, 2, 1], [0, 0, 1, 2, 2], [2, 2, 1, 0, 0], [1, 0, 1, 2, 1]
];

let state = {
    balances: { demo: 1000, real: 0 },
    mode: 'demo',
    bet: 10,
    isSpinning: false,
    forceBonus: false,
    isAuto: false,
    isTurbo: false,
    freeSpins: 0,
    isBonusGame: false
};

const reels = document.querySelectorAll('.icons');
const svg = document.getElementById('lines-svg');
let autoSpinTimeout;

function init() {
    reels.forEach(reel => {
        reel.innerHTML = '';
        for (let i = 0; i < 3; i++) reel.appendChild(createIcon(false));
    });
    updateUI();
}

function getRandomSymbol(canScatter) {
    if (canScatter && Math.random() < 0.035 && !state.isBonusGame) return symbolsData.find(s => s.id === 'scatter');

    const regularSymbols = symbolsData.filter(s => s.id !== 'scatter');
    
    // Подсчет весов с учетом бонусной игры (увеличиваем шанс Wild)
    let totalWeight = 0;
    const currentWeights = regularSymbols.map(sym => {
        let w = sym.weight;
        if (state.isBonusGame && sym.id === 'wild') w += 40; // Массивный буст выпадения Wild в бонуске
        totalWeight += w;
        return { ...sym, currentWeight: w };
    });

    let randomNum = Math.random() * totalWeight;
    for (let sym of currentWeights) {
        if (randomNum < sym.currentWeight) return symbolsData.find(s => s.id === sym.id);
        randomNum -= sym.currentWeight;
    }
    return symbolsData[0];
}

function createIcon(canScatter = true, forceId = null) {
    const div = document.createElement('div');
    div.className = 'icon';
    let sym = forceId ? symbolsData.find(s => s.id === forceId) : getRandomSymbol(canScatter);
    div.innerHTML = sym.html;
    div.dataset.id = sym.id;
    return div;
}

async function spin() {
    if (state.isSpinning) return;
    
    // Если это не фриспины, проверяем и снимаем баланс
    if (state.freeSpins === 0) {
        if (state.balances[state.mode] < state.bet) {
            stopAuto();
            if (state.mode === 'demo') { state.balances.demo = 1000; alert("Демо-баланс пополнен!"); }
            else return alert("Недостаточно средств!");
        }
        state.balances[state.mode] -= state.bet;
    } else {
        // Если фриспины идут, уменьшаем счетчик
        state.freeSpins--;
        if (state.freeSpins === 0) {
            state.isBonusGame = false; // Бонуска закончилась
        }
    }

    state.isSpinning = true;
    svg.innerHTML = '';
    document.getElementById('win-val').innerText = "0.00";
    disableButtons(true);
    updateUI();

    let scattersFound = 0;
    const promises = [];

    reels.forEach((reel, i) => {
        const container = reel.parentElement;
        const iconCount = state.isTurbo ? 30 : 60 + (i * 15); 

        reel.style.transition = 'none';
        reel.style.transform = `translateY(-${(iconCount - 3) * 120}px)`;
        reel.innerHTML = '';

        let hasScatterThisReel = false;
        for (let j = 0; j < iconCount; j++) {
            let isFinal = j >= iconCount - 3;
            let icon;
            if (isFinal && state.forceBonus && i < 3 && j === iconCount - 2) {
                icon = createIcon(false, 'scatter');
            } else {
                icon = createIcon(isFinal && !hasScatterThisReel);
            }
            if (isFinal && icon.dataset.id === 'scatter') hasScatterThisReel = true;
            reel.appendChild(icon);
        }

        let duration = state.isTurbo ? 0.3 + (i * 0.1) : 0.8 + (i * 0.2);
        
        // Тизер при ожидании 3-го скаттера
        if (!state.isTurbo && scattersFound >= 2 && i >= 2 && !state.isBonusGame) {
            duration += 1.5;
            container.classList.add('reel-teaser');
        }

        const p = new Promise(resolve => {
            setTimeout(() => {
                reel.style.transition = `transform ${duration}s cubic-bezier(0.1, 0.05, 0.1, 1.05)`;
                reel.style.transform = 'translateY(0)';
                
                setTimeout(() => {
                    container.classList.remove('reel-teaser');
                    if (hasScatterThisReel) scattersFound++;
                    resolve();
                }, duration * 1000);
            }, state.isTurbo ? 0 : i * 50);
        });
        promises.push(p);
    });

    await Promise.all(promises);
    state.forceBonus = false;
    checkResults();
}

function checkResults() {
    const grid = [];
    reels.forEach(reel => {
        const icons = Array.from(reel.children).slice(-3);
        grid.push(icons.map(icon => icon.dataset.id));
    });

    let win = 0;

    // ПРАВИЛЬНАЯ ЛОГИКА WILD-СИМВОЛА
    PAYLINES.forEach(line => {
        let matches = 0;
        let target = null;
        let isWildLine = false;

        for (let i = 0; i < 5; i++) {
            let current = grid[i][line[i]];
            if (current === 'scatter') break; // Скаттеры не играют по линиям

            if (target === null) {
                // Ищем первый символ, который не Wild
                if (current !== 'wild') {
                    target = current;
                    matches++;
                } else {
                    matches++; // Wild на первом барабане засчитывается
                }
            } else {
                // Продолжаем линию, если символ совпадает с таргетом ИЛИ это Wild
                if (current === target || current === 'wild') {
                    matches++;
                } else {
                    break;
                }
            }
        }

        // Если вся линия состояла только из Wild-ов
        if (target === null && matches > 0) {
            target = 'wild';
            isWildLine = true;
        }

        if (matches >= 3 && target) {
            const symConfig = symbolsData.find(s => s.id === target);
            let countMultiplier = matches === 3 ? 1 : (matches === 4 ? 3 : 10);
            win += state.bet * symConfig.value * countMultiplier;
            drawWinLine(line);
        }
    });

    state.balances[state.mode] += win;
    document.getElementById('win-val').innerText = win.toFixed(2);

    // Логика триггера Бонусной Игры
    if (grid.flat().filter(id => id === 'scatter').length >= 3 && !state.isBonusGame) {
        state.freeSpins = 10;
        state.isBonusGame = true;
        stopAuto();
        
        document.getElementById('bonus-title').innerText = "🦇 БОНУСНАЯ ИГРА! 🦇";
        document.getElementById('bonus-desc').innerText = "Вы получили 10 Фриспинов!\nШанс выпадения WILD (Сыр) значительно увеличен!";
        document.getElementById('bonus-modal').classList.remove('hidden');
        
        state.isSpinning = false;
        updateUI();
        return; // Останавливаем выполнение, ждем нажатия кнопки в модалке
    }

    state.isSpinning = false;
    disableButtons(false);
    updateUI();

    // Продолжаем автоспины или фриспины
    if ((state.isAuto || state.freeSpins > 0) && state.balances[state.mode] >= (state.freeSpins > 0 ? 0 : state.bet)) {
        autoSpinTimeout = setTimeout(() => {
            spin();
        }, state.isTurbo ? 300 : 1000);
    } else if (state.balances[state.mode] < state.bet && state.freeSpins === 0) {
        stopAuto();
    }
}

function drawWinLine(line) {
    const coords = line.map((row, col) => `${col * 130 + 60} ${row * 120 + 60}`);
    const path = document.createElementNS("http://www.w3.org/2000/svg", "path");
    path.setAttribute("d", `M ${coords.join(' L ')}`);
    path.classList.add('line-path');
    svg.appendChild(path);
    setTimeout(() => path.classList.add('active'), 10);
}

function disableButtons(disabled) {
    // Не блокируем кнопки, если идут фриспины, чтобы они просто были неактивны, но не мигали
    let shouldDisable = disabled || state.freeSpins > 0;
    document.getElementById('btn-spin').disabled = shouldDisable;
    document.getElementById('btn-buy').disabled = shouldDisable;
    document.getElementById('btn-bet-up').disabled = shouldDisable;
    document.getElementById('btn-bet-down').disabled = shouldDisable;
}

function stopAuto() {
    state.isAuto = false;
    document.getElementById('btn-auto').classList.remove('active');
    clearTimeout(autoSpinTimeout);
}

function updateUI() {
    document.getElementById('balance-val').innerText = state.balances[state.mode].toFixed(2);
    document.getElementById('bet-val').innerText = state.bet;
    document.getElementById('buy-cost').innerText = state.bet * 100;
    
    const fsDisplay = document.getElementById('fs-display');
    if (state.freeSpins > 0 || state.isBonusGame) {
        fsDisplay.classList.remove('hidden');
        document.getElementById('fs-val').innerText = state.freeSpins;
        document.getElementById('slot-machine').classList.add('bonus-active');
    } else {
        fsDisplay.classList.add('hidden');
        document.getElementById('slot-machine').classList.remove('bonus-active');
    }
}

document.getElementById('btn-spin').onclick = spin;

document.getElementById('btn-auto').onclick = () => {
    if (state.freeSpins > 0) return; // Нельзя включить авто во время фриспинов
    state.isAuto = !state.isAuto;
    document.getElementById('btn-auto').classList.toggle('active');
    if (state.isAuto && !state.isSpinning) spin();
};

document.getElementById('btn-turbo').onclick = () => {
    state.isTurbo = !state.isTurbo;
    document.getElementById('btn-turbo').classList.toggle('active');
};

document.getElementById('btn-buy').onclick = () => {
    if (state.freeSpins > 0) return;
    if (state.balances[state.mode] >= state.bet * 100) {
        state.balances[state.mode] -= state.bet * 100;
        state.forceBonus = true;
        spin();
    } else alert("Мало денег!");
};

document.getElementById('btn-bet-up').onclick = () => { if(state.bet < 1000 && state.freeSpins === 0) state.bet += 10; updateUI(); };
document.getElementById('btn-bet-down').onclick = () => { if(state.bet > 10 && state.freeSpins === 0) state.bet -= 10; updateUI(); };

document.getElementById('btn-demo').onclick = () => { if (state.freeSpins > 0) return; state.mode = 'demo'; updateUI(); document.getElementById('btn-demo').classList.add('active'); document.getElementById('btn-real').classList.remove('active'); };
document.getElementById('btn-real').onclick = () => { if (state.freeSpins > 0) return; state.mode = 'real'; updateUI(); document.getElementById('btn-real').classList.add('active'); document.getElementById('btn-demo').classList.remove('active'); };

// Кнопка в модалке начинает бонусную игру
document.getElementById('close-bonus').onclick = () => {
    document.getElementById('bonus-modal').classList.add('hidden');
    if (state.freeSpins > 0) {
        spin(); // Запускаем первый фриспин
    }
};

init();