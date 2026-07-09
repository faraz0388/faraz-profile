/**
 * Cavity QED & Cold Atoms Lab - Interactive Simulation
 * Faraz Ahmed Khan Profile Website
 */

// --- Global Simulation State ---
const state = {
    temp: 3.0,          // Atom temperature / speed
    laserPower: 7.0,    // Trap depth / intensity
    cavityNodes: 5,     // Standing wave nodes
    latticeActive: true,// Is the optical lattice trapping active?
    atomsCount: 80,     // Total number of rubidium atoms
};

// --- Physics Parameter Constants ---
const PHYSICS = {
    gravity: 0.0,       // No gravity in our table-top horizontal plane
    mass: 1.0,          // Atom mass unit
    kB: 0.1,            // Boltzmann constant approximation
    dipoleWidthY: 60,   // Vertical width of the laser beam trapping region (px)
};

// --- Setup Canvas ---
const canvas = document.getElementById('optics-canvas');
const ctx = canvas.getContext('2d');

let width = canvas.width = window.innerWidth;
let height = canvas.height = window.innerHeight;

// Cavity geometry (mirrors)
let leftMirrorX = width * 0.12;
let rightMirrorX = width * 0.88;
let cavityCenterY = height * 0.5;

// Handle window resizing
window.addEventListener('resize', () => {
    width = canvas.width = window.innerWidth;
    height = canvas.height = window.innerHeight;
    leftMirrorX = width * 0.12;
    rightMirrorX = width * 0.88;
    cavityCenterY = height * 0.5;
});

// --- Mouse Interaction ---
const mouse = {
    x: null,
    y: null,
    radius: 120, // Interaction radius
    active: false
};

window.addEventListener('mousemove', (e) => {
    mouse.x = e.clientX;
    mouse.y = e.clientY;
    mouse.active = true;
});

window.addEventListener('mouseleave', () => {
    mouse.x = null;
    mouse.y = null;
    mouse.active = false;
});

// --- Atom Class definition ---
class Atom {
    constructor() {
        this.reset();
    }

    reset() {
        // Spawn randomly across the canvas
        this.x = Math.random() * width;
        this.y = Math.random() * height;
        
        // Initial thermal velocity based on temperature setting
        const speed = Math.sqrt(state.temp) * 0.8;
        const angle = Math.random() * Math.PI * 2;
        this.vx = Math.cos(angle) * speed;
        this.vy = Math.sin(angle) * speed;
        
        this.radius = Math.random() * 3 + 3.5; // Size representing mass/state
        this.color = 'rgba(57, 255, 20, 0.85)'; // Fluorescent Rubidium green
        this.isTrapped = false;
    }

    update() {
        // 1. Base Thermal Drift & Fluctuations (Brownian motion kick)
        const thermalForce = Math.sqrt(state.temp) * 0.15;
        this.vx += (Math.random() - 0.5) * thermalForce;
        this.vy += (Math.random() - 0.5) * thermalForce;

        // Limit speed to prevent runaway atoms
        const maxThermalSpeed = Math.sqrt(state.temp) * 2 + 1.5;
        const currentSpeed = Math.sqrt(this.vx * this.vx + this.vy * this.vy);
        if (currentSpeed > maxThermalSpeed) {
            this.vx = (this.vx / currentSpeed) * maxThermalSpeed;
            this.vy = (this.vy / currentSpeed) * maxThermalSpeed;
        }

        // 2. Optical Lattice Trap / Cavity QED Forces
        if (state.latticeActive && this.x > leftMirrorX && this.x < rightMirrorX) {
            const dy = this.y - cavityCenterY;
            
            // Check if atom is inside the laser beam waist (vertical Gaussian profile approximation)
            if (Math.abs(dy) < PHYSICS.dipoleWidthY * 1.5) {
                // Gaussian intensity factor depending on vertical distance from beam center
                const spatialFactorY = Math.exp(-(dy * dy) / (2 * PHYSICS.dipoleWidthY * PHYSICS.dipoleWidthY));
                
                // Effective optical potential depth
                const U0 = state.laserPower * 0.35;
                
                // Vertical trapping force: pulls atoms toward the beam center (y = cavityCenterY)
                const F_dipole_y = -U0 * (dy / PHYSICS.dipoleWidthY) * spatialFactorY;
                this.vy += F_dipole_y;

                // Horizontal Standing Wave (Lattice) Potential:
                // U(x) = -U0 * cos^2(k * x) * spatialFactorY
                // F_x = -dU/dx = -U0 * k * sin(2 * k * x) * spatialFactorY
                const cavityLength = rightMirrorX - leftMirrorX;
                const k = (state.cavityNodes * Math.PI) / cavityLength;
                const xRelative = this.x - leftMirrorX;
                const F_lattice_x = -U0 * 1.8 * Math.sin(2 * k * xRelative) * spatialFactorY;
                this.vx += F_lattice_x;

                // Laser Cooling (Doppler friction / Molasses): F_cool = -beta * v
                // Higher laser power and lower temperature slider (more detuned) increases friction
                const beta = (0.05 + (state.laserPower * 0.015)) / (state.temp * 0.5 + 0.5);
                this.vx *= (1 - beta);
                this.vy *= (1 - beta);

                // Set status
                this.isTrapped = Math.abs(dy) < PHYSICS.dipoleWidthY * 0.6 && spatialFactorY > 0.5;
            } else {
                this.isTrapped = false;
            }
        } else {
            this.isTrapped = false;
        }

        // 3. User Mouse Interaction (Optical Tweezers effect)
        if (mouse.active) {
            const dx = this.x - mouse.x;
            const dy = this.y - mouse.y;
            const dist = Math.sqrt(dx * dx + dy * dy);
            
            if (dist < mouse.radius) {
                // Dipole trap force pulling/pushing atoms near cursor
                const forceFactor = (1 - dist / mouse.radius);
                // We'll make the cursor act as a strong attractive local optical tweezer trap
                this.vx -= (dx / dist) * forceFactor * 0.45;
                this.vy -= (dy / dist) * forceFactor * 0.45;
                
                // Add localized damping for trapped atoms near cursor
                this.vx *= 0.88;
                this.vy *= 0.88;
            }
        }

        // 4. Move Atom
        this.x += this.vx;
        this.y += this.vy;

        // 5. Boundary Collisions (re-inject or bounce)
        if (this.x < 0) { this.x = width; }
        if (this.x > width) { this.x = 0; }
        if (this.y < 0) { this.y = height; }
        if (this.y > height) { this.y = 0; }
    }

    draw() {
        ctx.beginPath();
        // Dynamic glow based on trapped status
        const gradient = ctx.createRadialGradient(
            this.x, this.y, 0,
            this.x, this.y, this.radius * (this.isTrapped ? 3 : 2)
        );
        
        if (this.isTrapped) {
            // Bright blue-green transition for trapped atoms in excitation mode
            gradient.addColorStop(0, '#ffffff');
            gradient.addColorStop(0.3, 'rgba(57, 255, 20, 1)');
            gradient.addColorStop(1, 'rgba(0, 242, 254, 0)');
        } else {
            // Soft green glow for free rubidium atoms
            gradient.addColorStop(0, 'rgba(255, 255, 255, 0.9)');
            gradient.addColorStop(0.4, 'rgba(57, 255, 20, 0.7)');
            gradient.addColorStop(1, 'rgba(57, 255, 20, 0)');
        }
        
        ctx.fillStyle = gradient;
        ctx.arc(this.x, this.y, this.radius * (this.isTrapped ? 3 : 2), 0, Math.PI * 2);
        ctx.fill();
    }
}

// --- Initialize Atoms ---
const atoms = [];
for (let i = 0; i < state.atomsCount; i++) {
    atoms.push(new Atom());
}

// --- Render Helper Functions ---

// Draw the optical cavity (mirrors and resonant standing wave light field)
function drawCavity() {
    if (!state.latticeActive) return;

    const cavityLength = rightMirrorX - leftMirrorX;
    
    // 1. Draw Intra-cavity Standing Wave Field
    const step = 3;
    ctx.lineWidth = 1.5;
    
    // Draw the continuous light intensity pattern along the cavity axis
    for (let x = leftMirrorX; x < rightMirrorX; x += step) {
        const xRelative = x - leftMirrorX;
        // Intensity profile: I(x) = I_0 * cos^2(k * x)
        const k = (state.cavityNodes * Math.PI) / cavityLength;
        const intensity = Math.pow(Math.cos(k * xRelative), 2);
        
        // Calculate vertical envelope (Gaussian beam waist profile)
        // Waist is smallest at the cavity center
        const xMid = leftMirrorX + cavityLength / 2;
        const z = (x - xMid) / (cavityLength / 2);
        const w_z = PHYSICS.dipoleWidthY * (1 + 0.3 * z * z); // beam waist expands slightly towards mirrors
        
        const alpha = intensity * (state.laserPower * 0.04) * 0.8;
        
        // Create vertical gradient representing the beam waist
        const beamGrad = ctx.createLinearGradient(x, cavityCenterY - w_z, x, cavityCenterY + w_z);
        beamGrad.addColorStop(0, 'rgba(0, 242, 254, 0)');
        beamGrad.addColorStop(0.5, `rgba(0, 242, 254, ${alpha})`);
        beamGrad.addColorStop(1, 'rgba(0, 242, 254, 0)');
        
        ctx.fillStyle = beamGrad;
        ctx.fillRect(x, cavityCenterY - w_z, step + 0.5, w_z * 2);
    }

    // Draw central hot-spots (antinodes) as glowing highlights
    for (let n = 0; n <= state.cavityNodes * 2; n++) {
        const antinodeX = leftMirrorX + (n * (cavityLength / (state.cavityNodes * 2)));
        
        // Glow circles at lattice sites
        const radGrad = ctx.createRadialGradient(
            antinodeX, cavityCenterY, 0,
            antinodeX, cavityCenterY, PHYSICS.dipoleWidthY * 0.4
        );
        radGrad.addColorStop(0, `rgba(0, 242, 254, ${state.laserPower * 0.08})`);
        radGrad.addColorStop(1, 'rgba(0, 242, 254, 0)');
        
        ctx.fillStyle = radGrad;
        ctx.beginPath();
        ctx.arc(antinodeX, cavityCenterY, PHYSICS.dipoleWidthY * 0.4, 0, Math.PI * 2);
        ctx.fill();
    }

    // 2. Draw Curved Cavity Mirrors
    drawMirror(leftMirrorX, cavityCenterY, true);
    drawMirror(rightMirrorX, cavityCenterY, false);
}

// Draw a single high-finesse spherical mirror
function drawMirror(x, y, isLeft) {
    const mirrorHeight = 150;
    const thickness = 14;
    const curvature = 20;
    
    ctx.beginPath();
    ctx.strokeStyle = 'rgba(255, 0, 127, 0.85)'; // Pink glow for mirrors
    ctx.lineWidth = 4;
    ctx.lineCap = 'round';
    
    // Draw mirror arc
    if (isLeft) {
        ctx.arc(x - curvature, y, mirrorHeight / 2, -Math.asin(mirrorHeight / (2 * mirrorHeight)), Math.asin(mirrorHeight / (2 * mirrorHeight)));
    } else {
        ctx.arc(x + curvature, y, mirrorHeight / 2, Math.PI - Math.asin(mirrorHeight / (2 * mirrorHeight)), Math.PI + Math.asin(mirrorHeight / (2 * mirrorHeight)));
    }
    
    // Glow shadow
    ctx.shadowBlur = 15;
    ctx.shadowColor = 'rgba(255, 0, 127, 0.8)';
    ctx.stroke();
    
    // Reset shadow
    ctx.shadowBlur = 0;
    
    // Draw backing substrate structure
    ctx.beginPath();
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.15)';
    ctx.lineWidth = thickness;
    
    if (isLeft) {
        ctx.moveTo(x - curvature - 8, y - mirrorHeight / 2 + 10);
        ctx.lineTo(x - curvature - 8, y + mirrorHeight / 2 - 10);
    } else {
        ctx.moveTo(x + curvature + 8, y - mirrorHeight / 2 + 10);
        ctx.lineTo(x + curvature + 8, y + mirrorHeight / 2 - 10);
    }
    ctx.stroke();
}

// Draw mouse optical tweezer cursor field if active
function drawMouseTweezer() {
    if (!mouse.active) return;
    
    const grad = ctx.createRadialGradient(
        mouse.x, mouse.y, 0,
        mouse.x, mouse.y, mouse.radius
    );
    grad.addColorStop(0, 'rgba(0, 242, 254, 0.08)');
    grad.addColorStop(0.5, 'rgba(0, 242, 254, 0.02)');
    grad.addColorStop(1, 'rgba(0, 242, 254, 0)');
    
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(mouse.x, mouse.y, mouse.radius, 0, Math.PI * 2);
    ctx.fill();

    // Small reticle target
    ctx.strokeStyle = 'rgba(0, 242, 254, 0.3)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.arc(mouse.x, mouse.y, 6, 0, Math.PI * 2);
    ctx.moveTo(mouse.x - 12, mouse.y);
    ctx.lineTo(mouse.x + 12, mouse.y);
    ctx.moveTo(mouse.x, mouse.y - 12);
    ctx.lineTo(mouse.x, mouse.y + 12);
    ctx.stroke();
}

// --- Main Animation Loop ---
function animate() {
    // Clear canvas with slight transparency trail for molecular physics aesthetics
    ctx.fillStyle = 'rgba(7, 11, 19, 0.25)';
    ctx.fillRect(0, 0, width, height);

    // Draw simulation components in back-to-front order
    drawCavity();
    drawMouseTweezer();
    
    // Update and draw atoms
    atoms.forEach(atom => {
        atom.update();
        atom.draw();
    });

    requestAnimationFrame(animate);
}

// Start simulation loop
animate();

// --- Control Panel Input Listeners ---

// 1. Temperature slider
const sliderTemp = document.getElementById('slider-temp');
const valTemp = document.getElementById('val-temp');
if (sliderTemp && valTemp) {
    sliderTemp.addEventListener('input', (e) => {
        state.temp = parseFloat(e.target.value);
        if (state.temp < 3) {
            valTemp.textContent = "Cryogenic (~μK)";
            valTemp.className = "val-display text-neon-green";
        } else if (state.temp < 7) {
            valTemp.textContent = "Slow Cooling";
            valTemp.className = "val-display text-neon-blue";
        } else {
            valTemp.textContent = "Thermal Drift";
            valTemp.className = "val-display text-neon-pink";
        }
    });
}

// 2. Laser Power slider
const sliderLaser = document.getElementById('slider-laser');
const valLaser = document.getElementById('val-laser');
if (sliderLaser && valLaser) {
    sliderLaser.addEventListener('input', (e) => {
        state.laserPower = parseFloat(e.target.value);
        if (state.laserPower === 0) {
            valLaser.textContent = "Off";
            valLaser.className = "val-display";
        } else if (state.laserPower < 4) {
            valLaser.textContent = "Low Intensity";
            valLaser.className = "val-display text-neon-blue";
        } else if (state.laserPower < 8) {
            valLaser.textContent = "Strong Field";
            valLaser.className = "val-display text-neon-blue";
        } else {
            valLaser.textContent = "Max Coupling";
            valLaser.className = "val-display text-neon-pink";
        }
    });
}

// 3. Cavity length slider (determines nodes)
const sliderCavity = document.getElementById('slider-cavity');
const valCavity = document.getElementById('val-cavity');
if (sliderCavity && valCavity) {
    sliderCavity.addEventListener('input', (e) => {
        state.cavityNodes = parseInt(e.target.value);
        valCavity.textContent = `${state.cavityNodes} Nodes`;
    });
}

// 4. Optical lattice toggle
const toggleTrap = document.getElementById('toggle-trap');
const valTrap = document.getElementById('val-trap');
if (toggleTrap && valTrap) {
    toggleTrap.addEventListener('change', (e) => {
        state.latticeActive = e.target.checked;
        if (state.latticeActive) {
            valTrap.textContent = "Active";
            valTrap.className = "val-display text-neon-blue";
        } else {
            valTrap.textContent = "Disabled";
            valTrap.className = "val-display text-neon-dark";
        }
    });
}

// 5. Reset button
const btnReset = document.getElementById('btn-reset');
if (btnReset) {
    btnReset.addEventListener('click', () => {
        atoms.forEach(atom => atom.reset());
        // Quick visual explosion/implosion indicator
        ctx.fillStyle = 'rgba(0, 242, 254, 0.4)';
        ctx.fillRect(0, 0, width, height);
    });
}

// --- Sticky Nav and Active Link Indicator ---
const sections = document.querySelectorAll('section');
const navLinks = document.querySelectorAll('.nav-link');

window.addEventListener('scroll', () => {
    let current = '';
    
    sections.forEach(section => {
        const sectionTop = section.offsetTop;
        const sectionHeight = section.clientHeight;
        if (window.scrollY >= (sectionTop - 150)) {
            current = section.getAttribute('id');
        }
    });

    navLinks.forEach(link => {
        link.classList.remove('active');
        if (link.getAttribute('href').slice(1) === current) {
            link.classList.add('active');
        }
    });
});

// --- Mobile Navigation Toggle ---
const menuToggle = document.getElementById('menu-toggle');
const navMenu = document.getElementById('nav-menu');

if (menuToggle && navMenu) {
    menuToggle.addEventListener('click', () => {
        menuToggle.classList.toggle('active');
        navMenu.classList.toggle('active');
    });

    // Close menu when clicking link
    navLinks.forEach(link => {
        link.addEventListener('click', () => {
            menuToggle.classList.remove('active');
            navMenu.classList.remove('active');
        });
    });
}
