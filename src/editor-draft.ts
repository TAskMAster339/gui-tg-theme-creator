import type { ImportedTheme, Wallpaper } from "./theme.ts";

export interface EditorDraft {
  fields: Map<string, string>;
  imported?: { source: Blob; fields: Map<string, string>; cloud?: ImportedTheme["cloud"] };
  wallpaper?: Wallpaper | null;
}

async function draftRequest<T>(mode: IDBTransactionMode, action: (store: IDBObjectStore) => IDBRequest<T>) {
  const db = await new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open("telegram-theme-editor", 1);
    request.onupgradeneeded = () => request.result.createObjectStore("drafts");
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
  try {
    return await new Promise<T>((resolve, reject) => {
      const transaction = db.transaction("drafts", mode);
      const request = action(transaction.objectStore("drafts"));
      transaction.oncomplete = () => resolve(request.result);
      transaction.onabort = () => reject(transaction.error);
    });
  } finally {
    db.close();
  }
}

function draftKey(account?: number) {
  return account === undefined ? "current" : `draft:${account}`;
}

export function loadDraft(account?: number): Promise<EditorDraft | undefined> {
  return draftRequest("readonly", (store) => store.get(draftKey(account)));
}

export function saveDraft(
  account: number | undefined,
  fields: ReadonlyMap<string, string>,
  imported?: ImportedTheme,
  wallpaper?: Wallpaper | null,
) {
  const draft: EditorDraft = {
    fields: new Map(fields),
    imported: imported && { source: imported.source, fields: new Map(imported.palette.fields), cloud: imported.cloud },
    wallpaper,
  };
  return draftRequest("readwrite", (store) => store.put(draft, draftKey(account)));
}

export function loadPendingPublication(account: number): Promise<string | undefined> {
  return draftRequest("readonly", (store) => store.get(`publication:${account}`));
}

export function beginPublication(account: number, documentId: string) {
  return draftRequest("readwrite", (store) => store.add(documentId, `publication:${account}`));
}

export function clearPublication(account: number, documentId: string) {
  return draftRequest("readwrite", (store) => {
    const key = `publication:${account}`;
    const request = store.get(key);
    request.onsuccess = () => {
      if (request.result === documentId) store.delete(key);
    };
    return request;
  });
}
