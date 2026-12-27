import { NetDebugStats } from '../game/onlineTypes';

interface NetDebugOverlayProps {
  stats: NetDebugStats | null;
}

export function NetDebugOverlay({ stats }: NetDebugOverlayProps) {
  if (!stats) return null;

  const connLabel =
    stats.connectionType === 'webrtc'
      ? 'P2P'
      : stats.connectionType === 'relay'
        ? 'RELAY'
        : stats.connectionType === 'host'
          ? 'HOST'
          : 'SYNC';

  const connColor =
    stats.connectionType === 'webrtc' || stats.connectionType === 'host'
      ? 'text-emerald-300'
      : stats.connectionType === 'relay'
        ? 'text-amber-300'
        : 'text-sky-300';

  return (
    <div
      dir="ltr"
      data-testid="net-debug-overlay"
      className="pointer-events-none fixed top-2 right-2 z-50 select-none rounded-md border border-white/15 bg-black/65 px-2.5 py-1.5 font-mono text-[10px] leading-tight text-white/90 backdrop-blur-sm"
    >
      <div className="flex items-center gap-2">
        <span className={`font-bold ${connColor}`}>{connLabel}</span>
        <span>PING {stats.pingMs}ms</span>
        <span>FPS {stats.fps}</span>
      </div>
      <div className="mt-0.5 flex items-center gap-2 text-white/75">
        <span>SNAP {stats.snapshotsPerSec}/s</span>
        <span>
          {stats.lastSnapshotBytes}B{stats.lastDeltaFull ? ' (K)' : ' (Δ)'}
        </span>
        {stats.avgSnapshotBytes > 0 && <span>AVG {stats.avgSnapshotBytes}B</span>}
        {stats.droppedPackets > 0 && (
          <span className="text-rose-300">DROP {stats.droppedPackets}</span>
        )}
      </div>
    </div>
  );
}
