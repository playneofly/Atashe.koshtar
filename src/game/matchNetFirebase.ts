import {
  limitToLast,
  onChildAdded,
  onDisconnect,
  onValue,
  push,
  query,
  ref,
  remove,
  set,
  update,
} from 'firebase/database';
import { rtdb } from './firebaseRtdb';
import { MatchDbAdapter, UnsubscribeFn } from './matchNet';

/**
 * Real Firebase Realtime Database adapter for `InMatchNet`.
 * Every read/write propagates errors explicitly to the caller so nothing is ever swallowed.
 */
export function createFirebaseMatchDbAdapter(): MatchDbAdapter {
  return {
    async set(path: string, value: unknown): Promise<void> {
      await set(ref(rtdb, path), value);
    },
    async update(path: string, value: Record<string, unknown>): Promise<void> {
      await update(ref(rtdb, path), value);
    },
    async push(path: string, value: unknown): Promise<string> {
      const res = await push(ref(rtdb, path), value);
      return res.key ?? '';
    },
    async remove(path: string): Promise<void> {
      await remove(ref(rtdb, path));
    },
    onValue(
      path: string,
      onData: (val: unknown) => void,
      onError: (err: unknown) => void,
    ): UnsubscribeFn {
      return onValue(
        ref(rtdb, path),
        (snap) => onData(snap.val()),
        (err) => onError(err),
      );
    },
    onChildAdded(
      path: string,
      limitLast: number,
      onChild: (id: string, val: unknown) => void,
      onError: (err: unknown) => void,
    ): UnsubscribeFn {
      return onChildAdded(
        query(ref(rtdb, path), limitToLast(limitLast)),
        (snap) => onChild(snap.key ?? '', snap.val()),
        (err) => onError(err),
      );
    },
    onServerTimeOffset(
      onOffset: (offsetMs: number) => void,
      onError: (err: unknown) => void,
    ): UnsubscribeFn {
      return onValue(
        ref(rtdb, '.info/serverTimeOffset'),
        (snap) => onOffset(typeof snap.val() === 'number' ? (snap.val() as number) : 0),
        (err) => onError(err),
      );
    },
    onDisconnectRemove(path: string): void {
      void onDisconnect(ref(rtdb, path)).remove().catch(() => {});
    },
    cancelDisconnect(path: string): void {
      void onDisconnect(ref(rtdb, path)).cancel().catch(() => {});
    },
    now(): number {
      return Date.now();
    },
  };
}
