/**
 * PLATFORM LAYER: browser-to-browser connections using PeerJS (WebRTC).
 *
 * The host opens a room with a short code; the guest connects to that code.
 * PeerJS's free public server only introduces the two browsers; after that
 * they talk directly. Free STUN servers help them find each other. Some strict
 * networks don't allow that; then everything goes through our own server (relay.ts).
 * That's also how it goes for everyone who hides their internet address (the usual setting): no PeerJS at all then.
 *
 * Two channels per connection:
 *  - reliable + ordered (PeerJS's own): lobby, chat, anything that must arrive
 *  - fast (unordered, never resent): inputs. A lost packet is simply skipped
 *    instead of holding up everything behind it. The next packet repeats what was in it anyway.
 *
 * The rest of the game only sees `NetLink` (send messages / receive messages),
 * so a desktop build or a dedicated server can swap this file out.
 */
import Peer, { type DataConnection } from 'peerjs';
import { hidesAddress } from './comfort.ts';
import { joinRelay, openRelay, type RelayHost } from './relay.ts';

const ID_PREFIX = 'duelbound-room-';
const CODE_LETTERS = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'; // no 0/O, 1/I/L mix-ups
const CODE_LENGTH = 5;

/** A two-way message pipe to the other player. */
export interface NetLink {
  /** Guaranteed to arrive, in order. */
  send(msg: unknown): void;
  /** Fast but may be lost or arrive out of order (falls back to `send` if unavailable). */
  sendFast(msg: unknown): void;
  close(): void;
  readonly open: boolean;
  /** `fast` = it came over the fast (lossy) channel. */
  onMessage: (msg: unknown, fast: boolean) => void;
  onClose: () => void;
}

/** Byte counters for the network overlay. */
export const netBytes = { in: 0, out: 0 };

// Both sides create this channel with the same fixed id, so no extra handshake is needed.
const FAST_CHANNEL_ID = 50;

class PeerLink implements NetLink {
  onMessage: (msg: unknown, fast: boolean) => void = () => {};
  onClose: () => void = () => {};
  private closed = false;
  private conn: DataConnection;
  private fast: RTCDataChannel | null = null;

  constructor(conn: DataConnection) {
    this.conn = conn;
    conn.on('data', (d) => this.onMessage(d, false));
    try {
      const ch = conn.peerConnection?.createDataChannel('duelbound-fast', { negotiated: true, id: FAST_CHANNEL_ID, ordered: false, maxRetransmits: 0 });
      if (ch) {
        ch.onmessage = (e) => {
          netBytes.in += (e.data as string).length;
          try {
            this.onMessage(JSON.parse(e.data as string), true);
          } catch {
            /* ignore a garbled packet */
          }
        };
        this.fast = ch;
      }
    } catch {
      this.fast = null; // older browser: everything goes over the reliable channel
    }
    const closed = () => {
      if (this.closed) return;
      this.closed = true;
      this.onClose();
    };
    conn.on('close', closed);
    conn.on('error', closed);
    // Also notice if the underlying connection dies without a clean close.
    conn.peerConnection?.addEventListener('connectionstatechange', () => {
      // ('disconnected' only means "a few packets went missing": it nearly always comes back by itself.)
      const s = conn.peerConnection?.connectionState;
      if (s === 'failed' || s === 'closed') closed();
    });
  }
  get open(): boolean {
    return !this.closed && this.conn.open;
  }
  send(msg: unknown): void {
    if (this.open) this.conn.send(msg);
  }
  sendFast(msg: unknown): void {
    if (!this.open) return;
    if (this.fast?.readyState === 'open') {
      const text = JSON.stringify(msg);
      netBytes.out += text.length;
      try {
        this.fast.send(text);
        return;
      } catch {
        /* too big or channel busy: use the reliable one */
      }
    }
    this.conn.send(msg);
  }
  close(): void {
    this.closed = true;
    this.fast?.close();
    this.conn.close();
  }
}

function makeCode(): string {
  return [...crypto.getRandomValues(new Uint32Array(CODE_LENGTH))].map((n) => CODE_LETTERS[n % CODE_LETTERS.length]).join(''); // (can't be guessed from the last one)
}

/** A random secret (for letting the same guest back in). */
export function makeKey(): string {
  return crypto.randomUUID();
}

export function normalizeCode(code: string): string {
  return code.trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
}

/** A hosted room. New guests arrive through `onGuest`: directly, or through our server if that doesn't work for them. */
export class HostRoom {
  readonly code: string;
  /** `key` = what a returning guest was given earlier (or ''). */
  onGuest: (link: NetLink, key: string) => void = () => {};
  private peer: Peer | null; // null = only through the server
  private relay: RelayHost | null = null;

  private constructor(peer: Peer | null, code: string) {
    this.peer = peer;
    this.code = code;
    if (!peer) return;
    peer.on('connection', (conn) => {
      const key = String((conn.metadata as { key?: unknown } | undefined)?.key ?? '');
      conn.on('open', () => this.onGuest(new PeerLink(conn), key));
    });
    // Lost the signalling server (not the guest): quietly reconnect so rejoins still work.
    peer.on('disconnected', () => {
      if (!peer.destroyed) peer.reconnect();
    });
  }

  /** Open a room with this code, or a fresh random one (retries if it's taken). */
  static async create(fixedCode?: string): Promise<HostRoom> {
    for (let attempt = 0; attempt < 5; attempt++) {
      const code = fixedCode ?? makeCode();
      try {
        const room = new HostRoom(!fixedCode && hidesAddress() ? null : await openPeer(ID_PREFIX + code), code);
        // (ranked rooms have a fixed code, and their own way through the server)
        if (!fixedCode) room.relay = await openRelay(code, (link, key) => room.onGuest(link, key), !room.peer);
        if (fixedCode || room.peer || room.relay) return room;
      } catch (err) {
        if ((err as { type?: string }).type !== 'unavailable-id') throw friendlyError(err);
      }
    }
    throw new Error('Could not create a room. Please try again.');
  }

  close(): void {
    this.relay?.close();
    this.peer?.destroy();
  }
}

/** A guest's connection: keeps its own PeerJS identity so it can rejoin after a drop. */
export class GuestPeer {
  private peer: Peer | null = null;
  /** Friendly rooms: go through the server (we hide our address, or a direct connection didn't work). */
  viaServer = hidesAddress();

  /** Connect to a room code. Rejects with a readable message on failure. */
  async join(code: string, timeoutMs = 12000, key = ''): Promise<NetLink> {
    if (this.viaServer) return joinRelay(normalizeCode(code), key, timeoutMs);
    if (!this.peer || this.peer.destroyed) this.peer = await openPeer();
    if (this.peer.disconnected) this.peer.reconnect();
    const peer = this.peer;
    return new Promise<NetLink>((resolve, reject) => {
      const conn = peer.connect(ID_PREFIX + normalizeCode(code), { reliable: true, serialization: 'json', metadata: { key } });
      const timer = window.setTimeout(() => {
        cleanup();
        conn.close();
        reject(new Error('Could not connect. The room may be gone.'));
      }, timeoutMs);
      const onError = (err: unknown) => {
        cleanup();
        reject(friendlyError(err));
      };
      const cleanup = () => {
        window.clearTimeout(timer);
        peer.off('error', onError);
      };
      peer.on('error', onError);
      conn.on('open', () => {
        cleanup();
        resolve(new PeerLink(conn));
      });
    });
  }

  close(): void {
    this.peer?.destroy();
    this.peer = null;
  }
}

/** Free servers that tell each browser its own public address (nothing of the game goes through them). */
const OPTIONS = { config: { iceServers: [{ urls: ['stun:stun.cloudflare.com:3478', 'stun:stun.l.google.com:19302'] }] } };

function openPeer(id?: string): Promise<Peer> {
  return new Promise((resolve, reject) => {
    const peer = id ? new Peer(id, OPTIONS) : new Peer(OPTIONS);
    const onError = (err: unknown) => {
      peer.destroy();
      reject(err);
    };
    peer.once('open', () => {
      peer.off('error', onError);
      resolve(peer);
    });
    peer.once('error', onError);
  });
}

function friendlyError(err: unknown): Error {
  const type = (err as { type?: string })?.type;
  switch (type) {
    case 'peer-unavailable':
      return new Error('No room with that code. Check the code and try again.');
    case 'network':
    case 'server-error':
    case 'socket-error':
    case 'socket-closed':
      return new Error('Could not reach the matchmaking server. Check your internet connection.');
    case 'browser-incompatible':
      return new Error('This browser does not support online play (WebRTC).');
    default:
      return new Error('Could not connect: ' + ((err as Error)?.message ?? String(err)));
  }
}
