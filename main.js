const canvas = document.getElementById('canvas');
const ctx = canvas.getContext('2d');

let width, height;

function resize() {
    width = window.innerWidth;
    height = window.innerHeight;
    canvas.width = width;
    canvas.height = height;
}
window.addEventListener('resize', resize);
resize();

// --- STATE ---
let isClinging = false;
let clingProgress = 0; // 0 to 1 (0 = acceptance, 1 = max attachment)
let acceptanceProgress = 0; // Natural drying over time (0 to 1)

// --- INTERACTION ---
const hint = document.getElementById('hint');

function startClinging() {
    isClinging = true;
    hint.classList.add('hidden');
}

function stopClinging() {
    isClinging = false;
}

canvas.addEventListener('mousedown', startClinging);
canvas.addEventListener('touchstart', startClinging);
window.addEventListener('mouseup', stopClinging);
window.addEventListener('touchend', stopClinging);

// --- TEXT CONTROLLER ---
const quotes = [
    document.getElementById('quote-1'),
    document.getElementById('quote-2'),
    document.getElementById('quote-3')
];
let currentQuote = -1;
let timeSinceQuoteChange = 0;

function updateText(dt) {
    timeSinceQuoteChange += dt;
    
    if (timeSinceQuoteChange > 8000) {
        timeSinceQuoteChange = 0;
        if (currentQuote >= 0) {
            quotes[currentQuote].classList.remove('visible');
        }
        currentQuote = (currentQuote + 1) % quotes.length;
        quotes[currentQuote].classList.add('visible');
    }
}

setTimeout(() => {
    if (currentQuote === -1) {
        currentQuote = 0;
        quotes[currentQuote].classList.add('visible');
    }
}, 2000);

// --- UTILS ---
function lerp(start, end, amt) {
    return (1 - amt) * start + amt * end;
}

function easeOutQuad(x) {
    return 1 - (1 - x) * (1 - x);
}

// --- PARTICLE SYSTEM (PETALS) ---
const particles = [];

class Particle {
    constructor(x, y, color, isRapid) {
        this.x = x;
        this.y = y;
        this.size = Math.random() * 6 + 3;
        this.color = color;
        this.vx = (Math.random() - 0.5) * 2;
        this.vy = isRapid ? Math.random() * 2 + 2 : Math.random() * 1 + 0.5; // Softer falling
        this.angle = Math.random() * Math.PI * 2;
        this.spin = (Math.random() - 0.5) * 0.05;
        this.life = 1.0;
        this.decay = isRapid ? 0.01 : 0.005; 
        this.isRapid = isRapid;
    }

    update(dt) {
        if (this.isRapid) {
            this.vy += 0.05; // Softer Gravity
            this.x += this.vx;
        } else {
            this.vy += 0.01; 
            this.vx += (Math.random() - 0.5) * 0.1;
            this.vx *= 0.95; 
            this.x += this.vx + Math.sin(this.y * 0.01 + performance.now() * 0.001) * 1.0;
        }

        this.y += this.vy;
        this.angle += this.spin;
        this.life -= this.decay;
    }

    draw(ctx) {
        ctx.save();
        ctx.translate(this.x, this.y);
        ctx.rotate(this.angle);
        ctx.globalAlpha = Math.max(0, this.life);
        ctx.fillStyle = this.color;
        
        ctx.beginPath();
        ctx.ellipse(0, 0, this.size, this.size / 2, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
    }
}

// --- BOUQUET SYSTEM ---
const FLOWER_TYPES = ['rose', 'tulip', 'sunflower', 'daisy'];

class Flower {
    constructor(baseX, targetY, length, offsetAngle) {
        this.baseX = baseX;
        this.targetY = targetY;
        this.length = length;
        this.offsetAngle = offsetAngle; 
        
        this.type = FLOWER_TYPES[Math.floor(Math.random() * FLOWER_TYPES.length)];
        
        // Base hues
        switch(this.type) {
            case 'rose':
                this.baseHue = Math.random() < 0.5 ? 340 : 10; // Pink or Salmon
                break;
            case 'tulip':
                this.baseHue = Math.random() < 0.5 ? 270 : 285; // Light purple / lavender
                break;
            case 'sunflower':
                this.baseHue = 40; // Yellow
                break;
            case 'daisy':
                this.baseHue = 0; // White
                break;
        }
        
        this.size = Math.random() * 8 + 15;
    }

    draw(ctx, time, clingAmt, dryAmt) {
        const timeSec = time * 0.001;
        
        // Sway logic 
        const sway = Math.sin(timeSec + this.offsetAngle) * 20;
        const erraticSway = Math.sin(timeSec * 8 + this.offsetAngle) * 12 * clingAmt; 
        
        let currentTargetX = this.baseX + sway + erraticSway + Math.sin(this.offsetAngle)*100;
        
        // 2. Instead of massive Y drop, we rotate the head. We only add a slight Y drop for natural weight.
        const naturalDroop = this.length * 0.05 * easeOutQuad(dryAmt);
        const collapseY = naturalDroop + this.length * 0.3 * easeOutQuad(clingAmt); 
        const currentTargetY = this.targetY + collapseY;
        
        // Head droops sideways and faces down
        const droopDirection = (Math.sin(this.offsetAngle) > 0 ? 1 : -1);
        currentTargetX += droopDirection * 40 * easeOutQuad(dryAmt);

        const cpX = this.baseX + (currentTargetX - this.baseX) / 2 + erraticSway;
        const cpY = (height + 50 + currentTargetY) / 2 + Math.sin(timeSec * 5 + this.offsetAngle) * 15 * clingAmt;

        // Draw Stem
        ctx.beginPath();
        ctx.moveTo(this.baseX, height + 50); 
        ctx.quadraticCurveTo(cpX, cpY, currentTargetX, currentTargetY);
        
        // Stem color based on #8bca84 (HSL: ~114, 38%, 65%)
        const hue = lerp(114, 50, dryAmt); 
        // Turn grayscale when clinging
        const sat = lerp(lerp(38, 25, dryAmt), 0, clingAmt); 
        const lit = lerp(lerp(65, 55, dryAmt), 45, clingAmt); 
        
        ctx.strokeStyle = `hsl(${hue}, ${sat}%, ${lit}%)`;
        ctx.lineWidth = 3;
        ctx.stroke();

        // +15% saturation and +15% lightness for flowers
        let fSat = 60; // was 45
        let fLit = 90; // was 75
        
        if (this.type === 'daisy') { fSat = 20; fLit = 100; } // Almost white, pure bright
        if (this.type === 'sunflower') { fSat = 75; fLit = 85; } // Brighter yellow

        // Drying
        fSat = lerp(fSat, 45, dryAmt); // was 30
        fLit = lerp(fLit, 80, dryAmt); // was 65
        
        // Clinging (2. Turn totally black and white / grayscale)
        fSat = lerp(fSat, 0, clingAmt); 
        fLit = lerp(fLit, 50, clingAmt); 
        
        const fHue = lerp(this.baseHue, this.baseHue + 20, dryAmt); 
        const flowerColor = `hsl(${fHue}, ${fSat}%, ${fLit}%)`;
        
        // 1. Maintain size over time, only shrink when clinging
        const currentSize = Math.max(5, this.size * (1 - clingAmt * 0.2));
        
        ctx.save();
        ctx.translate(currentTargetX, currentTargetY);
        
        // Rotate the flower head down to face the floor as it ages
        const droopRotation = easeOutQuad(dryAmt) * Math.PI * 0.7 * droopDirection; 
        ctx.rotate(droopRotation);
        
        // Draw Specific Flower Types
        ctx.fillStyle = flowerColor;
        
        if (this.type === 'tulip') {
            // 3-petal tulip shape
            // Center petal
            ctx.fillStyle = `hsl(${fHue}, ${fSat}%, ${fLit - 5}%)`;
            ctx.beginPath();
            ctx.ellipse(0, -currentSize * 0.3, currentSize * 0.5, currentSize * 0.9, 0, 0, Math.PI * 2);
            ctx.fill();
            
            // Left petal
            ctx.fillStyle = flowerColor; 
            ctx.beginPath();
            ctx.ellipse(-currentSize * 0.3, -currentSize * 0.1, currentSize * 0.45, currentSize * 0.8, -0.3, 0, Math.PI * 2);
            ctx.fill();
            
            // Right petal
            ctx.beginPath();
            ctx.ellipse(currentSize * 0.3, -currentSize * 0.1, currentSize * 0.45, currentSize * 0.8, 0.3, 0, Math.PI * 2);
            ctx.fill();
            
        } else if (this.type === 'sunflower') {
            // Petals - made longer and more distinct
            for(let i=0; i<16; i++) {
                let angle = (Math.PI*2/16)*i;
                let px = Math.cos(angle) * currentSize * 0.8;
                let py = Math.sin(angle) * currentSize * 0.8;
                ctx.beginPath();
                ctx.ellipse(px, py, currentSize*0.8, currentSize*0.2, angle, 0, Math.PI*2);
                ctx.fill();
            }
            // Dark center - made smaller to show petals, and brighter brown (+15%)
            ctx.fillStyle = `hsl(30, 45%, ${lerp(45, 40, clingAmt)}%)`;
            ctx.beginPath();
            ctx.arc(0,0, currentSize*0.45, 0, Math.PI*2);
            ctx.fill();
            
        } else if (this.type === 'daisy') {
            // Thin petals
            for(let i=0; i<12; i++) {
                let angle = (Math.PI*2/12)*i;
                let px = Math.cos(angle) * currentSize * 0.9;
                let py = Math.sin(angle) * currentSize * 0.9;
                ctx.beginPath();
                ctx.ellipse(px, py, currentSize*0.8, currentSize*0.15, angle, 0, Math.PI*2);
                ctx.fill();
            }
            // Yellow center - brighter
            ctx.fillStyle = `hsl(50, 75%, ${lerp(85, 65, clingAmt)}%)`;
            ctx.beginPath();
            ctx.arc(0,0, currentSize*0.35, 0, Math.PI*2);
            ctx.fill();
            
        } else if (this.type === 'rose') {
            // Overlapping distinct petals instead of perfect concentric circles
            for(let layer=3; layer>0; layer--) {
                // Darken inner layers slightly for depth
                ctx.fillStyle = `hsl(${fHue}, ${fSat}%, ${fLit - layer*6}%)`; 
                let layerSize = currentSize * (layer/3);
                let numPetals = 5; // 5 petals per layer
                for(let i=0; i<numPetals; i++) {
                    let angle = (Math.PI*2/numPetals)*i + (layer * 0.5); // rotate inner layers
                    let px = Math.cos(angle) * layerSize * 0.4;
                    let py = Math.sin(angle) * layerSize * 0.4;
                    ctx.beginPath();
                    ctx.ellipse(px, py, layerSize*0.8, layerSize*0.5, angle, 0, Math.PI*2);
                    ctx.fill();
                }
            }
        }
        
        ctx.restore();

        // Spawning falling petals
        let shouldSpawn = false;
        let isRapid = false;
        
        if (clingAmt > 0.1 && Math.random() < 0.05 * clingAmt) { 
            shouldSpawn = true;
            isRapid = true;
        } else if (dryAmt > 0.1 && Math.random() < 0.005) {
            shouldSpawn = true;
            isRapid = false;
        }

        if (shouldSpawn) {
            particles.push(new Particle(currentTargetX, currentTargetY, flowerColor, isRapid));
        }
    }
}

const flowers = [];
function initBouquet() {
    flowers.length = 0;
    const numFlowers = 15; 
    for (let i = 0; i < numFlowers; i++) {
        const t = i / (numFlowers - 1);
        const baseX = width * 0.5 + (t - 0.5) * 140;
        const targetY = height * 0.4 + (Math.random() - 0.5) * 120;
        const length = height - targetY;
        const offsetAngle = Math.random() * Math.PI * 2;
        flowers.push(new Flower(baseX, targetY, length, offsetAngle));
    }
}
setTimeout(initBouquet, 100);

// --- MAIN LOOP ---
let lastTime = performance.now();

function animate(time) {
    const dt = time - lastTime;
    lastTime = time;

    if (isClinging) {
        clingProgress += dt * 0.002; 
        if (clingProgress > 1) clingProgress = 1;
    } else {
        clingProgress -= dt * 0.001; 
        if (clingProgress < 0) clingProgress = 0;
        
        acceptanceProgress += dt * 0.00005; // 1. Restored slow aging speed
        if (acceptanceProgress > 1) acceptanceProgress = 1;
    }

    updateText(dt);

    ctx.clearRect(0, 0, width, height);
    
    flowers.forEach(f => {
        f.draw(ctx, time, clingProgress, acceptanceProgress);
    });

    for (let i = particles.length - 1; i >= 0; i--) {
        const p = particles[i];
        p.update(dt);
        p.draw(ctx);
        if (p.life <= 0 || p.y > height + 50) {
            particles.splice(i, 1);
        }
    }

    requestAnimationFrame(animate);
}

requestAnimationFrame(animate);
