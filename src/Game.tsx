import React, { useEffect, useRef } from 'react';
import './Game.css';

const Game: React.FC = () => {
    const canvasRef = useRef<HTMLCanvasElement>(null);

    useEffect(() => {
        const state: any = {
            level: 1, xp: 0, xpToNext: 100,
            gold: 0, highScore: 0,
            maxHp: 100, maxMp: 50,
            hp: 100, mp: 50,
            attack: 10, defense: 5, jumpPower: 14,
            upgrades: { hp: 0, mp: 0, atk: 0, def: 0, jump: 0 }
        };
        try {
            const saved = localStorage.getItem('pixelClimbSave');
            if (saved) Object.assign(state, JSON.parse(saved));
        } catch(e) {}

        function saveState() {
            try { localStorage.setItem('pixelClimbSave', JSON.stringify(state)); } catch(e) {}
        }
        function showScreen(screenId: string) {
            document.querySelectorAll('.screen').forEach(s => s.classList.remove('active'));
            document.getElementById(screenId)?.classList.add('active');
            
            if (screenId === 'menuScreen') updateMenuUI();
            if (screenId === 'statsScreen') updateStatsUI();
            if (screenId === 'shopScreen') updateShopUI();
        }

        function updateMenuUI() {
            const elLevel = document.getElementById('menuLevel');
            const elGold = document.getElementById('menuGold');
            const elHighScore = document.getElementById('menuHighScore');
            if (elLevel) elLevel.textContent = state.level;
            if (elGold) elGold.textContent = state.gold;
            if (elHighScore) elHighScore.textContent = state.highScore;
        }

        function updateStatsUI() {
            const elHp = document.getElementById('statHp');
            const elMp = document.getElementById('statMp');
            const elAtk = document.getElementById('statAtk');
            const elDef = document.getElementById('statDef');
            const elJump = document.getElementById('statJump');
            if (elHp) elHp.textContent = state.maxHp;
            if (elMp) elMp.textContent = state.maxMp;
            if (elAtk) elAtk.textContent = state.attack;
            if (elDef) elDef.textContent = state.defense;
            if (elJump) elJump.textContent = state.jumpPower;
        }

        function updateShopUI() {
            const elShopGold = document.getElementById('shopGold');
            if (elShopGold) elShopGold.textContent = state.gold;
            
            const items = [
                { id: 'hp', name: '❤️ MAX HP +20', cost: 50 + state.upgrades.hp * 30, stat: 'maxHp', val: 20 },
                { id: 'mp', name: '💜 MAX MP +10', cost: 40 + state.upgrades.mp * 25, stat: 'maxMp', val: 10 },
                { id: 'atk', name: '⚔️ ATTACK +5', cost: 60 + state.upgrades.atk * 40, stat: 'attack', val: 5 },
                { id: 'def', name: '🛡️ DEFENSE +3', cost: 45 + state.upgrades.def * 30, stat: 'defense', val: 3 },
                { id: 'jump', name: '🦘 JUMP +2', cost: 70 + state.upgrades.jump * 45, stat: 'jumpPower', val: 2 },
            ];
            
            const html = items.map(item => `
                <div class="shop-item">
                    <div class="shop-item-info">
                        <h3>${item.name}</h3>
                        <span class="cost">${item.cost} 💎</span>
                    </div>
                    <button class="btn ${state.gold < item.cost ? 'disabled' : ''}" 
                        onclick="window.buyUpgrade('${item.id}', '${item.stat}', ${item.val}, ${item.cost})">BUY</button>
                </div>
            `).join('');
            const elShopItems = document.getElementById('shopItems');
            if (elShopItems) elShopItems.innerHTML = html;
        }

        (window as any).buyUpgrade = function(id: string, stat: string, val: number, cost: number) {
            if (state.gold >= cost) {
                state.gold -= cost;
                state[stat] += val;
                state.upgrades[id]++;
                saveState();
                updateShopUI();
            }
        };
        let canvas: HTMLCanvasElement | null = null;
        let ctx: CanvasRenderingContext2D | null = null;
        let animFrame: number;
        let isPaused = false, isGameOver = false;
        let player: any, platforms: any[], enemies: any[], coins: any[], projectiles: any[], particles: any[], buffs: any[];
        let floatingTexts: any[] = [];
        let cameraY = 0, maxHeight = 0, sessionGold = 0;
        let controls = { left: false, right: false, up: false, down: false, jump: false, fire: false };
        let shootCooldown = 0, invincibilityTimer = 0;
        let lastDir = { x: 1, y: 0 };
        let jumpBuffActive = false, jumpBuffTimer = 0;

        const MONSTERS: any = {
            SLIME: { color: '#22c55e', w: 32, h: 26, hp: 20, dmg: 5, xp: 15, type: 'bounce' },
            BAT: { color: '#a855f7', w: 30, h: 22, hp: 15, dmg: 8, xp: 20, type: 'fly' },
            SKULL: { color: '#e5e5e5', w: 28, h: 28, hp: 30, dmg: 12, xp: 30, type: 'chase' },
            GHOST: { color: '#c4b5fd', w: 30, h: 34, hp: 35, dmg: 10, xp: 40, type: 'phase' },
            DEMON: { color: '#ef4444', w: 38, h: 38, hp: 60, dmg: 15, xp: 60, type: 'shoot' }
        };

        function startGame() {
            if (animFrame) cancelAnimationFrame(animFrame); 
            showScreen('gameScreen');
            canvas = document.getElementById('gameCanvas') as HTMLCanvasElement;
            if (canvas) {
                ctx = canvas.getContext('2d');
                resizeCanvas();
                initGame();
                isPaused = false;
                isGameOver = false;
                animFrame = requestAnimationFrame(gameLoop);
            }
        }

        function resizeCanvas() {
            if (canvas) {
                canvas.width = window.innerWidth;
                canvas.height = window.innerHeight;
            }
        }

        function initGame() {
            state.hp = state.maxHp;
            state.mp = state.maxMp;
            sessionGold = 0;
            maxHeight = 0;
            cameraY = 0;
            jumpBuffActive = false;
            jumpBuffTimer = 0;
            document.getElementById('buffIndicator')?.classList.remove('show');

            if (!canvas) return;

            player = {
                x: canvas.width / 2 - 18,
                y: canvas.height - 120,
                vx: 0, vy: 0,
                w: 36, h: 44,
                grounded: false,
                facing: 1
            };

            platforms = [];
            enemies = [];
            coins = [];
            projectiles = [];
            particles = [];
            buffs = [];
            floatingTexts = [];

            platforms.push({ x: canvas.width / 2 - 80, y: canvas.height - 60, w: 160, h: 18, type: 'normal', moveDir: 1, crumbleTimer: 0 });
            
            generatePlatforms(canvas.height - 100, -500);
            updateHUD();
        }

        function generatePlatforms(fromY: number, toY: number) {
            let y = fromY;
            if (!canvas) return;
            while (y > toY) {
                y -= 55 + Math.random() * 45;
                
                const w = 70 + Math.random() * 70;
                const x = 10 + Math.random() * (canvas.width - w - 20);
                
                const typeRoll = Math.random();
                let type = 'normal';
                if (typeRoll > 0.85) type = 'crumbling';
                else if (typeRoll > 0.7) type = 'moving';
                
                platforms.push({ x, y, w, h: 18, type, moveDir: Math.random() > 0.5 ? 1 : -1, crumbleTimer: 0 });

                if (Math.random() < 0.45) {
                    coins.push({ x: x + w/2 - 10, y: y - 35, collected: false });
                }

                const height = -y;
                if (Math.random() < 0.25 + height / 8000) {
                    spawnEnemy(x + w/2, y - 50, height);
                }

                if (Math.random() < 0.08) {
                    buffs.push({ x: x + w/2 - 14, y: y - 40, type: 'jump', collected: false });
                }
            }
        }

        function spawnEnemy(x: number, y: number, height: number) {
            let key;
            if (height < 400) key = 'SLIME';
            else if (height < 900) key = Math.random() < 0.6 ? 'SLIME' : 'BAT';
            else if (height < 1800) key = ['SLIME', 'BAT', 'SKULL'][Math.floor(Math.random() * 3)];
            else if (height < 3000) key = ['BAT', 'SKULL', 'GHOST'][Math.floor(Math.random() * 3)];
            else key = ['SKULL', 'GHOST', 'DEMON'][Math.floor(Math.random() * 3)];

            const m = MONSTERS[key];
            enemies.push({
                x: x - m.w/2, y: y - m.h,
                w: m.w, h: m.h,
                vx: (Math.random() > 0.5 ? 1 : -1) * (1 + Math.random()),
                hp: m.hp + state.level * 2,
                maxHp: m.hp + state.level * 2,
                dmg: m.dmg,
                xp: m.xp,
                color: m.color,
                type: m.type,
                phaseTimer: 0,
                shootTimer: 80
            });
        }

        function gameLoop() {
            if (isPaused || isGameOver) return;
            update();
            draw();
            animFrame = requestAnimationFrame(gameLoop);
        }

        function update() {
            if (!canvas) return;
            const cvs = canvas;
            const speed = 5.5;

            if (controls.left) {
                player.vx = -speed;
                player.facing = -1;
                lastDir = { x: -1, y: 0 };
            } else if (controls.right) {
                player.vx = speed;
                player.facing = 1;
                lastDir = { x: 1, y: 0 };
            } else {
                player.vx *= 0.8;
            }

            if (controls.up) lastDir = { x: player.facing * 0.3, y: -1 };
            else if (controls.down) lastDir = { x: player.facing * 0.3, y: 1 };

            const jumpForce = jumpBuffActive ? state.jumpPower * 1.5 : state.jumpPower;
            if (controls.jump && player.grounded) {
                player.vy = -jumpForce;
                player.grounded = false;
                spawnParticles(player.x + player.w/2, player.y + player.h, '#888', 5);
            }

            player.vy += 0.5;
            player.x += player.vx;
            player.y += player.vy;

            if (player.x < 0) player.x = 0;
            if (player.x + player.w > cvs.width) player.x = cvs.width - player.w;

            player.grounded = false;
            for (const p of platforms) {
                if (p.crumbleTimer > 25) continue;
                
                if (player.vy >= 0 &&
                    player.x + player.w > p.x && player.x < p.x + p.w &&
                    player.y + player.h >= p.y && player.y + player.h <= p.y + p.h + 12) {
                    player.y = p.y - player.h;
                    player.vy = 0;
                    player.grounded = true;
                    
                    if (p.type === 'moving') player.x += p.moveDir * 1.5;
                    if (p.type === 'crumbling' && p.crumbleTimer === 0) p.crumbleTimer = 1;
                }
            }

            for (const p of platforms) {
                if (p.type === 'moving') {
                    p.x += p.moveDir * 1.5;
                    if (p.x <= 5 || p.x + p.w >= cvs.width - 5) p.moveDir *= -1;
                }
                if (p.crumbleTimer > 0) p.crumbleTimer++;
            }

            const targetCam = player.y - cvs.height * 0.35;
            if (targetCam < cameraY) {
                cameraY = targetCam;
                maxHeight = Math.max(maxHeight, Math.floor(-cameraY / 10));
            }

            const topY = Math.min(...platforms.map(p => p.y));
            if (topY > cameraY - 400) {
                generatePlatforms(topY - 30, cameraY - 700);
            }

            platforms = platforms.filter(p => p.y < cameraY + cvs.height + 800);
            enemies = enemies.filter(e => e.y < cameraY + cvs.height + 800 && e.hp > 0);
            coins = coins.filter(c => !c.collected && c.y < cameraY + cvs.height + 800);
            buffs = buffs.filter(b => !b.collected && b.y < cameraY + cvs.height + 800);
            floatingTexts = floatingTexts.filter(t => t.life > 0);

            if (player.y > cameraY + cvs.height + 400) { 
                state.hp = 0;
                gameOver();
                return;
            }

            if (invincibilityTimer > 0) invincibilityTimer--;

            if (shootCooldown > 0) shootCooldown--;
            if (controls.fire && shootCooldown === 0 && state.mp >= 5) {
                state.mp -= 5;
                shootCooldown = 12;
                
                const dir = { ...lastDir };
                const len = Math.sqrt(dir.x*dir.x + dir.y*dir.y);
                if (len > 0) { dir.x /= len; dir.y /= len; }
                else { dir.x = player.facing; dir.y = 0; }
                
                projectiles.push({
                    x: player.x + player.w/2,
                    y: player.y + player.h/2,
                    vx: dir.x * 14,
                    vy: dir.y * 14,
                    friendly: true,
                    dmg: state.attack
                });
                spawnParticles(player.x + player.w/2, player.y + player.h/2, '#fbbf24', 4);
                updateHUD();
            }

            for (const p of projectiles) {
                p.x += p.vx;
                p.y += p.vy;
            }
            projectiles = projectiles.filter(p => 
                p.x > -30 && p.x < cvs.width + 30 && 
                p.y > cameraY - 30 && p.y < cameraY + cvs.height + 30 &&
                (p.vx !== 0 || p.vy !== 0)
            );

            for (const p of projectiles) {
                if (p.friendly) {
                    for (const e of enemies) {
                        if (e.hp <= 0) continue;
                        if (p.x > e.x && p.x < e.x + e.w && p.y > e.y && p.y < e.y + e.h) {
                            e.hp -= p.dmg;
                            p.vx = p.vy = 0;
                            spawnParticles(p.x, p.y, e.color, 6);
                            if (e.hp <= 0) {
                                state.xp += e.xp;
                                spawnParticles(e.x + e.w/2, e.y + e.h/2, '#ffd700', 12);
                                checkLevelUp();
                            }
                        }
                    }
                } else {
                    if (p.x > player.x && p.x < player.x + player.w && 
                        p.y > player.y && p.y < player.y + player.h) {
                        const dmg = Math.max(1, 10 - state.defense);
                        state.hp -= dmg;
                        p.vx = p.vy = 0;
                        spawnParticles(player.x + player.w/2, player.y + player.h/2, '#ef4444', 6);
                        updateHUD();
                        if (state.hp <= 0) { gameOver(); return; }
                    }
                }
            }

            for (const e of enemies) {
                if (e.hp <= 0) continue;
                
                switch(e.type) {
                    case 'bounce':
                        e.x += e.vx;
                        if (e.x < 0 || e.x + e.w > cvs.width) e.vx *= -1;
                        break;
                    case 'fly':
                        e.x += Math.sin(Date.now() / 300 + e.x) * 2;
                        e.y += Math.cos(Date.now() / 400) * 0.5;
                        break;
                    case 'chase':
                        e.x += Math.sign(player.x - e.x) * 1.8;
                        break;
                    case 'phase':
                        e.phaseTimer++;
                        if (e.phaseTimer % 100 < 50) {
                            e.x += (player.x - e.x) * 0.025;
                            e.y += (player.y - e.y) * 0.025;
                        }
                        break;
                    case 'shoot':
                        e.shootTimer--;
                        if (e.shootTimer <= 0) {
                            e.shootTimer = 100;
                            const dx = player.x - e.x, dy = player.y - e.y;
                            const len = Math.sqrt(dx*dx + dy*dy) || 1;
                            projectiles.push({
                                x: e.x + e.w/2, y: e.y + e.h/2,
                                vx: (dx/len) * 5, vy: (dy/len) * 5,
                                friendly: false
                            });
                        }
                        break;
                }

                if (player.x < e.x + e.w && player.x + player.w > e.x &&
                    player.y < e.y + e.h && player.y + player.h > e.y) {
                    if (player.vy > 0 && player.y + player.h < e.y + e.h * 0.6) {
                        e.hp -= state.attack;
                        player.vy = -10;
                        spawnParticles(e.x + e.w/2, e.y, e.color, 6);
                        if (e.hp <= 0) {
                            state.xp += e.xp;
                            spawnParticles(e.x + e.w/2, e.y + e.h/2, '#ffd700', 12);
                            checkLevelUp();
                        }
                    } else {
                        if (invincibilityTimer > 0) continue;
                        const dmg = Math.max(1, e.dmg - state.defense);
                        state.hp -= dmg;
                        invincibilityTimer = 40;
                        player.vx = player.x < e.x ? -10 : 10;
                        player.vy = -6;
                        spawnParticles(player.x + player.w/2, player.y + player.h/2, '#ef4444', 6);
                        spawnFloatingText(player.x, player.y, `-${dmg}`, '#ef4444');
                        updateHUD();
                        if (state.hp <= 0) { gameOver(); return; }
                    }
                }
            }

            for (const c of coins) {
                if (c.collected) continue;
                if (player.x < c.x + 20 && player.x + player.w > c.x &&
                    player.y < c.y + 20 && player.y + player.h > c.y) {
                    c.collected = true;
                    state.gold++;
                    sessionGold++;
                    spawnParticles(c.x + 10, c.y + 10, '#fbbf24', 8);
                    updateHUD();
                }
            }

            for (const b of buffs) {
                if (b.collected) continue;
                if (player.x < b.x + 28 && player.x + player.w > b.x &&
                    player.y < b.y + 28 && player.y + player.h > b.y) {
                    b.collected = true;
                    jumpBuffActive = true;
                    jumpBuffTimer = 600;
                    document.getElementById('buffIndicator')?.classList.add('show');
                    spawnParticles(b.x + 14, b.y + 14, '#4ade80', 10);
                }
            }

            if (jumpBuffActive) {
                jumpBuffTimer--;
                if (jumpBuffTimer <= 0) {
                    jumpBuffActive = false;
                    document.getElementById('buffIndicator')?.classList.remove('show');
                }
            }

            if (Math.random() < 0.04 && state.mp < state.maxMp) {
                state.mp = Math.min(state.maxMp, state.mp + 1);
                updateHUD();
            }

            particles = particles.filter(p => {
                p.x += p.vx;
                p.y += p.vy;
                p.vy += 0.2;
                p.life--;
                return p.life > 0;
            });

            floatingTexts.forEach(t => {
                t.y += t.vy;
                t.life--;
            });

            const hudHeight = document.getElementById('hudHeight');
            if (hudHeight) hudHeight.textContent = maxHeight.toString();
        }

        function draw() {
            if (!ctx || !canvas) return;
            const grad = ctx.createLinearGradient(0, 0, 0, canvas.height);
            grad.addColorStop(0, '#0a0a1a');
            grad.addColorStop(1, '#1a1a2e');
            ctx.fillStyle = grad;
            ctx.fillRect(0, 0, canvas.width, canvas.height);

            ctx.fillStyle = '#ffffff';
            for (let i = 0; i < 50; i++) {
                const sx = (i * 53) % canvas.width;
                const sy = ((i * 97 - cameraY * 0.15) % canvas.height + canvas.height) % canvas.height;
                const size = i % 3 === 0 ? 2 : 1;
                ctx.globalAlpha = 0.5 + Math.sin(Date.now() / 1000 + i) * 0.4;
                ctx.beginPath();
                ctx.arc(sx, sy, size, 0, Math.PI * 2);
                ctx.fill();
            }
            ctx.globalAlpha = 1;

            ctx.save();
            ctx.translate(0, -cameraY);

            for (const p of platforms) {
                if (p.crumbleTimer > 25) continue;
                
                let c1 = '#4b5563', c2 = '#6b7280', c3 = '#374151';
                if (p.type === 'moving') { c1 = '#3b82f6'; c2 = '#60a5fa'; c3 = '#1d4ed8'; }
                if (p.type === 'crumbling') {
                    c1 = p.crumbleTimer > 0 ? '#dc2626' : '#f59e0b';
                    c2 = p.crumbleTimer > 0 ? '#f87171' : '#fbbf24';
                    c3 = p.crumbleTimer > 0 ? '#991b1b' : '#b45309';
                }
                
                const r = 6;
                ctx.fillStyle = c1;
                ctx.beginPath();
                ctx.roundRect(p.x, p.y, p.w, p.h, r);
                ctx.fill();
                
                ctx.fillStyle = c2;
                ctx.beginPath();
                ctx.roundRect(p.x, p.y, p.w, 6, [r, r, 0, 0]);
                ctx.fill();
                
                ctx.fillStyle = c3;
                ctx.beginPath();
                ctx.roundRect(p.x, p.y + p.h - 6, p.w, 6, [0, 0, r, r]);
                ctx.fill();
            }

            for (const b of buffs) {
                if (b.collected) continue;
                const bob = Math.sin(Date.now() / 180) * 4;
         
                ctx.shadowColor = '#4ade80';
                ctx.shadowBlur = 10;
                
                ctx.fillStyle = '#22c55e';
                ctx.beginPath();
                ctx.roundRect(b.x, b.y + bob, 28, 28, 6);
                ctx.fill();
                
                ctx.fillStyle = '#4ade80';
                ctx.beginPath();
                ctx.roundRect(b.x + 4, b.y + 4 + bob, 10, 10, 2);
                ctx.fill();
                
                ctx.shadowBlur = 0;
                ctx.fillStyle = '#fff';
                ctx.fillRect(b.x + 10, b.y + 16 + bob, 8, 4);
            }

            for (const c of coins) {
                if (c.collected) continue;
                const bob = Math.sin(Date.now() / 200 + c.x) * 3;
                
                ctx.shadowColor = '#fbbf24';
                ctx.shadowBlur = 8;
                
                ctx.fillStyle = '#fbbf24';
                ctx.beginPath();
                ctx.arc(c.x + 10, c.y + 10 + bob, 10, 0, Math.PI * 2);
                ctx.fill();
                
                ctx.shadowBlur = 0;
                ctx.fillStyle = '#fde68a';
                ctx.beginPath();
                ctx.arc(c.x + 10, c.y + 10 + bob, 6, 0, Math.PI * 2);
                ctx.fill();
            }

            for (const e of enemies) {
                if (e.hp <= 0) continue;
                
                const alpha = e.type === 'phase' && e.phaseTimer % 100 >= 50 ? 0.5 : 1;
                ctx.globalAlpha = alpha;
                
                ctx.fillStyle = e.color;
                ctx.beginPath();
                ctx.roundRect(e.x, e.y, e.w, e.h, 6);
                ctx.fill();
                
                ctx.fillStyle = '#fff';
                ctx.beginPath();
                ctx.arc(e.x + 8, e.y + 10, 5, 0, Math.PI*2);
                ctx.arc(e.x + e.w - 8, e.y + 10, 5, 0, Math.PI*2);
                ctx.fill();
                
                ctx.fillStyle = '#000';
                ctx.beginPath();
                ctx.arc(e.x + 9, e.y + 11, 2, 0, Math.PI*2);
                ctx.arc(e.x + e.w - 9, e.y + 11, 2, 0, Math.PI*2);
                ctx.fill();
                
                ctx.globalAlpha = 1;
                ctx.fillStyle = '#1a1a2e';
                ctx.fillRect(e.x, e.y - 10, e.w, 6);
                ctx.fillStyle = '#22c55e';
                ctx.fillRect(e.x + 1, e.y - 9, Math.max(0, (e.w - 2) * (e.hp / e.maxHp)), 4);
            }

            const px = Math.floor(player.x);
            const py = Math.floor(player.y);
            
            if (invincibilityTimer > 0 && Math.floor(Date.now() / 50) % 2 === 0) {
                ctx.globalAlpha = 0.5;
            } else {
                ctx.globalAlpha = 1;
            }

            ctx.fillStyle = 'rgba(0,0,0,0.3)';
            ctx.beginPath();
            ctx.ellipse(px + player.w/2, py + player.h - 2, player.w/2 - 4, 3, 0, 0, Math.PI*2);
            ctx.fill();
            
            ctx.fillStyle = jumpBuffActive ? '#22c55e' : '#3b82f6';
            ctx.beginPath();
            ctx.roundRect(px, py, player.w, player.h, 8);
            ctx.fill();
            
            ctx.fillStyle = '#fcd9b6';
            ctx.beginPath();
            ctx.roundRect(px + 6, py + 8, 24, 20, 4);
            ctx.fill();
            
            ctx.fillStyle = '#000';
            const eyeX = player.facing > 0 ? 12 : 4;
            ctx.beginPath();
            ctx.arc(px + eyeX + 6, py + 15, 3, 0, Math.PI*2);
            ctx.arc(px + eyeX + 16, py + 15, 3, 0, Math.PI*2);
            ctx.fill();
            
            ctx.fillStyle = '#f59e0b';
            ctx.beginPath();
            if (player.facing > 0) {
                ctx.moveTo(px + player.w - 5, py + 25);
                ctx.lineTo(px + player.w + 8, py + 28 + Math.sin(Date.now()/100)*3);
                ctx.lineTo(px + player.w - 5, py + 34);
            } else {
                ctx.moveTo(px + 5, py + 25);
                ctx.lineTo(px - 8, py + 28 + Math.sin(Date.now()/100)*3);
                ctx.lineTo(px + 5, py + 34);
            }
            ctx.fill();

            ctx.globalAlpha = 1;

            for (const p of projectiles) {
                ctx.shadowColor = p.friendly ? '#fbbf24' : '#ef4444';
                ctx.shadowBlur = 8;
                ctx.fillStyle = p.friendly ? '#fbbf24' : '#ef4444';
                ctx.beginPath();
                ctx.arc(p.x, p.y, 5, 0, Math.PI*2);
                ctx.fill();
                
                ctx.shadowBlur = 0;
                ctx.fillStyle = '#fff';
                ctx.beginPath();
                ctx.arc(p.x - 1, p.y - 1, 2, 0, Math.PI*2);
                ctx.fill();
            }

            for (const p of particles) {
                ctx.globalAlpha = p.life / 20;
                ctx.fillStyle = p.color;
                ctx.fillRect(p.x - p.size/2, p.y - p.size/2, p.size, p.size);
            }
            ctx.globalAlpha = 1;

            ctx.font = 'bold 16px "Courier New"';
            ctx.textAlign = 'center';
            for (const t of floatingTexts) {
                ctx.globalAlpha = t.life / 30;
                ctx.fillStyle = t.color;
                ctx.fillText(t.text, t.x, t.y);
                ctx.lineWidth = 2;
                ctx.strokeStyle = '#000';
                ctx.strokeText(t.text, t.x, t.y);
            }
            ctx.globalAlpha = 1;

            ctx.restore();
        }

        function spawnParticles(x: number, y: number, color: string, count: number) {
            for (let i = 0; i < count; i++) {
                particles.push({
                    x, y,
                    vx: (Math.random() - 0.5) * 7,
                    vy: (Math.random() - 0.5) * 7 - 2,
                    size: 4 + Math.random() * 4,
                    color,
                    life: 20
                });
            }
        }

        function spawnFloatingText(x: number, y: number, text: string, color: string) {
            floatingTexts.push({
                x, y,
                text, color,
                vy: -2,
                life: 30
            });
        }

        function checkLevelUp() {
            if (state.xp >= state.xpToNext) {
                state.xp -= state.xpToNext;
                state.level++;
                state.xpToNext = Math.floor(state.xpToNext * 1.35);
                
                const inc = { hp: 15, mp: 8, atk: 3, def: 2, jump: 1 };
                state.maxHp += inc.hp;
                state.maxMp += inc.mp;
                state.attack += inc.atk;
                state.defense += inc.def;
                state.jumpPower += inc.jump;
                state.hp = state.maxHp;
                state.mp = state.maxMp;
                
                saveState();
                isPaused = true;
                
                const elNewLevel = document.getElementById('newLevel');
                const elLevelUpStats = document.getElementById('levelUpStats');
                if (elNewLevel) elNewLevel.textContent = state.level;
                if (elLevelUpStats) {
                    elLevelUpStats.innerHTML = `
                        <p>❤️ HP +${inc.hp} → ${state.maxHp}</p>
                        <p>💜 MP +${inc.mp} → ${state.maxMp}</p>
                        <p>⚔️ ATK +${inc.atk} → ${state.attack}</p>
                        <p>🛡️ DEF +${inc.def} → ${state.defense}</p>
                        <p>🦘 JUMP +${inc.jump} → ${state.jumpPower}</p>
                    `;
                }
                document.getElementById('levelUpModal')?.classList.add('active');
            }
            updateHUD();
        }

        function updateHUD() {
            const elLevel = document.getElementById('hudLevel');
            const elGold = document.getElementById('hudGold');
            const elHpBar = document.getElementById('hudHpBar');
            const elMpBar = document.getElementById('hudMpBar');
            const elXpBar = document.getElementById('hudXpBar');
            
            if (elLevel) elLevel.textContent = state.level;
            if (elGold) elGold.textContent = state.gold;
            if (elHpBar) elHpBar.style.width = `${(state.hp / state.maxHp) * 100}%`;
            if (elMpBar) elMpBar.style.width = `${(state.mp / state.maxMp) * 100}%`;
            if (elXpBar) elXpBar.style.width = `${(state.xp / state.xpToNext) * 100}%`;
        }

        function pauseGame() {
            isPaused = true;
            document.getElementById('pauseModal')?.classList.add('active');
        }

        function resumeGame() {
            document.getElementById('pauseModal')?.classList.remove('active');
            isPaused = false;
            animFrame = requestAnimationFrame(gameLoop);
        }

        function gameOver() {
            cancelAnimationFrame(animFrame);
            isGameOver = true;
            state.highScore = Math.max(state.highScore, maxHeight);
            saveState();
            const elFinalHeight = document.getElementById('finalHeight');
            const elEarnedGold = document.getElementById('earnedGold');
            if (elFinalHeight) elFinalHeight.textContent = maxHeight.toString();
            if (elEarnedGold) elEarnedGold.textContent = sessionGold.toString();
            document.getElementById('gameOverModal')?.classList.add('active');
        }

        function quitToMenu() {
            cancelAnimationFrame(animFrame);
            document.getElementById('pauseModal')?.classList.remove('active');
            document.getElementById('gameOverModal')?.classList.remove('active');
            document.getElementById('levelUpModal')?.classList.remove('active');
            document.getElementById('buffIndicator')?.classList.remove('show');
            saveState();
            showScreen('menuScreen');
        }

        function closeLevelUp() {
            document.getElementById('levelUpModal')?.classList.remove('active');
            isPaused = false;
            animFrame = requestAnimationFrame(gameLoop);
        }

        function setupControls() {
            const cleanups: Function[] = [];

            const addListener = (id: string, event: string, handler: (e: any) => void, options?: any) => {
                const el = document.getElementById(id);
                if (el) {
                    el.addEventListener(event, handler, options);
                    cleanups.push(() => el.removeEventListener(event, handler, options));
                }
            };

            addListener('startBtn', 'click', startGame);
            addListener('startBtn', 'touchend', (e: any) => { e.preventDefault(); startGame(); });
            
            addListener('statsBtn', 'click', () => showScreen('statsScreen'));
            addListener('statsBtn', 'touchend', (e: any) => { e.preventDefault(); showScreen('statsScreen'); });
            
            addListener('shopBtn', 'click', () => showScreen('shopScreen'));
            addListener('shopBtn', 'touchend', (e: any) => { e.preventDefault(); showScreen('shopScreen'); });
            
            addListener('statsBackBtn', 'click', () => showScreen('menuScreen'));
            addListener('statsBackBtn', 'touchend', (e: any) => { e.preventDefault(); showScreen('menuScreen'); });
            
            addListener('shopBackBtn', 'click', () => showScreen('menuScreen'));
            addListener('shopBackBtn', 'touchend', (e: any) => { e.preventDefault(); showScreen('menuScreen'); });
            
            addListener('pauseBtn', 'click', pauseGame);
            addListener('pauseBtn', 'touchend', (e: any) => { e.preventDefault(); pauseGame(); });
            
            addListener('resumeBtn', 'click', resumeGame);
            addListener('resumeBtn', 'touchend', (e: any) => { e.preventDefault(); resumeGame(); });
            
            addListener('quitBtn', 'click', quitToMenu);
            addListener('quitBtn', 'touchend', (e: any) => { e.preventDefault(); quitToMenu(); });
            
            addListener('continueBtn', 'click', closeLevelUp);
            addListener('continueBtn', 'touchend', (e: any) => { e.preventDefault(); closeLevelUp(); });
            
            addListener('gameOverBtn', 'click', quitToMenu);
            addListener('gameOverBtn', 'touchend', (e: any) => { e.preventDefault(); quitToMenu(); });

            const dpadMap = { dpadUp: 'up', dpadDown: 'down', dpadLeft: 'left', dpadRight: 'right' };
            Object.entries(dpadMap).forEach(([id, dir]) => {
                const el = document.getElementById(id);
                if (el) {
                    const touchStart = (e: any) => { e.preventDefault(); (controls as any)[dir] = true; el.classList.add('pressed'); };
                    const touchEnd = (e: any) => { e.preventDefault(); (controls as any)[dir] = false; el.classList.remove('pressed'); };
                    const touchCancel = () => { (controls as any)[dir] = false; el.classList.remove('pressed'); };
                    const mouseDown = (e: any) => { e.preventDefault(); (controls as any)[dir] = true; el.classList.add('pressed'); };
                    const mouseUp = () => { (controls as any)[dir] = false; el.classList.remove('pressed'); };
                    const mouseLeave = () => { (controls as any)[dir] = false; el.classList.remove('pressed'); };

                    el.addEventListener('touchstart', touchStart, { passive: false });
                    el.addEventListener('touchend', touchEnd, { passive: false });
                    el.addEventListener('touchcancel', touchCancel);
                    el.addEventListener('mousedown', mouseDown);
                    el.addEventListener('mouseup', mouseUp);
                    el.addEventListener('mouseleave', mouseLeave);

                    cleanups.push(() => {
                        el.removeEventListener('touchstart', touchStart);
                        el.removeEventListener('touchend', touchEnd);
                        el.removeEventListener('touchcancel', touchCancel);
                        el.removeEventListener('mousedown', mouseDown);
                        el.removeEventListener('mouseup', mouseUp);
                        el.removeEventListener('mouseleave', mouseLeave);
                    });
                }
            });

            const setupBtn = (id: string, key: string) => {
                const el = document.getElementById(id);
                if (el) {
                    const touchStart = (e: any) => { e.preventDefault(); (controls as any)[key] = true; el.classList.add('pressed'); };
                    const touchEnd = (e: any) => { e.preventDefault(); (controls as any)[key] = false; el.classList.remove('pressed'); };
                    const touchCancel = () => { (controls as any)[key] = false; el.classList.remove('pressed'); };
                    const mouseDown = (e: any) => { e.preventDefault(); (controls as any)[key] = true; el.classList.add('pressed'); };
                    const mouseUp = () => { (controls as any)[key] = false; el.classList.remove('pressed'); };

                    el.addEventListener('touchstart', touchStart, { passive: false });
                    el.addEventListener('touchend', touchEnd, { passive: false });
                    el.addEventListener('touchcancel', touchCancel);
                    el.addEventListener('mousedown', mouseDown);
                    el.addEventListener('mouseup', mouseUp);

                    cleanups.push(() => {
                        el.removeEventListener('touchstart', touchStart);
                        el.removeEventListener('touchend', touchEnd);
                        el.removeEventListener('touchcancel', touchCancel);
                        el.removeEventListener('mousedown', mouseDown);
                        el.removeEventListener('mouseup', mouseUp);
                    });
                }
            };

            setupBtn('btnJump', 'jump');
            setupBtn('btnFire', 'fire');

            const onGameMouseDown = (e: MouseEvent) => {
                if ((e.target as HTMLElement).closest('.btn') || 
                    (e.target as HTMLElement).closest('.action-btn') || 
                    (e.target as HTMLElement).closest('.dpad-btn') ||
                    (e.target as HTMLElement).closest('.pause-btn')) return;
                
                controls.fire = true;
            };
            const onGameMouseUp = () => {
                controls.fire = false;
            };

            const gameScreen = document.getElementById('gameScreen');
            if (gameScreen) {
                gameScreen.addEventListener('mousedown', onGameMouseDown);
                window.addEventListener('mouseup', onGameMouseUp);
                cleanups.push(() => {
                    gameScreen.removeEventListener('mousedown', onGameMouseDown);
                    window.removeEventListener('mouseup', onGameMouseUp);
                });
            }

            const onKeyDown = (e: KeyboardEvent) => {
                if (e.key === 'ArrowLeft' || e.key === 'a') controls.left = true;
                if (e.key === 'ArrowRight' || e.key === 'd') controls.right = true;
                if (e.key === 'ArrowUp' || e.key === 'w') { controls.up = true; controls.jump = true; }
                if (e.key === 'ArrowDown' || e.key === 's') controls.down = true;
                if (e.key === ' ') controls.jump = true;
                if (e.key === 'z' || e.key === 'j' || e.key === 'Enter' || e.key === 'Shift' || e.key === 'f') controls.fire = true;
                if (e.key === 'Escape') { isPaused ? resumeGame() : pauseGame(); }
            };
            const onKeyUp = (e: KeyboardEvent) => {
                if (e.key === 'ArrowLeft' || e.key === 'a') controls.left = false;
                if (e.key === 'ArrowRight' || e.key === 'd') controls.right = false;
                if (e.key === 'ArrowUp' || e.key === 'w') { controls.up = false; controls.jump = false; }
                if (e.key === 'ArrowDown' || e.key === 's') controls.down = false;
                if (e.key === ' ') controls.jump = false;
                if (e.key === 'z' || e.key === 'j' || e.key === 'Enter' || e.key === 'Shift' || e.key === 'f') controls.fire = false;
            };

            window.addEventListener('keydown', onKeyDown);
            window.addEventListener('keyup', onKeyUp);
            cleanups.push(() => {
                window.removeEventListener('keydown', onKeyDown);
                window.removeEventListener('keyup', onKeyUp);
            });

            return () => cleanups.forEach(fn => fn());
        }

        const handleResize = () => { if (canvas) resizeCanvas(); };
        window.addEventListener('resize', handleResize);
        const cleanupControls = setupControls();
        updateMenuUI();
        resizeCanvas();

        return () => {
             window.removeEventListener('resize', handleResize);
             cancelAnimationFrame(animFrame);
             cleanupControls();
        };
    }, []);

    return (
        <div style={{ width: '100%', height: '100%', position: 'relative', background: '#0f0f23' }}>
            <div id="menuScreen" className="screen active">
                <div className="menu-container">
                    <div className="game-icon">⚔️</div>
                    <h1 className="game-title">PIXEL CLIMB</h1>
                    <p className="game-subtitle">Endless Tower RPG</p>
                    <div className="menu-buttons">
                        <button className="btn btn-green" id="startBtn">▶ START GAME</button>
                        <button className="btn" id="statsBtn">📊 STATS</button>
                        <button className="btn btn-yellow" id="shopBtn">🛒 SHOP</button>
                    </div>
                    <div className="menu-stats">
                        LV.<span id="menuLevel">1</span> | 💎<span id="menuGold">0</span> | 🏆<span id="menuHighScore">0</span>m
                    </div>
                </div>
            </div>
            <div id="statsScreen" className="screen sub-screen">
                <div className="sub-header">
                    <button className="btn" id="statsBackBtn" style={{padding:'10px 16px'}}>←</button>
                    <h2>CHARACTER</h2>
                </div>
                <div className="sub-content">
                    <div className="stat-card">
                        <div className="stat-row">
                            <span className="stat-label">❤️ HP</span>
                            <span className="stat-value" id="statHp">100</span>
                        </div>
                        <div className="stat-bar-bg"><div className="stat-bar-fill fill-red" style={{width:'100%'}}></div></div>
                    </div>
                    <div className="stat-card">
                        <div className="stat-row">
                            <span className="stat-label">💜 MP</span>
                            <span className="stat-value" id="statMp">50</span>
                        </div>
                        <div className="stat-bar-bg"><div className="stat-bar-fill fill-purple" style={{width:'100%'}}></div></div>
                    </div>
                    <div className="stat-card">
                        <div className="stat-row">
                            <span className="stat-label">⚔️ ATK</span>
                            <span className="stat-value" id="statAtk">10</span>
                        </div>
                    </div>
                    <div className="stat-card">
                        <div className="stat-row">
                            <span className="stat-label">🛡️ DEF</span>
                            <span className="stat-value" id="statDef">5</span>
                        </div>
                    </div>
                    <div className="stat-card">
                        <div className="stat-row">
                            <span className="stat-label">🦘 JUMP</span>
                            <span className="stat-value" id="statJump">12</span>
                        </div>
                    </div>
                </div>
            </div>
            
            <div id="shopScreen" className="screen sub-screen">
                <div className="sub-header">
                    <button className="btn" id="shopBackBtn" style={{padding:'10px 16px'}}>←</button>
                    <h2>SHOP</h2>
                    <span className="gold">💎<span id="shopGold">0</span></span>
                </div>
                <div className="sub-content" id="shopItems"></div>
            </div>
            
            <div id="gameScreen" className="screen">
                <div className="hud">
                    <div className="hud-row">
                        <span className="hud-label">LV<span id="hudLevel">1</span></span>
                        <div className="hud-bar"><div id="hudXpBar" className="hud-bar-fill fill-yellow" style={{width:'0%'}}></div></div>
                        <span className="hud-text">💎<span id="hudGold">0</span></span>
                    </div>
                    <div className="hud-row">
                        <span className="hud-label">HP</span>
                        <div className="hud-bar"><div id="hudHpBar" className="hud-bar-fill fill-red" style={{width:'100%'}}></div></div>
                    </div>
                    <div className="hud-row">
                        <span className="hud-label">MP</span>
                        <div className="hud-bar"><div id="hudMpBar" className="hud-bar-fill fill-purple" style={{width:'100%'}}></div></div>
                    </div>
                    <div className="hud-bottom">
                        <span className="hud-text">HEIGHT: <span id="hudHeight">0</span>m</span>
                    </div>
                </div>
                
                <button className="pause-btn" id="pauseBtn">⏸ PAUSE</button>
                <div className="buff-indicator" id="buffIndicator">🚀 SUPER JUMP</div>
                
                <canvas id="gameCanvas" ref={canvasRef}></canvas>
                
                <div className="dpad">
                    <div className="dpad-btn dpad-up" id="dpadUp">▲</div>
                    <div className="dpad-btn dpad-left" id="dpadLeft">◀</div>
                    <div className="dpad-btn dpad-center"></div>
                    <div className="dpad-btn dpad-right" id="dpadRight">▶</div>
                    <div className="dpad-btn dpad-down" id="dpadDown">▼</div>
                </div>
                
                <div className="action-buttons">
                    <button className="action-btn btn-fire" id="btnFire">FIRE</button>
                    <button className="action-btn btn-jump" id="btnJump">JUMP</button>
                </div>
            </div>
            
            <div id="pauseModal" className="modal">
                <div className="modal-box">
                    <h3 className="modal-title">⏸ PAUSED</h3>
                    <div className="modal-buttons">
                        <button className="btn btn-green" id="resumeBtn">▶ RESUME</button>
                        <button className="btn btn-red" id="quitBtn">✕ QUIT</button>
                    </div>
                </div>
            </div>
            
            <div id="levelUpModal" className="modal">
                <div className="modal-box" style={{borderColor:'#d97706', background:'linear-gradient(180deg,#78350f,#451a03)'}}>
                    <h3 className="modal-title gold">⬆️ LEVEL UP!</h3>
                    <p style={{color:'#fcd34d', fontSize:'20px', marginBottom:'16px'}}>LEVEL <span id="newLevel">2</span></p>
                    <div className="level-up-stats" id="levelUpStats"></div>
                    <button className="btn" id="continueBtn">CONTINUE</button>
                </div>
            </div>
            
            <div id="gameOverModal" className="modal">
                <div className="modal-box">
                    <h3 className="modal-title red">💀 GAME OVER</h3>
                    <div className="modal-content">
                        <p>HEIGHT: <span id="finalHeight">0</span>m</p>
                        <p>GOLD EARNED: <span id="earnedGold" style={{color:'#fbbf24'}}>0</span>💎</p>
                    </div>
                    <button className="btn" id="gameOverBtn">BACK TO MENU</button>
                </div>
            </div>
        </div>
    );
};

export default Game;
