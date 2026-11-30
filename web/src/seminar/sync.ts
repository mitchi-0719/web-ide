import { useCallback, useEffect, useRef, useState } from "react";

export interface SeminarFile {
  path: string;
  lesson: string;
  exercise: string;
  name: string;
}

export interface SeminarSession {
  token: string;
  files: SeminarFile[];
}

interface DiskFile {
  content: string;
  revision: string;
}

interface SyncedFile extends DiskFile {
  value: string;
  dirty: boolean;
}

const endpoint = `${import.meta.env.BASE_URL}api/seminar`;
const stamp = (message: string) =>
  `${message} ${new Date().toLocaleTimeString("ja-JP", { hour: "2-digit", minute: "2-digit", second: "2-digit" })}`;

async function readDisk(path: string): Promise<DiskFile> {
  const response = await fetch(`${endpoint}/file?path=${encodeURIComponent(path)}`, { cache: "no-store" });
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  return response.json();
}

export function useSeminarSession(enabled: boolean) {
  const [session, setSession] = useState<SeminarSession>();
  useEffect(() => {
    if (!enabled) { setSession(undefined); return; }
    let active = true;
    fetch(`${endpoint}/session`, { cache: "no-store" })
      .then((response) => {
        if (!response.ok) throw new Error(`HTTP ${response.status}`);
        return response.json();
      })
      .then((value) => { if (active) setSession(value); })
      .catch(() => { if (active) setSession(undefined); });
    return () => { active = false; };
  }, [enabled]);
  return session;
}

/** Sync a chosen set of seminar source files. The disk wins a revision conflict. */
export function useSyncedSeminarFiles(
  session: SeminarSession | undefined,
  paths: string[],
  onLoad: (files: Record<string, string>) => void,
  onDiskChange: (path: string, content: string) => void,
) {
  const [status, setStatus] = useState("");
  const files = useRef(new Map<string, SyncedFile>());
  const timers = useRef(new Map<string, number>());
  const saving = useRef(new Map<string, Promise<boolean>>());
  const generation = useRef(0);
  const pathsKey = paths.join("\n");
  const callbacks = useRef({ onLoad, onDiskChange });
  callbacks.current = { onLoad, onDiskChange };

  const acceptDisk = useCallback((path: string, disk: DiskFile, message: string) => {
    if (!files.current.has(path)) return;
    window.clearTimeout(timers.current.get(path));
    timers.current.delete(path);
    files.current.set(path, { ...disk, value: disk.content, dirty: false });
    callbacks.current.onDiskChange(path, disk.content);
    setStatus(stamp(message));
  }, []);

  const save = useCallback((path: string): Promise<boolean> => {
    if (!session) return Promise.resolve(false);
    window.clearTimeout(timers.current.get(path));
    timers.current.delete(path);
    const running = saving.current.get(path);
    if (running) return running;
    const work = async () => {
      const entry = files.current.get(path);
      if (!entry) return false;
      while (entry.dirty) {
        const content = entry.value;
        const revision = entry.revision;
        setStatus("ディスクへ保存中");
        try {
          const response = await fetch(`${endpoint}/file`, {
            method: "PUT",
            headers: { "Content-Type": "application/json", "X-Seminar-Token": session.token },
            body: JSON.stringify({ path, content, revision }),
          });
          if (response.status === 409) {
            const conflict = (await response.json()) as Partial<DiskFile>;
            const disk = typeof conflict.content === "string" && typeof conflict.revision === "string"
              ? conflict as DiskFile : await readDisk(path);
            if (files.current.get(path) === entry) acceptDisk(path, disk, "競合: ディスク版を優先");
            return false;
          }
          if (!response.ok) throw new Error(`HTTP ${response.status}`);
          const saved = (await response.json()) as { revision: string };
          if (files.current.get(path) !== entry) return false;
          entry.revision = saved.revision;
          entry.dirty = entry.value !== content;
          if (!entry.dirty) setStatus(stamp("保存済み"));
        } catch {
          if (files.current.get(path) === entry) setStatus("保存失敗: 接続を確認してください");
          return false;
        }
      }
      return true;
    };
    const pending = work().finally(() => saving.current.delete(path));
    saving.current.set(path, pending);
    return pending;
  }, [session, acceptDisk]);

  useEffect(() => {
    const current = ++generation.current;
    for (const timer of timers.current.values()) window.clearTimeout(timer);
    timers.current.clear();
    files.current.clear();
    if (!session || !pathsKey) return;
    const selected = pathsKey.split("\n");
    setStatus("ディスクから読み込み中");
    void Promise.all(selected.map(async (path) => [path, await readDisk(path)] as const))
      .then((loaded) => {
        if (generation.current !== current) return;
        const content: Record<string, string> = {};
        for (const [path, disk] of loaded) {
          files.current.set(path, { ...disk, value: disk.content, dirty: false });
          content[path] = disk.content;
        }
        callbacks.current.onLoad(content);
        setStatus(stamp("同期済み"));
      })
      .catch(() => { if (generation.current === current) setStatus("読み込み失敗: 接続を確認してください"); });
    return () => { ++generation.current; };
  }, [session, pathsKey]);

  useEffect(() => {
    if (!session || !pathsKey) return;
    let active = true;
    const poll = async () => {
      if (!active || document.visibilityState === "hidden") return;
      for (const path of pathsKey.split("\n")) {
        if (saving.current.has(path)) continue;
        try {
          const disk = await readDisk(path);
          const entry = files.current.get(path);
          if (!active || !entry || files.current.get(path) !== entry || entry.revision === disk.revision) continue;
          acceptDisk(path, disk, entry.dirty ? "競合: ディスク版を優先" : "外部変更を反映");
        } catch { if (active) setStatus("同期失敗: 接続を確認してください"); }
      }
    };
    const interval = window.setInterval(() => { void poll(); }, 3000);
    window.addEventListener("focus", poll);
    return () => { active = false; window.clearInterval(interval); window.removeEventListener("focus", poll); };
  }, [session, pathsKey, acceptDisk]);

  useEffect(() => {
    const beforeUnload = (event: BeforeUnloadEvent) => {
      if ([...files.current.values()].some((entry) => entry.dirty)) event.preventDefault();
    };
    window.addEventListener("beforeunload", beforeUnload);
    return () => window.removeEventListener("beforeunload", beforeUnload);
  }, []);

  const change = useCallback((path: string, content: string) => {
    const entry = files.current.get(path);
    if (!entry) return;
    entry.value = content;
    entry.dirty = true;
    setStatus("未保存");
    window.clearTimeout(timers.current.get(path));
    timers.current.set(path, window.setTimeout(() => { void save(path); }, 600));
  }, [save]);

  const saveNow = useCallback(async () => {
    await Promise.all([...files.current.keys()].map(save));
    return ![...files.current.values()].some((entry) => entry.dirty);
  }, [save]);

  useEffect(() => () => {
    for (const timer of timers.current.values()) window.clearTimeout(timer);
    for (const path of files.current.keys()) void save(path);
  }, [save]);

  return { status, change, saveNow };
}
