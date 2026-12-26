import React, { useEffect, useRef } from 'react';
import { ArenaMapData, MinimapBlip } from '../game/types';

interface MinimapProps {
  map: ArenaMapData | null;
  blips: MinimapBlip[];
  playerX: number;
  playerZ: number;
  playerYaw: number;
  bombPlanted?: boolean;
}

export function Minimap({ map, blips, playerX, playerZ, playerYaw, bombPlanted = false }: MinimapProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || !map) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const size = canvas.width;
    const half = map.halfSize;
    const scale = size / (half * 2 + 2);
    const toX = (wx: number) => size * 0.5 + wx * scale;
    const toY = (wz: number) => size * 0.5 + wz * scale;

    ctx.clearRect(0, 0, size, size);
    ctx.fillStyle = map.id === 'desert' ? '#F0D5A8' : map.id === 'industrial' ? '#B0BEC5' : '#E8D5B0';
    ctx.fillRect(0, 0, size, size);

    ctx.strokeStyle = 'rgba(26,24,32,0.09)';
    ctx.lineWidth = 1;
    for (let g = -24; g <= 24; g += 12) {
      ctx.beginPath();
      ctx.moveTo(toX(g), 0);
      ctx.lineTo(toX(g), size);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(0, toY(g));
      ctx.lineTo(size, toY(g));
      ctx.stroke();
    }

    // Ramps
    ctx.fillStyle = '#6B7E91';
    for (const r of map.ramps) {
      ctx.fillRect(toX(r.minX), toY(r.minZ), (r.maxX - r.minX) * scale, (r.maxZ - r.minZ) * scale);
    }

    // Solid map structures
    for (const b of map.solids) {
      if (b.kind === 'wall') ctx.fillStyle = '#57606F';
      else if (b.kind === 'bridge') ctx.fillStyle = '#2E8B99';
      else if (b.kind === 'building') ctx.fillStyle = '#D98C3E';
      else if (b.kind === 'container') ctx.fillStyle = '#C0392B';
      else ctx.fillStyle = '#B87333';

      ctx.fillRect(toX(b.minX), toY(b.minZ), (b.maxX - b.minX) * scale, (b.maxZ - b.minZ) * scale);
    }

    // Bomb site A ring
    const bx = toX(map.bombSite.x);
    const by = toY(map.bombSite.z);
    const br = Math.max(6, map.bombSite.radius * scale);
    ctx.strokeStyle = bombPlanted ? '#FF3838' : '#FFD54F';
    ctx.fillStyle = bombPlanted ? 'rgba(255, 56, 56, 0.35)' : 'rgba(255, 213, 79, 0.25)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(bx, by, br, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#1A1820';
    ctx.font = 'bold 8px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('A', bx, by + 0.5);

    // Allies (Blue) & Spotted Enemies / Decoys (Red)
    for (const blip of blips) {
      if (blip.isPlayer || !blip.alive) continue;
      if (blip.team === 'blue') {
        ctx.fillStyle = '#4FC3F7';
        ctx.strokeStyle = '#1A1820';
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.arc(toX(blip.x), toY(blip.z), 3.3, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      } else if (blip.spotted || blip.isDecoy) {
        ctx.fillStyle = blip.isDecoy ? '#FF9F43' : '#FF3838';
        ctx.strokeStyle = '#1A1820';
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.arc(toX(blip.x), toY(blip.z), 3.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }
    }

    // Player heading chevron
    const px = toX(playerX);
    const py = toY(playerZ);
    ctx.save();
    ctx.translate(px, py);
    ctx.rotate(-playerYaw);
    ctx.fillStyle = 'rgba(46, 213, 115, 0.28)';
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(-10, -18);
    ctx.lineTo(10, -18);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = '#2ED573';
    ctx.strokeStyle = '#1A1820';
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.moveTo(0, -6.5);
    ctx.lineTo(4.8, 4.5);
    ctx.lineTo(0, 2.2);
    ctx.lineTo(-4.8, 4.5);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }, [map, blips, playerX, playerZ, playerYaw, bombPlanted]);

  return (
    <div className="comic-box rounded-2xl overflow-hidden bg-[#E8D5B0] w-[86px] h-[86px] sm:w-[112px] sm:h-[112px] shrink-0">
      <canvas ref={canvasRef} width={120} height={120} className="w-full h-full block" aria-label="نقشه کوچک" />
    </div>
  );
}
