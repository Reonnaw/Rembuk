import { AppError } from "@/lib/errors";
import type { StudioStore, TableName, Tables } from "./types";

/** `update` must be atomic: two tabs share the same data. */
export interface KeyValue {
  get<V>(key: string): Promise<V | undefined>;
  update<V>(key: string, change: (value: V | undefined) => V): Promise<void>;
}

export function memoryKeyValue(): KeyValue {
  const map = new Map<string, unknown>();
  return {
    get: async <V>(key: string) => structuredClone(map.get(key)) as V | undefined,
    update: async <V>(key: string, change: (value: V | undefined) => V) => {
      map.set(key, change(structuredClone(map.get(key)) as V | undefined));
    },
  };
}

const settled = <V>(request: IDBRequest<V>) =>
  new Promise<V>((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });

export function browserKeyValue(): KeyValue {
  let db: Promise<IDBDatabase> | undefined;
  const open = () => {
    db ??= (() => {
      const request = indexedDB.open("rembuk", 1);
      request.onupgradeneeded = () => request.result.createObjectStore("kv");
      return settled(request);
    })();
    return db;
  };
  return {
    async get(key) {
      return settled((await open()).transaction("kv").objectStore("kv").get(key));
    },
    async update(key, change) {
      const tx = (await open()).transaction("kv", "readwrite");
      const kv = tx.objectStore("kv");
      const done = new Promise<void>((resolve, reject) => {
        tx.oncomplete = () => resolve();
        tx.onabort = () => reject(tx.error ?? new AppError((t) => t.browserSave));
      });
      kv.put(change(await settled(kv.get(key))), key);
      await done;
    },
  };
}

type Data = { [T in TableName]?: Tables[T][] };

const matches = (row: object, where: object = {}) =>
  Object.entries(where).every(([key, value]) => row[key as keyof typeof row] === value);

function toDataUrl(blob: Blob) {
  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result as string);
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(blob);
  });
}

export function createLocalStore(kv: KeyValue, userId = "demo"): StudioStore {
  const rows = async <T extends TableName>(table: T) =>
    ((await kv.get<Data>("data"))?.[table] ?? []) as Tables[T][];

  const readImage = async (path: string) => {
    const blob = await kv.get<Blob>(path);
    if (!blob) throw new AppError((t) => t.fileMissing);
    return blob;
  };

  return {
    async list(table, where) {
      return (await rows(table)).filter((row) => matches(row, where));
    },
    async get(table, id) {
      return (await rows(table)).find((row) => row.id === id) ?? null;
    },
    async insert(table, row) {
      const full = {
        id: crypto.randomUUID(),
        ...row,
        user_id: userId,
        created_at: new Date().toISOString(),
      } as unknown as Tables[typeof table];
      await kv.update<Data>("data", (data = {}) => ({
        ...data,
        [table]: [...(data[table] ?? []), full],
      }));
      return full;
    },
    async update(table, id, patch, expect) {
      let result: Tables[typeof table] | null = null;
      await kv.update<Data>("data", (data = {}) => ({
        ...data,
        [table]: (data[table] ?? []).map((row) => {
          if (row.id !== id || !matches(row, expect)) return row;
          result = { ...row, ...patch } as Tables[typeof table];
          return result;
        }),
      }));
      return result;
    },
    async saveImage(artworkId, file) {
      const path = `image/${artworkId}`;
      await kv.update<Blob>(path, () => file);
      return path;
    },
    readImage,
    imageUrl: async (path) => toDataUrl(await readImage(path)),
  };
}
