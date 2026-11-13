import type { ImportedTheme, Wallpaper } from "./theme.ts";

export interface EditorDraft {
  fields: Map<string, string>;
  imported?: { source: Blob; fields: Map<string, string> };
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

export function loadDraft(): Promise<EditorDraft | undefined> {
  return draftRequest("readonly", (store) => store.get("current"));
}

export function saveDraft(fields: ReadonlyMap<string, string>, imported?: ImportedTheme, wallpaper?: Wallpaper | null) {
  const draft: EditorDraft = {
    fields: new Map(fields),
    imported: imported && { source: imported.source, fields: new Map(imported.palette.fields) },
    wallpaper,
  };
  return draftRequest("readwrite", (store) => store.put(draft, "current"));
}
