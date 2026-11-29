import type {
  BencaoDeptChunkData,
  BencaoIndexData,
  JingfangFullData,
  Shanghan398Data,
} from '../types/library';

const jsonCache = new Map<string, Promise<unknown>>();

function fetchLibraryJson<T>(relativePath: string): Promise<T> {
  const existing = jsonCache.get(relativePath);
  if (existing) {
    return existing as Promise<T>;
  }

  const req = fetch(`./data/library/${relativePath}`).then(async (res) => {
    if (!res.ok) {
      jsonCache.delete(relativePath);
      throw new Error(`加载典籍数据失败 (${res.status}): ${relativePath}`);
    }
    return (await res.json()) as T;
  });

  jsonCache.set(relativePath, req);
  return req;
}

export function loadShanghan398(): Promise<Shanghan398Data> {
  return fetchLibraryJson<Shanghan398Data>('shanghan_398.json');
}

export function loadJingfangFull(): Promise<JingfangFullData> {
  return fetchLibraryJson<JingfangFullData>('jingfang_full.json');
}

export function loadBencaoIndex(): Promise<BencaoIndexData> {
  return fetchLibraryJson<BencaoIndexData>('bencao_index.json');
}

export function loadBencaoDeptChunk(deptKey: string): Promise<BencaoDeptChunkData> {
  return fetchLibraryJson<BencaoDeptChunkData>(`bencao_chunks/${deptKey}.json`);
}
