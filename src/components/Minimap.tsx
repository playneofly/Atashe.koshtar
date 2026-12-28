import React, { useEffect, useRef } from 'react';
import { ArenaMapData, MinimapBlip } from '../game/types';

interface MinimapProps {
  map: ArenaMapData | null;
  blips: MinimapBlip[];
  playerX: number;
  playerZ: number;
  playerYaw: number;
  bombPlanted?: boolean;
  plantedSiteId?: 'A' | 'B' | null;
  bombDropped?: boolean;
  bombPos?: { x: number; z: number } | null;
}

export function Minimap({
  map,
  blips,
  playerX,
  playerZ,
  playerYaw,
  bombPlanted = false,
  plantedSiteId = null,
  bombDropped = false,
  bombPos = null,
}: MinimapProps) {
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
    ctx.fillStyle =
      map.id === 'nightport'
        ? '#1C2636'
        : map.id === 'karvansara'
          ? '#E7C58D'
          : map.id === 'desert'
            ? '#F0D5A8'
            : map.id === 'industrial'
              ? '#B0BEC5'
              : '#E8D5B0';
    ctx.fillRect(0, 0, size, size);

    // Night Port ocean apron along east edge behind ship deck
    if (map.id === 'nightport') {
      ctx.fillStyle = '#0D223D';
      ctx.fillRect(toX(38), 0, size - toX(38), size);
      // Ship hull silhouette around Bomb Site A
      ctx.fillStyle = '#2A3B4C';
      ctx.fillRect(toX(39), toY(-24), (map.halfSize - 37) * scale, 48 * scale);
      ctx.strokeStyle = '#38BDF8';
      ctx.lineWidth = 1;
      ctx.strokeRect(toX(39), toY(-22), 12 * scale, 44 * scale);
    }

    ctx.strokeStyle = map.id === 'nightport' ? 'rgba(148,197,255,0.12)' : 'rgba(26,24,32,0.09)';
    ctx.lineWidth = 1;
    const gridStep = half > 40 ? 18 : 12;
    for (let g = -Math.floor(half / gridStep) * gridStep; g <= half; g += gridStep) {
      ctx.beginPath();
      ctx.moveTo(toX(g), 0);
      ctx.lineTo(toX(g), size);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(0, toY(g));
      ctx.lineTo(size, toY(g));
      ctx.stroke();
    }

    // Sunken Site B Reservoir & Underground Qanat Tunnel overlays (Karvansara)
    if (map.reservoirBounds) {
      const rb = map.reservoirBounds;
      ctx.fillStyle = 'rgba(78, 59, 41, 0.38)';
      ctx.fillRect(toX(rb.minX), toY(rb.minZ), (rb.maxX - rb.minX) * scale, (rb.maxZ - rb.minZ) * scale);
      ctx.strokeStyle = '#6D4C2F';
      ctx.lineWidth = 1.2;
      ctx.strokeRect(toX(rb.minX), toY(rb.minZ), (rb.maxX - rb.minX) * scale, (rb.maxZ - rb.minZ) * scale);
    }
    if (map.qanatSegments && map.qanatSegments.length > 0) {
      ctx.save();
      ctx.fillStyle = 'rgba(15, 76, 92, 0.28)';
      ctx.strokeStyle = '#1E88A8';
      ctx.lineWidth = 1;
      ctx.setLineDash([2.5, 2]);
      for (const seg of map.qanatSegments) {
        ctx.fillRect(toX(seg.minX), toY(seg.minZ), (seg.maxX - seg.minX) * scale, (seg.maxZ - seg.minZ) * scale);
        ctx.strokeRect(toX(seg.minX), toY(seg.minZ), (seg.maxX - seg.minX) * scale, (seg.maxZ - seg.minZ) * scale);
      }
      ctx.restore();
    }

    // Ramps / Stairs
    ctx.fillStyle = '#6B7E91';
    for (const r of map.ramps) {
      ctx.fillRect(toX(r.minX), toY(r.minZ), (r.maxX - r.minX) * scale, (r.maxZ - r.minZ) * scale);
    }

    // Solid map structures (skip terrain base ground slabs & subtle tint for walkable roof ring)
    for (const b of map.solids) {
      if (b.kind === 'ground') continue;
      if (b.id.startsWith('kv-roof-') && !b.id.includes('par')) {
        ctx.fillStyle = 'rgba(196, 149, 86, 0.42)';
      } else if (b.id.startsWith('np-tunnel-ceil')) {
        ctx.fillStyle = 'rgba(56, 189, 248, 0.22)';
      } else if (b.id.startsWith('np-catwalk') || b.id.startsWith('np-crane-bridge') || b.id.startsWith('np-overlook')) {
        ctx.fillStyle = 'rgba(56, 189, 248, 0.5)';
      } else if (b.kind === 'wall') ctx.fillStyle = map.id === 'nightport' ? '#475569' : '#57606F';
      else if (b.kind === 'bridge') ctx.fillStyle = '#2E8B99';
      else if (b.kind === 'building') ctx.fillStyle = map.id === 'nightport' ? '#64748B' : '#D98C3E';
      else if (b.kind === 'container') ctx.fillStyle = map.id === 'nightport' ? '#E65100' : '#C0392B';
      else ctx.fillStyle = map.id === 'nightport' ? '#94A3B8' : '#B87333';

      ctx.fillRect(toX(b.minX), toY(b.minZ), (b.maxX - b.minX) * scale, (b.maxZ - b.minZ) * scale);
    }

    if (map.id === 'karvansara') {
      // Dry octagonal turquoise courtyard fountain at center
      ctx.fillStyle = '#2E8B99';
      ctx.beginPath();
      ctx.arc(toX(0), toY(0), Math.max(3, 3.0 * scale), 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#DFBA83';
      ctx.beginPath();
      ctx.arc(toX(0), toY(0), Math.max(1.5, 1.3 * scale), 0, Math.PI * 2);
      ctx.fill();
    }

    // Bomb Sites A & B rings
    for (const site of map.bombSites) {
      const bx = toX(site.x);
      const by = toY(site.z);
      const br = Math.max(6, site.radius * scale);
      const isPlantedHere = bombPlanted && (plantedSiteId ? plantedSiteId === site.id : site.id === 'A');
      ctx.strokeStyle = isPlantedHere ? '#FF3838' : site.id === 'A' ? '#FF7675' : '#FF9F43';
      ctx.fillStyle = isPlantedHere
        ? 'rgba(255, 56, 56, 0.38)'
        : site.id === 'A'
          ? 'rgba(255, 118, 117, 0.22)'
          : 'rgba(255, 159, 67, 0.24)';
      ctx.lineWidth = isPlantedHere ? 2.4 : 1.8;
      ctx.beginPath();
      ctx.arc(bx, by, br, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#1A1820';
      ctx.font = 'bold 8px sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(site.id, bx, by + 0.5);
    }

    // Dropped or Planted C4 Bomb marker
    if ((bombDropped || bombPlanted) && bombPos) {
      const mx = toX(bombPos.x);
      const my = toY(bombPos.z);
      ctx.fillStyle = bombPlanted ? '#FF3838' : '#FFD54F';
      ctx.strokeStyle = '#1A1820';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(mx, my - 4.5);
      ctx.lineTo(mx + 4.5, my);
      ctx.lineTo(mx, my + 4.5);
      ctx.lineTo(mx - 4.5, my);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }

    // Allies (Blue) & Spotted Enemies / Decoys (Red)
    for (const blip of blips) {
      if (blip.isPlayer || !blip.alive) continue;
      const bx = toX(blip.x);
      const by = toY(blip.z);
      if (blip.team === 'blue') {
        ctx.fillStyle = '#4FC3F7';
        ctx.strokeStyle = '#1A1820';
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.arc(bx, by, 3.3, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      } else if (blip.spotted || blip.isDecoy) {
        ctx.fillStyle = blip.isDecoy ? '#FF9F43' : '#FF3838';
        ctx.strokeStyle = '#1A1820';
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.arc(bx, by, 3.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }
      if (blip.isCarrier && !bombPlanted) {
        ctx.fillStyle = '#FFD54F';
        ctx.strokeStyle = '#1A1820';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.arc(bx + 3.2, by - 3.2, 2.2, 0, Math.PI * 2);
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
  }, [map, blips, playerX, playerZ, playerYaw, bombPlanted, plantedSiteId, bombDropped, bombPos]);

  return (
    <div className="rounded-full overflow-hidden border-2 border-white/45 bg-[#12161C]/80 shadow-[0_2px_10px_rgba(0,0,0,0.45)] w-[70px] h-[70px] sm:w-[90px] sm:h-[90px] shrink-0">
      <canvas ref={canvasRef} width={112} height={112} className="w-full h-full block" aria-label="رادار نقشه" />
    </div>
  );
}
